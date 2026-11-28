import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Search, Medal, ArrowRight } from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { PageHeader } from '../../components/shared/PageHeader';
import { Badge } from '../../components/ui/badge';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Button } from '../../components/ui/button';

export const ResultsPage: React.FC = () => {
  const { matches, tournaments, matchesLoading, matchesError, refreshMatches } = useTournament();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTournament, setSelectedTournament] = useState('all');

  const completedMatches = useMemo(() => {
    return matches.filter((m) => {
      const isCompleted = m.status === 'completed';
      const matchesSearch =
        m.side_a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.side_b.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.round_name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesTourney = selectedTournament === 'all' || m.tournament_id === selectedTournament;
      return isCompleted && matchesSearch && matchesTourney;
    });
  }, [matches, searchQuery, selectedTournament]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <PageHeader
        title="Tournament Results & Archive"
        description="Official match results, championship bracket outcomes, and historic set breakdowns."
        badge={
          <Badge variant="outline" className="font-bold text-xs">
            {completedMatches.length} FINAL RESULTS
          </Badge>
        }
      />

      {matchesError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{matchesError} <button className="ml-2 underline" onClick={() => void refreshMatches()}>Retry</button></div>}
      {matchesLoading && <p role="status" className="text-sm text-slate-500">Loading persisted results…</p>}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-4 justify-between items-stretch sm:items-center bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by player name or round..."
            className="pl-9 text-xs"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <select
            value={selectedTournament}
            onChange={(e) => setSelectedTournament(e.target.value)}
            className="text-xs font-semibold rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800"
          >
            <option value="all">All Tournaments</option>
            {tournaments.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Completed Results Cards */}
      {!matchesLoading && completedMatches.length === 0 ? (
        <Card className="p-12 text-center text-slate-500 border-slate-200">
          <Medal className="h-10 w-10 text-slate-400 mx-auto mb-2" />
          <h3 className="text-base font-bold text-slate-800">No completed matches found</h3>
          <p className="text-xs text-slate-500 mt-1">
            Matches currently in progress will appear here once officially concluded by umpires.
          </p>
        </Card>
      ) : completedMatches.length > 0 ? (
        <div className="space-y-4">
          {completedMatches.map((m) => {
            const winnerIsA = m.winner_side === 'A';
            const winnerIsB = m.winner_side === 'B';

            return (
              <Card key={m.id} className="border-slate-200 bg-white p-5 shadow-xs hover:shadow-sm transition-shadow">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="default" className="text-[10px] bg-slate-800">
                        FINAL
                      </Badge>
                      <span className="text-xs font-bold text-slate-500">
                        {m.tournament_name || 'Tournament'} • {m.round_name} • {m.category.replace('_', ' ').toUpperCase()}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {/* Side A */}
                      <div className="flex items-center gap-3">
                        {winnerIsA && <Medal className="h-4 w-4 text-amber-500 shrink-0" />}
                        <span className={`text-base ${winnerIsA ? 'font-black text-slate-900' : 'text-slate-600'}`}>
                          {m.side_a.name} ({m.side_a.country || '—'})
                        </span>
                        {winnerIsA && (
                          <Badge variant="success" className="text-[9px] px-1.5 py-0 font-bold">
                            WINNER
                          </Badge>
                        )}
                      </div>

                      {/* Side B */}
                      <div className="flex items-center gap-3">
                        {winnerIsB && <Medal className="h-4 w-4 text-amber-500 shrink-0" />}
                        <span className={`text-base ${winnerIsB ? 'font-black text-slate-900' : 'text-slate-600'}`}>
                          {m.side_b.name} ({m.side_b.country || '—'})
                        </span>
                        {winnerIsB && (
                          <Badge variant="success" className="text-[9px] px-1.5 py-0 font-bold">
                            WINNER
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Set scores & Action */}
                  <div className="flex sm:flex-col items-end justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2 text-xs font-mono font-bold text-slate-700 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
                      {m.games.map((g, idx) => (
                        <span key={idx}>
                          {g.sideAScore}-{g.sideBScore}
                          {idx < m.games.length - 1 && ', '}
                        </span>
                      ))}
                    </div>
                    <Link to={`/live/${m.id}`}>
                      <Button variant="outline" size="sm" className="text-xs h-8 font-semibold">
                        Match Details <ArrowRight className="h-3.5 w-3.5 ml-1" />
                      </Button>
                    </Link>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : null}
    </div>
  );
};
