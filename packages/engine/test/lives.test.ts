import assert from 'node:assert/strict';
import test from 'node:test';

import {
  STARTING_LIVES,
  createFuse,
  createPlayer,
  gainLife,
  isEliminated,
  loseLife,
  type MatchState,
} from '../src/index.js';

function stateWith(overrides: Partial<MatchState> = {}): MatchState {
  return {
    state: 'running',
    holderId: 'alice',
    fuse: createFuse(0, () => 0),
    currentSyllable: 'at',
    usedWords: new Set(),
    players: {
      alice: createPlayer('alice', 0),
      bob: createPlayer('bob', 1),
    },
    ...overrides,
  };
}

test('R-17 players start with 3 lives', () => {
  assert.equal(STARTING_LIVES, 3);
  assert.deepEqual(createPlayer('alice', 0), {
    id: 'alice',
    lives: 3,
    joinedAt: 0,
    isBot: false,
    disconnectedAt: null,
    disconnectedMs: 0,
  });
});

test('R-16 losing a life costs exactly one', () => {
  const before = stateWith();
  const after = loseLife(before, 'alice');

  assert.equal(after.players.alice.lives, 2);
  assert.equal(before.players.alice.lives, 3, 'previous state must not mutate');
  assert.equal(isEliminated(after, 'alice'), false);
  assert.equal(after.players.bob.lives, 3, 'other players are untouched');
});

test('R-16 a player at 1 life is eliminated at 0', () => {
  const before = stateWith({
    players: {
      alice: { id: 'alice', lives: 1, joinedAt: 0, isBot: false, disconnectedAt: null, disconnectedMs: 0 },
      bob: createPlayer('bob', 1),
    },
  });

  assert.equal(isEliminated(before, 'alice'), false);
  const after = loseLife(before, 'alice');

  assert.equal(after.players.alice.lives, 0);
  assert.equal(isEliminated(after, 'alice'), true);
});

test('R-16 lives never fall below zero', () => {
  const before = stateWith({
    players: {
      alice: { id: 'alice', lives: 0, joinedAt: 0, isBot: false, disconnectedAt: null, disconnectedMs: 0 },
      bob: createPlayer('bob', 1),
    },
  });

  const after = loseLife(before, 'alice');
  assert.equal(after.players.alice.lives, 0);
});

test('R-16 unknown players are refused', () => {
  assert.throws(() => loseLife(stateWith(), 'nobody'), /Unknown player/);
  assert.throws(() => isEliminated(stateWith(), 'nobody'), /Unknown player/);
  assert.throws(() => gainLife(stateWith(), 'nobody', 3), /Unknown player/);
});

test('gainLife restores 1 life up to maxLives without mutating prior state', () => {
  const hurt = stateWith({
    players: {
      alice: { id: 'alice', lives: 2, joinedAt: 0, isBot: false, disconnectedAt: null, disconnectedMs: 0 },
      bob: createPlayer('bob', 1),
    },
  });

  const healed = gainLife(hurt, 'alice', 3);
  assert.equal(healed.players.alice.lives, 3);
  assert.equal(hurt.players.alice.lives, 2);

  const capped = gainLife(healed, 'alice', 3);
  assert.equal(capped.players.alice.lives, 3);
  assert.equal(capped, healed);
});

