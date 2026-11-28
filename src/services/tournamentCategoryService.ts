import { supabase } from '../lib/supabase';
import type { MatchCategory, TournamentCategory } from '../types/tournament';
import { raiseDatabaseError } from './databaseErrors';

export const TOURNAMENT_CATEGORY_COLUMNS =
  'id, tournament_id, name, category, max_participants, entry_fee, prize_pool, status, created_at, updated_at';

const CATEGORY_VALUES: Record<MatchCategory, true> = {
  mens_singles: true,
  womens_singles: true,
  mens_doubles: true,
  womens_doubles: true,
  mixed_doubles: true,
  boys_singles_u19: true,
  girls_singles_u19: true,
  open: true,
};

const CATEGORY_STATUSES: Record<TournamentCategory['status'], true> = {
  open: true,
  closed: true,
  in_progress: true,
  completed: true,
};

type CategoryRow = {
  id: string;
  tournament_id: string;
  name: string;
  category: unknown;
  max_participants: number;
  entry_fee: number | string;
  prize_pool: string | null;
  status: unknown;
  created_at: string;
  updated_at: string;
};

type CategoryFields = {
  name: string;
  category: MatchCategory;
  max_participants: number;
  entry_fee: number;
  prize_pool: string | null;
  status: TournamentCategory['status'];
};

export type TournamentCategoryCreateInput = Pick<
  TournamentCategory,
  'name' | 'category' | 'max_participants'
> &
  Partial<Pick<TournamentCategory, 'entry_fee' | 'prize_pool' | 'status'>>;

export type TournamentCategoryUpdateInput = Partial<TournamentCategoryCreateInput>;

function isOneOf<T extends string>(
  value: unknown,
  values: Record<T, true>
): value is T {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(values, value);
}

