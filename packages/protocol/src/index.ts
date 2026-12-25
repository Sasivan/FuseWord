/**
 * Fuseword wire protocol v1.
 *
 * Every message carries a version envelope (`v: 1`). This package is pure
 * types plus runtime guards over untrusted input: it performs no I/O.
 *
 * R-06 boundary (amended by C-22): server→client payloads must never contain
 * a fuse deadline, litAt, remaining/elapsed time or any server timestamp.
 * The approved exception is `ClientSnapshot.fuseDurationMs` — the current
 * burn's total duration.
 */

export const PROTOCOL_VERSION = 1 as const;

export type ProtocolVersion = typeof PROTOCOL_VERSION;

export const MAX_NICKNAME_LENGTH = 24;
export const MAX_WORD_LENGTH = 32;
export const MAX_ROOM_CODE_LENGTH = 16;
export const MAX_TOKEN_LENGTH = 128;
export const MAX_AVATAR_ID_LENGTH = 64;
/** Solo provisioning bound: 8-player cap minus the creator. */
export const MAX_ROOM_BOTS = 7;

/* ------------------------------------------------------------------ */
/* Shared domain enums & metadata                                     */
/* ------------------------------------------------------------------ */

export type TimeoutDestination = 'next' | 'stay' | 'random' | 'holder-choice' | 'keep-life';

export const TIMEOUT_DESTINATIONS: readonly TimeoutDestination[] = [
  'next',
  'stay',
  'random',
  'holder-choice',
  'keep-life',
];

export type WrongWordPenalty = 'retry' | 'lose-life' | 'pass-turn' | 'lose-life-pass';

export const WRONG_WORD_PENALTIES: readonly WrongWordPenalty[] = [
  'retry',
  'lose-life',
  'pass-turn',
  'lose-life-pass',
];

export type FuseSpeed = 'relaxed' | 'standard' | 'blitz' | 'sudden' | 'random';

export const FUSE_SPEEDS: readonly FuseSpeed[] = [
  'relaxed',
  'standard',
  'blitz',
  'sudden',
  'random',
];

export type MatchDifficulty = 'easy' | 'standard' | 'hard' | 'random';

export const MATCH_DIFFICULTIES: readonly MatchDifficulty[] = [
  'easy',
  'standard',
  'hard',
  'random',
];

export type SyllableDifficulty =
  | 'easy'
  | 'standard'
  | 'hard'
  | 'prefixes'
  | 'endings'
  | 'rare-blitz'
  | 'long-chunks'
  | 'random';

export const SYLLABLE_DIFFICULTIES: readonly SyllableDifficulty[] = [
  'easy',
  'standard',
  'hard',
  'prefixes',
  'endings',
  'rare-blitz',
  'long-chunks',
  'random',
];

export type WordLengthMode =
  | 'fixed'
  | 'climb-words'
  | 'climb-rounds'
  | 'wave'
  | 'last-life-boost';

export const WORD_LENGTH_MODES: readonly WordLengthMode[] = [
  'fixed',
  'climb-words',
  'climb-rounds',
  'wave',
  'last-life-boost',
];

export type WordConstraint =
  | 'none'
  | 'escalating-length'
  | 'no-repeat-starter'
  | 'chain-last-letter'
  | 'no-double-letters'
  | 'min-3-vowels'
  | 'edge-match';

export const WORD_CONSTRAINTS: readonly WordConstraint[] = [
  'none',
  'escalating-length',
  'no-repeat-starter',
  'chain-last-letter',
  'no-double-letters',
  'min-3-vowels',
  'edge-match',
];

export type LifeRegainMode =
  | 'off'
  | 'streak-3'
  | 'streak-5'
  | 'long-word-7'
  | 'speed-2s'
  | 'rare-letter'
  | 'every-word';

export const LIFE_REGAIN_MODES: readonly LifeRegainMode[] = [
  'off',
  'streak-3',
  'streak-5',
  'long-word-7',
  'speed-2s',
  'rare-letter',
  'every-word',
];

export type RoomMode = 'private' | 'public';

export const ROOM_MODES: readonly RoomMode[] = ['private', 'public'];

export type BotTierId =
  | 'spark'
  | 'ember'
  | 'wick'
  | 'flare'
  | 'blaze'
  | 'pyro'
  | 'nova'
  | 'apex';

