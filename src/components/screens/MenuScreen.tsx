import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  History,
  KeyRound,
  Shuffle,
  UserPlus,
  Users,
} from 'lucide-react';
import type { ErrorCode, SessionHistoryItem } from '@fuseword/protocol';

export type MenuIntent =
  | { kind: 'quick-play' }
  | { kind: 'create' }
  | { kind: 'join'; roomCode: string }
  | { kind: 'custom' };

type MenuScreenProps = {
  nickname: string;
  connected: boolean;
  joinedRoomCodes?: string[];
  socialBadgeCount?: number;
  onChoose: (intent: MenuIntent) => void;
  onBack: () => void;
  onOpenHistory: () => void;
  onOpenProfile: () => void;
  lastError?: ErrorCode | null;
  initialRoomCode?: string;
  sessions: SessionHistoryItem[];
};

const CODE_SLOTS = 6;

function menuErrorText(code: ErrorCode): string {
  switch (code) {
    case 'unknown-room':
      return 'Room code not found. Double-check the letters and try again.';
    case 'room-full':
      return 'That room is already full.';
    case 'match-already-running':
      return 'That match is locked while in progress.';
    case 'invalid-nickname':
      return 'Please pick a valid username first.';
    default:
      return 'Could not enter room. Please try again.';
  }
}

function sessionSubtitle(item: SessionHistoryItem): string {
  const modeLabel = item.roomMode === 'public' ? 'Public' : 'Private';
  const phaseText =
    item.status === 'over'
      ? 'Ended'
      : item.phase === 'running'
        ? `Round ${Math.max(1, item.round)}`
        : item.phase === 'countdown'
          ? 'Launching'
          : 'In Lobby';
  return `${modeLabel} · ${phaseText} · ${item.playerCount}/${item.maxPlayers} seats`;
}

