import { supabase } from '../lib/supabase';
import type { Court, CourtCurrentMatch } from '../types/match';
import { raiseDatabaseError } from './databaseErrors';

const COURT_COLUMNS =
  'id, tournament_id, name, court_number, is_available, current_match_id, created_at, updated_at';
const CURRENT_MATCH_COLUMNS =
  'id, tournament_id, category, round_name, match_number, status, match_participants(side, name)';
const MATCH_STATUSES: Record<CourtCurrentMatch['status'], true> = {
  scheduled: true,
  ready: true,
  live: true,
  paused: true,
  completed: true,
  cancelled: true,
};

type CourtRow = {
  id: string;
  tournament_id: string;
  name: string;
  court_number: number;
  is_available: boolean;
  current_match_id: string | null;
  created_at: string;
  updated_at: string;
};

type CurrentMatchRow = {
  id: string;
  tournament_id: string;
  category: string;
  round_name: string;
  match_number: number;
  status: CourtCurrentMatch['status'];
  match_participants: Array<{ side: 'A' | 'B'; name: string }> | null;
};

export interface CourtCreateInput {
  name: string;
  court_number: number;
}

export type CourtUpdateInput = Partial<CourtCreateInput> & {
  is_available?: boolean;
};

function validateId(value: string, label: string): string {
  const normalized = value.trim();
  if (!normalized) {
    throw new Error(`${label} is required.`);
  }
  return normalized;
}

function validateName(name: string): string {
  const normalized = name.trim();
  if (!normalized) {
    throw new Error('Court name is required.');
  }
  if (normalized.length > 100) {
    throw new Error('Court name must be 100 characters or fewer.');
  }
  return normalized;
}

function validateCourtNumber(courtNumber: number): number {
  if (!Number.isInteger(courtNumber) || courtNumber <= 0) {
    throw new Error('Court number must be a positive whole number.');
  }
  return courtNumber;
}

function mapCourt(row: CourtRow, currentMatch?: CourtCurrentMatch): Court {
  if (
    typeof row.id !== 'string' ||
    typeof row.tournament_id !== 'string' ||
    typeof row.name !== 'string' ||
    !Number.isInteger(row.court_number) ||
    typeof row.is_available !== 'boolean'
  ) {
    throw new Error('The database returned invalid court details.');
  }

  return {
    id: row.id,
    tournament_id: row.tournament_id,
    name: row.name,
    court_number: row.court_number,
    is_available: row.is_available,
    current_match_id: row.current_match_id ?? undefined,
    current_match: currentMatch,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function mapCurrentMatch(row: CurrentMatchRow): CourtCurrentMatch {
  if (
    typeof row.id !== 'string' ||
    typeof row.round_name !== 'string' ||
    !Number.isInteger(row.match_number) ||
    !Array.isArray(row.match_participants) ||
    !Object.prototype.hasOwnProperty.call(MATCH_STATUSES, row.status)
  ) {
    throw new Error('The database returned invalid current match details for a court.');
  }

  const participantNames = new Map(
    row.match_participants.map((participant) => [participant.side, participant.name])
  );
  return {
    id: row.id,
    category: row.category,
    round_name: row.round_name,
    match_number: row.match_number,
    status: row.status,
    side_a_name: participantNames.get('A'),
    side_b_name: participantNames.get('B'),
  };
}

export async function getCourtsByTournament(tournamentId: string): Promise<Court[]> {
  const scopedTournamentId = validateId(tournamentId, 'Tournament ID');
  const { data, error } = await supabase
    .from('courts')
    .select(COURT_COLUMNS)
    .eq('tournament_id', scopedTournamentId)
    .order('court_number', { ascending: true });

  raiseDatabaseError(error, 'courts', 'load');
  const rows = (data ?? []) as CourtRow[];
  const currentMatchIds = rows
    .map((court) => court.current_match_id)
    .filter((id): id is string => Boolean(id));
  if (currentMatchIds.length === 0) {
    return rows.map((row) => mapCourt(row));
  }

  const { data: matchData, error: matchError } = await supabase
    .from('matches')
    .select(CURRENT_MATCH_COLUMNS)
    .eq('tournament_id', scopedTournamentId)
    .in('id', currentMatchIds);
  raiseDatabaseError(matchError, 'current court matches', 'load');

  const matches = new Map(
    ((matchData ?? []) as CurrentMatchRow[]).map((row) => [row.id, mapCurrentMatch(row)])
  );
  return rows.map((row) => mapCourt(row, row.current_match_id ? matches.get(row.current_match_id) : undefined));
}

export async function createCourt(
  tournamentId: string,
  input: CourtCreateInput
): Promise<Court> {
  const payload = {
    tournament_id: validateId(tournamentId, 'Tournament ID'),
    name: validateName(input.name),
    court_number: validateCourtNumber(input.court_number),
  };
  const { data, error } = await supabase
    .from('courts')
    .insert(payload)
    .select(COURT_COLUMNS)
    .single();

  raiseDatabaseError(error, 'court', 'create');
  if (!data) {
    throw new Error('Creating the court did not return a record.');
  }
  return mapCourt(data as CourtRow);
}

export async function updateCourt(
  courtId: string,
  tournamentId: string,
  updates: CourtUpdateInput
): Promise<Court> {
  const scopedCourtId = validateId(courtId, 'Court ID');
  const scopedTournamentId = validateId(tournamentId, 'Tournament ID');
  const payload: CourtUpdateInput = {};

  if (updates.name !== undefined) payload.name = validateName(updates.name);
  if (updates.court_number !== undefined) {
    payload.court_number = validateCourtNumber(updates.court_number);
  }
  if (updates.is_available !== undefined) {
    if (typeof updates.is_available !== 'boolean') {
      throw new Error('Court availability must be true or false.');
    }
    payload.is_available = updates.is_available;
  }
  if (Object.keys(payload).length === 0) {
    throw new Error('Provide at least one court field to update.');
  }

  const { data, error } = await supabase
    .from('courts')
    .update(payload)
    .eq('tournament_id', scopedTournamentId)
    .eq('id', scopedCourtId)
    .select(COURT_COLUMNS)
    .maybeSingle();

  raiseDatabaseError(error, 'court', 'update');
  if (!data) {
    throw new Error('Court was not found or is not available in this tournament.');
  }
  return mapCourt(data as CourtRow);
}

export async function updateCourtAvailability(
  courtId: string,
  tournamentId: string,
  isAvailable: boolean
): Promise<Court> {
  return updateCourt(courtId, tournamentId, { is_available: isAvailable });
}

export async function deleteCourt(courtId: string, tournamentId: string): Promise<void> {
  const { data, error } = await supabase
    .from('courts')
    .delete()
    .eq('tournament_id', validateId(tournamentId, 'Tournament ID'))
    .eq('id', validateId(courtId, 'Court ID'))
    .select('id')
    .maybeSingle();

  raiseDatabaseError(error, 'court', 'delete');
  if (!data) {
    throw new Error('Court was not found or is not available in this tournament.');
  }
}