export function mapTournamentCategoryRow(value: unknown): TournamentCategory {
  if (!value || typeof value !== 'object') {
    throw new Error('The database returned an invalid tournament category.');
  }

  const row = value as CategoryRow;
  if (
    typeof row.id !== 'string' ||
    typeof row.tournament_id !== 'string' ||
    typeof row.name !== 'string' ||
    !isOneOf(row.category, CATEGORY_VALUES) ||
    !isOneOf(row.status, CATEGORY_STATUSES) ||
    !Number.isInteger(row.max_participants) ||
    row.max_participants < 1
  ) {
    throw new Error('The database returned invalid tournament category details.');
  }

  const entryFee =
    typeof row.entry_fee === 'number' ? row.entry_fee : Number(row.entry_fee);
  if (!Number.isFinite(entryFee) || entryFee < 0) {
    throw new Error('The database returned an invalid tournament category entry fee.');
  }

  return {
    id: row.id,
    tournament_id: row.tournament_id,
    name: row.name,
    category: row.category,
    max_participants: row.max_participants,
    entry_fee: entryFee,
    prize_pool: row.prize_pool ?? undefined,
    status: row.status,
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

function validateInput(input: TournamentCategoryCreateInput): CategoryFields {
  if (!isOneOf(input.category, CATEGORY_VALUES)) {
    throw new Error('Select a valid tournament category.');
  }
  const maxParticipants = input.max_participants;
  if (!Number.isInteger(maxParticipants) || maxParticipants < 1) {
    throw new Error('Maximum participants must be a positive whole number.');
  }
  const entryFee = input.entry_fee ?? 0;
  if (!Number.isFinite(entryFee) || entryFee < 0) {
    throw new Error('Entry fee must be zero or a positive number.');
  }
  const status = input.status ?? 'open';
  if (!isOneOf(status, CATEGORY_STATUSES)) {
    throw new Error('Select a valid category status.');
  }

  return {
    name: requiredText(input.name, 'Category name', 100),
    category: input.category,
    max_participants: maxParticipants,
    entry_fee: entryFee,
    prize_pool: input.prize_pool
      ? requiredText(input.prize_pool, 'Prize pool', 100)
      : null,
    status,
  };
}

function validateTournamentId(id: string): string {
  return requiredText(id, 'Tournament ID', 100);
}

function validateCategoryId(id: string): string {
  return requiredText(id, 'Category ID', 100);
}

export async function getTournamentCategories(
  tournamentId: string
): Promise<TournamentCategory[]> {
  const scopedTournamentId = validateTournamentId(tournamentId);
  const { data, error } = await supabase
    .from('tournament_categories')
    .select(TOURNAMENT_CATEGORY_COLUMNS)
    .eq('tournament_id', scopedTournamentId)
    .order('created_at', { ascending: true });

  raiseDatabaseError(error, 'tournament categories', 'load');
  return ((data ?? []) as CategoryRow[]).map(mapTournamentCategoryRow);
}

export async function createTournamentCategory(
  tournamentId: string,
  input: TournamentCategoryCreateInput
): Promise<TournamentCategory> {
  const scopedTournamentId = validateTournamentId(tournamentId);
  const fields = validateInput(input);
  const { data, error } = await supabase
    .from('tournament_categories')
    .insert({ ...fields, tournament_id: scopedTournamentId })
    .select(TOURNAMENT_CATEGORY_COLUMNS)
    .single();

  raiseDatabaseError(error, 'tournament category', 'create');
  if (!data) {
    throw new Error('Creating the tournament category did not return a record.');
  }
  return mapTournamentCategoryRow(data);
}

export async function updateTournamentCategory(
  tournamentId: string,
  categoryId: string,
  updates: TournamentCategoryUpdateInput
): Promise<TournamentCategory> {
  const scopedTournamentId = validateTournamentId(tournamentId);
  const scopedCategoryId = validateCategoryId(categoryId);
  if (Object.keys(updates).length === 0) {
    throw new Error('Provide at least one tournament category field to update.');
  }

  const normalized: Record<string, string | number | null> = {};
  if (updates.name !== undefined) {
    normalized.name = requiredText(updates.name, 'Category name', 100);
  }
  if (updates.category !== undefined) {
    if (!isOneOf(updates.category, CATEGORY_VALUES)) {
      throw new Error('Select a valid tournament category.');
    }
    normalized.category = updates.category;
  }
  if (updates.max_participants !== undefined) {
    if (!Number.isInteger(updates.max_participants) || updates.max_participants < 1) {
      throw new Error('Maximum participants must be a positive whole number.');
    }
    normalized.max_participants = updates.max_participants;
  }
  if (updates.entry_fee !== undefined) {
    if (!Number.isFinite(updates.entry_fee) || updates.entry_fee < 0) {
      throw new Error('Entry fee must be zero or a positive number.');
    }
    normalized.entry_fee = updates.entry_fee;
  }
  if (updates.prize_pool !== undefined) {
    normalized.prize_pool = updates.prize_pool
      ? requiredText(updates.prize_pool, 'Prize pool', 100)
      : null;
  }
  if (updates.status !== undefined) {
    if (!isOneOf(updates.status, CATEGORY_STATUSES)) {
      throw new Error('Select a valid category status.');
    }
    normalized.status = updates.status;
  }
  if (Object.keys(normalized).length === 0) {
    throw new Error('Provide at least one valid tournament category field to update.');
  }

  const { data, error } = await supabase
    .from('tournament_categories')
    .update(normalized)
    .eq('tournament_id', scopedTournamentId)
    .eq('id', scopedCategoryId)
    .select(TOURNAMENT_CATEGORY_COLUMNS)
    .maybeSingle();

  raiseDatabaseError(error, 'tournament category', 'update');
  if (!data) {
    throw new Error('Category was not found or is not available in this tournament.');
  }
  return mapTournamentCategoryRow(data);
}

export async function deleteTournamentCategory(
  tournamentId: string,
  categoryId: string
): Promise<void> {
  const { data, error } = await supabase
    .from('tournament_categories')
    .delete()
    .eq('tournament_id', validateTournamentId(tournamentId))
    .eq('id', validateCategoryId(categoryId))
    .select('id')
    .maybeSingle();

  raiseDatabaseError(error, 'tournament category', 'delete');
  if (!data) {
    throw new Error('Category was not found or is not available in this tournament.');
  }
}
