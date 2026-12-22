import { randomBytes } from 'node:crypto';
import {
  MAX_NICKNAME_LENGTH,
  type BotTierId,
  type ClientPlayer,
  type ClientSnapshot,
  type RoomMode,
  type RoomPhase,
  type RoomSettings,
  type SessionHistoryItem,
} from '@fuseword/protocol';
import { STARTING_LIVES } from '@fuseword/engine';
import { getBotProfile, pickGlobalBotPersona } from './bots.js';

export const MAX_PLAYERS_PER_ROOM = 8;
export const MIN_PLAYERS_TO_START = 1;
export const PUBLIC_MIN_PLAYERS_TO_START = 3;
export const ROOM_CODE_LENGTH = 6;
export const IDLE_ROOM_TTL_MS = 10 * 60 * 1000;
export const BOT_ONLY_ROOM_TTL_MS = 5 * 60 * 1000;
export const USERNAME_CLAIM_TTL_MS = 24 * 60 * 60 * 1000;
export const RESUME_TOKEN_BYTES = 32;
const MAX_HISTORY_ENTRIES = 40;

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export type LobbyMember = {
  id: string;
  nickname: string;
  avatarId?: string;
  avatarUrl?: string;
  lives: number;
  isBot: boolean;
  botTier?: BotTierId;
  botGradeLabel?: string;
  botLevel?: number;
  botRating?: number;
  botCountry?: string;
  botPeakRound?: number;
  botTargetMaxScore?: number;
  ready: boolean;
  isHost: boolean;
  leftMatch?: boolean;
  resumeToken: string;
  joinedAtMs: number;
  socketId: string | null;
};

export type Lobby = {
  code: string;
  mode: RoomMode;
  minPlayersToStart: number;
  sessionSeq: number;
  phase: RoomPhase;
  members: Map<string, LobbyMember>;
  hostId: string;
  createdAtMs: number;
  lastActivityAtMs: number;
  noConnectedHumansSinceMs: number | null;
  reachedThreeHumansAtMs: number | null;
  settings: RoomSettings;
};

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  livesPerPlayer: STARTING_LIVES,
  maxRounds: null,
  matchTimeMs: null,
  maxPlayers: MAX_PLAYERS_PER_ROOM,
  timeoutDestination: 'next',
  minWordLength: 3,
  wordLengthMode: 'fixed',
  fuseSpeed: 'standard',
  difficulty: 'standard',
  syllableDifficulty: 'standard',
  wordConstraint: 'none',
  lifeRegainMode: 'off',
  wrongWordPenalty: 'retry',
  allowLateJoin: true,
};

export function summarizeRoomConstraints(settings: RoomSettings): string {
  const parts: string[] = [];
  if (settings.maxPlayers === 1) {
    parts.push('Solo');
  } else if (settings.maxPlayers === 2) {
    parts.push('Duel');
  }
  if (settings.fuseSpeed !== 'standard') {
    parts.push(
      settings.fuseSpeed === 'blitz'
        ? 'Blitz'
        : settings.fuseSpeed === 'sudden'
          ? 'Sudden'
          : settings.fuseSpeed === 'random'
            ? 'Random Fuse'
            : 'Relaxed',
    );
  }
  const lenMode = settings.wordLengthMode ?? 'fixed';
  if (settings.minWordLength > 3 || lenMode !== 'fixed') {
    const modeTag =
      lenMode === 'climb-words'
        ? 'Climb'
        : lenMode === 'climb-rounds'
          ? 'Round+'
          : lenMode === 'wave'
            ? 'Wave'
            : lenMode === 'last-life-boost'
              ? 'Last Life'
              : '';
    parts.push(modeTag ? `${settings.minWordLength}+ ${modeTag}` : `${settings.minWordLength}+ Ltrs`);
  }
  if (settings.difficulty && settings.difficulty !== 'standard') {
    const diffLabels: Record<NonNullable<RoomSettings['difficulty']>, string> = {
      easy: 'Easy',
      standard: 'Standard',
      hard: 'Hard',
      random: 'Random',
    };
    parts.push(diffLabels[settings.difficulty]);
  }
  if (settings.syllableDifficulty !== 'standard') {
    const sylLabels: Record<RoomSettings['syllableDifficulty'], string> = {
      easy: 'Common',
      standard: 'Balanced',
      hard: 'Tricky',
      prefixes: 'Prefixes',
      endings: 'Suffixes',
      'rare-blitz': 'Rare',
      'long-chunks': 'Chunks',
      random: 'Random Syl',
    };
    parts.push(sylLabels[settings.syllableDifficulty]);
  }
  if (settings.wordConstraint !== 'none') {
    const labels: Record<RoomSettings['wordConstraint'], string> = {
      none: '',
      'escalating-length': 'Escalating',
      'no-repeat-starter': 'Unique Start',
      'chain-last-letter': 'Last Letter',
      'no-double-letters': 'No Doubles',
      'min-3-vowels': '3+ Vowels',
      'edge-match': 'Same Edge',
    };
    parts.push(labels[settings.wordConstraint]);
  }
  if (settings.lifeRegainMode && settings.lifeRegainMode !== 'off') {
    parts.push('+Life');
  }
  if (settings.wrongWordPenalty && settings.wrongWordPenalty !== 'retry') {
    const penaltyLabels = {
      retry: '',
      'lose-life': 'Wrong -1♥',
      'pass-turn': 'Wrong Pass',
      'lose-life-pass': 'Wrong -1♥+Pass',
    };
    parts.push(penaltyLabels[settings.wrongWordPenalty]);
  }
  return parts.length > 0 ? parts.join(' · ') : 'Classic';
}