export const BOT_TIER_IDS: readonly BotTierId[] = [
  'spark',
  'ember',
  'wick',
  'flare',
  'blaze',
  'pyro',
  'nova',
  'apex',
];

export type BotTierInfo = {
  id: BotTierId;
  label: string;
  shortLabel: string;
  level: number;
  rating: number;
  summary: string;
};

export const BOT_TIERS: readonly BotTierInfo[] = [
  { id: 'spark', label: 'Bronze', shortLabel: 'Bronze', level: 1, rating: 600, summary: 'Short 3–5 letter words · Relaxed pace' },
  { id: 'ember', label: 'Silver', shortLabel: 'Silver', level: 2, rating: 1400, summary: 'Everyday 3–6 letter words · Casual pace' },
  { id: 'wick', label: 'Gold', shortLabel: 'Gold', level: 3, rating: 2600, summary: 'Steady 3–7 letter vocabulary · Moderate' },
  { id: 'flare', label: 'Platinum', shortLabel: 'Platinum', level: 4, rating: 4000, summary: 'Balanced 4–9 letter lexicon · Tactical mix' },
  { id: 'blaze', label: 'Diamond', shortLabel: 'Diamond', level: 5, rating: 5400, summary: 'Quick 4–10 letter recall · Tactical' },
  { id: 'pyro', label: 'Crown', shortLabel: 'Crown', level: 6, rating: 6700, summary: 'Sharp broad vocabulary · Fast thinker' },
  { id: 'nova', label: 'Ace', shortLabel: 'Ace', level: 7, rating: 7900, summary: 'Deep high-scoring words · Precision focus' },
  { id: 'apex', label: 'Legendary', shortLabel: 'Legendary', level: 8, rating: 9000, summary: 'Master lexicon · Fastest strategic play' },
];

export type SessionStatus = 'active' | 'over';

/* ------------------------------------------------------------------ */
/* Client → server messages                                           */
/* ------------------------------------------------------------------ */

export type CreateRoom = {
  v: ProtocolVersion;
  type: 'create-room';
  nickname: string;
  botCount?: number;
  soloDefault?: boolean;
  avatarId?: string;
};

export type QuickPlay = {
  v: ProtocolVersion;
  type: 'quick-play';
  nickname: string;
  avatarId?: string;
};

export type ListSessions = {
  v: ProtocolVersion;
  type: 'list-sessions';
};

export type JoinRoom = {
  v: ProtocolVersion;
  type: 'join-room';
  roomCode: string;
  nickname: string;
  avatarId?: string;
  avatarUrl?: string;
};

export type ResumeRoom = {
  v: ProtocolVersion;
  type: 'resume-room';
  roomCode: string;
  playerId: string;
  resumeToken: string;
};

export type SetReady = {
  v: ProtocolVersion;
  type: 'set-ready';
  ready: boolean;
};

export type StartMatch = {
  v: ProtocolVersion;
  type: 'start-match';
};

export type SubmitWord = {
  v: ProtocolVersion;
  type: 'submit-word';
  word: string;
  targetId: string;
};

export type LeaveRoom = {
  v: ProtocolVersion;
  type: 'leave-room';
};

export type ChooseTarget = {
  v: ProtocolVersion;
  type: 'choose-target';
  targetId: string;
};

export type AddBot = {
  v: ProtocolVersion;
  type: 'add-bot';
  tierId?: BotTierId;
};

export type UpdateBotTier = {
  v: ProtocolVersion;
  type: 'update-bot-tier';
  playerId: string;
  tierId: BotTierId;
};

export type RemoveBot = {
  v: ProtocolVersion;
  type: 'remove-bot';
  playerId: string;
};

export type UpdateSettings = {
  v: ProtocolVersion;
  type: 'update-settings';
  livesPerPlayer: number;
  maxRounds: number | null;
  matchTimeMs: number | null;
  maxPlayers: number;
  timeoutDestination: TimeoutDestination;
  minWordLength: number;
  wordLengthMode?: WordLengthMode;
  fuseSpeed: FuseSpeed;
  difficulty?: MatchDifficulty;
  syllableDifficulty: SyllableDifficulty;
  wordConstraint: WordConstraint;
  lifeRegainMode?: LifeRegainMode;
  wrongWordPenalty?: WrongWordPenalty;
  allowLateJoin: boolean;
};

