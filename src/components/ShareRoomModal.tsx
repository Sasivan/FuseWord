import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Search,
  Send,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { DEFAULT_AVATAR_ID, getAvatarDataUri } from '../lib/avatars.js';
import {
  searchPlayersByUsername,
  sendFriendRequest,
  type PublicPlayerProfile,
  type SocialState,
} from '../lib/social.js';
import type { ProfileModalTarget } from './PlayerProfileModal.js';
import { pushNotification } from '../lib/notifications.js';

export type InviteFriendsSharedProps = {
  roomCode?: string | null;
  myUid?: string | null;
  myName?: string;
  myAvatarId?: string;
  isSignedIn?: boolean;
  social?: SocialState;
  onRefreshSocial?: () => Promise<void> | void;
  onInviteToLobby?: (targetUid: string, targetName: string) => Promise<void> | void;
  onOpenPlayerModal?: (target: ProfileModalTarget) => void;
  onRequestSignIn?: () => void;
};

type ShareRoomModalProps = InviteFriendsSharedProps & {
  open: boolean;
  roomCode?: string | null;
  onClose: () => void;
};

const EMPTY_SOCIAL: SocialState = {
  friends: [],
  incomingRequests: [],
  outgoingRequests: [],
  incomingInvites: [],
  sentInvites: [],
};

