import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Calendar,
  MapPin,
  Search,
  Edit2,
  Trash2,
  Layers,
  Eye,
  EyeOff,
  Loader2,
} from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import { Tournament, TournamentFormat, TournamentStatus } from '../../types/tournament';
import { Alert, AlertDescription, AlertTitle } from '../../components/ui/alert';

export const AdminTournamentsPage: React.FC = () => {
  const {
    tournaments,
    tournamentsLoading,
    tournamentsError,
    refreshTournaments,
    addTournament,
    updateTournament,
    updateTournamentVisibility,
    deleteTournament,
  } = useTournament();
  const { user, profile } = useAuth();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTournament, setEditingTournament] = useState<Tournament | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyTournamentId, setBusyTournamentId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [venue, setVenue] = useState('');
  const [city, setCity] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [format, setFormat] = useState<TournamentFormat>('single_elimination');
  const [status, setStatus] = useState<TournamentStatus>('upcoming');
  const [courtsCount, setCourtsCount] = useState(4);
  const [description, setDescription] = useState('');

  const openCreateModal = () => {
    setEditingTournament(null);
    setFeedback(null);
    setOperationError(null);
    setName('');
    setVenue('');
    setCity('');
    setStartDate(new Date().toISOString().split('T')[0]);
    setEndDate(new Date(Date.now() + 5 * 86400000).toISOString().split('T')[0]);
    setFormat('single_elimination');
    setStatus('upcoming');
    setCourtsCount(4);
    setDescription('');
    setModalOpen(true);
  };

  const openEditModal = (t: Tournament) => {
    setEditingTournament(t);
    setFeedback(null);
    setOperationError(null);
    setName(t.name);
    setVenue(t.venue);
    setCity(t.city);
    setStartDate(t.start_date);
    setEndDate(t.end_date);
    setFormat(t.format);
    setStatus(t.status);
    setCourtsCount(t.total_courts);
    setDescription(t.description);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !venue.trim() || !city.trim()) {
      setOperationError('Please fill out Tournament Name, Venue, and City.');
      return;
    }

    setSaving(true);
    setOperationError(null);
    setFeedback(null);
    try {
      if (editingTournament) {
        await updateTournament(editingTournament.id, {
          name: name.trim(),
          venue: venue.trim(),
          city: city.trim(),
          start_date: startDate,
          end_date: endDate,
          format,
          status,
          total_courts: courtsCount,
          description: description.trim(),
        });
        setFeedback('Tournament updated successfully.');
      } else {
        if (!user?.id) {
          throw new Error('Your authenticated account is not available. Please sign in again.');
        }
        const organizer = profile?.organization?.trim() || profile?.full_name?.trim();
        if (!organizer) {
          throw new Error('Add an organization or full name to your profile before creating a tournament.');
        }

        await addTournament({
          name: name.trim(),
          venue: venue.trim(),
          city: city.trim(),
          country: 'India',
          start_date: startDate,
          end_date: endDate,
          sport: 'badminton',
          format,
          status,
          total_courts: courtsCount,
          total_players: 0,
          total_matches: 0,
          organizer,
          organizer_id: user.id,
          description: description.trim(),
          is_public: false,
        });
        setFeedback('Tournament created successfully as a private draft.');
      }

      setModalOpen(false);
    } catch (error) {
      setOperationError(error instanceof Error ? error.message : 'Unable to save tournament.');
    } finally {
      setSaving(false);
    }
  };

  const handleVisibilityToggle = async (tournament: Tournament) => {
    setBusyTournamentId(tournament.id);
    setOperationError(null);
    setFeedback(null);
    try {
      const publish = !tournament.is_public;
      await updateTournamentVisibility(tournament.id, publish);
      setFeedback(publish ? 'Tournament published.' : 'Tournament unpublished.');
    } catch (error) {
      setOperationError(error instanceof Error ? error.message : 'Unable to update tournament visibility.');
    } finally {
      setBusyTournamentId(null);
    }
  };

  const handleDelete = async (tournament: Tournament) => {
    if (!confirm(`Are you sure you want to delete tournament "${tournament.name}"?`)) return;

    setBusyTournamentId(tournament.id);
    setOperationError(null);
    setFeedback(null);
    try {
      await deleteTournament(tournament.id);
      setFeedback('Tournament deleted.');
    } catch (error) {
      setOperationError(error instanceof Error ? error.message : 'Unable to delete tournament.');
    } finally {
      setBusyTournamentId(null);
    }
  };

  const filtered = tournaments.filter(
    (t) =>
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.city.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tournament Administration"
        description="Create and manage tournament details. Category management is temporary and not saved."
        actions={
          <Button
            onClick={openCreateModal}
            className="bg-slate-900 hover:bg-slate-800 font-bold text-xs"
          >
            <Plus className="h-4 w-4 mr-1.5" /> Create Tournament
          </Button>
        }
      />

      {feedback && (
        <Alert variant="success">
          <AlertTitle>{feedback}</AlertTitle>
        </Alert>
      )}
      {operationError && (
        <Alert variant="destructive">
          <AlertTitle>Unable to complete tournament action</AlertTitle>
          <AlertDescription>{operationError}</AlertDescription>
        </Alert>
      )}
      {tournamentsError && (
        <Alert variant="destructive">
          <AlertTitle>Unable to load tournaments</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{tournamentsError}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void refreshTournaments()}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Filter and Search Bar */}
      <div className="flex items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tournaments by name or host city..."
            className="pl-9 text-xs"
          />
        </div>
        <span className="text-xs text-slate-500 font-semibold">{filtered.length} Tournaments</span>
      </div>

      {/* Tournaments List */}
      <div className="space-y-4">
        {tournamentsLoading ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-10 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading tournaments...
          </div>
        ) : tournamentsError && tournaments.length === 0 ? null : filtered.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            {tournaments.length === 0 ? 'No tournaments have been created yet.' : 'No tournaments match your search.'}
          </div>
        ) : filtered.map((t) => (
          <Card key={t.id} className="border-slate-200 bg-white p-5 hover:shadow-xs transition-shadow">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      t.status === 'ongoing'
                        ? 'success'
                        : t.status === 'upcoming'
                        ? 'secondary'
                        : 'outline'
                    }
                    className="text-[10px] font-bold"
                  >
                    {t.status.toUpperCase()}
                  </Badge>
                  <Badge variant={t.is_public ? 'success' : 'outline'} className="text-[10px] font-bold">
                    {t.is_public ? 'PUBLISHED' : 'PRIVATE'}
                  </Badge>
                  <span className="text-xs font-bold text-slate-500 uppercase">{t.sport}</span>
                  <span className="text-xs text-slate-400">• {t.format.replace('_', ' ')}</span>
                </div>

                <h3 className="text-lg font-bold text-slate-900">{t.name}</h3>

                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    {t.start_date} to {t.end_date}
                  </span>
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    {t.venue}, {t.city}
                  </span>
                  <span>{t.total_courts} Courts</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                <Link to={`/admin/tournaments/${t.id}`}>
                  <Button variant="outline" size="sm" className="text-xs font-semibold h-8">
                    <Layers className="h-3.5 w-3.5 mr-1" />
                    Temporary Categories
                  </Button>
                </Link>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busyTournamentId === t.id}
                  onClick={() => openEditModal(t)}
                  className="text-xs h-8 text-slate-600 hover:text-slate-900"
                >
                  <Edit2 className="h-3.5 w-3.5 mr-1" /> Edit
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busyTournamentId === t.id}
                  onClick={() => void handleVisibilityToggle(t)}
                  className="text-xs h-8"
                >
                  {busyTournamentId === t.id ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                  ) : t.is_public ? (
                    <EyeOff className="h-3.5 w-3.5 mr-1" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 mr-1" />
                  )}
                  {t.is_public ? 'Unpublish' : 'Publish'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busyTournamentId === t.id}
                  onClick={() => void handleDelete(t)}
                  className="text-xs h-8 text-red-600 hover:bg-red-50 hover:text-red-700 border-red-200"
                >
                  {busyTournamentId === t.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Create / Edit Tournament Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTournament ? 'Edit Tournament' : 'Create New Tournament'}
        description="Fill out the championship details. Categories and court schedules can be configured after creation."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {operationError && (
            <Alert variant="destructive">
              <AlertTitle>Unable to save tournament</AlertTitle>
              <AlertDescription>{operationError}</AlertDescription>
            </Alert>
          )}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Tournament Name *
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. All India Junior Badminton Trophy 2026"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Venue *</label>
              <Input
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Stadium / Arena Name"
                required
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">City *</label>
              <Input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Start Date</label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">End Date</label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Format</label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as TournamentFormat)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                <option value="single_elimination">Knockout</option>
                <option value="double_elimination">Double Elimination</option>
                <option value="round_robin">Round Robin</option>
                <option value="group_stage_knockout">Group + Knockout</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TournamentStatus)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                <option value="upcoming">Upcoming</option>
                <option value="ongoing">Ongoing</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Courts</label>
              <Input
                type="number"
                min={1}
                max={16}
                value={courtsCount}
                onChange={(e) => setCourtsCount(parseInt(e.target.value) || 1)}
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Tournament background, registration instructions, or prize details..."
              className="w-full rounded-lg border border-slate-300 p-2 text-xs text-slate-900 placeholder:text-slate-400"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" className="bg-slate-900 hover:bg-slate-800 font-bold" disabled={saving}>
              {saving ? 'Saving...' : editingTournament ? 'Update Tournament' : 'Create Tournament'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
