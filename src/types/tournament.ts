import { SportId } from './sports';

export type TournamentStatus = 'upcoming' | 'ongoing' | 'completed' | 'cancelled';

export type TournamentFormat = 'single_elimination' | 'double_elimination' | 'round_robin' | 'group_stage_knockout';

export type MatchCategory =
  | 'mens_singles'
  | 'womens_singles'
  | 'mens_doubles'
  | 'womens_doubles'
  | 'mixed_doubles'
  | 'boys_singles_u19'
  | 'girls_singles_u19'
  | 'open';

export interface TournamentCategory {
  id: string;
  tournament_id: string;
  name: string;
  category: MatchCategory;
  max_participants: number;
  entry_fee?: number;
  prize_pool?: string;
  status: 'open' | 'closed' | 'in_progress' | 'completed';
  created_at?: string;
  updated_at?: string;
}

export interface Tournament {
  id: string;
  name: string;
  slug: string;
  description: string;
  banner_url?: string;
  logo_url?: string;
  sport: SportId;
  format: TournamentFormat;
  status: TournamentStatus;
  start_date: string;
  end_date: string;
  venue: string;
  city: string;
  country: string;
  organizer: string;
  organizer_id?: string;
  contact_email?: string;
  contact_phone?: string;
  /** Categories are loaded from tournament_categories. */
  categories: TournamentCategory[];
  total_courts: number;
  total_players: number;
  total_matches: number;
  is_public: boolean;
  created_at: string;
  updated_at: string;
}
