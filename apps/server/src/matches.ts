import {
  DISCONNECT_ALLOWANCE_MS,
  createFuse,
  createPlayer,
  explode,
  forfeitPlayer,
  gainLife,
  isEligibleTarget,
  isFuseExpired,
  issueSyllable,
  selectNextInRotation,
  standingSummary,
  submitWord,
  type MatchState,
  type RandomSource,
  type TimeoutDestination,
  type WordValidationRules,
} from '@fuseword/engine';
import type {
  ClientPlayer,
  ClientSnapshot,
  FuseSpeed,
  LifeRegainMode,
  RoomPhase,
  type WordConstraint,
  type WordLengthMode,
  type WordRejectionReason,
  type WrongWordPenalty,
} from '@fuseword/protocol';
import type { Lobby, LobbyMember } from './rooms.js';
import {
  adjustBotMatchRating,
  chooseBotTargetId,
  computeTieredBotDelayMs,
  createInitialBotMatchRating,
  getBotProfile,
  pickBotWordForTier,
} from './bots.js';

export type TimerHandle = unknown;

export type ScheduleTimer = (
  callback: () => void,
  delayMs: number,
) => TimerHandle;

export type CancelTimer = (handle: TimerHandle) => void;

export type MatchServiceOptions = {
  startingLives?: number;
  maxRounds?: number | null;
  matchTimeMs?: number | null;
  timeoutDestination?: TimeoutDestination;
  minWordLength?: number;
  wordLengthMode?: WordLengthMode;
  fuseSpeed?: FuseSpeed;
  wordConstraint?: WordConstraint;
  lifeRegainMode?: LifeRegainMode;
  wrongWordPenalty?: WrongWordPenalty;
  fuseMs?: number;
  random?: RandomSource;
  dictionary: ReadonlySet<string>;
  nextSyllable: () => string;
  scheduleTimer?: ScheduleTimer;
  cancelTimer?: CancelTimer;
  onExplosion?: (outcome: ExplosionOutcome) => void;
  onForfeit?: (playerId: string, nextHolderId: string | null) => void;
  disconnectAllowanceMs?: number;
  botDelayMs?: number;
  onBotWordAccepted?: (
    outcome: Extract<SubmitOutcome, { kind: 'accepted' }>,
  ) => void;
  onPassed?: (fromPlayerId: string, toPlayerId: string) => void;
  onMatchEnded?: () => void;
};

export type ExplosionOutcome = {
  holderId: string;
  livesLeft: number;
  eliminated: boolean;
  nextHolderId: string | null;
};

export type SubmitOutcome =
  | {
      kind: 'accepted';
      holderId: string;
      nextHolderId: string;
      word: string;
      pointsAwarded: number;
      turnMs: number;
      scoreTags: string[];
      lifeRegained: number;
    }
  | {
      kind: 'rejected';
      reason: WordRejectionReason;
      detail?: string;
      explosion?: ExplosionOutcome;
      passedToId?: string;
    }
  | { kind: 'not-holder' }
  | { kind: 'not-running' }
  | { kind: 'expired' };

export type MatchService = {
  startMatch(nowMs: number): void;
  submitWord(
    senderPlayerId: string,
    word: string,
    targetId: string,
    nowMs: number,
  ): SubmitOutcome;
  expireNow(nowMs: number): ExplosionOutcome | null;
  expireDisconnect(playerId: string, nowMs: number): boolean;
  forfeitNow(playerId: string, nowMs: number): boolean;
  markDisconnected(playerId: string, nowMs: number): void;
  markReconnected(playerId: string, nowMs: number): void;
  suspendForRejoin(playerId: string, nowMs: number): void;
  resumeFromRejoin(playerId: string, nowMs: number): void;
  addLatePlayer(member: LobbyMember, nowMs: number): void;
  toSnapshot(lobby: Lobby): ClientSnapshot;
  actAsBotNow(nowMs: number): boolean;
  suspendPlayer(playerId: string): void;
  currentRound(): number;
  chooseTarget(targetId: string | null, nowMs: number): boolean;
  isChoosing(): boolean;
  currentHolderId(): string | null;
  isRunning(): boolean;
  dispose(): void;
};

type FuseTimingConfig = {
  minMs: number;
  maxMs: number;
  extendMs: number;
  capMs: number;
};

const FIXED_FUSE_SPEEDS: readonly Exclude<FuseSpeed, 'random'>[] = [
  'relaxed',
  'standard',
  'blitz',
  'sudden',
];

const FUSE_TIMINGS: Record<Exclude<FuseSpeed, 'random'>, FuseTimingConfig> = {
  relaxed: { minMs: 10_000, maxMs: 15_000, extendMs: 7_500, capMs: 15_000 },
  standard: { minMs: 6_000, maxMs: 12_000, extendMs: 6_000, capMs: 12_000 },
  blitz: { minMs: 4_000, maxMs: 8_000, extendMs: 4_000, capMs: 8_000 },
  sudden: { minMs: 3_000, maxMs: 5_500, extendMs: 3_000, capMs: 5_500 },
};

