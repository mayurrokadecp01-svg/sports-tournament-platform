import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Radio,
  Share2,
  Activity,
  Trophy,
  Calendar,
  Clock,
  Check,
  Flame,
  Volume2,
  Eye,
  MapPin,
} from 'lucide-react';
import { useTournament } from '../../context/TournamentContext';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';

export const MatchLivePage: React.FC = () => {
  const { matchId } = useParams<{ matchId: string }>();
  const { matches } = useTournament();
  const [copied, setCopied] = useState(false);

  // Pick active match or fallback
  const match = matches.find((m) => m.id === matchId) || matches[0];

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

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
              {match.tournament_name || 'National Badminton Open 2026'}
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-400">
            <span className="flex items-center gap-1.5 text-emerald-400 font-mono">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              {match.court_name || 'Court 1'}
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
                {isLive && <span className="h-3 w-3 rounded-full bg-lime-400 animate-ping" title="Serving" />}
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400 font-medium">
                <span className="bg-slate-800 px-2 py-0.5 rounded font-mono text-slate-300">
                  {match.side_a.country || 'DEN'}
                </span>
                {match.side_a.seed && <span>Seed {match.side_a.seed}</span>}
              </div>
            </div>
            <div className="text-right md:ml-auto">
              <span className="text-6xl sm:text-7xl font-black font-mono text-lime-400">
                {match.games[match.current_game - 1]?.sideAScore ?? 19}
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
                {match.games[match.current_game - 1]?.sideBScore ?? 18}
              </span>
            </div>
            <div className="space-y-1 text-right">
              <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
                {match.side_b.name}
              </h2>
              <div className="flex items-center justify-end gap-2 text-xs text-slate-400 font-medium">
                {match.side_b.seed && <span>Seed {match.side_b.seed}</span>}
                <span className="bg-slate-800 px-2 py-0.5 rounded font-mono text-slate-300">
                  {match.side_b.country || 'MAS'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Lower Stadium Info Banner */}
        <div className="pt-6 border-t border-slate-800/80 flex flex-wrap items-center justify-between text-xs text-slate-400 gap-4">
          <div className="flex items-center gap-2">
            <span className="text-slate-500 font-bold uppercase text-[10px]">Umpire:</span>
            <span className="text-slate-300">{match.scorer_name || 'BWF Certified Umpire'}</span>
          </div>
          <div className="flex items-center gap-4">
            <span>Standard BWF 21-pt / 30-cap scoring rules</span>
            <span>•</span>
            <span className="text-emerald-400 font-semibold">Simultaneous Spectators: 1,482 Watching</span>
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
              <div className="flex gap-3 text-xs p-3 rounded-xl bg-lime-50/70 border border-lime-200 text-slate-800">
                <span className="font-mono font-bold text-lime-800 shrink-0">G3: 19 - 18</span>
                <p>
                  <strong>Viktor Axelsen</strong> delivers a blistering 398 km/h smash straight down the center line to reclaim service!
                </p>
              </div>
              <div className="flex gap-3 text-xs p-3 rounded-xl bg-white border border-slate-200 text-slate-700">
                <span className="font-mono font-bold text-slate-500 shrink-0">G3: 18 - 18</span>
                <p>
                  Unforced net error by Axelsen. Score tied once again in this thrilling final game!
                </p>
              </div>
              <div className="flex gap-3 text-xs p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-slate-800">
                <span className="font-mono font-bold text-blue-700 shrink-0">G3: 18 - 17</span>
                <p>
                  Incredible 34-shot rally featuring defensive diving retrieves by Lee Zii Jia.
                </p>
              </div>
              <div className="flex gap-3 text-xs p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-slate-600">
                <span className="font-mono font-bold text-slate-500 shrink-0">G3: 11 - 10</span>
                <p>
                  Interval reached at 11 points. Official end change initiated by umpire.
                </p>
              </div>
              <div className="flex gap-3 text-xs p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-slate-600">
                <span className="font-mono font-bold text-slate-500 shrink-0">G2: 18 - 21</span>
                <p>
                  Lee Zii Jia closes out Game 2 to level the match at 1 set all.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
