export {
  MAX_FUSE_MS,
  MIN_FUSE_MS,
  createFuse,
  isFuseExpired,
  type Fuse,
  type RandomSource,
} from './fuse.js';

export {
  DISCONNECT_ALLOWANCE_MS,
  STARTING_LIVES,
  createPlayer,
  disconnectElapsed,
  disconnectPlayer,
  gainLife,
  isEliminated,
  loseLife,
  reconnectPlayer,
  recordUsedWord,
  relightFuse,
  standingSummary,
  withHolder,
  type MatchState,
  type Player,
  type StandingSummary,
} from './state.js';

export {
  MAX_SYLLABLE_LENGTH,
  MIN_SYLLABLE_LENGTH,
  isValidSyllable,
  issueSyllable,
} from './syllable.js';

export {
  explode,
  forfeitPlayer,
  isEligibleTarget,
  selectFallbackTarget,
  selectNextInRotation,
  submitWord,
  type ExplosionResult,
  type ForfeitResult,
  type SubmitWordResult,
  type TimeoutDestination,
} from './transitions.js';

export {
  validateWord,
  type WordConstraintKind,
  type WordRejection,
  type WordValidation,
  type WordValidationRules,
} from './validate.js';
