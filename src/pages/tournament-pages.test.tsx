import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { Tournament } from '../types/tournament';

const { mockUseTournament, mockUseAuth } = vi.hoisted(() => ({
  mockUseTournament: vi.fn(),
  mockUseAuth: vi.fn(),
}));

vi.mock('../context/TournamentContext', () => ({
  useTournament: mockUseTournament,
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: mockUseAuth,
}));

import { useTournament } from '../context/TournamentContext';
import { AdminTournamentsPage } from './admin/AdminTournamentsPage';
import { TournamentDetailPage } from './public/TournamentDetailPage';
import { TournamentsPage } from './public/TournamentsPage';

const publicTournament: Tournament = {
  id: 'public-1',
  name: 'Published Open',
  slug: 'published-open',
  description: 'Public event',
  sport: 'badminton',
  format: 'single_elimination',
  status: 'upcoming',
  start_date: '2026-12-01',
  end_date: '2026-12-03',
  venue: 'City Arena',
  city: 'Pune',
  country: 'India',
  organizer: 'Sports Association',
  total_courts: 2,
  total_players: 0,
  total_matches: 0,
  categories: [
    {
      id: 'category-1',
      tournament_id: 'public-1',
      name: "Men's Singles",
      category: 'mens_singles',
      max_participants: 32,
      status: 'open',
    },
  ],
  is_public: true,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

const privateTournament: Tournament = {
  ...publicTournament,
  id: 'private-1',
  name: 'Private Draft',
  slug: 'private-draft',
  is_public: false,
};

function setTournamentContext(tournaments: Tournament[]) {
  mockUseTournament.mockReturnValue({
    tournaments,
    tournamentsLoading: false,
    tournamentsError: null,
    refreshTournaments: vi.fn(),
    addTournament: vi.fn(),
    updateTournament: vi.fn(),
    updateTournamentVisibility: vi.fn(),
    deleteTournament: vi.fn(),
    matches: [],
    matchesLoading: false,
    matchesError: null,
    refreshMatches: vi.fn(),
    courts: [
      {
        id: 'mock-court',
        tournament_id: 'mock-tournament',
        name: 'Mock Court Alpha',
        court_number: 1,
        is_available: true,
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
    ],
    courtsLoading: false,
    courtsError: null,
    teams: [],
    teamsLoading: false,
    teamsError: null,
    players: [],
    users: [],
    usersLoading: false,
    usersError: null,
    refreshUsers: vi.fn(),
    addPlayer: vi.fn(),
    updatePlayer: vi.fn(),
    deletePlayer: vi.fn(),
    playersLoading: false,
    playersError: null,
    refreshPlayers: vi.fn(),
    scheduleMatch: vi.fn(),
    updateMatch: vi.fn(),
    assignScorer: vi.fn(),
    updateMatchAssignments: vi.fn(),
    updateMatchStatus: vi.fn(),
  } as ReturnType<typeof useTournament>);
}

function renderPublicDetail(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/tournaments/:id" element={<TournamentDetailPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('tournament visibility and temporary data UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: { id: 'admin-1' },
      profile: { organization: 'Sports Association', full_name: 'Tournament Admin' },
    });
  });

  afterEach(cleanup);

  it('shows only published tournaments on the public listing', () => {
    setTournamentContext([publicTournament, privateTournament]);

    render(
      <MemoryRouter>
        <TournamentsPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Published Open')).toBeTruthy();
    expect(screen.queryByText('Private Draft')).toBeNull();
    expect(screen.getByText('1 TOURNAMENTS')).toBeTruthy();
    expect(screen.queryByText(/Categories/)).toBeNull();
  });

  it('treats a private tournament as unavailable on its public detail route', () => {
    setTournamentContext([publicTournament, privateTournament]);

    renderPublicDetail('/tournaments/private-1');

    expect(screen.getByText('Tournament not found')).toBeTruthy();
    expect(screen.queryByText('Private Draft')).toBeNull();
  });

  it('keeps private tournaments available in the admin listing', () => {
    setTournamentContext([publicTournament, privateTournament]);

    render(
      <MemoryRouter>
        <AdminTournamentsPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Private Draft')).toBeTruthy();
    expect(screen.getByText('PRIVATE')).toBeTruthy();
  });

  it('renders persisted categories on public tournament details', () => {
    setTournamentContext([publicTournament]);
    renderPublicDetail('/tournaments/public-1');

    expect(screen.getByText('Tournament Categories')).toBeTruthy();
    expect(screen.getByText("Men's Singles")).toBeTruthy();
    expect(screen.getByText('Capacity: 32 participants')).toBeTruthy();
  });

  it('does not render mock court data on public tournament detail', () => {
    setTournamentContext([publicTournament]);

    renderPublicDetail('/tournaments/public-1');

    expect(screen.queryByText('Courts & Venues')).toBeNull();
    expect(screen.queryByText('Mock Court Alpha')).toBeNull();
  });
});