export type UsernameCheckResult =
  | { valid: true; available: true; normalized: string; displayName: string }
  | { valid: false; available: false; reason: 'invalid' | 'taken' };

export type RoomService = {
  createLobby(
    nickname: string,
    socketId: string,
    nowMs: number,
    avatarId?: string,
    mode?: RoomMode,
    soloDefault?: boolean,
    avatarUrl?: string,
  ): { lobby: Lobby; member: LobbyMember };
  findOpenPublicLobby(): Lobby | undefined;
  joinLobby(
    code: string,
    nickname: string,
    socketId: string,
    nowMs: number,
    avatarId?: string,
    avatarUrl?: string,
  ): { lobby: Lobby; member: LobbyMember; reclaimed: boolean } | { error: 'unknown-room' | 'room-full' };
  reclaimableMember(lobby: Lobby, nickname: string): LobbyMember | undefined;
  addBot(
    lobby: Lobby,
    nowMs: number,
    tierId?: BotTierId,
  ): { member: LobbyMember } | { error: 'room-full' | 'wrong-phase' };
  updateBotTier(
    lobby: Lobby,
    playerId: string,
    tierId: BotTierId,
    nowMs: number,
  ): boolean;
  removeBot(lobby: Lobby, playerId: string): boolean;
  leaveLobby(
    lobby: Lobby,
    playerId: string,
    nowMs: number,
    options?: { keepIfBots?: boolean; keepIfRunning?: boolean },
  ): { deleted: boolean; parked?: boolean; newHostId: string | null } | undefined;
  findLobby(code: string): Lobby | undefined;
  findMember(lobby: Lobby, playerId: string): LobbyMember | undefined;
  verifyResume(
    lobby: Lobby,
    playerId: string,
    resumeToken: string,
  ): LobbyMember | undefined;
  bindSocket(lobby: Lobby, member: LobbyMember, socketId: string, nowMs: number): void;
  lookupBySocket(socketId: string): { lobby: Lobby; member: LobbyMember } | undefined;
  unbindSocket(socketId: string, nowMs?: number): { lobby: Lobby; member: LobbyMember } | undefined;
  setReady(lobby: Lobby, member: LobbyMember, ready: boolean, nowMs: number): void;
  updateSettings(lobby: Lobby, settings: RoomSettings, nowMs: number): boolean;
  parkMember(lobby: Lobby, member: LobbyMember, nowMs: number): void;
  resetReadiness(lobby: Lobby, nowMs: number): void;
  touch(lobby: Lobby, nowMs: number): void;
  sweepIdle(nowMs: number, ttlMs?: number, botOnlyTtlMs?: number): string[];
  checkUsername(raw: string, clientToken?: string, nowMs?: number): UsernameCheckResult;
  claimUsername(
    raw: string,
    clientToken: string,
    previousName?: string,
    nowMs?: number,
  ): UsernameCheckResult;
  syncSessionHistory(lobby: Lobby, round?: number, winnerName?: string): void;
  listSessions(): SessionHistoryItem[];
  toSnapshot(lobby: Lobby): ClientSnapshot;
};

function generateRoomCode(): string {
  let code = '';
  while (code.length < ROOM_CODE_LENGTH) {
    const bytes = randomBytes(ROOM_CODE_LENGTH * 2);
    for (const byte of bytes) {
      if (code.length >= ROOM_CODE_LENGTH) break;
      if (byte < 248) {
        code += ROOM_CODE_ALPHABET[byte % ROOM_CODE_ALPHABET.length];
      }
    }
  }
  return code;
}