export type LeaveMatch = {
  v: ProtocolVersion;
  type: 'leave-match';
};

export type ReturnToLobby = {
  v: ProtocolVersion;
  type: 'return-to-lobby';
};

export type UpdateNickname = {
  v: ProtocolVersion;
  type: 'update-nickname';
  nickname: string;
  avatarId?: string;
  avatarUrl?: string;
};

export type ClientMessage =
  | CreateRoom
  | QuickPlay
  | ListSessions
  | JoinRoom
  | ResumeRoom
  | SetReady
  | StartMatch
  | SubmitWord
  | LeaveRoom
  | AddBot
  | UpdateBotTier
  | RemoveBot
  | UpdateSettings
  | LeaveMatch
  | ReturnToLobby
  | UpdateNickname
  | ChooseTarget;

/* ------------------------------------------------------------------ */
/* Server → client messages                                           */
/* ------------------------------------------------------------------ */

export type ClientPlayer = {
  id: string;
  nickname: string;
  lives: number;
  score: number;
  avatarId?: string;
  avatarUrl?: string;
  isBot: boolean;
  botTier?: BotTierId;
  botGradeLabel?: string;
  botLevel?: number;
  botRating?: number;
  botCountry?: string;
  connected: boolean;
  ready: boolean;
  isHost: boolean;
  leftMatch?: boolean;
};

export type RoomSettings = {
  livesPerPlayer: number;
  maxRounds: number | null;
  matchTimeMs: number | null;
  maxPlayers: number;
  timeoutDestination: TimeoutDestination;
  minWordLength: number;
  wordLengthMode?: WordLengthMode;
  fuseSpeed: FuseSpeed;
  difficulty?: MatchDifficulty;
  syllableDifficulty: SyllableDifficulty;
  wordConstraint: WordConstraint;
  lifeRegainMode?: LifeRegainMode;
  wrongWordPenalty?: WrongWordPenalty;
  allowLateJoin: boolean;
};

export type RoomPhase = 'lobby' | 'countdown' | 'running' | 'ended';

export type ClientSnapshot = {
  roomCode: string;
  roomMode: RoomMode;
  minPlayersToStart: number;
  phase: RoomPhase;
  players: ClientPlayer[];
  holderId: string | null;
  currentSyllable: string | null;
  fuseDurationMs: number | null;
  settings: RoomSettings;
  round: number;
  countdownDurationMs: number | null;
  searchElapsedMs?: number;
  activeConstraintHint?: string | null;
  minWordLengthActive?: number;
};

export type SessionHistoryItem = {
  roomCode: string;
  roomMode: RoomMode;
  status: SessionStatus;
  phase: RoomPhase;
  playerCount: number;
  humanCount: number;
  connectedHumanCount?: number;
  botCount?: number;
  maxPlayers: number;
  minPlayersToStart: number;
  round: number;
  hostName: string;
  winnerName?: string;
  constraintSummary: string;
  sessionSeq: number;
};

export type SessionHistoryMessage = {
  v: ProtocolVersion;
  type: 'session-history';
  sessions: SessionHistoryItem[];
};

export type RoomStateMessage = {
  v: ProtocolVersion;
  type: 'room-state';
  snapshot: ClientSnapshot;
};

export type WelcomeMessage = {
  v: ProtocolVersion;
  type: 'welcome';
  roomCode: string;
  playerId: string;
  resumeToken: string;
};

export type WordRejectionReason =
  | 'invalid-characters'
  | 'too-short'
  | 'not-in-dictionary'
  | 'missing-syllable'
  | 'already-used'
  | 'constraint-failed'
  | 'target-unknown'
  | 'target-is-holder'
  | 'target-eliminated'
  | 'target-disconnected';

export type WordAcceptedMessage = {
  v: ProtocolVersion;
  type: 'word-accepted';
  word: string;
  fromPlayerId: string;
  toPlayerId: string;
  currentSyllable: string | null;
  pointsAwarded?: number;
  turnMs?: number;
  scoreTags?: string[];
  lifeRegained?: number;
};

