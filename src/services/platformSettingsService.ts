import { supabase } from '../lib/supabase';
import { raiseDatabaseError } from './databaseErrors';

export interface PlatformSettings {
  points_per_game: number;
  point_cap: number;
  lead_to_win: number;
  decider_swap_point: number;
  audio_beep: boolean;
  auto_commentary: boolean;
  updated_at: string;
  updated_by: string | null;
}

export type PlatformSettingsInput = Omit<PlatformSettings, 'updated_at' | 'updated_by'>;

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  points_per_game: 21,
  point_cap: 30,
  lead_to_win: 2,
  decider_swap_point: 11,
  audio_beep: true,
  auto_commentary: true,
  updated_at: '',
  updated_by: null,
};

const COLUMNS = 'id, points_per_game, point_cap, lead_to_win, decider_swap_point, audio_beep, auto_commentary, updated_at, updated_by';

function mapSettings(row: PlatformSettings & { id: boolean }): PlatformSettings {
  return {
    points_per_game: row.points_per_game,
    point_cap: row.point_cap,
    lead_to_win: row.lead_to_win,
    decider_swap_point: row.decider_swap_point,
    audio_beep: row.audio_beep,
    auto_commentary: row.auto_commentary,
    updated_at: row.updated_at,
    updated_by: row.updated_by,
  };
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const { data, error } = await supabase
    .from('platform_settings')
    .select(COLUMNS)
    .eq('id', true)
    .single();
  raiseDatabaseError(error, 'platform settings', 'load');
  if (!data) throw new Error('The database did not return platform settings. Apply the latest database migration and retry.');
  return mapSettings(data as PlatformSettings & { id: boolean });
}

export async function savePlatformSettings(
  input: PlatformSettingsInput,
  expectedUpdatedAt: string
): Promise<PlatformSettings> {
  if (!Number.isInteger(input.points_per_game) || input.points_per_game < 1 || input.points_per_game > 29) {
    throw new Error('Points per game must be from 1 to 29.');
  }
  if (!Number.isInteger(input.point_cap) || input.point_cap <= input.points_per_game || input.point_cap > 50) {
    throw new Error('The point cap must be greater than the points per game and no more than 50.');
  }
  if (!Number.isInteger(input.lead_to_win) || input.lead_to_win < 1 || input.lead_to_win > 10) {
    throw new Error('The winning lead must be from 1 to 10.');
  }
  if (!Number.isInteger(input.decider_swap_point) || input.decider_swap_point < 1 || input.decider_swap_point >= input.point_cap) {
    throw new Error('The deciding game end change point must be below the point cap.');
  }
  if (!expectedUpdatedAt) throw new Error('Reload platform settings before saving changes.');

  const { data: userData, error: userError } = await supabase.auth.getUser();
  raiseDatabaseError(userError, 'current user', 'load');
  if (!userData.user) throw new Error('Sign in with a platform administrator account to save these settings.');

  const { data, error } = await supabase
    .from('platform_settings')
    .update({ ...input, updated_by: userData.user.id })
    .eq('id', true)
    .eq('updated_at', expectedUpdatedAt)
    .select(COLUMNS)
    .single();
  if (error?.code === 'PGRST116') throw new Error('Platform settings changed elsewhere. Reload the latest values before saving.');
  raiseDatabaseError(error, 'platform settings', 'update');
  if (!data) throw new Error('The database did not confirm the saved platform settings.');
  return mapSettings(data as PlatformSettings & { id: boolean });
}
