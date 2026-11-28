import { describe, it, expect, beforeEach } from 'vitest';
import { BadmintonScoringEngine } from './badmintonEngine';

describe('BadmintonScoringEngine', () => {
  let engine: BadmintonScoringEngine;

  beforeEach(() => {
    engine = new BadmintonScoringEngine('match_test_1', 'A');
  });

  it('initializes game 1 with 0-0 and right service court', () => {
    const state = engine.getLiveState();
    expect(state.currentGame).toBe(1);
    expect(state.sideAScore).toBe(0);
    expect(state.sideBScore).toBe(0);
    expect(state.serverSide).toBe('A');
    expect(state.serverCourt).toBe('right');
    expect(state.isCompleted).toBe(false);
  });

  it('updates score and calculates service court parity correctly', () => {
    engine.awardPoint('A'); // 1-0 for A (odd -> left)
    let state = engine.getLiveState();
    expect(state.sideAScore).toBe(1);
    expect(state.serverSide).toBe('A');
    expect(state.serverCourt).toBe('left');

    engine.awardPoint('A'); // 2-0 for A (even -> right)
    state = engine.getLiveState();
    expect(state.sideAScore).toBe(2);
    expect(state.serverSide).toBe('A');
    expect(state.serverCourt).toBe('right');

    engine.awardPoint('B'); // 1-2 (B has 1 -> odd -> left)
    state = engine.getLiveState();
    expect(state.sideBScore).toBe(1);
    expect(state.serverSide).toBe('B');
    expect(state.serverCourt).toBe('left');
  });

  it('identifies game point when a player is 1 point away from winning 21-pt set', () => {
    // Score up to 20 - 15
    for (let i = 0; i < 20; i++) engine.awardPoint('A');
    for (let i = 0; i < 15; i++) engine.awardPoint('B');

    const state = engine.getLiveState();
    expect(state.sideAScore).toBe(20);
    expect(state.sideBScore).toBe(15);
    expect(state.isGamePointA).toBe(true);
    expect(state.isGamePointB).toBe(false);
  });

  it('wins game at 21 when leading by 2 points and transitions to game 2', () => {
    for (let i = 0; i < 20; i++) engine.awardPoint('A');
    for (let i = 0; i < 15; i++) engine.awardPoint('B');
    engine.awardPoint('A'); // 21 - 15 (Side A wins Game 1)

    const state = engine.getLiveState();
    expect(state.currentGame).toBe(2);
    expect(state.gamesWonA).toBe(1);
    expect(state.gamesWonB).toBe(0);
    expect(state.sideAScore).toBe(0);
    expect(state.sideBScore).toBe(0);
    expect(state.serverSide).toBe('A'); // Winner of game 1 serves first
  });

  it('handles deuce at 20-20 and requires a 2-point difference to win', () => {
    for (let i = 0; i < 20; i++) engine.awardPoint('A');
    for (let i = 0; i < 20; i++) engine.awardPoint('B');

    let state = engine.getLiveState();
    expect(state.isDeuce).toBe(true);

    engine.awardPoint('A'); // 21 - 20 (Game point A, not won yet)
    state = engine.getLiveState();
    expect(state.currentGame).toBe(1);
    expect(state.isGamePointA).toBe(true);

    engine.awardPoint('B'); // 21 - 21 (Deuce again)
    state = engine.getLiveState();
    expect(state.isDeuce).toBe(true);

    engine.awardPoint('A'); // 22 - 21
    engine.awardPoint('A'); // 23 - 21 (Side A wins Game 1)
    state = engine.getLiveState();
    expect(state.currentGame).toBe(2);
    expect(state.gamesWonA).toBe(1);
  });

  it('enforces the 30-point sudden death cap at 29-29', () => {
    // Advance to 29 - 29 with alternating points so no side takes a 2-point lead
    for (let i = 0; i < 29; i++) {
      engine.awardPoint('A');
      engine.awardPoint('B');
    }

    let state = engine.getLiveState();
    expect(state.sideAScore).toBe(29);
    expect(state.sideBScore).toBe(29);
    expect(state.isGamePointA).toBe(true);
    expect(state.isGamePointB).toBe(true);

    // 30th point wins immediately (30-29 without needing 2-pt lead)
    engine.awardPoint('B');
    state = engine.getLiveState();
    expect(state.currentGame).toBe(2);
    expect(state.gamesWonB).toBe(1);
  });

  it('handles match completion when a side wins 2 games', () => {
    // Side A wins Game 1 (21 - 0)
    for (let i = 0; i < 21; i++) engine.awardPoint('A');
    expect(engine.getLiveState().currentGame).toBe(2);

    // Side A wins Game 2 (21 - 0)
    for (let i = 0; i < 21; i++) engine.awardPoint('A');

    const state = engine.getLiveState();
    expect(state.isCompleted).toBe(true);
    expect(state.winnerSide).toBe('A');
    expect(state.gamesWonA).toBe(2);

    // Further points are rejected
    expect(() => engine.awardPoint('A')).toThrow('Cannot award point to a completed match.');
  });

  it('flags end change at 11 points in deciding 3rd game', () => {
    // Side A wins Game 1
    for (let i = 0; i < 21; i++) engine.awardPoint('A');
    // Side B wins Game 2
    for (let i = 0; i < 21; i++) engine.awardPoint('B');

    expect(engine.getLiveState().currentGame).toBe(3);
    expect(engine.getLiveState().endsChangedInDecider).toBe(false);

    // Score up to 10 in game 3
    for (let i = 0; i < 10; i++) engine.awardPoint('A');
    expect(engine.getLiveState().endsChangedInDecider).toBe(false);

    // 11th point awarded in game 3
    engine.awardPoint('A');
    expect(engine.getLiveState().endsChangedInDecider).toBe(true);
  });

  it('uses the persisted scoring rules supplied by the application', () => {
    const configured = new BadmintonScoringEngine('configured', 'A', {
      points_per_game: 5,
      point_cap: 8,
      lead_to_win: 2,
      decider_swap_point: 3,
    });
    for (let i = 0; i < 5; i++) configured.awardPoint('A');
    expect(configured.getLiveState().currentGame).toBe(2);
    expect(configured.getLiveState().gamesWonA).toBe(1);
  });

  it('supports undo operation accurately reverting points, servers, and game status', () => {
    engine.awardPoint('A'); // 1-0
    engine.awardPoint('B'); // 1-1
    engine.awardPoint('B'); // 1-2

    expect(engine.getLiveState().sideBScore).toBe(2);

    engine.undoLastAction(); // Revert back to 1-1
    let state = engine.getLiveState();
    expect(state.sideAScore).toBe(1);
    expect(state.sideBScore).toBe(1);
    expect(state.serverSide).toBe('B');

    engine.undoLastAction(); // Revert back to 1-0
    state = engine.getLiveState();
    expect(state.sideAScore).toBe(1);
    expect(state.sideBScore).toBe(0);
    expect(state.serverSide).toBe('A');
  });
});