function generateId(prefix: string): string {
  return `${prefix}_${randomBytes(16).toString('hex')}`;
}

function generateResumeToken(): string {
  return randomBytes(RESUME_TOKEN_BYTES).toString('base64url');
}

export function sanitizeNickname(raw: string): string | null {
  const nickname = raw.trim();

  if (nickname.length < 1 || nickname.length > MAX_NICKNAME_LENGTH) {
    return null;
  }
  const hasControlChar = [...nickname].some((ch) => {
    const code = ch.charCodeAt(0);
    return code <= 0x1f || code === 0x7f;
  });
  if (hasControlChar || /[<>]/.test(nickname)) {
    return null;
  }
  if (/^bot\d+$/i.test(nickname)) {
    return null;
  }

  return nickname;
}

export function createRoomService(): RoomService {
  const lobbies = new Map<string, Lobby>();
  const socketToMember = new Map<string, { lobby: Lobby; member: LobbyMember }>();
  const history = new Map<string, SessionHistoryItem>();
  const claimedUsernames = new Map<
    string,
    { clientToken: string; displayName: string; updatedAtMs: number }
  >();
  let nextSessionSeq = 1;

  function hasConnectedHuman(lobby: Lobby): boolean {
    for (const candidate of lobby.members.values()) {
      if (!candidate.isBot && candidate.socketId !== null) {
        return true;
      }
    }
    return false;
  }

  function refreshHumanPresenceTimer(lobby: Lobby, nowMs: number): void {
    if (hasConnectedHuman(lobby)) {
      lobby.noConnectedHumansSinceMs = null;
    } else if (lobby.noConnectedHumansSinceMs === null) {
      lobby.noConnectedHumansSinceMs = nowMs;
    }
  }

  function syncHostFlags(lobby: Lobby): void {
    for (const candidate of lobby.members.values()) {
      candidate.isHost = candidate.id === lobby.hostId;
    }
  }

  function promoteConnectedHost(lobby: Lobby): string | null {
    const currentHost = lobby.members.get(lobby.hostId);
    if (currentHost && !currentHost.isBot && currentHost.socketId !== null) {
      return null;
    }
    const connectedHumans = [...lobby.members.values()]
      .filter((candidate) => !candidate.isBot && candidate.socketId !== null)
      .sort((a, b) => a.joinedAtMs - b.joinedAtMs || (a.id < b.id ? -1 : 1));
    if (connectedHumans.length === 0) {
      return null;
    }
    const nextHost = connectedHumans[0];
    lobby.hostId = nextHost.id;
    syncHostFlags(lobby);
    return nextHost.id;
  }

  function trimHistory(): void {
    if (history.size <= MAX_HISTORY_ENTRIES) return;
    const entries = [...history.values()].sort((a, b) => {
      if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
      return b.sessionSeq - a.sessionSeq;
    });
    const keep = new Set(entries.slice(0, MAX_HISTORY_ENTRIES).map((e) => e.roomCode));
    for (const code of history.keys()) {
      if (!keep.has(code)) {
        history.delete(code);
      }
    }
  }

  function syncSessionHistory(lobby: Lobby, round = 0, winnerName?: string): void {
    const members = [...lobby.members.values()];
    const humans = members.filter((m) => !m.isBot);
    const connectedHumans = humans.filter((m) => m.socketId !== null);
    const botCount = members.length - humans.length;
    const host = lobby.members.get(lobby.hostId) ?? humans[0] ?? members[0];
    const existing = history.get(lobby.code);

    const item: SessionHistoryItem = {
      roomCode: lobby.code,
      roomMode: lobby.mode,
      status: lobbies.has(lobby.code) && connectedHumans.length > 0 ? 'active' : 'over',
      phase: lobby.phase,
      playerCount: members.length,
      humanCount: humans.length,
      connectedHumanCount: connectedHumans.length,
      botCount,
      maxPlayers: lobby.settings.maxPlayers,
      minPlayersToStart: lobby.minPlayersToStart,
      round: round || existing?.round || 0,
      hostName: host?.nickname ?? existing?.hostName ?? 'Host',
      ...(winnerName ? { winnerName } : existing?.winnerName ? { winnerName: existing.winnerName } : {}),
      constraintSummary: summarizeRoomConstraints(lobby.settings),
      sessionSeq: lobby.sessionSeq,
    };

    history.set(lobby.code, item);
    trimHistory();
  }

  function markSessionOver(code: string): void {
    const existing = history.get(code);
    if (!existing) return;
    history.set(code, {
      ...existing,
      status: 'over',
      phase: 'ended',
      playerCount: 0,
      humanCount: 0,
      connectedHumanCount: 0,
      botCount: 0,
    });
  }

  function createLobby(
    nickname: string,
    socketId: string,
    nowMs: number,
    avatarId?: string,
    mode: RoomMode = 'private',
    soloDefault = false,
    avatarUrl?: string,
  ): { lobby: Lobby; member: LobbyMember } {
    let code = generateRoomCode();
    while (lobbies.has(code) || history.has(code)) {
      code = generateRoomCode();
    }

    const member: LobbyMember = {
      id: generateId('p'),
      nickname,
      ...(avatarId ? { avatarId } : {}),
      ...(avatarUrl ? { avatarUrl } : {}),
      lives: STARTING_LIVES,
      isBot: false,
      ready: false,
      isHost: true,
      resumeToken: generateResumeToken(),
      joinedAtMs: nowMs,
      socketId,
    };

    const lobby: Lobby = {
      code,
      mode,
      minPlayersToStart: mode === 'public' ? PUBLIC_MIN_PLAYERS_TO_START : MIN_PLAYERS_TO_START,
      sessionSeq: nextSessionSeq++,
      phase: 'lobby',
      members: new Map([[member.id, member]]),
      hostId: member.id,
      createdAtMs: nowMs,
      lastActivityAtMs: nowMs,
      noConnectedHumansSinceMs: null,
      reachedThreeHumansAtMs: null,
      settings: soloDefault
        ? {
            ...DEFAULT_ROOM_SETTINGS,
            maxPlayers: 1,
            allowLateJoin: false,
            timeoutDestination: 'stay',
          }
        : {
            ...DEFAULT_ROOM_SETTINGS,
            maxPlayers: MAX_PLAYERS_PER_ROOM,
            allowLateJoin: true,
          },
    };

    lobbies.set(code, lobby);
    socketToMember.set(socketId, { lobby, member });
    syncSessionHistory(lobby, 0);

    return { lobby, member };
  }

  function findOpenPublicLobby(): Lobby | undefined {
    const candidates: Lobby[] = [];
    for (const lobby of lobbies.values()) {
      if (lobby.mode !== 'public') continue;
      if (lobby.phase !== 'lobby' && lobby.phase !== 'countdown') continue;
      if (lobby.settings.maxPlayers < lobby.minPlayersToStart) continue;
      if (lobby.members.size >= lobby.settings.maxPlayers) continue;
      candidates.push(lobby);
    }
    if (candidates.length === 0) return undefined;
    // Prefer the public lobby closest to starting (most players already waiting)
    candidates.sort(
      (a, b) => b.members.size - a.members.size || a.createdAtMs - b.createdAtMs,
    );
    return candidates[0];
  }

  function reclaimableMember(lobby: Lobby, nickname: string): LobbyMember | undefined {
    const clean = nickname.trim().toLowerCase();
    for (const candidate of lobby.members.values()) {
      if (!candidate.isBot && candidate.socketId === null && candidate.nickname.trim().toLowerCase() === clean) {
        return candidate;
      }
    }
    return undefined;
  }

  function joinLobby(
    code: string,
    nickname: string,
    socketId: string,
    nowMs: number,
    avatarId?: string,
    avatarUrl?: string,
  ): { lobby: Lobby; member: LobbyMember; reclaimed: boolean } | { error: 'unknown-room' | 'room-full' } {
    const normalizedCode = code.trim().toUpperCase();
    const lobby = lobbies.get(normalizedCode);

    if (!lobby) {
      return { error: 'unknown-room' };
    }

    const reclaim = reclaimableMember(lobby, nickname);
    if (reclaim) {
      reclaim.nickname = nickname;
      if (avatarId) {
        reclaim.avatarId = avatarId;
      }
      if (avatarUrl) {
        reclaim.avatarUrl = avatarUrl;
      }
      reclaim.leftMatch = false;
      reclaim.socketId = socketId;
      const currentHost = lobby.members.get(lobby.hostId);
      if (!currentHost || currentHost.socketId === null) {
        lobby.hostId = reclaim.id;
        syncHostFlags(lobby);
      }
      lobby.lastActivityAtMs = nowMs;
      refreshHumanPresenceTimer(lobby, nowMs);
      socketToMember.set(socketId, { lobby, member: reclaim });
      syncSessionHistory(lobby);
      return { lobby, member: reclaim, reclaimed: true };
    }

    if (lobby.members.size >= lobby.settings.maxPlayers) {
      const canDisplaceBot =
        (lobby.phase === 'lobby' || lobby.phase === 'countdown') &&
        lobby.settings.maxPlayers >= 2;
      if (canDisplaceBot) {
        const newestBot = [...lobby.members.values()]
          .filter((m) => m.isBot)
          .sort((a, b) => b.joinedAtMs - a.joinedAtMs || (b.id < a.id ? -1 : 1))[0];
        if (newestBot) {
          lobby.members.delete(newestBot.id);
        }
      }
      if (lobby.members.size >= lobby.settings.maxPlayers) {
        return { error: 'room-full' };
      }
    }

    const member: LobbyMember = {
      id: generateId('p'),
      nickname,
      ...(avatarId ? { avatarId } : {}),
      ...(avatarUrl ? { avatarUrl } : {}),
      lives: lobby.settings.livesPerPlayer,
      isBot: false,
      ready: false,
      isHost: false,
      resumeToken: generateResumeToken(),
      joinedAtMs: nowMs,
      socketId,
    };

    const currentHost = lobby.members.get(lobby.hostId);
    if (!currentHost || currentHost.socketId === null) {
      lobby.hostId = member.id;
    }

    lobby.members.set(member.id, member);
    syncHostFlags(lobby);
    lobby.lastActivityAtMs = nowMs;
    refreshHumanPresenceTimer(lobby, nowMs);
    socketToMember.set(socketId, { lobby, member });
    syncSessionHistory(lobby);

    return { lobby, member, reclaimed: false };
  }

  function addBot(
    lobby: Lobby,
    nowMs: number,
    tierId?: BotTierId,
  ): { member: LobbyMember } | { error: 'room-full' | 'wrong-phase' } {
    if (lobby.phase !== 'lobby') {
      return { error: 'wrong-phase' };
    }
    if (lobby.members.size >= MAX_PLAYERS_PER_ROOM) {
      return { error: 'room-full' };
    }

    const taken = new Set([...lobby.members.values()].map((m) => m.nickname));
    const persona = pickGlobalBotPersona(taken, Math.random, tierId);
    const profile = getBotProfile(persona.tierId);

    const member: LobbyMember = {
      id: generateId('p'),
      nickname: persona.name,
      avatarId: persona.avatarId,
      lives: lobby.settings.livesPerPlayer,
      isBot: true,
      botTier: profile.tier.id,
      botGradeLabel: profile.tier.label,
      botLevel: profile.tier.level,
      botRating: profile.tier.rating,
      botCountry: persona.country,
      botPeakRound: persona.peakRound,
      botTargetMaxScore: persona.targetMaxScore,
      ready: true,
      isHost: false,
      resumeToken: generateResumeToken(),
      joinedAtMs: nowMs,
      socketId: null,
    };

    lobby.members.set(member.id, member);
    if (lobby.members.size > lobby.settings.maxPlayers) {
      lobby.settings.maxPlayers = Math.min(MAX_PLAYERS_PER_ROOM, lobby.members.size);
      if (lobby.settings.maxPlayers > 1 && lobby.settings.timeoutDestination === 'stay') {
        lobby.settings.timeoutDestination = 'next';
      }
    }
    lobby.lastActivityAtMs = nowMs;
    syncSessionHistory(lobby);
    return { member };
  }

  function updateBotTier(
    lobby: Lobby,
    playerId: string,
    tierId: BotTierId,
    nowMs: number,
  ): boolean {
    const member = lobby.members.get(playerId);
    if (!member || !member.isBot || lobby.phase !== 'lobby') {
      return false;
    }
    if (member.botTier === tierId) {
      return true;
    }
    // Every bot name is permanently tied to its rank in the 100-bot roster.
    // Changing rank swaps to an unused bot persona of the requested rank.
    const taken = new Set([...lobby.members.values()].filter((m) => m.id !== playerId).map((m) => m.nickname));
    const persona = pickGlobalBotPersona(taken, Math.random, tierId);
    const profile = getBotProfile(persona.tierId);
    member.nickname = persona.name;
    member.avatarId = persona.avatarId;
    member.botCountry = persona.country;
    member.botTier = profile.tier.id;
    member.botGradeLabel = profile.tier.label;
    member.botLevel = profile.tier.level;
    member.botRating = profile.tier.rating;
    member.botPeakRound = persona.peakRound;
    member.botTargetMaxScore = persona.targetMaxScore;
    lobby.lastActivityAtMs = nowMs;
    return true;
  }

  function removeBot(lobby: Lobby, playerId: string): boolean {
    const member = lobby.members.get(playerId);
    if (!member || !member.isBot || lobby.phase !== 'lobby') {
      return false;
    }
    lobby.members.delete(playerId);
    syncSessionHistory(lobby);
    return true;
  }

  function leaveLobby(
    lobby: Lobby,
    playerId: string,
    nowMs: number,
    options?: { keepIfBots?: boolean; keepIfRunning?: boolean },
  ): { deleted: boolean; parked?: boolean; newHostId: string | null } | undefined {
    const member = lobby.members.get(playerId);

    if (!member) {
      return undefined;
    }

    const members = [...lobby.members.values()];
    const hasBots = members.some((candidate) => candidate.isBot);
    const otherConnectedHumans = members.filter(
      (candidate) => !candidate.isBot && candidate.id !== playerId && candidate.socketId !== null,
    );
    const preservePausedSeat =
      otherConnectedHumans.length === 0 &&
      ((options?.keepIfBots && hasBots) ||
        (options?.keepIfRunning && lobby.phase === 'running'));

    if (preservePausedSeat) {
      if (member.socketId) {
        socketToMember.delete(member.socketId);
        member.socketId = null;
      }
      member.ready = false;
      member.leftMatch = true;
      lobby.lastActivityAtMs = nowMs;
      refreshHumanPresenceTimer(lobby, nowMs);
      syncSessionHistory(lobby);
      return { deleted: false, parked: true, newHostId: null };
    }

    if (lobby.phase === 'running' && options?.keepIfBots && otherConnectedHumans.length > 0) {
      if (member.socketId) {
        socketToMember.delete(member.socketId);
        member.socketId = null;
      }
      member.ready = false;
      member.leftMatch = true;
      lobby.lastActivityAtMs = nowMs;

      let newHostId: string | null = null;
      if (lobby.hostId === playerId) {
        otherConnectedHumans.sort((a, b) => a.joinedAtMs - b.joinedAtMs || (a.id < b.id ? -1 : 1));
        newHostId = otherConnectedHumans[0].id;
        lobby.hostId = newHostId;
        syncHostFlags(lobby);
      }
      refreshHumanPresenceTimer(lobby, nowMs);
      syncSessionHistory(lobby);
      return { deleted: false, parked: true, newHostId };
    }

    lobby.members.delete(playerId);
    lobby.lastActivityAtMs = nowMs;

    if (member.socketId) {
      socketToMember.delete(member.socketId);
    }

    const humans = [...lobby.members.values()].filter((candidate) => !candidate.isBot);
    const connectedHumans = humans.filter((candidate) => candidate.socketId !== null);
    if (connectedHumans.length === 0) {
      if (options?.keepIfBots && hasBots) {
        refreshHumanPresenceTimer(lobby, nowMs);
        syncSessionHistory(lobby);
        return { deleted: false, parked: true, newHostId: null };
      }
      for (const remaining of lobby.members.values()) {
        if (remaining.socketId) {
          socketToMember.delete(remaining.socketId);
        }
      }
      lobbies.delete(lobby.code);
      markSessionOver(lobby.code);
      return { deleted: true, newHostId: null };
    }

    if (lobby.hostId !== playerId) {
      refreshHumanPresenceTimer(lobby, nowMs);
      syncSessionHistory(lobby);
      return { deleted: false, newHostId: null };
    }

    connectedHumans.sort((a, b) => a.joinedAtMs - b.joinedAtMs || (a.id < b.id ? -1 : 1));
    const newHostId = connectedHumans[0].id;
    lobby.hostId = newHostId;
    syncHostFlags(lobby);
    refreshHumanPresenceTimer(lobby, nowMs);
    syncSessionHistory(lobby);
    return { deleted: false, newHostId };
  }

  function findLobby(code: string): Lobby | undefined {
    return lobbies.get(code.trim().toUpperCase());
  }

  function findMember(lobby: Lobby, playerId: string): LobbyMember | undefined {
    return lobby.members.get(playerId);
  }

  function verifyResume(
    lobby: Lobby,
    playerId: string,
    resumeToken: string,
  ): LobbyMember | undefined {
    const member = lobby.members.get(playerId);

    if (!member) {
      return undefined;
    }

    const expected = member.resumeToken;
    if (expected.length !== resumeToken.length) {
      return undefined;
    }

    let diff = 0;
    for (let i = 0; i < expected.length; i += 1) {
      diff |= expected.charCodeAt(i) ^ resumeToken.charCodeAt(i);
    }

    return diff === 0 ? member : undefined;
  }

  function bindSocket(
    lobby: Lobby,
    member: LobbyMember,
    socketId: string,
    nowMs: number,
  ): void {
    if (member.socketId && member.socketId !== socketId) {
      socketToMember.delete(member.socketId);
    }
    member.socketId = socketId;
    socketToMember.set(socketId, { lobby, member });
    syncHostFlags(lobby);
    lobby.lastActivityAtMs = nowMs;
    refreshHumanPresenceTimer(lobby, nowMs);
  }

  function lookupBySocket(
    socketId: string,
  ): { lobby: Lobby; member: LobbyMember } | undefined {
    return socketToMember.get(socketId);
  }

  function unbindSocket(
    socketId: string,
    nowMs: number = Date.now(),
  ): { lobby: Lobby; member: LobbyMember } | undefined {
    const binding = socketToMember.get(socketId);

    if (!binding) {
      return undefined;
    }

    socketToMember.delete(socketId);
    if (binding.member.socketId === socketId) {
      binding.member.socketId = null;
    }
    promoteConnectedHost(binding.lobby);
    refreshHumanPresenceTimer(binding.lobby, nowMs);

    return binding;
  }

  function setReady(lobby: Lobby, member: LobbyMember, ready: boolean, nowMs: number): void {
    member.ready = ready;
    if (ready) {
      member.leftMatch = false;
    }
    lobby.lastActivityAtMs = nowMs;
  }

  function updateSettings(lobby: Lobby, settings: RoomSettings, nowMs: number): boolean {
    if (settings.maxPlayers < lobby.members.size) {
      return false;
    }
    if (lobby.mode === 'public' && settings.maxPlayers < lobby.minPlayersToStart) {
      return false;
    }
    lobby.settings = { ...settings };
    for (const member of lobby.members.values()) {
      member.lives = settings.livesPerPlayer;
    }
    lobby.lastActivityAtMs = nowMs;
    syncSessionHistory(lobby);
    return true;
  }

  function parkMember(lobby: Lobby, member: LobbyMember, nowMs: number): void {
    member.ready = false;
    member.leftMatch = true;
    lobby.lastActivityAtMs = nowMs;
  }

  function resetReadiness(lobby: Lobby, nowMs: number): void {
    for (const member of lobby.members.values()) {
      member.ready = member.isBot;
      member.leftMatch = false;
    }
    lobby.lastActivityAtMs = nowMs;
  }

  function touch(lobby: Lobby, nowMs: number): void {
    lobby.lastActivityAtMs = nowMs;
  }

  function sweepIdle(
    nowMs: number,
    ttlMs: number = IDLE_ROOM_TTL_MS,
    botOnlyTtlMs: number = BOT_ONLY_ROOM_TTL_MS,
  ): string[] {
    const removedCodes: string[] = [];

    for (const [code, lobby] of lobbies) {
      const idleExpired = nowMs - lobby.lastActivityAtMs >= ttlMs;
      const botOnlyExpired =
        lobby.noConnectedHumansSinceMs !== null &&
        nowMs - lobby.noConnectedHumansSinceMs >= botOnlyTtlMs;
      const noMembersAtAll = lobby.members.size === 0;

      if (idleExpired || botOnlyExpired || noMembersAtAll) {
        for (const member of lobby.members.values()) {
          if (member.socketId) {
            socketToMember.delete(member.socketId);
          }
        }
        lobbies.delete(code);
        markSessionOver(code);
        removedCodes.push(code);
      }
    }

    for (const [nameLower, claim] of claimedUsernames) {
      if (nowMs - claim.updatedAtMs >= USERNAME_CLAIM_TTL_MS) {
        claimedUsernames.delete(nameLower);
      }
    }

    return removedCodes;
  }

  function pruneExpiredClaims(nowMs: number): void {
    for (const [nameLower, claim] of claimedUsernames) {
      if (nowMs - claim.updatedAtMs >= USERNAME_CLAIM_TTL_MS) {
        claimedUsernames.delete(nameLower);
      }
    }
  }

  function checkUsername(
    raw: string,
    clientToken?: string,
    nowMs: number = Date.now(),
  ): UsernameCheckResult {
    const clean = sanitizeNickname(raw);
    if (!clean || clean.length < 2) {
      return { valid: false, available: false, reason: 'invalid' };
    }
    pruneExpiredClaims(nowMs);
    const normalized = clean.toLowerCase();
    const existingClaim = claimedUsernames.get(normalized);
    if (existingClaim) {
      if (clientToken && existingClaim.clientToken === clientToken) {
        return { valid: true, available: true, normalized, displayName: clean };
      }
      return { valid: false, available: false, reason: 'taken' };
    }

    for (const lobby of lobbies.values()) {
      for (const member of lobby.members.values()) {
        if (!member.isBot && member.nickname.trim().toLowerCase() === normalized) {
          return { valid: false, available: false, reason: 'taken' };
        }
      }
    }

    return { valid: true, available: true, normalized, displayName: clean };
  }

  function claimUsername(
    raw: string,
    clientToken: string,
    previousName?: string,
    nowMs: number = Date.now(),
  ): UsernameCheckResult {
    const safeToken = clientToken.trim().slice(0, 128);
    if (!safeToken) {
      return { valid: false, available: false, reason: 'invalid' };
    }
    const status = checkUsername(raw, safeToken, nowMs);
    if (!status.available) {
      return status;
    }

    if (previousName) {
      const prevClean = sanitizeNickname(previousName);
      if (prevClean) {
        const prevLower = prevClean.toLowerCase();
        if (prevLower !== status.normalized) {
          const prevClaim = claimedUsernames.get(prevLower);
          if (prevClaim && prevClaim.clientToken === safeToken) {
            claimedUsernames.delete(prevLower);
          }
        }
      }
    }

    // Release any other previous name held by this clientToken so each user holds at most one active handle
    for (const [key, claim] of claimedUsernames) {
      if (claim.clientToken === safeToken && key !== status.normalized) {
        claimedUsernames.delete(key);
      }
    }

    claimedUsernames.set(status.normalized, {
      clientToken: safeToken,
      displayName: status.displayName,
      updatedAtMs: nowMs,
    });

    return status;
  }

  function listSessions(): SessionHistoryItem[] {
    return [...history.values()]
      .filter((item) => !(item.connectedHumanCount <= 0 && item.botCount > 0))
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
        return b.sessionSeq - a.sessionSeq;
      });
  }

  function toSnapshot(lobby: Lobby): ClientSnapshot {
    const disguiseBots = lobby.mode === 'public';
    const players: ClientPlayer[] = [...lobby.members.values()]
      .sort((a, b) => a.joinedAtMs - b.joinedAtMs || (a.id < b.id ? -1 : 1))
      .map((member) => ({
        id: member.id,
        nickname: member.nickname,
        ...(member.avatarId ? { avatarId: member.avatarId } : {}),
        ...(member.avatarUrl ? { avatarUrl: member.avatarUrl } : {}),
        lives: member.lives,
        score: 0,
        isBot: disguiseBots ? false : member.isBot,
        ...(!disguiseBots && member.botTier ? { botTier: member.botTier } : {}),
        ...(!disguiseBots && member.botGradeLabel ? { botGradeLabel: member.botGradeLabel } : {}),
        ...(!disguiseBots && member.botLevel !== undefined ? { botLevel: member.botLevel } : {}),
        ...(!disguiseBots && member.botRating !== undefined ? { botRating: member.botRating } : {}),
        ...(!disguiseBots && member.botCountry ? { botCountry: member.botCountry } : {}),
        connected: member.isBot ? true : member.socketId !== null,
        ready: member.ready,
        isHost: lobby.mode === 'public' ? false : member.id === lobby.hostId,
        ...(member.leftMatch ? { leftMatch: true } : {}),
      }));

    return {
      roomCode: lobby.code,
      roomMode: lobby.mode,
      minPlayersToStart: lobby.minPlayersToStart,
      phase: lobby.phase,
      players,
      holderId: null,
      currentSyllable: null,
      fuseDurationMs: null,
      settings: { ...lobby.settings },
      round: 0,
      countdownDurationMs: null,
      activeConstraintHint: null,
      minWordLengthActive: lobby.settings.minWordLength,
    };
  }

  return {
    createLobby,
    findOpenPublicLobby,
    joinLobby,
    reclaimableMember,
    addBot,
    updateBotTier,
    removeBot,
    leaveLobby,
    findLobby,
    findMember,
    verifyResume,
    bindSocket,
    lookupBySocket,
    unbindSocket,
    setReady,
    updateSettings,
    parkMember,
    resetReadiness,
    touch,
    sweepIdle,
    checkUsername,
    claimUsername,
    syncSessionHistory,
    listSessions,
    toSnapshot,
  };
}
