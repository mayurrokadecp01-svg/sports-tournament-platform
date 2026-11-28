import { MatchCategory } from './tournament';
import { Player } from './player';

export type MatchStatus = 'scheduled' | 'ready' | 'live' | 'paused' | 'completed' | 'cancelled';

export type MatchType = 'singles' | 'doubles';

export interface Court {
  id: string;
  tournament_id: string;
  name: string; // e.g. "Court 1", "Centre Court"
  court_number: number;
  is_available: boolean;
  current_match_id?: string | null;
  current_match?: CourtCurrentMatch;
  created_at: string;
  updated_at: string;
}

export interface CourtCurrentMatch {
  id: string;
  category: string;
  round_name: string;
  match_number: number;
  status: MatchStatus;
  side_a_name?: string;
  side_b_name?: string;
}

export interface MatchParticipant {
  id: string;
  name: string;
  isTeam: boolean;
  playerA: Player;
  playerB?: Player; // For doubles
  seed?: number;
  country?: string;
}

export interface GameScore {
  gameNumber: number;
  sideAScore: number;
  sideBScore: number;
  winnerSide?: 'A' | 'B';
  isCompleted: boolean;
  durationSeconds?: number;
}

export interface Match {
  id: string;
  tournament_id: string;
  tournament_name?: string;
  category: MatchCategory;
  match_type: MatchType;
  round_name: string; // e.g. "Round of 16", "Quarterfinal", "Semifinal", "Final"
  match_number: number;
  side_a: MatchParticipant;
  side_b: MatchParticipant;
  court_id?: string;
  court_name?: string;
  scheduled_time: string;
  start_time?: string;
  end_time?: string;
  status: MatchStatus;
  scorer_id?: string;
  scorer_name?: string;
  current_game: number;
  games: GameScore[];
  winner_side?: 'A' | 'B';
  created_at: string;
  updated_at: string;
}
