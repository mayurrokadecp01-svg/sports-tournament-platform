import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Radio,
  Share2,
  Check,
} from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { supabase } from '../../lib/supabase';
import { getMatchCommentary, getMatchScoreEvents } from '../../services/scoringService';
import type { MatchCommentary, ScoreEvent } from '../../types/scoring';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';

export const MatchLivePage: React.FC = () => {
  const { matchId } = useParams<{ matchId: string }>();
  const { matches, matchesLoading, matchesError, refreshMatches } = useTournament();
  const [copied, setCopied] = useState(false);
  const [commentary, setCommentary] = useState<MatchCommentary[]>([]);
  const [lastEvent, setLastEvent] = useState<ScoreEvent | null>(null);
  const [feedError, setFeedError] = useState<string | null>(null);

  const match = matches.find((m) => m.id === matchId);

  useEffect(() => {
    if (!matchId || !match) return;
    let active = true;
    const reloadFeed = async () => {
      try {
        const [events, commentaries] = await Promise.all([getMatchScoreEvents(matchId), getMatchCommentary(matchId)]);
        if (active) {
          setLastEvent(events.at(-1) ?? null);
          setCommentary(commentaries);
          setFeedError(null);
        }
      } catch (error) {
        if (active) setFeedError(error instanceof Error ? error.message : 'Unable to load the match timeline.');
      }
    };
    void reloadFeed();
    const channel = supabase.channel(`nvsport-public-match-${matchId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'score_events', filter: `match_id=eq.${matchId}` }, () => void reloadFeed())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'commentaries', filter: `match_id=eq.${matchId}` }, () => void reloadFeed())
      .subscribe((channelStatus) => { if (channelStatus === 'SUBSCRIBED') void reloadFeed(); });
    return () => { active = false; void supabase.removeChannel(channel); };
  }, [matchId, match]);

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (!match) return <div className="mx-auto max-w-7xl px-4 py-8 text-sm text-slate-600">{matchesLoading ? 'Loading match data…' : matchesError ? <span role="alert">{matchesError} <button className="underline" onClick={() => void refreshMatches()}>Retry</button></span> : 'This match is not publicly available.'}</div>;

  const isLive = match.status === 'live';
  const isCompleted = match.status === 'completed';

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Top Breadcrumb & Share Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          to="/live"
          className="inline-flex items-center text-xs sm:text-sm font-semibold text-slate-500 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="h-4 w-4 mr-1.5" /> Back to Live Match Center
        </Link>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleShare}
            className="gap-1.5 text-xs font-bold border-slate-300"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Share2 className="h-3.5 w-3.5" />}
            {copied ? 'Link Copied!' : 'Share Live URL'}
          </Button>
          <Link to={`/admin/scoring/${match.id}`}>
            <Button size="sm" variant="outline" className="text-xs font-bold border-blue-200 text-blue-600 hover:bg-blue-50">
              Scorer Console
            </Button>
          </Link>
        </div>
      </div>

      {/* Main Professional Stadium Scoreboard Display */}
      <div className="rounded-3xl bg-slate-950 text-white p-6 sm:p-10 shadow-2xl border border-slate-800 relative overflow-hidden">
        <div className="absolute right-0 top-0 -mt-12 -mr-12 h-80 w-80 rounded-full bg-blue-600/10 blur-3xl pointer-events-none" />

        {/* Top Info Bar */}
        <div className="flex flex-wrap items-center justify-between pb-6 border-b border-slate-800 gap-4">
          <div className="flex items-center gap-3">
            {isLive ? (
              <Badge variant="live" className="text-xs px-2.5 py-0.5">
                ● LIVE BROADCAST
              </Badge>
            ) : isCompleted ? (
              <Badge variant="default" className="text-xs bg-slate-800 text-slate-300">
                FINAL RESULT
              </Badge>
            ) : (
              <Badge variant="outline" className="text-xs border-slate-700 text-slate-400">
                SCHEDULED
              </Badge>
            )}
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
              {match.tournament_name || 'Tournament'}
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-400">
            <span className="flex items-center gap-1.5 text-emerald-400 font-mono">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              {match.court_name || 'Unassigned court'}
            </span>
            <span>•</span>
            <span className="font-semibold text-slate-300">
              {match.category.replace('_', ' ').toUpperCase()} ({match.round_name})
            </span>
          </div>
        </div>

        {/* Big Score Matrix */}
        <div className="py-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          {/* Side A */}
          <div className="md:col-span-5 flex items-center justify-between md:justify-start gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
                  {match.side_a.name}
                </h2>
                {isLive && lastEvent?.server_side === 'A' && <span className="h-3 w-3 rounded-full bg-lime-400 animate-ping" title="Serving" />}
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400 font-medium">
                <span className="bg-slate-800 px-2 py-0.5 rounded font-mono text-slate-300">
                  {match.side_a.country || '—'}
                </span>
                {match.side_a.seed && <span>Seed {match.side_a.seed}</span>}
              </div>
            </div>
            <div className="text-right md:ml-auto">
              <span className="text-6xl sm:text-7xl font-black font-mono text-lime-400">
                {match.games[match.current_game - 1]?.sideAScore ?? 0}
              </span>
            </div>
          </div>

          {/* Center Match Progression & Games */}
          <div className="md:col-span-2 text-center py-4 md:py-0 border-y md:border-y-0 md:border-x border-slate-800 space-y-2.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Game {match.current_game} of 3
            </span>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-slate-900 rounded-xl border border-slate-800 text-xs font-mono text-slate-300">
              {match.games.map((g, idx) => (
                <span
                  key={idx}
                  className={idx + 1 === match.current_game ? 'text-lime-400 font-bold' : 'text-slate-400'}
                >
                  ({g.sideAScore}-{g.sideBScore})
                </span>
              ))}
            </div>
            {match.current_game === 3 && (
              <span className="text-[11px] text-amber-400 font-bold block animate-pulse">
                Deciding Game (Ends swap at 11)
              </span>
            )}
          </div>

          {/* Side B */}
          <div className="md:col-span-5 flex items-center justify-between md:justify-end gap-4">
            <div className="text-left md:mr-auto">
              <span className="text-6xl sm:text-7xl font-black font-mono text-slate-200">
                {match.games[match.current_game - 1]?.sideBScore ?? 0}
              </span>
            </div>
            <div className="space-y-1 text-right">
              <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
                {match.side_b.name}
              </h2>
              {isLive && lastEvent?.server_side === 'B' && <span className="inline-block h-3 w-3 rounded-full bg-blue-400 animate-ping" title="Serving" />}
              <div className="flex items-center justify-end gap-2 text-xs text-slate-400 font-medium">
                {match.side_b.seed && <span>Seed {match.side_b.seed}</span>}
                <span className="bg-slate-800 px-2 py-0.5 rounded font-mono text-slate-300">
                  {match.side_b.country || '—'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Lower Stadium Info Banner */}
        <div className="pt-6 border-t border-slate-800/80 flex flex-wrap items-center justify-between text-xs text-slate-400 gap-4">
          <div className="flex items-center gap-2">
            <span className="text-slate-500 font-bold uppercase text-[10px]">Umpire:</span>
            <span className="text-slate-300">{match.scorer_name || 'Unassigned'}</span>
          </div>
          <div className="flex items-center gap-4">
            <span>Standard BWF 21-pt / 30-cap scoring rules</span>
            <span>•</span>
            <span>{match.status.toUpperCase()}</span>
          </div>
        </div>
      </div>

      {/* Two-Column Layout: Game Breakdown & Live Commentary Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Games Table */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-bold text-slate-900 flex items-center justify-between">
                <span>Set Breakdown</span>
                <span className="text-xs text-slate-500 font-normal">Best of 3 Sets</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="rounded-xl border border-slate-200 overflow-hidden text-xs">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase">
                    <tr>
                      <th className="p-3">Game</th>
                      <th className="p-3">{match.side_a.name}</th>
                      <th className="p-3">{match.side_b.name}</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {match.games.map((g, idx) => (
                      <tr key={idx} className={g.isCompleted ? 'bg-white' : 'bg-emerald-50/50 font-bold'}>
                        <td className="p-3 font-semibold text-slate-900">Game {g.gameNumber}</td>
                        <td className="p-3 font-mono text-sm">{g.sideAScore}</td>
                        <td className="p-3 font-mono text-sm">{g.sideBScore}</td>
                        <td className="p-3">
                          {g.isCompleted ? (
                            <span className="text-slate-500">Won by Side {g.winnerSide}</span>
                          ) : (
                            <span className="text-emerald-600 font-bold">In Progress</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/80 text-xs text-slate-600 space-y-1">
                <p className="font-bold text-slate-800">Match Rules:</p>
                <p>• Games played to 21 points with a minimum 2-point lead.</p>
                <p>• If tied 20-20, play continues to a maximum of 30 points (sudden death at 29-29).</p>
                <p>• Players switch ends at 11 points in the deciding 3rd set.</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Live Commentary Feed */}
        <div className="lg:col-span-7 space-y-4">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader className="pb-3 border-b border-slate-100">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Radio className="h-4 w-4 text-red-500 animate-pulse" />
                  Live Commentary & Timeline
                </CardTitle>
                <span className="text-xs text-slate-500 font-medium">Auto-updated without reload</span>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-3.5 max-h-[480px] overflow-y-auto">
              {feedError && <p role="alert" className="text-xs text-red-700">{feedError}</p>}
              {commentary.length === 0 && !feedError && <p className="text-xs text-slate-500">No commentary has been posted for this match.</p>}
              {commentary.map((item) => (
                <div key={item.id} className="flex gap-3 text-xs p-3 rounded-xl bg-white border border-slate-200 text-slate-700">
                  <span className="font-mono font-bold text-slate-500 shrink-0">{item.score_snapshot}</span>
                  <div><p>{item.text}</p><time className="mt-1 block text-[10px] text-slate-400">{new Date(item.created_at).toLocaleString()}</time></div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
