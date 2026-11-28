import { supabase } from '../lib/supabase';
import type { Match, MatchParticipant, MatchStatus } from '../types/match';
import type { MatchCategory } from '../types/tournament';
import { raiseDatabaseError } from './databaseErrors';

const MATCH_COLUMNS =
  'id, tournament_id, category, match_type, round_name, match_number, court_id, scheduled_time, start_time, end_time, status, current_game, winner_side, created_at, updated_at';

type RawPlayer = MatchParticipant['playerA'];
type RawParticipant = {
  match_id: string;
  id: string;
  side: 'A' | 'B';
  name: string;
  is_team: boolean;
  player1?: RawPlayer | null;
  player2?: RawPlayer | null;
  seed: number | null;
  country: string | null;
  team_id: string | null;
  player_1_id: string;
  player_2_id: string | null;
};
type RawMatch = {
  id: string;
  tournament_id: string;
  category: MatchCategory;
  match_type: 'singles' | 'doubles';
  round_name: string;
  match_number: number;
  court_id: string | null;
  scheduled_time: string;
  start_time: string | null;
  end_time: string | null;
  status: MatchStatus;
  scorer_id?: string | null;
  scorer_name?: string | null;
  current_game: number;
  winner_side: 'A' | 'B' | null;
  created_at: string;
  updated_at: string;
  tournament_name?: string;
  court_name?: string;
  match_participants?: RawParticipant[];
  match_games?: Array<{
    game_number: number;
    side_a_score: number;
    side_b_score: number;
    winner_side: 'A' | 'B' | null;
    is_completed: boolean;
    duration_seconds: number;
  }>;
};

