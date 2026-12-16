import { createFuse, type Fuse, type RandomSource } from './fuse.js';

export const STARTING_LIVES = 3;

export const DISCONNECT_ALLOWANCE_MS = 30_000;

export type Player = {
  id: string;
  lives: number;
  joinedAt: number;
  isBot: boolean;
  disconnectedAt: number | null;
  disconnectedMs: number;
};

export type MatchState = {
  state: 'waiting' | 'running' | 'ended';
  holderId: string;
  fuse: Fuse;
  currentSyllable: string;
  usedWords: ReadonlySet<string>;
  players: Readonly<Record<string, Player>>;
};

export function createPlayer(id: string, joinedAt: number, isBot = false, lives = STARTING_LIVES): Player {
  return {
    id,
    lives,
    joinedAt,
    isBot,
    disconnectedAt: null,
    disconnectedMs: 0,
  };
}

function requirePlayer(state: MatchState, playerId: string): Player {
  const player = state.players[playerId];

  if (!player) {
    throw new Error(`Unknown player: ${playerId}`);
  }

  return player;
}

export function isEliminated(state: MatchState, playerId: string): boolean {
  return requirePlayer(state, playerId).lives <= 0;
}

export type StandingSummary = {
  standingCount: number;
  standingHumanCount: number;
  standingBotCount: number;
  lastStandingId: string | null;
  potentialWinnerId: string | null;
};

export function standingSummary(state: MatchState): StandingSummary {
  const standing = Object.values(state.players).filter((player) => player.lives > 0);
  const humans = standing.filter((player) => !player.isBot);
  const bots = standing.filter((player) => player.isBot);
  const sole = standing.length === 1 ? standing[0] : null;

  return {
    standingCount: standing.length,
    standingHumanCount: humans.length,
    standingBotCount: bots.length,
    lastStandingId: sole?.id ?? null,
    potentialWinnerId: sole !== null && !sole.isBot ? sole.id : null,
  };
}

export function loseLife(state: MatchState, playerId: string): MatchState {
  const player = requirePlayer(state, playerId);

  return {
    ...state,
    players: {
      ...state.players,
      [playerId]: { ...player, lives: Math.max(0, player.lives - 1) },
    },
  };
}

export function gainLife(
  state: MatchState,
  playerId: string,
  maxLives = STARTING_LIVES,
): MatchState {
  const player = requirePlayer(state, playerId);
  if (player.lives >= maxLives) {
    return state;
  }

  return {
    ...state,
    players: {
      ...state.players,
      [playerId]: { ...player, lives: Math.min(maxLives, player.lives + 1) },
    },
  };
}

function withPlayer(
  state: MatchState,
  playerId: string,
  update: (player: Player) => Player,
): MatchState {
  const player = requirePlayer(state, playerId);

  return {
    ...state,
    players: {
      ...state.players,
      [playerId]: update(player),
    },
  };
}

export function disconnectPlayer(
  state: MatchState,
  playerId: string,
  now: number,
): MatchState {
  return withPlayer(state, playerId, (player) =>
    player.disconnectedAt === null ? { ...player, disconnectedAt: now } : player,
  );
}

export function reconnectPlayer(
  state: MatchState,
  playerId: string,
  now: number,
): MatchState {
  return withPlayer(state, playerId, (player) => {
    if (player.disconnectedAt === null) {
      return player;
    }

    return {
      ...player,
      disconnectedAt: null,
      disconnectedMs: player.disconnectedMs + Math.max(0, now - player.disconnectedAt),
    };
  });
}

export function disconnectElapsed(
  player: Player,
  now: number,
): { currentMs: number; totalMs: number } {
  const currentMs =
    player.disconnectedAt === null
      ? 0
      : Math.max(0, now - player.disconnectedAt);

  return { currentMs, totalMs: player.disconnectedMs + currentMs };
}

export function withHolder(state: MatchState, holderId: string): MatchState {
  return { ...state, holderId };
}

export function relightFuse(
  state: MatchState,
  now: number,
  random: RandomSource,
): MatchState {
  return { ...state, fuse: createFuse(now, random) };
}

export function recordUsedWord(state: MatchState, word: string): MatchState {
  const usedWords = new Set(state.usedWords);
  usedWords.add(word);

  return { ...state, usedWords };
}
