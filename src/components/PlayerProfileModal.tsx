import { useEffect, useState } from 'react';
import {
  Bot,
  Check,
  Clock,
  Send,
  Shield,
  Sparkles,
  Trophy,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { getAvatarDataUri } from '../lib/avatars.js';
import {
  acceptDemoOutgoingDemoSim,
  acceptFriendRequest,
  declineOrCancelFriendRequest,
  deriveRankLabel,
  FAVORITE_MODE_OPTIONS,
  fetchPublicProfile,
  isDemoUid,
  removeFriend,
  sendFriendRequest,
  type PublicPlayerProfile,
  type SocialState,
} from '../lib/social.js';

export type ProfileModalTarget = {
  uid?: string | null;
  nickname: string;
  avatarId?: string;
  isBot?: boolean;
  botGradeLabel?: string;
  botRating?: number;
  score?: number;
  lives?: number;
};

type PlayerProfileModalProps = {
  target: ProfileModalTarget | null;
  myUid: string | null;
  myName: string;
  myAvatarId: string;
  currentRoomCode: string | null;
  social: SocialState;
  onSocialUpdated: () => Promise<void>;
  onInviteToLobby: (targetUid: string, targetName: string) => Promise<void>;
  onClose: () => void;
};

function buildBotProfile(target: ProfileModalTarget): PublicPlayerProfile {
  return {
    uid: target.uid || `bot_${target.nickname.toLowerCase()}`,
    displayName: target.nickname,
    displayNameLower: target.nickname.toLowerCase(),
    avatarId: target.avatarId || 'bot-01',
    bio: `Automated Fuseword sparring contender (${target.botGradeLabel ?? 'Ranked'} tier).`,
    favoriteMode: 'Custom Bot Arena',
    rankLabel: target.botGradeLabel ?? 'Bot',
    bestScore: target.score ?? target.botRating ?? 0,
    totalScore: target.score ?? 0,
    matchesPlayed: 0,
    wins: 0,
    onlineStatus: 'online',
    isDemo: false,
    isBot: true,
    botGradeLabel: target.botGradeLabel,
    botRating: target.botRating,
  };
}

export function PlayerProfileModal(props: PlayerProfileModalProps) {
  if (!props.target) return null;
  const modalKey = `${props.target.uid ?? ''}::${props.target.nickname}::${props.target.isBot ? 'bot' : 'human'}`;
  return <PlayerProfileModalBody key={modalKey} {...props} target={props.target} />;
}

function PlayerProfileModalBody({
  target,
  myUid,
  myName,
  myAvatarId,
  currentRoomCode,
  social,
  onSocialUpdated,
  onInviteToLobby,
  onClose,
}: Omit<PlayerProfileModalProps, 'target'> & { target: ProfileModalTarget }) {
  const [resolved, setResolved] = useState<PublicPlayerProfile | null>(() =>
    target.isBot ? buildBotProfile(target) : null,
  );
  const [loading, setLoading] = useState(() => !target.isBot);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);

    if (target.isBot) {
      return () => {
        window.removeEventListener('keydown', onKey);
      };
    }

    let active = true;
    void fetchPublicProfile({ uid: target.uid, nickname: target.nickname })
      .then((found) => {
        if (!active) return;
        if (found) {
          setResolved(found);
        } else {
          const fallbackUid =
            target.uid || `guest_${target.nickname.trim().toLowerCase().replace(/[^a-z0-9]/g, '')}`;
          setResolved({
            uid: fallbackUid,
            displayName: target.nickname,
            displayNameLower: target.nickname.trim().toLowerCase(),
            avatarId: target.avatarId || 'adv-01',
            bio: 'Active Fuseword room contender.',
            favoriteMode: FAVORITE_MODE_OPTIONS[0],
            rankLabel: deriveRankLabel(0, target.score ?? 0),
            bestScore: target.score ?? 0,
            totalScore: target.score ?? 0,
            matchesPlayed: 0,
            wins: 0,
            onlineStatus: 'in-lobby',
            isDemo: false,
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      window.removeEventListener('keydown', onKey);
    };
  }, [target, onClose]);

  const profile = resolved;
  const targetUid = profile?.uid ?? target.uid ?? '';
  const isSelf =
    Boolean(myUid && targetUid === myUid) ||
    target.nickname.trim().toLowerCase() === myName.trim().toLowerCase();

  const existingFriend = social.friends.find(
    (f) =>
      f.uid === targetUid ||
      f.displayName.trim().toLowerCase() === target.nickname.trim().toLowerCase(),
  );
  const incomingReq = social.incomingRequests.find(
    (r) =>
      r.fromUid === targetUid ||
      r.fromName.trim().toLowerCase() === target.nickname.trim().toLowerCase(),
  );
  const outgoingReq = social.outgoingRequests.find(
    (r) =>
      r.toUid === targetUid ||
      r.toName.trim().toLowerCase() === target.nickname.trim().toLowerCase(),
  );

  const canInteractLive = Boolean(profile && !profile.isBot && !isSelf && (profile.isDemo || !targetUid.startsWith('guest_')));

  const winRate =
    profile && profile.matchesPlayed > 0
      ? Math.round((profile.wins / profile.matchesPlayed) * 100)
      : 0;

  async function handleAddFriend() {
    if (!profile) return;
    setBusy(true);
    setNotice(null);
    try {
      await sendFriendRequest({
        myUid,
        myName,
        myAvatarId,
        target: profile,
      });
      await onSocialUpdated();
      setNotice({
        kind: 'ok',
        text: isDemoUid(profile.uid)
          ? `Friend request sent to ${profile.displayName}.`
          : `Friend request sent to ${profile.displayName}.`,
      });
      if (isDemoUid(profile.uid)) {
        window.setTimeout(() => {
          void acceptDemoOutgoingDemoSim(myUid, profile.uid).then((accepted) => {
            if (accepted) {
              void onSocialUpdated();
            }
          });
        }, 1600);
      }
    } catch (error) {
      setNotice({
        kind: 'err',
        text: error instanceof Error ? error.message : 'Could not send friend request.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleAccept() {
    if (!incomingReq) return;
    setBusy(true);
    setNotice(null);
    try {
      await acceptFriendRequest({
        myUid,
        myName,
        myAvatarId,
        request: incomingReq,
      });
      await onSocialUpdated();
      setNotice({ kind: 'ok', text: `${incomingReq.fromName} added to your friends.` });
    } catch (error) {
      setNotice({
        kind: 'err',
        text: error instanceof Error ? error.message : 'Could not accept friend request.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeclineOrCancel(req: NonNullable<typeof incomingReq>) {
    setBusy(true);
    setNotice(null);
    try {
      await declineOrCancelFriendRequest(myUid, req);
      await onSocialUpdated();
    } catch (error) {
      setNotice({
        kind: 'err',
        text: error instanceof Error ? error.message : 'Could not update request.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveFriend() {
    if (!existingFriend) return;
    setBusy(true);
    setNotice(null);
    try {
      await removeFriend(myUid, existingFriend);
      await onSocialUpdated();
      setNotice({ kind: 'ok', text: `Removed ${existingFriend.displayName} from friends.` });
    } catch (error) {
      setNotice({
        kind: 'err',
        text: error instanceof Error ? error.message : 'Could not remove friend.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleLobbyInvite() {
    if (!profile) return;
    setBusy(true);
    setNotice(null);
    try {
      await onInviteToLobby(profile.uid, profile.displayName);
      setNotice({
        kind: 'ok',
        text: currentRoomCode
          ? `Lobby invite for room ${currentRoomCode} sent to ${profile.displayName}.`
          : `Created lobby and invited ${profile.displayName}.`,
      });
    } catch (error) {
      setNotice({
        kind: 'err',
        text: error instanceof Error ? error.message : 'Could not send lobby invite.',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fw-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="fw-modal-panel fw-player-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="fw-player-modal-name"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="fw-player-modal__head">
          <div className="fw-player-modal__identity">
            <img
              src={getAvatarDataUri(profile?.avatarId ?? target.avatarId)}
              alt=""
              className="fw-profile-avatar-lg fw-player-modal__avatar"
            />
            <div className="fw-player-modal__titles">
              <div className="fw-player-modal__name-row">
                <h2 id="fw-player-modal-name" className="fw-h2">
                  {profile?.displayName ?? target.nickname}
                </h2>
                {profile?.isBot ? (
                  <span className="fw-player-tag">
                    <Bot size={12} aria-hidden="true" />
                    <span>{profile.botGradeLabel ?? 'Bot'}</span>
                  </span>
                ) : (
                  <span className="fw-player-tag">
                    <Shield size={12} aria-hidden="true" />
                    <span>{profile?.rankLabel ?? 'Contender'}</span>
                  </span>
                )}
              </div>

              <div className="fw-player-modal__status-row">
                <span
                  className={`fw-presence-dot fw-presence-dot--${profile?.onlineStatus ?? 'online'}`}
                  aria-hidden="true"
                />
                <span className="fw-small">
                  {profile?.isBot
                    ? `AI Rating ${profile.botRating ?? 1200}`
                    : isSelf
                      ? 'Your Public Profile'
                      : profile?.isDemo
                        ? `${profile.onlineStatus === 'in-lobby' ? 'In Lobby' : profile.onlineStatus === 'online' ? 'Online' : 'Offline'} · Demo Player`
                        : profile?.onlineStatus === 'in-lobby'
                          ? 'In Lobby'
                          : 'Verified Player'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="fw-icon-box-btn"
            onClick={onClose}
            aria-label="Close player profile"
            title="Close"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {loading ? (
          <p className="fw-small">Loading player profile…</p>
        ) : profile ? (
          <div className="fw-stack">
            <p className="fw-player-modal__bio">
              {profile.bio || 'No bio set yet.'}
            </p>

            <div className="fw-player-modal__meta-strip">
              <span className="fw-player-meta-cell">
                <Sparkles size={13} aria-hidden="true" />
                <span>Mode: {profile.favoriteMode}</span>
              </span>
              {profile.bestWord ? (
                <span className="fw-player-meta-cell fw-mono">
                  <Trophy size={13} aria-hidden="true" />
                  <span>Best Word: {profile.bestWord}</span>
                </span>
              ) : null}
            </div>

            <dl className="fw-profile-stats fw-player-modal__stats" aria-label="Player statistics">
              <div className="fw-profile-stat">
                <dt>Best Score</dt>
                <dd className="fw-mono">{profile.bestScore.toLocaleString('en-US')}</dd>
              </div>
              <div className="fw-profile-stat">
                <dt>Total Score</dt>
                <dd className="fw-mono">{profile.totalScore.toLocaleString('en-US')}</dd>
              </div>
              <div className="fw-profile-stat">
                <dt>Matches</dt>
                <dd className="fw-mono">{profile.matchesPlayed}</dd>
              </div>
              <div className="fw-profile-stat">
                <dt>Win Rate</dt>
                <dd className="fw-mono">{winRate}%</dd>
              </div>
            </dl>

            {notice ? (
              <p
                className={notice.kind === 'err' ? 'fw-feedback-error' : 'fw-feedback-ok'}
                role="status"
              >
                {notice.text}
              </p>
            ) : null}

            {!profile.isBot && !isSelf ? (
              <div className="fw-player-modal__actions">
                {canInteractLive ? (
                  <>
                    {existingFriend ? (
                      <>
                        <button
                          type="button"
                          className="fw-btn fw-btn--primary"
                          disabled={busy}
                          onClick={handleLobbyInvite}
                        >
                          <Send size={14} aria-hidden="true" />
                          <span>{currentRoomCode ? 'Invite to Lobby' : 'Create & Invite'}</span>
                        </button>
                        <button
                          type="button"
                          className="fw-btn fw-btn--ghost"
                          disabled={busy}
                          onClick={handleRemoveFriend}
                        >
                          <UserMinus size={14} aria-hidden="true" />
                          <span>Unfriend</span>
                        </button>
                      </>
                    ) : incomingReq ? (
                      <>
                        <button
                          type="button"
                          className="fw-btn fw-btn--primary"
                          disabled={busy}
                          onClick={handleAccept}
                        >
                          <Check size={14} aria-hidden="true" />
                          <span>Accept Friend</span>
                        </button>
                        <button
                          type="button"
                          className="fw-btn fw-btn--ghost"
                          disabled={busy}
                          onClick={() => handleDeclineOrCancel(incomingReq)}
                        >
                          <X size={14} aria-hidden="true" />
                          <span>Decline</span>
                        </button>
                      </>
                    ) : outgoingReq ? (
                      <>
                        <button type="button" className="fw-btn fw-btn--ghost" disabled>
                          <Clock size={14} aria-hidden="true" />
                          <span>Request Pending</span>
                        </button>
                        <button
                          type="button"
                          className="fw-btn fw-btn--ghost"
                          disabled={busy}
                          onClick={() => handleDeclineOrCancel(outgoingReq)}
                        >
                          <span>Cancel</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="fw-btn fw-btn--primary"
                          disabled={busy}
                          onClick={handleAddFriend}
                        >
                          <UserPlus size={14} aria-hidden="true" />
                          <span>Add Friend</span>
                        </button>
                        <button
                          type="button"
                          className="fw-btn fw-btn--ghost"
                          disabled={busy}
                          onClick={handleLobbyInvite}
                        >
                          <Send size={14} aria-hidden="true" />
                          <span>Lobby Invite</span>
                        </button>
                      </>
                    )}
                  </>
                ) : (
                  <p className="fw-small" style={{ margin: 0 }}>
                    <UserCheck size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6 }} />
                    Guest seat in current room — signed-in players appear in search to add as friends.
                  </p>
                )}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
