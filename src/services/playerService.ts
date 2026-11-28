import { supabase } from '../lib/supabase';
import type { Gender, PlayerRecord, PlayerStatus } from '../types/player';

const PLAYER_COLUMNS =
  'id, full_name, avatar_url, gender, city, country, player_identifier, ranking, seed, status, club, created_at, updated_at';

const GENDERS: Record<Gender, true> = {
  male: true,
  female: true,
  other: true,
};

const PLAYER_STATUSES: Record<PlayerStatus, true> = {
  active: true,
  injured: true,
  suspended: true,
  inactive: true,
};

type PlayerRow = {
  id: string;
  full_name: string;
  avatar_url: string | null;
  gender: unknown;
  city: string;
  country: string;
  player_identifier: string;
  ranking: number | null;
  seed: number | null;
  status: unknown;
  club: string | null;
  created_at: string;
  updated_at: string;
};

type PlayerFields = Pick<
  PlayerRecord,
  | 'full_name'
  | 'avatar_url'
  | 'gender'
  | 'city'
  | 'country'
  | 'player_identifier'
  | 'ranking'
  | 'seed'
  | 'status'
  | 'club'
>;

export type PlayerCreateInput = Pick<
  PlayerFields,
  'full_name' | 'gender' | 'city' | 'player_identifier'
> &
  Partial<Pick<PlayerFields, 'avatar_url' | 'country' | 'ranking' | 'seed' | 'status' | 'club'>>;

export type PlayerUpdateInput = Partial<
  Omit<PlayerFields, 'ranking' | 'seed' | 'avatar_url' | 'club' | 'country'>
> & {
  avatar_url?: string | null;
  country?: string | null;
  ranking?: number | null;
  seed?: number | null;
  club?: string | null;
};

type SupabaseFailure = {
  code?: string;
  message?: string;
  status?: number;
  name?: string;
};

function isOneOf<T extends string>(
  value: unknown,
  values: Record<T, true>
): value is T {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(values, value)
  );
}

