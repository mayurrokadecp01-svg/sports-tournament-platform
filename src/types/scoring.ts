export type ScoringSide = 'A' | 'B';

export type ScoreEventType =
  | 'point_awarded'
  | 'point_undone'
  | 'game_completed'
  | 'match_completed'
  | 'match_paused'
  | 'match_resumed'
  | 'court_side_swapped'
  | 'service_fault'
  | 'warning_card'
  | 'timeout';

export interface ScoreEvent {
  id: string;
  match_id: string;
  event_number: number;
  game_number: number;
  type: ScoreEventType;
  awarded_to?: ScoringSide;
  side_a_score: number;
  side_b_score: number;
  server_side: ScoringSide;
  server_court?: 'right' | 'left';
  description: string;
  is_undoable: boolean;
  undone_at?: string;
  undone_event_id?: string;
  created_at: string;
  created_by?: string;
}

export interface MatchCommentary {
  id: string;
  match_id: string;
  game_number: number;
  score_snapshot: string; // e.g. "Game 2: 19 - 18"
  text: string;
  type: 'auto' | 'manual' | 'highlight' | 'milestone';
  created_at: string;
  author_name?: string;
}

export interface BadmintonLiveState {
  matchId: string;
  currentGame: number; // 1, 2, or 3
  sideAScore: number;
  sideBScore: number;
  gamesWonA: number;
  gamesWonB: number;
  serverSide: ScoringSide;
  serverPlayerName?: string;
  receiverPlayerName?: string;
  serverCourt: 'right' | 'left'; // Right if even score, left if odd score
  isDeuce: boolean; // e.g. 20-20 or above
  isGamePointA: boolean;
  isGamePointB: boolean;
  isMatchPointA: boolean;
  isMatchPointB: boolean;
  isCompleted: boolean;
  winnerSide?: ScoringSide;
  endsChangedInDecider: boolean; // 11-point swap in game 3
  canUndo: boolean;
}
