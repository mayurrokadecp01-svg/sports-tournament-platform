import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fromMock, rpcMock, query, getPlayersMock, getCategoriesMock } = vi.hoisted(() => {
  const query = {
    select: vi.fn(),
    order: vi.fn(),
    eq: vi.fn(),
    in: vi.fn(),
    maybeSingle: vi.fn(),
    delete: vi.fn(),
  };
  return {
    fromMock: vi.fn(),
    rpcMock: vi.fn(),
    query,
    getPlayersMock: vi.fn(),
    getCategoriesMock: vi.fn(),
  };
});

vi.mock('../lib/supabase', () => ({
  supabase: { from: fromMock, rpc: rpcMock },
}));
vi.mock('./playerService', () => ({ getPlayers: getPlayersMock }));
vi.mock('./tournamentCategoryService', () => ({
  getTournamentCategories: getCategoriesMock,
}));

import {
  createTeamWithPlayers,
  deleteTeam,
  getTeamsByTournament,
  updateTeamWithPlayers,
} from './teamService';

const players = [
  {
    id: 'player-1',
    full_name: 'Asha Rao',
    gender: 'female' as const,
    city: 'Pune',
    player_identifier: 'BWF-1',
    status: 'active' as const,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'player-2',
    full_name: 'Neha Rao',
    gender: 'female' as const,
    city: 'Pune',
    player_identifier: 'BWF-2',
    status: 'active' as const,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
];

const categories = [{
  id: 'category-1',
  tournament_id: 'tournament-1',
  name: "Women's Doubles",
  category: 'womens_doubles' as const,
  max_participants: 16,
  status: 'open' as const,
}];

const teamRow = {
  id: 'team-1',
  name: 'Rao Pair',
  tournament_id: 'tournament-1',
  category: 'womens_doubles',
  seed: 1,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  team_players: [
    { id: 'membership-1', team_id: 'team-1', player_id: 'player-1', created_at: '2026-01-01T00:00:00.000Z' },
    { id: 'membership-2', team_id: 'team-1', player_id: 'player-2', created_at: '2026-01-01T00:00:00.000Z' },
  ],
};

const validInput = {
  tournament_id: 'tournament-1',
  name: 'Rao Pair',
  category: 'womens_doubles' as const,
  seed: 1,
  player_ids: ['player-1', 'player-2'],
};

describe('teamService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fromMock.mockReturnValue(query);
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.in.mockReturnValue(query);
    query.order.mockResolvedValue({ data: [teamRow], error: null });
    query.delete.mockReturnValue(query);
    query.maybeSingle.mockResolvedValue({ data: { id: 'team-1' }, error: null });
    getPlayersMock.mockResolvedValue(players);
    getCategoriesMock.mockResolvedValue(categories);
    rpcMock.mockResolvedValue({ data: 'team-1', error: null });
  });

  it('loads tournament teams and safe player names from team memberships', async () => {
    const teams = await getTeamsByTournament('tournament-1');

    expect(fromMock).toHaveBeenCalledWith('teams');
    expect(query.eq).toHaveBeenCalledWith('tournament_id', 'tournament-1');
    expect(query.in).toHaveBeenCalledWith('category', [
      'mens_doubles',
      'womens_doubles',
      'mixed_doubles',
    ]);
    expect(query.select.mock.calls[0][0]).not.toContain('*');
    expect(teams[0]).toMatchObject({
      id: 'team-1',
      player_ids: ['player-1', 'player-2'],
      players: [{ full_name: 'Asha Rao' }, { full_name: 'Neha Rao' }],
    });
    expect(teams[0].players?.[0]).not.toHaveProperty('email');
  });

  it('creates team and memberships atomically through the database RPC', async () => {
    await expect(createTeamWithPlayers(validInput)).resolves.toBe('team-1');

    expect(rpcMock).toHaveBeenCalledWith('create_tournament_team_with_players', {
      p_tournament_id: 'tournament-1',
      p_name: 'Rao Pair',
      p_category: 'womens_doubles',
      p_seed: 1,
      p_player_ids: ['player-1', 'player-2'],
    });
  });

  it('rejects duplicate members before any database write', async () => {
    await expect(createTeamWithPlayers({
      ...validInput,
      player_ids: ['player-1', 'player-1'],
    })).rejects.toThrow('A doubles team requires two distinct players.');
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('rejects a category not configured for the selected tournament', async () => {
    getCategoriesMock.mockResolvedValue([]);

    await expect(createTeamWithPlayers(validInput)).rejects.toThrow(
      'The selected doubles category is not configured for this tournament.'
    );
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('rejects players that are not visible to the authenticated account', async () => {
    getPlayersMock.mockResolvedValue([players[0]]);

    await expect(createTeamWithPlayers(validInput)).rejects.toThrow(
      'One or more selected players are not available to this account'
    );
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('updates and deletes a team only within its tournament scope', async () => {
    await updateTeamWithPlayers('team-1', 'tournament-1', {
      name: 'Updated Pair',
      category: 'womens_doubles',
      seed: 2,
      player_ids: ['player-1', 'player-2'],
    });
    expect(rpcMock).toHaveBeenCalledWith('update_tournament_team_with_players', expect.objectContaining({
      p_team_id: 'team-1',
      p_tournament_id: 'tournament-1',
    }));

    await deleteTeam('team-1', 'tournament-1');
    expect(query.eq).toHaveBeenCalledWith('tournament_id', 'tournament-1');
    expect(query.eq).toHaveBeenCalledWith('id', 'team-1');
  });

  it('surfaces RLS errors from the transactional RPC', async () => {
    rpcMock.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'row-level security denied team insert' },
    });

    await expect(createTeamWithPlayers(validInput)).rejects.toThrow(
      'The database denied this team create'
    );
  });
});
