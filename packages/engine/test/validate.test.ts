import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createFuse,
  recordUsedWord,
  relightFuse,
  validateWord,
  withHolder,
  type MatchState,
} from '../src/index.js';

const DICTIONARY: ReadonlySet<string> = new Set([
  'ab',
  'at',
  'cat',
  'dog',
  'fuse',
  'scatter',
  'word',
  'zebra',
  'Cat',
  'c4t',
  'ca t',
  'ice-cream',
  "don't",
  'café',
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

test('R-12 word is valid when all five conditions hold', () => {
  assert.deepEqual(validateWord(stateWith(), 'cat', DICTIONARY), { valid: true });

  const longSyllable = stateWith({ currentSyllable: 'cat' });
  assert.deepEqual(validateWord(longSyllable, 'scatter', DICTIONARY), {
    valid: true,
  });
});

test('R-12(a) word must be in the match dictionary', () => {
  const dictionary = new Set(['cat', 'dog']);

  assert.deepEqual(validateWord(stateWith(), 'zebra', dictionary), {
    valid: false,
    reason: 'not-in-dictionary',
  });
});

test('R-12(b) word must be lowercase a-z only', () => {
  const rejected = ['Cat', 'c4t', 'ca t', 'ice-cream', "don't", 'café'];

  for (const word of rejected) {
    assert.deepEqual(validateWord(stateWith(), word, DICTIONARY), {
      valid: false,
      reason: 'invalid-characters',
    });
  }
});

test('R-12(c) word must contain the current syllable', () => {
  assert.deepEqual(validateWord(stateWith(), 'dog', DICTIONARY), {
    valid: false,
    reason: 'missing-syllable',
  });
});

test('R-12(d) word must be at least 3 characters', () => {
  assert.deepEqual(validateWord(stateWith(), 'at', DICTIONARY), {
    valid: false,
    reason: 'too-short',
    detail: 'Needs at least 3 letters',
  });
});

test('R-12(e) word must not already be used in this match', () => {
  const used = stateWith({ usedWords: new Set(['cat']) });

  assert.deepEqual(validateWord(used, 'cat', DICTIONARY), {
    valid: false,
    reason: 'already-used',
  });
});

test('R-13 used words are match-scoped and never clear', () => {
  let match = stateWith();
  assert.deepEqual(validateWord(match, 'cat', DICTIONARY), { valid: true });

  match = recordUsedWord(match, 'cat');

  match = withHolder(match, 'bob');
  assert.deepEqual(validateWord(match, 'cat', DICTIONARY), {
    valid: false,
    reason: 'already-used',
  });

  match = relightFuse(match, 9_000, () => 0);
  assert.deepEqual(validateWord(match, 'cat', DICTIONARY), {
    valid: false,
    reason: 'already-used',
  });
  assert.equal(match.usedWords.has('cat'), true);
});

test('R-13 recording a used word does not mutate the previous state', () => {
  const before = stateWith();
  const after = recordUsedWord(before, 'cat');

  assert.equal(before.usedWords.has('cat'), false);
  assert.equal(after.usedWords.has('cat'), true);
  assert.notEqual(before.usedWords, after.usedWords);
});

test('R-12 validation never mutates the match state', () => {
  const match = stateWith();

  validateWord(match, 'cat', DICTIONARY);
  validateWord(match, 'dog', DICTIONARY);

  assert.equal(match.usedWords.size, 0);
});

test('min-3-vowels constraint requires at least 3 vowels', () => {
  const dictionary = new Set(['cat', 'caterpillar', 'ocean', 'crate', 'education']);
  const match = stateWith({ currentSyllable: 'at' });

  assert.deepEqual(validateWord(match, 'cat', dictionary, { wordConstraint: 'min-3-vowels' }), {
    valid: false,
    reason: 'constraint-failed',
    detail: 'Needs at least 3 vowels',
  });
  assert.deepEqual(validateWord(match, 'crate', dictionary, { wordConstraint: 'min-3-vowels' }), {
    valid: false,
    reason: 'constraint-failed',
    detail: 'Needs at least 3 vowels',
  });
  assert.deepEqual(validateWord(match, 'education', dictionary, { wordConstraint: 'min-3-vowels' }), {
    valid: true,
  });
});

test('edge-match constraint requires matching first and last letter', () => {
  const dictionary = new Set(['treat', 'cat', 'toast', 'scatter']);
  const match = stateWith({ currentSyllable: 'at' });

  assert.deepEqual(validateWord(match, 'cat', dictionary, { wordConstraint: 'edge-match' }), {
    valid: false,
    reason: 'constraint-failed',
    detail: 'Must start and end with the same letter',
  });
  assert.deepEqual(validateWord(match, 'treat', dictionary, { wordConstraint: 'edge-match' }), {
    valid: true,
  });
  assert.deepEqual(
    validateWord(stateWith({ currentSyllable: 'oa' }), 'toast', dictionary, { wordConstraint: 'edge-match' }),
    { valid: true },
  );
});

