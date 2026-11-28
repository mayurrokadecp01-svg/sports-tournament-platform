import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Radio,
} from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card } from '../../components/ui/card';
import { MatchStatus } from '../../types/match';

export const AdminMatchDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { matches, matchesLoading, matchesError, refreshMatches, courts, users, updateMatchAssignments } = useTournament();

  const match = matches.find((m) => m.id === id);

  const [courtSelection, setCourtSelection] = useState<string | null>(null);
  const [scorerSelection, setScorerSelection] = useState<string | null>(null);
  const [statusSelection, setStatusSelection] = useState<MatchStatus | null>(null);
  const selectedCourtId = courtSelection ?? match?.court_id ?? '';
  const selectedScorerId = scorerSelection ?? match?.scorer_id ?? '';
  const status = statusSelection ?? match?.status ?? 'scheduled';
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleSaveAssignments = async () => {
    if (!match) return;
    const u = users.find((user) => user.id === selectedScorerId);
    setSaving(true);
    setFeedback(null);
    try {
      await updateMatchAssignments(match.id, {
        courtId: selectedCourtId || null,
        scorerId: selectedScorerId || null,
        scorerName: u?.full_name ?? null,
        status,
      });
      setFeedback('Match changes saved.');
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Unable to save match changes.');
    } finally { setSaving(false); }
  };

  if (!match) return <div role={matchesError ? 'alert' : 'status'} className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">{matchesError ? <>{matchesError} <button className="underline" onClick={() => void refreshMatches()}>Retry</button></> : matchesLoading ? 'Loading match from Supabase…' : matches.length === 0 ? 'No match was found. Return to the fixtures list and refresh the database records.' : 'This match is unavailable to your account.'}</div>;

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/admin/matches"
          className="inline-flex items-center text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="h-4 w-4 mr-1.5" /> Back to Fixtures List
        </Link>
      </div>

      <PageHeader
        title={`Match #${match.match_number}: ${match.side_a.name} vs ${match.side_b.name}`}
        description={`${match.round_name} • ${match.category.replace('_', ' ').toUpperCase()} • ${match.tournament_name || 'Tournament'}`}
        badge={
          <Badge
            variant={
              match.status === 'live'
                ? 'live'
                : match.status === 'completed'
                ? 'default'
                : 'outline'
            }
            className="text-xs font-bold"
          >
            {match.status.toUpperCase()}
          </Badge>
        }
        actions={
          <Link to={`/admin/scoring/${match.id}`}>
            <Button className="bg-red-600 hover:bg-red-500 text-white font-bold text-xs">
              <Radio className="h-3.5 w-3.5 mr-1" /> Open Live Umpire Console
            </Button>
          </Link>
        }
      />

      {feedback && <div role={feedback === 'Match changes saved.' ? 'status' : 'alert'} className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700">{feedback}</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Match Information */}
        <Card className="border-slate-200 bg-white p-5 space-y-4">
          <h3 className="text-base font-bold text-slate-900">Competitors & Fixture Data</h3>
          <div className="space-y-3 text-xs">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Side A</span>
                <span className="font-bold text-slate-900 text-sm">{match.side_a.name}</span>
                <span className="text-slate-500 block">{match.side_a.country || '—'}</span>
              </div>
              {match.side_a.seed && (
                <Badge variant="accent" className="text-[10px] text-slate-950 font-bold">
                  Seed #{match.side_a.seed}
                </Badge>
              )}
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Side B</span>
                <span className="font-bold text-slate-900 text-sm">{match.side_b.name}</span>
                <span className="text-slate-500 block">{match.side_b.country || '—'}</span>
              </div>
              {match.side_b.seed && (
                <Badge variant="secondary" className="text-[10px] font-bold">
                  Seed #{match.side_b.seed}
                </Badge>
              )}
            </div>

            <div className="pt-2 text-slate-500 space-y-1">
              <p>• Scheduled Time: {new Date(match.scheduled_time).toLocaleString()}</p>
              <p>• Tournament Format: Best of 3 sets to 21 points (30-point cap)</p>
            </div>
          </div>
        </Card>

        {/* Assignment & Status Controls */}
        <Card className="border-slate-200 bg-white p-5 space-y-4">
          <h3 className="text-base font-bold text-slate-900">Operations & Scorer Assignment</h3>

          <div className="space-y-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Court Station Allocation
              </label>
              <select
                value={selectedCourtId}
                onChange={(e) => setCourtSelection(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                {courts.filter((court) => court.tournament_id === match.tournament_id).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.is_available ? '(Available)' : '(Maintenance)'}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Assigned Umpire / Scorer
              </label>
              <select
                value={selectedScorerId}
                onChange={(e) => setScorerSelection(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                <option value="">Unassigned</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name} ({u.role.replace('_', ' ').toUpperCase()})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Match Operational Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatusSelection(e.target.value as MatchStatus)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                <option value="scheduled">Scheduled</option>
                <option value="ready">Ready (Warmup)</option>
                <option value="live">Live in Progress</option>
                <option value="paused">Paused (Medical / Rain)</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            <div className="pt-2">
              <Button disabled={saving} onClick={() => void handleSaveAssignments()} className="w-full bg-slate-900 hover:bg-slate-800 font-bold text-xs">
                Save Match Operational Updates
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};