function mapRawMatch(row: RawMatch): Match {
  const participants = new Map((row.match_participants ?? []).map((participant) => [participant.side, participant]));
  const mapParticipant = (side: 'A' | 'B'): MatchParticipant => {
    const participant = participants.get(side);
    if (!participant?.player1) throw new Error(`Match ${row.id} is missing side ${side} player data.`);
    return {
      id: participant.team_id ?? participant.id,
      name: participant.name,
      isTeam: participant.is_team,
      playerA: participant.player1,
      playerB: participant.player2 ?? undefined,
      seed: participant.seed ?? undefined,
      country: participant.country ?? undefined,
    };
  };
  return {
    id: row.id,
    tournament_id: row.tournament_id,
    tournament_name: row.tournament_name,
    court_name: row.court_name,
    category: row.category,
    match_type: row.match_type,
    round_name: row.round_name,
    match_number: row.match_number,
    side_a: mapParticipant('A'),
    side_b: mapParticipant('B'),
    court_id: row.court_id ?? undefined,
    scheduled_time: row.scheduled_time,
    start_time: row.start_time ?? undefined,
    end_time: row.end_time ?? undefined,
    status: row.status,
    scorer_id: row.scorer_id ?? undefined,
    scorer_name: row.scorer_name ?? undefined,
    current_game: row.current_game,
    games: (row.match_games ?? []).map((game) => ({
      gameNumber: game.game_number,
      sideAScore: game.side_a_score,
      sideBScore: game.side_b_score,
      winnerSide: game.winner_side ?? undefined,
      isCompleted: game.is_completed,
      durationSeconds: game.duration_seconds,
    })),
    winner_side: row.winner_side ?? undefined,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function getMatches(): Promise<Match[]> {
  const { data: sessionData } = await supabase.auth.getSession();
  const columns = sessionData.session ? `${MATCH_COLUMNS}, scorer_id, scorer_name` : MATCH_COLUMNS;
  const { data, error } = await supabase.from('matches').select(columns).order('scheduled_time');
  raiseDatabaseError(error, 'matches', 'load');
  const rows = (data ?? []) as unknown as RawMatch[];
  if (!rows.length) return [];
  const ids = rows.map(({ id }) => id);
  const tournamentIds = [...new Set(rows.map((row) => row.tournament_id))];
  const courtIds = [...new Set(rows.map((row) => row.court_id).filter((courtId): courtId is string => Boolean(courtId)))];
  const [participantResult, gameResult, tournamentResult, courtResult] = await Promise.all([
    supabase.from('match_participants').select('match_id, id, side, name, is_team, player_1_id, player_2_id, team_id, seed, country').in('match_id', ids),
    supabase.from('match_games').select('match_id, game_number, side_a_score, side_b_score, winner_side, is_completed, duration_seconds').in('match_id', ids).order('game_number'),
    supabase.from('tournaments').select('id, name').in('id', tournamentIds),
    courtIds.length ? supabase.from('courts').select('id, name').in('id', courtIds) : Promise.resolve({ data: [], error: null }),
  ]);
  raiseDatabaseError(participantResult.error, 'match participants', 'load');
  raiseDatabaseError(gameResult.error, 'match games', 'load');
  raiseDatabaseError(tournamentResult.error, 'match tournaments', 'load');
  raiseDatabaseError(courtResult.error, 'match courts', 'load');
  const tournamentNames = new Map((tournamentResult.data ?? []).map((record) => [record.id, record.name]));
  const courtNames = new Map((courtResult.data ?? []).map((record) => [record.id, record.name]));
  const participants = (participantResult.data ?? []) as Array<RawParticipant & { match_id: string }>;
  const playerIds = [...new Set(participants.flatMap((p) => [p.player_1_id, p.player_2_id].filter((id): id is string => Boolean(id))))];
  const players = new Map<string, RawPlayer>();
  if (playerIds.length) {
    const [publicResult, privateResult] = await Promise.all([
      supabase.from('public_players').select('id, full_name, gender, city, country, player_identifier, ranking, seed, status, club, avatar_url, created_at').in('id', playerIds),
      sessionData.session
        ? supabase.from('players').select('id, full_name, gender, city, country, player_identifier, ranking, seed, status, club, avatar_url, created_at').in('id', playerIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    raiseDatabaseError(publicResult.error, 'public match players', 'load');
    raiseDatabaseError(privateResult.error, 'authorized match players', 'load');
    for (const row of [...(publicResult.data ?? []), ...(privateResult.data ?? [])] as unknown as RawPlayer[]) {
      players.set(row.id, { ...row, updated_at: row.updated_at ?? row.created_at });
    }
  }
  const gamesByMatch = new Map<string, NonNullable<RawMatch['match_games']>>();
  for (const game of (gameResult.data ?? []) as Array<NonNullable<RawMatch['match_games']>[number] & { match_id: string }>) {
    gamesByMatch.set(game.match_id, [...(gamesByMatch.get(game.match_id) ?? []), game]);
  }
  const participantsByMatch = new Map<string, RawParticipant[]>();
  for (const participant of participants) {
    const player1 = players.get(participant.player_1_id);
    const player2 = participant.player_2_id ? players.get(participant.player_2_id) : null;
    if (!player1 || (participant.is_team && !player2)) {
      throw new Error('A match participant is hidden by database permissions or has missing player data.');
    }
    const mapped = { ...participant, player1, player2 } as RawParticipant;
    participantsByMatch.set(participant.match_id, [...(participantsByMatch.get(participant.match_id) ?? []), mapped]);
  }
  return rows.map((row) => mapRawMatch({
    ...row,
    tournament_name: tournamentNames.get(row.tournament_id),
    court_name: row.court_id ? courtNames.get(row.court_id) : undefined,
    match_participants: participantsByMatch.get(row.id) ?? [],
    match_games: gamesByMatch.get(row.id) ?? [],
  }));
}

export type ScheduleMatchInput = Omit<Match, 'id' | 'created_at' | 'updated_at'> & {
  category_id?: string | null;
};

export async function createMatch(input: ScheduleMatchInput): Promise<string> {
  const participants = [input.side_a, input.side_b].map((side, index) => ({
    side: index === 0 ? 'A' : 'B',
    name: side.name,
    is_team: side.isTeam,
    player_1_id: side.playerA.id,
    player_2_id: side.playerB?.id ?? null,
    team_id: side.isTeam ? side.id : null,
    seed: side.seed ?? null,
    country: side.country ?? null,
  }));
  const { data, error } = await supabase.rpc('create_match_with_participants', {
    p_match: {
      tournament_id: input.tournament_id,
      category_id: input.category_id ?? null,
      category: input.category,
      match_type: input.match_type,
      round_name: input.round_name,
      match_number: input.match_number,
      court_id: input.court_id ?? null,
      scheduled_time: input.scheduled_time,
      status: input.status,
      scorer_id: input.scorer_id ?? null,
      scorer_name: input.scorer_name ?? null,
      current_game: input.current_game,
    },
    p_participants: participants,
  });
  raiseDatabaseError(error, 'match', 'create');
  if (typeof data !== 'string') throw new Error('Creating the match did not return its database ID.');
  return data;
}

export type MatchUpdate = Partial<Pick<Match,
  'court_id' | 'scheduled_time' | 'start_time' | 'end_time' | 'status' | 'current_game' | 'winner_side'>>;

export async function updateMatch(matchId: string, updates: MatchUpdate): Promise<void> {
  const payload = {
    ...(updates.court_id !== undefined ? { court_id: updates.court_id || null } : {}),
    ...(updates.scheduled_time !== undefined ? { scheduled_time: updates.scheduled_time } : {}),
    ...(updates.start_time !== undefined ? { start_time: updates.start_time || null } : {}),
    ...(updates.end_time !== undefined ? { end_time: updates.end_time || null } : {}),
    ...(updates.status !== undefined ? { status: updates.status } : {}),
    ...(updates.current_game !== undefined ? { current_game: updates.current_game } : {}),
    ...(updates.winner_side !== undefined ? { winner_side: updates.winner_side || null } : {}),
  };
  if (Object.keys(payload).length === 0) return;
  const { data, error } = await supabase.from('matches').update(payload).eq('id', matchId).select('id').maybeSingle();
  raiseDatabaseError(error, 'match', 'update');
  if (!data) throw new Error('Match was not found or you do not have permission to update it.');
}

export async function assignMatchScorer(matchId: string, scorerId: string, scorerName: string): Promise<void> {
  const { data, error } = await supabase
    .from('matches')
    .update({ scorer_id: scorerId, scorer_name: scorerName })
    .eq('id', matchId)
    .select('id')
    .maybeSingle();
  raiseDatabaseError(error, 'match scorer', 'assign');
  if (!data) throw new Error('Match was not found or you do not have permission to assign its scorer.');
}

export async function updateMatchAssignments(
  matchId: string,
  input: { courtId: string | null; scorerId: string | null; scorerName: string | null; status: MatchStatus },
): Promise<void> {
  const { data, error } = await supabase.from('matches').update({
    court_id: input.courtId,
    scorer_id: input.scorerId,
    scorer_name: input.scorerName,
    status: input.status,
  }).eq('id', matchId).select('id').maybeSingle();
  raiseDatabaseError(error, 'match assignments', 'save');
  if (!data) throw new Error('Match was not found or you do not have permission to change its assignments.');
}
