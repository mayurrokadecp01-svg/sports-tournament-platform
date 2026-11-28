import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fromMock, query } = vi.hoisted(() => {
  const query = {
    select: vi.fn(),
    order: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    single: vi.fn(),
  };
  return { fromMock: vi.fn(), query };
});

vi.mock('../lib/supabase', () => ({
  supabase: { from: fromMock },
}));

import {
  createPlayer,
  deletePlayer,
  getPlayerById,
  getPlayers,
  updatePlayer,
} from './playerService';

const playerRow = {
  id: 'player-1',
  full_name: 'Asha Rao',
  avatar_url: null,
  gender: 'female',
  city: 'Pune',
  country: 'India',
  player_identifier: 'BWF-12345',
  ranking: 8,
  seed: 2,
  status: 'active',
  club: 'City Academy',
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-02T00:00:00.000Z',
};

const validCreate = {
  full_name: 'Asha Rao',
  gender: 'female' as const,
  city: 'Pune',
  player_identifier: 'BWF-12345',
};

describe('playerService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fromMock.mockReturnValue(query);
    query.select.mockReturnValue(query);
    query.order.mockResolvedValue({ data: [playerRow], error: null });
    query.eq.mockReturnValue(query);
    query.maybeSingle.mockResolvedValue({ data: playerRow, error: null });
    query.insert.mockReturnValue(query);
    query.update.mockReturnValue(query);
    query.delete.mockReturnValue(query);
    query.single.mockResolvedValue({ data: playerRow, error: null });
  });

  it('lists players from an explicit projection that excludes private contact fields', async () => {
    const players = await getPlayers();
    const projection = query.select.mock.calls[0][0] as string;

    expect(fromMock).toHaveBeenCalledWith('players');
    expect(query.order).toHaveBeenCalledWith('full_name', { ascending: true });
    expect(projection).not.toContain('*');
    expect(projection).not.toMatch(/email|phone|date_of_birth/);
    expect(players[0]).toMatchObject({
      id: playerRow.id,
      full_name: playerRow.full_name,
      player_identifier: playerRow.player_identifier,
    });
    expect(players[0]).not.toHaveProperty('email');
    expect(players[0]).not.toHaveProperty('phone');
    expect(players[0]).not.toHaveProperty('date_of_birth');
  });

  it('returns an empty list when no players are visible', async () => {
    query.order.mockResolvedValue({ data: [], error: null });

    await expect(getPlayers()).resolves.toEqual([]);
  });

  it('loads one player by id using the same non-PII projection', async () => {
    await expect(getPlayerById('player-1')).resolves.toMatchObject({
      id: 'player-1',
      full_name: 'Asha Rao',
    });

    expect(query.eq).toHaveBeenCalledWith('id', 'player-1');
    expect(query.select.mock.calls[0][0]).not.toMatch(/email|phone|date_of_birth/);
  });

  it('creates a player using only allowed non-PII fields', async () => {
    const maliciousInput = {
      ...validCreate,
      email: 'private@example.test',
      phone: '5550100',
      date_of_birth: '1990-01-01',
    };

    await createPlayer(maliciousInput);

    expect(query.insert).toHaveBeenCalledWith({
      full_name: 'Asha Rao',
      gender: 'female',
      city: 'Pune',
      player_identifier: 'BWF-12345',
    });
    expect(query.select.mock.calls[0][0]).not.toMatch(/email|phone|date_of_birth/);
  });

  it('updates permitted fields without writing player PII', async () => {
    const maliciousUpdate = {
      full_name: 'Asha R.',
      email: 'private@example.test',
      phone: '5550100',
      date_of_birth: '1990-01-01',
    };

    await updatePlayer('player-1', maliciousUpdate);

    expect(query.update).toHaveBeenCalledWith({ full_name: 'Asha R.' });
    expect(query.eq).toHaveBeenCalledWith('id', 'player-1');
  });

  it('deletes only the addressed player and verifies a deleted row was returned', async () => {
    query.maybeSingle.mockResolvedValue({ data: { id: 'player-1' }, error: null });

    await expect(deletePlayer('player-1')).resolves.toBeUndefined();
    expect(query.delete).toHaveBeenCalledOnce();
    expect(query.eq).toHaveBeenCalledWith('id', 'player-1');
    expect(query.select).toHaveBeenCalledWith('id');
  });

  it('surfaces database errors without returning successful-looking data', async () => {
    query.order.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'permission denied' },
    });

    await expect(getPlayers()).rejects.toThrow('Database privileges');
  });

  it('explains an RLS denial for Tournament Admin player creation', async () => {
    query.single.mockResolvedValue({
      data: null,
      error: {
        code: '42501',
        message: 'new row violates row-level security policy for table "players"',
      },
    });

    await expect(createPlayer(validCreate)).rejects.toThrow(
      'Player creation is restricted to Super Admins.'
    );
  });

  it('surfaces RLS denials on player updates without bypassing the policy', async () => {
    query.maybeSingle.mockResolvedValue({
      data: null,
      error: {
        code: '42501',
        message: 'new row violates row-level security policy for table "players"',
      },
    });

    await expect(updatePlayer('player-1', { city: 'Mumbai' })).rejects.toThrow(
      'database row policy (RLS) denied this player update'
    );
  });

  it('treats a delete filtered by RLS as not found or unauthorized', async () => {
    query.maybeSingle.mockResolvedValue({ data: null, error: null });

    await expect(deletePlayer('player-1')).rejects.toThrow(
      'Player was not found or your role is not permitted to delete it.'
    );
  });

  it('rejects invalid required inputs before contacting the database', async () => {
    await expect(createPlayer({ ...validCreate, full_name: '  ' })).rejects.toThrow(
      'Full name is required.'
    );
    await expect(updatePlayer('player-1', {})).rejects.toThrow(
      'Provide at least one player field'
    );
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('validates database enum values rather than trusting returned row types', async () => {
    query.order.mockResolvedValue({
      data: [{ ...playerRow, status: 'deleted' }],
      error: null,
    });

    await expect(getPlayers()).rejects.toThrow('invalid player status');
  });
});
