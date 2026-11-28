import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Edit2, Loader2, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTournament } from '../../context/TournamentContext';
import { useTournamentScopedRecords } from '../../hooks/useTournamentScopedRecords';
import { useScopedAction } from '../../hooks/useScopedAction';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import type { Court } from '../../types/match';
import {
  createCourt,
  deleteCourt,
  getCourtsByTournament,
  updateCourt,
  updateCourtAvailability,
} from '../../services/courtService';

export const AdminCourtsPage: React.FC = () => {
  const { tournaments, tournamentsLoading, tournamentsError, refreshTournaments } = useTournament();
  const { user, role } = useAuth();
  const [requestedTournamentId, setRequestedTournamentId] = useState('');
  const selectedTournamentId = tournaments.some(
    (tournament) => tournament.id === requestedTournamentId
  )
    ? requestedTournamentId
    : tournaments[0]?.id ?? '';
  const selectedTournament = tournaments.find((tournament) => tournament.id === selectedTournamentId);
  const {
    records: courts,
    loading: courtsLoading,
    error: courtsError,
    refresh: refreshCourts,
  } = useTournamentScopedRecords(
    selectedTournamentId || null,
    getCourtsByTournament,
    'courts'
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCourt, setEditingCourt] = useState<Court | null>(null);
  const [courtName, setCourtName] = useState('');
  const [courtNumber, setCourtNumber] = useState('');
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
  const pendingCourtId =
    pendingTargetId('availability') ?? pendingTargetId('delete');

  const canCreateCourt = Boolean(selectedTournament);

  const resetForm = () => {
    setEditingCourt(null);
    setCourtName('');
    setCourtNumber(String((courts.at(-1)?.court_number ?? 0) + 1));
    clearFeedback();
  };

  const openCreateModal = () => {
    resetForm();
    setModalOpen(true);
  };

  const openEditModal = (court: Court) => {
    setEditingCourt(court);
    setCourtName(court.name);
    setCourtNumber(String(court.court_number));
    clearFeedback();
    setModalOpen(true);
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedTournament) {
      setOperationError('Select a tournament before saving a court.');
      return;
    }
    if (!courtNumber.trim() || !/^[1-9]\d*$/.test(courtNumber.trim())) {
      setOperationError('Court number must be a positive whole number.');
      return;
    }

    const requestId = beginAction('save');
    const scope = actionScope;
    try {
      const input = {
        name: courtName,
        court_number: Number(courtNumber),
      };
      if (editingCourt) {
        await updateCourt(editingCourt.id, selectedTournament.id, input);
      } else {
        await createCourt(selectedTournament.id, input);
      }
      await refreshCourts();
      if (isCurrentScope(scope)) {
        setSuccessMessage(editingCourt ? 'Court details saved.' : 'Court created.');
        setModalOpen(false);
        setEditingCourt(null);
      }
    } catch (error) {
      setOperationError(error instanceof Error ? error.message : 'Unable to save court.');
    } finally {
      finishAction(requestId);
    }
  };

  const handleAvailabilityChange = async (court: Court) => {
    if (!selectedTournament) return;
    const requestId = beginAction('availability', court.id);
    const scope = actionScope;
    try {
      await updateCourtAvailability(court.id, selectedTournament.id, !court.is_available);
      await refreshCourts();
      if (isCurrentScope(scope)) {
        setSuccessMessage(`${court.name} is now ${court.is_available ? 'under maintenance' : 'available'}.`);
      }
    } catch (error) {
      setOperationError(error instanceof Error ? error.message : 'Unable to update court availability.');
    } finally {
      finishAction(requestId);
    }
  };

  const handleDelete = async (court: Court) => {
    if (!selectedTournament) return;
    const confirmed = confirm(
      `Delete ${court.name}? Any match assigned to this court will lose its court assignment.`
    );
    if (!confirmed) return;

    const requestId = beginAction('delete', court.id);
    const scope = actionScope;
    try {
      await deleteCourt(court.id, selectedTournament.id);
      await refreshCourts();
      if (isCurrentScope(scope)) {
        setSuccessMessage(`${court.name} was deleted.`);
      }
    } catch (error) {
      setOperationError(error instanceof Error ? error.message : 'Unable to delete court.');
    } finally {
      finishAction(requestId);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Court & Station Management"
        description="Manage persisted courts and view the match assigned to each court in the database."
        badge={
          <Badge variant="secondary" className="font-bold text-xs">
            {courts.length} COURTS CONFIGURED
          </Badge>
        }
        actions={
          <Button
            onClick={openCreateModal}
            disabled={!canCreateCourt}
            className="bg-slate-900 hover:bg-slate-800 font-bold text-xs"
          >
            <Plus className="h-4 w-4 mr-1.5" /> Add Court
          </Button>
        }
      />

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <label htmlFor="courts-tournament" className="mb-1 block text-xs font-bold text-slate-700">
          Tournament
        </label>
        <select
          id="courts-tournament"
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
      {courtsError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span>{courtsError}</span>
          <Button type="button" variant="outline" onClick={() => void refreshCourts()}>Retry courts</Button>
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

      {!tournamentsLoading && tournaments.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500">
          No tournaments are available to this account. Create or request access to a tournament first.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
          {courtsLoading && courts.length === 0 ? (
            <Card className="p-8 text-center text-sm text-slate-500">Loading tournament courts…</Card>
          ) : courts.map((court) => (
            <Card
              key={court.id}
              className={`space-y-4 border-2 bg-white p-5 transition-all ${
                court.is_available ? 'border-slate-200' : 'border-amber-200 bg-amber-50/20'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="font-bold text-sm text-slate-900">{court.name}</span>
                  <p className="mt-1 text-xs text-slate-500">Court #{court.court_number}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    aria-label={`Edit ${court.name}`}
                    onClick={() => openEditModal(court)}
                    disabled={pendingCourtId !== null || saving}
                    className="text-slate-400 hover:text-blue-600 disabled:opacity-40"
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${court.name}`}
                    onClick={() => void handleDelete(court)}
                    disabled={pendingCourtId !== null || saving}
                    className="text-slate-400 hover:text-red-600 disabled:opacity-40"
                  >
                    {pendingCourtId === court.id
                      ? <Loader2 className="h-4 w-4 animate-spin" />
                      : <Trash2 className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleAvailabilityChange(court)}
                disabled={pendingCourtId !== null || saving}
                aria-label={`Set ${court.name} ${court.is_available ? 'under maintenance' : 'available'}`}
                className={`flex items-center gap-1 rounded-full px-2 py-1 text-xs font-bold transition-colors disabled:opacity-50 ${
                  court.is_available
                    ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                    : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                }`}
              >
                {court.is_available
                  ? <><CheckCircle2 className="h-3 w-3" /> Available</>
                  : <><AlertCircle className="h-3 w-3" /> Maintenance</>}
              </button>

              <div className="min-h-24 space-y-2 rounded-xl border border-slate-100 bg-slate-50 p-3">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Current Court State
                </span>
                {court.current_match ? (
                  <>
                    <div className="flex items-center gap-1.5">
                      {court.current_match.status === 'live' && (
                        <span className="h-2 w-2 animate-ping rounded-full bg-red-500" />
                      )}
                      <Badge variant={court.current_match.status === 'live' ? 'live' : 'secondary'} className="px-1 py-0 text-[9px]">
                        {court.current_match.status.toUpperCase()}
                      </Badge>
                      <span className="truncate text-xs font-bold text-slate-800">
                        {court.current_match.round_name}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-slate-900">
                      {court.current_match.side_a_name ?? 'Side A'} vs {court.current_match.side_b_name ?? 'Side B'}
                    </p>
                  </>
                ) : (
                  <p className="py-1 text-xs text-slate-500">No match is currently assigned in the database.</p>
                )}
              </div>
            </Card>
          ))}
          {!courtsLoading && courts.length === 0 && (
            <Card className="p-8 text-center text-sm text-slate-500">
              No courts have been configured for this tournament yet.
            </Card>
          )}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => {
          if (!saving) setModalOpen(false);
        }}
        title={editingCourt ? 'Edit Court Station' : 'Add Physical Court Station'}
        description={`Configure a court within ${selectedTournament?.name ?? 'the selected tournament'}. Court numbers must be unique within that tournament.`}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {operationError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {operationError}
            </div>
          )}
          <div>
            <label htmlFor="court-name" className="mb-1 block text-xs font-bold text-slate-700">Court Name *</label>
            <Input
              id="court-name"
              value={courtName}
              onChange={(event) => setCourtName(event.target.value)}
              placeholder="e.g. Court 5 (West Arena)"
              maxLength={100}
              required
              disabled={saving}
            />
          </div>
          <div>
            <label htmlFor="court-number" className="mb-1 block text-xs font-bold text-slate-700">Court Number *</label>
            <Input
              id="court-number"
              type="number"
              min={1}
              step={1}
              value={courtNumber}
              onChange={(event) => setCourtNumber(event.target.value)}
              required
              disabled={saving}
            />
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-100 pt-3">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" className="bg-slate-900 font-bold hover:bg-slate-800" disabled={saving || !canCreateCourt}>
              {saving ? 'Saving…' : editingCourt ? 'Save Court' : 'Add Court'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
