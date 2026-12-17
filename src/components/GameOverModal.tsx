import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Crown,
  LayoutGrid,
  LogOut,
  SlidersHorizontal,
  Trophy,
} from 'lucide-react';
import type { ClientSnapshot, RoomSettings } from '@fuseword/protocol';
import { getAvatarDataUri } from '../lib/avatars.js';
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
};

export function GameOverModal({
  snapshot,
  myPlayerId,
  onSetReady,
  onStartMatch,
  onUpdateSettings,
  onReturnToLobby,
  onLeaveRoom,
  onInspectPlayer,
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

  const ordered = [...players].sort((a, b) => {
    const aAlive = a.lives > 0 ? 1 : 0;
    const bAlive = b.lives > 0 ? 1 : 0;
    if (aAlive !== bAlive) return bAlive - aAlive;
    if (b.score !== a.score) return b.score - a.score;
    return b.lives - a.lives;
  });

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
                      <img
                        src={getAvatarDataUri(player.avatarId)}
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
                          {player.id === myPlayerId ? ' (You)' : ''}
                          {player.isHost ? <Crown size={12} aria-label="Host" /> : null}
                        </span>
                        <span className="fw-gameover-row__meta">
                          {player.isBot
                            ? `${player.botGradeLabel ?? 'Bot'}${player.botRating ? ` · ${player.botRating}` : player.botLevel ? ` · R${player.botLevel}` : ''} · `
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
                  <div
                    className={
                      isArming
                        ? 'fw-play-timer-wrap fw-play-timer-wrap--arming'
                        : 'fw-play-timer-wrap'
                    }
                  >
                    {isArming && countdownDuration !== null ? (
                      <svg
                        key={armingKey ?? 'rematch-arming'}
                        className="fw-play-timer-svg"
                        viewBox="0 0 132 44"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                      >
                        <rect
                          x="2"
                          y="2"
                          width="128"
                          height="40"
                          rx="8"
                          className="fw-play-timer-track"
                        />
                        <rect
                          x="2"
                          y="2"
                          width="128"
                          height="40"
                          rx="8"
                          pathLength={100}
                          className="fw-play-timer-fill"
                          style={{ animationDuration: `${countdownDuration}ms` }}
                        />
                      </svg>
                    ) : null}
                    <button
                      type="button"
                      className={
                        me.ready
                          ? 'fw-play-box fw-play-box--sm fw-play-box--active'
                          : 'fw-play-box fw-play-box--sm'
                      }
                      aria-pressed={me.ready}
                      aria-label={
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
                    >
                      <span>Play</span>
                    </button>
                  </div>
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
