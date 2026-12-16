import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createFuse,
  createPlayer,
  explode,
  standingSummary,
  type MatchState,
} from '../src/index.js';

function stateWith(players: MatchState['players'], holderId = 'alice'): MatchState {
  return {
    state: 'running',
    holderId,
    fuse: createFuse(0, () => 0.5),
    currentSyllable: 'at',
    usedWords: new Set(),
    players,
  };
}

test('R-05/E-01 bots are distinct slots that count as standing', () => {
  const match = stateWith({
    alice: createPlayer('alice', 0),
    bot1: createPlayer('bot1', 1, true),
  });

  assert.equal(match.players.bot1.isBot, true);
  assert.equal(match.players.alice.isBot, false);
  assert.deepEqual(standingSummary(match), {
    standingCount: 2,
    standingHumanCount: 1,
    standingBotCount: 1,
    lastStandingId: null,
    potentialWinnerId: null,
  });
});

test('E-01 last human standing is reported as potential winner, bots excluded', () => {
  const match = stateWith({
    alice: createPlayer('alice', 0),
    bot1: { ...createPlayer('bot1', 1, true), lives: 0 },
    bot2: { ...createPlayer('bot2', 2, true), lives: 0 },
  });

  assert.deepEqual(standingSummary(match), {
    standingCount: 1,
    standingHumanCount: 1,
    standingBotCount: 0,
    lastStandingId: 'alice',
    potentialWinnerId: 'alice',
  });
});

test('E-01 last bot standing is not a human potential winner', () => {
  const match = stateWith(
    {
      alice: { ...createPlayer('alice', 0), lives: 0 },
      bot1: createPlayer('bot1', 1, true),
    },
    'bot1',
  );

  const summary = standingSummary(match);
  assert.equal(summary.standingCount, 1);
  assert.equal(summary.standingHumanCount, 0);
  assert.equal(summary.standingBotCount, 1);
  assert.equal(summary.lastStandingId, 'bot1');
  assert.equal(summary.potentialWinnerId, null, 'E-01 asks whether bots count — unruled');
});

test('E-01 zero standing players yields an all-null summary', () => {
  const match = stateWith({
    alice: { ...createPlayer('alice', 0), lives: 0 },
    bot1: { ...createPlayer('bot1', 1, true), lives: 0 },
  });

  assert.deepEqual(standingSummary(match), {
    standingCount: 0,
    standingHumanCount: 0,
    standingBotCount: 0,
    lastStandingId: null,
    potentialWinnerId: null,
  });
});

test('E-01 eliminating the holder down to one human reports the potential winner', () => {
  const before = stateWith({
    alice: { ...createPlayer('alice', 0), lives: 1 },
    bob: createPlayer('bob', 1),
    carol: { ...createPlayer('carol', 2), lives: 0 },
  });

  const result = explode(before, 9_000, () => 0);
  assert.equal(result.kind, 'eliminated');
  assert.equal(result.state.holderId, 'bob');

  const summary = standingSummary(result.state);
  assert.equal(summary.standingCount, 1);
  assert.equal(summary.lastStandingId, 'bob');
  assert.equal(summary.potentialWinnerId, 'bob');
  assert.equal(result.state.state, 'running');
});