function mapPlayerRow(row: PlayerRow): PlayerRecord {
  if (!isOneOf(row.gender, GENDERS)) {
    throw new Error('The database returned an invalid player gender.');
  }
  if (!isOneOf(row.status, PLAYER_STATUSES)) {
    throw new Error('The database returned an invalid player status.');
  }

  return {
    id: row.id,
    full_name: row.full_name,
    avatar_url: row.avatar_url ?? undefined,
    gender: row.gender,
    city: row.city,
    country: row.country,
    player_identifier: row.player_identifier,
    ranking: row.ranking ?? undefined,
    seed: row.seed ?? undefined,
    status: row.status,
    club: row.club ?? undefined,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function requiredText(value: string, label: string, maxLength: number): string {
  const normalized = value.trim();
  if (!normalized) {
    throw new Error(`${label} is required.`);
  }
  if (normalized.length > maxLength) {
    throw new Error(`${label} must be ${maxLength} characters or fewer.`);
  }
  return normalized;
}

function optionalText(value: string | null | undefined, label: string, maxLength: number) {
  if (value === undefined || value === null) return value;
  const normalized = value.trim();
  if (normalized.length > maxLength) {
    throw new Error(`${label} must be ${maxLength} characters or fewer.`);
  }
  return normalized || null;
}

function validatePositiveInteger(value: number | null | undefined, label: string): void {
  if (value !== undefined && value !== null && (!Number.isInteger(value) || value <= 0)) {
    throw new Error(`${label} must be a positive whole number.`);
  }
}

function validateGender(value: unknown): Gender {
  if (!isOneOf(value, GENDERS)) {
    throw new Error('Select a valid player gender.');
  }
  return value;
}

function validateStatus(value: unknown): PlayerStatus {
  if (!isOneOf(value, PLAYER_STATUSES)) {
    throw new Error('Select a valid player status.');
  }
  return value;
}

function mapSupabaseError(error: SupabaseFailure, operation: string): Error {
  const code = error.code?.toUpperCase();
  const message = error.message?.toLowerCase() ?? '';

  if (code === '23505') {
    return new Error('That player identifier is already registered.');
  }
  if (code === '42501' && message.includes('row-level security')) {
    return new Error(
      `The database row policy (RLS) denied this player ${operation}. ${
        operation === 'create'
          ? 'Player creation is restricted to Super Admins.'
          : 'Your account is not permitted to manage this player.'
      }`
    );
  }
  if (code === '42501') {
    return new Error(
      `Database privileges do not allow this player ${operation}. Ask an administrator to verify the deployed grants.`
    );
  }
  if (code === '23514' || code === '22P02' || code === '22001') {
    return new Error('Player details do not satisfy the database requirements. Check the entered values.');
  }
  if (code === '23503') {
    return new Error('This player is still referenced by a match and cannot be deleted.');
  }
  if (
    error.status === 401 ||
    code === 'PGRST301' ||
    message.includes('jwt') ||
    message.includes('not authenticated')
  ) {
    return new Error('Your session is not valid. Sign in again and retry the player operation.');
  }
  if (
    error.name?.toLowerCase() === 'typeerror' ||
    message.includes('failed to fetch') ||
    message.includes('network')
  ) {
    return new Error('Unable to reach the database. Check your connection and try again.');
  }
  return new Error(`Unable to ${operation} player. Please try again.`);
}

function raiseIfError(error: SupabaseFailure | null, operation: string): void {
  if (error) {
    throw mapSupabaseError(error, operation);
  }
}

function requirePlayer(row: PlayerRow | null, operation: string): PlayerRecord {
  if (!row) {
    throw new Error(
      `Player was not found or your role is not permitted to ${operation} it.`
    );
  }
  return mapPlayerRow(row);
}

function validateId(id: string): string {
  return requiredText(id, 'Player ID', 100);
}

export async function getPlayers(): Promise<PlayerRecord[]> {
  const { data, error } = await supabase
    .from('players')
    .select(PLAYER_COLUMNS)
    .order('full_name', { ascending: true });

  raiseIfError(error, 'load');
  return ((data ?? []) as PlayerRow[]).map(mapPlayerRow);
}

export async function getPlayerById(id: string): Promise<PlayerRecord | null> {
  const playerId = validateId(id);
  const { data, error } = await supabase
    .from('players')
    .select(PLAYER_COLUMNS)
    .eq('id', playerId)
    .maybeSingle();

  raiseIfError(error, 'load');
  return data ? mapPlayerRow(data as PlayerRow) : null;
}

export async function createPlayer(input: PlayerCreateInput): Promise<PlayerRecord> {
  const payload = {
    full_name: requiredText(input.full_name, 'Full name', 255),
    gender: validateGender(input.gender),
    city: requiredText(input.city, 'City', 100),
    player_identifier: requiredText(input.player_identifier, 'Player identifier', 100),
    ...(input.avatar_url !== undefined && {
      avatar_url: optionalText(input.avatar_url, 'Avatar URL', Number.MAX_SAFE_INTEGER),
    }),
    ...(input.country?.trim() && {
      country: requiredText(input.country, 'Country', 100),
    }),
    ...(input.ranking !== undefined && { ranking: input.ranking }),
    ...(input.seed !== undefined && { seed: input.seed }),
    ...(input.status !== undefined && { status: validateStatus(input.status) }),
    ...(input.club !== undefined && { club: optionalText(input.club, 'Club', 255) }),
  };

  validatePositiveInteger(input.ranking, 'Ranking');
  validatePositiveInteger(input.seed, 'Seed');
  const { data, error } = await supabase
    .from('players')
    .insert(payload)
    .select(PLAYER_COLUMNS)
    .single();

  raiseIfError(error, 'create');
  return requirePlayer(data as PlayerRow | null, 'create');
}

export async function updatePlayer(
  id: string,
  updates: PlayerUpdateInput
): Promise<PlayerRecord> {
  const playerId = validateId(id);
  const payload: Record<string, string | number | null> = {};

  if (updates.full_name !== undefined) {
    payload.full_name = requiredText(updates.full_name, 'Full name', 255);
  }
  if (updates.gender !== undefined) {
    payload.gender = validateGender(updates.gender);
  }
  if (updates.city !== undefined) payload.city = requiredText(updates.city, 'City', 100);
  if (updates.player_identifier !== undefined) {
    payload.player_identifier = requiredText(updates.player_identifier, 'Player identifier', 100);
  }
  if (updates.country !== undefined) {
    payload.country = requiredText(updates.country ?? '', 'Country', 100);
  }
  if (updates.avatar_url !== undefined) {
    payload.avatar_url = optionalText(updates.avatar_url, 'Avatar URL', Number.MAX_SAFE_INTEGER) ?? null;
  }
  if (updates.club !== undefined) {
    payload.club = optionalText(updates.club, 'Club', 255) ?? null;
  }
  if (updates.ranking !== undefined) {
    validatePositiveInteger(updates.ranking, 'Ranking');
    payload.ranking = updates.ranking;
  }
  if (updates.seed !== undefined) {
    validatePositiveInteger(updates.seed, 'Seed');
    payload.seed = updates.seed;
  }
  if (updates.status !== undefined) {
    payload.status = validateStatus(updates.status);
  }

  if (Object.keys(payload).length === 0) {
    throw new Error('Provide at least one player field to update.');
  }

  const { data, error } = await supabase
    .from('players')
    .update(payload)
    .eq('id', playerId)
    .select(PLAYER_COLUMNS)
    .maybeSingle();

  raiseIfError(error, 'update');
  return requirePlayer(data as PlayerRow | null, 'update');
}

export async function deletePlayer(id: string): Promise<void> {
  const playerId = validateId(id);
  const { data, error } = await supabase
    .from('players')
    .delete()
    .eq('id', playerId)
    .select('id')
    .maybeSingle();

  raiseIfError(error, 'delete');
  if (!data) {
    throw new Error('Player was not found or your role is not permitted to delete it.');
  }
}
