import { useEffect, useState } from 'react';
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

type GameOverModalProps = {
  snapshot: ClientSnapshot;
  myPlayerId: string | null;
  onSetReady: (ready: boolean) => void;
  onUpdateSettings: (settings: RoomSettings) => void;
  onReturnToLobby: () => void;
  onLeaveRoom: () => void;
};

export function GameOverModal({
  snapshot,
  myPlayerId,
  onSetReady,
  onUpdateSettings,
  onReturnToLobby,
  onLeaveRoom,
}: GameOverModalProps) {
  const [view, setView] = useState<'results' | 'settings'>('results');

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

  const [countdownState, setCountdownState] = useState<{
    key: string;
    left: number;
  } | null>(null);

  useEffect(() => {
    if (armingKey === null || countdownDuration === null) {
      return;
    }
    const startedAt = Date.now();
    const initTimer = window.setTimeout(() => {
      setCountdownState({
        key: armingKey,
        left: Math.ceil(countdownDuration / 1000),
      });
    }, 0);

    const interval = window.setInterval(() => {
      const elapsed = Math.max(0, Date.now() - startedAt);
      const remaining = Math.max(0, countdownDuration - elapsed);
      const nextSec = Math.ceil(remaining / 1000);
      setCountdownState((prev) =>
        prev && prev.key === armingKey && prev.left === nextSec
          ? prev
          : { key: armingKey, left: nextSec },
      );
      if (remaining <= 0) {
        window.clearInterval(interval);
      }
    }, 100);

    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, [armingKey, countdownDuration]);

  const countLeft =
    armingKey !== null && countdownState?.key === armingKey
      ? countdownState.left
      : armingKey !== null && countdownDuration !== null
        ? Math.ceil(countdownDuration / 1000)
        : null;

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
                          {player.nickname}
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
                  <button
                    type="button"
                    className={
                      me.ready
                        ? 'fw-icon-box-btn fw-icon-box-btn--active'
                        : 'fw-icon-box-btn'
                    }
                    aria-pressed={me.ready}
                    aria-label={me.ready ? 'Cancel ready' : 'Ready for rematch'}
                    title={me.ready ? 'Ready (click to cancel)' : 'Ready for rematch'}
                    onClick={() => onSetReady(!me.ready)}
                  >
                    <Check size={16} aria-hidden="true" />
                  </button>
                  <span
                    className="fw-ready-ratio fw-mono"
                    aria-label={`${readyCount} of ${totalCount} ready`}
                  >
                    {readyCount}/{totalCount}
                  </span>
                  {isArming ? (
                    <span
                      className="fw-countdown-num fw-mono"
                      aria-label={`Rematch starting in ${countLeft ?? 5} seconds`}
                    >
                      {countLeft ?? 5}s
                    </span>
                  ) : null}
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
