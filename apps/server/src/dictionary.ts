import { createRequire } from 'node:module';
import type { SyllableDifficulty } from '@fuseword/protocol';

/**
 * Server-side dictionary & syllable providers.
 *
 * `TEST_DICTIONARY` and `TEST_SYLLABLES` are retained as deterministic fixtures
 * for unit/integration tests, while `ENGLISH_DICTIONARY` and `createGameSyllableSource`
 * power live gameplay with ~275k English words and balanced 2–3 letter syllables.
 */

const WORDS_BY_SYLLABLE: Record<string, string[]> = {
  ing: ['singing', 'ringing', 'bringing', 'sitting', 'getting', 'string', 'spring'],
  at: ['catalog', 'attack', 'battle', 'cattle', 'matter', 'pattern', 'scatter'],
  an: ['candle', 'handle', 'mango', 'banana', 'animal', 'canvas', 'sandal'],
  er: ['winter', 'summer', 'server', 'number', 'finger', 'banner', 'dinner'],
  est: ['forest', 'honest', 'modest', 'earnest', 'harvest', 'zestful', 'protest'],
  in: ['within', 'begin', 'dinner', 'winter', 'silver', 'kitchen', 'morning'],
  on: ['button', 'cotton', 'season', 'person', 'ribbon', 'common', 'canyon'],
  ar: ['garden', 'market', 'tarred', 'caring', 'sparrow', 'harbor', 'margin'],
};

export const TEST_DICTIONARY: ReadonlySet<string> = new Set(
  Object.values(WORDS_BY_SYLLABLE).flat(),
);

export const TEST_SYLLABLES: readonly string[] = Object.keys(WORDS_BY_SYLLABLE);

export const EASY_SYLLABLES: readonly string[] = [
  'at', 'an', 'in', 'on', 'ar', 'er', 'or', 'al',
  'en', 'st', 'ch', 'sh', 'th', 're', 'de', 'un',
  'ing', 'and', 'all', 'ell', 'ill', 'old', 'out', 'ear',
  'air', 'ack', 'ock', 'man', 'art', 'day', 'car', 'est',
];

export const GAME_SYLLABLES: readonly string[] = [
  'ing', 'at', 'an', 'er', 'est', 'in', 'on', 'ar',
  'or', 'al', 'en', 'st', 'tr', 'ch', 'sh', 'th',
  'pr', 'pl', 'br', 'cr', 'dr', 'gr', 'sp', 'cl',
  'fl', 'bl', 're', 'de', 'un', 'con', 'pro', 'ter',
  'ent', 'ion', 'ble', 'ate', 'ine', 'ore', 'ove', 'age',
  'ive', 'ous', 'ful', 'ess', 'ant', 'and', 'end', 'ind',
  'old', 'out', 'air', 'ear', 'ack', 'ock', 'ell', 'ill',
  'all', 'str', 'ver', 'man', 'art', 'igh', 'par', 'com',
];

export const HARD_SYLLABLES: readonly string[] = [
  'str', 'scr', 'spl', 'thr', 'chr', 'phr', 'qu', 'zy',
  'xy', 'ph', 'gh', 'kn', 'wr', 'gn', 'pt', 'ct',
  'ous', 'ive', 'ion', 'ble', 'tio', 'que', 'nce', 'rth',
  'lph', 'mpt', 'nct', 'dge', 'tch', 'igh', 'ough', 'eak',
  'awk', 'ool', 'eem', 'oon', 'urn', 'irk', 'orb', 'ult',
];

export const PREFIX_SYLLABLES: readonly string[] = [
  'pre', 'sub', 'pro', 'con', 'dis', 'mis', 'out', 'over',
  'anti', 'auto', 'tele', 'bio', 'geo', 'neo', 'inter', 'super',
  'trans', 'under', 'micro', 'multi', 'semi', 'fore', 'mid', 'non',
  'para', 'poly', 'tri', 'uni', 'mono', 'post', 'sur', 'mal',
];

