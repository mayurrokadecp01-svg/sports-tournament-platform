import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Radio, Eye } from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { PageHeader } from '../../components/shared/PageHeader';
import { Card, CardContent } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';

export const LiveScoresPage: React.FC = () => {
  const { matches, matchesLoading, matchesError, refreshMatches } = useTournament();
  const [filterCourt, setFilterCourt] = useState<string>('all');

  const liveMatches = matches.filter((m) => m.status === 'live');
  const filtered = filterCourt === 'all' ? liveMatches : liveMatches.filter((m) => m.court_id === filterCourt);
  const liveCourts = [...new Map(liveMatches.filter((match) => match.court_id).map((match) => [match.court_id!, match.court_name || 'Court'])).entries()];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <PageHeader
        title="Live Match Center"
        description="Real-time point-by-point scoreboards, server positions, set breakdowns, and chronological commentary feeds."
        badge={
          <Badge variant="live" className="px-2.5 py-1 text-xs">
            <Radio className="h-3.5 w-3.5 mr-1 animate-pulse" />
            {liveMatches.length} MATCHES LIVE
          </Badge>
        }
      />

      {/* Courts Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-500 mr-2 flex items-center gap-1">
          Court Filter:
        </span>
        <button
          onClick={() => setFilterCourt('all')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            filterCourt === 'all' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          All Active Courts ({liveMatches.length})
        </button>
        {liveCourts.map(([id, name]) => <button key={id} onClick={() => setFilterCourt(id)} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${filterCourt === id ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'}`}>{name}</button>)}
      </div>

      {matchesError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{matchesError} <button className="ml-2 underline" onClick={() => void refreshMatches()}>Retry</button></div>}
      {matchesLoading && <p role="status" className="text-sm text-slate-500">Loading live match records…</p>}
      {!matchesLoading && !matchesError && filtered.length === 0 && <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">No live matches are currently recorded.</div>}

      {/* Live Match Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {filtered.map((m) => (
          <Card key={m.id} className="border-blue-200 shadow-md bg-white overflow-hidden">
            <div className="bg-slate-900 px-5 py-3 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Badge variant="live" className="text-[10px]">
                  LIVE
                </Badge>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  {m.court_name} • {m.category.replace('_', ' ').toUpperCase()} ({m.round_name})
                </span>
              </div>
              <span className="text-xs font-mono text-lime-400 font-bold">
                Game {m.current_game} of 3
              </span>
            </div>

            <CardContent className="p-6 space-y-6">
              <div className="space-y-4">
                {/* Side A */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div>
                      <h4 className="font-bold text-slate-900 text-base">{m.side_a.name}</h4>
                      <span className="text-xs text-slate-500">{m.side_a.country || '—'} {m.side_a.seed && `• Seed ${m.side_a.seed}`}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-xs text-slate-400 font-mono space-x-1">
                      {m.games.slice(0, m.current_game - 1).map((g, idx) => (
                        <span key={idx}>({g.sideAScore})</span>
                      ))}
                    </div>
                    <span className="text-3xl font-black text-slate-900 font-mono">
                      {m.games[m.current_game - 1]?.sideAScore ?? 0}
                    </span>
                  </div>
                </div>

                {/* Side B */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="h-2.5 w-2.5 rounded-full bg-transparent" />
                    <div>
                      <h4 className="font-bold text-slate-900 text-base">{m.side_b.name}</h4>
                      <span className="text-xs text-slate-500">{m.side_b.country || '—'} {m.side_b.seed && `• Seed ${m.side_b.seed}`}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-xs text-slate-400 font-mono space-x-1">
                      {m.games.slice(0, m.current_game - 1).map((g, idx) => (
                        <span key={idx}>({g.sideBScore})</span>
                      ))}
                    </div>
                    <span className="text-3xl font-black text-slate-700 font-mono">
                      {m.games[m.current_game - 1]?.sideBScore ?? 0}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500 truncate max-w-[220px]">
                  Umpire: {m.scorer_name || 'Unassigned'}
                </span>
                <Link to={`/live/${m.id}`}>
                  <Button size="sm" className="bg-blue-600 hover:bg-blue-500 font-bold text-xs h-8">
                    <Eye className="h-3.5 w-3.5 mr-1" />
                    Full Scoreboard
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
};
