import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Crown,
  LayoutGrid,
  LogOut,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import type { ClientSnapshot, RoomSettings } from '@fuseword/protocol';
import type { UserGameHistoryEntry } from '../lib/cookies.js';
import {
  computeLeagueFromHistory,
  computeMatchRRDelta,
  getTierForRating,
  type LeagueTierDef,
} from '../lib/league.js';
import { PlayerAvatar } from './PlayerAvatar.js';
import { RankIcon } from './RankIcon.js';
import { LiquidPlayButton } from './LiquidPlayButton.js';
import { MatchRulesEditor } from './MatchRulesEditor.js';
import type { ProfileModalTarget } from './PlayerProfileModal.js';

type GameOverModalProps = {
  snapshot: ClientSnapshot;
  myPlayerId: string | null;
  onSetReady: (ready: boolean) => void;
  onStartMatch?: () => void;
  onUpdateSettings: (settings: RoomSettings) => void;
  onReturnToLobby: () => void;
  onLeaveRoom: () => void;
  onInspectPlayer?: (target: ProfileModalTarget) => void;
  isSignedIn?: boolean;
  uid?: string | null;
  onRequestSignIn?: () => void;
  matchHistory?: UserGameHistoryEntry[];
};

type LiveRankTransition = {
  key: string;
  placement: number;
  totalPlayers: number;
  wasUnranked: boolean;
  beforeRating: number;
  afterRating: number;
  deltaRR: number;
  beforeTier: LeagueTierDef;
  afterTier: LeagueTierDef;
  beforePct: number;
  afterPct: number;
  afterRawPoints: number;
  afterRawSpan: number;
  afterNextTier: LeagueTierDef | null;
  promoted: boolean;
  demoted: boolean;
};

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function LiveRankBar({ transition }: { transition: LiveRankTransition }) {
  const [animProgress, setAnimProgress] = useState(0);
  const [phase, setPhase] = useState<'before' | 'anim' | 'after'>('before');

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      const doneTimer = window.setTimeout(() => {
        setAnimProgress(1);
        setPhase('after');
      }, 0);
      return () => window.clearTimeout(doneTimer);
    }

    let rafId = 0;
    const startDelay = window.setTimeout(() => {
      setPhase('anim');
      const startedAt = performance.now();
      const duration = transition.promoted ? 1450 : 1200;
      const tick = (now: number) => {
        const raw = Math.min(1, Math.max(0, (now - startedAt) / duration));
        setAnimProgress(raw);
        if (raw < 1) {
          rafId = window.requestAnimationFrame(tick);
        } else {
          setPhase('after');
        }
      };
      rafId = window.requestAnimationFrame(tick);
    }, 240);

    return () => {
      window.clearTimeout(startDelay);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [transition.key, transition.promoted]);

  const eased = easeOutCubic(animProgress);
  const currentRating = Math.round(
    transition.beforeRating + (transition.afterRating - transition.beforeRating) * eased,
  );
  const currentDelta = Math.round(transition.deltaRR * eased);
  const isGain = transition.deltaRR > 0;
  const isLoss = transition.deltaRR < 0;

  let displayTier = transition.afterTier;
  let barBasePct = transition.afterPct;
  let gainWidthPct = 0;
  let lossLeftPct = 0;
  let lossWidthPct = 0;

  if (transition.promoted) {
    if (animProgress < 0.48) {
      displayTier = transition.wasUnranked ? transition.afterTier : transition.beforeTier;
      const localT = easeOutCubic(animProgress / 0.48);
      barBasePct = transition.beforePct;
      gainWidthPct = (100 - transition.beforePct) * localT;
    } else {
      displayTier = transition.afterTier;
      const localT = easeOutCubic((animProgress - 0.48) / 0.52);
      barBasePct = 0;
      gainWidthPct = transition.afterPct * localT;
    }
  } else if (transition.demoted) {
    if (animProgress < 0.4) {
      displayTier = transition.beforeTier;
      const localT = easeOutCubic(animProgress / 0.4);
      barBasePct = transition.beforePct * (1 - localT);
      lossLeftPct = barBasePct;
      lossWidthPct = transition.beforePct - barBasePct;
    } else {
      displayTier = transition.afterTier;
      const localT = easeOutCubic((animProgress - 0.4) / 0.6);
      barBasePct = 100 - (100 - transition.afterPct) * localT;
      lossLeftPct = barBasePct;
      lossWidthPct = 100 - barBasePct;
    }
  } else if (isGain) {
    displayTier = transition.afterTier;
    barBasePct = transition.beforePct;
    gainWidthPct = (transition.afterPct - transition.beforePct) * eased;
  } else if (isLoss) {
    displayTier = transition.afterTier;
    barBasePct = transition.beforePct - (transition.beforePct - transition.afterPct) * eased;
    lossLeftPct = barBasePct;
    lossWidthPct = transition.beforePct - barBasePct;
  } else {
    displayTier = transition.afterTier;
    barBasePct = transition.afterPct;
  }

  const headPct = Math.max(
    0,
    Math.min(100, isLoss ? barBasePct : barBasePct + gainWidthPct),
  );
  const deltaText =
    currentDelta > 0
      ? `+${currentDelta} RR`
      : currentDelta < 0
        ? `${currentDelta} RR`
        : '0 RR';

  const nextLabel = transition.afterNextTier
    ? `${transition.afterRawPoints.toLocaleString('en-US')} / ${transition.afterRawSpan.toLocaleString('en-US')} pts · Next: ${transition.afterNextTier.label}`
    : `${transition.afterRating.toLocaleString('en-US')} RR · Top Tier`;

  return (
    <section
      className={[
        'fw-go-rank',
        transition.promoted && phase === 'after' ? 'fw-go-rank--promoted' : '',
        transition.demoted && phase === 'after' ? 'fw-go-rank--demoted' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ '--go-rank-color': displayTier.color } as React.CSSProperties}
      aria-label="Live competitive rank update"
    >
      <div className="fw-go-rank__top">
        <div className="fw-go-rank__identity">
          <div
            className={
              transition.promoted && animProgress >= 0.48
                ? 'fw-go-rank__crest fw-go-rank__crest--pop'
                : 'fw-go-rank__crest'
            }
          >
            <RankIcon tier={displayTier.id} size={46} glow />
          </div>
          <div className="fw-go-rank__meta">
            <div className="fw-go-rank__kicker-row">
              <span className="fw-go-rank__placement fw-mono">
                #{transition.placement}/{transition.totalPlayers}
              </span>
              {transition.promoted && animProgress >= 0.48 ? (
                <span className="fw-go-rank__badge fw-go-rank__badge--up">
                  {transition.wasUnranked ? 'RANKED' : 'TIER UP'}
                </span>
              ) : transition.demoted && animProgress >= 0.4 ? (
                <span className="fw-go-rank__badge fw-go-rank__badge--down">
                  TIER DOWN
                </span>
              ) : null}
            </div>
            <div className="fw-go-rank__tier-row">
              <span className="fw-go-rank__tier" style={{ color: displayTier.color }}>
                {displayTier.label}
              </span>
              <span className="fw-go-rank__rating fw-mono">
                {currentRating.toLocaleString('en-US')} RR
              </span>
            </div>
          </div>
        </div>

        <div
          className={[
            'fw-go-rank__delta fw-mono',
            isGain
              ? 'fw-go-rank__delta--up'
              : isLoss
                ? 'fw-go-rank__delta--down'
                : 'fw-go-rank__delta--flat',
          ].join(' ')}
          aria-live="polite"
        >
          {isGain ? (
            <TrendingUp size={15} aria-hidden="true" />
          ) : isLoss ? (
            <TrendingDown size={15} aria-hidden="true" />
          ) : null}
          <span>{deltaText}</span>
        </div>
      </div>

      <div
        className="fw-go-rank__bar-wrap"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(headPct)}
        aria-label={`${displayTier.label} progress`}
      >
        <div className="fw-go-rank__bar">
          {barBasePct > 0 ? (
            <div
              className="fw-go-rank__fill"
              style={{ width: `${Math.max(0, Math.min(100, barBasePct))}%` }}
            />
          ) : null}
          {gainWidthPct > 0.1 ? (
            <div
              className="fw-go-rank__gain"
              style={{
                left: `${Math.max(0, Math.min(100, barBasePct))}%`,
                width: `${Math.max(0, Math.min(100 - barBasePct, gainWidthPct))}%`,
              }}
            />
          ) : null}
          {lossWidthPct > 0.1 ? (
            <div
              className="fw-go-rank__loss"
              style={{
                left: `${Math.max(0, Math.min(100, lossLeftPct))}%`,
                width: `${Math.max(0, Math.min(100 - lossLeftPct, lossWidthPct))}%`,
              }}
            />
          ) : null}
          <span
            className="fw-go-rank__spark"
            style={{ left: `${headPct}%` }}
            aria-hidden="true"
          />
        </div>
        <div className="fw-go-rank__caption fw-mono">
          <span>{nextLabel}</span>
          <span>{Math.round(headPct)}%</span>
        </div>
      </div>
    </section>
  );
}