export function MenuScreen({
  nickname,
  connected,
  joinedRoomCodes = [],
  socialBadgeCount = 0,
  onChoose,
  onBack,
  onOpenHistory,
  onOpenProfile,
  lastError,
  initialRoomCode = '',
  sessions,
}: MenuScreenProps) {
  const [roomCode, setRoomCode] = useState(
    initialRoomCode
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, CODE_SLOTS),
  );
  const slotRefs = useRef<Array<HTMLInputElement | null>>([]);
  const code = roomCode.trim().toUpperCase();
  const canJoin = connected && code.length > 0;

  const activePublicCount = sessions.filter(
    (s) => s.status === 'active' && s.roomMode === 'public',
  ).length;

  const recentLobbies = useMemo(() => {
    const joinedSet = new Set(joinedRoomCodes);
    return [...sessions]
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
        const aMine = joinedSet.has(a.roomCode) ? 1 : 0;
        const bMine = joinedSet.has(b.roomCode) ? 1 : 0;
        if (aMine !== bMine) return bMine - aMine;
        return b.sessionSeq - a.sessionSeq;
      })
      .slice(0, 2);
  }, [sessions, joinedRoomCodes]);

  const chars = Array.from({ length: CODE_SLOTS }, (_, i) => code[i] ?? '');

  function setSlotChar(index: number, raw: string) {
    const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleaned) {
      const nextArr = [...chars];
      nextArr[index] = '';
      setRoomCode(nextArr.join('').slice(0, CODE_SLOTS));
      return;
    }

    if (cleaned.length > 1) {
      const merged = (code.slice(0, index) + cleaned).slice(0, CODE_SLOTS);
      setRoomCode(merged);
      const focusIdx = Math.min(CODE_SLOTS - 1, merged.length);
      slotRefs.current[focusIdx]?.focus();
      return;
    }

    const nextArr = [...chars];
    nextArr[index] = cleaned;
    setRoomCode(nextArr.join('').slice(0, CODE_SLOTS));
    if (index < CODE_SLOTS - 1) {
      slotRefs.current[index + 1]?.focus();
    }
  }

  function handleSlotKeyDown(index: number, event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace') {
      if (!chars[index] && index > 0) {
        event.preventDefault();
        const nextArr = [...chars];
        nextArr[index - 1] = '';
        setRoomCode(nextArr.join('').slice(0, CODE_SLOTS));
        slotRefs.current[index - 1]?.focus();
      }
    } else if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      slotRefs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowRight' && index < CODE_SLOTS - 1) {
      event.preventDefault();
      slotRefs.current[index + 1]?.focus();
    }
  }

  return (
    <main className="fw-page fw-menu-page fw-stack" aria-labelledby="fw-menu-title">
      <div className="fw-page-topbar">
        <div className="fw-nav-cluster">
          <button
            type="button"
            className="fw-icon-box-btn"
            onClick={onBack}
            aria-label="Go back"
            title="Back"
          >
            <ArrowLeft size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      {lastError ? (
        <p className="fw-feedback-error" role="alert">
          {menuErrorText(lastError)}
        </p>
      ) : null}

      <div className="fw-menu-shell">
        <section className="fw-menu-left" aria-label="Game modes">
          <p className="fw-menu-section-label">GAME MODES</p>

          <header className="fw-stack-sm" style={{ gap: 4 }}>
            <p className="fw-kicker fw-kicker--red">Play Fuseword</p>
            <h1 id="fw-menu-title" className="fw-title">
              Choose a Mode
            </h1>
            <p className="fw-body">
              Public matchmaking, solo drills, or private friend rooms.
            </p>
          </header>

          <article className="fw-menu-card fw-menu-card--featured">
            <div className="fw-menu-card__top">
              <span className="fw-menu-card__kicker">
                {activePublicCount > 0
                  ? `${activePublicCount} open · 3–8 players`
                  : 'Quick Match · 3–8 players'}
              </span>
              <span className="fw-mode-card__icon" aria-hidden="true">
                <Shuffle size={17} />
              </span>
            </div>
            <div className="fw-menu-card__split">
              <div className="fw-menu-card__body">
                <h2 className="fw-h2">Random Match</h2>
                <p className="fw-body">Join an open public room.</p>
              </div>
              <button
                type="button"
                className="fw-btn fw-btn--primary fw-btn--sm fw-menu-random-btn"
                disabled={!connected}
                onClick={() => onChoose({ kind: 'quick-play' })}
                aria-label="Find a random public match"
              >
                <Shuffle size={14} aria-hidden="true" />
                <span>Find Match</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
          </article>

          <div className="fw-menu-subgrid">
            <article className="fw-menu-card">
              <div className="fw-menu-card__top">
                <span className="fw-menu-card__kicker">1P Solo · Practice</span>
                <span className="fw-mode-card__icon" aria-hidden="true">
                  <Bot size={17} />
                </span>
              </div>
              <div className="fw-menu-card__body">
                <h2 className="fw-h2">Custom Practice</h2>
                <p className="fw-body">Tune rules, fuse speed, and bots solo.</p>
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
                <span className="fw-menu-card__kicker">2–8 Seats · Private</span>
                <span className="fw-mode-card__icon" aria-hidden="true">
                  <Users size={17} />
                </span>
              </div>
              <div className="fw-menu-card__body">
                <h2 className="fw-h2">Private Room</h2>
                <p className="fw-body">Host custom games with friends and bots.</p>
              </div>
              <div className="fw-menu-card__foot">
                <button
                  type="button"
                  className="fw-btn fw-btn--ghost fw-btn--block"
                  disabled={!connected}
                  onClick={() => onChoose({ kind: 'create' })}
                  aria-label="Create a private multiplayer room"
                >
                  <span>Create Room</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            </article>
          </div>
        </section>

        <aside className="fw-menu-right" aria-label="Lobby and quick access">
          <p className="fw-menu-section-label">LOBBY &amp; QUICK ACCESS</p>

          <div className="fw-menu-card fw-menu-sidebar-card">
            <form
              className="fw-menu-side-block"
              onSubmit={(event) => {
                event.preventDefault();
                if (canJoin) onChoose({ kind: 'join', roomCode: code });
              }}
            >
              <span className="fw-menu-side-label">JOIN BY CODE</span>
              <h2 className="fw-h3 fw-menu-side-heading">
                <KeyRound size={15} aria-hidden="true" />
                <span>Join Room by Code</span>
              </h2>
              <p className="fw-small">Enter a 6-character room code.</p>

              <div
                className="fw-menu-code-slots"
                role="group"
                aria-label="6-character room code"
              >
                {chars.map((ch, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      slotRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="text"
                    maxLength={6}
                    value={ch}
                    placeholder={'ABC123'[idx]}
                    aria-label={`Room code character ${idx + 1}`}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    className="fw-menu-code-slot fw-mono"
                    onChange={(event) => setSlotChar(idx, event.target.value)}
                    onKeyDown={(event) => handleSlotKeyDown(idx, event)}
                    onFocus={(event) => event.currentTarget.select()}
                  />
                ))}
              </div>

              <button
                type="submit"
                className="fw-btn fw-btn--primary fw-btn--block"
                disabled={!canJoin}
                aria-label="Join the room with this code"
              >
                <span>Join Room</span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </form>

            <div className="fw-menu-side-sep" role="separator" />

            <div className="fw-menu-side-block">
              <span className="fw-menu-side-label">REJOIN RECENT ROOMS</span>
              <h2 className="fw-h3 fw-menu-side-heading">
                <History size={15} aria-hidden="true" />
                <span>Recent Lobbies</span>
              </h2>

              {recentLobbies.length === 0 ? (
                <p className="fw-small">No active lobbies yet.</p>
              ) : (
                <ul className="fw-menu-recent-list">
                  {recentLobbies.map((item) => {
                    const isActive = item.status === 'active';
                    return (
                      <li key={item.roomCode} className="fw-menu-recent-row">
                        <div className="fw-menu-recent-row__info">
                          <span className="fw-menu-recent-row__code fw-mono">
                            #{item.roomCode} ({item.roomMode === 'public' ? 'Random' : 'Private'})
                          </span>
                          <span className="fw-small">{sessionSubtitle(item)}</span>
                        </div>
                        {isActive ? (
                          <button
                            type="button"
                            className="fw-btn fw-btn--ghost fw-btn--sm"
                            disabled={!connected}
                            onClick={() => onChoose({ kind: 'join', roomCode: item.roomCode })}
                          >
                            Rejoin
                          </button>
                        ) : (
                          <span className="fw-small fw-mono">Over</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              <button
                type="button"
                className="fw-menu-text-link"
                onClick={onOpenHistory}
                aria-label="Open room and match history"
              >
                <span>View Match History</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>

            <div className="fw-menu-side-sep" role="separator" />

            <div className="fw-menu-side-block fw-menu-side-block--bottom">
              <span className="fw-menu-side-label">YOUR PARTY STATUS</span>
              <div className="fw-menu-party-info">
                <span className="fw-menu-party-info__host">
                  Player: {nickname || 'Guest'}
                </span>
                <span className="fw-small">
                  {connected ? 'Connected · Ready to play' : 'Connecting…'}
                </span>
              </div>
              <button
                type="button"
                className="fw-btn fw-btn--ghost fw-btn--block"
                onClick={onOpenProfile}
              >
                <UserPlus size={15} aria-hidden="true" />
                <span>
                  Friends &amp; Invites{socialBadgeCount > 0 ? ` (${socialBadgeCount})` : ''}
                </span>
              </button>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
