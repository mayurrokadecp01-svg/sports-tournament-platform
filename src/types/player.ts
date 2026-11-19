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

export interface Team {
  id: string;
  name: string;
  tournament_id?: string;
  category: string;
  player_ids: string[];
  players?: Player[];
  seed?: number;
  created_at: string;
  updated_at: string;
}
