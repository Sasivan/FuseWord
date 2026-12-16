import type { MatchState } from './state.js';

export type WordConstraintKind =
  | 'none'
  | 'escalating-length'
  | 'no-repeat-starter'
  | 'chain-last-letter'
  | 'no-double-letters'
  | 'min-3-vowels'
  | 'edge-match';

export type WordValidationRules = {
  minWordLength?: number;
  wordConstraint?: WordConstraintKind;
  previousWord?: string | null;
};

export type WordRejection =
  | 'invalid-characters'
  | 'too-short'
  | 'not-in-dictionary'
  | 'missing-syllable'
  | 'already-used'
  | 'constraint-failed';

export type WordValidation =
  | { valid: true }
  | { valid: false; reason: WordRejection; detail?: string };

export function validateWord(
  state: MatchState,
  word: string,
  dictionary: ReadonlySet<string>,
  rules?: WordValidationRules,
): WordValidation {
  if (/[^a-z]/.test(word)) {
    return { valid: false, reason: 'invalid-characters' };
  }

  const minLen = Math.max(3, rules?.minWordLength ?? 3);
  if (word.length < minLen) {
    return {
      valid: false,
      reason: 'too-short',
      detail: `Needs at least ${minLen} letters`,
    };
  }

  if (!dictionary.has(word)) {
    return { valid: false, reason: 'not-in-dictionary' };
  }

  if (!word.includes(state.currentSyllable)) {
    return { valid: false, reason: 'missing-syllable' };
  }

  if (state.usedWords.has(word)) {
    return { valid: false, reason: 'already-used' };
  }

  const constraint = rules?.wordConstraint ?? 'none';
  const prev = rules?.previousWord ?? null;

  if (constraint === 'no-repeat-starter' && prev && prev.length > 0) {
    const banned = prev[0];
    if (word[0] === banned) {
      return {
        valid: false,
        reason: 'constraint-failed',
        detail: `Cannot start with "${banned.toUpperCase()}"`,
      };
    }
  } else if (constraint === 'chain-last-letter' && prev && prev.length > 0) {
    const required = prev[prev.length - 1];
    if (word[0] !== required) {
      return {
        valid: false,
        reason: 'constraint-failed',
        detail: `Must start with "${required.toUpperCase()}"`,
      };
    }
  } else if (constraint === 'no-double-letters') {
    for (let i = 1; i < word.length; i += 1) {
      if (word[i] === word[i - 1]) {
        return {
          valid: false,
          reason: 'constraint-failed',
          detail: 'No double letters allowed',
        };
      }
    }
  } else if (constraint === 'min-3-vowels') {
    let vowels = 0;
    for (let i = 0; i < word.length; i += 1) {
      if ('aeiouy'.includes(word[i])) vowels += 1;
    }
    if (vowels < 3) {
      return {
        valid: false,
        reason: 'constraint-failed',
        detail: 'Needs at least 3 vowels',
      };
    }
  } else if (constraint === 'edge-match') {
    if (word.length < 2 || word[0] !== word[word.length - 1]) {
      return {
        valid: false,
        reason: 'constraint-failed',
        detail: 'Must start and end with the same letter',
      };
    }
  }

  return { valid: true };
}
