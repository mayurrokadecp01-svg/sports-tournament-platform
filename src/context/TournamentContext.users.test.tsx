import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const {
  mockUseAuth,
  getUsersMock,
  getPlayersMock,
  getTournamentsMock,
} = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  getUsersMock: vi.fn(),
  getPlayersMock: vi.fn(),
  getTournamentsMock: vi.fn(),
}));

vi.mock('./AuthContext', () => ({
  useAuth: mockUseAuth,
}));

vi.mock('../services/userService', () => ({
  getUsers: getUsersMock,
}));

vi.mock('../services/playerService', () => ({
  createPlayer: vi.fn(),
  deletePlayer: vi.fn(),
  getPlayers: getPlayersMock,
  updatePlayer: vi.fn(),
}));

vi.mock('../services/tournamentService', () => ({
  createTournament: vi.fn(),
  deleteTournament: vi.fn(),
  getTournaments: getTournamentsMock,
  updateTournament: vi.fn(),
  updateTournamentVisibility: vi.fn(),
}));

import { TournamentProvider, useTournament } from './TournamentContext';

const profile = {
  id: 'auth-user-1',
  email: 'admin@example.test',
  full_name: 'Test Admin',
  role: 'super_admin' as const,
  created_at: '2026-11-19T10:00:00.000Z',
};

function UserState() {
  const { users, usersLoading, usersError, refreshUsers } = useTournament();
  return (
    <div>
      <span>{usersLoading ? 'Loading profiles' : 'Profiles loaded'}</span>
      {usersError && <span>{usersError}</span>}
      {users.map((user) => (
        <span key={user.id}>{user.full_name}</span>
      ))}
      <button onClick={() => void refreshUsers()}>Retry profiles</button>
    </div>
  );
}

describe('TournamentContext registered users', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      status: 'authenticated',
      user: { id: 'auth-user-1' },
      profileState: 'ready',
      role: 'super_admin',
    });
    getUsersMock.mockResolvedValue([profile]);
    getPlayersMock.mockResolvedValue([]);
    getTournamentsMock.mockResolvedValue([]);
  });

  afterEach(cleanup);

  it('loads authenticated profiles through the user service', async () => {
    render(
      <TournamentProvider>
        <UserState />
      </TournamentProvider>
    );

    expect(await screen.findByText('Test Admin')).toBeTruthy();
    expect(getUsersMock).toHaveBeenCalledOnce();
  });

  it('surfaces profile query errors and supports retry', async () => {
    getUsersMock
      .mockRejectedValueOnce(new Error('Profile query denied by RLS.'))
      .mockResolvedValueOnce([profile]);

    render(
      <TournamentProvider>
        <UserState />
      </TournamentProvider>
    );

    expect(await screen.findByText('Profile query denied by RLS.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry profiles' }));
    expect(await screen.findByText('Test Admin')).toBeTruthy();
  });

  it('does not request the profile list for a spectator', () => {
    mockUseAuth.mockReturnValue({
      status: 'authenticated',
      user: { id: 'spectator-1' },
      profileState: 'ready',
      role: 'spectator',
    });

    render(
      <TournamentProvider>
        <UserState />
      </TournamentProvider>
    );

    expect(getUsersMock).not.toHaveBeenCalled();
  });
});
