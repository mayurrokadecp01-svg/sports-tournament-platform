import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Calendar,
  Radio,
  Clock,
  Eye,
  Search,
  Filter,
  UserCheck,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import { MatchStatus, MatchType } from '../../types/match';
import { MatchCategory } from '../../types/tournament';

export const AdminMatchesPage: React.FC = () => {
  const { matches, players, courts, users, scheduleMatch } = useTournament();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);

  // Form states
  const [roundName, setRoundName] = useState('Quarterfinal');
  const [category, setCategory] = useState<MatchCategory>('mens_singles');
  const [playerAId, setPlayerAId] = useState(players[0]?.id || '');
  const [playerBId, setPlayerBId] = useState(players[1]?.id || '');
  const [courtId, setCourtId] = useState(courts[0]?.id || '');
  const [scorerId, setScorerId] = useState(users.find((u) => u.role === 'scorer')?.id || users[0]?.id || '');
  const [scheduledTime, setScheduledTime] = useState(new Date().toISOString().slice(0, 16));

  const handleSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (playerAId === playerBId) {
      alert('Side A and Side B must be different athletes.');
      return;
    }

    const pA = players.find((p) => p.id === playerAId);
    const pB = players.find((p) => p.id === playerBId);
    const c = courts.find((ct) => ct.id === courtId);
    const s = users.find((u) => u.id === scorerId);

    scheduleMatch({
      tournament_id: 'tourney-1',
      tournament_name: 'National Badminton Open Championship 2026',
      category,
      match_type: 'singles',
      round_name: roundName,
      match_number: matches.length + 1,
      side_a: {
        id: `p_${Date.now()}_a`,
        name: pA?.full_name || 'Side A',
        isTeam: false,
        playerA: pA!,
        seed: pA?.seed,
        country: pA?.country || 'IND',
      },
      side_b: {
        id: `p_${Date.now()}_b`,
        name: pB?.full_name || 'Side B',
        isTeam: false,
        playerA: pB!,
        seed: pB?.seed,
        country: pB?.country || 'IND',
      },
      court_id: courtId,
      court_name: c?.name || 'Court 1',
      scheduled_time: new Date(scheduledTime).toISOString(),
      status: 'scheduled',
      scorer_id: scorerId,
      scorer_name: s?.full_name || 'Assigned Scorer',
      current_game: 1,
      games: [],
    });

    setModalOpen(false);
  };

  const filtered = useMemo(() => {
    return matches.filter((m) => {
      const matchesSearch =
        m.side_a.name.toLowerCase().includes(search.toLowerCase()) ||
        m.side_b.name.toLowerCase().includes(search.toLowerCase()) ||
        m.round_name.toLowerCase().includes(search.toLowerCase());
      const matchesStatus = statusFilter === 'all' || m.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [matches, search, statusFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Match Scheduler & Fixtures"
        description="Schedule tournament fixtures, allocate courts, assign official umpires, and trigger live scoring sessions."
        badge={
          <Badge variant="secondary" className="font-bold text-xs">
            {matches.length} FIXTURES
          </Badge>
        }
        actions={
          <Button onClick={() => setModalOpen(true)} className="bg-slate-900 hover:bg-slate-800 font-bold text-xs">
            <Plus className="h-4 w-4 mr-1.5" /> Schedule Fixture
          </Button>
        }
      />

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center bg-white p-4 rounded-2xl border border-slate-200">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search fixtures by player or round..."
            className="pl-9 text-xs"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {[
            { label: 'All', value: 'all' },
            { label: 'Live', value: 'live' },
            { label: 'Scheduled', value: 'scheduled' },
            { label: 'Completed', value: 'completed' },
          ].map((tab) => (
            <button
              key={tab.value}
              onClick={() => setStatusFilter(tab.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                statusFilter === tab.value
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Matches List */}
      <div className="space-y-3">
        {filtered.map((m) => (
          <Card key={m.id} className="border-slate-200 bg-white p-5 hover:shadow-xs transition-shadow">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      m.status === 'live'
                        ? 'live'
                        : m.status === 'completed'
                        ? 'default'
                        : 'outline'
                    }
                    className="text-[10px] font-bold"
                  >
                    {m.status.toUpperCase()}
                  </Badge>
                  <span className="text-xs font-bold text-slate-500">
                    Match #{m.match_number} • {m.round_name} • {m.category.replace('_', ' ').toUpperCase()}
                  </span>
                </div>

                <div className="text-base font-bold text-slate-900 flex items-center gap-3">
                  <span>{m.side_a.name} ({m.side_a.country || 'IND'})</span>
                  <span className="text-xs text-slate-400 font-normal">vs</span>
                  <span>{m.side_b.name} ({m.side_b.country || 'MAS'})</span>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    {new Date(m.scheduled_time).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                  </span>
                  <span>{m.court_name}</span>
                  <span className="flex items-center gap-1 text-slate-600">
                    <UserCheck className="h-3.5 w-3.5 text-blue-500" />
                    Umpire: {m.scorer_name || 'Unassigned'}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 shrink-0">
                <Link to={`/admin/matches/${m.id}`}>
                  <Button variant="outline" size="sm" className="text-xs h-8">
                    Assignment & Details
                  </Button>
                </Link>
                {m.status === 'live' || m.status === 'ready' || m.status === 'scheduled' ? (
                  <Link to={`/admin/scoring/${m.id}`}>
                    <Button size="sm" className="bg-red-600 hover:bg-red-500 font-bold text-xs h-8">
                      <Radio className="h-3.5 w-3.5 mr-1" />
                      Score Desk
                    </Button>
                  </Link>
                ) : (
                  <Link to={`/live/${m.id}`}>
                    <Button variant="outline" size="sm" className="text-xs h-8">
                      <Eye className="h-3.5 w-3.5 mr-1" /> Board
                    </Button>
                  </Link>
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Schedule Match Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Schedule Match Fixture"
        description="Assign competitors, round, scheduled time, court allocation, and official scorer."
      >
        <form onSubmit={handleSchedule} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Round *</label>
              <select
                value={roundName}
                onChange={(e) => setRoundName(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                <option value="Round of 32">Round of 32</option>
                <option value="Round of 16">Round of 16</option>
                <option value="Quarterfinal">Quarterfinal</option>
                <option value="Semifinal">Semifinal</option>
                <option value="Bronze Medal Match">Bronze Medal Match</option>
                <option value="Final">Final</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as any)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                <option value="mens_singles">Men's Singles</option>
                <option value="womens_singles">Women's Singles</option>
                <option value="mens_doubles">Men's Doubles</option>
                <option value="womens_doubles">Women's Doubles</option>
                <option value="mixed_doubles">Mixed Doubles</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Side A Player *</label>
              <select
                value={playerAId}
                onChange={(e) => setPlayerAId(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.country || 'IND'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Side B Player *</label>
              <select
                value={playerBId}
                onChange={(e) => setPlayerBId(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.country || 'IND'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Court Allocation</label>
              <select
                value={courtId}
                onChange={(e) => setCourtId(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                {courts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.is_available ? '' : '(Unavailable)'}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Assigned Scorer / Umpire</label>
              <select
                value={scorerId}
                onChange={(e) => setScorerId(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name} ({u.role.replace('_', ' ')})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">Scheduled Time</label>
            <Input
              type="datetime-local"
              value={scheduledTime}
              onChange={(e) => setScheduledTime(e.target.value)}
              required
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" className="bg-slate-900 hover:bg-slate-800 font-bold">
              Schedule Fixture
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