export function GameOverModal({
  snapshot,
  myPlayerId,
  onSetReady,
  onStartMatch,
  onUpdateSettings,
  onReturnToLobby,
  onLeaveRoom,
  onInspectPlayer,
  isSignedIn = false,
  uid = null,
  onRequestSignIn,
  matchHistory = [],
}: GameOverModalProps) {
  const [view, setView] = useState<'results' | 'settings'>('results');
  const clickTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (clickTimerRef.current !== null) {
        window.clearTimeout(clickTimerRef.current);
      }
    };
  }, []);

  const players = snapshot.players;
  const me = players.find((p) => p.id === myPlayerId) ?? null;
  const isHost = me?.isHost ?? false;

  const ordered = useMemo(
    () =>
      [...players].sort((a, b) => {
        const aAlive = a.lives > 0 ? 1 : 0;
        const bAlive = b.lives > 0 ? 1 : 0;
        if (aAlive !== bAlive) return bAlive - aAlive;
        if (b.score !== a.score) return b.score - a.score;
        return b.lives - a.lives;
      }),
    [players],
  );

  const standing = players.filter((p) => p.lives > 0);
  const winner = standing.length === 1 ? standing[0] : ordered[0] ?? null;
  const iWon = Boolean(winner && winner.id === myPlayerId);

  const headline = iWon
    ? 'Victory'
    : winner
      ? `${winner.nickname} wins`
      : 'Match over';

  const readyCount = players.filter((p) => p.ready).length;
  const totalCount = players.length;
  const isArming = snapshot.countdownDurationMs !== null && snapshot.countdownDurationMs > 0;
  const countdownDuration = snapshot.countdownDurationMs;

  const armingKey =
    isArming && countdownDuration !== null
      ? `${countdownDuration}:${snapshot.round}:${readyCount}`
      : null;

  const matchKey = `${snapshot.roomCode}:${snapshot.round}`;

  const [liveRank] = useState<LiveRankTransition | null>(() => {
    if (!isSignedIn || !me) return null;

    const placement = Math.max(1, ordered.findIndex((p) => p.id === me.id) + 1);
    const botCount = players.filter((p) => p.isBot).length;
    const nowMs = Date.now();
    const recentIndex = matchHistory.findIndex(
      (item) =>
        item.roomCode === snapshot.roomCode &&
        !item.inProgress &&
        Math.abs(nowMs - item.playedAt) < 180_000,
    );

    let beforeRating = 0;
    let afterRating = 0;
    let wasUnranked = true;

    if (recentIndex >= 0) {
      const historyWithoutCurrent = matchHistory.filter((_, idx) => idx !== recentIndex);
      const before = computeLeagueFromHistory(historyWithoutCurrent);
      const after = computeLeagueFromHistory(matchHistory);
      wasUnranked = !before.ranked;
      beforeRating = before.rating;
      afterRating = after.rating;
    } else {
      const before = computeLeagueFromHistory(matchHistory);
      const provisional: UserGameHistoryEntry = {
        id: `provisional-${matchKey}`,
        roomCode: snapshot.roomCode,
        roomMode: snapshot.roomMode ?? 'private',
        playedAt: nowMs,
        durationSec: Math.max(60, snapshot.round * 15),
        score: me.score,
        won: iWon,
        rank: placement,
        totalPlayers: players.length,
        botCount,
        livesLeft: me.lives,
        rounds: snapshot.round,
        wordsPlayed: Math.max(1, Math.round(me.score / 18)),
        constraints: '',
        inProgress: false,
        standings: [],
      };
      const delta = computeMatchRRDelta(provisional, before.rating);
      wasUnranked = !before.ranked;
      beforeRating = before.rating;
      afterRating = delta.ratingAfter;
    }

    const beforeInfo = getTierForRating(beforeRating);
    const afterInfo = getTierForRating(afterRating);
    return {
      key: matchKey,
      placement,
      totalPlayers: players.length,
      wasUnranked,
      beforeRating,
      afterRating,
      deltaRR: afterRating - beforeRating,
      beforeTier: beforeInfo.tier,
      afterTier: afterInfo.tier,
      beforePct: wasUnranked ? 0 : beforeInfo.progressPct,
      afterPct: afterInfo.progressPct,
      afterRawPoints: afterInfo.rawTierPoints,
      afterRawSpan: afterInfo.rawTierSpan,
      afterNextTier: afterInfo.nextTier,
      promoted: wasUnranked || afterInfo.tierIndex > beforeInfo.tierIndex,
      demoted: !wasUnranked && afterInfo.tierIndex < beforeInfo.tierIndex,
    };
  });

  function handlePlayClick() {
    if (clickTimerRef.current !== null) {
      window.clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }
    clickTimerRef.current = window.setTimeout(() => {
      clickTimerRef.current = null;
      onSetReady(!(me?.ready ?? false));
    }, 210);
  }

  function handlePlayDoubleClick() {
    if (clickTimerRef.current !== null) {
      window.clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }
    if (isHost && onStartMatch) {
      onStartMatch();
    } else {
      onSetReady(!(me?.ready ?? false));
    }
  }

  return (
    <div
      className="fw-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fw-gameover-title"
    >
      <div className="fw-gameover-modal">
        <div className="fw-gameover-modal__head">
          <div className="fw-gameover-modal__title-group">
            <span className="fw-gameover-modal__eyebrow">
              <Trophy size={13} aria-hidden="true" />
              <span>Match Complete · Round {snapshot.round}</span>
            </span>
            <h2
              id="fw-gameover-title"
              className={
                iWon
                  ? 'fw-gameover-modal__title fw-gameover-modal__title--win'
                  : 'fw-gameover-modal__title'
              }
            >
              {view === 'settings' ? 'Match Settings' : headline}
            </h2>
            {view === 'results' && me ? (
              <p className="fw-small">
                Score:{' '}
                <strong className="fw-mono" style={{ color: 'var(--fw-text)' }}>
                  {me.score.toLocaleString('en-US')} pts
                </strong>
                {' · '}
                {me.lives > 0
                  ? `${me.lives} ${me.lives === 1 ? 'life' : 'lives'} left`
                  : 'Eliminated'}
              </p>
            ) : view === 'settings' ? (
              <p className="fw-small">
                {isHost
                  ? 'Updating rules resets ready timers.'
                  : 'Current rules configured by the host.'}
              </p>
            ) : null}
          </div>

          <button
            type="button"
            className={
              view === 'settings'
                ? 'fw-icon-box-btn fw-icon-box-btn--active'
                : 'fw-icon-box-btn'
            }
            aria-pressed={view === 'settings'}
            aria-label={view === 'settings' ? 'Back to match results' : 'Change match settings'}
            title={view === 'settings' ? 'Back to results' : 'Match settings'}
            onClick={() => setView((prev) => (prev === 'results' ? 'settings' : 'results'))}
          >
            {view === 'settings' ? (
              <ArrowLeft size={16} aria-hidden="true" />
            ) : (
              <SlidersHorizontal size={16} aria-hidden="true" />
            )}
          </button>
        </div>

        {view === 'settings' ? (
          <div className="fw-gameover-modal__body">
            <MatchRulesEditor
              settings={snapshot.settings}
              isHost={isHost}
              playerCount={players.length}
              onUpdateSettings={onUpdateSettings}
              compact
              isSignedIn={isSignedIn}
              uid={uid}
              onRequestSignIn={onRequestSignIn}
            />
            <div className="fw-gameover-bar">
              <button
                type="button"
                className="fw-icon-box-btn fw-icon-box-btn--active"
                onClick={() => setView('results')}
                aria-label="Done editing settings"
                title="Done"
              >
                <Check size={16} aria-hidden="true" />
              </button>
              {isHost ? (
                <button
                  type="button"
                  className="fw-icon-box-btn"
                  onClick={onReturnToLobby}
                  aria-label="Open full lobby"
                  title="Open full lobby"
                >
                  <LayoutGrid size={16} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="fw-gameover-modal__body">
            {isSignedIn && liveRank ? <LiveRankBar transition={liveRank} /> : null}

            <ol className="fw-gameover-standings" aria-label="Final standings">
              {ordered.map((player, index) => {
                const isWinner = winner?.id === player.id;
                return (
                  <li
                    key={player.id}
                    className={
                      isWinner
                        ? 'fw-gameover-row fw-gameover-row--winner'
                        : 'fw-gameover-row'
                    }
                  >
                    <div className="fw-gameover-row__left">
                      <span className="fw-gameover-row__rank fw-mono">#{index + 1}</span>
                      <PlayerAvatar
                        avatarId={player.avatarId}
                        avatarUrl={player.avatarUrl}
                        alt=""
                        className="fw-gameover-row__avatar"
                      />
                      <div className="fw-gameover-row__names">
                        <span className="fw-gameover-row__name">
                          {onInspectPlayer ? (
                            <button
                              type="button"
                              className="fw-player-link"
                              onClick={() =>
                                onInspectPlayer({
                                  nickname: player.nickname,
                                  avatarId: player.avatarId,
                                  avatarUrl: player.avatarUrl,
                                  isBot: player.isBot,
                                  botGradeLabel: player.botGradeLabel,
                                  botRating: player.botRating,
                                  score: player.score,
                                  lives: player.lives,
                                })
                              }
                            >
                              {player.nickname}
                            </button>
                          ) : (
                            player.nickname
                          )}
                          {isSignedIn && player.isBot ? (
                            <RankIcon
                              tier={player.botGradeLabel ?? player.botTier ?? 'bronze'}
                              size={14}
                              title={player.botGradeLabel ?? 'Bot'}
                            />
                          ) : null}
                          {player.id === myPlayerId ? ' (You)' : ''}
                          {player.isHost ? <Crown size={12} aria-label="Host" /> : null}
                        </span>
                        <span className="fw-gameover-row__meta">
                          {player.isBot
                            ? `${isSignedIn ? (player.botGradeLabel ?? 'Bot') : 'Bot'} · `
                            : ''}
                          {player.lives > 0
                            ? `${player.lives} ${player.lives === 1 ? 'life' : 'lives'}`
                            : 'Eliminated'}
                        </span>
                      </div>
                    </div>

                    <div className="fw-gameover-row__right">
                      <span className="fw-gameover-row__score fw-mono">
                        {player.score.toLocaleString('en-US')} PTS
                      </span>
                      {player.ready ? (
                        <Check
                          size={14}
                          className="fw-gameover-row__check"
                          aria-label="Ready"
                        />
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>

            <div className="fw-gameover-bar" role="status" aria-live="polite">
              {me ? (
                <div className="fw-ready-inline">
                  <LiquidPlayButton
                    size="sm"
                    armed={me.ready}
                    isArming={isArming}
                    durationMs={countdownDuration}
                    armingKey={armingKey}
                    label="Play"
                    ariaPressed={me.ready}
                    ariaLabel={
                      me.ready
                        ? `Rematch armed (${readyCount} of ${totalCount} ready). Click to cancel${isHost ? ', double-click to start immediately' : ''}`
                        : `Play rematch (${readyCount} of ${totalCount} ready). Click to arm seat${isHost ? ', double-click to start immediately' : ''}`
                    }
                    title={
                      isHost
                        ? 'Click to ready/unready · Double-click to start rematch immediately'
                        : 'Click to ready/unready for rematch'
                    }
                    onClick={handlePlayClick}
                    onDoubleClick={handlePlayDoubleClick}
                  />
                  <span
                    className="fw-ready-ratio fw-mono"
                    aria-label={`${readyCount} of ${totalCount} ready`}
                  >
                    {readyCount}/{totalCount}
                  </span>
                </div>
              ) : null}

              <div className="fw-gameover-bar__controls">
                {isHost ? (
                  <button
                    type="button"
                    className="fw-icon-box-btn"
                    onClick={onReturnToLobby}
                    aria-label="Return to lobby"
                    title="Lobby"
                  >
                    <LayoutGrid size={16} aria-hidden="true" />
                  </button>
                ) : null}

                <button
                  type="button"
                  className="fw-icon-box-btn"
                  onClick={onLeaveRoom}
                  aria-label="Leave room"
                  title="Leave room"
                >
                  <LogOut size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
