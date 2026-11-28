import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fromMock, query } = vi.hoisted(() => {
  const query = {
    select: vi.fn(),
    order: vi.fn(),
    eq: vi.fn(),
    in: vi.fn(),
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
  createTournament,
  deleteTournament,
  getTournamentById,
  getTournaments,
  updateTournament,
  updateTournamentVisibility,
} from './tournamentService';

const tournamentRow = {
  id: 'tournament-1',
  name: 'Spring Open',
  slug: 'spring-open',
  description: 'Regional tournament',
  sport: 'badminton',
  format: 'single_elimination',
  status: 'upcoming',
  banner_url: null,
  logo_url: null,
  start_date: '2026-04-01',
  end_date: '2026-04-03',
  venue: 'City Arena',
  city: 'Pune',
  country: 'India',
  organizer: 'Sports Association',
  total_courts: 4,
  total_players: 0,
  total_matches: 0,
  tournament_categories: [],
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  is_public: false,
};

const createInput = {
  name: 'Spring Open',
  venue: 'City Arena',
  city: 'Pune',
  start_date: '2026-04-01',
  end_date: '2026-04-03',
  format: 'single_elimination' as const,
  status: 'upcoming' as const,
  total_courts: 4,
  organizer: 'Sports Association',
  organizer_id: 'admin-1',
};

describe('tournamentService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fromMock.mockReturnValue(query);
    query.select.mockReturnValue(query);
    query.order.mockResolvedValue({ data: [tournamentRow], error: null });
    query.in.mockResolvedValue({ data: [{ tournament_id: 'tournament-1', total_players: 3, total_matches: 2, total_courts: 4 }], error: null });
    query.eq.mockReturnValue(query);
    query.maybeSingle.mockResolvedValue({ data: tournamentRow, error: null });
    query.insert.mockReturnValue(query);
    query.update.mockReturnValue(query);
    query.delete.mockReturnValue(query);
    query.single.mockResolvedValue({ data: tournamentRow, error: null });
  });

  it('loads tournaments using an explicit non-PII projection', async () => {
    const records = await getTournaments();
    const projection = query.select.mock.calls[0][0] as string;

    expect(fromMock).toHaveBeenCalledWith('tournaments');
    expect(projection).toContain('is_public');
    expect(projection).not.toContain('*');
    expect(projection).not.toContain('contact_email');
    expect(projection).not.toContain('contact_phone');
    expect(projection).not.toContain('organizer_id');
    expect(query.order).toHaveBeenCalledWith('start_date', { ascending: true });
    expect(records[0].categories).toEqual([]);
  });

  it('returns null when the requested tournament is not visible', async () => {
    query.maybeSingle.mockResolvedValue({ data: null, error: null });

    await expect(getTournamentById('private-tournament')).resolves.toBeNull();
    expect(query.eq).toHaveBeenCalledWith('id', 'private-tournament');
  });

  it('creates a private tournament with the authenticated organizer id', async () => {
    await createTournament(createInput);

    expect(query.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: 'spring-open',
        organizer_id: 'admin-1',
        is_public: false,
      })
    );
    expect(query.insert.mock.calls[0][0]).not.toHaveProperty('contact_email');
    expect(query.select.mock.calls[0][0]).not.toContain('*');
  });

  it('updates only fields provided by the caller', async () => {
    await updateTournament('tournament-1', { name: 'Updated Open', total_courts: 6 });

    expect(query.update).toHaveBeenCalledWith({
      name: 'Updated Open',
      total_courts: 6,
    });
  });

  it('publishes or unpublishes by updating only is_public', async () => {
    await updateTournamentVisibility('tournament-1', true);

    expect(query.update).toHaveBeenCalledWith({ is_public: true });
  });

  it('deletes only the addressed tournament and verifies the returned row', async () => {
    query.single.mockResolvedValue({ data: { id: 'tournament-1' }, error: null });

    await deleteTournament('tournament-1');

    expect(query.delete).toHaveBeenCalledOnce();
    expect(query.eq).toHaveBeenCalledWith('id', 'tournament-1');
    expect(query.select).toHaveBeenCalledWith('id');
  });

  it('surfaces database errors instead of returning a success-shaped result', async () => {
    query.order.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'permission denied' },
    });

    await expect(getTournaments()).rejects.toThrow('permission denied');
  });

  it('rejects unsupported database sport values rather than trusting the TypeScript type', async () => {
    query.order.mockResolvedValue({
      data: [{ ...tournamentRow, sport: 'curling' }],
      error: null,
    });

    await expect(getTournaments()).rejects.toThrow('unsupported tournament sport');
  });

  it('requires a boolean visibility value from each database row', async () => {
    query.order.mockResolvedValue({
      data: [{ ...tournamentRow, is_public: null }],
      error: null,
    });

    await expect(getTournaments()).rejects.toThrow('invalid tournament visibility');
  });
});
