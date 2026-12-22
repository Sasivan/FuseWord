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
import type { UserGameHistoryEntry } from '../../lib/cookies.js';
import { getAvatarDataUri } from '../../lib/avatars.js';
import type { FriendItem, SocialState } from '../../lib/social.js';
import type { ProfileModalTarget } from '../PlayerProfileModal.js';
import { ShareRoomModal } from '../ShareRoomModal.js';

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
  isSignedIn?: boolean;
  onChoose: (intent: MenuIntent) => void;
  onBack: () => void;
  onOpenHistory: () => void;
  onOpenProfile?: () => void;
  onSignIn?: () => void;
  lastError?: ErrorCode | null;
  initialRoomCode?: string;
  sessions: SessionHistoryItem[];
  matchHistory?: UserGameHistoryEntry[];
  friends?: FriendItem[];
  onInspectFriend?: (target: ProfileModalTarget) => void;
  social?: SocialState;
  myUid?: string | null;
  myName?: string;
  myAvatarId?: string;
  onRefreshSocial?: () => Promise<void> | void;
  onInviteToLobby?: (targetUid: string, targetName: string) => Promise<void> | void;
  onRequestSignIn?: () => void;
};

const CODE_SLOTS = 6;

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
  connected,
  joinedRoomCodes = [],
  socialBadgeCount = 0,
  isSignedIn = false,
  onChoose,
  onBack,
  onOpenHistory,
  initialRoomCode = '',
  sessions,
  matchHistory = [],
  friends = [],
  onSignIn,
  social,
  myUid,
  myName,
  myAvatarId,
  onRefreshSocial,
  onInviteToLobby,
  onRequestSignIn,
  nickname,
}: MenuScreenProps) {
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [roomCode, setRoomCode] = useState(
    initialRoomCode
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, CODE_SLOTS),
  );
  const slotRefs = useRef<Array<HTMLInputElement | null>>([]);
  const code = roomCode.trim().toUpperCase();
  const canJoin = code.length > 0;

  const activePublicCount = sessions.filter(
    (s) =>
      s.status === 'active' &&
      s.roomMode === 'public' &&
      (s.connectedHumanCount === undefined || s.connectedHumanCount > 0),
  ).length;

  const recentLobbies = useMemo(() => {
    const joinedSet = new Set(joinedRoomCodes);
    return sessions
      .filter(
        (item) =>
          item.status === 'active' &&
          (item.connectedHumanCount === undefined || item.connectedHumanCount > 0),
      )
      .sort((a, b) => {
        const aMine = joinedSet.has(a.roomCode) ? 1 : 0;
        const bMine = joinedSet.has(b.roomCode) ? 1 : 0;
        if (aMine !== bMine) return bMine - aMine;
        return b.sessionSeq - a.sessionSeq;
      });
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

  const joinByCodeForm = (
    <form
      className="fw-menu-side-block"
      onSubmit={(event) => {
        event.preventDefault();
        if (canJoin) onChoose({ kind: 'join', roomCode: code });
      }}
    >
      <div className="fw-menu-card__top">
        <span className="fw-menu-card__kicker">Room Code</span>
        <span className="fw-mode-card__icon" aria-hidden="true">
          <KeyRound size={17} />
        </span>
      </div>
      <div className="fw-menu-card__body">
        <h2 className="fw-h2">Join by Code</h2>
        <p className="fw-body">Enter a 6-character code to jump into a lobby.</p>
      </div>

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

      <div className="fw-menu-card__foot">
        <button
          type="submit"
          className="fw-btn fw-btn--primary fw-btn--block"
          disabled={!canJoin}
          aria-label="Join the room with this code"
        >
          <span>{connected ? 'Join Room' : 'Connecting…'}</span>
          <ArrowRight size={15} aria-hidden="true" />
        </button>
      </div>
    </form>
  );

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

      <div className="fw-menu-shell">
        <section className="fw-menu-left" aria-label="Game modes">
          <header className="fw-menu-hero">
            <div className="fw-menu-hero__top">
              <span className="fw-menu-card__kicker">Play Hub · Roche</span>
              <span className="fw-menu-hero__meta fw-mono">1–8 Seats</span>
            </div>

            <div className="fw-menu-hero__content">
              <h1 id="fw-menu-title" className="fw-title fw-menu-hero__title">
                Choose a Mode
              </h1>
              <p className="fw-body fw-menu-hero__lead">
                Start a quick match, practice solo against bots, host a private table, or join friends with a room code.
              </p>
            </div>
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
                <h2 className="fw-h2">Quick Match</h2>
                <p className="fw-body">Join an open public room and play immediately.</p>
              </div>
              <button
                type="button"
                className="fw-btn fw-btn--primary fw-btn--sm fw-menu-random-btn"
                onClick={() => onChoose({ kind: 'quick-play' })}
                aria-label="Find an open public match"
              >
                <Shuffle size={14} aria-hidden="true" />
                <span>{connected ? 'Find Match' : 'Connecting…'}</span>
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

        <aside className="fw-menu-right" aria-label="Join room and recent sessions">
          <div className="fw-menu-card fw-menu-sidebar-card">
            {joinByCodeForm}

            <div className="fw-menu-side-sep" role="separator" />

            <div
              className={[
                'fw-menu-side-block',
                'fw-menu-side-block--recent',
                recentLobbies.length === 0 && matchHistory.length === 0
                  ? 'fw-menu-side-block--recent-empty'
                  : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <h2 className="fw-h3 fw-menu-side-heading">
                <History size={15} aria-hidden="true" />
                <span>Recent Sessions</span>
              </h2>

              {recentLobbies.length > 0 ? (
                <ul className="fw-menu-recent-list">
                  {recentLobbies.map((item) => {
                    const isActive = item.status === 'active';
                    return (
                      <li key={item.roomCode} className="fw-menu-recent-row">
                        <div className="fw-menu-recent-row__info">
                          <span className="fw-menu-recent-row__code fw-mono">
                            #{item.roomCode} ({item.roomMode === 'public' ? 'Public' : 'Private'})
                          </span>
                          <span className="fw-small">{sessionSubtitle(item)}</span>
                        </div>
                        {isActive ? (
                          <button
                            type="button"
                            className="fw-btn fw-btn--ghost fw-btn--sm"
                            onClick={() => onChoose({ kind: 'join', roomCode: item.roomCode })}
                          >
                            Join
                          </button>
                        ) : (
                          <span className="fw-small fw-mono">Over</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : matchHistory.length > 0 ? (
                <ul className="fw-menu-recent-list">
                  {matchHistory.slice(0, 3).map((item) => (
                    <li key={item.id} className="fw-menu-recent-row">
                      <div className="fw-menu-recent-row__info">
                        <span className="fw-menu-recent-row__code fw-mono">
                          #{item.roomCode} · {item.won ? 'Victory' : `Rank #${item.rank}/${item.totalPlayers}`}
                        </span>
                        <span className="fw-small">
                          {item.score.toLocaleString('en-US')} pts · {item.roomMode === 'public' ? 'Public' : 'Private'}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="fw-menu-recent-empty">
                  <p className="fw-small">No recent lobbies or matches yet.</p>
                </div>
              )}

              <button
                type="button"
                className="fw-menu-text-link"
                onClick={onOpenHistory}
                aria-label="Open room and match history"
              >
                <span>
                  Match History
                  {matchHistory.length > 0 ? ` (${matchHistory.length})` : ''}
                </span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>

            <div className="fw-menu-side-block fw-menu-side-block--friends">
              <div className="fw-menu-side-sep" role="separator" />
              <div className="fw-row-between">
                <h2 className="fw-h3 fw-menu-side-heading">
                  <Users size={15} aria-hidden="true" />
                  <span>Friends{friends.length > 0 ? ` (${friends.length})` : ''}</span>
                </h2>
                {friends.length > 0 ? (
                  <button
                    type="button"
                    className="fw-menu-mini-action"
                    onClick={() => setInviteModalOpen(true)}
                    aria-label="Find and invite friends"
                    title="Find and invite friends"
                  >
                    <UserPlus size={13} aria-hidden="true" />
                    <span>Invite{socialBadgeCount > 0 ? ` (${socialBadgeCount})` : ''}</span>
                  </button>
                ) : null}
              </div>

              {friends.length > 0 ? (
                <ul className="fw-menu-friends-list" aria-label="Friends list">
                  {friends.map((friend) => (
                    <li key={friend.uid} className="fw-menu-friend-row">
                      <button
                        type="button"
                        className="fw-menu-friend-btn"
                        onClick={() => setInviteModalOpen(true)}
                        aria-label={`Invite or connect with ${friend.displayName}`}
                      >
                        <span className="fw-menu-friend-avatar-wrap">
                          <img
                            src={getAvatarDataUri(friend.avatarId)}
                            alt=""
                            className="fw-menu-friend-avatar"
                          />
                          <span
                            className={`fw-presence-dot fw-presence-dot--${friend.onlineStatus}`}
                            aria-hidden="true"
                          />
                        </span>
                        <div className="fw-menu-friend-info">
                          <span className="fw-menu-friend-name">{friend.displayName}</span>
                          <span className="fw-small fw-menu-friend-status">
                            {friend.onlineStatus === 'in-lobby'
                              ? 'In Lobby'
                              : friend.onlineStatus === 'online'
                                ? 'Online'
                                : 'Offline'}
                          </span>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="fw-menu-friends-empty">
                  <p className="fw-small">No friends added yet.</p>
                  <button
                    type="button"
                    className="fw-btn fw-btn--primary fw-btn--block fw-menu-add-friends-btn"
                    onClick={() => setInviteModalOpen(true)}
                    aria-label="Find friends or send invites"
                  >
                    <UserPlus size={15} aria-hidden="true" />
                    <span>Find &amp; Invite Friends</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>

      <ShareRoomModal
        open={inviteModalOpen}
        roomCode={initialRoomCode || null}
        myUid={myUid}
        myName={myName ?? nickname}
        myAvatarId={myAvatarId}
        isSignedIn={isSignedIn}
        social={social}
        onRefreshSocial={onRefreshSocial}
        onInviteToLobby={onInviteToLobby}
        onRequestSignIn={() => {
          setInviteModalOpen(false);
          (onRequestSignIn ?? onSignIn)?.();
        }}
        onClose={() => setInviteModalOpen(false)}
      />
    </main>
  );
}
