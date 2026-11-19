import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Trophy,
  Calendar,
  MapPin,
  Plus,
  Trash2,
  Users,
  Layers,
  Medal,
} from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import { MatchCategory } from '../../types/tournament';

export const AdminTournamentDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { tournaments, updateTournament } = useTournament();

  const tournament = tournaments.find((t) => t.id === id) || tournaments[0];
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);

  // New Category form state
  const [categoryName, setCategoryName] = useState('');
  const [categoryType, setCategoryType] = useState<MatchCategory>('mens_singles');
  const [maxParticipants, setMaxParticipants] = useState(32);
  const [entryFee, setEntryFee] = useState(50);
  const [prizePool, setPrizePool] = useState('$5,000');

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryName.trim()) return;

    const newCategory = {
      id: `cat-${Date.now()}`,
      tournament_id: tournament.id,
      name: categoryName,
      category: categoryType,
      max_participants: maxParticipants,
      entry_fee: entryFee,
      prize_pool: prizePool,
      status: 'open' as const,
    };

    updateTournament(tournament.id, {
      categories: [...tournament.categories, newCategory],
    });

    setCategoryName('');
    setCategoryModalOpen(false);
  };

  const handleDeleteCategory = (catId: string) => {
    if (confirm('Are you sure you want to remove this category?')) {
      updateTournament(tournament.id, {
        categories: tournament.categories.filter((c) => c.id !== catId),
      });
    }
  };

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
        description={`Tournament management: categories, registered bracket sizes, court allocations, and venue operations.`}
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
            onClick={() => setCategoryModalOpen(true)}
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

      {/* Categories Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">
            Tournament Categories & Divisions ({tournament.categories.length})
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tournament.categories.map((cat) => (
            <Card key={cat.id} className="border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <Badge variant="secondary" className="text-[10px] font-bold">
                  {cat.category.replace('_', ' ').toUpperCase()}
                </Badge>
                <button
                  onClick={() => handleDeleteCategory(cat.id)}
                  className="text-slate-400 hover:text-red-600 transition-colors"
                  title="Remove category"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 text-base">{cat.name}</h4>
                <div className="flex items-center gap-4 text-xs text-slate-500 mt-1">
                  <span>Capacity: {cat.max_participants} players</span>
                  <span>Fee: ${cat.entry_fee}</span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-emerald-600 font-bold">Prize: {cat.prize_pool}</span>
                <span className="text-slate-400 font-mono">Status: {cat.status}</span>
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* Add Category Modal */}
      <Modal
        isOpen={categoryModalOpen}
        onClose={() => setCategoryModalOpen(false)}
        title="Add Tournament Category"
        description="Configure a new division (e.g. Men's Singles, Mixed Doubles) for this tournament."
      >
        <form onSubmit={handleAddCategory} className="space-y-4">
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Category Name *
            </label>
            <Input
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
              placeholder="e.g. Under-19 Boys Singles"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Type</label>
              <select
                value={categoryType}
                onChange={(e) => setCategoryType(e.target.value as any)}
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
                value={maxParticipants}
                onChange={(e) => setMaxParticipants(parseInt(e.target.value) || 16)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Entry Fee ($)</label>
              <Input
                type="number"
                value={entryFee}
                onChange={(e) => setEntryFee(parseFloat(e.target.value) || 0)}
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Prize Pool</label>
              <Input
                value={prizePool}
                onChange={(e) => setPrizePool(e.target.value)}
                placeholder="e.g. $5,000"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" onClick={() => setCategoryModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" className="bg-slate-900 hover:bg-slate-800 font-bold">
              Add Category
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
