import React from 'react';
import { Link } from 'react-router-dom';
import { Radio, Activity, ArrowRight } from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { PageHeader } from '../../components/shared/PageHeader';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card } from '../../components/ui/card';

export const AdminScoringPage: React.FC = () => {
  const { matches, matchesLoading, matchesError, refreshMatches } = useTournament();

  const liveMatches = matches.filter((m) => m.status === 'live');
  const readyOrScheduled = matches.filter((m) => m.status === 'scheduled' || m.status === 'ready' || m.status === 'paused');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Official Umpire Live Scoring Hub"
        description="Launch full-screen court scoring consoles powered by the official BWF 21-point / 30-cap scoring rules engine with instant audit logging."
        badge={
          <Badge variant="live" className="text-xs px-2.5 py-1">
            <Radio className="h-3.5 w-3.5 mr-1 animate-pulse" />
            {liveMatches.length} COURTS SCORING LIVE
          </Badge>
        }
      />

      {matchesError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{matchesError} <button className="ml-2 underline" onClick={() => void refreshMatches()}>Retry</button></div>}
      {matchesLoading && <p role="status" className="text-sm text-slate-500">Loading match records…</p>}

      {/* Ongoing Live Matches available for scoring */}
      <div className="space-y-4">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Activity className="h-4 w-4 text-emerald-500" />
          Active Live Court Desks
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {liveMatches.map((m) => (
            <Card key={m.id} className="border-blue-200 bg-white p-5 space-y-4 shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge variant="live" className="text-[10px]">
                    LIVE
                  </Badge>
                  <span className="text-xs font-bold text-slate-700">{m.court_name}</span>
                </div>
                <span className="text-xs font-mono font-bold text-emerald-600">
                  Game {m.current_game} of 3
                </span>
              </div>

              <div className="py-2 space-y-2">
                <div className="flex items-center justify-between text-sm font-bold text-slate-900">
                  <span>{m.side_a.name}</span>
                  <span className="font-mono text-xl text-lime-600">
                    {m.games[m.current_game - 1]?.sideAScore ?? 0}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm font-bold text-slate-900">
                  <span>{m.side_b.name}</span>
                  <span className="font-mono text-xl text-blue-600">
                    {m.games[m.current_game - 1]?.sideBScore ?? 0}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">Umpire: {m.scorer_name}</span>
                <Link to={`/admin/scoring/${m.id}`}>
                  <Button size="sm" className="bg-red-600 hover:bg-red-500 text-white font-black text-xs h-8">
                    Open Umpire Console <ArrowRight className="h-3.5 w-3.5 ml-1" />
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* Upcoming matches ready to be scored */}
      <div className="space-y-4 pt-4 border-t border-slate-200">
        <h3 className="text-base font-bold text-slate-900">
          Scheduled Fixtures Ready for Court Activation ({readyOrScheduled.length})
        </h3>

        <div className="space-y-3">
          {readyOrScheduled.map((m) => (
            <Card key={m.id} className="border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-[10px]">
                    {m.status.toUpperCase()}
                  </Badge>
                  <span className="text-xs font-bold text-slate-500">
                    {m.court_name} • {m.round_name} • {m.category.replace('_', ' ').toUpperCase()}
                  </span>
                </div>
                <div className="text-sm font-bold text-slate-900">
                  {m.side_a.name} vs {m.side_b.name}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-500 font-medium">
                  {new Date(m.scheduled_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                <Link to={`/admin/scoring/${m.id}`}>
                  <Button size="sm" className="bg-slate-900 hover:bg-slate-800 font-bold text-xs h-8">
                    Initialize Scorer Console
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
};
