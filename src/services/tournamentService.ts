import { supabase } from '../lib/supabase';
import type { SportId } from '../types/sports';
import type { Tournament, TournamentFormat, TournamentStatus } from '../types/tournament';
import {
  mapTournamentCategoryRow,
  TOURNAMENT_CATEGORY_COLUMNS,
} from './tournamentCategoryService';

const TOURNAMENT_COLUMNS =
  `id, name, slug, description, sport, format, status, banner_url, logo_url, start_date, end_date, venue, city, country, organizer, total_courts, total_players, total_matches, created_at, updated_at, is_public, tournament_categories(${TOURNAMENT_CATEGORY_COLUMNS})`;

const SUPPORTED_SPORT_IDS: Record<SportId, true> = {
  badminton: true,
  cricket: true,
  football: true,
  basketball: true,
  tennis: true,
  'table-tennis': true,
  volleyball: true,
};

type TournamentRow = Pick<
  Tournament,
  | 'id'
  | 'name'
  | 'slug'
  | 'format'
  | 'status'
  | 'start_date'
  | 'end_date'
  | 'venue'
  | 'city'
  | 'country'
  | 'organizer'
  | 'total_courts'
  | 'total_players'
  | 'total_matches'
  | 'created_at'
  | 'updated_at'
> & {
  sport: unknown;
  description: string | null;
  banner_url: string | null;
  logo_url: string | null;
  is_public: unknown;
  tournament_categories: unknown;
};

export interface TournamentCreateInput {
  name: string;
  slug?: string;
  description?: string;
  sport?: Tournament['sport'];
  format: TournamentFormat;
  status: TournamentStatus;
  banner_url?: string | null;
  logo_url?: string | null;
  start_date: string;
  end_date: string;
  venue: string;
  city: string;
  country?: string;
  organizer: string;
  organizer_id: string;
  total_courts: number;
  total_players?: number;
  total_matches?: number;
  is_public?: boolean;
}

export type TournamentUpdateInput = Partial<
  Pick<
    Tournament,
    | 'name'
    | 'slug'
    | 'description'
    | 'sport'
    | 'format'
    | 'status'
    | 'banner_url'
    | 'logo_url'
    | 'start_date'
    | 'end_date'
    | 'venue'
    | 'city'
    | 'country'
    | 'organizer'
    | 'total_courts'
    | 'total_players'
    | 'total_matches'
  >
> & { is_public?: boolean };

function mapTournamentRow(row: TournamentRow): Tournament {
  if (
    typeof row.sport !== 'string' ||
    !Object.prototype.hasOwnProperty.call(SUPPORTED_SPORT_IDS, row.sport)
  ) {
    throw new Error('The database returned an unsupported tournament sport.');
  }
  if (typeof row.is_public !== 'boolean') {
    throw new Error('The database returned an invalid tournament visibility value.');
  }

  if (!Array.isArray(row.tournament_categories)) {
    throw new Error('The database returned invalid tournament categories.');
  }

  const { tournament_categories: categoryRows, ...tournamentFields } = row;
  return {
    ...tournamentFields,
    sport: row.sport as SportId,
    is_public: row.is_public,
    description: row.description ?? '',
    banner_url: row.banner_url ?? undefined,
    logo_url: row.logo_url ?? undefined,
    categories: categoryRows.map(mapTournamentCategoryRow),
  };
}

function raiseIfError(error: { code?: string; message: string } | null): void {
  if (!error) return;
  if (error.code === '23505') {
    throw new Error('A tournament with this slug already exists. Change the name and try again.');
  }
  throw new Error(error.message);
}

function requireRow(row: TournamentRow | null, operation: string): TournamentRow {
  if (!row) {
    throw new Error(`${operation} did not return a tournament.`);
  }
  return row;
}

