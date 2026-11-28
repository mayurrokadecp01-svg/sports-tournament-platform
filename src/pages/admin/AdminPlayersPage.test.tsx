import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { PlayerRecord } from '../../types/player';

const { mockUseTournament, mockUseAuth } = vi.hoisted(() => ({
  mockUseTournament: vi.fn(),
  mockUseAuth: vi.fn(),
}));

vi.mock('../../context/TournamentContext', () => ({
  useTournament: mockUseTournament,
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: mockUseAuth,
}));

import { useTournament } from '../../context/TournamentContext';
import { AdminPlayersPage } from './AdminPlayersPage';

const player: PlayerRecord = {
  id: 'player-1',
  full_name: 'Asha Rao',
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

const addPlayer = vi.fn();
const updatePlayer = vi.fn();
const deletePlayer = vi.fn();
const refreshPlayers = vi.fn();

function setPlayerContext(overrides: Record<string, unknown> = {}) {
  mockUseTournament.mockReturnValue({
    players: [],
    playersLoading: false,
    playersError: null,
    refreshPlayers,
    addPlayer,
    updatePlayer,
    deletePlayer,
    ...overrides,
  } as unknown as ReturnType<typeof useTournament>);
}

function fillNewPlayerForm() {
  fireEvent.change(screen.getByPlaceholderText('e.g. Lakshya Sen'), {
    target: { value: 'Riya Shah' },
  });
  fireEvent.change(screen.getByPlaceholderText('e.g. BWF-25831'), {
    target: { value: 'BWF-54321' },
  });
  fireEvent.change(screen.getByPlaceholderText('City'), {
    target: { value: 'Mumbai' },
  });
}

describe('AdminPlayersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({ role: 'super_admin' });
    addPlayer.mockResolvedValue(player);
    updatePlayer.mockResolvedValue(player);
    deletePlayer.mockResolvedValue(undefined);
    refreshPlayers.mockResolvedValue(undefined);
    setPlayerContext();
  });

  afterEach(cleanup);

  it('lists database player records and presents an empty state when none exist', () => {
    setPlayerContext({ players: [player] });
    const { rerender } = render(<AdminPlayersPage />);

    expect(screen.getByText('Asha Rao')).toBeTruthy();
    expect(screen.getByText('BWF-12345')).toBeTruthy();

    setPlayerContext();
    rerender(<AdminPlayersPage />);
    expect(screen.getByText('No player records yet.')).toBeTruthy();
  });

  it('creates, updates, and deletes through the context CRUD operations', async () => {
    setPlayerContext({ players: [player] });
    render(<AdminPlayersPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Register Player' }));
    fillNewPlayerForm();
    const createButtons = screen.getAllByRole('button', { name: 'Register Player' });
    fireEvent.click(createButtons[createButtons.length - 1]);

    await waitFor(() => expect(addPlayer).toHaveBeenCalledWith(
      expect.objectContaining({
        full_name: 'Riya Shah',
        player_identifier: 'BWF-54321',
        city: 'Mumbai',
      })
    ));
    expect(await screen.findByText('Player registered.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Edit Asha Rao' }));
    fireEvent.change(screen.getByPlaceholderText('e.g. Lakshya Sen'), {
      target: { value: 'Asha R.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => expect(updatePlayer).toHaveBeenCalledWith(
      'player-1',
      expect.objectContaining({ full_name: 'Asha R.' })
    ));

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Asha Rao' }));
    await waitFor(() => expect(deletePlayer).toHaveBeenCalledWith('player-1'));
    expect(confirmSpy).toHaveBeenCalledOnce();
    expect(await screen.findByText('Player deleted.')).toBeTruthy();
    confirmSpy.mockRestore();
  });

  it('shows loading and retry states, and clearly surfaces Tournament Admin RLS denial', async () => {
    setPlayerContext({
      playersLoading: true,
      playersError: 'Unable to load players.',
    });
    mockUseAuth.mockReturnValue({ role: 'tournament_admin' });
    render(<AdminPlayersPage />);

    expect(screen.getByText('Loading player records…')).toBeTruthy();
    expect(screen.getByText(/restrict player creation to Super Admins/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refreshPlayers).toHaveBeenCalledOnce();

    setPlayerContext({ players: [] });
    addPlayer.mockRejectedValueOnce(
      new Error('The database row policy (RLS) denied this player create. Player creation is restricted to Super Admins.')
    );
    fireEvent.click(screen.getByRole('button', { name: 'Register Player' }));
    fillNewPlayerForm();
    const createButtons = screen.getAllByRole('button', { name: 'Register Player' });
    fireEvent.click(createButtons[createButtons.length - 1]);

    expect(await screen.findByText(/RLS.*denied this player create/i)).toBeTruthy();
    expect(screen.getByText('Register New Athlete')).toBeTruthy();
  });
});
