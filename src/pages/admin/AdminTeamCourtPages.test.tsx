import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Tournament } from '../../types/tournament';
import type { PlayerRecord, Team } from '../../types/player';
import type { Court } from '../../types/match';

const mocks = vi.hoisted(() => ({
  useTournament: vi.fn(),
  useAuth: vi.fn(),
  useScopedRecords: vi.fn(),
  refreshRecords: vi.fn(),
  createTeam: vi.fn(),
  updateTeam: vi.fn(),
  deleteTeam: vi.fn(),
  createCourt: vi.fn(),
  updateCourt: vi.fn(),
  updateCourtAvailability: vi.fn(),
  deleteCourt: vi.fn(),
}));

vi.mock('../../context/TournamentContext', () => ({
  useTournament: mocks.useTournament,
}));
vi.mock('../../context/AuthContext', () => ({
  useAuth: mocks.useAuth,
}));
vi.mock('../../hooks/useTournamentScopedRecords', () => ({
  useTournamentScopedRecords: mocks.useScopedRecords,
}));
vi.mock('../../services/teamService', () => ({
  getTeamsByTournament: vi.fn(),
  createTeamWithPlayers: mocks.createTeam,
  updateTeamWithPlayers: mocks.updateTeam,
  deleteTeam: mocks.deleteTeam,
}));
vi.mock('../../services/courtService', () => ({
  getCourtsByTournament: vi.fn(),
  createCourt: mocks.createCourt,
  updateCourt: mocks.updateCourt,
  updateCourtAvailability: mocks.updateCourtAvailability,
  deleteCourt: mocks.deleteCourt,
}));

import { AdminTeamsPage } from './AdminTeamsPage';
import { AdminCourtsPage } from './AdminCourtsPage';

const tournament: Tournament = {
  id: 'tournament-1',
  name: 'Spring Open',
  slug: 'spring-open',
  description: 'Badminton tournament',
  sport: 'badminton',
  format: 'single_elimination',
  status: 'upcoming',
  start_date: '2026-04-01',
  end_date: '2026-04-03',
  venue: 'City Arena',
  city: 'Pune',
  country: 'India',
  organizer: 'Sports Association',
  categories: [{
    id: 'category-1',
    tournament_id: 'tournament-1',
    name: "Women's Doubles",
    category: 'womens_doubles',
    max_participants: 16,
    status: 'open',
  }],
  total_courts: 1,
  total_players: 2,
  total_matches: 0,
  is_public: false,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

const players: PlayerRecord[] = [
  {
    id: 'player-1',
    full_name: 'Asha Rao',
    gender: 'female',
    city: 'Pune',
    player_identifier: 'BWF-1',
    status: 'active',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'player-2',
    full_name: 'Neha Rao',
    gender: 'female',
    city: 'Pune',
    player_identifier: 'BWF-2',
    status: 'active',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
];

const team: Team = {
  id: 'team-1',
  name: 'Rao Pair',
  tournament_id: 'tournament-1',
  category: 'womens_doubles',
  player_ids: ['player-1', 'player-2'],
  players,
  seed: 1,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

const court: Court = {
  id: 'court-1',
  tournament_id: 'tournament-1',
  name: 'Court 1',
  court_number: 1,
  is_available: true,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

function setupContext() {
  mocks.useAuth.mockReturnValue({
    user: { id: 'admin-1' },
    role: 'tournament_admin',
  });
  mocks.useTournament.mockReturnValue({
    tournaments: [tournament],
    tournamentsLoading: false,
    tournamentsError: null,
    refreshTournaments: vi.fn(),
    players,
    playersLoading: false,
    playersError: null,
    refreshPlayers: vi.fn(),
  });
  mocks.useScopedRecords.mockImplementation((_tournamentId, _loader, resourceName) => ({
    records: resourceName === 'teams' ? [team] : [court],
    loading: false,
    error: null,
    refresh: mocks.refreshRecords,
  }));
}

describe('admin team and court pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupContext();
    mocks.refreshRecords.mockResolvedValue(undefined);
    mocks.createTeam.mockResolvedValue('team-2');
    mocks.updateTeam.mockResolvedValue(undefined);
    mocks.createCourt.mockResolvedValue(court);
    mocks.updateCourt.mockResolvedValue(court);
    mocks.updateCourtAvailability.mockResolvedValue(court);
  });

  afterEach(cleanup);

  it('renders persisted team members without contact PII and creates a doubles team', async () => {
    const user = userEvent.setup();
    render(<AdminTeamsPage />);

    expect(screen.getByText('Rao Pair')).toBeTruthy();
    expect(screen.getByText('Player 1: Asha Rao')).toBeTruthy();
    expect(screen.getByText('Player 2: Neha Rao')).toBeTruthy();
    expect(screen.queryByText(/@/)).toBeNull();

    await user.click(screen.getByRole('button', { name: /create doubles pair/i }));
    await user.click(screen.getByRole('button', { name: 'Create Team' }));

    await waitFor(() => {
      expect(mocks.createTeam).toHaveBeenCalledWith(expect.objectContaining({
        tournament_id: 'tournament-1',
        category: 'womens_doubles',
        player_ids: ['player-1', 'player-2'],
      }));
    });
    expect((await screen.findByRole('status')).textContent).toContain('Doubles team created.');
    expect(mocks.refreshRecords).toHaveBeenCalled();
  });

  it('shows a team loading error with a retry action', () => {
    mocks.useScopedRecords.mockReturnValue({
      records: [],
      loading: false,
      error: 'Unable to load teams.',
      refresh: mocks.refreshRecords,
    });
    render(<AdminTeamsPage />);

    expect(screen.getByRole('alert').textContent).toContain('Unable to load teams.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry teams' }));
    expect(mocks.refreshRecords).toHaveBeenCalled();
  });

  it('creates a court and persists availability changes', async () => {
    const user = userEvent.setup();
    render(<AdminCourtsPage />);

    expect(screen.getByText('Court 1')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Add Court' }));
    await user.type(screen.getByLabelText('Court Name *'), 'West Court');
    await user.click(screen.getAllByRole('button', { name: 'Add Court' })[1]);

    await waitFor(() => {
      expect(mocks.createCourt).toHaveBeenCalledWith('tournament-1', {
        name: 'West Court',
        court_number: 2,
      });
    });
    expect((await screen.findByRole('status')).textContent).toContain('Court created.');

    await user.click(screen.getByRole('button', { name: 'Set Court 1 under maintenance' }));
    await waitFor(() => {
      expect(mocks.updateCourtAvailability).toHaveBeenCalledWith(
        'court-1',
        'tournament-1',
        false
      );
    });
  });
});