export type WordRejectedMessage = {
  v: ProtocolVersion;
  type: 'word-rejected';
  reason: WordRejectionReason;
  detail?: string;
  word?: string;
  byPlayerId?: string;
};

export type ExplosionMessage = {
  v: ProtocolVersion;
  type: 'explosion';
  holderId: string;
  livesLeft: number;
  eliminated: boolean;
  nextHolderId: string | null;
  currentSyllable: string | null;
  forfeited?: boolean;
};

export type PlayerPresenceMessage = {
  v: ProtocolVersion;
  type: 'player-presence';
  playerId: string;
  connected: boolean;
};

export type WordPassedMessage = {
  v: ProtocolVersion;
  type: 'word-passed';
  fromPlayerId: string;
  toPlayerId: string;
  currentSyllable: string | null;
};

export type ChooseTargetMessage = {
  v: ProtocolVersion;
  type: 'choose-target';
};

export type ErrorCode =
  | 'malformed-message'
  | 'unsupported-version'
  | 'unknown-room'
  | 'room-full'
  | 'match-already-running'
  | 'not-in-room'
  | 'not-host'
  | 'not-holder'
  | 'not-enough-players'
  | 'invalid-nickname'
  | 'resume-failed'
  | 'rate-limited';

export type ErrorMessage = {
  v: ProtocolVersion;
  type: 'error';
  code: ErrorCode;
};

export type ServerMessage =
  | RoomStateMessage
  | SessionHistoryMessage
  | WelcomeMessage
  | WordAcceptedMessage
  | WordRejectedMessage
  | ExplosionMessage
  | PlayerPresenceMessage
  | ErrorMessage
  | WordPassedMessage
  | ChooseTargetMessage;

