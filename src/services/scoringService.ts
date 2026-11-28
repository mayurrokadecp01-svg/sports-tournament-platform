import { supabase } from '../lib/supabase';
import type { MatchCommentary, ScoreEvent, ScoringSide } from '../types/scoring';
import { raiseDatabaseError } from './databaseErrors';

const SCORE_EVENT_COLUMNS =
  'id, match_id, event_number, game_number, type, awarded_to, side_a_score, side_b_score, server_side, server_court, description, is_undoable, undone_event_id, created_at';
const COMMENTARY_COLUMNS = 'id, match_id, game_number, score_snapshot, text, type, created_at, author_name';

export async function getMatchScoreEvents(matchId: string): Promise<ScoreEvent[]> {
  const { data, error } = await supabase
    .from('score_events')
    .select(SCORE_EVENT_COLUMNS)
    .eq('match_id', matchId)
    .order('event_number', { ascending: true });
  raiseDatabaseError(error, 'score events', 'load');
  return (data ?? []) as unknown as ScoreEvent[];
}

export async function recordMatchPoint(
  matchId: string,
  side: ScoringSide,
  idempotencyKey: string = crypto.randomUUID()
): Promise<ScoreEvent> {
  const { data, error } = await supabase.rpc('record_match_point', {
    p_match_id: matchId,
    p_awarded_to: side,
    p_idempotency_key: idempotencyKey,
  });
  raiseDatabaseError(error, 'score point', 'save');
  if (!data || typeof data !== 'object') throw new Error('The database did not confirm the point.');
  return data as ScoreEvent;
}

export async function undoLastMatchPoint(matchId: string, idempotencyKey: string = crypto.randomUUID()): Promise<ScoreEvent> {
  const { data, error } = await supabase.rpc('undo_last_match_point', {
    p_match_id: matchId,
    p_idempotency_key: idempotencyKey,
  });
  raiseDatabaseError(error, 'score correction', 'save');
  if (!data || typeof data !== 'object') throw new Error('The database did not confirm the score correction.');
  return data as ScoreEvent;
}

export async function getMatchCommentary(matchId: string): Promise<MatchCommentary[]> {
  const { data, error } = await supabase
    .from('commentaries')
    .select(COMMENTARY_COLUMNS)
    .eq('match_id', matchId)
    .order('created_at', { ascending: true });
  raiseDatabaseError(error, 'commentary', 'load');
  return (data ?? []) as MatchCommentary[];
}

export async function createMatchCommentary(
  input: Omit<MatchCommentary, 'id' | 'created_at'>
): Promise<MatchCommentary> {
  const { data, error } = await supabase.rpc('create_match_commentary', {
    p_match_id: input.match_id,
    p_game_number: input.game_number,
    p_score_snapshot: input.score_snapshot,
    p_text: input.text,
    p_type: input.type,
  });
  raiseDatabaseError(error, 'commentary', 'create');
  if (!data) throw new Error('The database did not return the saved commentary.');
  return data as MatchCommentary;
}
