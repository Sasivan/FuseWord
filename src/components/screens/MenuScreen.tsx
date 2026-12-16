import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  History,
  KeyRound,
  Pencil,
  Shuffle,
  Users,
} from 'lucide-react';
import type { ErrorCode, SessionHistoryItem } from '@fuseword/protocol';
import { getAvatarDataUri } from '../../lib/avatars.js';

export type MenuIntent =
  | { kind: 'quick-play' }
  | { kind: 'create' }
  | { kind: 'join'; roomCode: string }
  | { kind: 'custom' };

type MenuScreenProps = {
  nickname: string;
  avatarId?: string;
  connected: boolean;
  onChoose: (intent: MenuIntent) => void;
  onChangeName: () => void;
  onBack: () => void;
  onOpenHistory: () => void;
  lastError?: ErrorCode | null;
  initialRoomCode?: string;
  sessions: SessionHistoryItem[];
};

function menuErrorText(code: ErrorCode): string {
  switch (code) {
    case 'unknown-room':
      return 'Room code not found. Double-check the letters and try again.';
    case 'room-full':
      return 'That room is already full.';
    case 'match-already-running':
      return 'That match is locked while in progress.';
    case 'invalid-nickname':
      return 'Please pick a valid nickname first.';
    default:
      return 'Could not enter room. Please try again.';
  }
}

export function MenuScreen({
  nickname,
  avatarId,
  connected,
  onChoose,
  onChangeName,
  onBack,
  onOpenHistory,
  lastError,
  initialRoomCode = '',
  sessions,
}: MenuScreenProps) {
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const code = roomCode.trim().toUpperCase();
  const canJoin = connected && code.length > 0;

  const activeRoomsCount = sessions.filter((s) => s.status === 'active').length;
  const activePublicCount = sessions.filter(
    (s) => s.status === 'active' && s.roomMode === 'public',
  ).length;

  return (
    <main className="fw-page fw-menu-page fw-stack" aria-labelledby="fw-menu-title">
      <div className="fw-page-topbar">
        <div className="fw-nav-cluster">
          <button
            type="button"
            className="fw-backlink"
            onClick={onBack}
            aria-label="Go back"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Back</span>
          </button>
        </div>

        <div className="fw-identity-badge">
          <img
            src={getAvatarDataUri(avatarId)}
            alt=""
            className="fw-identity-badge__avatar"
          />
          <span className="fw-identity-badge__name">{nickname || 'Guest'}</span>
          <button
            type="button"
            className="fw-icon-box-btn"
            onClick={onChangeName}
            aria-label="Edit player name"
            title="Edit name"
          >
            <Pencil size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <header className="fw-menu-hero">
        <div className="fw-stack-sm">
          <p className="fw-kicker fw-kicker--red">Play Fuseword</p>
          <h1 id="fw-menu-title" className="fw-title">
            Choose a mode
          </h1>
          <p className="fw-body">
            Jump into a public table, solo against bots, or host custom rules.
          </p>
        </div>

        <button
          type="button"
          className="fw-btn fw-btn--ghost fw-btn--sm"
          onClick={onOpenHistory}
          aria-label="Open room and match history"
        >
          <History size={15} aria-hidden="true" />
          <span>
            History{activeRoomsCount > 0 ? ` (${activeRoomsCount} live)` : ''}
          </span>
        </button>
      </header>

      {lastError ? (
        <p className="fw-feedback-error" role="alert">
          {menuErrorText(lastError)}
        </p>
      ) : null}

      <section className="fw-menu-grid" aria-label="Game modes">
        <article className="fw-menu-card fw-menu-card--featured">
          <div className="fw-menu-card__top">
            <span className="fw-mode-card__icon" aria-hidden="true">
              <Shuffle size={18} />
            </span>
            <span className="fw-menu-card__eyebrow">
              {activePublicCount > 0 ? `${activePublicCount} public open` : '3–8 seats · Auto-start'}
            </span>
          </div>
          <div className="fw-menu-card__body">
            <h2 className="fw-h2">Random Match</h2>
            <p className="fw-body">
              Drop into an open public room. Starts as soon as 3 players join.
            </p>
          </div>
          <div className="fw-menu-card__foot">
            <button
              type="button"
              className="fw-btn fw-btn--primary fw-btn--block"
              disabled={!connected}
              onClick={() => onChoose({ kind: 'quick-play' })}
              aria-label="Join a random public match"
            >
              <span>Find Random Match</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        </article>

        <article className="fw-menu-card">
          <div className="fw-menu-card__top">
            <span className="fw-mode-card__icon" aria-hidden="true">
              <Bot size={18} />
            </span>
            <span className="fw-menu-card__eyebrow">1P Solo · Auto-scales</span>
          </div>
          <div className="fw-menu-card__body">
            <h2 className="fw-h2">Custom</h2>
            <p className="fw-body">
              Start in a 1P Solo lobby and add bots or tune rules on the fly.
            </p>
          </div>
          <div className="fw-menu-card__foot">
            <button
              type="button"
              className="fw-btn fw-btn--ghost fw-btn--block"
              disabled={!connected}
              onClick={() => onChoose({ kind: 'custom' })}
              aria-label="Open custom solo lobby"
            >
              <span>Open Custom Lobby</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        </article>

        <article className="fw-menu-card">
          <div className="fw-menu-card__top">
            <span className="fw-mode-card__icon" aria-hidden="true">
              <Users size={18} />
            </span>
            <span className="fw-menu-card__eyebrow">2–8 seats · Custom rules</span>
          </div>
          <div className="fw-menu-card__body">
            <h2 className="fw-h2">Private Room</h2>
            <p className="fw-body">
              Host friends with custom fuse pace, constraints, and ranked bots.
            </p>
          </div>
          <div className="fw-menu-card__foot">
            <button
              type="button"
              className="fw-btn fw-btn--ghost fw-btn--block"
              disabled={!connected}
              onClick={() => onChoose({ kind: 'create' })}
              aria-label="Create a multiplayer room"
            >
              <span>Create Room</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        </article>

        <article className="fw-menu-card">
          <div className="fw-menu-card__top">
            <span className="fw-mode-card__icon" aria-hidden="true">
              <KeyRound size={18} />
            </span>
            <span className="fw-menu-card__eyebrow">Invite · 6-character code</span>
          </div>
          <div className="fw-menu-card__body">
            <h2 className="fw-h2">Join by Code</h2>
            <p className="fw-body">
              Enter a room code from a friend or open History to rejoin a live session.
            </p>
          </div>
          <form
            className="fw-menu-card__foot"
            onSubmit={(event) => {
              event.preventDefault();
              if (canJoin) onChoose({ kind: 'join', roomCode: code });
            }}
          >
            <label className="fw-visually-hidden" htmlFor="fw-menu-room-code">
              Room code
            </label>
            <div className="fw-nickname-row">
              <input
                id="fw-menu-room-code"
                className="fw-input fw-mono"
                type="text"
                value={roomCode}
                onChange={(event) => setRoomCode(event.target.value)}
                placeholder="ABC123"
                maxLength={16}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                inputMode="text"
              />
              <button
                type="submit"
                className="fw-btn fw-btn--primary"
                disabled={!canJoin}
                aria-label="Join the room with this code"
              >
                Join
              </button>
            </div>
          </form>
        </article>
      </section>
    </main>
  );
}