function slugFromName(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export async function getTournaments(): Promise<Tournament[]> {
  const { data, error } = await supabase
    .from('tournaments')
    .select(TOURNAMENT_COLUMNS)
    .order('start_date', { ascending: true });

  raiseIfError(error);
  const rows = (data ?? []) as TournamentRow[];
  if (!rows.length) return [];
  const { data: stats, error: statsError } = await supabase
    .from('tournament_statistics')
    .select('tournament_id, total_players, total_matches, total_courts')
    .in('tournament_id', rows.map((row) => row.id));
  raiseIfError(statsError);
  const statsById = new Map((stats ?? []).map((record) => [record.tournament_id, record]));
  return rows.map((row) => {
    const tournament = mapTournamentRow(row);
    const current = statsById.get(row.id);
    return current ? {
      ...tournament,
      total_players: current.total_players,
      total_matches: current.total_matches,
      total_courts: current.total_courts,
    } : tournament;
  });
}

export async function getTournamentById(id: string): Promise<Tournament | null> {
  const { data, error } = await supabase
    .from('tournaments')
    .select(TOURNAMENT_COLUMNS)
    .eq('id', id)
    .maybeSingle();

  raiseIfError(error);
  if (!data) return null;
  const tournament = mapTournamentRow(data as TournamentRow);
  const { data: stats, error: statsError } = await supabase
    .from('tournament_statistics')
    .select('total_players, total_matches, total_courts')
    .eq('tournament_id', id)
    .maybeSingle();
  raiseIfError(statsError);
  return stats ? { ...tournament, ...stats } : tournament;
}

export async function createTournament(input: TournamentCreateInput): Promise<Tournament> {
  const slug = slugFromName(input.slug?.trim() || input.name);
  if (!slug) {
    throw new Error('Tournament name must contain letters or numbers.');
  }

  const payload = {
    name: input.name.trim(),
    slug,
    description: input.description?.trim() || null,
    sport: input.sport ?? 'badminton',
    format: input.format,
    status: input.status,
    banner_url: input.banner_url ?? null,
    logo_url: input.logo_url ?? null,
    start_date: input.start_date,
    end_date: input.end_date,
    venue: input.venue.trim(),
    city: input.city.trim(),
    country: input.country ?? 'India',
    organizer: input.organizer.trim(),
    organizer_id: input.organizer_id,
    total_courts: input.total_courts,
    total_players: input.total_players ?? 0,
    total_matches: input.total_matches ?? 0,
    is_public: input.is_public ?? false,
  };

  const { data, error } = await supabase
    .from('tournaments')
    .insert(payload)
    .select(TOURNAMENT_COLUMNS)
    .single();

  raiseIfError(error);
  return mapTournamentRow(requireRow(data as TournamentRow | null, 'Creating the tournament'));
}

export async function updateTournament(
  id: string,
  updates: TournamentUpdateInput
): Promise<Tournament> {
  const payload: Partial<TournamentRow> = {};

  if (updates.name !== undefined) payload.name = updates.name;
  if (updates.slug !== undefined) payload.slug = updates.slug;
  if (updates.description !== undefined) payload.description = updates.description;
  if (updates.sport !== undefined) payload.sport = updates.sport;
  if (updates.format !== undefined) payload.format = updates.format;
  if (updates.status !== undefined) payload.status = updates.status;
  if (updates.banner_url !== undefined) payload.banner_url = updates.banner_url ?? null;
  if (updates.logo_url !== undefined) payload.logo_url = updates.logo_url ?? null;
  if (updates.start_date !== undefined) payload.start_date = updates.start_date;
  if (updates.end_date !== undefined) payload.end_date = updates.end_date;
  if (updates.venue !== undefined) payload.venue = updates.venue;
  if (updates.city !== undefined) payload.city = updates.city;
  if (updates.country !== undefined) payload.country = updates.country;
  if (updates.organizer !== undefined) payload.organizer = updates.organizer;
  if (updates.total_courts !== undefined) payload.total_courts = updates.total_courts;
  if (updates.total_players !== undefined) payload.total_players = updates.total_players;
  if (updates.total_matches !== undefined) payload.total_matches = updates.total_matches;
  if (updates.is_public !== undefined) payload.is_public = updates.is_public;

  if (Object.keys(payload).length === 0) {
    throw new Error('At least one tournament field is required.');
  }

  const { data, error } = await supabase
    .from('tournaments')
    .update(payload)
    .eq('id', id)
    .select(TOURNAMENT_COLUMNS)
    .single();

  raiseIfError(error);
  return mapTournamentRow(requireRow(data as TournamentRow | null, 'Updating the tournament'));
}

export async function updateTournamentVisibility(
  id: string,
  isPublic: boolean
): Promise<Tournament> {
  const { data, error } = await supabase
    .from('tournaments')
    .update({ is_public: isPublic })
    .eq('id', id)
    .select(TOURNAMENT_COLUMNS)
    .single();

  raiseIfError(error);
  return mapTournamentRow(requireRow(data as TournamentRow | null, 'Updating tournament visibility'));
}

export async function deleteTournament(id: string): Promise<void> {
  const { data, error } = await supabase
    .from('tournaments')
    .delete()
    .eq('id', id)
    .select('id')
    .single();

  raiseIfError(error);
  if (!data) {
    throw new Error('Deleting the tournament did not affect a visible tournament.');
  }
}
