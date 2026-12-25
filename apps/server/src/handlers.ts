import type { Server, Socket } from 'socket.io';
import {
  PROTOCOL_VERSION,
  parseClientMessage,
  type ClientMessage,
  type ErrorCode,
  type ServerMessage,
} from '@fuseword/protocol';
import {
  BOT_ONLY_ROOM_TTL_MS,
  IDLE_ROOM_TTL_MS,
  MAX_PLAYERS_PER_ROOM,
  createRoomService,
  sanitizeNickname,
  type Lobby,
  type RoomService,
} from './rooms.js';
import { createGameSyllableSource, resolveSyllablesForMatch } from './dictionary.js';
import { createTokenBucket, tryConsume, type TokenBucket } from './rateLimit.js';
import {
  createMatchService,
  type CancelTimer,
  type MatchService,
  type MatchServiceOptions,
  type ScheduleTimer,
  type TimerHandle,
} from './matches.js';

export const MESSAGE_EVENT = 'message';

export const SESSION_WATCHERS_ROOM = 'session-watchers';
export const SESSION_HISTORY_THROTTLE_MS = 2000;

const MESSAGE_BUCKET_CAPACITY = 60;
const MESSAGE_BUCKET_REFILL_PER_SECOND = 10;
const JOIN_BUCKET_CAPACITY = 10;
const JOIN_BUCKET_REFILL_PER_SECOND = 1;

export type LobbyHandlers = {
  attach: (io: Server) => void;
  service: RoomService;
  handleDisconnect: (socketId: string) => { roomCode: string; playerId: string } | undefined;
  bindingFor: (socketId: string) => { roomCode: string; playerId: string } | undefined;
  matchFor: (roomCode: string) => MatchService | undefined;
  disposeMatch: (roomCode: string) => void;
  disposeAllMatches: () => void;
  sweepIdleRooms: (nowMs?: number, ttlMs?: number) => number;
  stopIdleSweep: () => void;
};

function errorMessage(code: ErrorCode): ServerMessage {
  return { v: PROTOCOL_VERSION, type: 'error', code };
}

export const IDLE_SWEEP_INTERVAL_MS = 5_000;
export const READY_COUNTDOWN_MS = 5_000;
export const MATCHMAKING_BOT_INTERVAL_MS = 60 * 1000;
export const MATCHMAKING_THREE_PLAYER_WAIT_MS = 3 * 60 * 1000;

type StealthFillPlan = {
  mode: 'bot-interval' | 'three-wait';
  handle: TimerHandle | null;
};

export type LobbyHandlerOptions = Omit<
  MatchServiceOptions,
  'dictionary' | 'nextSyllable' | 'onExplosion' | 'onForfeit' | 'onBotWordAccepted'
> & {
  dictionary: ReadonlySet<string>;
  nextSyllable: () => string;
  countdownMs?: number;
  idleSweepIntervalMs?: number;
  idleRoomTtlMs?: number;
  botOnlyRoomTtlMs?: number;
};

