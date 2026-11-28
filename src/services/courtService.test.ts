import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fromMock, query, matchQuery } = vi.hoisted(() => {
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
  const matchQuery = {
    select: vi.fn(),
    eq: vi.fn(),
    in: vi.fn(),
  };
  return { fromMock: vi.fn(), query, matchQuery };
});

vi.mock('../lib/supabase', () => ({
  supabase: { from: fromMock },
}));

import {
  createCourt,
  deleteCourt,
  getCourtsByTournament,
  updateCourt,
  updateCourtAvailability,
} from './courtService';

const courtRow = {
  id: 'court-1',
  tournament_id: 'tournament-1',
  name: 'Court 1',
  court_number: 1,
  is_available: true,
  current_match_id: null,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

describe('courtService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fromMock.mockReturnValue(query);
    query.select.mockReturnValue(query);
    query.order.mockResolvedValue({ data: [courtRow], error: null });
    query.eq.mockReturnValue(query);
    query.in.mockResolvedValue({ data: [], error: null });
    query.insert.mockReturnValue(query);
    query.update.mockReturnValue(query);
    query.delete.mockReturnValue(query);
    query.single.mockResolvedValue({ data: courtRow, error: null });
    query.maybeSingle.mockResolvedValue({ data: courtRow, error: null });
    matchQuery.select.mockReturnValue(matchQuery);
    matchQuery.eq.mockReturnValue(matchQuery);
    matchQuery.in.mockResolvedValue({ data: [], error: null });
  });

  it('loads courts scoped to the tournament using explicit columns', async () => {
    await expect(getCourtsByTournament('tournament-1')).resolves.toMatchObject([
      { id: 'court-1', tournament_id: 'tournament-1', court_number: 1 },
    ]);

    expect(fromMock).toHaveBeenCalledWith('courts');
    expect(query.eq).toHaveBeenCalledWith('tournament_id', 'tournament-1');
    expect(query.select.mock.calls[0][0]).not.toContain('*');
  });

  it('shows only a database-related current match assigned to a returned court', async () => {
    fromMock.mockReset();
    fromMock.mockReturnValueOnce(query).mockReturnValueOnce(matchQuery);
    query.order.mockResolvedValue({
      data: [{ ...courtRow, current_match_id: 'match-1' }],
      error: null,
    });
    matchQuery.in.mockResolvedValue({
      data: [{
        id: 'match-1',
        tournament_id: 'tournament-1',
        category: 'mens_singles',
        round_name: 'Final',
        match_number: 4,
        status: 'live',
        match_participants: [
          { side: 'A', name: 'Asha Rao' },
          { side: 'B', name: 'Neha Rao' },
        ],
      }],
      error: null,
    });

    await expect(getCourtsByTournament('tournament-1')).resolves.toMatchObject([
      {
        current_match: {
          id: 'match-1',
          status: 'live',
          side_a_name: 'Asha Rao',
          side_b_name: 'Neha Rao',
        },
      },
    ]);
    expect(fromMock).toHaveBeenNthCalledWith(2, 'matches');
    expect(matchQuery.eq).toHaveBeenCalledWith('tournament_id', 'tournament-1');
  });

  it('creates, updates and changes availability with tournament scoping', async () => {
    await createCourt('tournament-1', { name: '  Court 1  ', court_number: 1 });
    expect(query.insert).toHaveBeenCalledWith({
      tournament_id: 'tournament-1',
      name: 'Court 1',
      court_number: 1,
    });

    await updateCourt('court-1', 'tournament-1', { name: 'Centre Court', court_number: 2 });
    expect(query.update).toHaveBeenCalledWith({ name: 'Centre Court', court_number: 2 });
    expect(query.eq).toHaveBeenCalledWith('tournament_id', 'tournament-1');
    expect(query.eq).toHaveBeenCalledWith('id', 'court-1');

    await updateCourtAvailability('court-1', 'tournament-1', false);
    expect(query.update).toHaveBeenLastCalledWith({ is_available: false });
  });

  it('deletes only the addressed court in the selected tournament', async () => {
    query.maybeSingle.mockResolvedValue({ data: { id: 'court-1' }, error: null });
    await deleteCourt('court-1', 'tournament-1');

    expect(query.delete).toHaveBeenCalledOnce();
    expect(query.eq).toHaveBeenCalledWith('tournament_id', 'tournament-1');
    expect(query.eq).toHaveBeenCalledWith('id', 'court-1');
  });

  it('surfaces uniqueness and permission errors', async () => {
    query.single.mockResolvedValue({
      data: null,
      error: { code: '23505', message: 'duplicate court number' },
    });

    await expect(createCourt('tournament-1', {
      name: 'Duplicate Court',
      court_number: 1,
    })).rejects.toThrow('A conflicting court record already exists.');

    query.order.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'row-level security denied select' },
    });
    await expect(getCourtsByTournament('tournament-1')).rejects.toThrow(
      'The database denied this courts load'
    );
  });
});
