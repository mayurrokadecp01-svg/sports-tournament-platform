import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Trophy,
  Calendar,
  MapPin,
  MoreVertical,
  Search,
  Edit2,
  Trash2,
  ExternalLink,
  Layers,
} from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import { Tournament, TournamentFormat, TournamentStatus } from '../../types/tournament';

export const AdminTournamentsPage: React.FC = () => {
  const { tournaments, addTournament, updateTournament, deleteTournament } = useTournament();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTournament, setEditingTournament] = useState<Tournament | null>(null);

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

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !venue.trim() || !city.trim()) {
      alert('Please fill out Tournament Name, Venue, and City.');
      return;
    }

    if (editingTournament) {
      updateTournament(editingTournament.id, {
        name,
        venue,
        city,
        start_date: startDate,
        end_date: endDate,
        format,
        status,
        total_courts: courtsCount,
        description,
      });
    } else {
      addTournament({
        name,
        slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        venue,
        city,
        country: 'India',
        start_date: startDate,
        end_date: endDate,
        sport: 'badminton',
        format,
        status,
        total_courts: courtsCount,
        total_players: 0,
        total_matches: 0,
        organizer: 'National Badminton Association',
        description,
        categories: [
          {
            id: `cat-${Date.now()}-1`,
            tournament_id: '',
            name: "Men's Singles",
            category: 'mens_singles',
            max_participants: 32,
            prize_pool: '$5,000',
            status: 'open',
          },
          {
            id: `cat-${Date.now()}-2`,
            tournament_id: '',
            name: "Women's Singles",
            category: 'womens_singles',
            max_participants: 32,
            prize_pool: '$5,000',
            status: 'open',
          },
        ],
      });
    }

    setModalOpen(false);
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
        description="Configure championship brackets, competition venues, court distributions, and tournament categories."
        actions={
          <Button onClick={openCreateModal} className="bg-slate-900 hover:bg-slate-800 font-bold text-xs">
            <Plus className="h-4 w-4 mr-1.5" /> Create Tournament
          </Button>
        }
      />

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
        {filtered.map((t) => (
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
                  <span>{t.categories.length} Categories</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 shrink-0">
                <Link to={`/admin/tournaments/${t.id}`}>
                  <Button variant="outline" size="sm" className="text-xs font-semibold h-8">
                    <Layers className="h-3.5 w-3.5 mr-1" />
                    Categories & Draws
                  </Button>
                </Link>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openEditModal(t)}
                  className="text-xs h-8 text-slate-600 hover:text-slate-900"
                >
                  <Edit2 className="h-3.5 w-3.5 mr-1" /> Edit
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (confirm(`Are you sure you want to delete tournament "${t.name}"?`)) {
                      deleteTournament(t.id);
                    }
                  }}
                  className="text-xs h-8 text-red-600 hover:bg-red-50 hover:text-red-700 border-red-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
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
                onChange={(e) => setFormat(e.target.value as any)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                <option value="single_elimination">Knockout</option>
                <option value="round_robin">Round Robin</option>
                <option value="group_stage_knockout">Group + Knockout</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as any)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                <option value="upcoming">Upcoming</option>
                <option value="ongoing">Ongoing</option>
                <option value="completed">Completed</option>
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
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" className="bg-slate-900 hover:bg-slate-800 font-bold">
              {editingTournament ? 'Update Tournament' : 'Create Tournament'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
