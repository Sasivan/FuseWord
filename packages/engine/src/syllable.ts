import type { MatchState } from './state.js';

export const MIN_SYLLABLE_LENGTH = 2;
export const MAX_SYLLABLE_LENGTH = 3;

export function isValidSyllable(value: string): boolean {
  return (
    value.length >= MIN_SYLLABLE_LENGTH &&
    value.length <= MAX_SYLLABLE_LENGTH &&
    /^[a-z]+$/.test(value)
  );
}

export function issueSyllable(state: MatchState, syllable: string): MatchState {
  if (!isValidSyllable(syllable)) {
    throw new TypeError(`Invalid syllable: ${JSON.stringify(syllable)}`);
  }

  return { ...state, currentSyllable: syllable };
}
