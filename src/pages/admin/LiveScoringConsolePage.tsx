import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  RotateCcw,
  Pause,
  Play,
  CheckCircle2,
  AlertTriangle,
  MessageSquare,
  History,
  Radio,
  Trophy,
  Volume2,
  Maximize2,
  Minimize2,
  Send,
  Flag,
  Flame,
} from 'lucide-react';
import { BadmintonScoringEngine } from '../../features/scoring/badmintonEngine';
import { useTournament } from '../../context/TournamentContext';
import { ScoreEvent, MatchCommentary } from '../../types/scoring';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';

export const LiveScoringConsolePage: React.FC = () => {
  const { matchId } = useParams<{ matchId: string }>();
  const navigate = useNavigate();
  const { matches, updateMatch, updateMatchStatus } = useTournament();

  const match = matches.find((m) => m.id === matchId) || matches[0];

  // Initialize pure BadmintonScoringEngine instance
  const [engine] = useState(() => new BadmintonScoringEngine(match?.id || 'match-live', 'A'));
  const [liveState, setLiveState] = useState(() => engine.getLiveState());
  const [events, setEvents] = useState<ScoreEvent[]>(() => engine.getSnapshot().events);
  const [isPaused, setIsPaused] = useState(match?.status === 'paused');
  const [manualCommentaryText, setManualCommentaryText] = useState('');
  const [commentaryList, setCommentaryList] = useState<MatchCommentary[]>([
    {
      id: 'comm-1',
      match_id: match?.id || 'match-live',
      game_number: 1,
      score_snapshot: 'Game 1: 0 - 0',
      text: 'Official warmup completed. Match underway with Viktor Axelsen serving from Right Court.',
      type: 'milestone',
      created_at: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
    },
    {
      id: 'comm-2',
      match_id: match?.id || 'match-live',
      game_number: 1,
      score_snapshot: 'Game 1: 21 - 19',
      text: 'Viktor Axelsen takes opening set 21-19 with an aggressive jump smash down the sideline.',
      type: 'highlight',
      created_at: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    },
  ]);
  const [completeModalOpen, setCompleteModalOpen] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);

  // Sync state from engine
  const refreshFromEngine = () => {
    setLiveState(engine.getLiveState());
    setEvents(engine.getSnapshot().events);
  };

  // Point scoring handler
  const handleAwardPoint = (side: 'A' | 'B') => {
    if (liveState.isCompleted || isPaused) return;

    try {
      const scoringPlayerName = side === 'A' ? match.side_a.name : match.side_b.name;
      const event = engine.awardPoint(side, `Point won by ${scoringPlayerName}`);
      refreshFromEngine();

      // Generate Auto Commentary
      const snapshot = engine.getLiveState();
      let autoText = `${scoringPlayerName} wins the point (${snapshot.sideAScore} - ${snapshot.sideBScore})`;

      if (snapshot.isMatchPointA && side === 'A') {
        autoText = `MATCH POINT for ${match.side_a.name}!`;
      } else if (snapshot.isMatchPointB && side === 'B') {
        autoText = `MATCH POINT for ${match.side_b.name}!`;
      } else if (snapshot.isGamePointA && side === 'A') {
        autoText = `GAME POINT for ${match.side_a.name}!`;
      } else if (snapshot.isGamePointB && side === 'B') {
        autoText = `GAME POINT for ${match.side_b.name}!`;
      } else if (snapshot.isDeuce) {
        autoText = `DEUCE! Score level at ${snapshot.sideAScore}-${snapshot.sideBScore}. Two-point lead required.`;
      } else if (snapshot.endsChangedInDecider && (snapshot.sideAScore === 11 || snapshot.sideBScore === 11)) {
        autoText = `Interval reached at 11 points in deciding set. Players change ends.`;
      }

      const newComm: MatchCommentary = {
        id: `comm_${Date.now()}`,
        match_id: match.id,
        game_number: snapshot.currentGame,
        score_snapshot: `G${snapshot.currentGame}: ${snapshot.sideAScore} - ${snapshot.sideBScore}`,
        text: autoText,
        type: snapshot.isMatchPointA || snapshot.isMatchPointB || snapshot.isDeuce ? 'highlight' : 'auto',
        created_at: new Date().toISOString(),
      };
      setCommentaryList((prev) => [newComm, ...prev]);

      // Check if match completed
      if (snapshot.isCompleted) {
        setCompleteModalOpen(true);
        updateMatch(match.id, {
          status: 'completed',
          winner_side: snapshot.winnerSide,
        });
      }
    } catch (err: any) {
      alert(err.message || 'Scoring error');
    }
  };

  // Undo point handler
  const handleUndo = () => {
    if (isPaused) return;
    const undone = engine.undoLastAction();
    if (undone) {
      refreshFromEngine();
      const current = engine.getLiveState();
      const undoComm: MatchCommentary = {
        id: `comm_${Date.now()}`,
        match_id: match.id,
        game_number: current.currentGame,
        score_snapshot: `G${current.currentGame}: ${current.sideAScore} - ${current.sideBScore}`,
        text: `Point corrected by official umpire. Score reinstated to ${current.sideAScore} - ${current.sideBScore}.`,
        type: 'auto',
        created_at: new Date().toISOString(),
      };
      setCommentaryList((prev) => [undoComm, ...prev]);
    }
  };

  // Pause / Resume handler
  const handleTogglePause = () => {
    const nextPaused = !isPaused;
    setIsPaused(nextPaused);
    updateMatchStatus(match.id, nextPaused ? 'paused' : 'live');
    const comm: MatchCommentary = {
      id: `comm_${Date.now()}`,
      match_id: match.id,
      game_number: liveState.currentGame,
      score_snapshot: `G${liveState.currentGame}: ${liveState.sideAScore} - ${liveState.sideBScore}`,
      text: nextPaused ? 'Match temporarily paused by umpire (medical/timeout).' : 'Match resumed.',
      type: 'milestone',
      created_at: new Date().toISOString(),
    };
    setCommentaryList((prev) => [comm, ...prev]);
  };

  // Add manual commentary
  const handleAddManualCommentary = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCommentaryText.trim()) return;

    const newComm: MatchCommentary = {
      id: `comm_${Date.now()}`,
      match_id: match.id,
      game_number: liveState.currentGame,
      score_snapshot: `G${liveState.currentGame}: ${liveState.sideAScore} - ${liveState.sideBScore}`,
      text: manualCommentaryText.trim(),
      type: 'manual',
      created_at: new Date().toISOString(),
    };
    setCommentaryList((prev) => [newComm, ...prev]);
    setManualCommentaryText('');
  };

  const handleFinishMatch = () => {
    updateMatch(match.id, {
      status: 'completed',
      winner_side: liveState.winnerSide || 'A',
    });
    setCompleteModalOpen(false);
    navigate('/admin/matches');
  };

  // Keyboard shortcuts (A for Side A, B for Side B, U or Z for Undo, Space for Pause)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      // Don't trigger if typing in an input
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return;

      if (e.key === 'a' || e.key === 'A' || e.key === '1') {
        handleAwardPoint('A');
      } else if (e.key === 'b' || e.key === 'B' || e.key === '2') {
        handleAwardPoint('B');
      } else if (e.key === 'u' || e.key === 'U' || (e.ctrlKey && e.key === 'z')) {
        handleUndo();
      } else if (e.key === ' ') {
        e.preventDefault();
        handleTogglePause();
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [liveState, isPaused]);

  return (
    <div
      className={`min-h-screen bg-slate-950 text-white flex flex-col ${
        fullScreen ? 'fixed inset-0 z-50 overflow-y-auto' : ''
      }`}
    >
      {/* Top Header Bar */}
      <header className="border-b border-slate-800 bg-slate-900/90 px-4 sm:px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/admin/scoring"
            className="flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Exit Console</span>
          </Link>
          <div className="h-4 w-px bg-slate-800" />
          <div className="flex items-center gap-2">
            <Badge variant="live" className="text-[10px] tracking-wide">
              {isPaused ? 'PAUSED' : 'LIVE UMPIRE'}
            </Badge>
            <span className="text-xs sm:text-sm font-bold text-slate-200">
              {match.court_name || 'Court 1'} • {match.category.replace('_', ' ').toUpperCase()} ({match.round_name})
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick Match Point Indicators */}
          {(liveState.isMatchPointA || liveState.isMatchPointB) && (
            <Badge variant="accent" className="text-slate-950 font-black animate-bounce text-[10px] px-2">
              MATCH POINT
            </Badge>
          )}
          {(liveState.isGamePointA || liveState.isGamePointB) &&
            !liveState.isMatchPointA &&
            !liveState.isMatchPointB && (
              <Badge variant="secondary" className="font-bold text-[10px] px-2 bg-blue-600 text-white">
                GAME POINT
              </Badge>
            )}
          {liveState.isDeuce && (
            <Badge variant="outline" className="border-amber-400 text-amber-300 font-bold text-[10px] px-2">
              DEUCE
            </Badge>
          )}

          <Button
            size="sm"
            variant="outline"
            onClick={() => setFullScreen(!fullScreen)}
            className="border-slate-700 bg-slate-800 text-slate-300 hover:text-white h-8 px-2.5 text-xs"
            title="Toggle Fullscreen"
          >
            {fullScreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </Button>

          <Button
            size="sm"
            variant={isPaused ? 'sports' : 'outline'}
            onClick={handleTogglePause}
            className={`h-8 px-3 text-xs font-bold ${
              isPaused
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            {isPaused ? (
              <>
                <Play className="h-3.5 w-3.5 mr-1" /> Resume
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5 mr-1" /> Pause
              </>
            )}
          </Button>

          <Button
            size="sm"
            onClick={handleUndo}
            disabled={!liveState.canUndo || isPaused}
            className="border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white h-8 px-3 text-xs font-bold disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1" /> Undo
          </Button>
        </div>
      </header>

      {/* Main Scoring Arena */}
      <div className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full flex flex-col justify-between gap-6">
        {/* Game Number & End Change Banner */}
        <div className="flex flex-wrap items-center justify-between bg-slate-900 border border-slate-800 rounded-2xl px-5 py-3 gap-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Current Game:
            </span>
            <span className="text-sm font-black text-lime-400 bg-lime-400/10 px-2.5 py-0.5 rounded-lg border border-lime-400/30">
              GAME {liveState.currentGame} OF 3
            </span>
          </div>

          <div className="flex items-center gap-6 text-xs text-slate-400">
            <div>
              Games Won: <span className="font-bold text-white">{match.side_a.name} ({liveState.gamesWonA})</span> vs{' '}
              <span className="font-bold text-white">{match.side_b.name} ({liveState.gamesWonB})</span>
            </div>
            {liveState.currentGame === 3 && (
              <span
                className={`font-semibold px-2 py-0.5 rounded text-[11px] ${
                  liveState.endsChangedInDecider
                    ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                    : 'bg-amber-950 text-amber-400 border border-amber-800'
                }`}
              >
                {liveState.endsChangedInDecider ? 'Ends Swapped at 11 pts' : 'Ends Swap Pending (at 11 pts)'}
              </span>
            )}
          </div>
        </div>

        {/* Central Big Interactive Point Scoring Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* Side A Card */}
          <div
            className={`rounded-3xl border-2 p-6 sm:p-8 flex flex-col justify-between transition-all duration-150 ${
              liveState.serverSide === 'A'
                ? 'border-lime-500/80 bg-slate-900/95 shadow-xl shadow-lime-500/5'
                : 'border-slate-800 bg-slate-900/60'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <Badge
                  variant={liveState.serverSide === 'A' ? 'accent' : 'outline'}
                  className={`text-xs font-bold uppercase tracking-wider ${
                    liveState.serverSide === 'A' ? 'text-slate-950' : 'text-slate-400 border-slate-700'
                  }`}
                >
                  SIDE A {liveState.serverSide === 'A' && `• SERVING (${liveState.serverCourt.toUpperCase()} COURT)`}
                </Badge>
                {liveState.isGamePointA && (
                  <span className="text-xs font-black text-lime-400 uppercase tracking-wider animate-pulse">
                    Game Point
                  </span>
                )}
              </div>

              <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
                {match.side_a.name}
              </h2>
              <p className="text-xs text-slate-400 mt-1 font-semibold">
                {match.side_a.country || 'IND'} {match.side_a.seed && `• Seed ${match.side_a.seed}`}
              </p>
            </div>

            {/* Giant Score Display */}
            <div className="py-6 sm:py-8 text-center">
              <span
                className={`text-7xl sm:text-9xl font-black font-mono tracking-tighter ${
                  liveState.serverSide === 'A' ? 'text-lime-400' : 'text-slate-200'
                }`}
              >
                {liveState.sideAScore}
              </span>
            </div>

            {/* Tap Target Button */}
            <button
              onClick={() => handleAwardPoint('A')}
              disabled={liveState.isCompleted || isPaused}
              className="w-full h-20 rounded-2xl bg-lime-500 hover:bg-lime-400 active:scale-[0.98] text-slate-950 font-black text-xl shadow-lg transition-transform flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span>+1 POINT TO {match.side_a.name.toUpperCase()}</span>
              <span className="text-xs font-mono opacity-60 bg-black/10 px-2 py-0.5 rounded">Key: A</span>
            </button>
          </div>

          {/* Side B Card */}
          <div
            className={`rounded-3xl border-2 p-6 sm:p-8 flex flex-col justify-between transition-all duration-150 ${
              liveState.serverSide === 'B'
                ? 'border-blue-500/80 bg-slate-900/95 shadow-xl shadow-blue-500/5'
                : 'border-slate-800 bg-slate-900/60'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <Badge
                  variant={liveState.serverSide === 'B' ? 'secondary' : 'outline'}
                  className={`text-xs font-bold uppercase tracking-wider ${
                    liveState.serverSide === 'B' ? 'bg-blue-600 text-white' : 'text-slate-400 border-slate-700'
                  }`}
                >
                  SIDE B {liveState.serverSide === 'B' && `• SERVING (${liveState.serverCourt.toUpperCase()} COURT)`}
                </Badge>
                {liveState.isGamePointB && (
                  <span className="text-xs font-black text-blue-400 uppercase tracking-wider animate-pulse">
                    Game Point
                  </span>
                )}
              </div>

              <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
                {match.side_b.name}
              </h2>
              <p className="text-xs text-slate-400 mt-1 font-semibold">
                {match.side_b.country || 'MAS'} {match.side_b.seed && `• Seed ${match.side_b.seed}`}
              </p>
            </div>

            {/* Giant Score Display */}
            <div className="py-6 sm:py-8 text-center">
              <span
                className={`text-7xl sm:text-9xl font-black font-mono tracking-tighter ${
                  liveState.serverSide === 'B' ? 'text-blue-400' : 'text-slate-200'
                }`}
              >
                {liveState.sideBScore}
              </span>
            </div>

            {/* Tap Target Button */}
            <button
              onClick={() => handleAwardPoint('B')}
              disabled={liveState.isCompleted || isPaused}
              className="w-full h-20 rounded-2xl bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white font-black text-xl shadow-lg transition-transform flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span>+1 POINT TO {match.side_b.name.toUpperCase()}</span>
              <span className="text-xs font-mono opacity-60 bg-black/10 px-2 py-0.5 rounded">Key: B</span>
            </button>
          </div>
        </div>

        {/* Lower Console: Match Events & Commentary */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Manual Commentary Input */}
          <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <MessageSquare className="h-4 w-4 text-blue-400" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Umpire Match Commentary
                </h4>
              </div>
              <form onSubmit={handleAddManualCommentary} className="flex gap-2">
                <Input
                  value={manualCommentaryText}
                  onChange={(e) => setManualCommentaryText(e.target.value)}
                  placeholder="Enter custom rally observation or match incident..."
                  className="bg-slate-950 border-slate-700 text-white placeholder:text-slate-500 text-xs"
                />
                <Button type="submit" size="sm" className="bg-blue-600 hover:bg-blue-500 font-bold shrink-0">
                  <Send className="h-3.5 w-3.5 mr-1" /> Post
                </Button>
              </form>
            </div>

            <div className="mt-4 max-h-40 overflow-y-auto space-y-2 pr-1">
              {commentaryList.slice(0, 4).map((c) => (
                <div key={c.id} className="text-xs bg-slate-950/60 p-2.5 rounded-lg border border-slate-800">
                  <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
                    <span className="font-mono font-bold text-lime-400">{c.score_snapshot}</span>
                    <span>{new Date(c.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  <p className="text-slate-300">{c.text}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Audit Event History */}
          <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-emerald-400" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Audit Trail & Scoring History
                </h4>
              </div>
              <span className="text-[11px] text-slate-500 font-mono">
                {events.length} actions recorded
              </span>
            </div>

            <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1 text-xs">
              {events.length === 0 ? (
                <div className="text-center py-6 text-slate-500">
                  No points awarded in current session yet.
                </div>
              ) : (
                [...events].reverse().slice(0, 6).map((evt) => (
                  <div
                    key={evt.id}
                    className="flex items-center justify-between bg-slate-950/70 p-2 rounded-lg border border-slate-800/80"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-slate-500">#{evt.event_number}</span>
                      <span className="font-semibold text-slate-200">
                        Point awarded to Side {evt.awarded_to}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-lime-400">
                        {evt.side_a_score} - {evt.side_b_score}
                      </span>
                      <span className="text-[10px] text-slate-500">G{evt.game_number}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Completion Modal */}
      <Modal
        isOpen={completeModalOpen}
        onClose={() => setCompleteModalOpen(false)}
        title="Match Completed"
        description="The badminton scoring engine has confirmed the winner under official BWF rules."
      >
        <div className="space-y-4 py-2">
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-center">
            <Trophy className="h-10 w-10 text-emerald-600 mx-auto mb-2" />
            <h3 className="text-xl font-black text-slate-900">
              {liveState.winnerSide === 'A' ? match.side_a.name : match.side_b.name} Wins!
            </h3>
            <p className="text-xs text-emerald-800 font-semibold mt-1">
              Final result: {liveState.gamesWonA} - {liveState.gamesWonB} in games
            </p>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setCompleteModalOpen(false)}>
              Keep Open
            </Button>
            <Button className="bg-slate-900 hover:bg-slate-800 font-bold" onClick={handleFinishMatch}>
              Finalize & Return to Matches
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
