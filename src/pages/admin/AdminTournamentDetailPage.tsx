import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Edit2,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import type { MatchCategory, TournamentCategory } from '../../types/tournament';
import { Alert, AlertDescription, AlertTitle } from '../../components/ui/alert';
import { useAuth } from '../../context/AuthContext';
import { useScopedAction } from '../../hooks/useScopedAction';
import {
  createTournamentCategory,
  deleteTournamentCategory,
  updateTournamentCategory,
} from '../../services/tournamentCategoryService';

export const AdminTournamentDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const {
    tournaments,
    tournamentsLoading,
    tournamentsError,
    refreshTournaments,
  } = useTournament();
  const { user, role } = useAuth();

  const tournament = tournaments.find((t) => t.id === id);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<TournamentCategory | null>(null);
  const [categoryName, setCategoryName] = useState('');
  const [categoryType, setCategoryType] = useState<MatchCategory>('mens_singles');
  const [maxParticipants, setMaxParticipants] = useState(32);
  const [entryFee, setEntryFee] = useState(50);
  const [prizePool, setPrizePool] = useState('$5,000');
  const [categoryStatus, setCategoryStatus] =
    useState<TournamentCategory['status']>('open');
  const actionScope = `${user?.id ?? ''}:${role ?? ''}:${id ?? ''}`;
  const {
    begin: beginAction,
    finish: finishAction,
    setError: setCategoryError,
    setSuccess: setCategorySuccess,
    clearFeedback,
    isCurrentScope,
    isPending,
    pendingTargetId,
    error: categoryError,
    success: categorySuccess,
  } = useScopedAction(actionScope);
  const categorySaving = isPending('save');
  const deletingCategoryId = pendingTargetId('delete');

  const openCreateCategory = () => {
    setEditingCategory(null);
    setCategoryName('');
    setCategoryType('mens_singles');
    setMaxParticipants(32);
    setEntryFee(0);
    setPrizePool('');
    setCategoryStatus('open');
    clearFeedback();
    setCategoryModalOpen(true);
  };

  const openEditCategory = (category: TournamentCategory) => {
    setEditingCategory(category);
    setCategoryName(category.name);
    setCategoryType(category.category);
    setMaxParticipants(category.max_participants);
    setEntryFee(category.entry_fee ?? 0);
    setPrizePool(category.prize_pool ?? '');
    setCategoryStatus(category.status);
    clearFeedback();
    setCategoryModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tournament) return;
    if (!categoryName.trim()) {
      setCategoryError('Category name is required.');
      return;
    }
    if (!Number.isInteger(maxParticipants) || maxParticipants < 1) {
      setCategoryError('Maximum participants must be a positive whole number.');
      return;
    }
    if (!Number.isFinite(entryFee) || entryFee < 0) {
      setCategoryError('Entry fee must be zero or a positive number.');
      return;
    }

    const requestId = beginAction('save');
    const scope = actionScope;
    try {
      const input = {
        name: categoryName,
        category: categoryType,
        max_participants: maxParticipants,
        entry_fee: entryFee,
        prize_pool: prizePool,
        status: categoryStatus,
      };
      if (editingCategory) {
        await updateTournamentCategory(tournament.id, editingCategory.id, input);
      } else {
        await createTournamentCategory(tournament.id, input);
      }
      await refreshTournaments();
      if (isCurrentScope(scope)) {
        setCategorySuccess(editingCategory ? 'Category changes saved.' : 'Category created.');
        setCategoryModalOpen(false);
        setEditingCategory(null);
      }
    } catch (error) {
      setCategoryError(
        error instanceof Error ? error.message : 'Unable to save tournament category.'
      );
    } finally {
      finishAction(requestId);
    }
  };

  const handleDeleteCategory = async (category: TournamentCategory) => {
    if (!tournament) return;
    const confirmed = confirm(
      `Delete "${category.name}"? Registrations in this category will be deleted by the database. Categories referenced by matches or teams cannot be deleted.`
    );
    if (!confirmed) return;

    const requestId = beginAction('delete', category.id);
    const scope = actionScope;
    try {
      await deleteTournamentCategory(tournament.id, category.id);
      await refreshTournaments();
      if (isCurrentScope(scope)) {
        setCategorySuccess('Category deleted.');
      }
    } catch (error) {
      setCategoryError(
        error instanceof Error ? error.message : 'Unable to delete tournament category.'
      );
    } finally {
      finishAction(requestId);
    }
  };

  if (tournamentsLoading && !tournament) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-12 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading tournament...
      </div>
    );
  }

  if (tournamentsError && !tournament) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Unable to load tournament</AlertTitle>
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          <span>{tournamentsError}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void refreshTournaments()}>
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (!tournament) {
    return (
      <div className="space-y-4">
        <Link
          to="/admin/tournaments"
          className="inline-flex items-center text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="h-4 w-4 mr-1.5" /> Back to Tournaments List
        </Link>
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-slate-500">
          <h2 className="text-base font-bold text-slate-800">Tournament not found</h2>
          <p className="mt-1 text-xs">It may not be assigned to your account or no longer exist.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/admin/tournaments"
          className="inline-flex items-center text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="h-4 w-4 mr-1.5" /> Back to Tournaments List
        </Link>
      </div>

      <PageHeader
        title={tournament.name}
        description="Manage categories saved for this tournament."
        badge={
          <Badge
            variant={tournament.status === 'ongoing' ? 'success' : 'secondary'}
            className="text-xs font-bold"
          >
            {tournament.status.toUpperCase()}
          </Badge>
        }
        actions={
          <Button
            onClick={openCreateCategory}
            className="bg-slate-900 hover:bg-slate-800 font-bold text-xs"
          >
            <Plus className="h-4 w-4 mr-1.5" /> Add Category
          </Button>
        }
      />

      {/* Info overview */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 border-slate-200 bg-white">
          <span className="text-[11px] font-bold uppercase text-slate-400">Host Venue</span>
          <p className="font-bold text-slate-900 text-sm mt-1">{tournament.venue}</p>
          <span className="text-xs text-slate-500">{tournament.city}, {tournament.country}</span>
        </Card>
        <Card className="p-4 border-slate-200 bg-white">
          <span className="text-[11px] font-bold uppercase text-slate-400">Dates</span>
          <p className="font-bold text-slate-900 text-sm mt-1">{tournament.start_date} to {tournament.end_date}</p>
          <span className="text-xs text-slate-500">{tournament.format.replace('_', ' ').toUpperCase()}</span>
        </Card>
        <Card className="p-4 border-slate-200 bg-white">
          <span className="text-[11px] font-bold uppercase text-slate-400">Courts & Scorer Units</span>
          <p className="font-bold text-slate-900 text-sm mt-1">{tournament.total_courts} Courts Assigned</p>
          <span className="text-xs text-emerald-600 font-semibold">Active Match Center Ready</span>
        </Card>
      </div>

      {categorySuccess && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {categorySuccess}
        </div>
      )}
      {categoryError && !categoryModalOpen && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {categoryError}
        </div>
      )}

      {/* Persisted Categories */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">Tournament Categories</h3>
          {tournamentsLoading && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tournament.categories.map((cat) => (
            <Card key={cat.id} className="border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <Badge variant="secondary" className="text-[10px] font-bold">
                  {cat.category.replace('_', ' ').toUpperCase()}
                </Badge>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditCategory(cat)}
                    disabled={categorySaving || deletingCategoryId !== null}
                    className="text-slate-400 hover:text-blue-600 disabled:opacity-40"
                    aria-label={`Edit ${cat.name}`}
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteCategory(cat)}
                    disabled={categorySaving || deletingCategoryId !== null}
                    className="text-slate-400 hover:text-red-600 disabled:opacity-40"
                    aria-label={`Delete ${cat.name}`}
                  >
                    {deletingCategoryId === cat.id
                      ? <Loader2 className="h-4 w-4 animate-spin" />
                      : <Trash2 className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 text-base">{cat.name}</h4>
                <div className="flex items-center gap-4 text-xs text-slate-500 mt-1">
                  <span>Capacity: {cat.max_participants} players</span>
                  <span>Fee: ${cat.entry_fee ?? 0}</span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-emerald-600 font-bold">Prize: {cat.prize_pool || 'Not set'}</span>
                <span className="text-slate-400 font-mono">Status: {cat.status}</span>
              </div>
            </Card>
          ))}
          {tournament.categories.length === 0 && (
            <p className="text-sm text-slate-500">
              {tournamentsError
                ? 'Categories could not be loaded.'
                : 'No categories have been created for this tournament yet.'}
            </p>
          )}
        </div>
        {tournamentsError && tournament && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <span>{tournamentsError}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void refreshTournaments()}>
              <RefreshCw className="mr-1 h-3.5 w-3.5" /> Retry
            </Button>
          </div>
        )}
      </div>

      {/* Create/Edit Category Modal */}
      <Modal
        isOpen={categoryModalOpen}
        onClose={() => {
          if (!categorySaving) setCategoryModalOpen(false);
        }}
        title={editingCategory ? 'Edit Tournament Category' : 'Add Tournament Category'}
        description={`Changes are saved to ${tournament.name}.`}
      >
        <form onSubmit={handleSaveCategory} className="space-y-4">
          {categoryError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {categoryError}
            </div>
          )}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Category Name *
            </label>
            <Input
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
              placeholder="e.g. Under-19 Boys Singles"
              maxLength={100}
              disabled={categorySaving}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Type</label>
              <select
                value={categoryType}
                onChange={(e) => setCategoryType(e.target.value as MatchCategory)}
                disabled={categorySaving}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                <option value="mens_singles">Men's Singles</option>
                <option value="womens_singles">Women's Singles</option>
                <option value="mens_doubles">Men's Doubles</option>
                <option value="womens_doubles">Women's Doubles</option>
                <option value="mixed_doubles">Mixed Doubles</option>
                <option value="open">Open</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Max Participants</label>
              <Input
                type="number"
                min={1}
                value={maxParticipants}
                onChange={(e) => setMaxParticipants(e.target.value === '' ? 0 : Number(e.target.value))}
                disabled={categorySaving}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Entry Fee ($)</label>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={entryFee}
                onChange={(e) => setEntryFee(e.target.value === '' ? 0 : Number(e.target.value))}
                disabled={categorySaving}
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Prize Pool</label>
              <Input
                value={prizePool}
                onChange={(e) => setPrizePool(e.target.value)}
                placeholder="e.g. $5,000"
                maxLength={100}
                disabled={categorySaving}
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">Status</label>
            <select
              value={categoryStatus}
              onChange={(e) => setCategoryStatus(e.target.value as TournamentCategory['status'])}
              disabled={categorySaving}
              className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
            >
              <option value="open">Open</option>
              <option value="closed">Closed</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" onClick={() => setCategoryModalOpen(false)} disabled={categorySaving}>
              Cancel
            </Button>
            <Button type="submit" className="bg-slate-900 hover:bg-slate-800 font-bold" disabled={categorySaving || deletingCategoryId !== null}>
              {categorySaving
                ? 'Saving…'
                : editingCategory
                  ? 'Save Category'
                  : 'Create Category'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