export const ENDING_SYLLABLES: readonly string[] = [
  'tion', 'sion', 'able', 'ible', 'ment', 'ness', 'less', 'ship',
  'hood', 'ward', 'ize', 'ise', 'ous', 'ful', 'ing', 'est',
  'ant', 'ent', 'ary', 'ory', 'ity', 'age', 'ure', 'ify',
  'ist', 'ism', 'ate', 'ling', 'dom', 'ery', 'kin', 'ish',
];

export const RARE_BLITZ_SYLLABLES: readonly string[] = [
  'qu', 'ex', 'ox', 'ax', 'ix', 'za', 'zo', 'zi',
  'ka', 'ke', 'ki', 'ko', 'ja', 'je', 'jo', 'ju',
  'va', 've', 'vi', 'vo', 'wa', 'we', 'wi', 'wo',
  'ya', 'ye', 'yo', 'ph', 'gh', 'kn', 'wr', 'zy',
];

export const LONG_CHUNK_SYLLABLES: readonly string[] = [
  'ight', 'ough', 'tion', 'ment', 'ness', 'able', 'ever', 'over',
  'with', 'wood', 'sand', 'land', 'hand', 'wind', 'ring', 'sing',
  'star', 'part', 'form', 'work', 'play', 'line', 'side', 'turn',
  'port', 'card', 'mark', 'back', 'well', 'high', 'head', 'lock',
];

export function syllablesForDifficulty(
  difficulty: SyllableDifficulty,
): readonly string[] {
  switch (difficulty) {
    case 'easy':
      return EASY_SYLLABLES;
    case 'hard':
      return HARD_SYLLABLES;
    case 'prefixes':
      return PREFIX_SYLLABLES;
    case 'endings':
      return ENDING_SYLLABLES;
    case 'rare-blitz':
      return RARE_BLITZ_SYLLABLES;
    case 'long-chunks':
      return LONG_CHUNK_SYLLABLES;
    case 'standard':
    default:
      return GAME_SYLLABLES;
  }
}

const require = createRequire(import.meta.url);

let cachedEnglishDictionary: ReadonlySet<string> | null = null;

export function loadEnglishDictionary(): ReadonlySet<string> {
  if (cachedEnglishDictionary) return cachedEnglishDictionary;

  const set = new Set<string>(TEST_DICTIONARY);
  try {
    const rawWords = require('an-array-of-english-words') as unknown;
    if (Array.isArray(rawWords)) {
      for (const entry of rawWords) {
        if (typeof entry !== 'string') continue;
        const word = entry.toLowerCase();
        if (word.length >= 3 && word.length <= 24 && /^[a-z]+$/.test(word)) {
          set.add(word);
        }
      }
    }
  } catch (error) {
    console.warn('[fuseword] failed to load English word list, falling back to fixture dictionary:', error);
  }

  cachedEnglishDictionary = set;
  return set;
}

export function createSyllableSource(
  syllables: readonly string[] = TEST_SYLLABLES,
): () => string {
  let index = 0;
  let previous: string | null = null;

  return () => {
    let candidate = syllables[index % syllables.length];
    index += 1;
    if (candidate === previous && syllables.length > 1) {
      candidate = syllables[index % syllables.length];
      index += 1;
    }
    previous = candidate;
    return candidate;
  };
}

export function createGameSyllableSource(
  syllables: readonly string[] = GAME_SYLLABLES,
  random: () => number = Math.random,
): () => string {
  let bag: string[] = [];
  let previous: string | null = null;

  function refill(): void {
    bag = [...syllables];
    for (let i = bag.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      const tmp = bag[i];
      bag[i] = bag[j];
      bag[j] = tmp;
    }
    if (bag.length > 1 && bag[bag.length - 1] === previous) {
      const swapIdx = Math.floor(random() * (bag.length - 1));
      const tmp = bag[bag.length - 1];
      bag[bag.length - 1] = bag[swapIdx];
      bag[swapIdx] = tmp;
    }
  }

  return () => {
    if (bag.length === 0) {
      refill();
    }
    const next = bag.pop() ?? syllables[0];
    previous = next;
    return next;
  };
}
