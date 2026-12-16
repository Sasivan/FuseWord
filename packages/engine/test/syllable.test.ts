import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createFuse,
  isValidSyllable,
  issueSyllable,
  validateWord,
  type MatchState,
} from '../src/index.js';

const DICTIONARY: ReadonlySet<string> = new Set([
  'act',
  'cat',
  'scatter',
  'dog',
]);

function stateWith(overrides: Partial<MatchState> = {}): MatchState {
  return {
    state: 'running',
    holderId: 'alice',
    fuse: createFuse(0, () => 0),
    currentSyllable: 'at',
    usedWords: new Set(),
    players: {
      alice: { id: 'alice', lives: 3, joinedAt: 0, isBot: false, disconnectedAt: null, disconnectedMs: 0 },
    },
    ...overrides,
  };
}

test('R-11 syllables are 2 or 3 letters', () => {
  for (const syllable of ['at', 'ca', 'cat', 'abc', 'zz']) {
    assert.equal(isValidSyllable(syllable), true, `${syllable} should be valid`);
  }

  for (const syllable of ['', 'a', 'abcd', 'a1', 'a b', 'cAt', 'a-b', 'éa']) {
    assert.equal(
      isValidSyllable(syllable),
      false,
      `${JSON.stringify(syllable)} should be invalid`,
    );
  }
});

test('R-11 issued syllable must appear contiguously in a valid word', () => {
  const match = issueSyllable(stateWith(), 'at');

  assert.deepEqual(validateWord(match, 'cat', DICTIONARY), { valid: true });
  assert.deepEqual(validateWord(match, 'scatter', DICTIONARY), { valid: true });

  assert.deepEqual(validateWord(match, 'act', DICTIONARY), {
    valid: false,
    reason: 'missing-syllable',
  });
});

test('R-11 issuing a syllable changes only currentSyllable', () => {
  const before = stateWith();
  const after = issueSyllable(before, 'ca');

  assert.equal(after.currentSyllable, 'ca');
  assert.equal(before.currentSyllable, 'at', 'previous state must not mutate');
  assert.equal(after.fuse, before.fuse);
  assert.equal(after.usedWords, before.usedWords);
  assert.equal(after.holderId, before.holderId);
});

test('R-11 invalid syllables are refused', () => {
  for (const syllable of ['', 'a', 'abcd', 'A1']) {
    assert.throws(
      () => issueSyllable(stateWith(), syllable),
      TypeError,
      `${JSON.stringify(syllable)} should be refused`,
    );
  }
});
