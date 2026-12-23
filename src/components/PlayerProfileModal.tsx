import { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  Check,
  Clock,
  History,
  Send,
  Sparkles,
  Trophy,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { PlayerAvatar } from './PlayerAvatar.js';
import { RankIcon } from './RankIcon.js';
import {
  acceptFriendRequest,
  declineOrCancelFriendRequest,
  deriveRankLabel,
  FAVORITE_MODE_OPTIONS,
  fetchMutualFriends,
  fetchPublicProfile,
  removeFriend,
  sendFriendRequest,
  type FriendItem,
  type PublicPlayerProfile,
  type SocialState,
} from '../lib/social.js';
import { fetchPublicMatchHistory, type PublicMatchSummary } from '../lib/matchArchive.js';
import { deriveLeagueLabelFromAggregate } from '../lib/league.js';
import { pushNotification } from '../lib/notifications.js';

export type ProfileModalTarget = {
  uid?: string | null;
  nickname: string;
  avatarId?: string;
  avatarUrl?: string;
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
  onRequestSignIn?: () => void;
  onClose: () => void;
};

function buildBotProfile(target: ProfileModalTarget): PublicPlayerProfile {
  return {
    uid: target.uid || `bot_${target.nickname.toLowerCase()}`,
    displayName: target.nickname,
    displayNameLower: target.nickname.toLowerCase(),
    avatarId: target.avatarId || 'bot-01',
    bio: 'Roche contender.',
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
  onRequestSignIn,
  onClose,
}: Omit<PlayerProfileModalProps, 'target'> & { target: ProfileModalTarget }) {
  const [resolved, setResolved] = useState<PublicPlayerProfile | null>(() =>
    target.isBot ? buildBotProfile(target) : null,
  );
  const [loading, setLoading] = useState(() => !target.isBot);
  const [extrasState, setExtrasState] = useState<{
    key: string;
    mutualFriends: FriendItem[];
    publicHistory: PublicMatchSummary[];
  }>({ key: '', mutualFriends: [], publicHistory: [] });
  const [busy, setBusy] = useState(false);
  const [notice, setNoticeRaw] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const setNotice = useCallback((next: { kind: 'ok' | 'err'; text: string } | null) => {
    setNoticeRaw(next);
    if (next) {
      pushNotification({
        sender: 'friends',
        senderLabel: target.nickname || 'Friends',
        kind: next.kind === 'err' ? 'error' : 'message',
        tone: next.kind === 'err' ? 'error' : 'success',
        title: next.kind === 'err' ? 'Friends action failed' : target.nickname || 'Friends',
        detail: next.text,
        avatarId: target.avatarId,
      });
    }
  }, [target.avatarId, target.nickname]);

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
            bio: 'Active Roche room contender.',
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

  const resolvedRealUid =
    resolved && !resolved.isBot && !resolved.uid.startsWith('guest_') ? resolved.uid : null;
  const extrasKey = myUid && resolvedRealUid ? `${myUid}::${resolvedRealUid}` : '';
  const mutualFriends = extrasState.key === extrasKey ? extrasState.mutualFriends : [];
  const publicHistory = extrasState.key === extrasKey ? extrasState.publicHistory : [];
  const extraLoading = Boolean(extrasKey) && extrasState.key !== extrasKey;

  useEffect(() => {
    if (!myUid || !resolvedRealUid) {
      return;
    }
    const currentKey = `${myUid}::${resolvedRealUid}`;
    let active = true;
    void Promise.all([
      resolvedRealUid !== myUid
        ? fetchMutualFriends(resolvedRealUid, social.friends)
        : Promise.resolve([]),
      fetchPublicMatchHistory(resolvedRealUid),
    ])
      .then(([mutual, history]) => {
        if (!active) return;
        setExtrasState({ key: currentKey, mutualFriends: mutual, publicHistory: history });
      })
      .catch(() => {
        if (!active) return;
        setExtrasState({ key: currentKey, mutualFriends: [], publicHistory: [] });
      });
    return () => {
      active = false;
    };
  }, [myUid, resolvedRealUid, social.friends]);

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

  const canInteractLive = Boolean(
    myUid && profile && !profile.isBot && !isSelf && !targetUid.startsWith('guest_'),
  );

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
        text: `Friend request sent to ${profile.displayName}.`,
      });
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
            <PlayerAvatar
              avatarId={profile?.avatarId ?? target.avatarId}
              avatarUrl={target.avatarUrl}
              alt=""
              className="fw-profile-avatar-lg fw-player-modal__avatar"
            />
            <div className="fw-player-modal__titles">
              <div className="fw-player-modal__name-row">
                <h2 id="fw-player-modal-name" className="fw-h2 fw-name-with-rank">
                  <span>{profile?.displayName ?? target.nickname}</span>
                  {myUid ? (
                    <RankIcon
                      tier={profile?.isBot ? (profile.botGradeLabel ?? 'bronze') : (profile?.rankLabel ?? 'unranked')}
                      size={18}
                      glow
                    />
                  ) : null}
                </h2>
                {profile?.isBot ? (
                  <span className="fw-player-tag">
                    <Bot size={12} aria-hidden="true" />
                    <span>{myUid ? (profile.botGradeLabel ?? 'Bot') : 'Bot'}</span>
                  </span>
                ) : myUid ? (
                  <span className="fw-player-tag">
                    <RankIcon tier={profile?.rankLabel ?? 'unranked'} size={13} />
                    <span>{profile?.rankLabel ?? 'Unranked'}</span>
                  </span>
                ) : null}
              </div>

              <div className="fw-player-modal__status-row">
                <span
                  className={`fw-presence-dot fw-presence-dot--${profile?.onlineStatus ?? 'online'}`}
                  aria-hidden="true"
                />
                <span className="fw-small">
                  {profile?.isBot
                    ? myUid
                      ? `${profile.botGradeLabel ?? 'Bronze'} Rank`
                      : 'AI Contender'
                    : isSelf
                      ? 'Your Public Profile'
                      : profile?.onlineStatus === 'in-lobby'
                        ? 'In Lobby'
                        : 'Player'}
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
                ) : !myUid ? (
                  <div className="fw-row-between" style={{ width: '100%', gap: 10 }}>
                    <span className="fw-small">Sign in to add friends or invite.</span>
                    {onRequestSignIn ? (
                      <button
                        type="button"
                        className="fw-btn fw-btn--ghost fw-btn--sm"
                        onClick={onRequestSignIn}
                      >
                        Sign in
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <p className="fw-small" style={{ margin: 0 }}>
                    <UserCheck size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6 }} />
                    Guest seat
                  </p>
                )}
              </div>
            ) : null}

            {!profile.isBot && myUid && resolvedRealUid ? (
              <div className="fw-player-modal__extras">
                {!isSelf ? (
                  <div className="fw-stack-sm">
                    <span className="fw-player-modal__section-label">
                      <Users size={13} aria-hidden="true" />
                      <span>Mutual Friends ({mutualFriends.length})</span>
                    </span>
                    {mutualFriends.length === 0 ? (
                      <p className="fw-small" style={{ margin: 0 }}>
                        {extraLoading ? 'Checking mutual friends…' : 'No mutual friends yet.'}
                      </p>
                    ) : (
                      <div className="fw-mutual-friends">
                        {mutualFriends.map((mf) => (
                          <div key={mf.uid} className="fw-mutual-chip">
                            <PlayerAvatar avatarId={mf.avatarId} alt="" className="fw-mutual-chip__avatar" />
                            <span className="fw-name-with-rank">
                              <span>{mf.displayName}</span>
                              <RankIcon
                                tier={deriveLeagueLabelFromAggregate(mf.wins, mf.bestScore, mf.matchesPlayed)}
                                size={12}
                              />
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : null}

                <div className="fw-stack-sm">
                  <span className="fw-player-modal__section-label">
                    <History size={13} aria-hidden="true" />
                    <span>Recent Matches ({publicHistory.length})</span>
                  </span>
                  {publicHistory.length === 0 ? (
                    <p className="fw-small" style={{ margin: 0 }}>
                      {extraLoading ? 'Loading match history…' : 'No public matches recorded yet.'}
                    </p>
                  ) : (
                    <ul className="fw-public-history-list">
                      {publicHistory.slice(0, 8).map((m) => (
                        <li
                          key={m.id}
                          className={
                            m.won
                              ? 'fw-public-history-row fw-public-history-row--win'
                              : 'fw-public-history-row'
                          }
                        >
                          <div className="fw-public-history-row__left">
                            <span className="fw-public-history-row__outcome">
                              {m.won ? 'Victory' : `#${m.rank}/${m.totalPlayers}`}
                            </span>
                            <span className="fw-small fw-mono">{m.roomCode}</span>
                            <span className="fw-small">
                              {m.rounds}r · {m.wordsPlayed}w
                            </span>
                          </div>
                          <span className="fw-mono fw-public-history-row__score">
                            {m.score.toLocaleString('en-US')} pts
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
