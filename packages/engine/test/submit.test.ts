import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createFuse,
  createPlayer,
  isEligibleTarget,
  submitWord,
  type MatchState,
} from '../src/index.js';

const DICTIONARY: ReadonlySet<string> = new Set(['cat', 'dog', 'fish']);

function stateWith(overrides: Partial<MatchState> = {}): MatchState {
  return {
    state: 'running',
    holderId: 'alice',
    fuse: createFuse(0, () => 0.5),
    currentSyllable: 'at',
    usedWords: new Set(),
    players: {
      alice: createPlayer('alice', 0),
      bob: createPlayer('bob', 1),
      carol: createPlayer('carol', 2),
    },
    ...overrides,
  };
}

test('R-15 a valid word auto-passes to the chosen target and records the word', () => {
  const before = stateWith();
  const result = submitWord(before, 'cat', 'bob', DICTIONARY);

  assert.equal(result.kind, 'accepted');
  assert.equal(result.word, 'cat');
  assert.equal(result.holderId, 'alice');
  assert.equal(result.nextHolderId, 'bob');
  assert.equal(result.state.holderId, 'bob');
  assert.equal(result.state.usedWords.has('cat'), true);

  assert.equal(before.holderId, 'alice');
  assert.equal(before.usedWords.size, 0);
  assert.equal(result.state.fuse, before.fuse);
  assert.equal(result.state.currentSyllable, before.currentSyllable);
  assert.equal(result.state.players, before.players);
});

test('R-15 no pass happens without a target: rejection leaves state unchanged (E-05a OPEN)', () => {
  const before = stateWith();
  const result = submitWord(before, 'cat', '', DICTIONARY);

  assert.equal(result.kind, 'rejected');
  if (result.kind === 'rejected') {
    assert.equal(result.reason, 'target-unknown');
  }
  assert.equal(result.state, before);
});

test('R-16 eliminated players are not eligible targets', () => {
  const before = stateWith({
    players: {
      alice: createPlayer('alice', 0),
      bob: { id: 'bob', lives: 0, joinedAt: 1, isBot: false, disconnectedAt: null, disconnectedMs: 0 },
      carol: createPlayer('carol', 2),
    },
  });

  assert.equal(isEligibleTarget(before, 'bob'), false);
  assert.equal(isEligibleTarget(before, 'alice'), false, 'holder is never a target');
  assert.equal(isEligibleTarget(before, 'nobody'), false);

  const result = submitWord(before, 'cat', 'bob', DICTIONARY);
  assert.equal(result.kind, 'rejected');
  if (result.kind === 'rejected') {
    assert.equal(result.reason, 'target-eliminated');
  }
  assert.equal(result.state, before);
});

test('R-14 self-pass is rejected', () => {
  const before = stateWith();
  const result = submitWord(before, 'cat', 'alice', DICTIONARY);

  assert.equal(result.kind, 'rejected');
  if (result.kind === 'rejected') {
    assert.equal(result.reason, 'target-is-holder');
  }
  assert.equal(result.state, before);
});

test('R-12/E-02 an invalid word is rejected with its reason and costs nothing in v1 code', () => {
  const before = stateWith();
  const result = submitWord(before, 'dog', 'bob', DICTIONARY);

  assert.equal(result.kind, 'rejected');
  if (result.kind === 'rejected') {
    assert.equal(result.reason, 'missing-syllable');
  }
  assert.equal(result.state, before);

  const still = stateWith({ currentSyllable: 'og' });
  assert.equal(submitWord(still, 'dog', 'bob', DICTIONARY).kind, 'accepted');
});

test('1-player solo mode allows self-pass when only 1 standing player exists', () => {
  const soloState = stateWith({
    players: {
      alice: createPlayer('alice', 0),
    },
  });

  const result = submitWord(soloState, 'cat', 'alice', DICTIONARY);
  assert.equal(result.kind, 'accepted');
  if (result.kind === 'accepted') {
    assert.equal(result.holderId, 'alice');
    assert.equal(result.nextHolderId, 'alice');
    assert.equal(result.state.holderId, 'alice');
    assert.equal(result.state.usedWords.has('cat'), true);
  }
});

