import type { MatchCategory } from './tournament';

export type Gender = 'male' | 'female' | 'other';
export type PlayerStatus = 'active' | 'injured' | 'suspended' | 'inactive';

export interface Player {
  id: string;
  full_name: string;
  avatar_url?: string;
  gender: Gender;
  date_of_birth?: string;
  email?: string;
  phone?: string;
  city: string;
  country?: string;
  player_identifier: string; // e.g. BWF id, national seed or license #
  ranking?: number;
  seed?: number;
  status: PlayerStatus;
  club?: string;
  created_at: string;
  updated_at: string;
}

export type PlayerRecord = Omit<Player, 'date_of_birth' | 'email' | 'phone'>;

export interface Team {
  id: string;
  name: string;
  tournament_id?: string;
  category: MatchCategory;
  player_ids: string[];
  players?: PlayerRecord[];
  seed?: number;
  created_at: string;
  updated_at: string;
}
