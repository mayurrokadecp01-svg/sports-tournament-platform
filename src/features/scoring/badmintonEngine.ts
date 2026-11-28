import { BadmintonLiveState, ScoreEvent, ScoringSide } from '../../types/scoring';
import type { PlatformSettings } from '../../services/platformSettingsService';

type ScoringRules = Pick<PlatformSettings, 'points_per_game' | 'point_cap' | 'lead_to_win' | 'decider_swap_point'>;
const DEFAULT_RULES: ScoringRules = {
  points_per_game: 21,
  point_cap: 30,
  lead_to_win: 2,
  decider_swap_point: 11,
};

export interface BadmintonGameHistory {
  gameNumber: number;
  sideAScore: number;
  sideBScore: number;
  winner: ScoringSide;
}

export interface BadmintonMatchSnapshot {
  matchId: string;
  currentGame: number;
  sideAScore: number;
  sideBScore: number;
  gamesWonA: number;
  gamesWonB: number;
  completedGames: BadmintonGameHistory[];
  serverSide: ScoringSide;
  serverCourt: 'right' | 'left';
  isDeuce: boolean;
  isGamePointA: boolean;
  isGamePointB: boolean;
  isMatchPointA: boolean;
  isMatchPointB: boolean;
  isCompleted: boolean;
  winnerSide?: ScoringSide;
  endsChangedInDecider: boolean;
  events: ScoreEvent[];
}

export class BadmintonScoringEngine {
  private state: BadmintonMatchSnapshot;
  private readonly rules: ScoringRules;

  constructor(matchId: string, initialServer: ScoringSide = 'A', rules: ScoringRules = DEFAULT_RULES) {
    this.rules = rules;
    this.state = {
      matchId,
      currentGame: 1,
      sideAScore: 0,
      sideBScore: 0,
      gamesWonA: 0,
      gamesWonB: 0,
      completedGames: [],
      serverSide: initialServer,
      serverCourt: 'right', // 0 is even -> right court
      isDeuce: false,
      isGamePointA: false,
      isGamePointB: false,
      isMatchPointA: false,
      isMatchPointB: false,
      isCompleted: false,
      winnerSide: undefined,
      endsChangedInDecider: false,
      events: [],
    };
    this.recalculateIndicators();
  }

  public getSnapshot(): BadmintonMatchSnapshot {
    return JSON.parse(JSON.stringify(this.state));
  }

  /** Rebuild a console snapshot from committed database point events. */
  public restoreFromEvents(events: ScoreEvent[]): void {
    const undoneIds = new Set(events.filter((event) => event.type === 'point_undone' && event.undone_event_id).map((event) => event.undone_event_id!));
    this.resetToInitial('A');
    for (const event of [...events].sort((a, b) => a.event_number - b.event_number)) {
      if (event.type === 'point_awarded' && event.awarded_to && !undoneIds.has(event.id)) {
        this.awardPoint(event.awarded_to, event.description);
      }
    }
  }

  public getLiveState(): BadmintonLiveState {
    return {
      matchId: this.state.matchId,
      currentGame: this.state.currentGame,
      sideAScore: this.state.sideAScore,
      sideBScore: this.state.sideBScore,
      gamesWonA: this.state.gamesWonA,
      gamesWonB: this.state.gamesWonB,
      serverSide: this.state.serverSide,
      serverCourt: this.state.serverCourt,
      isDeuce: this.state.isDeuce,
      isGamePointA: this.state.isGamePointA,
      isGamePointB: this.state.isGamePointB,
      isMatchPointA: this.state.isMatchPointA,
      isMatchPointB: this.state.isMatchPointB,
      isCompleted: this.state.isCompleted,
      winnerSide: this.state.winnerSide,
      endsChangedInDecider: this.state.endsChangedInDecider,
      canUndo: this.state.events.length > 0,
    };
  }

  /**
   * Award a point to side A or B
   */
  public awardPoint(side: ScoringSide, description?: string): ScoreEvent {
    if (this.state.isCompleted) {
      throw new Error('Cannot award point to a completed match.');
    }

    if (side === 'A') {
      this.state.sideAScore += 1;
    } else {
      this.state.sideBScore += 1;
    }

    // Server becomes the winning side
    this.state.serverSide = side;
    const serverScore = side === 'A' ? this.state.sideAScore : this.state.sideBScore;
    this.state.serverCourt = serverScore % 2 === 0 ? 'right' : 'left';

    // Check the configured end change in deciding game 3.
    let note = description;
    if (this.state.currentGame === 3 && !this.state.endsChangedInDecider) {
      if (this.state.sideAScore >= this.rules.decider_swap_point || this.state.sideBScore >= this.rules.decider_swap_point) {
        this.state.endsChangedInDecider = true;
        note = note ? `${note} (Ends changed at ${this.rules.decider_swap_point} points)` : `Change of ends at ${this.rules.decider_swap_point} points in deciding game`;
      }
    }

    // Check if game won
    const gameWinner = this.checkGameWinner(this.state.sideAScore, this.state.sideBScore);

    const event: ScoreEvent = {
      id: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      match_id: this.state.matchId,
      event_number: this.state.events.length + 1,
      game_number: this.state.currentGame,
      type: gameWinner ? 'game_completed' : 'point_awarded',
      awarded_to: side,
      side_a_score: this.state.sideAScore,
      side_b_score: this.state.sideBScore,
      server_side: this.state.serverSide,
      description: note || `Point awarded to Side ${side}`,
      is_undoable: true,
      created_at: new Date().toISOString(),
    };

    this.state.events.push(event);

    if (gameWinner) {
      this.handleGameCompletion(gameWinner);
    } else {
      this.recalculateIndicators();
    }

    return event;
  }

