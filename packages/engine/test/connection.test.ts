import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DISCONNECT_ALLOWANCE_MS,
  createFuse,
  createPlayer,
  disconnectElapsed,
  disconnectPlayer,
  explode,
  forfeitPlayer,
  isEligibleTarget,
  reconnectPlayer,
  selectFallbackTarget,
  submitWord,
  type MatchState,
} from '../src/index.js';

const DICTIONARY: ReadonlySet<string> = new Set(['cat']);

function stateWith(overrides: Partial<MatchState> = {}): MatchState {
  return {
    state: 'running',
    holderId: 'alice',
    fuse: createFuse(0, () => 0.5),
    currentSyllable: 'at',
    usedWords: new Set(),
    players: {
      alice: createPlayer('alice', 0),
      bob: createPlayer('bob', 100),
      carol: createPlayer('carol', 200),
    },
    ...overrides,
  };
}

test('R-20 allowance is 30 seconds (server-internal, R-06)', () => {
  assert.equal(DISCONNECT_ALLOWANCE_MS, 30_000);
});

test('R-20 disconnect starts the clock; reconnect folds elapsed time into the total', () => {
  const before = stateWith();
  const dropped = disconnectPlayer(before, 'bob', 1_000);

  assert.equal(dropped.players.bob.disconnectedAt, 1_000);
  assert.equal(before.players.bob.disconnectedAt, null, 'previous state must not mutate');
  assert.deepEqual(disconnectElapsed(dropped.players.bob, 6_000), {
    currentMs: 5_000,
    totalMs: 5_000,
  });

  const back = reconnectPlayer(dropped, 'bob', 6_000);
  assert.equal(back.players.bob.disconnectedAt, null);
  assert.equal(back.players.bob.disconnectedMs, 5_000);
  assert.deepEqual(disconnectElapsed(back.players.bob, 99_000), {
    currentMs: 0,
    totalMs: 5_000,
  });
});

test('R-20 both E-08 readings are reported: per-event vs match total', () => {
  let match = disconnectPlayer(stateWith(), 'bob', 1_000);
  match = reconnectPlayer(match, 'bob', 21_000);
  assert.equal(match.players.bob.disconnectedMs, 20_000);

  match = disconnectPlayer(match, 'bob', 30_000);
  assert.deepEqual(disconnectElapsed(match.players.bob, 45_000), {
    currentMs: 15_000,
    totalMs: 35_000,
  });
});

test('R-20 disconnect/reconnect of an already set state is idempotent', () => {
  const dropped = disconnectPlayer(stateWith(), 'bob', 1_000);
  const again = disconnectPlayer(dropped, 'bob', 5_000);
  assert.equal(again.players.bob.disconnectedAt, 1_000, 'first disconnect time wins');

  const back = reconnectPlayer(dropped, 'bob', 3_000);
  const stillBack = reconnectPlayer(back, 'bob', 9_000);
  assert.equal(stillBack.players.bob.disconnectedMs, 2_000, 'no double counting');
});

test('R-20/R-16 disconnected players are skipped as chosen and fallback targets', () => {
  const dropped = disconnectPlayer(stateWith(), 'bob', 1_000);

  assert.equal(isEligibleTarget(dropped, 'bob'), false);

  const submit = submitWord(dropped, 'cat', 'bob', DICTIONARY);
  assert.equal(submit.kind, 'rejected');
  if (submit.kind === 'rejected') {
    assert.equal(submit.reason, 'target-disconnected');
  }
  assert.equal(submit.state, dropped);

  assert.equal(selectFallbackTarget(dropped), 'carol', 'earliest connected eligible');
  assert.equal(dropped.players.bob.lives, 3);
});

test('R-20 forfeit eliminates a disconnected player and falls back if they held the bomb', () => {
  const droppedBob = disconnectPlayer(stateWith(), 'bob', 1_000);
  const bobResult = forfeitPlayer(droppedBob, 'bob');
  assert.equal(bobResult.kind, 'forfeited');
  assert.equal(bobResult.state.players.bob.lives, 0);
  assert.equal(bobResult.state.holderId, 'alice');

  const droppedAlice = disconnectPlayer(stateWith(), 'alice', 1_000);
  const aliceResult = forfeitPlayer(droppedAlice, 'alice');
  assert.equal(aliceResult.kind, 'forfeited');
  assert.equal(aliceResult.state.players.alice.lives, 0);
  assert.equal(aliceResult.state.holderId, 'bob');
  if (aliceResult.kind === 'forfeited') {
    assert.equal(aliceResult.nextHolderId, 'bob');
  }
  assert.deepEqual(aliceResult.state.fuse, droppedAlice.fuse, 'fuse untouched by forfeit');
  assert.equal(droppedAlice.players.alice.lives, 3, 'previous state must not mutate');

  const bothDown = disconnectPlayer(droppedAlice, 'bob', 2_000);
  const carolResult = forfeitPlayer(bothDown, 'alice');
  assert.equal(carolResult.kind, 'forfeited');
  assert.equal(carolResult.state.holderId, 'carol');

  const nobody = disconnectPlayer(bothDown, 'carol', 3_000);
  const halted = forfeitPlayer(nobody, 'alice');
  assert.equal(halted.kind, 'no-eligible-holder');
  assert.equal(halted.state.players.alice.lives, 0);
});

test('R-20 forfeit of a connected or unknown player is a no-op', () => {
  const before = stateWith();
  assert.deepEqual(forfeitPlayer(before, 'bob'), { kind: 'not-disconnected', state: before });
  assert.deepEqual(forfeitPlayer(before, 'nobody'), { kind: 'not-disconnected', state: before });
});

test('R-20/C-23 a surviving offline holder rotates to the next eligible player when their fuse expires', () => {
  const dropped = disconnectPlayer(stateWith(), 'alice', 1_000);
  const result = explode(dropped, 9_000, () => 0);
  assert.equal(result.kind, 'survived');
  assert.notEqual(result.state.holderId, 'alice');
  assert.equal(result.state.players.alice.lives, 2);
});

test('R-20 disconnected players are skipped when an eliminated holder falls back', () => {
  const before = stateWith({
    players: {
      alice: { ...createPlayer('alice', 0), lives: 1 },
      bob: createPlayer('bob', 100),
      carol: createPlayer('carol', 200),
    },
  });
  const dropped = disconnectPlayer(before, 'bob', 1_000);

  const result = explode(dropped, 9_000, () => 0);
  assert.equal(result.kind, 'eliminated');
  assert.equal(result.state.holderId, 'carol', 'bob is earlier but disconnected');
});
