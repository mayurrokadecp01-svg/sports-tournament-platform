import React, { useState } from 'react';
import { Edit2, Loader2, Plus, Trash2 } from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { useAuth } from '../../context/AuthContext';
import { useTournamentScopedRecords } from '../../hooks/useTournamentScopedRecords';
import { useScopedAction } from '../../hooks/useScopedAction';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import type { MatchCategory } from '../../types/tournament';
import type { Team } from '../../types/player';
import { createTeamWithPlayers, deleteTeam, getTeamsByTournament, updateTeamWithPlayers } from '../../services/teamService';

const DOUBLES_CATEGORIES = [
  { value: 'mens_doubles', label: "Men's Doubles" },
  { value: 'womens_doubles', label: "Women's Doubles" },
  { value: 'mixed_doubles', label: 'Mixed Doubles' },
] as const;

type DoublesCategory = typeof DOUBLES_CATEGORIES[number]['value'];

function isDoublesCategory(category: MatchCategory): category is DoublesCategory {
  return DOUBLES_CATEGORIES.some((option) => option.value === category);
}

export const AdminTeamsPage: React.FC = () => {
  const {
    tournaments,
    tournamentsLoading,
    tournamentsError,
    refreshTournaments,
    players,
    playersLoading,
    playersError,
    refreshPlayers,
  } = useTournament();
  const { user, role } = useAuth();
  const [requestedTournamentId, setRequestedTournamentId] = useState('');
  const selectedTournamentId = tournaments.some(
    (tournament) => tournament.id === requestedTournamentId
  )
    ? requestedTournamentId
    : tournaments[0]?.id ?? '';
  const selectedTournament = tournaments.find((tournament) => tournament.id === selectedTournamentId);
  const {
    records: teams,
    loading: teamsLoading,
    error: teamsError,
    refresh: refreshTeams,
  } = useTournamentScopedRecords(
    selectedTournamentId || null,
    getTeamsByTournament,
    'teams'
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [teamName, setTeamName] = useState('');
  const [category, setCategory] = useState<DoublesCategory>('mens_doubles');
  const [player1Id, setPlayer1Id] = useState('');
  const [player2Id, setPlayer2Id] = useState('');
  const [seed, setSeed] = useState('');
  const actionScope = `${user?.id ?? ''}:${role ?? ''}:${selectedTournamentId}`;
  const {
    begin: beginAction,
    finish: finishAction,
    setError: setOperationError,
    setSuccess: setSuccessMessage,
    clearFeedback,
    isCurrentScope,
    isPending,
    pendingTargetId,
    error: operationError,
    success: successMessage,
  } = useScopedAction(actionScope);
  const saving = isPending('save');
  const deletingTeamId = pendingTargetId('delete');

  const tournamentCategories =
    selectedTournament?.categories.filter((item) => isDoublesCategory(item.category)) ?? [];
  const canCreateTeam =
    Boolean(selectedTournament) &&
    tournamentCategories.length > 0 &&
    players.length >= 2 &&
    !playersLoading;

  const resetForm = () => {
    setEditingTeam(null);
    setTeamName('');
    const firstConfiguredCategory = DOUBLES_CATEGORIES.find((option) =>
      tournamentCategories.some((item) => item.category === option.value)
    );
    setCategory(firstConfiguredCategory?.value ?? 'mens_doubles');
    setPlayer1Id(players[0]?.id ?? '');
    setPlayer2Id(players[1]?.id ?? '');
    setSeed('');
    clearFeedback();
  };

  const openCreateModal = () => {
    resetForm();
    setModalOpen(true);
  };

  const openEditModal = (team: Team) => {
    setEditingTeam(team);
    setTeamName(team.name);
    setCategory(isDoublesCategory(team.category) ? team.category : 'mens_doubles');
    setPlayer1Id(team.player_ids[0] ?? '');
    setPlayer2Id(team.player_ids[1] ?? '');
    setSeed(team.seed === undefined ? '' : String(team.seed));
    clearFeedback();
    setModalOpen(true);
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedTournament) {
      setOperationError('Select a tournament before saving a team.');
      return;
    }
    if (player1Id === player2Id || !player1Id || !player2Id) {
      setOperationError('A doubles team requires two different players.');
      return;
    }
    if (!tournamentCategories.some((item) => item.category === category)) {
      setOperationError('Create or select a matching doubles category for this tournament first.');
      return;
    }

    const seedValue = seed.trim() === '' ? null : Number(seed);
    if (seedValue !== null && (!Number.isInteger(seedValue) || seedValue <= 0)) {
      setOperationError('Team seed must be a positive whole number.');
      return;
    }
    const player1 = players.find((player) => player.id === player1Id);
    const player2 = players.find((player) => player.id === player2Id);
    if (!player1 || !player2) {
      setOperationError('Select two players available to this account.');
      return;
    }

    const requestId = beginAction('save');
    const scope = actionScope;
    try {
      const input = {
        name: teamName.trim() || `${player1.full_name} / ${player2.full_name}`,
        category,
        seed: seedValue,
        player_ids: [player1Id, player2Id],
      };
      if (editingTeam) {
        await updateTeamWithPlayers(editingTeam.id, selectedTournament.id, input);
      } else {
        await createTeamWithPlayers({
          ...input,
          tournament_id: selectedTournament.id,
        });
      }
      await refreshTeams();
      if (isCurrentScope(scope)) {
        setSuccessMessage(editingTeam ? 'Team and membership changes saved.' : 'Doubles team created.');
        setModalOpen(false);
        setEditingTeam(null);
      }
    } catch (error) {
      setOperationError(error instanceof Error ? error.message : 'Unable to save team.');
    } finally {
      finishAction(requestId);
    }
  };

  const handleDelete = async (team: Team) => {
    if (!selectedTournament) return;
    const confirmed = confirm(
      `Delete "${team.name}" and its two memberships? Tournament registrations for this team will be removed; a match reference or active fixture may block deletion.`
    );
    if (!confirmed) return;

    const requestId = beginAction('delete', team.id);
    const scope = actionScope;
    try {
      await deleteTeam(team.id, selectedTournament.id);
      await refreshTeams();
      if (isCurrentScope(scope)) {
        setSuccessMessage('Team deleted.');
      }
    } catch (error) {
      setOperationError(error instanceof Error ? error.message : 'Unable to delete team.');
    } finally {
      finishAction(requestId);
    }
  };

  const loading = tournamentsLoading || teamsLoading || playersLoading;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Doubles Teams & Pairs"
        description="Manage tournament-scoped doubles teams and their two player memberships."
        badge={<Badge variant="secondary" className="font-bold text-xs">{teams.length} PAIRS</Badge>}
        actions={
          <Button
            onClick={openCreateModal}
            disabled={!canCreateTeam}
            className="bg-slate-900 hover:bg-slate-800 font-bold text-xs"
          >
            <Plus className="h-4 w-4 mr-1.5" /> Create Doubles Pair
          </Button>
        }
      />

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <label htmlFor="teams-tournament" className="mb-1 block text-xs font-bold text-slate-700">
          Tournament
        </label>
        <select
          id="teams-tournament"
          value={selectedTournamentId}
          onChange={(event) => setRequestedTournamentId(event.target.value)}
          disabled={tournamentsLoading || tournaments.length === 0}
          className="w-full max-w-xl rounded-lg border border-slate-300 bg-white p-2 text-sm"
        >
          <option value="">Select a tournament</option>
          {tournaments.map((tournament) => (
            <option key={tournament.id} value={tournament.id}>{tournament.name}</option>
          ))}
        </select>
      </div>

      {tournamentsError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span>{tournamentsError}</span>
          <Button type="button" variant="outline" onClick={() => void refreshTournaments()}>Retry tournaments</Button>
        </div>
      )}
      {playersError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span>{playersError}</span>
          <Button type="button" variant="outline" onClick={() => void refreshPlayers()}>Retry players</Button>
        </div>
      )}
      {teamsError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span>{teamsError}</span>
          <Button type="button" variant="outline" onClick={() => void refreshTeams()}>Retry teams</Button>
        </div>
      )}
      {operationError && !modalOpen && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {operationError}
        </div>
      )}
      {successMessage && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {successMessage}
        </div>
      )}

      {selectedTournament && tournamentCategories.length === 0 && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Create a persisted doubles category for {selectedTournament.name} before adding teams.
        </div>
      )}
      {players.length < 2 && !playersLoading && !playersError && selectedTournament && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Two players visible to this account are required. Tournament Admins can select only players visible under current RLS.
        </div>
      )}

      {!tournamentsLoading && tournaments.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500">
          No tournaments are available to this account. Create or request access to a tournament first.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {loading && teams.length === 0 ? (
            <Card className="p-8 text-center text-sm text-slate-500">Loading tournament teams…</Card>
          ) : teams.map((team) => (
            <Card key={team.id} className="space-y-4 border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Badge variant="secondary" className="font-bold text-[10px]">
                    {team.category.replace(/_/g, ' ').toUpperCase()}
                  </Badge>
                  {team.seed && <Badge variant="accent" className="ml-2 font-bold text-[10px]">Seed #{team.seed}</Badge>}
                  <h3 className="mt-2 text-base font-bold text-slate-900">{team.name}</h3>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    aria-label={`Edit ${team.name}`}
                    onClick={() => openEditModal(team)}
                    disabled={saving || deletingTeamId !== null}
                    className="text-slate-400 hover:text-blue-600 disabled:opacity-40"
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${team.name}`}
                    onClick={() => void handleDelete(team)}
                    disabled={saving || deletingTeamId !== null}
                    className="text-slate-400 hover:text-red-600 disabled:opacity-40"
                  >
                    {deletingTeamId === team.id
                      ? <Loader2 className="h-4 w-4 animate-spin" />
                      : <Trash2 className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-2 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs">
                {(team.players ?? []).map((player, index) => (
                  <div key={player.id} className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-700">Player {index + 1}: {player.full_name}</span>
                    <span className="font-mono text-slate-400">{player.player_identifier}</span>
                  </div>
                ))}
                {team.player_ids.length !== 2 && (
                  <span className="text-amber-800">This existing team has {team.player_ids.length} visible member(s).</span>
                )}
              </div>
            </Card>
          ))}
          {!loading && teams.length === 0 && (
            <Card className="p-8 text-center text-sm text-slate-500">
              No teams have been created for this tournament yet.
            </Card>
          )}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => {
          if (!saving) setModalOpen(false);
        }}
        title={editingTeam ? 'Edit Doubles Partnership' : 'Form Doubles Partnership'}
        description="Choose a configured doubles category and two distinct players. Changes are saved together."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {operationError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {operationError}
            </div>
          )}
          <div>
            <label htmlFor="team-name" className="mb-1 block text-xs font-bold text-slate-700">
              Doubles Pair Display Name
            </label>
            <Input
              id="team-name"
              value={teamName}
              onChange={(event) => setTeamName(event.target.value)}
              placeholder="Leave blank to use both player names"
              maxLength={255}
              disabled={saving}
            />
          </div>
          <div>
            <label htmlFor="team-category" className="mb-1 block text-xs font-bold text-slate-700">
              Category *
            </label>
            <select
              id="team-category"
              value={category}
              onChange={(event) => setCategory(event.target.value as DoublesCategory)}
              disabled={saving}
              className="w-full rounded-lg border border-slate-300 bg-white p-2 text-xs"
            >
              {tournamentCategories.map((item) => {
                const option = DOUBLES_CATEGORIES.find((candidate) => candidate.value === item.category);
                return option ? <option key={item.id} value={option.value}>{item.name} ({option.label})</option> : null;
              })}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[{ id: 'team-player-1', label: 'Player 1', value: player1Id, set: setPlayer1Id },
              { id: 'team-player-2', label: 'Player 2', value: player2Id, set: setPlayer2Id }].map((field) => (
              <div key={field.id}>
                <label htmlFor={field.id} className="mb-1 block text-xs font-bold text-slate-700">{field.label} *</label>
                <select
                  id={field.id}
                  value={field.value}
                  onChange={(event) => field.set(event.target.value)}
                  disabled={saving || playersLoading}
                  className="w-full rounded-lg border border-slate-300 bg-white p-2 text-xs"
                  required
                >
                  <option value="">Select player</option>
                  {players.map((player) => (
                    <option key={player.id} value={player.id}>
                      {player.full_name} ({player.player_identifier})
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <div>
            <label htmlFor="team-seed" className="mb-1 block text-xs font-bold text-slate-700">Tournament Seed</label>
            <Input
              id="team-seed"
              type="number"
              min={1}
              step={1}
              value={seed}
              onChange={(event) => setSeed(event.target.value)}
              placeholder="Optional"
              disabled={saving}
            />
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-100 pt-3">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" className="bg-slate-900 font-bold hover:bg-slate-800" disabled={saving || !canCreateTeam}>
              {saving ? 'Saving…' : editingTeam ? 'Save Team' : 'Create Team'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
