import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  RotateCcw,
  Pause,
  Play,
  MessageSquare,
  History,
  Trophy,
  Maximize2,
  Minimize2,
  Send,
  Loader2,
} from 'lucide-react';
import { BadmintonScoringEngine } from '../../features/scoring/badmintonEngine';
import { useTournament } from '../../context/TournamentContext';
import { ScoreEvent, MatchCommentary } from '../../types/scoring';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import { supabase } from '../../lib/supabase';
import {
  createMatchCommentary,
  getMatchCommentary,
  getMatchScoreEvents,
  recordMatchPoint,
  undoLastMatchPoint,
} from '../../services/scoringService';
import {
  DEFAULT_PLATFORM_SETTINGS,
  getPlatformSettings,
  type PlatformSettings,
} from '../../services/platformSettingsService';

export const LiveScoringConsolePage: React.FC = () => {
  const { matchId } = useParams<{ matchId: string }>();
  const navigate = useNavigate();
  const { matches, updateMatch, updateMatchStatus } = useTournament();

  const match = matches.find((m) => m.id === matchId);
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const { points_per_game, point_cap, lead_to_win, decider_swap_point } = settings;

  // Initialize pure BadmintonScoringEngine instance
  const engine = useMemo(() => new BadmintonScoringEngine(matchId ?? '', 'A', {
    points_per_game, point_cap, lead_to_win, decider_swap_point,
  }), [
    matchId,
    points_per_game,
    point_cap,
    lead_to_win,
    decider_swap_point,
  ]);
  const [liveState, setLiveState] = useState(() => engine.getLiveState());
  const [events, setEvents] = useState<ScoreEvent[]>(() => engine.getSnapshot().events);
  const [pauseOverride, setPauseOverride] = useState<boolean | null>(null);
  const isPaused = pauseOverride ?? (match?.status === 'paused');
  const [manualCommentaryText, setManualCommentaryText] = useState('');
  const [commentaryList, setCommentaryList] = useState<MatchCommentary[]>([]);
  const [commentarySending, setCommentarySending] = useState(false);
  const [commentarySent, setCommentarySent] = useState(false);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [scoreLoading, setScoreLoading] = useState(true);
  const [completeModalOpen, setCompleteModalOpen] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  const pendingPointRef = useRef<{ matchId: string; side: 'A' | 'B'; key: string } | null>(null);
  const pendingUndoRef = useRef<{ matchId: string; key: string } | null>(null);

  // Sync state from engine
  const refreshFromEngine = useCallback((databaseEvents?: ScoreEvent[]) => {
    setLiveState(engine.getLiveState());
    setEvents(databaseEvents ?? engine.getSnapshot().events);
  }, [engine]);

  useEffect(() => {
    if (!matchId || !match) return;
    let active = true;
    const reload = async () => {
      try {
        const [databaseEvents, commentary, latestSettings] = await Promise.all([
          getMatchScoreEvents(matchId),
          getMatchCommentary(matchId),
          getPlatformSettings(),
        ]);
        if (!active) return;
        setSettings(latestSettings);
        engine.restoreFromEvents(databaseEvents);
        refreshFromEngine(databaseEvents);
        setCommentaryList(commentary);
      } catch (error) {
        if (active) setOperationError(error instanceof Error ? error.message : 'Unable to load scoring records.');
      } finally {
        if (active) setScoreLoading(false);
      }
    };
    void reload();
    const channel = supabase
      .channel(`nvsport-score-${matchId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'score_events', filter: `match_id=eq.${matchId}` }, () => void reload())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'commentaries', filter: `match_id=eq.${matchId}` }, () => void reload())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'match_games', filter: `match_id=eq.${matchId}` }, () => void reload())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'platform_settings' }, () => void reload())
      .subscribe((channelStatus) => { if (channelStatus === 'SUBSCRIBED') void reload(); });
    return () => { active = false; void supabase.removeChannel(channel); };
  }, [matchId, match, engine, refreshFromEngine]);

  // Point scoring handler
  const handleAwardPoint = useCallback(async (side: 'A' | 'B') => {
    if (!match || liveState.isCompleted || isPaused || saving) return;
    if (pendingPointRef.current && (pendingPointRef.current.matchId !== match.id || pendingPointRef.current.side !== side)) {
      setOperationError('A previous point submission is still awaiting confirmation. Retry the same side to safely resolve it first.');
      return;
    }
    const pendingPoint = pendingPointRef.current ?? { matchId: match.id, side, key: crypto.randomUUID() };
    pendingPointRef.current = pendingPoint;

    let pointCommitted = false;
    try {
      setSaving(true);
      setOperationError(null);
      await recordMatchPoint(match.id, side, pendingPoint.key);
      pointCommitted = true;
      pendingPointRef.current = null;
      const scoringPlayerName = side === 'A' ? match.side_a.name : match.side_b.name;
      const [databaseEvents, latestSettings] = await Promise.all([
        getMatchScoreEvents(match.id), getPlatformSettings(),
      ]);
      setSettings(latestSettings);
      engine.restoreFromEvents(databaseEvents);
      refreshFromEngine(databaseEvents);

      // Generate Auto Commentary
      const snapshot = engine.getLiveState();
      if (latestSettings.audio_beep) {
        try {
          const audioContext = new AudioContext();
          const oscillator = audioContext.createOscillator();
          const gain = audioContext.createGain();
          oscillator.frequency.value = 880;
          gain.gain.setValueAtTime(0.08, audioContext.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.08);
          oscillator.connect(gain);
          gain.connect(audioContext.destination);
          oscillator.onended = () => { void audioContext.close(); };
          oscillator.start();
          oscillator.stop(audioContext.currentTime + 0.08);
        } catch { /* Audio feedback must not affect the committed score. */ }
      }

      if (!latestSettings.auto_commentary) {
        if (snapshot.isCompleted) setCompleteModalOpen(true);
        return;
      }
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
        autoText = `DEUCE! Score level at ${snapshot.sideAScore}-${snapshot.sideBScore}. ${latestSettings.lead_to_win}-point lead required.`;
      } else if (snapshot.endsChangedInDecider && (snapshot.sideAScore === latestSettings.decider_swap_point || snapshot.sideBScore === latestSettings.decider_swap_point)) {
        autoText = `Interval reached at ${latestSettings.decider_swap_point} points in deciding set. Players change ends.`;
      }

      try {
        const newComm = await createMatchCommentary({
          match_id: match.id,
          game_number: snapshot.currentGame,
          score_snapshot: `G${snapshot.currentGame}: ${snapshot.sideAScore} - ${snapshot.sideBScore}`,
          text: autoText,
          type: snapshot.isMatchPointA || snapshot.isMatchPointB || snapshot.isDeuce ? 'highlight' : 'auto',
        });
        setCommentaryList((prev) => [...prev, newComm]);
      } catch (error) {
        setOperationError(`Point saved to Supabase, but automatic commentary failed: ${error instanceof Error ? error.message : 'database error'}`);
      }

      // Check if match completed
      if (snapshot.isCompleted) {
        setCompleteModalOpen(true);
      }
    } catch (error: unknown) {
      setOperationError(pointCommitted
        ? `Point saved to Supabase, but the latest score snapshot could not be refreshed. ${error instanceof Error ? error.message : ''} Wait for Realtime or reload before scoring again.`
        : error instanceof Error ? error.message : 'Unable to save the point.');
      if (pointCommitted) setScoreLoading(true);
    } finally {
      setSaving(false);
    }
  }, [isPaused, liveState.isCompleted, match, saving, engine, refreshFromEngine]);

  // Undo point handler
  const handleUndo = useCallback(async () => {
    if (!match || isPaused || saving) return;
    if (pendingUndoRef.current && pendingUndoRef.current.matchId !== match.id) {
      setOperationError('A previous correction is still awaiting confirmation. Reload this match before correcting another match.');
      return;
    }
    const pendingUndo = pendingUndoRef.current ?? { matchId: match.id, key: crypto.randomUUID() };
    pendingUndoRef.current = pendingUndo;
    setSaving(true);
    setOperationError(null);
    let correctionCommitted = false;
    try {
      const undoEvent = await undoLastMatchPoint(match.id, pendingUndo.key);
      correctionCommitted = true;
      pendingUndoRef.current = null;
      const latestSettings = await getPlatformSettings();
      setSettings(latestSettings);
      if (latestSettings.auto_commentary) {
        await createMatchCommentary({
          match_id: match.id,
          game_number: undoEvent.game_number,
          score_snapshot: `G${undoEvent.game_number}: ${undoEvent.side_a_score} - ${undoEvent.side_b_score}`,
          text: 'The match official corrected the last point.',
          type: 'auto',
        });
      }
      const [databaseEvents, commentary] = await Promise.all([
        getMatchScoreEvents(match.id), getMatchCommentary(match.id),
      ]);
      engine.restoreFromEvents(databaseEvents);
      refreshFromEngine(databaseEvents);
      setCommentaryList(commentary);
    } catch (error) {
      setOperationError(correctionCommitted
        ? `Score correction saved to Supabase, but the latest snapshot could not be refreshed. ${error instanceof Error ? error.message : ''}`
        : error instanceof Error ? error.message : 'Unable to undo the last point.');
      if (correctionCommitted) setScoreLoading(true);
    } finally { setSaving(false); }
  }, [match, isPaused, saving, engine, refreshFromEngine]);

  // Pause / Resume handler
  const handleTogglePause = useCallback(async () => {
    if (!match || saving) return;
    const nextPaused = !isPaused;
    setSaving(true);
    setOperationError(null);
    let statusCommitted = false;
    try {
    await updateMatchStatus(match.id, nextPaused ? 'paused' : 'live');
    statusCommitted = true;
    setPauseOverride(nextPaused);
    const latestSettings = await getPlatformSettings();
    setSettings(latestSettings);
    if (latestSettings.auto_commentary) {
      const comm = await createMatchCommentary({
        match_id: match.id,
        game_number: liveState.currentGame,
        score_snapshot: `G${liveState.currentGame}: ${liveState.sideAScore} - ${liveState.sideBScore}`,
        text: nextPaused ? 'Match temporarily paused by umpire (medical/timeout).' : 'Match resumed.',
        type: 'milestone',
      });
      setCommentaryList((prev) => [...prev, comm]);
    }
    } catch (error) {
      setOperationError(statusCommitted
        ? `Match status was saved, but its commentary could not be refreshed. ${error instanceof Error ? error.message : ''}`
        : error instanceof Error ? error.message : 'Unable to update match status.');
    }
    finally { setSaving(false); }
  }, [match, saving, isPaused, liveState.currentGame, liveState.sideAScore, liveState.sideBScore, updateMatchStatus]);

  // Add manual commentary
  const handleAddManualCommentary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCommentaryText.trim() || commentarySending) return;

    if (!match) return;
    setCommentarySending(true);
    setCommentarySent(false);
    setOperationError(null);
    try {
    const newComm = await createMatchCommentary({
      match_id: match.id,
      game_number: liveState.currentGame,
      score_snapshot: `G${liveState.currentGame}: ${liveState.sideAScore} - ${liveState.sideBScore}`,
      text: manualCommentaryText.trim(),
      type: 'manual',
    });
    setCommentaryList((prev) => [...prev, newComm]);
    setManualCommentaryText('');
    setCommentarySent(true);
    } catch (error) { setOperationError(error instanceof Error ? error.message : 'Unable to save commentary.'); }
    finally { setCommentarySending(false); }
  };

  const handleFinishMatch = async () => {
    if (!match) return;
    try {
    await updateMatch(match.id, {
      status: 'completed',
      winner_side: liveState.winnerSide || 'A',
    });
    setCompleteModalOpen(false);
    navigate('/admin/matches');
    } catch (error) { setOperationError(error instanceof Error ? error.message : 'Unable to complete the match.'); }
  };

  // Keyboard shortcuts (A for Side A, B for Side B, U or Z for Undo, Space for Pause)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      // Don't trigger if typing in an input
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return;

      if (e.key === 'a' || e.key === 'A' || e.key === '1') {
        void handleAwardPoint('A');
      } else if (e.key === 'b' || e.key === 'B' || e.key === '2') {
        void handleAwardPoint('B');
      } else if (e.key === 'u' || e.key === 'U' || (e.ctrlKey && e.key === 'z')) {
        void handleUndo();
      } else if (e.key === ' ') {
        e.preventDefault();
        void handleTogglePause();
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [liveState, isPaused, handleAwardPoint, handleTogglePause, handleUndo]);

  if (!match) return <div role="alert" className="m-6 rounded-xl border border-slate-700 bg-slate-900 p-6 text-sm text-slate-300">{matches.length === 0 ? 'No match records are available. Refresh the matches page after scheduling a fixture.' : 'This match is unavailable to your account.'}</div>;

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
              {match.court_name || 'Unassigned court'} • {match.category.replace('_', ' ').toUpperCase()} ({match.round_name})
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
            onClick={() => void handleTogglePause()}
            disabled={saving}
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
            disabled={!liveState.canUndo || isPaused || saving || scoreLoading}
            className="border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white h-8 px-3 text-xs font-bold disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1" /> Undo
          </Button>
        </div>
      </header>

      {operationError && <div role="alert" className="mx-4 mt-3 rounded-xl border border-red-800 bg-red-950 p-3 text-sm text-red-200">{operationError}</div>}
      {scoreLoading && <div role="status" className="mx-4 mt-3 rounded-xl border border-slate-700 bg-slate-900 p-3 text-sm text-slate-300">Loading persisted score state…</div>}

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
                {match.side_a.country || '—'} {match.side_a.seed && `• Seed ${match.side_a.seed}`}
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
              onClick={() => void handleAwardPoint('A')}
              disabled={liveState.isCompleted || isPaused || saving || scoreLoading}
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
                {match.side_b.country || '—'} {match.side_b.seed && `• Seed ${match.side_b.seed}`}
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
              onClick={() => void handleAwardPoint('B')}
              disabled={liveState.isCompleted || isPaused || saving || scoreLoading}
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
                <Button type="submit" size="sm" disabled={commentarySending || !manualCommentaryText.trim()} className="bg-blue-600 hover:bg-blue-500 font-bold shrink-0">
                  {commentarySending ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1 h-3.5 w-3.5" />}
                  {commentarySending ? 'Sending…' : 'Post'}
                </Button>
              </form>
              {commentarySent && <p role="status" className="mt-2 text-[11px] font-semibold text-emerald-400">Commentary saved.</p>}
            </div>

            <div className="mt-4 max-h-40 overflow-y-auto space-y-2 pr-1">
              {commentaryList.slice(-4).map((c) => (
                <div key={c.id} className="text-xs bg-slate-950/60 p-2.5 rounded-lg border border-slate-800">
                  <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
                    <span className="font-mono font-bold text-lime-400">{c.score_snapshot}</span>
                    <span>{new Date(c.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  <p className="mb-0.5 text-[10px] text-slate-500">{c.author_name || 'Match official'}</p>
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
