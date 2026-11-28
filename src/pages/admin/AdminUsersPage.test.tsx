import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { mockUseTournament } = vi.hoisted(() => ({
  mockUseTournament: vi.fn(),
}));

vi.mock('../../context/TournamentContext', () => ({
  useTournament: mockUseTournament,
}));

import { AdminUsersPage } from './AdminUsersPage';

const profile = {
  id: 'auth-user-1',
  email: 'admin@example.test',
  full_name: 'Test Admin',
  role: 'super_admin' as const,
  created_at: '2026-11-19T10:00:00.000Z',
};
const refreshUsers = vi.fn();

function setUserContext(overrides: Record<string, unknown> = {}) {
  mockUseTournament.mockReturnValue({
    users: [],
    usersLoading: false,
    usersError: null,
    refreshUsers,
    ...overrides,
  });
}

describe('AdminUsersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    refreshUsers.mockResolvedValue(undefined);
    setUserContext();
  });

  afterEach(cleanup);

  it('renders actual profile records without mock users or role mutation controls', () => {
    setUserContext({ users: [profile] });
    render(<AdminUsersPage />);

    expect(screen.getByText('Test Admin')).toBeTruthy();
    expect(screen.getByText('admin@example.test')).toBeTruthy();
    expect(screen.getByText('super admin')).toBeTruthy();
    expect(screen.queryByText('Marcus Vance')).toBeNull();
    expect(screen.queryByText('Pooja Narang')).toBeNull();
    expect(screen.queryByText('Rajesh Sharma')).toBeNull();
    expect(screen.queryByText('Anita Roy')).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('button', { name: /invite user/i })).toBeNull();
  });

  it('shows loading and empty states', () => {
    setUserContext({ usersLoading: true });
    const { rerender } = render(<AdminUsersPage />);
    expect(screen.getByText('Loading registered users…')).toBeTruthy();

    setUserContext();
    rerender(<AdminUsersPage />);
    expect(screen.getByText('No registered users yet.')).toBeTruthy();
  });

  it('shows errors and retries without substituting mock records', () => {
    setUserContext({ usersError: 'Profile query denied by RLS.' });
    const { rerender } = render(<AdminUsersPage />);

    expect(screen.getByText('Profile query denied by RLS.')).toBeTruthy();
    expect(screen.queryByText('Marcus Vance')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refreshUsers).toHaveBeenCalledOnce();
    setUserContext({ users: [profile] });
    rerender(<AdminUsersPage />);
    expect(screen.getByText('Test Admin')).toBeTruthy();
  });

  it('filters by registered name or email', () => {
    setUserContext({ users: [profile] });
    render(<AdminUsersPage />);

    fireEvent.change(screen.getByRole('textbox', { name: 'Search users' }), {
      target: { value: 'absent@example.test' },
    });

    expect(screen.getByText('No users match your search.')).toBeTruthy();
  });
});
