import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createFuse,
  createPlayer,
  explode,
  isFuseExpired,
  selectFallbackTarget,
  type MatchState,
} from '../src/index.js';

function stateWith(overrides: Partial<MatchState> = {}): MatchState {
  return {
    state: 'running',
    holderId: 'alice',
    fuse: createFuse(0, () => 0.5),
    currentSyllable: 'at',
    usedWords: new Set(),
    players: {
      alice: createPlayer('alice', 0),
      bob: createPlayer('bob', 200),
      carol: createPlayer('carol', 100),
    },
    ...overrides,
  };
}

test('R-09/R-16/C-23 an explosion costs one life, re-lights, and rotates to the next player', () => {
  const before = stateWith();
  const result = explode(before, 4_000, () => 0);

  assert.equal(result.kind, 'survived');
  assert.equal(result.state.holderId, 'carol');
  if (result.kind === 'survived') assert.equal(result.nextHolderId, 'carol');
  assert.equal(result.state.players.alice.lives, 2);
  assert.equal(before.players.alice.lives, 3, 'previous state must not mutate');
  assert.equal(result.state.fuse.litAt, 4_000);
  assert.equal(result.state.fuse.durationMs, 6_000);
  assert.equal(isFuseExpired(result.state.fuse, 9_999), false);
  assert.equal(isFuseExpired(result.state.fuse, 10_000), true);
});

test('R-14 an eliminated holder auto-passes to the longest-connected eligible player', () => {
  const before = stateWith({
    players: {
      alice: { id: 'alice', lives: 1, joinedAt: 0, isBot: false, disconnectedAt: null, disconnectedMs: 0 },
      bob: createPlayer('bob', 200),
      carol: createPlayer('carol', 100),
    },
  });

  const result = explode(before, 9_000, () => 0);

  assert.equal(result.kind, 'eliminated');
  assert.equal(result.state.players.alice.lives, 0);
  assert.equal(result.state.holderId, 'carol', 'earliest join among eligible');
  if (result.kind === 'eliminated') {
    assert.equal(result.nextHolderId, 'carol');
  }
});

test('R-16 eliminated players are not eligible as the fallback target', () => {
  const before = stateWith({
    players: {
      alice: { id: 'alice', lives: 1, joinedAt: 0, isBot: false, disconnectedAt: null, disconnectedMs: 0 },
      bob: { id: 'bob', lives: 0, joinedAt: 100, isBot: false, disconnectedAt: null, disconnectedMs: 0 },
      carol: createPlayer('carol', 200),
    },
  });

  const result = explode(before, 9_000, () => 0);

  assert.equal(result.kind, 'eliminated');
  assert.equal(result.state.holderId, 'carol');
});

test('R-14 fallback excludes the holder and returns null when nobody is eligible', () => {
  const solo = stateWith({
    players: { alice: createPlayer('alice', 0) },
  });
  assert.equal(selectFallbackTarget(solo), null);
  const soloResult = explode(solo, 9_000, () => 0);
  assert.equal(soloResult.kind, 'survived');
  assert.equal(soloResult.state.holderId, 'alice');
  assert.equal(soloResult.state.players.alice.lives, 2, 'holder still loses a life');

  const eliminatedSolo = stateWith({
    players: {
      alice: { id: 'alice', lives: 1, joinedAt: 0, isBot: false, disconnectedAt: null, disconnectedMs: 0 },
    },
  });
  const result = explode(eliminatedSolo, 9_000, () => 0);
  assert.equal(result.kind, 'no-eligible-holder');
  assert.equal(result.state.players.alice.lives, 0);
});
