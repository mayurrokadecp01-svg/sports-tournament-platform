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
  createTournamentCategory,
  deleteTournamentCategory,
  getTournamentCategories,
  updateTournamentCategory,
} from './tournamentCategoryService';

const categoryRow = {
  id: 'category-1',
  tournament_id: 'tournament-1',
  name: "Men's Doubles",
  category: 'mens_doubles',
  max_participants: 16,
  entry_fee: 25,
  prize_pool: null,
  status: 'open',
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

describe('tournamentCategoryService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fromMock.mockReturnValue(query);
    query.select.mockReturnValue(query);
    query.order.mockResolvedValue({ data: [categoryRow], error: null });
    query.eq.mockReturnValue(query);
    query.insert.mockReturnValue(query);
    query.update.mockReturnValue(query);
    query.delete.mockReturnValue(query);
    query.single.mockResolvedValue({ data: categoryRow, error: null });
    query.maybeSingle.mockResolvedValue({ data: categoryRow, error: null });
  });

  it('loads categories scoped to the tournament using an explicit projection', async () => {
    await expect(getTournamentCategories('tournament-1')).resolves.toMatchObject([
      { id: 'category-1', tournament_id: 'tournament-1', category: 'mens_doubles' },
    ]);

    expect(fromMock).toHaveBeenCalledWith('tournament_categories');
    expect(query.eq).toHaveBeenCalledWith('tournament_id', 'tournament-1');
    expect(query.select.mock.calls[0][0]).not.toContain('*');
  });

  it('creates a category using the supplied tournament scope', async () => {
    await createTournamentCategory('tournament-1', {
      name: "Men's Doubles",
      category: 'mens_doubles',
      max_participants: 16,
    });

    expect(query.insert).toHaveBeenCalledWith(expect.objectContaining({
      tournament_id: 'tournament-1',
      category: 'mens_doubles',
      max_participants: 16,
    }));
    expect(query.select.mock.calls[0][0]).not.toContain('*');
  });

  it('updates and deletes only a category in the selected tournament', async () => {
    await updateTournamentCategory('tournament-1', 'category-1', { max_participants: 24 });
    expect(query.eq).toHaveBeenNthCalledWith(1, 'tournament_id', 'tournament-1');
    expect(query.eq).toHaveBeenNthCalledWith(2, 'id', 'category-1');

    query.maybeSingle.mockResolvedValue({ data: { id: 'category-1' }, error: null });
    await deleteTournamentCategory('tournament-1', 'category-1');
    expect(query.delete).toHaveBeenCalledOnce();
    expect(query.eq).toHaveBeenNthCalledWith(3, 'tournament_id', 'tournament-1');
    expect(query.eq).toHaveBeenNthCalledWith(4, 'id', 'category-1');
  });

  it('rejects invalid limits before contacting the database', async () => {
    await expect(createTournamentCategory('tournament-1', {
      name: 'Invalid category',
      category: 'mens_doubles',
      max_participants: 0,
    })).rejects.toThrow('Maximum participants must be a positive whole number.');
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('surfaces backend and RLS errors', async () => {
    query.order.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'row-level security denied select' },
    });

    await expect(getTournamentCategories('tournament-1')).rejects.toThrow(
      'The database denied this tournament categories load'
    );
  });
});