/* ------------------------------------------------------------------ */
/* Runtime guards over untrusted input                                */
/* ------------------------------------------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasEnvelope(value: Record<string, unknown>): boolean {
  return value.v === PROTOCOL_VERSION && typeof value.type === 'string';
}

function isBoundedString(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.length >= 1 && value.length <= maxLength;
}

function isBotCount(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= MAX_ROOM_BOTS
  );
}

function isAvatarId(value: unknown): value is string {
  return (
    isBoundedString(value, MAX_AVATAR_ID_LENGTH) &&
    /^[a-zA-Z0-9_-]+$/.test(value)
  );
}

export function isBotTierId(input: unknown): input is BotTierId {
  return typeof input === 'string' && (BOT_TIER_IDS as readonly string[]).includes(input);
}

export function isFuseSpeed(input: unknown): input is FuseSpeed {
  return typeof input === 'string' && (FUSE_SPEEDS as readonly string[]).includes(input);
}

export function isMatchDifficulty(input: unknown): input is MatchDifficulty {
  return typeof input === 'string' && (MATCH_DIFFICULTIES as readonly string[]).includes(input);
}

export function isSyllableDifficulty(input: unknown): input is SyllableDifficulty {
  return typeof input === 'string' && (SYLLABLE_DIFFICULTIES as readonly string[]).includes(input);
}

export function isWordLengthMode(input: unknown): input is WordLengthMode {
  return typeof input === 'string' && (WORD_LENGTH_MODES as readonly string[]).includes(input);
}

export function isWordConstraint(input: unknown): input is WordConstraint {
  return typeof input === 'string' && (WORD_CONSTRAINTS as readonly string[]).includes(input);
}

export function isLifeRegainMode(input: unknown): input is LifeRegainMode {
  return typeof input === 'string' && (LIFE_REGAIN_MODES as readonly string[]).includes(input);
}

export function isRoomMode(input: unknown): input is RoomMode {
  return typeof input === 'string' && (ROOM_MODES as readonly string[]).includes(input);
}

export function isTimeoutDestination(input: unknown): input is TimeoutDestination {
  return typeof input === 'string' && (TIMEOUT_DESTINATIONS as readonly string[]).includes(input);
}

export function isWrongWordPenalty(input: unknown): input is WrongWordPenalty {
  return typeof input === 'string' && (WRONG_WORD_PENALTIES as readonly string[]).includes(input);
}

export const MAX_AVATAR_URL_LENGTH = 512;

export function isAvatarUrl(input: unknown): input is string {
  return (
    typeof input === 'string' &&
    input.length >= 10 &&
    input.length <= MAX_AVATAR_URL_LENGTH &&
    input.startsWith('https://') &&
    !/\s/.test(input)
  );
}

export function parseClientMessage(input: unknown): ClientMessage | null {
  if (!isRecord(input) || !hasEnvelope(input)) {
    return null;
  }

  switch (input.type) {
    case 'create-room': {
      if (!isBoundedString(input.nickname, MAX_NICKNAME_LENGTH)) {
        return null;
      }
      const botCount = input.botCount;
      if (botCount !== undefined && !isBotCount(botCount)) {
        return null;
      }
      const soloDefault = input.soloDefault;
      if (soloDefault !== undefined && typeof soloDefault !== 'boolean') {
        return null;
      }
      const avatarId = input.avatarId;
      if (avatarId !== undefined && !isAvatarId(avatarId)) {
        return null;
      }
      const avatarUrl = input.avatarUrl;
      if (avatarUrl !== undefined && !isAvatarUrl(avatarUrl)) {
        return null;
      }
      return {
        v: PROTOCOL_VERSION,
        type: 'create-room',
        nickname: input.nickname,
        ...(botCount === undefined ? {} : { botCount }),
        ...(soloDefault === undefined ? {} : { soloDefault }),
        ...(avatarId === undefined ? {} : { avatarId }),
        ...(avatarUrl === undefined ? {} : { avatarUrl }),
      };
    }

    case 'quick-play': {
      if (!isBoundedString(input.nickname, MAX_NICKNAME_LENGTH)) {
        return null;
      }
      const avatarId = input.avatarId;
      if (avatarId !== undefined && !isAvatarId(avatarId)) {
        return null;
      }
      const avatarUrl = input.avatarUrl;
      if (avatarUrl !== undefined && !isAvatarUrl(avatarUrl)) {
        return null;
      }
      return {
        v: PROTOCOL_VERSION,
        type: 'quick-play',
        nickname: input.nickname,
        ...(avatarId === undefined ? {} : { avatarId }),
        ...(avatarUrl === undefined ? {} : { avatarUrl }),
      };
    }

    case 'list-sessions': {
      return { v: PROTOCOL_VERSION, type: 'list-sessions' };
    }

    case 'join-room': {
      if (
        !isBoundedString(input.roomCode, MAX_ROOM_CODE_LENGTH) ||
        !isBoundedString(input.nickname, MAX_NICKNAME_LENGTH)
      ) {
        return null;
      }
      const normalizedCode = input.roomCode.trim().toUpperCase();
      if (!normalizedCode) {
        return null;
      }
      const avatarId = input.avatarId;
      if (avatarId !== undefined && !isAvatarId(avatarId)) {
        return null;
      }
      const avatarUrl = input.avatarUrl;
      if (avatarUrl !== undefined && !isAvatarUrl(avatarUrl)) {
        return null;
      }
      return {
        v: PROTOCOL_VERSION,
        type: 'join-room',
        roomCode: normalizedCode,
        nickname: input.nickname,
        ...(avatarId === undefined ? {} : { avatarId }),
        ...(avatarUrl === undefined ? {} : { avatarUrl }),
      };
    }

    case 'resume-room': {
      if (
        !isBoundedString(input.roomCode, MAX_ROOM_CODE_LENGTH) ||
        !isBoundedString(input.playerId, MAX_TOKEN_LENGTH) ||
        !isBoundedString(input.resumeToken, MAX_TOKEN_LENGTH)
      ) {
        return null;
      }
      return {
        v: PROTOCOL_VERSION,
        type: 'resume-room',
        roomCode: input.roomCode,
        playerId: input.playerId,
        resumeToken: input.resumeToken,
      };
    }

    case 'set-ready': {
      if (typeof input.ready !== 'boolean') {
        return null;
      }
      return { v: PROTOCOL_VERSION, type: 'set-ready', ready: input.ready };
    }

    case 'start-match': {
      return { v: PROTOCOL_VERSION, type: 'start-match' };
    }

    case 'submit-word': {
      if (
        !isBoundedString(input.word, MAX_WORD_LENGTH) ||
        !isBoundedString(input.targetId, MAX_TOKEN_LENGTH)
      ) {
        return null;
      }
      return {
        v: PROTOCOL_VERSION,
        type: 'submit-word',
        word: input.word,
        targetId: input.targetId,
      };
    }

    case 'leave-room': {
      return { v: PROTOCOL_VERSION, type: 'leave-room' };
    }

    case 'add-bot': {
      const tierId = input.tierId;
      if (tierId !== undefined && !isBotTierId(tierId)) {
        return null;
      }
      return {
        v: PROTOCOL_VERSION,
        type: 'add-bot',
        ...(tierId === undefined ? {} : { tierId }),
      };
    }

    case 'update-bot-tier': {
      if (!isBoundedString(input.playerId, MAX_TOKEN_LENGTH) || !isBotTierId(input.tierId)) {
        return null;
      }
      return {
        v: PROTOCOL_VERSION,
        type: 'update-bot-tier',
        playerId: input.playerId,
        tierId: input.tierId,
      };
    }

    case 'remove-bot': {
      if (!isBoundedString(input.playerId, MAX_TOKEN_LENGTH)) {
        return null;
      }
      return { v: PROTOCOL_VERSION, type: 'remove-bot', playerId: input.playerId };
    }

    case 'update-settings': {
      const {
        livesPerPlayer,
        maxRounds,
        matchTimeMs,
        maxPlayers,
        timeoutDestination,
        minWordLength,
        wordLengthMode,
        fuseSpeed,
        difficulty,
        syllableDifficulty,
        wordConstraint,
        lifeRegainMode,
        wrongWordPenalty,
        allowLateJoin,
      } = input;
      const livesOk =
        typeof livesPerPlayer === 'number' && Number.isInteger(livesPerPlayer) &&
        livesPerPlayer >= 1 && livesPerPlayer <= 5;
      const roundsOk =
        maxRounds === null ||
        (typeof maxRounds === 'number' && Number.isInteger(maxRounds) && maxRounds >= 1 && maxRounds <= 50);
      const timeOk =
        matchTimeMs === null ||
        (typeof matchTimeMs === 'number' && Number.isInteger(matchTimeMs) &&
          matchTimeMs >= 60_000 && matchTimeMs <= 3_600_000);
      const playersOk =
        typeof maxPlayers === 'number' && Number.isInteger(maxPlayers) &&
        maxPlayers >= 1 && maxPlayers <= 8;
      const destinationOk = isTimeoutDestination(timeoutDestination);

      const resolvedMinLen = minWordLength === undefined ? 3 : minWordLength;
      const minLenOk =
        typeof resolvedMinLen === 'number' && Number.isInteger(resolvedMinLen) &&
        resolvedMinLen >= 3 && resolvedMinLen <= 8;

      const resolvedLengthMode = wordLengthMode === undefined ? 'fixed' : wordLengthMode;
      const lengthModeOk = isWordLengthMode(resolvedLengthMode);

      const resolvedFuseSpeed = fuseSpeed === undefined ? 'standard' : fuseSpeed;
      const fuseSpeedOk = isFuseSpeed(resolvedFuseSpeed);

      const resolvedDifficulty = difficulty === undefined ? 'standard' : difficulty;
      const difficultyOk = isMatchDifficulty(resolvedDifficulty);

      const resolvedSyllableDiff = syllableDifficulty === undefined ? 'standard' : syllableDifficulty;
      const syllableDiffOk = isSyllableDifficulty(resolvedSyllableDiff);

      const resolvedConstraint = wordConstraint === undefined ? 'none' : wordConstraint;
      const constraintOk = isWordConstraint(resolvedConstraint);

      const resolvedLifeRegain = lifeRegainMode === undefined ? 'off' : lifeRegainMode;
      const lifeRegainOk = isLifeRegainMode(resolvedLifeRegain);

      const resolvedWrongPenalty = wrongWordPenalty === undefined ? 'retry' : wrongWordPenalty;
      const wrongPenaltyOk = isWrongWordPenalty(resolvedWrongPenalty);

      const resolvedAllowLateJoin = allowLateJoin === undefined ? true : allowLateJoin;
      const lateJoinOk = typeof resolvedAllowLateJoin === 'boolean';

      if (
        !livesOk ||
        !roundsOk ||
        !timeOk ||
        !playersOk ||
        !destinationOk ||
        !minLenOk ||
        !lengthModeOk ||
        !fuseSpeedOk ||
        !difficultyOk ||
        !syllableDiffOk ||
        !constraintOk ||
        !lifeRegainOk ||
        !wrongPenaltyOk ||
        !lateJoinOk
      ) {
        return null;
      }
      return {
        v: PROTOCOL_VERSION,
        type: 'update-settings',
        livesPerPlayer: livesPerPlayer as number,
        maxRounds: maxRounds as number | null,
        matchTimeMs: matchTimeMs as number | null,
        maxPlayers: maxPlayers as number,
        timeoutDestination: timeoutDestination as TimeoutDestination,
        minWordLength: resolvedMinLen as number,
        wordLengthMode: resolvedLengthMode as WordLengthMode,
        fuseSpeed: resolvedFuseSpeed as FuseSpeed,
        difficulty: resolvedDifficulty as MatchDifficulty,
        syllableDifficulty: resolvedSyllableDiff as SyllableDifficulty,
        wordConstraint: resolvedConstraint as WordConstraint,
        lifeRegainMode: resolvedLifeRegain as LifeRegainMode,
        wrongWordPenalty: resolvedWrongPenalty as WrongWordPenalty,
        allowLateJoin: resolvedAllowLateJoin as boolean,
      };
    }

    case 'choose-target': {
      if (!isBoundedString(input.targetId, MAX_TOKEN_LENGTH)) {
        return null;
      }
      return { v: PROTOCOL_VERSION, type: 'choose-target', targetId: input.targetId };
    }

    case 'leave-match': {
      return { v: PROTOCOL_VERSION, type: 'leave-match' };
    }

    case 'return-to-lobby': {
      return { v: PROTOCOL_VERSION, type: 'return-to-lobby' };
    }

    case 'update-nickname': {
      if (!isBoundedString(input.nickname, MAX_NICKNAME_LENGTH)) {
        return null;
      }
      const avatarId = input.avatarId;
      if (avatarId !== undefined && !isAvatarId(avatarId)) {
        return null;
      }
      const avatarUrl = input.avatarUrl;
      if (avatarUrl !== undefined && !isAvatarUrl(avatarUrl)) {
        return null;
      }
      return {
        v: PROTOCOL_VERSION,
        type: 'update-nickname',
        nickname: input.nickname,
        ...(avatarId === undefined ? {} : { avatarId }),
        ...(avatarUrl === undefined ? {} : { avatarUrl }),
      };
    }

    default:
      return null;
  }
}

const ROOM_PHASES: ReadonlySet<string> = new Set(['lobby', 'countdown', 'running', 'ended']);

/** Structural check for our own outbound snapshot before it is sent. */
export function isClientSnapshot(input: unknown): input is ClientSnapshot {
  if (!isRecord(input)) {
    return false;
  }
  if (!isBoundedString(input.roomCode, MAX_ROOM_CODE_LENGTH)) {
    return false;
  }
  if (!isRoomMode(input.roomMode)) {
    return false;
  }
  if (
    typeof input.minPlayersToStart !== 'number' ||
    !Number.isInteger(input.minPlayersToStart) ||
    input.minPlayersToStart < 1 ||
    input.minPlayersToStart > 8
  ) {
    return false;
  }
  if (typeof input.phase !== 'string' || !ROOM_PHASES.has(input.phase)) {
    return false;
  }
  if (!Array.isArray(input.players)) {
    return false;
  }
  for (const player of input.players) {
    if (!isRecord(player)) {
      return false;
    }
    if (
      !isBoundedString(player.id, MAX_TOKEN_LENGTH) ||
      !isBoundedString(player.nickname, MAX_NICKNAME_LENGTH) ||
      typeof player.lives !== 'number' ||
      !Number.isInteger(player.lives) ||
      player.lives < 0 ||
      player.lives > 5 ||
      typeof player.score !== 'number' ||
      !Number.isInteger(player.score) ||
      player.score < 0 ||
      (player.avatarId !== undefined && !isAvatarId(player.avatarId)) ||
      (player.avatarUrl !== undefined && !isAvatarUrl(player.avatarUrl)) ||
      typeof player.isBot !== 'boolean' ||
      (player.botTier !== undefined && !isBotTierId(player.botTier)) ||
      (player.botGradeLabel !== undefined && !isBoundedString(player.botGradeLabel, 32)) ||
      (player.botLevel !== undefined &&
        (typeof player.botLevel !== 'number' || !Number.isInteger(player.botLevel) || player.botLevel < 1 || player.botLevel > 20)) ||
      (player.botRating !== undefined &&
        (typeof player.botRating !== 'number' || !Number.isInteger(player.botRating) || player.botRating < 100 || player.botRating > 10000)) ||
      (player.botCountry !== undefined && !isBoundedString(player.botCountry, 32)) ||
      typeof player.connected !== 'boolean' ||
      typeof player.ready !== 'boolean' ||
      typeof player.isHost !== 'boolean'
    ) {
      return false;
    }
  }
  if (input.holderId !== null && !isBoundedString(input.holderId, MAX_TOKEN_LENGTH)) {
    return false;
  }
  if (
    input.currentSyllable !== null &&
    !isBoundedString(input.currentSyllable, MAX_WORD_LENGTH)
  ) {
    return false;
  }
  if (
    input.fuseDurationMs !== null &&
    (typeof input.fuseDurationMs !== 'number' ||
      !Number.isFinite(input.fuseDurationMs) ||
      input.fuseDurationMs < 0 ||
      input.fuseDurationMs > 120_000)
  ) {
    return false;
  }
  const settings = (input as { settings?: unknown }).settings;
  if (!isRecord(settings)) {
    return false;
  }
  const settingsOk =
    typeof settings.livesPerPlayer === 'number' && Number.isInteger(settings.livesPerPlayer) &&
    settings.livesPerPlayer >= 1 && settings.livesPerPlayer <= 5 &&
    (settings.maxRounds === null ||
      (typeof settings.maxRounds === 'number' && Number.isInteger(settings.maxRounds) &&
        settings.maxRounds >= 1 && settings.maxRounds <= 50)) &&
    (settings.matchTimeMs === null ||
      (typeof settings.matchTimeMs === 'number' && Number.isInteger(settings.matchTimeMs) &&
        settings.matchTimeMs >= 60_000 && settings.matchTimeMs <= 3_600_000)) &&
    typeof settings.maxPlayers === 'number' && Number.isInteger(settings.maxPlayers) &&
    settings.maxPlayers >= 1 && settings.maxPlayers <= 8 &&
    isTimeoutDestination(settings.timeoutDestination) &&
    typeof settings.minWordLength === 'number' && Number.isInteger(settings.minWordLength) &&
    settings.minWordLength >= 3 && settings.minWordLength <= 8 &&
    (settings.wordLengthMode === undefined || isWordLengthMode(settings.wordLengthMode)) &&
    isFuseSpeed(settings.fuseSpeed) &&
    (settings.difficulty === undefined || isMatchDifficulty(settings.difficulty)) &&
    isSyllableDifficulty(settings.syllableDifficulty) &&
    isWordConstraint(settings.wordConstraint) &&
    (settings.lifeRegainMode === undefined || isLifeRegainMode(settings.lifeRegainMode)) &&
    (settings.wrongWordPenalty === undefined || isWrongWordPenalty(settings.wrongWordPenalty)) &&
    typeof settings.allowLateJoin === 'boolean';
  if (!settingsOk) {
    return false;
  }
  if (
    typeof input.round !== 'number' || !Number.isInteger(input.round) ||
    input.round < 0 || input.round > 10_000
  ) {
    return false;
  }
  if (
    input.countdownDurationMs !== null &&
    (typeof input.countdownDurationMs !== 'number' ||
      !Number.isFinite(input.countdownDurationMs) ||
      input.countdownDurationMs < 0 ||
      input.countdownDurationMs > 120_000)
  ) {
    return false;
  }
  if (
    input.searchElapsedMs !== undefined &&
    (typeof input.searchElapsedMs !== 'number' ||
      !Number.isFinite(input.searchElapsedMs) ||
      input.searchElapsedMs < 0 ||
      input.searchElapsedMs > 86_400_000)
  ) {
    return false;
  }
  return true;
}
