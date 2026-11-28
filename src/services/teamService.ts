import { supabase } from '../lib/supabase';
import type { PlayerRecord, Team } from '../types/player';
import type { MatchCategory } from '../types/tournament';
import { getPlayers } from './playerService';
import { getTournamentCategories } from './tournamentCategoryService';
import { raiseDatabaseError } from './databaseErrors';

const TEAM_COLUMNS =
  'id, name, tournament_id, category, seed, created_at, updated_at, team_players(id, team_id, player_id, created_at)';

const DOUBLES_CATEGORIES: Record<Extract<MatchCategory, 'mens_doubles' | 'womens_doubles' | 'mixed_doubles'>, true> = {
  mens_doubles: true,
  womens_doubles: true,
  mixed_doubles: true,
};
const DOUBLES_CATEGORY_VALUES = Object.keys(DOUBLES_CATEGORIES);

type TeamMembershipRow = {
  id: string;
  team_id: string;
  player_id: string;
  created_at: string;
};

type TeamRow = {
  id: string;
  name: string;
  tournament_id: string;
  category: unknown;
  seed: number | null;
  created_at: string;
  updated_at: string;
  team_players: TeamMembershipRow[] | null;
};

export interface TeamMutationInput {
  name: string;
  tournament_id: string;
  category: MatchCategory;
  seed?: number | null;
  player_ids: string[];
}

export type TeamUpdateInput = Pick<TeamMutationInput, 'name' | 'category' | 'seed' | 'player_ids'>;

function isDoublesCategory(
  value: unknown
): value is Extract<MatchCategory, 'mens_doubles' | 'womens_doubles' | 'mixed_doubles'> {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(DOUBLES_CATEGORIES, value)
  );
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

function validateTeamInput(input: TeamMutationInput): TeamMutationInput {
  const name = requiredText(input.name, 'Team name', 255);
  const tournamentId = requiredText(input.tournament_id, 'Tournament ID', 100);
  if (!isDoublesCategory(input.category)) {
    throw new Error('Select a valid doubles category.');
  }
  if (
    input.seed !== undefined &&
    input.seed !== null &&
    (!Number.isInteger(input.seed) || input.seed <= 0)
  ) {
    throw new Error('Team seed must be a positive whole number.');
  }
  if (
    !Array.isArray(input.player_ids) ||
    input.player_ids.length !== 2 ||
    input.player_ids.some((id) => typeof id !== 'string' || !id.trim()) ||
    new Set(input.player_ids).size !== 2
  ) {
    throw new Error('A doubles team requires two distinct players.');
  }

  return {
    name,
    tournament_id: tournamentId,
    category: input.category,
    seed: input.seed ?? null,
    player_ids: [...input.player_ids],
  };
}

function validateId(value: string, label: string): string {
  return requiredText(value, label, 100);
}

function validateTeamRow(row: TeamRow, playersById: Map<string, PlayerRecord>): Team {
  if (
    typeof row.id !== 'string' ||
    typeof row.name !== 'string' ||
    typeof row.tournament_id !== 'string' ||
    !isDoublesCategory(row.category) ||
    !Array.isArray(row.team_players)
  ) {
    throw new Error('The database returned invalid team details.');
  }

  const memberships = row.team_players.map((membership) => {
    if (
      typeof membership.player_id !== 'string' ||
      membership.team_id !== row.id
    ) {
      throw new Error('The database returned invalid team membership details.');
    }

    const player = playersById.get(membership.player_id);
    if (!player) {
      throw new Error(
        'One or more team members are not visible to this account under the current database policies.'
      );
    }
    return player;
  });

  return {
    id: row.id,
    name: row.name,
    tournament_id: row.tournament_id,
    category: row.category,
    player_ids: row.team_players.map((membership) => membership.player_id),
    players: memberships,
    seed: row.seed ?? undefined,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function getTeamsByTournament(tournamentId: string): Promise<Team[]> {
  const scopedTournamentId = validateId(tournamentId, 'Tournament ID');
  const { data, error } = await supabase
    .from('teams')
    .select(TEAM_COLUMNS)
    .eq('tournament_id', scopedTournamentId)
    .in('category', DOUBLES_CATEGORY_VALUES)
    .order('created_at', { ascending: true });

  raiseDatabaseError(error, 'teams', 'load');
  const rows = (data ?? []) as TeamRow[];
  if (rows.length === 0) return [];

  const players = await getPlayers();
  const playersById = new Map(players.map((player) => [player.id, player]));
  return rows.map((row) => validateTeamRow(row, playersById));
}

export async function createTeamWithPlayers(input: TeamMutationInput): Promise<string> {
  const valid = validateTeamInput(input);
  await validateTeamAssociations(valid);
  const { data, error } = await supabase.rpc('create_tournament_team_with_players', {
    p_tournament_id: valid.tournament_id,
    p_name: valid.name,
    p_category: valid.category,
    p_seed: valid.seed ?? null,
    p_player_ids: valid.player_ids,
  });

  raiseDatabaseError(error, 'team', 'create');
  if (typeof data !== 'string' || !data) {
    throw new Error('Creating the team did not return a team ID.');
  }
  return data;
}

export async function updateTeamWithPlayers(
  teamId: string,
  tournamentId: string,
  updates: TeamUpdateInput
): Promise<void> {
  const scopedTeamId = validateId(teamId, 'Team ID');
  const valid = validateTeamInput({ ...updates, tournament_id: tournamentId });
  await validateTeamAssociations(valid);
  const { error } = await supabase.rpc('update_tournament_team_with_players', {
    p_team_id: scopedTeamId,
    p_tournament_id: valid.tournament_id,
    p_name: valid.name,
    p_category: valid.category,
    p_seed: valid.seed ?? null,
    p_player_ids: valid.player_ids,
  });

  raiseDatabaseError(error, 'team', 'update');
}

async function validateTeamAssociations(input: TeamMutationInput): Promise<void> {
  const [categories, players] = await Promise.all([
    getTournamentCategories(input.tournament_id),
    getPlayers(),
  ]);
  if (
    !categories.some(
      (category) =>
        category.tournament_id === input.tournament_id &&
        category.category === input.category
    )
  ) {
    throw new Error('The selected doubles category is not configured for this tournament.');
  }

  const visiblePlayerIds = new Set(players.map((player) => player.id));
  if (input.player_ids.some((playerId) => !visiblePlayerIds.has(playerId))) {
    throw new Error(
      'One or more selected players are not available to this account under the current database policies.'
    );
  }
}

export async function deleteTeam(teamId: string, tournamentId: string): Promise<void> {
  const { data, error } = await supabase
    .from('teams')
    .delete()
    .eq('tournament_id', validateId(tournamentId, 'Tournament ID'))
    .eq('id', validateId(teamId, 'Team ID'))
    .select('id')
    .maybeSingle();

  raiseDatabaseError(error, 'team', 'delete');
  if (!data) {
    throw new Error('Team was not found or is not available in this tournament.');
  }
}