const realSchedule: ScheduleTimer = (callback, delayMs) =>
  setTimeout(callback, delayMs);

const realCancel: CancelTimer = (handle) =>
  clearTimeout(handle as ReturnType<typeof setTimeout>);

export function createMatchService(
  lobby: Lobby,
  options: MatchServiceOptions,
): MatchService {
  const random: RandomSource = options.random ?? Math.random;
  const schedule = options.scheduleTimer ?? realSchedule;
  const cancel = options.cancelTimer ?? realCancel;
  const configuredFuseSpeed: FuseSpeed =
    options.fuseSpeed ?? lobby.settings.fuseSpeed ?? 'standard';
  const pickFuseConfig = (): FuseTimingConfig => {
    if (configuredFuseSpeed === 'random') {
      const idx = Math.floor(random() * FIXED_FUSE_SPEEDS.length);
      return FUSE_TIMINGS[FIXED_FUSE_SPEEDS[idx] ?? 'standard'];
    }
    return FUSE_TIMINGS[configuredFuseSpeed];
  };
  const fuseConfig = pickFuseConfig();
  const baseMinWordLength = Math.max(
    3,
    Math.min(8, options.minWordLength ?? lobby.settings.minWordLength ?? 3),
  );
  const wordLengthMode: WordLengthMode =
    options.wordLengthMode ?? lobby.settings.wordLengthMode ?? 'fixed';
  const wordConstraint: WordConstraint =
    options.wordConstraint ?? lobby.settings.wordConstraint ?? 'none';
  const lifeRegainMode: LifeRegainMode =
    options.lifeRegainMode ?? lobby.settings.lifeRegainMode ?? 'off';
  const wrongWordPenalty: WrongWordPenalty =
    options.wrongWordPenalty ?? lobby.settings.wrongWordPenalty ?? 'retry';
  const startingLivesCount = Math.max(
    1,
    options.startingLives ?? lobby.settings.livesPerPlayer ?? 3,
  );

  let state: MatchState | null = null;
  let timer: TimerHandle | null = null;
  let halted = false;
  let round = 0;
  let initialPlayerCount = 0;
  let acceptedWordsCount = 0;
  let lastAcceptedWord: string | null = null;
  let timeoutShrinkCount = 0;
  let pausedNoHumans = false;
  let pausedRemainingFuseMs: number | null = null;
  let matchTimer: TimerHandle | null = null;
  const CHOICE_WINDOW_MS = 15_000;
  let waitForChoice: { holderId: string; timer: TimerHandle } | null = null;
  const suspended = new Set<string>();
  const forfeitTimers = new Map<string, TimerHandle>();
  let botTimer: TimerHandle | null = null;
  const scores = new Map<string, number>();
  const streaks = new Map<string, number>();
  const botRatings = new Map<string, number>();
  let turnStartedAtMs = 0;
  let finalBonusesAwarded = false;

  function activeMinWordLength(): number {
    let computed = baseMinWordLength;
    if (wordLengthMode === 'climb-words') {
      computed = baseMinWordLength + Math.floor(acceptedWordsCount / 4);
    } else if (wordLengthMode === 'climb-rounds') {
      computed = baseMinWordLength + Math.floor(round / 2);
    } else if (wordLengthMode === 'wave') {
      const offsets = [0, 1, 2, 1];
      const step = Math.floor(acceptedWordsCount / 2) % offsets.length;
      computed = baseMinWordLength + offsets[step];
    } else if (wordLengthMode === 'last-life-boost' && state) {
      const holder = state.players[state.holderId];
      if (holder && holder.lives === 1) {
        computed = baseMinWordLength + 2;
      }
    }
    if (wordConstraint === 'escalating-length') {
      const esc = baseMinWordLength + Math.floor(acceptedWordsCount / 4);
      computed = Math.max(computed, esc);
    }
    return Math.min(8, computed);
  }

  function currentValidationRules(): WordValidationRules {
    return {
      minWordLength: activeMinWordLength(),
      wordConstraint,
      previousWord: lastAcceptedWord,
    };
  }

  function currentConstraintHint(): string | null {
    const minLen = activeMinWordLength();
    const parts: string[] = [];
    if (minLen > 3) {
      if (wordLengthMode === 'last-life-boost' && minLen > baseMinWordLength) {
        parts.push(`Clutch min ${minLen} letters`);
      } else {
        parts.push(`Min ${minLen} letters`);
      }
    } else if (wordLengthMode !== 'fixed') {
      const modeNames: Record<WordLengthMode, string> = {
        fixed: '',
        'climb-words': 'Word climb',
        'climb-rounds': 'Round climb',
        wave: 'Length wave',
        'last-life-boost': 'Clutch +2 (1♥)',
      };
      parts.push(modeNames[wordLengthMode]);
    }
    if (wordConstraint === 'chain-last-letter' && lastAcceptedWord) {
      const req = lastAcceptedWord[lastAcceptedWord.length - 1].toUpperCase();
      parts.push(`Start with "${req}"`);
    } else if (wordConstraint === 'no-repeat-starter' && lastAcceptedWord) {
      const ban = lastAcceptedWord[0].toUpperCase();
      parts.push(`Don't start with "${ban}"`);
    } else if (wordConstraint === 'no-double-letters') {
      parts.push('No double letters');
    } else if (wordConstraint === 'min-3-vowels') {
      parts.push('3+ vowels');
    } else if (wordConstraint === 'edge-match') {
      parts.push('Same 1st & last letter');
    } else if (wordConstraint === 'escalating-length' && minLen === 3) {
      parts.push('Escalating length');
    }
    return parts.length > 0 ? parts.join(' · ') : null;
  }

  function qualifiesForLifeRegain(word: string, streak: number, turnMs: number): boolean {
    switch (lifeRegainMode) {
      case 'every-word':
        return true;
      case 'streak-3':
        return streak > 0 && streak % 3 === 0;
      case 'streak-5':
        return streak > 0 && streak % 5 === 0;
      case 'long-word-7':
        return word.length >= 7;
      case 'speed-2s':
        return turnMs <= 2_200;
      case 'rare-letter':
        return /[qzjxkv]/.test(word);
      case 'off':
      default:
        return false;
    }
  }

  const MAX_MATCH_SCORE = 10_000;

  function awardFinalMatchBonuses(): void {
    if (!state || finalBonusesAwarded) return;
    finalBonusesAwarded = true;
    const standing = Object.values(state.players).filter((p) => p.lives > 0);
    for (const p of standing) {
      const survivalBonus = p.lives * 120;
      const winBonus = standing.length === 1 ? 300 : 0;
      const next = Math.min(
        MAX_MATCH_SCORE,
        (scores.get(p.id) ?? 0) + survivalBonus + winBonus,
      );
      scores.set(p.id, next);
    }
  }

  function clearTimer(): void {
    if (timer !== null) {
      cancel(timer);
      timer = null;
    }
  }

  function clearForfeitTimer(playerId: string): void {
    const handle = forfeitTimers.get(playerId);
    if (handle !== undefined) {
      cancel(handle);
      forfeitTimers.delete(playerId);
    }
  }

  function clearAllForfeitTimers(): void {
    for (const handle of forfeitTimers.values()) {
      cancel(handle);
    }
    forfeitTimers.clear();
  }

  function clearMatchTimer(): void {
    if (matchTimer !== null) {
      cancel(matchTimer);
      matchTimer = null;
    }
  }

  function clearBotTimer(): void {
    if (botTimer !== null) {
      cancel(botTimer);
      botTimer = null;
    }
  }

  const allowanceMs = options.disconnectAllowanceMs ?? DISCONNECT_ALLOWANCE_MS;

  function resetHumanReadinessOnEnd(): void {
    for (const member of lobby.members.values()) {
      member.ready = member.isBot;
    }
  }

  function checkMatchOver(): boolean {
    if (!state || halted || lobby.phase !== 'running') return false;
    const standing = Object.values(state.players).filter((p) => p.lives > 0);
    const roundsDone =
      options.maxRounds != null && options.maxRounds > 0 && round >= options.maxRounds;
    const stillAlive = initialPlayerCount <= 1 ? standing.length >= 1 : standing.length > 1;
    if (stillAlive && !roundsDone) return false;
    halted = true;
    clearTimer();
    clearMatchTimer();
    clearAllForfeitTimers();
    clearBotTimer();
    awardFinalMatchBonuses();
    lobby.phase = 'ended' as RoomPhase;
    resetHumanReadinessOnEnd();
    return true;
  }

  function onMatchTimeExpired(): void {
    matchTimer = null;
    if (!state || halted || lobby.phase !== 'running') return;
    halted = true;
    clearTimer();
    clearAllForfeitTimers();
    clearBotTimer();
    awardFinalMatchBonuses();
    lobby.phase = 'ended' as RoomPhase;
    resetHumanReadinessOnEnd();
    options.onMatchEnded?.();
  }

  function armTimer(nowMs: number): void {
    clearTimer();
    if (!state) return;
    const delay = Math.max(0, state.fuse.litAt + state.fuse.durationMs - nowMs);
    timer = schedule(() => {
      expireNow(Date.now());
    }, delay);
  }

  function litFuse(nowMs: number) {
    if (options.fuseMs !== undefined) {
      return { litAt: nowMs, durationMs: options.fuseMs };
    }
    const cfg = pickFuseConfig();
    return createFuse(nowMs, random, cfg.minMs, cfg.maxMs);
  }

  function computeBotDelayMs(holderId: string): number {
    if (options.botDelayMs !== undefined) {
      return options.botDelayMs;
    }
    if (!state) return 1_800;
    const remaining = Math.max(
      900,
      state.fuse.litAt + state.fuse.durationMs - Date.now(),
    );
    const member = lobby.members.get(holderId);
    const currentRound = Math.max(1, round + 1);
    return computeTieredBotDelayMs(
      member?.botTier,
      remaining,
      random,
      botRatings.get(holderId),
      member?.isBot
        ? {
            currentRound,
            currentScore: scores.get(holderId) ?? 0,
            peakRound: member.botPeakRound,
            targetMaxScore: member.botTargetMaxScore,
          }
        : undefined,
    );
  }

  function maybeScheduleBotTurn(): void {
    clearBotTimer();
    if (!state || halted || pausedNoHumans || lobby.phase !== 'running' || waitForChoice !== null) return;
    const holder = state.players[state.holderId];
    if (!holder?.isBot) return;
    const delayMs = computeBotDelayMs(holder.id);
    botTimer = schedule(() => {
      botTimer = null;
      actAsBot(Date.now());
    }, delayMs);
  }

  function actAsBot(nowMs: number): boolean {
    if (!state || halted || pausedNoHumans || lobby.phase !== 'running') return false;
    const holder = state.players[state.holderId];
    if (!holder?.isBot) return false;

    const member = lobby.members.get(holder.id);
    const liveRating = botRatings.get(holder.id);
    const syllable = state.currentSyllable;
    const word = pickBotWordForTier(
      options.dictionary,
      syllable,
      state.usedWords,
      member?.botTier,
      currentValidationRules(),
      random,
      liveRating,
    );
    if (word === null) return false;

    const orderedRing = Object.values(state.players).sort(
      (a, b) =>
        a.joinedAt - b.joinedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
    const holderRingIndex = orderedRing.findIndex((p) => p.id === holder.id);
    const clockwiseTargets: MatchState['players'][string][] = [];
    for (let step = 1; step <= orderedRing.length; step += 1) {
      const candidate =
        orderedRing[(Math.max(0, holderRingIndex) + step) % orderedRing.length];
      if (isEligibleTarget(state as MatchState, candidate.id)) {
        clockwiseTargets.push(candidate);
      }
    }

    const destination = options.timeoutDestination ?? lobby.settings.timeoutDestination ?? 'next';
    let targetId: string | null = null;
    if (destination === 'next' || options.botDelayMs !== undefined) {
      targetId = clockwiseTargets[0]?.id ?? null;
    } else {
      targetId = chooseBotTargetId(
        member?.botTier,
        clockwiseTargets.map((t) => ({
          id: t.id,
          lives: t.lives,
          score: scores.get(t.id) ?? 0,
        })),
        random,
        liveRating,
      );
    }
    if (!targetId) {
      if (standingSummary(state).standingCount <= 1) {
        targetId = holder.id;
      } else {
        return false;
      }
    }

    const outcome = submit(holder.id, word, targetId, nowMs);
    if (outcome.kind === 'accepted') {
      const baseRating = member?.botRating ?? getBotProfile(member?.botTier).tier.rating;
      const curRating = botRatings.get(holder.id) ?? baseRating;
      const perf = outcome.pointsAwarded >= 380 || word.length >= 7 ? 'word-fast' : 'word-normal';
      botRatings.set(
        holder.id,
        adjustBotMatchRating(curRating, baseRating, perf, random),
      );
      options.onBotWordAccepted?.(outcome);
      return true;
    }
    return false;
  }

  function startMatch(nowMs: number): void {
    const players: Record<string, MatchState['players'][string]> = {};
    for (const member of lobby.members.values()) {
      players[member.id] = createPlayer(
        member.id,
        member.joinedAtMs,
        member.isBot,
        startingLivesCount,
      );
    }
    const firstHolder = lobby.members.values().next().value as
      | { id: string }
      | undefined;
    if (!firstHolder) return;

    state = {
      state: 'running',
      holderId: firstHolder.id,
      fuse: litFuse(nowMs),
      currentSyllable: '',
      usedWords: new Set<string>(),
      players,
    };
    state = issueSyllable(state, options.nextSyllable());
    halted = false;
    round = 0;
    initialPlayerCount = Object.keys(players).length;
    acceptedWordsCount = 0;
    lastAcceptedWord = null;
    timeoutShrinkCount = 0;
    pausedNoHumans = false;
    pausedRemainingFuseMs = null;
    suspended.clear();
    scores.clear();
    streaks.clear();
    botRatings.clear();
    for (const member of lobby.members.values()) {
      scores.set(member.id, 0);
      streaks.set(member.id, 0);
      if (member.isBot) {
        const base = member.botRating ?? getBotProfile(member.botTier).tier.rating;
        botRatings.set(member.id, createInitialBotMatchRating(base, random));
      }
    }
    turnStartedAtMs = nowMs;
    finalBonusesAwarded = false;
    lobby.phase = 'running' as RoomPhase;
    armTimer(nowMs);
    if (options.matchTimeMs != null && options.matchTimeMs > 0) {
      clearMatchTimer();
      matchTimer = schedule(() => onMatchTimeExpired(), options.matchTimeMs);
    }
    maybeScheduleBotTurn();
  }

  function addLatePlayer(member: LobbyMember, nowMs: number): void {
    if (!state || halted) return;
    if (state.players[member.id]) return;
    // Late joiners enter as live spectators (0 lives) for the current round, then play next round
    const latePlayer = createPlayer(member.id, nowMs, member.isBot, 0);
    state = {
      ...state,
      players: {
        ...state.players,
        [member.id]: latePlayer,
      },
    };
    scores.set(member.id, 0);
    streaks.set(member.id, 0);
  }

  function expireNow(nowMs: number): ExplosionOutcome | null {
    if (!state || halted || pausedNoHumans) return null;
    clearTimer();

    const prevFuseDurationMs = state.fuse.durationMs;
    const holderId = state.holderId;
    streaks.set(holderId, 0);
    const explodingMember = lobby.members.get(holderId);
    if (explodingMember?.isBot) {
      const base = explodingMember.botRating ?? getBotProfile(explodingMember.botTier).tier.rating;
      const cur = botRatings.get(holderId) ?? base;
      botRatings.set(holderId, adjustBotMatchRating(cur, base, 'explosion', random));
    }
    lastAcceptedWord = null;
    turnStartedAtMs = nowMs;
    const destination = options.timeoutDestination ?? lobby.settings.timeoutDestination ?? 'next';
    const result = explode(state, nowMs, random, destination);
    state = result.state;
    round += 1;

    const holderPlayer = state.players[holderId];
    const livesLeft = holderPlayer?.lives ?? 0;

    if (result.kind === 'no-eligible-holder') {
      if (!checkMatchOver()) {
        halted = true;
        clearMatchTimer();
        clearBotTimer();
      }
      const outcome: ExplosionOutcome = {
        holderId,
        livesLeft,
        eliminated: true,
        nextHolderId: null,
      };
      options.onExplosion?.(outcome);
      return outcome;
    }

    if (options.fuseMs !== undefined) {
      state = { ...state, fuse: { litAt: nowMs, durationMs: options.fuseMs } };
    } else if (destination === 'next') {
      timeoutShrinkCount += 1;
      const shrinkFloor = Math.max(2_000, Math.round(fuseConfig.minMs * 0.45));
      const reducedMs = Math.max(shrinkFloor, Math.round(prevFuseDurationMs * 0.72));
      state = { ...state, fuse: { litAt: nowMs, durationMs: reducedMs } };
    } else {
      const cfg = pickFuseConfig();
      state = {
        ...state,
        fuse: createFuse(nowMs, random, cfg.minMs, cfg.maxMs),
      };
    }

    const eliminated = result.kind === 'eliminated';
    const nextHolderId = result.nextHolderId;

    if (checkMatchOver()) {
      const outcome: ExplosionOutcome = { holderId, livesLeft, eliminated, nextHolderId };
      options.onExplosion?.(outcome);
      return outcome;
    }

    if (destination !== 'next') {
      state = issueSyllable(state, options.nextSyllable());
    }

    if (
      destination === 'holder-choice' &&
      !eliminated &&
      holderPlayer !== undefined &&
      lobby.phase === 'running'
    ) {
      const holderIsBot = [...lobby.members.values()].some(
        (m) => m.id === holderId && m.isBot,
      );
      if (!holderIsBot) {
        state = { ...state, holderId };
        beginChoice(holderId, nowMs);
        const outcome: ExplosionOutcome = {
          holderId,
          livesLeft,
          eliminated,
          nextHolderId: holderId,
        };
        options.onExplosion?.(outcome);
        return outcome;
      }
    }

    armTimer(nowMs);
    maybeScheduleBotTurn();
    const outcome: ExplosionOutcome = { holderId, livesLeft, eliminated, nextHolderId };
    options.onExplosion?.(outcome);
    return outcome;
  }

  function clearChoice(): void {
    if (waitForChoice !== null) {
      cancel(waitForChoice.timer);
      waitForChoice = null;
    }
  }

  function beginChoice(holderId: string, nowMs: number): void {
    clearChoice();
    const choiceTimer = schedule(
      () => resolveChoice(null, nowMs + CHOICE_WINDOW_MS),
      CHOICE_WINDOW_MS,
    );
    waitForChoice = { holderId, timer: choiceTimer };
  }

  function resolveChoice(targetId: string | null, nowMs: number): boolean {
    if (waitForChoice === null || state === null) return false;
    const holderId = waitForChoice.holderId;
    clearChoice();
    const pick =
      targetId !== null && isEligibleTarget(state, targetId)
        ? targetId
        : selectNextInRotation(state, holderId);
    const finalTarget = pick ?? state.holderId;
    state = {
      ...state,
      holderId: finalTarget,
      fuse: litFuse(nowMs),
    };
    turnStartedAtMs = nowMs;
    armTimer(nowMs);
    maybeScheduleBotTurn();
    options.onPassed?.(holderId, finalTarget);
    return true;
  }

  function submit(
    senderPlayerId: string,
    word: string,
    targetId: string,
    nowMs: number,
  ): SubmitOutcome {
    if (!state || halted || pausedNoHumans || lobby.phase !== 'running') {
      return { kind: 'not-running' };
    }
    if (isFuseExpired(state.fuse, nowMs)) {
      expireNow(nowMs);
      return { kind: 'expired' };
    }
    if (senderPlayerId !== state.holderId) {
      return { kind: 'not-holder' };
    }

    const destination = options.timeoutDestination ?? lobby.settings.timeoutDestination ?? 'next';
    const soloTurn = standingSummary(state).standingCount <= 1;
    const resolvedTargetId = soloTurn
      ? senderPlayerId
      : destination === 'next'
        ? (selectNextInRotation(state, senderPlayerId) ?? targetId)
        : targetId;

    const cleanWord = word.trim().toLowerCase();
    const result = submitWord(
      state,
      cleanWord,
      resolvedTargetId,
      options.dictionary,
      currentValidationRules(),
    );
    if (result.kind === 'rejected') {
      if (wrongWordPenalty === 'lose-life' || wrongWordPenalty === 'lose-life-pass') {
        streaks.set(senderPlayerId, 0);
        const passOnWrong = wrongWordPenalty === 'lose-life-pass';
        const curPlayer = state.players[senderPlayerId];
        if (curPlayer) {
          const nextLives = Math.max(0, curPlayer.lives - 1);
          const eliminated = nextLives <= 0;
          state = {
            ...state,
            players: {
              ...state.players,
              [senderPlayerId]: { ...curPlayer, lives: nextLives },
            },
          };
          clearTimer();
          round += 1;
          turnStartedAtMs = nowMs;
          const nextEligible =
            eliminated || passOnWrong
              ? selectNextInRotation(state, senderPlayerId)
              : senderPlayerId;
          const outcome: ExplosionOutcome = {
            holderId: senderPlayerId,
            livesLeft: nextLives,
            eliminated,
            nextHolderId: nextEligible,
          };
          if (checkMatchOver() || !nextEligible) {
            options.onExplosion?.(outcome);
            return {
              kind: 'rejected',
              reason: result.reason,
              ...(result.detail ? { detail: result.detail } : {}),
              explosion: outcome,
            };
          }
          state = {
            ...state,
            holderId: nextEligible,
            fuse: litFuse(nowMs),
          };
          if (passOnWrong || eliminated) {
            state = issueSyllable(state, options.nextSyllable());
          }
          armTimer(nowMs);
          maybeScheduleBotTurn();
          options.onExplosion?.(outcome);
          return {
            kind: 'rejected',
            reason: result.reason,
            ...(result.detail ? { detail: result.detail } : {}),
            explosion: outcome,
          };
        }
      } else if (wrongWordPenalty === 'pass-turn') {
        streaks.set(senderPlayerId, 0);
        const nextEligible = selectNextInRotation(state, senderPlayerId);
        if (nextEligible && nextEligible !== senderPlayerId) {
          clearTimer();
          state = {
            ...state,
            holderId: nextEligible,
            fuse: litFuse(nowMs),
          };
          state = issueSyllable(state, options.nextSyllable());
          turnStartedAtMs = nowMs;
          armTimer(nowMs);
          maybeScheduleBotTurn();
          options.onPassed?.(senderPlayerId, nextEligible);
          return {
            kind: 'rejected',
            reason: result.reason,
            ...(result.detail ? { detail: result.detail } : {}),
            passedToId: nextEligible,
          };
        }
      }
      return {
        kind: 'rejected',
        reason: result.reason,
        ...(result.detail ? { detail: result.detail } : {}),
      };
    }

    acceptedWordsCount += 1;
    lastAcceptedWord = result.word;
    const wasShrunkByTimeout = timeoutShrinkCount > 0;
    timeoutShrinkCount = 0;

    const nextStreak = (streaks.get(senderPlayerId) ?? 0) + 1;
    streaks.set(senderPlayerId, nextStreak);

    const turnMs = Math.max(0, nowMs - turnStartedAtMs);
    const scoreTags: string[] = [];
    const basePoints = 190;

    let speedBonus = 0;
    if (turnMs <= 1_400) {
      speedBonus = 120;
      scoreTags.push('Lightning');
    } else if (turnMs <= 2_500) {
      speedBonus = 85;
      scoreTags.push('Fast');
    } else if (turnMs <= 4_200) {
      speedBonus = 50;
      scoreTags.push('Quick');
    } else if (turnMs <= 6_500) {
      speedBonus = 25;
    }

    const extraChars = Math.max(0, result.word.length - 3);
    const lengthBonus = Math.min(140, extraChars * 28);
    if (result.word.length >= 9) {
      scoreTags.push('Epic');
    } else if (result.word.length >= 6) {
      scoreTags.push('Long');
    }

    let rareBonus = 0;
    for (const ch of result.word) {
      if (ch === 'q' || ch === 'z' || ch === 'x' || ch === 'j') {
        rareBonus += 45;
      } else if (ch === 'k' || ch === 'v' || ch === 'w' || ch === 'y') {
        rareBonus += 20;
      }
    }
    rareBonus = Math.min(90, rareBonus);
    if (rareBonus >= 40) {
      scoreTags.push('Rare');
    }

    const syllableBonus = state.currentSyllable.length >= 3 ? 35 : 0;
    if (syllableBonus > 0) {
      scoreTags.push('3-syl');
    }
    const constraintBonus = wordConstraint !== 'none' ? 40 : 0;
    if (constraintBonus > 0) {
      scoreTags.push('Rule');
    }
    const streakBonus = Math.min(nextStreak - 1, 6) * 20;
    if (nextStreak >= 3) {
      scoreTags.push(`x${nextStreak}`);
    }

    const rawPoints =
      basePoints +
      speedBonus +
      lengthBonus +
      rareBonus +
      syllableBonus +
      constraintBonus +
      streakBonus;

    // Smooth taper so ~20 strong rounds land around 8,000 pts and 30 rounds top out at 10,000 max.
    const currentScore = scores.get(senderPlayerId) ?? 0;
    const taperFactor =
      currentScore >= 7_400
        ? Math.max(0.16, Math.min(1, (MAX_MATCH_SCORE - currentScore) / 2_800))
        : 1;
    const pointsAwarded = Math.max(
      0,
      Math.min(MAX_MATCH_SCORE - currentScore, Math.round(rawPoints * taperFactor)),
    );

    scores.set(senderPlayerId, Math.min(MAX_MATCH_SCORE, currentScore + pointsAwarded));
    turnStartedAtMs = nowMs;

    let nextState = result.state;
    const beforeLives = nextState.players[senderPlayerId]?.lives ?? 0;
    let lifeRegained = 0;
    if (
      beforeLives < startingLivesCount &&
      qualifiesForLifeRegain(result.word, nextStreak, turnMs)
    ) {
      nextState = gainLife(nextState, senderPlayerId, startingLivesCount);
      lifeRegained = Math.max(0, (nextState.players[senderPlayerId]?.lives ?? beforeLives) - beforeLives);
    }

    state = issueSyllable(nextState, options.nextSyllable());
    if (options.fuseMs === undefined) {
      if (wasShrunkByTimeout) {
        const cfg = pickFuseConfig();
        state = {
          ...state,
          fuse: createFuse(nowMs, random, cfg.minMs, cfg.maxMs),
        };
        armTimer(nowMs);
      } else {
        const deadline = state.fuse.litAt + state.fuse.durationMs;
        const remaining = Math.max(0, deadline - nowMs);
        const extended = Math.min(fuseConfig.capMs, remaining + fuseConfig.extendMs);
        if (extended > remaining) {
          state = { ...state, fuse: { litAt: nowMs, durationMs: extended } };
          armTimer(nowMs);
        }
      }
    }
    maybeScheduleBotTurn();
    return {
      kind: 'accepted',
      holderId: result.holderId,
      nextHolderId: result.nextHolderId,
      word: result.word,
      pointsAwarded,
      turnMs,
      scoreTags,
      lifeRegained,
    };
  }

  function hasOtherConnectedHumans(excludeId?: string): boolean {
    for (const m of lobby.members.values()) {
      if (!m.isBot && m.id !== excludeId && m.socketId !== null && !suspended.has(m.id)) {
        return true;
      }
    }
    return false;
  }

  function suspendForRejoin(playerId: string, nowMs: number): void {
    suspended.add(playerId);
    clearForfeitTimer(playerId);
    if (!state || halted || lobby.phase !== 'running') return;
    if (!hasOtherConnectedHumans()) {
      pausedNoHumans = true;
      pausedRemainingFuseMs = Math.max(
        2_000,
        state.fuse.litAt + state.fuse.durationMs - nowMs,
      );
      clearTimer();
      clearBotTimer();
      clearChoice();
    }
  }

  function resumeFromRejoin(playerId: string, nowMs: number): void {
    suspended.delete(playerId);
    markReconnected(playerId, nowMs);
    if (!state || halted || lobby.phase !== 'running') return;
    if (pausedNoHumans) {
      pausedNoHumans = false;
      const resumeDuration = pausedRemainingFuseMs ?? fuseConfig.minMs;
      pausedRemainingFuseMs = null;
      state = {
        ...state,
        fuse: { litAt: nowMs, durationMs: resumeDuration },
      };
      turnStartedAtMs = nowMs;
      armTimer(nowMs);
      maybeScheduleBotTurn();
    }
  }

  function markDisconnected(playerId: string, nowMs: number): void {
    if (!state || !state.players[playerId]) return;
    const player = state.players[playerId];
    if (player.isBot) return;
    const hasBots = [...lobby.members.values()].some((m) => m.isBot);
    if (hasBots && !hasOtherConnectedHumans(playerId)) {
      suspendForRejoin(playerId, nowMs);
      return;
    }
    if (player.disconnectedAt !== null) return;
    state = {
      ...state,
      players: {
        ...state.players,
        [playerId]: { ...player, disconnectedAt: nowMs },
      },
    };
    const handle = schedule(() => {
      expireDisconnect(playerId, Date.now());
    }, allowanceMs);
    forfeitTimers.set(playerId, handle);
  }

  function markReconnected(playerId: string, nowMs: number): void {
    if (!state || !state.players[playerId]) return;
    const player = state.players[playerId];
    clearForfeitTimer(playerId);
    if (player.disconnectedAt === null) return;
    state = {
      ...state,
      players: {
        ...state.players,
        [playerId]: {
          ...player,
          disconnectedAt: null,
          disconnectedMs:
            player.disconnectedMs + Math.max(0, nowMs - player.disconnectedAt),
        },
      },
    };
  }

  function expireDisconnect(playerId: string, nowMs: number): boolean {
    clearForfeitTimer(playerId);
    if (!state || halted) return false;
    const player = state.players[playerId];
    if (!player || player.isBot || player.disconnectedAt === null || player.lives <= 0) return false;
    if (nowMs - player.disconnectedAt < allowanceMs) return false;

    const current = state;
    const wasHolder = current.holderId === playerId;
    const result = forfeitPlayer(current, playerId);
    if (result.kind === 'not-disconnected') return false;
    state = result.state;

    const nextHolderId = result.kind === 'forfeited' ? result.nextHolderId : null;

    if (checkMatchOver()) {
      // match ended
    } else if (result.kind === 'no-eligible-holder') {
      halted = true;
      clearTimer();
      clearMatchTimer();
      clearBotTimer();
    } else if (wasHolder) {
      state = issueSyllable(result.state, options.nextSyllable());
      maybeScheduleBotTurn();
    }

    options.onForfeit?.(playerId, nextHolderId);
    return true;
  }

  function forfeitNow(playerId: string, nowMs: number): boolean {
    if (!state || halted) return false;
    const player = state.players[playerId];
    if (!player || player.isBot || player.lives <= 0) return false;

    if (player.disconnectedAt === null) {
      markDisconnected(playerId, nowMs);
    }

    return expireDisconnect(playerId, nowMs + allowanceMs);
  }

  function toSnapshot(lobbyArg: Lobby): ClientSnapshot {
    const disguiseBots = lobbyArg.mode === 'public';
    const players: ClientPlayer[] = [...lobbyArg.members.values()]
      .sort((a, b) => a.joinedAtMs - b.joinedAtMs || (a.id < b.id ? -1 : 1))
      .map((member) => {
        const enginePlayer = state?.players[member.id];
        return {
          id: member.id,
          nickname: member.nickname,
          ...(member.avatarId ? { avatarId: member.avatarId } : {}),
          ...(member.avatarUrl ? { avatarUrl: member.avatarUrl } : {}),
          lives: enginePlayer?.lives ?? member.lives,
          score: scores.get(member.id) ?? 0,
          isBot: disguiseBots ? false : member.isBot,
          ...(!disguiseBots && member.botTier ? { botTier: member.botTier } : {}),
          ...(!disguiseBots && member.botGradeLabel ? { botGradeLabel: member.botGradeLabel } : {}),
          ...(!disguiseBots && member.botLevel !== undefined ? { botLevel: member.botLevel } : {}),
          ...(!disguiseBots && member.isBot
            ? { botRating: botRatings.get(member.id) ?? member.botRating }
            : {}),
          ...(!disguiseBots && member.botCountry ? { botCountry: member.botCountry } : {}),
          connected: member.isBot ? true : member.socketId !== null,
          ready: member.ready,
          isHost: lobbyArg.mode === 'public' ? false : member.id === lobbyArg.hostId,
          ...(suspended.has(member.id) ? { leftMatch: true } : {}),
        };
      });

    return {
      roomCode: lobbyArg.code,
      roomMode: lobbyArg.mode,
      minPlayersToStart: lobbyArg.minPlayersToStart,
      phase: lobbyArg.phase,
      players,
      holderId: state && !halted ? (waitForChoice ? waitForChoice.holderId : state.holderId) : null,
      round: state ? round + 1 : 0,
      settings: { ...lobbyArg.settings },
      countdownDurationMs: null,
      currentSyllable: state && !halted ? state.currentSyllable : null,
      fuseDurationMs:
        state && !halted && waitForChoice === null && lobbyArg.phase === 'running'
          ? state.fuse.durationMs
          : null,
      activeConstraintHint: state && !halted ? currentConstraintHint() : null,
      minWordLengthActive: activeMinWordLength(),
    };
  }

  return {
    startMatch,
    submitWord: submit,
    expireNow,
    actAsBotNow: actAsBot,
    chooseTarget: resolveChoice,
    isChoosing: () => waitForChoice !== null,
    currentHolderId: () => (state !== null && !halted ? state.holderId : null),
    suspendPlayer(playerId: string): void {
      suspended.add(playerId);
    },
    currentRound: () => round + 1,
    markDisconnected,
    markReconnected,
    suspendForRejoin,
    resumeFromRejoin,
    addLatePlayer,
    toSnapshot,
    expireDisconnect,
    forfeitNow,
    isRunning: () => state !== null && !halted && lobby.phase === 'running',
    dispose: () => {
      clearChoice();
      clearTimer();
      clearMatchTimer();
      clearAllForfeitTimers();
      clearBotTimer();
    },
  };
}
