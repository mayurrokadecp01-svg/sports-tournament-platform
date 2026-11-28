import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fromMock, query } = vi.hoisted(() => {
  const query = {
    select: vi.fn(),
    order: vi.fn(),
  };
  return { fromMock: vi.fn(), query };
});

vi.mock('../lib/supabase', () => ({
  supabase: { from: fromMock },
}));

import { getUsers } from './userService';

const profileRow = {
  id: 'auth-user-1',
  email: 'admin@example.test',
  full_name: 'Super Admin',
  role: 'super_admin',
  created_at: '2026-11-19T10:00:00.000Z',
};

describe('userService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fromMock.mockReturnValue(query);
    query.select.mockReturnValue(query);
    query.order.mockResolvedValue({ data: [profileRow], error: null });
  });

  it('lists profiles using only the approved explicit columns', async () => {
    await expect(getUsers()).resolves.toEqual([profileRow]);

    expect(fromMock).toHaveBeenCalledWith('profiles');
    expect(query.select).toHaveBeenCalledWith(
      'id, email, full_name, role, created_at'
    );
    expect(query.order).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(query.select.mock.calls[0][0]).not.toContain('*');
    expect(query.select.mock.calls[0][0]).not.toMatch(/phone|organization|password|token/i);
  });

  it('returns an empty list when no profiles are visible', async () => {
    query.order.mockResolvedValue({ data: [], error: null });

    await expect(getUsers()).resolves.toEqual([]);
  });

  it('preserves nullable profile email and validates roles from the database', async () => {
    query.order.mockResolvedValue({
      data: [{ ...profileRow, email: null, role: 'spectator' }],
      error: null,
    });

    await expect(getUsers()).resolves.toMatchObject([
      { email: null, role: 'spectator' },
    ]);

    query.order.mockResolvedValue({
      data: [{ ...profileRow, role: 'owner' }],
      error: null,
    });
    await expect(getUsers()).rejects.toThrow('invalid user role');
  });

  it('surfaces RLS and database failures without falling back to mock users', async () => {
    query.order.mockResolvedValue({
      data: null,
      error: {
        code: '42501',
        message: 'row-level security policy denied access',
      },
    });

    await expect(getUsers()).rejects.toThrow(
      'The database row policy denied access to user profiles'
    );

    query.order.mockResolvedValue({
      data: null,
      error: { code: 'XX000', message: 'database unavailable' },
    });
    await expect(getUsers()).rejects.toThrow('Unable to load registered users');
  });
});