export function InviteFriendsPanel({
  roomCode = null,
  myUid = null,
  myName = 'Player',
  myAvatarId = DEFAULT_AVATAR_ID,
  isSignedIn,
  social = EMPTY_SOCIAL,
  onRefreshSocial,
  onInviteToLobby,
  onOpenPlayerModal,
  onRequestSignIn,
}: InviteFriendsSharedProps) {
  const signedIn = isSignedIn ?? Boolean(myUid);
  const [searchQuery, setSearchQuery] = useState('');
  const [results, setResults] = useState<PublicPlayerProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [invitedUids, setInvitedUids] = useState<Record<string, boolean>>({});
  const [feedback, setFeedbackRaw] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const setFeedback = useCallback((next: { kind: 'ok' | 'err'; text: string } | null) => {
    setFeedbackRaw(next);
    if (next) {
      pushNotification({
        sender: 'friends',
        senderLabel: 'Friends',
        kind: next.kind === 'err' ? 'error' : 'message',
        tone: next.kind === 'err' ? 'error' : 'success',
        title: next.kind === 'err' ? 'Invite failed' : 'Invite',
        detail: next.text,
      });
    }
  }, []);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setSearching(true);
      void searchPlayersByUsername(searchQuery, myUid)
        .then((list) => {
          if (!cancelled) {
            setResults(list);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setSearching(false);
          }
        });
    }, searchQuery.trim() ? 160 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [signedIn, searchQuery, myUid]);

  const friendUids = useMemo(
    () => new Set(social.friends.map((f) => f.uid)),
    [social.friends],
  );
  const outgoingRequestUids = useMemo(
    () => new Set(social.outgoingRequests.map((r) => r.toUid)),
    [social.outgoingRequests],
  );

  const filteredFriends = useMemo(() => {
    const clean = searchQuery.trim().toLowerCase();
    if (!clean) return social.friends;
    return social.friends.filter((f) => f.displayName.toLowerCase().includes(clean));
  }, [social.friends, searchQuery]);

  const discoveryPlayers = useMemo(
    () => results.filter((p) => !friendUids.has(p.uid)),
    [results, friendUids],
  );

  const cleanCode = roomCode?.trim() || '';

  function copyCode(value: string) {
    navigator.clipboard?.writeText(value);
    setCopiedCode(true);
    window.setTimeout(() => {
      setCopiedCode(false);
    }, 1800);
  }

  async function handleInvite(targetUid: string, targetName: string) {
    if (!onInviteToLobby) return;
    setBusyUid(`inv:${targetUid}`);
    setFeedback(null);
    try {
      await onInviteToLobby(targetUid, targetName);
      setInvitedUids((prev) => ({ ...prev, [targetUid]: true }));
      setFeedback({
        kind: 'ok',
        text: cleanCode
          ? `Invited ${targetName} to room #${cleanCode}.`
          : `Created a lobby and invited ${targetName}.`,
      });
    } catch (error) {
      setFeedback({
        kind: 'err',
        text: error instanceof Error ? error.message : `Could not invite ${targetName}.`,
      });
    } finally {
      setBusyUid(null);
    }
  }

  async function handleAddFriend(player: PublicPlayerProfile) {
    setBusyUid(`add:${player.uid}`);
    setFeedback(null);
    try {
      await sendFriendRequest({
        myUid,
        myName,
        myAvatarId,
        target: player,
      });
      await onRefreshSocial?.();
      setFeedback({
        kind: 'ok',
        text: `Friend request sent to ${player.displayName}.`,
      });
    } catch (error) {
      setFeedback({
        kind: 'err',
        text: error instanceof Error ? error.message : 'Could not send friend request.',
      });
    } finally {
      setBusyUid(null);
    }
  }

  if (!signedIn) {
    return (
      <div className="fw-invite-panel fw-stack-sm">
        {cleanCode ? (
          <div className="fw-share-field">
            <span className="fw-field-label">Room Code</span>
            <div className="fw-share-field__row">
              <code className="fw-share-field__code fw-mono">{cleanCode}</code>
              <button
                type="button"
                className={
                  copiedCode
                    ? 'fw-btn fw-btn--ready fw-btn--sm'
                    : 'fw-btn fw-btn--primary fw-btn--sm'
                }
                onClick={() => copyCode(cleanCode)}
              >
                {copiedCode ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
              </button>
            </div>
          </div>
        ) : (
          <p className="fw-small">Create or join a room to share its room code.</p>
        )}

        {onRequestSignIn ? (
          <div className="fw-invite-signin-bar">
            <button
              type="button"
              className="fw-btn fw-btn--ghost fw-btn--sm"
              onClick={onRequestSignIn}
            >
              Sign in for friends &amp; invites
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="fw-invite-panel fw-stack-sm">
      <div className="fw-invite-search">
        <Search size={15} className="fw-invite-search__icon" aria-hidden="true" />
        <input
          type="search"
          className="fw-input fw-invite-search__input"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Search players by username…"
          aria-label="Search players by username"
          autoComplete="off"
          spellCheck={false}
        />
      </div>

      {feedback ? (
        <p
          className={feedback.kind === 'ok' ? 'fw-feedback-ok' : 'fw-feedback-error'}
          role="status"
        >
          {feedback.text}
        </p>
      ) : null}

      <div className="fw-invite-section">
        <div className="fw-invite-section__head">
          <span className="fw-field-label">
            <Users size={13} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
            Friends ({filteredFriends.length})
          </span>
        </div>

        {filteredFriends.length === 0 ? (
          <p className="fw-small">
            {searchQuery.trim()
              ? 'No matching friends.'
              : 'No friends yet — search players below to add or invite.'}
          </p>
        ) : (
          <ul className="fw-social-list fw-invite-list">
            {filteredFriends.map((friend) => {
              const invited = Boolean(invitedUids[friend.uid]);
              const isBusy = busyUid === `inv:${friend.uid}`;
              return (
                <li key={friend.uid} className="fw-social-row">
                  {onOpenPlayerModal ? (
                    <button
                      type="button"
                      className="fw-social-row__identity"
                      onClick={() =>
                        onOpenPlayerModal({
                          uid: friend.uid,
                          nickname: friend.displayName,
                          avatarId: friend.avatarId,
                        })
                      }
                    >
                      <span className="fw-social-avatar-wrap">
                        <img
                          src={getAvatarDataUri(friend.avatarId)}
                          alt=""
                          className="fw-social-avatar"
                        />
                        <span
                          className={`fw-presence-dot fw-presence-dot--${friend.onlineStatus}`}
                          aria-hidden="true"
                        />
                      </span>
                      <span className="fw-social-row__text">
                        <span className="fw-social-row__name">{friend.displayName}</span>
                        <span className="fw-small">
                          {friend.onlineStatus === 'in-lobby'
                            ? 'In lobby'
                            : friend.onlineStatus === 'online'
                              ? 'Online'
                              : 'Offline'}
                        </span>
                      </span>
                    </button>
                  ) : (
                    <div className="fw-social-row__identity" style={{ cursor: 'default' }}>
                      <span className="fw-social-avatar-wrap">
                        <img
                          src={getAvatarDataUri(friend.avatarId)}
                          alt=""
                          className="fw-social-avatar"
                        />
                        <span
                          className={`fw-presence-dot fw-presence-dot--${friend.onlineStatus}`}
                          aria-hidden="true"
                        />
                      </span>
                      <span className="fw-social-row__text">
                        <span className="fw-social-row__name">{friend.displayName}</span>
                        <span className="fw-small">
                          {friend.onlineStatus === 'in-lobby'
                            ? 'In lobby'
                            : friend.onlineStatus === 'online'
                              ? 'Online'
                              : 'Offline'}
                        </span>
                      </span>
                    </div>
                  )}

                  {onInviteToLobby ? (
                    <button
                      type="button"
                      className={
                        invited
                          ? 'fw-btn fw-btn--ready fw-btn--sm'
                          : 'fw-btn fw-btn--primary fw-btn--sm'
                      }
                      disabled={isBusy}
                      onClick={() => void handleInvite(friend.uid, friend.displayName)}
                    >
                      {invited ? (
                        <>
                          <Check size={13} aria-hidden="true" />
                          <span>Invited</span>
                        </>
                      ) : (
                        <>
                          <Send size={13} aria-hidden="true" />
                          <span>{isBusy ? 'Sending…' : 'Invite'}</span>
                        </>
                      )}
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="fw-invite-section">
        <div className="fw-invite-section__head">
          <span className="fw-field-label">
            {searchQuery.trim() ? 'Matching Players' : 'Find Players'}
          </span>
          {searching ? <span className="fw-small">Searching…</span> : null}
        </div>

        {discoveryPlayers.length === 0 ? (
          <p className="fw-small">
            {searching ? 'Searching directory…' : 'No players matched that username.'}
          </p>
        ) : (
          <ul className="fw-social-list fw-invite-list">
            {discoveryPlayers.map((player) => {
              const invited = Boolean(invitedUids[player.uid]);
              const requested = outgoingRequestUids.has(player.uid);
              const invBusy = busyUid === `inv:${player.uid}`;
              const addBusy = busyUid === `add:${player.uid}`;
              return (
                <li key={player.uid} className="fw-social-row">
                  {onOpenPlayerModal ? (
                    <button
                      type="button"
                      className="fw-social-row__identity"
                      onClick={() =>
                        onOpenPlayerModal({
                          uid: player.uid,
                          nickname: player.displayName,
                          avatarId: player.avatarId,
                        })
                      }
                    >
                      <span className="fw-social-avatar-wrap">
                        <img
                          src={getAvatarDataUri(player.avatarId)}
                          alt=""
                          className="fw-social-avatar"
                        />
                        <span
                          className={`fw-presence-dot fw-presence-dot--${player.onlineStatus}`}
                          aria-hidden="true"
                        />
                      </span>
                      <span className="fw-social-row__text">
                        <span className="fw-social-row__name">{player.displayName}</span>
                        <span className="fw-small">
                          {signedIn ? `${player.rankLabel} · ` : ''}Best {player.bestScore}
                        </span>
                      </span>
                    </button>
                  ) : (
                    <div className="fw-social-row__identity" style={{ cursor: 'default' }}>
                      <span className="fw-social-avatar-wrap">
                        <img
                          src={getAvatarDataUri(player.avatarId)}
                          alt=""
                          className="fw-social-avatar"
                        />
                        <span
                          className={`fw-presence-dot fw-presence-dot--${player.onlineStatus}`}
                          aria-hidden="true"
                        />
                      </span>
                      <span className="fw-social-row__text">
                        <span className="fw-social-row__name">{player.displayName}</span>
                        <span className="fw-small">
                          {signedIn ? `${player.rankLabel} · ` : ''}Best {player.bestScore}
                        </span>
                      </span>
                    </div>
                  )}

                  <div className="fw-social-row__actions">
                    <button
                      type="button"
                      className="fw-btn fw-btn--ghost fw-btn--sm"
                      disabled={requested || addBusy}
                      onClick={() => void handleAddFriend(player)}
                      title={requested ? 'Friend request pending' : `Add ${player.displayName}`}
                    >
                      <UserPlus size={13} aria-hidden="true" />
                      <span>{requested ? 'Pending' : addBusy ? 'Sending…' : 'Add'}</span>
                    </button>
                    {onInviteToLobby ? (
                      <button
                        type="button"
                        className={
                          invited
                            ? 'fw-btn fw-btn--ready fw-btn--sm'
                            : 'fw-btn fw-btn--primary fw-btn--sm'
                        }
                        disabled={invBusy}
                        onClick={() => void handleInvite(player.uid, player.displayName)}
                      >
                        {invited ? (
                          <>
                            <Check size={13} aria-hidden="true" />
                            <span>Invited</span>
                          </>
                        ) : (
                          <span>{invBusy ? '…' : 'Invite'}</span>
                        )}
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {cleanCode ? (
        <div className="fw-invite-link-strip">
          <div className="fw-share-field">
            <span className="fw-field-label">Room Code</span>
            <div className="fw-share-field__row">
              <code className="fw-share-field__code fw-mono">{cleanCode}</code>
              <div className="fw-social-row__actions">
                <button
                  type="button"
                  className={
                    copiedCode
                      ? 'fw-btn fw-btn--ready fw-btn--sm'
                      : 'fw-btn fw-btn--primary fw-btn--sm'
                  }
                  onClick={() => copyCode(cleanCode)}
                >
                  {copiedCode ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                  <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function ShareRoomModal({
  open,
  roomCode,
  onClose,
  ...shared
}: ShareRoomModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLElement>('input, button')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fw-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        ref={panelRef}
        className="fw-modal-panel fw-share-modal fw-invite-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="fw-share-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="fw-modal-head">
          <div className="fw-stack-sm" style={{ gap: 2 }}>
            <h2 id="fw-share-title" className="fw-h2">
              {(shared.isSignedIn ?? Boolean(shared.myUid)) ? 'Invite Friends' : 'Share Room'}
            </h2>
          </div>
          <button
            type="button"
            className="fw-icon-box-btn fw-modal-close"
            onClick={onClose}
            aria-label="Close invite dialog"
            title="Close"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <InviteFriendsPanel roomCode={roomCode} {...shared} />
      </div>
    </div>
  );
}