  /**
   * Undo the last scoring action
   */
  public undoLastAction(): ScoreEvent | null {
    if (this.state.events.length === 0) {
      return null;
    }

    const undoneEvent = this.state.events.pop()!;

    // Replay state from scratch to guarantee 100% mathematical integrity
    const savedEvents = [...this.state.events];
    const initialServer = 'A'; // default initial
    this.resetToInitial(initialServer);

    for (const ev of savedEvents) {
      if (ev.awarded_to) {
        this.awardPoint(ev.awarded_to, ev.description);
      }
    }

    return undoneEvent;
  }

  private checkGameWinner(scoreA: number, scoreB: number): ScoringSide | null {
    // Configured sudden-death cap.
    if (scoreA >= this.rules.point_cap) return 'A';
    if (scoreB >= this.rules.point_cap) return 'B';

    if (scoreA >= this.rules.points_per_game && scoreA - scoreB >= this.rules.lead_to_win) return 'A';
    if (scoreB >= this.rules.points_per_game && scoreB - scoreA >= this.rules.lead_to_win) return 'B';

    return null;
  }

  private handleGameCompletion(winner: ScoringSide) {
    if (winner === 'A') {
      this.state.gamesWonA += 1;
    } else {
      this.state.gamesWonB += 1;
    }

    this.state.completedGames.push({
      gameNumber: this.state.currentGame,
      sideAScore: this.state.sideAScore,
      sideBScore: this.state.sideBScore,
      winner,
    });

    // Check if match won (best of 3 games -> first to 2)
    if (this.state.gamesWonA === 2) {
      this.state.isCompleted = true;
      this.state.winnerSide = 'A';
      this.recalculateIndicators();
      return;
    }
    if (this.state.gamesWonB === 2) {
      this.state.isCompleted = true;
      this.state.winnerSide = 'B';
      this.recalculateIndicators();
      return;
    }

    // Start next game
    this.state.currentGame += 1;
    this.state.sideAScore = 0;
    this.state.sideBScore = 0;
    this.state.serverSide = winner; // Winner of previous game serves first
    this.state.serverCourt = 'right'; // 0 points -> right court
    this.state.endsChangedInDecider = false;
    this.recalculateIndicators();
  }

  private recalculateIndicators() {
    if (this.state.isCompleted) {
      this.state.isDeuce = false;
      this.state.isGamePointA = false;
      this.state.isGamePointB = false;
      this.state.isMatchPointA = false;
      this.state.isMatchPointB = false;
      return;
    }

    const { sideAScore: a, sideBScore: b, gamesWonA, gamesWonB } = this.state;

    this.state.isDeuce = a >= this.rules.points_per_game - 1 && b >= this.rules.points_per_game - 1 && a === b;

    // Game point check
    const isGamePointForScore = (myScore: number, oppScore: number): boolean => {
      if (myScore === this.rules.point_cap - 1 && oppScore === this.rules.point_cap - 1) return true;
      if (myScore >= this.rules.points_per_game - 1 && myScore - oppScore >= this.rules.lead_to_win - 1) return true;
      return false;
    };

    const isGPointA = isGamePointForScore(a, b);
    const isGPointB = isGamePointForScore(b, a);

    this.state.isGamePointA = isGPointA;
    this.state.isGamePointB = isGPointB;

    // Match point check: already won 1 game and at game point in current game
    this.state.isMatchPointA = isGPointA && gamesWonA === 1;
    this.state.isMatchPointB = isGPointB && gamesWonB === 1;
  }

  private resetToInitial(initialServer: ScoringSide) {
    this.state.currentGame = 1;
    this.state.sideAScore = 0;
    this.state.sideBScore = 0;
    this.state.gamesWonA = 0;
    this.state.gamesWonB = 0;
    this.state.completedGames = [];
    this.state.serverSide = initialServer;
    this.state.serverCourt = 'right';
    this.state.isDeuce = false;
    this.state.isGamePointA = false;
    this.state.isGamePointB = false;
    this.state.isMatchPointA = false;
    this.state.isMatchPointB = false;
    this.state.isCompleted = false;
    this.state.winnerSide = undefined;
    this.state.endsChangedInDecider = false;
    this.state.events = [];
    this.recalculateIndicators();
  }
}
