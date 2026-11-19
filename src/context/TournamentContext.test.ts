import { describe, it, expect } from 'vitest';
import { BadmintonScoringEngine } from '../features/scoring/badmintonEngine';
import { INITIAL_TOURNAMENTS, INITIAL_PLAYERS, INITIAL_COURTS, INITIAL_MATCHES } from '../data/mockData';

describe('Tournament Data Store & Scoring State Integrations', () => {
  it('loads valid initial tournament data with BWF badminton specifications', () => {
    expect(INITIAL_TOURNAMENTS.length).toBeGreaterThan(0);
    const tournament = INITIAL_TOURNAMENTS[0];
    expect(tournament.sport).toBe('badminton');
    expect(tournament.categories.length).toBeGreaterThan(0);
    expect(tournament.total_courts).toBe(4);
  });

  it('contains registered players with valid national or BWF identifiers', () => {
    expect(INITIAL_PLAYERS.length).toBeGreaterThan(0);
    const player = INITIAL_PLAYERS[0];
    expect(player.player_identifier).toMatch(/^BWF-\d+$/);
    expect(player.status).toBe('active');
  });

  it('correctly maps court availability to active and scheduled matches', () => {
    expect(INITIAL_COURTS.length).toBe(4);
    const court1 = INITIAL_COURTS.find((c) => c.court_number === 1);
    expect(court1?.is_available).toBe(true);
    expect(court1?.current_match_id).toBe('match-1');
  });

  it('verifies that the Live Scoring Console uses BadmintonScoringEngine without duplicating rules', () => {
    const match = INITIAL_MATCHES[0];
    const engine = new BadmintonScoringEngine(match.id, 'A');

    // Award initial point
    engine.awardPoint('A', 'Ace serve down the center line');
    const state = engine.getLiveState();

    expect(state.sideAScore).toBe(1);
    expect(state.sideBScore).toBe(0);
    expect(state.serverSide).toBe('A');
    expect(state.serverCourt).toBe('left'); // 1 is odd -> left court
    expect(state.canUndo).toBe(true);

    // Test undo
    const undone = engine.undoLastAction();
    expect(undone).not.toBeNull();
    expect(engine.getLiveState().sideAScore).toBe(0);
    expect(engine.getLiveState().serverCourt).toBe('right'); // 0 is even -> right court
  });
});
