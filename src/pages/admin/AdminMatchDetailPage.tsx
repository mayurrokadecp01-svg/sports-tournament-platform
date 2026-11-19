import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Radio,
  UserCheck,
  CheckCircle2,
  Clock,
  Layers,
  Trophy,
} from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent } from '../../components/ui/card';
import { MatchStatus } from '../../types/match';

export const AdminMatchDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { matches, courts, users, updateMatch, assignScorer, updateMatchStatus } = useTournament();

  const match = matches.find((m) => m.id === id) || matches[0];

  const [selectedCourtId, setSelectedCourtId] = useState(match.court_id || courts[0]?.id || '');
  const [selectedScorerId, setSelectedScorerId] = useState(match.scorer_id || users[0]?.id || '');
  const [status, setStatus] = useState<MatchStatus>(match.status);

  const handleSaveAssignments = () => {
    const c = courts.find((court) => court.id === selectedCourtId);
    const u = users.find((user) => user.id === selectedScorerId);

    updateMatch(match.id, {
      court_id: selectedCourtId,
      court_name: c?.name || match.court_name,
      scorer_id: selectedScorerId,
      scorer_name: u?.full_name || match.scorer_name,
      status,
    });

    alert('Match assignments and status updated successfully.');
  };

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
        description={`${match.round_name} • ${match.category.replace('_', ' ').toUpperCase()} • ${match.tournament_name || 'National Open 2026'}`}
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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Match Information */}
        <Card className="border-slate-200 bg-white p-5 space-y-4">
          <h3 className="text-base font-bold text-slate-900">Competitors & Fixture Data</h3>
          <div className="space-y-3 text-xs">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Side A</span>
                <span className="font-bold text-slate-900 text-sm">{match.side_a.name}</span>
                <span className="text-slate-500 block">{match.side_a.country || 'IND'}</span>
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
                <span className="text-slate-500 block">{match.side_b.country || 'MAS'}</span>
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
                onChange={(e) => setSelectedCourtId(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
                {courts.map((c) => (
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
                onChange={(e) => setSelectedScorerId(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white"
              >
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
                onChange={(e) => setStatus(e.target.value as MatchStatus)}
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
              <Button onClick={handleSaveAssignments} className="w-full bg-slate-900 hover:bg-slate-800 font-bold text-xs">
                Save Match Operational Updates
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};
