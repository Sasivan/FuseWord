import type { RandomSource } from './fuse.js';
import {
  isEliminated,
  loseLife,
  recordUsedWord,
  relightFuse,
  standingSummary,
  withHolder,
  type MatchState,
} from './state.js';
import { validateWord, type WordRejection, type WordValidationRules } from './validate.js';

export type ExplosionResult =
  | { kind: 'survived'; state: MatchState; nextHolderId: string }
  | { kind: 'eliminated'; state: MatchState; nextHolderId: string }
  | { kind: 'no-eligible-holder'; state: MatchState };

export function selectFallbackTarget(state: MatchState): string | null {
  const eligible = Object.values(state.players)
    .filter(
      (player) => player.id !== state.holderId && player.lives > 0 && player.disconnectedAt === null,
    )
    .sort(
      (a, b) =>
        a.joinedAt - b.joinedAt ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );

  return eligible.length > 0 ? eligible[0].id : null;
}

export function selectNextInRotation(state: MatchState, fromId: string): string | null {
  const ordered = Object.values(state.players).sort(
    (a, b) =>
      a.joinedAt - b.joinedAt ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  const start = ordered.findIndex((player) => player.id === fromId);
  if (start === -1) return null;
  for (let step = 1; step < ordered.length; step += 1) {
    const candidate = ordered[(start + step) % ordered.length];
    if (candidate.lives > 0 && candidate.disconnectedAt === null) {
      return candidate.id;
    }
  }
  return null;
}

export function isEligibleTarget(state: MatchState, playerId: string): boolean {
  const player = state.players[playerId];

  return (
    player !== undefined &&
    player.id !== state.holderId &&
    player.lives > 0 &&
    player.disconnectedAt === null
  );
}

export type SubmitWordResult =
  | {
      kind: 'accepted';
      state: MatchState;
      word: string;
      holderId: string;
      nextHolderId: string;
    }
  | {
      kind: 'rejected';
      state: MatchState;
      reason:
        | WordRejection
        | 'target-is-holder'
        | 'target-eliminated'
        | 'target-disconnected'
        | 'target-unknown';
      detail?: string;
    };

export type ForfeitResult =
  | { kind: 'forfeited'; state: MatchState; nextHolderId: string }
  | { kind: 'no-eligible-holder'; state: MatchState }
  | { kind: 'not-disconnected'; state: MatchState };

export function forfeitPlayer(state: MatchState, playerId: string): ForfeitResult {
  const player = state.players[playerId];

  if (player === undefined || player.disconnectedAt === null) {
    return { kind: 'not-disconnected', state };
  }

  const forfeited: MatchState = {
    ...state,
    players: {
      ...state.players,
      [playerId]: { ...player, lives: 0 },
    },
  };

  if (state.holderId !== playerId) {
    return { kind: 'forfeited', state: forfeited, nextHolderId: state.holderId };
  }

  const nextHolderId = selectFallbackTarget(forfeited);

  if (nextHolderId === null) {
    return { kind: 'no-eligible-holder', state: forfeited };
  }

  return { kind: 'forfeited', state: withHolder(forfeited, nextHolderId), nextHolderId };
}

export function submitWord(
  state: MatchState,
  word: string,
  targetId: string,
  dictionary: ReadonlySet<string>,
  rules?: WordValidationRules,
): SubmitWordResult {
  const target = state.players[targetId];

  if (target === undefined) {
    return { kind: 'rejected', state, reason: 'target-unknown' };
  }
  const soloTurn = standingSummary(state).standingCount <= 1;
  if (targetId === state.holderId) {
    if (!soloTurn || target.lives <= 0 || target.disconnectedAt !== null) {
      return { kind: 'rejected', state, reason: 'target-is-holder' };
    }
  } else if (!isEligibleTarget(state, targetId)) {
    return {
      kind: 'rejected',
      state,
      reason: target.lives > 0 ? 'target-disconnected' : 'target-eliminated',
    };
  }

  const validation = validateWord(state, word, dictionary, rules);

  if (!validation.valid) {
    return {
      kind: 'rejected',
      state,
      reason: validation.reason,
      ...(validation.detail ? { detail: validation.detail } : {}),
    };
  }

  return {
    kind: 'accepted',
    state: withHolder(recordUsedWord(state, word), targetId),
    word,
    holderId: state.holderId,
    nextHolderId: targetId,
  };
}

export type TimeoutDestination = 'next' | 'stay' | 'random' | 'holder-choice' | 'keep-life';

export function explode(
  state: MatchState,
  now: number,
  random: RandomSource,
  timeoutDestination: TimeoutDestination = 'next',
): ExplosionResult {
  const holderId = state.holderId;
  const relit = relightFuse(
    timeoutDestination === 'keep-life' ? state : loseLife(state, holderId),
    now,
    random,
  );
  const eliminated = isEliminated(relit, holderId);
  const nextHolderId = timeoutNextHolder(relit, holderId, timeoutDestination, random);

  if (nextHolderId === null) {
    if (eliminated) {
      return { kind: 'no-eligible-holder', state: relit };
    }
    return { kind: 'survived', state: relit, nextHolderId: holderId };
  }

  const moved: MatchState = withHolder(relit, nextHolderId);
  return eliminated
    ? { kind: 'eliminated', state: moved, nextHolderId }
    : { kind: 'survived', state: moved, nextHolderId };
}

function timeoutNextHolder(
  state: MatchState,
  holderId: string,
  destination: TimeoutDestination,
  random: RandomSource,
): string | null {
  switch (destination) {
    case 'stay':
    case 'keep-life':
      return holderId;
    case 'random': {
      const eligible = Object.values(state.players)
        .filter((p) => p.id !== holderId && p.lives > 0 && p.disconnectedAt === null)
        .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      if (eligible.length === 0) return selectNextInRotation(state, holderId);
      return eligible[Math.floor(random() * eligible.length)].id;
    }
    case 'holder-choice':
    case 'next':
    default:
      return selectNextInRotation(state, holderId);
  }
}
