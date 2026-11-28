import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Calendar,
  Radio,
  Eye,
  Search,
  UserCheck,
} from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import { MatchCategory } from '../../types/tournament';

export const AdminMatchesPage: React.FC = () => {
  const { tournaments, matches, players, teams, courts, users, scheduleMatch, matchesLoading, matchesError, refreshMatches, playersError, courtsError, teamsError, teamsLoading } = useTournament();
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
  const [tournamentId, setTournamentId] = useState('');
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const doubles = category.endsWith('doubles');
  const competitors = doubles
    ? teams.filter((team) => team.tournament_id === (tournamentId || tournaments[0]?.id) && team.category === category)
    : players;

  const selectedSideAId = competitors.some((competitor) => competitor.id === playerAId) ? playerAId : competitors[0]?.id ?? '';
  const selectedSideBId = competitors.some((competitor) => competitor.id === playerBId) ? playerBId : competitors[1]?.id ?? '';
  const scopedCourts = courts.filter((court) => court.tournament_id === (tournamentId || tournaments[0]?.id));
  const selectedCourtId = scopedCourts.some((court) => court.id === courtId) ? courtId : scopedCourts[0]?.id ?? '';
  const defaultScorerId = users.find((user) => user.role === 'scorer')?.id ?? '';
  const selectedScorerId = users.some((user) => user.id === scorerId) ? scorerId : defaultScorerId;

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setScheduleError(null);
    const tournament = tournaments.find((record) => record.id === (tournamentId || tournaments[0]?.id));
    if (!tournament) return setScheduleError('Create or select a tournament before scheduling a fixture.');
    if (selectedSideAId === selectedSideBId) {
      return setScheduleError(doubles ? 'Side A and Side B must be different teams.' : 'Side A and Side B must be different athletes.');
    }

    const competitorA = competitors.find((p) => p.id === selectedSideAId);
    const competitorB = competitors.find((p) => p.id === selectedSideBId);
    const teamA = doubles && competitorA && 'players' in competitorA ? competitorA : undefined;
    const teamB = doubles && competitorB && 'players' in competitorB ? competitorB : undefined;
    const pA = teamA ? teamA.players?.[0] : competitorA && 'full_name' in competitorA ? competitorA : undefined;
    const pB = teamB ? teamB.players?.[0] : competitorB && 'full_name' in competitorB ? competitorB : undefined;
    const c = scopedCourts.find((ct) => ct.id === selectedCourtId);
    const s = users.find((u) => u.id === selectedScorerId);

    if (!competitorA || !competitorB || !pA || !pB) return setScheduleError(doubles ? 'Select two registered teams.' : 'Select two database-backed players.');
    if (!c) return setScheduleError('Select a court from the selected tournament.');
    setSaving(true);
    try {

    await scheduleMatch({
      tournament_id: tournament.id,
      tournament_name: tournament.name,
      category,
      category_id: tournament.categories.find((record) => record.category === category)?.id ?? null,
      match_type: doubles ? 'doubles' : 'singles',
      round_name: roundName,
      match_number: matches.filter((match) => match.tournament_id === tournament.id).length + 1,
      side_a: {
        id: doubles ? competitorA.id : pA.id,
        name: teamA?.name ?? pA.full_name,
        isTeam: doubles,
        playerA: pA as import('../../types/player').Player,
        ...(teamA?.players?.[1] ? { playerB: teamA.players[1] } : {}),
        seed: teamA?.seed ?? pA.seed,
        country: pA.country,
      },
      side_b: {
        id: doubles ? competitorB.id : pB.id,
        name: teamB?.name ?? pB.full_name,
        isTeam: doubles,
        playerA: pB as import('../../types/player').Player,
        ...(teamB?.players?.[1] ? { playerB: teamB.players[1] } : {}),
        seed: teamB?.seed ?? pB.seed,
        country: pB.country,
      },
      court_id: selectedCourtId,
      court_name: c.name,
      scheduled_time: new Date(scheduledTime).toISOString(),
      status: 'scheduled',
      scorer_id: selectedScorerId,
      scorer_name: s?.full_name,
      current_game: 1,
      games: [],
    });

    setModalOpen(false);
    } catch (error) {
      setScheduleError(error instanceof Error ? error.message : 'Unable to schedule this fixture.');
    } finally {
      setSaving(false);
    }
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

      {(matchesError || playersError || courtsError || teamsError) && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{[matchesError, playersError, courtsError, teamsError].filter(Boolean).join(' ')} <button className="ml-2 underline" onClick={() => void refreshMatches()}>Retry matches</button></div>}
      {scheduleError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{scheduleError}</div>}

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
        {matchesLoading && <p role="status" className="text-sm text-slate-500">Loading matches from Supabase…</p>}
        {!matchesLoading && !matchesError && filtered.length === 0 && <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">No matches have been scheduled.</p>}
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
                  <span>{m.side_a.name} ({m.side_a.country || '—'})</span>
                  <span className="text-xs text-slate-400 font-normal">vs</span>
                  <span>{m.side_b.name} ({m.side_b.country || '—'})</span>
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
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">Tournament *</label>
            <select required value={tournamentId || tournaments[0]?.id || ''} onChange={(e) => { setTournamentId(e.target.value); setCourtId(''); }} className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white">
              {tournaments.map((tournament) => <option key={tournament.id} value={tournament.id}>{tournament.name}</option>)}
            </select>
          </div>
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
                onChange={(e) => setCategory(e.target.value as MatchCategory)}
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
              <label className="text-xs font-bold text-slate-700 block mb-1">Side A {doubles ? 'Team' : 'Player'} *</label>
              <select
                value={selectedSideAId}
                onChange={(e) => setPlayerAId(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                {competitors.map((p) => (
                  <option key={p.id} value={p.id}>
                    {'name' in p ? p.name : `${p.full_name} (${p.country || '—'})`}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Side B {doubles ? 'Team' : 'Player'} *</label>
              <select
                value={selectedSideBId}
                onChange={(e) => setPlayerBId(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                {competitors.map((p) => (
                  <option key={p.id} value={p.id}>
                    {'name' in p ? p.name : `${p.full_name} (${p.country || '—'})`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Court Allocation</label>
              <select
                value={selectedCourtId}
                onChange={(e) => setCourtId(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                {scopedCourts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.is_available ? '' : '(Unavailable)'}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Assigned Scorer / Umpire</label>
              <select
                value={selectedScorerId}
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
            <Button type="submit" disabled={saving || competitors.length < 2 || tournaments.length === 0 || (doubles && teamsLoading)} className="bg-slate-900 hover:bg-slate-800 font-bold">
              Schedule Fixture
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