export function createLobbyHandlers(
  matchOptions?: LobbyHandlerOptions,
): LobbyHandlers {
  const service = createRoomService();
  const messageBuckets = new Map<string, TokenBucket>();
  const joinBuckets = new Map<string, TokenBucket>();
  const matches = new Map<string, MatchService>();
  let ioRef: Server | undefined;
  let sweepTimer: ReturnType<typeof setInterval> | null = null;
  const sweepIntervalMs = matchOptions?.idleSweepIntervalMs ?? IDLE_SWEEP_INTERVAL_MS;
  const idleTtlMs = matchOptions?.idleRoomTtlMs ?? IDLE_ROOM_TTL_MS;
  const botOnlyTtlMs = matchOptions?.botOnlyRoomTtlMs ?? BOT_ONLY_ROOM_TTL_MS;
  const countdowns = new Map<string, TimerHandle>();
  const fillPlans = new Map<string, StealthFillPlan>();
  const publicReadyToStart = new Set<string>();
  const countdownMs = matchOptions?.countdownMs ?? READY_COUNTDOWN_MS;
  const randomFn = matchOptions?.random ?? Math.random;
  const scheduleCountdown: ScheduleTimer =
    matchOptions?.scheduleTimer ?? ((callback, delayMs) => setTimeout(callback, delayMs));
  const cancelCountdown: CancelTimer =
    matchOptions?.cancelTimer ??
    ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));

  function bucketFor(
    map: Map<string, TokenBucket>,
    key: string,
    capacity: number,
    refillPerSecond: number,
  ): TokenBucket {
    let bucket = map.get(key);

    if (!bucket) {
      bucket = createTokenBucket(capacity, refillPerSecond, Date.now());
      map.set(key, bucket);
    }

    return bucket;
  }

  function snapshotFor(lobby: Lobby) {
    const snap = matches.get(lobby.code)?.toSnapshot(lobby) ?? service.toSnapshot(lobby);
    if (lobby.phase === 'countdown' || (lobby.phase === 'ended' && countdowns.has(lobby.code))) {
      snap.countdownDurationMs = countdownMs;
    }
    if (lobby.mode === 'public' && lobby.phase === 'lobby') {
      snap.searchElapsedMs = Math.max(0, Date.now() - lobby.createdAtMs);
    }
    return snap;
  }

  let sessionHistoryThrottleTimer: ReturnType<typeof setTimeout> | null = null;
  let sessionHistoryPending = false;

  function sendSessionHistory(socket: Socket): void {
    socket.emit(MESSAGE_EVENT, {
      v: PROTOCOL_VERSION,
      type: 'session-history',
      sessions: service.listSessions(),
    } satisfies ServerMessage);
  }

  function emitSessionHistoryToWatchers(): void {
    if (!ioRef) return;
    ioRef.to(SESSION_WATCHERS_ROOM).emit(MESSAGE_EVENT, {
      v: PROTOCOL_VERSION,
      type: 'session-history',
      sessions: service.listSessions(),
    } satisfies ServerMessage);
  }

  function broadcastSessionHistory(): void {
    if (!ioRef) return;
    if (sessionHistoryThrottleTimer !== null) {
      sessionHistoryPending = true;
      return;
    }
    emitSessionHistoryToWatchers();
    sessionHistoryThrottleTimer = setTimeout(() => {
      sessionHistoryThrottleTimer = null;
      if (sessionHistoryPending) {
        sessionHistoryPending = false;
        emitSessionHistoryToWatchers();
      }
    }, SESSION_HISTORY_THROTTLE_MS);
    sessionHistoryThrottleTimer.unref?.();
  }

  function syncHistoryFromLobby(lobby: Lobby): void {
    const snap = snapshotFor(lobby);
    let winnerName: string | undefined;
    if (lobby.phase === 'ended' && snap.players.length > 0) {
      const ordered = [...snap.players].sort((a, b) => {
        const aAlive = a.lives > 0 ? 1 : 0;
        const bAlive = b.lives > 0 ? 1 : 0;
        if (aAlive !== bAlive) return bAlive - aAlive;
        if (b.score !== a.score) return b.score - a.score;
        return b.lives - a.lives;
      });
      winnerName = ordered[0]?.nickname;
    }
    service.syncSessionHistory(lobby, snap.round, winnerName);
  }

  function broadcastRoomState(roomCode: string, alsoBroadcastHistory = false): void {
    const lobby = service.findLobby(roomCode);

    if (!lobby || !ioRef) {
      return;
    }

    syncHistoryFromLobby(lobby);

    ioRef.to(roomCode).emit(MESSAGE_EVENT, {
      v: PROTOCOL_VERSION,
      type: 'room-state',
      snapshot: snapshotFor(lobby),
    } satisfies ServerMessage);

    if (alsoBroadcastHistory) {
      broadcastSessionHistory();
    }
  }

  function broadcastExplosion(roomCode: string, outcome: {
    holderId: string;
    livesLeft: number;
    eliminated: boolean;
    nextHolderId: string | null;
  }): void {
    const lobby = service.findLobby(roomCode);
    if (!lobby || !ioRef) return;
    const match = matches.get(roomCode);
    ioRef.to(roomCode).emit(MESSAGE_EVENT, {
      v: PROTOCOL_VERSION,
      type: 'explosion',
      holderId: outcome.holderId,
      livesLeft: outcome.livesLeft,
      eliminated: outcome.eliminated,
      nextHolderId: outcome.nextHolderId,
      currentSyllable: match?.toSnapshot(lobby).currentSyllable ?? null,
    } satisfies ServerMessage);
    broadcastRoomState(roomCode, lobby.phase === 'ended');
  }

  function broadcastForfeit(roomCode: string, playerId: string, nextHolderId: string | null): void {
    const lobby = service.findLobby(roomCode);
    if (!lobby || !ioRef) return;
    const match = matches.get(roomCode);
    ioRef.to(roomCode).emit(MESSAGE_EVENT, {
      v: PROTOCOL_VERSION,
      type: 'explosion',
      holderId: playerId,
      livesLeft: 0,
      eliminated: true,
      nextHolderId,
      currentSyllable: match?.toSnapshot(lobby).currentSyllable ?? null,
      forfeited: true,
    } satisfies ServerMessage);
    broadcastRoomState(roomCode, lobby.phase === 'ended');
  }

  function broadcastBotAccepted(
    roomCode: string,
    outcome: {
      holderId: string;
      nextHolderId: string;
      word: string;
      pointsAwarded: number;
      turnMs: number;
      scoreTags: string[];
      lifeRegained: number;
    },
  ): void {
    const lobby = service.findLobby(roomCode);
    if (!lobby || !ioRef) return;
    const match = matches.get(roomCode);
    ioRef.to(roomCode).emit(MESSAGE_EVENT, {
      v: PROTOCOL_VERSION,
      type: 'word-accepted',
      word: outcome.word,
      fromPlayerId: outcome.holderId,
      toPlayerId: outcome.nextHolderId,
      currentSyllable: match?.toSnapshot(lobby).currentSyllable ?? null,
      pointsAwarded: outcome.pointsAwarded,
      turnMs: outcome.turnMs,
      scoreTags: outcome.scoreTags,
      ...(outcome.lifeRegained > 0 ? { lifeRegained: outcome.lifeRegained } : {}),
    } satisfies ServerMessage);
    broadcastRoomState(roomCode);
  }

  function broadcastPassed(roomCode: string, fromPlayerId: string, toPlayerId: string): void {
    const lobby = service.findLobby(roomCode);
    if (!lobby || !ioRef) return;
    const match = matches.get(roomCode);
    ioRef.to(roomCode).emit(MESSAGE_EVENT, {
      v: PROTOCOL_VERSION,
      type: 'word-passed',
      fromPlayerId,
      toPlayerId,
      currentSyllable: match?.toSnapshot(lobby).currentSyllable ?? null,
    } satisfies ServerMessage);
    broadcastRoomState(roomCode);
  }

  function broadcastPresence(roomCode: string, playerId: string, connected: boolean): void {
    if (!ioRef) return;
    ioRef.to(roomCode).emit(MESSAGE_EVENT, {
      v: PROTOCOL_VERSION,
      type: 'player-presence',
      playerId,
      connected,
    } satisfies ServerMessage);
  }

  function sendWelcome(socket: Socket, roomCode: string, playerId: string, resumeToken: string): void {
    socket.emit(MESSAGE_EVENT, {
      v: PROTOCOL_VERSION,
      type: 'welcome',
      roomCode,
      playerId,
      resumeToken,
    } satisfies ServerMessage);
  }

  function sendCurrentState(socket: Socket, roomCode: string): void {
    const lobby = service.findLobby(roomCode);

    if (!lobby) {
      return;
    }

    socket.emit(MESSAGE_EVENT, {
      v: PROTOCOL_VERSION,
      type: 'room-state',
      snapshot: snapshotFor(lobby),
    } satisfies ServerMessage);
  }

  function countHumans(lobby: Lobby): number {
    let humans = 0;
    for (const member of lobby.members.values()) {
      if (!member.isBot) humans += 1;
    }
    return humans;
  }

  function readyToStart(lobby: Lobby): boolean {
    if (lobby.mode === 'public') {
      if (lobby.phase !== 'lobby' && lobby.phase !== 'countdown' && lobby.phase !== 'ended') {
        return false;
      }
      if (lobby.members.size >= lobby.settings.maxPlayers) {
        return true;
      }
      return publicReadyToStart.has(lobby.code);
    }
    if (lobby.members.size < lobby.minPlayersToStart) {
      return false;
    }
    return [...lobby.members.values()].every((member) => member.ready);
  }

  function clearCountdown(roomCode: string): void {
    const handle = countdowns.get(roomCode);
    if (handle !== undefined) {
      cancelCountdown(handle);
      countdowns.delete(roomCode);
    }
  }

  function clearFillPlan(roomCode: string): void {
    const plan = fillPlans.get(roomCode);
    if (!plan) return;
    if (plan.handle !== null) {
      cancelCountdown(plan.handle);
      plan.handle = null;
    }
    fillPlans.delete(roomCode);
  }

  function finishPublicWaitAndStart(lobby: Lobby, nowMs: number): void {
    const openSlots = Math.max(0, lobby.settings.maxPlayers - lobby.members.size);
    const botsToAdd = openSlots > 0 ? Math.floor(randomFn() * (openSlots + 1)) : 0;
    for (let i = 0; i < botsToAdd; i += 1) {
      if ('error' in service.addBot(lobby, nowMs)) break;
    }
    publicReadyToStart.add(lobby.code);
    clearFillPlan(lobby.code);
    for (const m of lobby.members.values()) {
      m.ready = true;
    }
    evaluateCountdown(lobby);
    broadcastRoomState(lobby.code, true);
  }

  function ensureStealthFillPlan(lobby: Lobby, nowMs: number): void {
    if (!matchOptions || lobby.mode !== 'public' || lobby.phase !== 'lobby') {
      clearFillPlan(lobby.code);
      return;
    }

    if (lobby.members.size >= lobby.settings.maxPlayers) {
      clearFillPlan(lobby.code);
      evaluateCountdown(lobby);
      return;
    }

    const humanCount = countHumans(lobby);
    const existing = fillPlans.get(lobby.code);

    if (humanCount >= 3) {
      if (lobby.reachedThreeHumansAtMs === null) {
        lobby.reachedThreeHumansAtMs = nowMs;
      }
      const elapsedSinceThree = Math.max(0, nowMs - lobby.reachedThreeHumansAtMs);
      if (elapsedSinceThree >= MATCHMAKING_THREE_PLAYER_WAIT_MS) {
        finishPublicWaitAndStart(lobby, nowMs);
        return;
      }
      if (existing?.mode === 'three-wait' && existing.handle !== null) {
        return;
      }
      clearFillPlan(lobby.code);
      const plan: StealthFillPlan = { mode: 'three-wait', handle: null };
      fillPlans.set(lobby.code, plan);
      const delayMs = Math.max(100, MATCHMAKING_THREE_PLAYER_WAIT_MS - elapsedSinceThree);
      plan.handle = scheduleCountdown(() => {
        onStealthFillTick(lobby.code);
      }, delayMs);
      return;
    }

    // Less than 3 real players: reset 3-player wait timer and add 1 bot every minute.
    lobby.reachedThreeHumansAtMs = null;
    publicReadyToStart.delete(lobby.code);

    if (existing?.mode === 'bot-interval' && existing.handle !== null) {
      return;
    }
    clearFillPlan(lobby.code);
    const plan: StealthFillPlan = { mode: 'bot-interval', handle: null };
    fillPlans.set(lobby.code, plan);
    plan.handle = scheduleCountdown(() => {
      onStealthFillTick(lobby.code);
    }, MATCHMAKING_BOT_INTERVAL_MS);
  }

  function onStealthFillTick(roomCode: string): void {
    const plan = fillPlans.get(roomCode);
    if (plan) {
      plan.handle = null;
    }

    const lobby = service.findLobby(roomCode);
    if (!lobby || lobby.mode !== 'public' || lobby.phase !== 'lobby') {
      clearFillPlan(roomCode);
      return;
    }

    const nowMs = Date.now();
    if (lobby.members.size >= lobby.settings.maxPlayers) {
      clearFillPlan(roomCode);
      evaluateCountdown(lobby);
      broadcastRoomState(roomCode, true);
      return;
    }

    const humanCount = countHumans(lobby);
    if (humanCount >= 3) {
      if (lobby.reachedThreeHumansAtMs === null) {
        lobby.reachedThreeHumansAtMs = nowMs;
      }
      const elapsedSinceThree = Math.max(0, nowMs - lobby.reachedThreeHumansAtMs);
      if (elapsedSinceThree >= MATCHMAKING_THREE_PLAYER_WAIT_MS) {
        finishPublicWaitAndStart(lobby, nowMs);
        return;
      }
      ensureStealthFillPlan(lobby, nowMs);
      return;
    }

    // Fewer than 3 real players: add 1 bot every 1 minute.
    lobby.reachedThreeHumansAtMs = null;
    service.addBot(lobby, nowMs);
    broadcastRoomState(roomCode, true);

    if (lobby.members.size >= lobby.settings.maxPlayers) {
      clearFillPlan(roomCode);
      evaluateCountdown(lobby);
      broadcastRoomState(roomCode, true);
      return;
    }

    ensureStealthFillPlan(lobby, nowMs);
  }

  function evaluateCountdown(lobby: Lobby): void {
    if (!matchOptions) return;

    if (lobby.phase === 'countdown') {
      if (!readyToStart(lobby)) {
        clearCountdown(lobby.code);
        lobby.phase = 'lobby';
        if (lobby.mode === 'public') {
          ensureStealthFillPlan(lobby, Date.now());
        }
      }
      return;
    }

    if (lobby.phase === 'ended') {
      if (countdowns.has(lobby.code)) {
        if (!readyToStart(lobby)) {
          clearCountdown(lobby.code);
        }
        return;
      }
      if (!readyToStart(lobby)) return;

      const handle = scheduleCountdown(() => {
        countdowns.delete(lobby.code);
        fireCountdown(lobby.code);
      }, countdownMs);
      countdowns.set(lobby.code, handle);
      return;
    }

    if (lobby.phase !== 'lobby') return;

    if (lobby.mode === 'public') {
      if (!readyToStart(lobby)) {
        ensureStealthFillPlan(lobby, Date.now());
        return;
      }
      clearFillPlan(lobby.code);
      for (const m of lobby.members.values()) {
        m.ready = true;
      }
    } else if (!readyToStart(lobby)) {
      return;
    }

    lobby.phase = 'countdown';
    const handle = scheduleCountdown(() => {
      countdowns.delete(lobby.code);
      fireCountdown(lobby.code);
    }, countdownMs);
    countdowns.set(lobby.code, handle);
  }

  function startMatchForLobby(lobby: Lobby, nowMs: number): boolean {
    if (!matchOptions || matches.has(lobby.code)) return false;
    clearFillPlan(lobby.code);

    const useDifficultyPool = matchOptions.dictionary.size > 500;
    const matchDifficulty = lobby.settings.difficulty ?? 'standard';
    const nextSyllable = useDifficultyPool
      ? createGameSyllableSource(
          resolveSyllablesForMatch(matchDifficulty, lobby.settings.syllableDifficulty),
          matchOptions.random ?? Math.random,
        )
      : matchOptions.nextSyllable;

    const effectiveFuseSpeed =
      matchDifficulty === 'random' && lobby.settings.fuseSpeed === 'standard'
        ? 'random'
        : lobby.settings.fuseSpeed;

    const match = createMatchService(lobby, {
      ...matchOptions,
      nextSyllable,
      startingLives: lobby.settings.livesPerPlayer,
      maxRounds: lobby.settings.maxRounds,
      matchTimeMs: lobby.settings.matchTimeMs,
      timeoutDestination: lobby.settings.timeoutDestination,
      minWordLength: lobby.settings.minWordLength,
      wordLengthMode: lobby.settings.wordLengthMode,
      fuseSpeed: effectiveFuseSpeed,
      wordConstraint: lobby.settings.wordConstraint,
      lifeRegainMode: lobby.settings.lifeRegainMode,
      wrongWordPenalty: lobby.settings.wrongWordPenalty,
      onExplosion: (outcome) => broadcastExplosion(lobby.code, outcome),
      onForfeit: (playerId, nextHolderId) =>
        broadcastForfeit(lobby.code, playerId, nextHolderId),
      onBotWordAccepted: (outcome) => broadcastBotAccepted(lobby.code, outcome),
      onPassed: (fromPlayerId, toPlayerId) => broadcastPassed(lobby.code, fromPlayerId, toPlayerId),
      onMatchEnded: () => broadcastRoomState(lobby.code, true),
    });
    matches.set(lobby.code, match);
    match.startMatch(nowMs);
    return true;
  }

  function fireCountdown(roomCode: string): void {
    const lobby = service.findLobby(roomCode);
    if (!lobby || (lobby.phase !== 'countdown' && lobby.phase !== 'ended')) return;

    if (lobby.phase === 'ended') {
      if (!readyToStart(lobby)) {
        broadcastRoomState(roomCode, true);
        return;
      }
      disposeMatch(lobby.code);
      if (!startMatchForLobby(lobby, Date.now())) {
        service.resetReadiness(lobby, Date.now());
        lobby.phase = 'lobby';
      }
      broadcastRoomState(roomCode, true);
      return;
    }

    if (!readyToStart(lobby) || !startMatchForLobby(lobby, Date.now())) {
      lobby.phase = 'lobby';
    }
    broadcastRoomState(roomCode, true);
  }

  function detachSocketFromRoom(
    socket: Socket,
    nowMs: number,
    detachOptions?: { keepIfBots?: boolean; keepIfRunning?: boolean },
  ): void {
    const existing = service.lookupBySocket(socket.id);
    if (!existing) return;
    const { lobby, member } = existing;
    socket.leave(lobby.code);

    const members = [...lobby.members.values()];
    const hasBots = members.some((candidate) => candidate.isBot);
    const otherConnectedHumans = members.filter(
      (candidate) => !candidate.isBot && candidate.id !== member.id && candidate.socketId !== null,
    );
    const preservePausedRoom = Boolean(
      otherConnectedHumans.length === 0 &&
        ((detachOptions?.keepIfBots && hasBots) ||
          (detachOptions?.keepIfRunning && lobby.phase === 'running')),
    );

    if (preservePausedRoom) {
      matches.get(lobby.code)?.suspendForRejoin(member.id, nowMs);
      service.unbindSocket(socket.id, nowMs);
      service.leaveLobby(lobby, member.id, nowMs, detachOptions);
      evaluateCountdown(lobby);
      broadcastSessionHistory();
      return;
    }

    if (otherConnectedHumans.length === 0 && !hasBots) {
      disposeMatch(lobby.code);
      service.unbindSocket(socket.id, nowMs);
      const outcome = service.leaveLobby(lobby, member.id, nowMs, detachOptions);
      if (outcome && !outcome.deleted) {
        evaluateCountdown(lobby);
        broadcastRoomState(lobby.code, true);
      } else {
        broadcastSessionHistory();
      }
      return;
    }

    service.unbindSocket(socket.id, nowMs);
    matches.get(lobby.code)?.forfeitNow(member.id, nowMs);
    const outcome = service.leaveLobby(lobby, member.id, nowMs, detachOptions);
    if (outcome?.deleted) {
      disposeMatch(lobby.code);
      broadcastSessionHistory();
      return;
    }
    if (outcome) {
      evaluateCountdown(lobby);
      broadcastRoomState(lobby.code, true);
    }
  }

  function handle(socket: Socket, message: ClientMessage): void {
    const nowMs = Date.now();
    const binding = service.lookupBySocket(socket.id);

    switch (message.type) {
      case 'list-sessions': {
        void socket.join(SESSION_WATCHERS_ROOM);
        sendSessionHistory(socket);
        return;
      }

      case 'create-room': {
        const nickname = sanitizeNickname(message.nickname);
        if (!nickname) {
          socket.emit(MESSAGE_EVENT, errorMessage('invalid-nickname'));
          return;
        }

        if (!tryConsume(bucketFor(joinBuckets, socket.id, JOIN_BUCKET_CAPACITY, JOIN_BUCKET_REFILL_PER_SECOND), nowMs)) {
          socket.emit(MESSAGE_EVENT, errorMessage('rate-limited'));
          return;
        }

        if (binding) {
          detachSocketFromRoom(socket, nowMs);
        }

        const { lobby, member } = service.createLobby(
          nickname,
          socket.id,
          nowMs,
          message.avatarId,
          'private',
          Boolean(message.soloDefault),
          message.avatarUrl,
        );

        for (let i = 0; i < (message.botCount ?? 0); i += 1) {
          if ('error' in service.addBot(lobby, nowMs)) break;
        }

        void socket.leave(SESSION_WATCHERS_ROOM);
        socket.join(lobby.code);
        sendWelcome(socket, lobby.code, member.id, member.resumeToken);
        broadcastRoomState(lobby.code, true);
        return;
      }

      case 'quick-play': {
        const nickname = sanitizeNickname(message.nickname);
        if (!nickname) {
          socket.emit(MESSAGE_EVENT, errorMessage('invalid-nickname'));
          return;
        }

        if (!tryConsume(bucketFor(joinBuckets, socket.id, JOIN_BUCKET_CAPACITY, JOIN_BUCKET_REFILL_PER_SECOND), nowMs)) {
          socket.emit(MESSAGE_EVENT, errorMessage('rate-limited'));
          return;
        }

        if (binding) {
          detachSocketFromRoom(socket, nowMs);
        }

        const openPublic = service.findOpenPublicLobby();
        let lobby: Lobby;
        let memberId: string;
        let resumeToken: string;

        if (openPublic) {
          const joined = service.joinLobby(
            openPublic.code,
            nickname,
            socket.id,
            nowMs,
            message.avatarId,
            message.avatarUrl,
          );
          if ('error' in joined) {
            const created = service.createLobby(
              nickname,
              socket.id,
              nowMs,
              message.avatarId,
              'public',
              false,
              message.avatarUrl,
            );
            lobby = created.lobby;
            memberId = created.member.id;
            resumeToken = created.member.resumeToken;
          } else {
            lobby = joined.lobby;
            memberId = joined.member.id;
            resumeToken = joined.member.resumeToken;
          }
        } else {
          const created = service.createLobby(
            nickname,
            socket.id,
            nowMs,
            message.avatarId,
            'public',
            false,
            message.avatarUrl,
          );
          lobby = created.lobby;
          memberId = created.member.id;
          resumeToken = created.member.resumeToken;
        }

        void socket.leave(SESSION_WATCHERS_ROOM);
        socket.join(lobby.code);
        sendWelcome(socket, lobby.code, memberId, resumeToken);
        evaluateCountdown(lobby);
        broadcastRoomState(lobby.code, true);
        return;
      }

      case 'join-room': {
        const nickname = sanitizeNickname(message.nickname);
        if (!nickname) {
          socket.emit(MESSAGE_EVENT, errorMessage('invalid-nickname'));
          return;
        }

        if (!tryConsume(bucketFor(joinBuckets, socket.id, JOIN_BUCKET_CAPACITY, JOIN_BUCKET_REFILL_PER_SECOND), nowMs)) {
          socket.emit(MESSAGE_EVENT, errorMessage('rate-limited'));
          return;
        }

        const targetCode = message.roomCode.trim().toUpperCase();
        if (binding && binding.lobby.code === targetCode) {
          sendWelcome(socket, binding.lobby.code, binding.member.id, binding.member.resumeToken);
          sendCurrentState(socket, binding.lobby.code);
          return;
        }

        const lobby = service.findLobby(targetCode);
        if (!lobby) {
          socket.emit(MESSAGE_EVENT, errorMessage('unknown-room'));
          return;
        }
        const canReclaim = Boolean(service.reclaimableMember(lobby, nickname));
        if (
          lobby.phase === 'running' &&
          !canReclaim &&
          (!lobby.settings.allowLateJoin || lobby.settings.maxPlayers <= 1)
        ) {
          socket.emit(MESSAGE_EVENT, errorMessage('match-already-running'));
          return;
        }
        if (lobby.phase === 'ended' && !canReclaim && lobby.settings.maxPlayers <= 1) {
          socket.emit(MESSAGE_EVENT, errorMessage('room-full'));
          return;
        }

        if (binding) {
          detachSocketFromRoom(socket, nowMs);
        }

        const result = service.joinLobby(
          lobby.code,
          nickname,
          socket.id,
          nowMs,
          message.avatarId,
          message.avatarUrl,
        );
        if ('error' in result) {
          socket.emit(
            MESSAGE_EVENT,
            errorMessage(result.error === 'room-full' ? 'room-full' : 'unknown-room'),
          );
          return;
        }

        if (result.reclaimed) {
          matches.get(lobby.code)?.resumeFromRejoin(result.member.id, nowMs);
        } else if (lobby.phase === 'running') {
          matches.get(lobby.code)?.addLatePlayer(result.member, nowMs);
        }

        void socket.leave(SESSION_WATCHERS_ROOM);
        socket.join(lobby.code);
        sendWelcome(socket, lobby.code, result.member.id, result.member.resumeToken);
        if (lobby.phase === 'lobby' || lobby.phase === 'countdown') {
          evaluateCountdown(lobby);
        }
        broadcastRoomState(lobby.code, true);
        return;
      }

      case 'resume-room': {
        if (binding) {
          socket.emit(MESSAGE_EVENT, errorMessage('malformed-message'));
          return;
        }

        if (!tryConsume(bucketFor(joinBuckets, socket.id, JOIN_BUCKET_CAPACITY, JOIN_BUCKET_REFILL_PER_SECOND), nowMs)) {
          socket.emit(MESSAGE_EVENT, errorMessage('rate-limited'));
          return;
        }

        const lobby = service.findLobby(message.roomCode);
        const member = lobby
          ? service.verifyResume(lobby, message.playerId, message.resumeToken)
          : undefined;

        if (!lobby || !member) {
          socket.emit(MESSAGE_EVENT, errorMessage('resume-failed'));
          return;
        }

        member.leftMatch = false;
        const currentHost = lobby.members.get(lobby.hostId);
        if (!currentHost || currentHost.socketId === null) {
          lobby.hostId = member.id;
        }
        service.bindSocket(lobby, member, socket.id, nowMs);
        void socket.leave(SESSION_WATCHERS_ROOM);
        socket.join(lobby.code);
        matches.get(lobby.code)?.resumeFromRejoin(member.id, nowMs);
        sendWelcome(socket, lobby.code, member.id, member.resumeToken);
        broadcastPresence(lobby.code, member.id, true);
        sendCurrentState(socket, lobby.code);
        broadcastRoomState(lobby.code, true);
        return;
      }

      case 'set-ready': {
        if (!binding) {
          socket.emit(MESSAGE_EVENT, errorMessage('not-in-room'));
          return;
        }

        const { lobby, member } = binding;
        if (lobby.phase !== 'lobby' && lobby.phase !== 'countdown' && lobby.phase !== 'ended') {
          socket.emit(MESSAGE_EVENT, errorMessage('malformed-message'));
          return;
        }

        service.setReady(lobby, member, message.ready, nowMs);
        evaluateCountdown(lobby);
        broadcastRoomState(lobby.code, true);
        return;
      }

      case 'start-match': {
        if (!binding) {
          socket.emit(MESSAGE_EVENT, errorMessage('not-in-room'));
          return;
        }

        const { lobby, member } = binding;

        if (lobby.mode === 'public' || member.id !== lobby.hostId) {
          socket.emit(MESSAGE_EVENT, errorMessage('not-host'));
          return;
        }
        if (lobby.phase !== 'lobby' && lobby.phase !== 'countdown' && lobby.phase !== 'ended') {
          socket.emit(MESSAGE_EVENT, errorMessage('malformed-message'));
          return;
        }
        if (lobby.members.size < lobby.minPlayersToStart) {
          socket.emit(MESSAGE_EVENT, errorMessage('not-enough-players'));
          return;
        }
        if (lobby.members.size > MAX_PLAYERS_PER_ROOM) {
          socket.emit(MESSAGE_EVENT, errorMessage('room-full'));
          return;
        }

        clearCountdown(lobby.code);
        if (lobby.phase === 'ended') {
          disposeMatch(lobby.code);
        }
        if (!startMatchForLobby(lobby, nowMs)) {
          socket.emit(MESSAGE_EVENT, errorMessage('malformed-message'));
          return;
        }
        broadcastRoomState(lobby.code, true);
        return;
      }

      case 'add-bot': {
        if (!binding) {
          socket.emit(MESSAGE_EVENT, errorMessage('not-in-room'));
          return;
        }

        const { lobby, member } = binding;
        if (lobby.mode === 'public' || member.id !== lobby.hostId) {
          socket.emit(MESSAGE_EVENT, errorMessage('not-host'));
          return;
        }
        if (lobby.phase !== 'lobby') {
          socket.emit(MESSAGE_EVENT, errorMessage('malformed-message'));
          return;
        }

        const result = service.addBot(lobby, nowMs, message.tierId);
        if ('error' in result) {
          socket.emit(
            MESSAGE_EVENT,
            errorMessage(result.error === 'room-full' ? 'room-full' : 'malformed-message'),
          );
          return;
        }

        evaluateCountdown(lobby);
        broadcastRoomState(lobby.code, true);
        return;
      }

      case 'update-bot-tier': {
        if (!binding) {
          socket.emit(MESSAGE_EVENT, errorMessage('not-in-room'));
          return;
        }

        const { lobby, member } = binding;
        if (lobby.mode === 'public' || member.id !== lobby.hostId) {
          socket.emit(MESSAGE_EVENT, errorMessage('not-host'));
          return;
        }
        if (lobby.phase !== 'lobby') {
          socket.emit(MESSAGE_EVENT, errorMessage('malformed-message'));
          return;
        }

        if (!service.updateBotTier(lobby, message.playerId, message.tierId, nowMs)) {
          socket.emit(MESSAGE_EVENT, errorMessage('malformed-message'));
          return;
        }

        broadcastRoomState(lobby.code);
        return;
      }

      case 'remove-bot': {
        if (!binding) {
          socket.emit(MESSAGE_EVENT, errorMessage('not-in-room'));
          return;
        }

        const { lobby, member } = binding;
        if (lobby.mode === 'public' || member.id !== lobby.hostId) {
          socket.emit(MESSAGE_EVENT, errorMessage('not-host'));
          return;
        }
        if (lobby.phase !== 'lobby') {
          socket.emit(MESSAGE_EVENT, errorMessage('malformed-message'));
          return;
        }

        if (!service.removeBot(lobby, message.playerId)) {
          socket.emit(MESSAGE_EVENT, errorMessage('malformed-message'));
          return;
        }

        broadcastRoomState(lobby.code, true);
        return;
      }

      case 'update-settings': {
        if (!binding) {
          socket.emit(MESSAGE_EVENT, errorMessage('not-in-room'));
          return;
        }

        const { lobby, member } = binding;
        if (lobby.mode === 'public' || member.id !== lobby.hostId) {
          socket.emit(MESSAGE_EVENT, errorMessage('not-host'));
          return;
        }
        if (lobby.phase !== 'lobby' && lobby.phase !== 'countdown' && lobby.phase !== 'ended') {
          socket.emit(MESSAGE_EVENT, errorMessage('malformed-message'));
          return;
        }

        const applied = service.updateSettings(
          lobby,
          {
            livesPerPlayer: message.livesPerPlayer,
            maxRounds: message.maxRounds,
            matchTimeMs: message.matchTimeMs,
            maxPlayers: message.maxPlayers,
            timeoutDestination: message.timeoutDestination,
            minWordLength: message.minWordLength,
            wordLengthMode: message.wordLengthMode ?? lobby.settings.wordLengthMode ?? 'fixed',
            fuseSpeed: message.fuseSpeed,
            difficulty: message.difficulty ?? lobby.settings.difficulty ?? 'standard',
            syllableDifficulty: message.syllableDifficulty,
            wordConstraint: message.wordConstraint,
            lifeRegainMode: message.lifeRegainMode ?? lobby.settings.lifeRegainMode ?? 'off',
            wrongWordPenalty:
              message.wrongWordPenalty ?? lobby.settings.wrongWordPenalty ?? 'retry',
            allowLateJoin: message.allowLateJoin,
          },
          nowMs,
        );
        if (!applied) {
          socket.emit(MESSAGE_EVENT, errorMessage('malformed-message'));
          return;
        }
        if (lobby.phase === 'countdown') {
          clearCountdown(lobby.code);
          lobby.phase = 'lobby';
          service.setReady(lobby, member, false, nowMs);
        } else if (lobby.phase === 'ended' && countdowns.has(lobby.code)) {
          clearCountdown(lobby.code);
          service.setReady(lobby, member, false, nowMs);
        }
        broadcastRoomState(lobby.code, true);
        return;
      }

      case 'leave-match': {
        if (!binding) {
          socket.emit(MESSAGE_EVENT, errorMessage('not-in-room'));
          return;
        }

        detachSocketFromRoom(socket, nowMs, { keepIfBots: true, keepIfRunning: true });
        sendSessionHistory(socket);
        return;
      }

      case 'return-to-lobby': {
        if (!binding) {
          socket.emit(MESSAGE_EVENT, errorMessage('not-in-room'));
          return;
        }

        const { lobby, member } = binding;
        if (lobby.mode === 'public' || member.id !== lobby.hostId) {
          socket.emit(MESSAGE_EVENT, errorMessage('not-host'));
          return;
        }
        if (lobby.phase === 'lobby') {
          broadcastRoomState(lobby.code, true);
          return;
        }

        disposeMatch(lobby.code);
        service.resetReadiness(lobby, nowMs);
        lobby.phase = 'lobby';
        broadcastRoomState(lobby.code, true);
        return;
      }

      case 'update-nickname': {
        if (!binding) {
          socket.emit(MESSAGE_EVENT, errorMessage('not-in-room'));
          return;
        }

        const { lobby, member } = binding;
        if (lobby.phase === 'running') {
          socket.emit(MESSAGE_EVENT, errorMessage('malformed-message'));
          return;
        }

        const nickname = sanitizeNickname(message.nickname);
        if (!nickname) {
          socket.emit(MESSAGE_EVENT, errorMessage('invalid-nickname'));
          return;
        }

        member.nickname = nickname;
        if (message.avatarId !== undefined) {
          member.avatarId = message.avatarId;
        }
        if (message.avatarUrl !== undefined) {
          member.avatarUrl = message.avatarUrl;
        }
        service.touch(lobby, nowMs);
        broadcastRoomState(lobby.code, true);
        return;
      }

      case 'leave-room': {
        if (!binding) {
          socket.emit(MESSAGE_EVENT, errorMessage('not-in-room'));
          return;
        }

        void socket.join(SESSION_WATCHERS_ROOM);
        detachSocketFromRoom(socket, nowMs, { keepIfBots: true });
        sendSessionHistory(socket);
        return;
      }

      case 'submit-word': {
        if (!binding) {
          socket.emit(MESSAGE_EVENT, errorMessage('not-in-room'));
          return;
        }

        const { lobby, member } = binding;
        const match = matches.get(lobby.code);
        if (!match || lobby.phase !== 'running') {
          socket.emit(MESSAGE_EVENT, errorMessage('malformed-message'));
          return;
        }

        const outcome = match.submitWord(member.id, message.word, message.targetId, nowMs);

        switch (outcome.kind) {
          case 'accepted': {
            ioRef?.to(lobby.code).emit(MESSAGE_EVENT, {
              v: PROTOCOL_VERSION,
              type: 'word-accepted',
              word: outcome.word,
              fromPlayerId: outcome.holderId,
              toPlayerId: outcome.nextHolderId,
              currentSyllable: match.toSnapshot(lobby).currentSyllable,
              pointsAwarded: outcome.pointsAwarded,
              turnMs: outcome.turnMs,
              scoreTags: outcome.scoreTags,
              ...(outcome.lifeRegained > 0 ? { lifeRegained: outcome.lifeRegained } : {}),
            } satisfies ServerMessage);
            broadcastRoomState(lobby.code);
            return;
          }
          case 'rejected': {
            if (outcome.reason === 'already-used') {
              const payload: ServerMessage = {
                v: PROTOCOL_VERSION,
                type: 'word-rejected',
                reason: 'already-used',
                word: message.word.trim().toLowerCase(),
                byPlayerId: member.id,
              };
              if (ioRef) {
                ioRef.to(lobby.code).emit(MESSAGE_EVENT, payload);
              } else {
                socket.emit(MESSAGE_EVENT, payload);
              }
              if (outcome.explosion || outcome.passedToId) {
                broadcastRoomState(lobby.code);
              }
              return;
            }
            socket.emit(MESSAGE_EVENT, {
              v: PROTOCOL_VERSION,
              type: 'word-rejected',
              reason: outcome.reason,
              ...(outcome.detail ? { detail: outcome.detail } : {}),
            } satisfies ServerMessage);
            if (outcome.explosion || outcome.passedToId) {
              broadcastRoomState(lobby.code);
            }
            return;
          }
          case 'not-holder':
          case 'expired': {
            if (outcome.kind === 'expired') {
              broadcastRoomState(lobby.code);
            }
            return;
          }
          case 'not-running': {
            socket.emit(MESSAGE_EVENT, errorMessage('malformed-message'));
            return;
          }
        }
        break;
      }

      case 'choose-target': {
        if (!binding) {
          socket.emit(MESSAGE_EVENT, errorMessage('not-in-room'));
          return;
        }

        const { lobby, member } = binding;
        const match = matches.get(lobby.code);
        if (!match || lobby.phase !== 'running' || !match.isChoosing()) {
          socket.emit(MESSAGE_EVENT, errorMessage('malformed-message'));
          return;
        }

        if (member.id !== match.currentHolderId?.()) {
          socket.emit(MESSAGE_EVENT, errorMessage('not-holder'));
          return;
        }

        if (!match.chooseTarget(message.targetId, nowMs)) {
          socket.emit(MESSAGE_EVENT, errorMessage('malformed-message'));
          return;
        }
        broadcastRoomState(lobby.code);
        return;
      }
    }
  }

  function handleDisconnect(
    socketId: string,
  ): { roomCode: string; playerId: string } | undefined {
    messageBuckets.delete(socketId);
    joinBuckets.delete(socketId);

    const nowMs = Date.now();
    const binding = service.unbindSocket(socketId, nowMs);
    if (!binding) {
      return undefined;
    }

    matches.get(binding.lobby.code)?.markDisconnected(binding.member.id, nowMs);
    if (binding.lobby.mode === 'public' && (binding.lobby.phase === 'lobby' || binding.lobby.phase === 'countdown')) {
      evaluateCountdown(binding.lobby);
    }
    broadcastPresence(binding.lobby.code, binding.member.id, false);
    broadcastRoomState(binding.lobby.code, true);

    return { roomCode: binding.lobby.code, playerId: binding.member.id };
  }

  function bindingFor(
    socketId: string,
  ): { roomCode: string; playerId: string } | undefined {
    const binding = service.lookupBySocket(socketId);
    if (!binding) {
      return undefined;
    }
    return { roomCode: binding.lobby.code, playerId: binding.member.id };
  }

  function attach(io: Server): void {
    ioRef = io;

    stopIdleSweep();
    sweepTimer = setInterval(() => {
      sweepIdleRooms(Date.now(), idleTtlMs);
    }, sweepIntervalMs);
    sweepTimer.unref?.();

    io.on('connection', (socket) => {
      console.log(`[fuseword] client connected: ${socket.id}`);
      void socket.join(SESSION_WATCHERS_ROOM);
      sendSessionHistory(socket);

      socket.on(MESSAGE_EVENT, (raw: unknown) => {
        const bucket = bucketFor(
          messageBuckets,
          socket.id,
          MESSAGE_BUCKET_CAPACITY,
          MESSAGE_BUCKET_REFILL_PER_SECOND,
        );
        if (!tryConsume(bucket, Date.now())) {
          socket.emit(MESSAGE_EVENT, errorMessage('rate-limited'));
          return;
        }

        const message = parseClientMessage(raw);

        if (!message) {
          socket.emit(MESSAGE_EVENT, errorMessage('malformed-message'));
          return;
        }

        handle(socket, message);
      });

      socket.on('disconnect', (reason) => {
        console.log(`[fuseword] client disconnected: ${socket.id} (${reason})`);
        handleDisconnect(socket.id);
      });
    });
  }

  function matchFor(roomCode: string): MatchService | undefined {
    return matches.get(roomCode);
  }

  function sweepIdleRooms(nowMs: number = Date.now(), ttlMs: number = idleTtlMs): number {
    const removedCodes = service.sweepIdle(nowMs, ttlMs, botOnlyTtlMs);
    for (const code of removedCodes) {
      disposeMatch(code);
    }
    if (removedCodes.length > 0) {
      broadcastSessionHistory();
    }
    return removedCodes.length;
  }

  function stopIdleSweep(): void {
    if (sweepTimer !== null) {
      clearInterval(sweepTimer);
      sweepTimer = null;
    }
    if (sessionHistoryThrottleTimer !== null) {
      clearTimeout(sessionHistoryThrottleTimer);
      sessionHistoryThrottleTimer = null;
      sessionHistoryPending = false;
    }
  }

  function disposeMatch(roomCode: string): void {
    clearCountdown(roomCode);
    clearFillPlan(roomCode);
    publicReadyToStart.delete(roomCode);
    matches.get(roomCode)?.dispose();
    matches.delete(roomCode);
  }

  function disposeAllMatches(): void {
    stopIdleSweep();
    for (const handle of countdowns.values()) {
      cancelCountdown(handle);
    }
    countdowns.clear();
    for (const plan of fillPlans.values()) {
      if (plan.handle !== null) {
        cancelCountdown(plan.handle);
      }
    }
    fillPlans.clear();
    publicReadyToStart.clear();
    for (const match of matches.values()) {
      match.dispose();
    }
    matches.clear();
  }

  return {
    attach,
    service,
    handleDisconnect,
    bindingFor,
    matchFor,
    disposeMatch,
    disposeAllMatches,
    sweepIdleRooms,
    stopIdleSweep,
  };
}
