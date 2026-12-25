import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Camera,
  Check,
  Clock,
  Eye,
  History,
  KeyRound,
  LogIn,
  LogOut,
  Mail,
  MessageSquare,
  Pencil,
  RefreshCw,
  Search,
  Send,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { UserGameHistoryEntry } from '../../lib/cookies.js';
import { findMatchArchive } from '../../lib/matchArchive.js';
import {
  CUSTOM_AVATAR_EVENT,
  getAvatarDataUri,
  loadAvatarSourceMode,
  loadCustomAvatarDataUrl,
  type AvatarSourceMode,
} from '../../lib/avatars.js';
import {
  ADMIN_EMAIL,
  formatAuthError,
  hasPasswordProvider,
  isAdminUser,
  refreshAuthUser,
  requestPasswordReset,
  resendVerificationEmail,
  signOutUser,
  updateAccountDisplayName,
  updateAccountEmail,
  updateAccountPassword,
  type UserProfileDoc,
} from '../../lib/firebase.js';
import { claimServerUsername, useUsernameAvailability } from '../../lib/usernameCheck.js';
import {
  computeLeagueFromHistory,
  deriveLeagueLabelFromAggregate,
  LEAGUE_TIERS,
} from '../../lib/league.js';
import { RankIcon } from '../RankIcon.js';
import { AvatarPickerModal } from '../AvatarPickerModal.js';
import {
  acceptFriendRequest,
  declineOrCancelFriendRequest,
  FAVORITE_MODE_OPTIONS,
  loadOwnProfilePreferences,
  removeFriend,
  respondToLobbyInvite,
  saveOwnProfilePreferences,
  searchPlayersByUsername,
  sendFriendRequest,
  syncMyPublicProfile,
  type LobbyInviteItem,
  type PublicPlayerProfile,
  type SocialState,
} from '../../lib/social.js';
import type { ProfileModalTarget } from '../PlayerProfileModal.js';
import { type AppThemeId } from '../../lib/light-mode.js';
import { FeedbackScreen } from './FeedbackScreen.js';
import { pushNotification } from '../../lib/notifications.js';

const AdminFeedbackScreen = lazy(() =>
  import('./AdminFeedbackScreen.js').then((m) => ({ default: m.AdminFeedbackScreen })),
);

type ProfileScreenProps = {
  user: User | null;
  profile: UserProfileDoc | null;
  nickname: string;
  avatarId: string;
  themeId?: AppThemeId;
  matchHistory: UserGameHistoryEntry[];
  currentRoomCode: string | null;
  social: SocialState;
  onRefreshSocial: () => Promise<void>;
  onOpenPlayerModal: (target: ProfileModalTarget) => void;
  onInviteToLobby: (targetUid: string, targetName: string) => Promise<void>;
  onAcceptLobbyInvite: (invite: LobbyInviteItem) => Promise<void>;
  onClearHistory: () => void;
  onOpenMatchReplay: (matchId: string) => void;
  onSelectAvatar: (avatarId: string) => void;
  onNicknameUpdated: (nextNickname: string) => void;
  onProfileReloaded: () => Promise<void>;
  onBack: () => void;
  initialSubView?: ProfileSubView;
};

type ProfileSubView = 'overview' | 'feedback' | 'admin';

function formatMatchDuration(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return mins > 0 ? `${mins}m ${rem}s` : `${rem}s`;
}

export function ProfileScreen({
  user,
  profile,
  nickname,
  avatarId,
  matchHistory,
  currentRoomCode,
  social,
  onRefreshSocial,
  onOpenPlayerModal,
  onInviteToLobby,
  onAcceptLobbyInvite,
  onClearHistory,
  onOpenMatchReplay,
  onSelectAvatar,
  onNicknameUpdated,
  onProfileReloaded,
  onBack,
  initialSubView,
}: ProfileScreenProps) {
  const [subView, setSubView] = useState<ProfileSubView>(initialSubView ?? 'overview');
  const [prevInitialSubView, setPrevInitialSubView] = useState<ProfileSubView | undefined>(
    initialSubView,
  );
  if (prevInitialSubView !== initialSubView) {
    setPrevInitialSubView(initialSubView);
    if (initialSubView) {
      setSubView(initialSubView);
    }
  }
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string | undefined>(() =>
    loadCustomAvatarDataUrl(user?.uid),
  );
  const [avatarSourceMode, setAvatarSourceMode] = useState<AvatarSourceMode>(() =>
    loadAvatarSourceMode(user?.uid),
  );
  const [selectedTierId, setSelectedTierId] = useState<string | null>(null);

  const [prefsUid, setPrefsUid] = useState<string | null>(user?.uid ?? null);
  const [profileNameInput, setProfileNameInput] = useState(
    profile?.displayName ?? user?.displayName ?? nickname,
  );
  const [bioInput, setBioInput] = useState(() => loadOwnProfilePreferences(user?.uid ?? null).bio);
  const [favoriteModeInput, setFavoriteModeInput] = useState(
    () => loadOwnProfilePreferences(user?.uid ?? null).favoriteMode,
  );
  const [bioBusy, setBioBusy] = useState(false);
  const [bioNotice, setBioNoticeRaw] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const setBioNotice = useCallback((next: { kind: 'ok' | 'err'; text: string } | null) => {
    setBioNoticeRaw(next);
    if (next) {
      pushNotification({
        sender: 'system',
        senderLabel: 'System',
        kind: next.kind === 'err' ? 'error' : 'message',
        tone: next.kind === 'err' ? 'error' : 'success',
        title: next.kind === 'err' ? 'Profile update failed' : 'Profile updated',
        detail: next.text,
      });
    }
  }, []);

  const currentUid = user?.uid ?? null;
  if (prefsUid !== currentUid) {
    setPrefsUid(currentUid);
    const nextPrefs = loadOwnProfilePreferences(currentUid);
    setBioInput(nextPrefs.bio);
    setFavoriteModeInput(nextPrefs.favoriteMode);
    setProfileNameInput(profile?.displayName ?? user?.displayName ?? nickname);
  }

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PublicPlayerProfile[]>([]);
  const [searchBusy, setSearchBusy] = useState(false);
  const [socialNotice, setSocialNoticeRaw] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const setSocialNotice = useCallback((next: { kind: 'ok' | 'err'; text: string } | null) => {
    setSocialNoticeRaw(next);
    if (next) {
      pushNotification({
        sender: 'friends',
        senderLabel: 'Friends',
        kind: next.kind === 'err' ? 'error' : 'message',
        tone: next.kind === 'err' ? 'error' : 'success',
        title: next.kind === 'err' ? 'Friends action failed' : 'Friends',
        detail: next.text,
      });
    }
  }, []);
  const [socialBusyId, setSocialBusyId] = useState<string | null>(null);

  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [credBusy, setCredBusy] = useState(false);
  const [credNotice, setCredNoticeRaw] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const setCredNotice = useCallback((next: { kind: 'ok' | 'err'; text: string } | null) => {
    setCredNoticeRaw(next);
    if (next) {
      pushNotification({
        sender: 'system',
        senderLabel: 'System',
        kind: next.kind === 'err' ? 'error' : 'message',
        tone: next.kind === 'err' ? 'error' : 'success',
        title: next.kind === 'err' ? 'Account security error' : 'Account security',
        detail: next.text,
      });
    }
  }, []);

  useEffect(() => {
    const syncCustom = () => {
      setCustomAvatarUrl(loadCustomAvatarDataUrl(user?.uid));
      setAvatarSourceMode(loadAvatarSourceMode(user?.uid));
    };
    syncCustom();
    window.addEventListener(CUSTOM_AVATAR_EVENT, syncCustom);
    return () => window.removeEventListener(CUSTOM_AVATAR_EVENT, syncCustom);
  }, [user?.uid]);

  const trimmedSearchQuery = searchQuery.trim();
  const visibleSearchResults = trimmedSearchQuery ? searchResults : [];
  const visibleSearchBusy = Boolean(trimmedSearchQuery) && searchBusy;

  useEffect(() => {
    let active = true;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (!active) return;
      setSearchBusy(true);
      void searchPlayersByUsername(trimmed, user?.uid ?? null)
        .then((results) => {
          if (active) setSearchResults(results);
        })
        .finally(() => {
          if (active) setSearchBusy(false);
        });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchQuery, user?.uid]);

  const recentOpponentNames = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    const myLower = (profile?.displayName ?? user?.displayName ?? nickname ?? '').trim().toLowerCase();
    for (const entry of matchHistory) {
      for (const s of entry.standings) {
        if (s.isBot) continue;
        const clean = s.name.trim();
        const key = clean.toLowerCase();
        if (!clean || key === myLower || seen.has(key)) continue;
        seen.add(key);
        out.push(clean);
        if (out.length >= 6) return out;
      }
    }
    return out;
  }, [matchHistory, nickname, profile?.displayName, user?.displayName]);

  const [heroAvatarFailedUrl, setHeroAvatarFailedUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!editProfileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [editProfileOpen]);
  const isAdmin = isAdminUser(user);
  const canManagePassword = hasPasswordProvider(user);
  const activeDisplayName = profile?.displayName ?? user?.displayName ?? (nickname || 'Player');
  const activeAvatarUri = getAvatarDataUri(avatarId);
  const heroAvatarUri =
    avatarSourceMode === 'catalog'
      ? activeAvatarUri
      : (customAvatarUrl ??
        (user?.photoURL && heroAvatarFailedUrl !== user.photoURL ? user.photoURL : activeAvatarUri));

  const computedLocalStats = useMemo(() => {
    if (profile) {
      return {
        bestScore: profile.bestScore,
        totalScore: profile.totalScore,
        matchesPlayed: profile.matchesPlayed,
        wins: profile.wins,
      };
    }
    const completed = matchHistory.filter((m) => !m.inProgress);
    const bestScore = completed.reduce((max, m) => Math.max(max, m.score), 0);
    const totalScore = completed.reduce((sum, m) => sum + m.score, 0);
    const wins = completed.filter((m) => m.won).length;
    return {
      bestScore,
      totalScore,
      matchesPlayed: completed.length,
      wins,
    };
  }, [profile, matchHistory]);

  const winRate =
    computedLocalStats.matchesPlayed > 0
      ? Math.round((computedLocalStats.wins / computedLocalStats.matchesPlayed) * 100)
      : 0;
  const league = useMemo(() => computeLeagueFromHistory(matchHistory), [matchHistory]);
  const rankLabel = league.tier.label;

  const cardNameTrimmed = profileNameInput.trim();
  const cardNameUnchanged =
    cardNameTrimmed.length >= 2 &&
    cardNameTrimmed.toLowerCase() === activeDisplayName.trim().toLowerCase();
  const cardNameCheck = useUsernameAvailability(profileNameInput, {
    uid: user?.uid ?? null,
    enabled: editProfileOpen,
  });

  if (subView === 'admin' && isAdmin) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
        <AdminFeedbackScreen
          adminEmail={user?.email ?? ADMIN_EMAIL}
          onBack={() => setSubView('overview')}
        />
      </Suspense>
    );
  }

  if (subView === 'feedback' && !isAdmin) {
    return (
      <FeedbackScreen
        user={user}
        displayName={activeDisplayName}
        onBack={() => setSubView('overview')}
      />
    );
  }

  async function handleSaveOwnPrefs(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBioBusy(true);
    setBioNotice(null);
    try {
      let nextDisplayName = activeDisplayName;
      if (!cardNameUnchanged) {
        if (cardNameCheck.status === 'taken' || cardNameCheck.status === 'invalid') {
          setBioNotice({
            kind: 'err',
            text: cardNameCheck.detailText || 'Choose a valid, available username.',
          });
          return;
        }
        const claim = await claimServerUsername(profileNameInput, activeDisplayName);
        if (!claim.ok) {
          setBioNotice({
            kind: 'err',
            text:
              claim.reason === 'taken'
                ? `"${cardNameTrimmed}" is already taken.`
                : 'Username must be 2–24 characters.',
          });
          return;
        }
        nextDisplayName = claim.displayName;
        onNicknameUpdated(nextDisplayName);
        if (user) {
          await updateAccountDisplayName(user, nextDisplayName, avatarId);
          await onProfileReloaded();
        }
      }

      const saved = saveOwnProfilePreferences(user?.uid ?? null, {
        bio: bioInput,
        favoriteMode: favoriteModeInput,
      });
      setBioInput(saved.bio);
      setFavoriteModeInput(saved.favoriteMode);
      if (user?.emailVerified && profile) {
        await syncMyPublicProfile({
          profile: { ...profile, displayName: nextDisplayName },
          bio: saved.bio,
          favoriteMode: saved.favoriteMode,
        });
      }
      setBioNotice({ kind: 'ok', text: 'Profile updated.' });
    } catch (error) {
      setBioNotice({
        kind: 'err',
        text: error instanceof Error ? error.message : 'Could not save profile changes.',
      });
    } finally {
      setBioBusy(false);
    }
  }

  async function handleSendRequestFromSearch(target: PublicPlayerProfile) {
    setSocialBusyId(target.uid);
    setSocialNotice(null);
    try {
      await sendFriendRequest({
        myUid: user?.uid ?? null,
        myName: activeDisplayName,
        myAvatarId: avatarId,
        target,
      });
      await onRefreshSocial();
      setSocialNotice({
        kind: 'ok',
        text: `Friend request sent to ${target.displayName}.`,
      });
    } catch (error) {
      setSocialNotice({
        kind: 'err',
        text: error instanceof Error ? error.message : 'Could not send request.',
      });
    } finally {
      setSocialBusyId(null);
    }
  }

  async function handleAcceptIncoming(req: SocialState['incomingRequests'][number]) {
    setSocialBusyId(req.id);
    setSocialNotice(null);
    try {
      await acceptFriendRequest({
        myUid: user?.uid ?? null,
        myName: activeDisplayName,
        myAvatarId: avatarId,
        request: req,
      });
      await onRefreshSocial();
      setSocialNotice({ kind: 'ok', text: `${req.fromName} is now your friend.` });
    } catch (error) {
      setSocialNotice({
        kind: 'err',
        text: error instanceof Error ? error.message : 'Could not accept friend request.',
      });
    } finally {
      setSocialBusyId(null);
    }
  }

  async function handleDeclineOrCancelReq(req: SocialState['incomingRequests'][number]) {
    setSocialBusyId(req.id);
    setSocialNotice(null);
    try {
      await declineOrCancelFriendRequest(user?.uid ?? null, req);
      await onRefreshSocial();
    } catch (error) {
      setSocialNotice({
        kind: 'err',
        text: error instanceof Error ? error.message : 'Could not update request.',
      });
    } finally {
      setSocialBusyId(null);
    }
  }

  async function handleRemoveFriendClick(friend: SocialState['friends'][number]) {
    setSocialBusyId(friend.uid);
    setSocialNotice(null);
    try {
      await removeFriend(user?.uid ?? null, friend);
      await onRefreshSocial();
      setSocialNotice({ kind: 'ok', text: `Removed ${friend.displayName}.` });
    } catch (error) {
      setSocialNotice({
        kind: 'err',
        text: error instanceof Error ? error.message : 'Could not remove friend.',
      });
    } finally {
      setSocialBusyId(null);
    }
  }

  async function handleInviteFriend(targetUid: string, targetName: string) {
    setSocialBusyId(targetUid);
    setSocialNotice(null);
    try {
      await onInviteToLobby(targetUid, targetName);
      setSocialNotice({
        kind: 'ok',
        text: currentRoomCode
          ? `Lobby invite sent to ${targetName} for room ${currentRoomCode}.`
          : `Lobby opened and invite sent to ${targetName}.`,
      });
    } catch (error) {
      setSocialNotice({
        kind: 'err',
        text: error instanceof Error ? error.message : 'Could not send lobby invite.',
      });
    } finally {
      setSocialBusyId(null);
    }
  }

  async function handleUpdateEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    setCredBusy(true);
    setCredNotice(null);
    try {
      await updateAccountEmail(user, emailPassword, newEmail);
      setNewEmail('');
      setEmailPassword('');
      setCredNotice({
        kind: 'ok',
        text: 'Verification link sent to your new email address. Confirm it to complete the update.',
      });
    } catch (error) {
      setCredNotice({ kind: 'err', text: formatAuthError(error).message });
    } finally {
      setCredBusy(false);
    }
  }

  async function handleUpdatePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    if (newPassword.length < 6) {
      setCredNotice({ kind: 'err', text: 'New password must be at least 6 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setCredNotice({ kind: 'err', text: 'New passwords do not match.' });
      return;
    }
    setCredBusy(true);
    setCredNotice(null);
    try {
      await updateAccountPassword(user, currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setCredNotice({ kind: 'ok', text: 'Password updated successfully.' });
    } catch (error) {
      setCredNotice({ kind: 'err', text: formatAuthError(error).message });
    } finally {
      setCredBusy(false);
    }
  }

  async function handleSendResetForCurrent() {
    if (!user?.email) return;
    setCredBusy(true);
    setCredNotice(null);
    try {
      await requestPasswordReset(user.email);
      setCredNotice({ kind: 'ok', text: `Password reset email sent to ${user.email}.` });
    } catch (error) {
      setCredNotice({ kind: 'err', text: formatAuthError(error).message });
    } finally {
      setCredBusy(false);
    }
  }

  async function handleResendVerification() {
    if (!user) return;
    setCredBusy(true);
    setCredNotice(null);
    try {
      await resendVerificationEmail(user);
      setCredNotice({ kind: 'ok', text: 'Verification email resent. Check your inbox.' });
    } catch (error) {
      setCredNotice({ kind: 'err', text: formatAuthError(error).message });
    } finally {
      setCredBusy(false);
    }
  }

  async function handleRefreshVerification() {
    if (!user) return;
    setCredBusy(true);
    setCredNotice(null);
    try {
      const updated = await refreshAuthUser(user);
      await onProfileReloaded();
      setCredNotice({
        kind: updated.emailVerified ? 'ok' : 'err',
        text: updated.emailVerified
          ? 'Email verified. Cloud profile and score sync are active.'
          : 'Email not verified yet. Open the link in your inbox, then refresh again.',
      });
    } catch (error) {
      setCredNotice({ kind: 'err', text: formatAuthError(error).message });
    } finally {
      setCredBusy(false);
    }
  }

  async function handleSignOut() {
    setCredBusy(true);
    try {
      setSubView('overview');
      await signOutUser();
    } finally {
      setCredBusy(false);
    }
  }

  return (
    <main className="fw-page fw-profile-page fw-stack" aria-labelledby="fw-profile-title">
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

        <div className="fw-nav-cluster">
          {isAdmin ? (
            <button
              type="button"
              className="fw-btn fw-btn--primary fw-btn--sm"
              onClick={() => setSubView('admin')}
              aria-label="Open admin feedback console"
              title="Admin Feedback Console"
            >
              <Shield size={14} aria-hidden="true" />
              <span>Admin Panel</span>
            </button>
          ) : (
            <button
              type="button"
              className="fw-icon-box-btn"
              onClick={() => setSubView('feedback')}
              aria-label="Open feedback page"
              title="Send Feedback"
            >
              <MessageSquare size={16} aria-hidden="true" />
            </button>
          )}

          {user ? (
            <button
              type="button"
              className="fw-icon-box-btn"
              onClick={handleSignOut}
              disabled={credBusy}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut size={16} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Own Profile Overview Hero */}
      <section className="fw-card fw-profile-hero" aria-label="Profile overview">
        <div className="fw-profile-hero__identity">
          <button
            type="button"
            className="fw-profile-avatar-btn"
            onClick={() => setAvatarPickerOpen(true)}
            aria-label="Change profile picture"
            title="Upload photo or choose avatar"
          >
            <img
              src={heroAvatarUri}
              alt={`${activeDisplayName}'s avatar`}
              className="fw-profile-avatar-lg"
              referrerPolicy="no-referrer"
              onError={() => {
                if (user?.photoURL) setHeroAvatarFailedUrl(user.photoURL);
              }}
            />
            <span className="fw-profile-avatar-btn__badge" aria-hidden="true">
              <Camera size={14} />
            </span>
          </button>
          <div className="fw-stack-sm" style={{ gap: 4 }}>
            <div className="fw-profile-hero__title-row">
              <h1 id="fw-profile-title" className="fw-h2">
                {activeDisplayName}
              </h1>
              {user ? (
                <span
                  className="fw-player-tag fw-league-badge"
                  style={{ borderColor: league.tier.color, color: league.tier.color }}
                >
                  <RankIcon tier={league.tier.id} size={14} />
                  <span>{rankLabel}</span>
                </span>
              ) : null}
            </div>
            <p className="fw-small" style={{ margin: 0 }}>
              {bioInput || 'Ready to defuse syllables under pressure.'}
            </p>
            <div className="fw-profile-hero__submeta">
              <span className="fw-profile-verify-tag">
                <ShieldCheck size={13} aria-hidden="true" />
                <span>
                  {user
                    ? user.emailVerified
                      ? user.email ?? 'Verified account'
                      : 'Email verification pending'
                    : 'Guest profile (sync on sign-in)'}
                </span>
              </span>
              <span className="fw-player-meta-cell">
                <Sparkles size={12} aria-hidden="true" />
                <span>{favoriteModeInput}</span>
              </span>
            </div>
          </div>
        </div>

        <div className="fw-profile-hero__right">
          <button
            type="button"
            className="fw-btn fw-btn--ghost fw-btn--sm"
            onClick={() => {
              setProfileNameInput(activeDisplayName);
              setBioNotice(null);
              setEditProfileOpen(true);
            }}
          >
            <Pencil size={13} aria-hidden="true" />
            <span>Edit Profile</span>
          </button>

          <dl className="fw-profile-stats" aria-label="Career statistics">
            <div className="fw-profile-stat">
              <dt>Best Score</dt>
              <dd className="fw-mono">{computedLocalStats.bestScore.toLocaleString('en-US')}</dd>
            </div>
            <div className="fw-profile-stat">
              <dt>Total Score</dt>
              <dd className="fw-mono">{computedLocalStats.totalScore.toLocaleString('en-US')}</dd>
            </div>
            <div className="fw-profile-stat">
              <dt>Matches</dt>
              <dd className="fw-mono">{computedLocalStats.matchesPlayed}</dd>
            </div>
            <div className="fw-profile-stat">
              <dt>Win Rate</dt>
              <dd className="fw-mono">{winRate}%</dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Competitive Valorant-Style League Showcase */}
      {user ? (() => {
        const inspectedTier = selectedTierId
          ? LEAGUE_TIERS.find((t) => t.id === selectedTierId) ?? null
          : null;
        const barAccent = inspectedTier ? inspectedTier.color : league.tier.color;
        let barLeftLabel = 'Unranked';
        let barRightLabel = 'Play a match to begin climbing';
        let barPct = league.progressPct;
        let barAriaLabel = 'Progress toward next league tier';

        if (inspectedTier) {
          barAriaLabel = `Progress toward ${inspectedTier.label}`;
          if (inspectedTier.minRating === 0) {
            barLeftLabel = `${inspectedTier.label} · Entry tier (0 pts)`;
            barRightLabel = league.ranked
              ? `Current: ${league.rating.toLocaleString('en-US')} RR (Unlocked)`
              : 'Finish 1 match or 45s+ to place';
            barPct = league.ranked ? 100 : 0;
          } else if (league.rating >= inspectedTier.minRating) {
            const surplus = league.rating - inspectedTier.minRating;
            barLeftLabel = `${inspectedTier.label} · Unlocked (${inspectedTier.minRating.toLocaleString('en-US')} pts)`;
            barRightLabel = `+${surplus.toLocaleString('en-US')} pts past ${inspectedTier.label} (100%)`;
            barPct = 100;
          } else {
            const needed = inspectedTier.minRating - league.rating;
            barPct = Math.max(0, Math.min(100, Math.round((league.rating / inspectedTier.minRating) * 100)));
            barLeftLabel = `${inspectedTier.label} · ${league.rating.toLocaleString('en-US')} / ${inspectedTier.minRating.toLocaleString('en-US')} pts`;
            barRightLabel = `Need ${needed.toLocaleString('en-US')} more pts (${barPct}%)`;
          }
        } else if (league.ranked) {
          barLeftLabel = `${league.tier.label} · ${league.rawTierPoints}/${league.rawTierSpan} pts`;
          barRightLabel = league.nextTier
            ? `Next: ${league.nextTier.label} (${league.progressPct}%)`
            : 'Apex Competitive Tier';
          barPct = league.progressPct;
        }

        return (
          <section
            className="fw-card fw-league-card fw-league-card--showcase"
            style={{ '--league-accent': barAccent } as React.CSSProperties}
            aria-label="Competitive league ranking"
          >
            <div className="fw-league-card__top">
              <div className="fw-league-card__tier">
                <div className="fw-league-crest-wrap" aria-hidden="true">
                  <RankIcon tier={(inspectedTier ?? league.tier).id} size={58} glow />
                </div>
                <div className="fw-stack-sm" style={{ gap: 3 }}>
                  <span className="fw-league-kicker">
                    {inspectedTier ? `Inspecting ${inspectedTier.label}` : 'Competitive Rating'}
                  </span>
                  <div className="fw-league-card__heading">
                    <h2 className="fw-league-tier-title" style={{ color: barAccent }}>
                      {league.tier.label}
                    </h2>
                    <span className="fw-league-rr-chip fw-mono">
                      {league.ranked
                        ? league.nextTier
                          ? `${league.tierRR} / 100 RR`
                          : `${league.rating.toLocaleString('en-US')} RR`
                        : 'Unranked'}
                    </span>
                    {league.lastDeltaRR !== null ? (
                      <span
                        className={
                          league.lastDeltaRR >= 0
                            ? 'fw-league-delta fw-league-delta--up fw-mono'
                            : 'fw-league-delta fw-league-delta--down fw-mono'
                        }
                      >
                        {league.lastDeltaRR >= 0 ? `+${league.lastDeltaRR}` : league.lastDeltaRR} RR
                      </span>
                    ) : null}
                  </div>
                  <p className="fw-small" style={{ margin: 0 }}>
                    {league.ranked
                      ? 'Click any rank below to inspect your tier progress.'
                      : 'Finish a match to place into Bronze and begin climbing.'}
                  </p>
                </div>
              </div>

              <dl className="fw-league-card__stats fw-league-stats-grid fw-league-stats-grid--3">
                <div className="fw-profile-stat fw-league-stat-box">
                  <dt>Relative Score</dt>
                  <dd className="fw-mono">{league.ranked ? `${league.relativeScore.toFixed(1)}` : '—'}</dd>
                </div>
                <div className="fw-profile-stat fw-league-stat-box">
                  <dt>Qualified</dt>
                  <dd className="fw-mono">{league.qualifyingMatches}</dd>
                </div>
                <div className="fw-profile-stat fw-league-stat-box">
                  <dt>Est. Climb</dt>
                  <dd className="fw-mono">
                    {league.nextTier && league.matchesToNextEstimate !== null
                      ? `~${league.matchesToNextEstimate}m`
                      : 'MAX'}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="fw-league-progress">
              <div className="fw-league-progress__labels fw-small fw-mono">
                <span>{barLeftLabel}</span>
                <span>{barRightLabel}</span>
              </div>
              <div
                className="fw-league-progress__track fw-league-progress__track--lg"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={barPct}
                aria-label={barAriaLabel}
              >
                <div
                  className="fw-league-progress__fill"
                  style={{ width: `${barPct}%`, backgroundColor: barAccent }}
                />
              </div>
            </div>

            {league.recentDeltas.length > 0 ? (
              <div className="fw-league-recent" aria-label="Recent RR changes">
                <span className="fw-small" style={{ fontWeight: 600 }}>Recent RR:</span>
                <div className="fw-league-recent__chips">
                  {league.recentDeltas.map((d) => (
                    <span
                      key={d.matchId}
                      className={
                        d.deltaRR >= 0
                          ? 'fw-league-recent__chip fw-league-recent__chip--up fw-mono'
                          : 'fw-league-recent__chip fw-league-recent__chip--down fw-mono'
                      }
                      title={`Rank #${d.rank}/${d.totalPlayers}`}
                    >
                      {d.deltaRR >= 0 ? `+${d.deltaRR}` : d.deltaRR}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="fw-league-ladder fw-league-ladder--crested" role="group" aria-label="League tiers">
              {LEAGUE_TIERS.map((tier, idx) => {
                const isCurrent = league.ranked && league.tier.id === tier.id;
                const isReached = league.ranked && idx <= league.tierIndex;
                const isInspected = selectedTierId === tier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    aria-pressed={isInspected}
                    onClick={() => setSelectedTierId((prev) => (prev === tier.id ? null : tier.id))}
                    className={[
                      'fw-league-step fw-league-step--crested fw-league-step--btn',
                      isReached ? 'fw-league-step--reached' : '',
                      isCurrent ? 'fw-league-step--current' : '',
                      isInspected ? 'fw-league-step--selected' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={
                      isInspected || isCurrent
                        ? { borderColor: tier.color, color: tier.color }
                        : undefined
                    }
                    title={`${tier.label} · starts at ${tier.minRating.toLocaleString('en-US')} pts`}
                  >
                    <RankIcon tier={tier.id} size={18} glow={isCurrent || isInspected} />
                    <span>{tier.label}</span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })() : null}

      {user && !user.emailVerified ? (
        <div className="fw-card fw-verify-banner" role="status">
          <p className="fw-small" style={{ color: 'var(--fw-text)' }}>
            Verify your email address to sync your public profile, friends, and match scores across devices.
          </p>
          <div className="fw-lobby__actions">
            <button
              type="button"
              className="fw-btn fw-btn--ghost fw-btn--sm"
              onClick={handleResendVerification}
              disabled={credBusy}
            >
              <Mail size={14} aria-hidden="true" />
              <span>Resend Email</span>
            </button>
            <button
              type="button"
              className="fw-btn fw-btn--primary fw-btn--sm"
              onClick={handleRefreshVerification}
              disabled={credBusy}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>Refresh Status</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Direct Section 1: Friends & Find Players (No Tabs) */}
      <div className="fw-stack">
          {socialNotice ? (
            <p
              className={socialNotice.kind === 'err' ? 'fw-feedback-error' : 'fw-feedback-ok'}
              role="status"
            >
              {socialNotice.text}
            </p>
          ) : null}

          {social.incomingInvites.length > 0 ? (
            <section className="fw-card fw-stack-sm" aria-label="Incoming lobby invitations">
              <div className="fw-row-between">
                <h2 className="fw-h3 fw-history__title">
                  <Send size={15} aria-hidden="true" />
                  <span>Lobby Requests ({social.incomingInvites.length})</span>
                </h2>
              </div>
              <ul className="fw-social-list">
                {social.incomingInvites.map((invite) => (
                  <li key={invite.id} className="fw-social-row fw-social-row--highlight">
                    <button
                      type="button"
                      className="fw-social-row__identity"
                      onClick={() =>
                        onOpenPlayerModal({
                          uid: invite.fromUid,
                          nickname: invite.fromName,
                          avatarId: invite.fromAvatarId,
                        })
                      }
                    >
                      <img
                        src={getAvatarDataUri(invite.fromAvatarId)}
                        alt=""
                        className="fw-social-avatar"
                      />
                      <span className="fw-social-row__text">
                        <span className="fw-social-row__name">{invite.fromName}</span>
                        <span className="fw-small fw-mono">
                          Room {invite.roomCode} · {invite.modeLabel}
                        </span>
                      </span>
                    </button>

                    <div className="fw-social-row__actions">
                      <button
                        type="button"
                        className="fw-btn fw-btn--primary fw-btn--sm"
                        onClick={() => void onAcceptLobbyInvite(invite)}
                      >
                        <LogIn size={13} aria-hidden="true" />
                        <span>Join</span>
                      </button>
                      <button
                        type="button"
                        className="fw-icon-box-btn"
                        onClick={() =>
                          void respondToLobbyInvite(invite, 'declined').then(onRefreshSocial)
                        }
                        aria-label={`Decline lobby invite from ${invite.fromName}`}
                        title="Decline"
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <div className="fw-profile-grid">
            {/* Friends Roster & Requests */}
            <section className="fw-card fw-stack" aria-label="Friends and requests">
              <div className="fw-row-between">
                <div className="fw-stack-sm" style={{ gap: 2 }}>
                  <h2 className="fw-h3 fw-history__title">
                    <Users size={16} aria-hidden="true" />
                    <span>Friends ({social.friends.length})</span>
                  </h2>
                  <p className="fw-small">
                    Click any name to inspect their profile or invite them into your lobby.
                  </p>
                </div>
                <button
                  type="button"
                  className="fw-icon-box-btn"
                  onClick={() => void onRefreshSocial()}
                  aria-label="Refresh friends and requests"
                  title="Refresh"
                >
                  <RefreshCw size={15} aria-hidden="true" />
                </button>
              </div>

              {social.incomingRequests.length > 0 ? (
                <div className="fw-stack-sm">
                  <span className="fw-field-label">
                    Incoming Friend Requests ({social.incomingRequests.length})
                  </span>
                  <ul className="fw-social-list">
                    {social.incomingRequests.map((req) => (
                      <li key={req.id} className="fw-social-row fw-social-row--highlight">
                        <button
                          type="button"
                          className="fw-social-row__identity"
                          onClick={() =>
                            onOpenPlayerModal({
                              uid: req.fromUid,
                              nickname: req.fromName,
                              avatarId: req.fromAvatarId,
                            })
                          }
                        >
                          <img
                            src={getAvatarDataUri(req.fromAvatarId)}
                            alt=""
                            className="fw-social-avatar"
                          />
                          <span className="fw-social-row__text">
                            <span className="fw-social-row__name">{req.fromName}</span>
                            <span className="fw-small">Wants to add you</span>
                          </span>
                        </button>
                        <div className="fw-social-row__actions">
                          <button
                            type="button"
                            className="fw-btn fw-btn--primary fw-btn--sm"
                            disabled={socialBusyId === req.id}
                            onClick={() => void handleAcceptIncoming(req)}
                          >
                            <Check size={13} aria-hidden="true" />
                            <span>Accept</span>
                          </button>
                          <button
                            type="button"
                            className="fw-icon-box-btn"
                            disabled={socialBusyId === req.id}
                            onClick={() => void handleDeclineOrCancelReq(req)}
                            aria-label={`Decline friend request from ${req.fromName}`}
                            title="Decline"
                          >
                            <X size={14} aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {social.friends.length === 0 ? (
                <p className="fw-history__empty">
                  No friends added yet. Search a username on the right to send your first request.
                </p>
              ) : (
                <ul className="fw-social-list fw-social-list--scroll">
                  {social.friends.map((friend) => (
                    <li key={friend.uid} className="fw-social-row">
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
                          <span className="fw-social-row__name fw-name-with-rank">
                            <span>{friend.displayName}</span>
                            {user ? (
                              <RankIcon
                                tier={deriveLeagueLabelFromAggregate(
                                  friend.wins,
                                  friend.bestScore,
                                  friend.matchesPlayed,
                                )}
                                size={14}
                              />
                            ) : null}
                          </span>
                          <span className="fw-small fw-mono">
                            Best {friend.bestScore.toLocaleString('en-US')} · {friend.wins}W
                          </span>
                        </span>
                      </button>

                      <div className="fw-social-row__actions">
                        <button
                          type="button"
                          className="fw-btn fw-btn--ghost fw-btn--sm"
                          disabled={socialBusyId === friend.uid}
                          onClick={() => void handleInviteFriend(friend.uid, friend.displayName)}
                          title={
                            currentRoomCode
                              ? `Invite ${friend.displayName} to room ${currentRoomCode}`
                              : `Create a lobby and invite ${friend.displayName}`
                          }
                        >
                          <Send size={13} aria-hidden="true" />
                          <span>{currentRoomCode ? 'Invite' : 'Lobby'}</span>
                        </button>
                        <button
                          type="button"
                          className="fw-icon-box-btn"
                          disabled={socialBusyId === friend.uid}
                          onClick={() => void handleRemoveFriendClick(friend)}
                          aria-label={`Remove ${friend.displayName} from friends`}
                          title="Remove friend"
                        >
                          <UserMinus size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {social.outgoingRequests.length > 0 ? (
                <div className="fw-stack-sm">
                  <span className="fw-field-label">
                    Sent Requests ({social.outgoingRequests.length})
                  </span>
                  <ul className="fw-social-list">
                    {social.outgoingRequests.map((req) => (
                      <li key={req.id} className="fw-social-row">
                        <button
                          type="button"
                          className="fw-social-row__identity"
                          onClick={() =>
                            onOpenPlayerModal({
                              uid: req.toUid,
                              nickname: req.toName,
                              avatarId: req.toAvatarId,
                            })
                          }
                        >
                          <img
                            src={getAvatarDataUri(req.toAvatarId)}
                            alt=""
                            className="fw-social-avatar"
                          />
                          <span className="fw-social-row__text">
                            <span className="fw-social-row__name">{req.toName}</span>
                            <span className="fw-small">Pending response</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          className="fw-btn fw-btn--ghost fw-btn--sm"
                          disabled={socialBusyId === req.id}
                          onClick={() => void handleDeclineOrCancelReq(req)}
                        >
                          <Clock size={12} aria-hidden="true" />
                          <span>Cancel</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>

            {/* Player Directory & Search */}
            <section className="fw-card fw-stack" aria-label="Search players">
              <div className="fw-stack-sm" style={{ gap: 2 }}>
                <h2 className="fw-h3 fw-history__title">
                  <Search size={16} aria-hidden="true" />
                  <span>Find Players</span>
                </h2>
                <p className="fw-small">
                  Search live players by username, view profiles, and send friend requests.
                </p>
              </div>

              <div className="fw-input-wrap">
                <input
                  type="search"
                  className="fw-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search username…"
                  aria-label="Search players by username"
                />
              </div>

              {!trimmedSearchQuery ? (
                <div className="fw-stack-sm">
                  <p className="fw-history__empty" style={{ margin: 0 }}>
                    Enter a username above to search for a player. Only matching accounts are shown.
                  </p>
                  {recentOpponentNames.length > 0 ? (
                    <div className="fw-stack-sm" style={{ gap: 6 }}>
                      <span className="fw-field-label" style={{ margin: 0 }}>
                        Seen in your match history
                      </span>
                      <div className="fw-recent-opponents">
                        {recentOpponentNames.map((name) => (
                          <button
                            key={name}
                            type="button"
                            className="fw-btn fw-btn--ghost fw-btn--sm"
                            onClick={() => setSearchQuery(name)}
                          >
                            {name}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : visibleSearchBusy && visibleSearchResults.length === 0 ? (
                <p className="fw-small">Searching players…</p>
              ) : visibleSearchResults.length === 0 ? (
                <p className="fw-history__empty">
                  No players found matching "{trimmedSearchQuery}".
                </p>
              ) : (
                <ul className="fw-social-list fw-social-list--scroll">
                  {visibleSearchResults.map((player) => {
                    const isFriend = social.friends.some((f) => f.uid === player.uid);
                    const isOutgoing = social.outgoingRequests.some((r) => r.toUid === player.uid);
                    const incoming = social.incomingRequests.find((r) => r.fromUid === player.uid);

                    return (
                      <li key={player.uid} className="fw-social-row">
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
                            <span className="fw-social-row__name fw-name-with-rank">
                              <span>{player.displayName}</span>
                              {user ? <RankIcon tier={player.rankLabel} size={14} /> : null}
                            </span>
                            <span className="fw-small fw-mono">
                              {user ? `${player.rankLabel} · ` : ''}Best {player.bestScore.toLocaleString('en-US')}
                            </span>
                          </span>
                        </button>

                        <div className="fw-social-row__actions">
                          {isFriend ? (
                            <button
                              type="button"
                              className="fw-btn fw-btn--ghost fw-btn--sm"
                              disabled={socialBusyId === player.uid}
                              onClick={() =>
                                void handleInviteFriend(player.uid, player.displayName)
                              }
                            >
                              <Send size={13} aria-hidden="true" />
                              <span>Invite</span>
                            </button>
                          ) : incoming ? (
                            <button
                              type="button"
                              className="fw-btn fw-btn--primary fw-btn--sm"
                              disabled={socialBusyId === incoming.id}
                              onClick={() => void handleAcceptIncoming(incoming)}
                            >
                              <Check size={13} aria-hidden="true" />
                              <span>Accept</span>
                            </button>
                          ) : isOutgoing ? (
                            <span className="fw-small fw-mono" style={{ paddingRight: 4 }}>
                              Pending
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="fw-btn fw-btn--primary fw-btn--sm"
                              disabled={socialBusyId === player.uid}
                              onClick={() => void handleSendRequestFromSearch(player)}
                            >
                              <UserPlus size={13} aria-hidden="true" />
                              <span>Add</span>
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      {/* Direct Section 2: Match History (No Tabs) */}
      <section className="fw-card fw-stack" aria-label="Saved match history">
          <div className="fw-row-between">
            <div className="fw-stack-sm" style={{ gap: 2 }}>
              <h2 className="fw-h3 fw-history__title">
                <History size={16} aria-hidden="true" />
                <span>Match History</span>
              </h2>
              <p className="fw-small">
                Click Snapshot on any match to inspect its final arena state and word log.
              </p>
            </div>
            {matchHistory.length > 0 ? (
              <button
                type="button"
                className="fw-icon-box-btn"
                onClick={onClearHistory}
                aria-label="Clear saved match history"
                title="Clear history"
              >
                <Trash2 size={15} aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {matchHistory.length === 0 ? (
            <p className="fw-history__empty">
              No completed matches recorded yet. Finish a match to save full stats here.
            </p>
          ) : (
            <ul className="fw-cookie-history">
              {matchHistory.map((item) => {
                const hasArchive = findMatchArchive(item.id) !== null;
                const rankDelta = league.deltasByMatchId[item.id] ?? null;
                const totalHumans = Math.max(1, (item.totalPlayers || 1) - (item.botCount || 0));
                return (
                  <li
                    key={item.id}
                    role={hasArchive ? 'button' : undefined}
                    tabIndex={hasArchive ? 0 : undefined}
                    onClick={hasArchive ? () => onOpenMatchReplay(item.id) : undefined}
                    onKeyDown={
                      hasArchive
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onOpenMatchReplay(item.id);
                            }
                          }
                        : undefined
                    }
                    aria-label={
                      hasArchive
                        ? `Open snapshot for match ${item.roomCode}`
                        : undefined
                    }
                    className={[
                      'fw-cookie-history__item',
                      item.won ? 'fw-cookie-history__item--win' : '',
                      hasArchive ? 'fw-cookie-history__item--clickable' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    <div className="fw-cookie-history__top">
                      <div className="fw-cookie-history__title-row">
                        <span className="fw-cookie-history__outcome">
                          {item.inProgress
                            ? 'In Progress'
                            : item.won
                              ? 'Victory'
                              : `Rank #${item.rank}/${item.totalPlayers}`}
                        </span>
                        {user ? (
                          rankDelta ? (
                            <span
                              className={
                                rankDelta.deltaRR >= 0
                                  ? 'fw-league-delta fw-league-delta--up fw-mono'
                                  : 'fw-league-delta fw-league-delta--down fw-mono'
                              }
                              title={`Placement #${rankDelta.rank}/${rankDelta.totalPlayers} · ${rankDelta.ratingAfter} RR after match`}
                            >
                              {rankDelta.deltaRR >= 0 ? `+${rankDelta.deltaRR}` : rankDelta.deltaRR} RR
                            </span>
                          ) : (
                            <span className="fw-cookie-history__unranked fw-mono">Unranked</span>
                          )
                        ) : null}
                        <span className="fw-cookie-history__code fw-mono">
                          {item.roomCode}
                        </span>
                        <span className="fw-small">
                          {item.roomMode === 'public' ? 'Random' : 'Private'} · {item.constraints}
                        </span>
                      </div>
                      <div className="fw-cookie-history__actions">
                        <span className="fw-cookie-history__score fw-mono">
                          {item.score.toLocaleString('en-US')} pts
                        </span>
                        {hasArchive ? (
                          <span className="fw-cookie-history__snap-cue">
                            <Eye size={13} aria-hidden="true" />
                            <span>Snapshot</span>
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="fw-cookie-history__meta">
                      <span>{new Date(item.playedAt).toLocaleString()}</span>
                      <span>·</span>
                      <span>{item.rounds} {item.rounds === 1 ? 'round' : 'rounds'}</span>
                      <span>·</span>
                      <span>{item.wordsPlayed} {item.wordsPlayed === 1 ? 'word' : 'words'}</span>
                      <span>·</span>
                      <span className="fw-mono">
                        {totalHumans} {totalHumans === 1 ? 'player' : 'players'}
                        {(item.botCount ?? 0) > 0 ? ` · ${item.botCount} bot${item.botCount === 1 ? '' : 's'}` : ''}
                      </span>
                      {user && rankDelta ? (
                        <>
                          <span>·</span>
                          <span className="fw-mono">→ {rankDelta.ratingAfter.toLocaleString('en-US')} RR</span>
                        </>
                      ) : null}
                      {item.bestWord ? (
                        <>
                          <span>·</span>
                          <span className="fw-mono">
                            Best: {item.bestWord}
                            {item.bestWordPts ? ` (+${item.bestWordPts})` : ''}
                          </span>
                        </>
                      ) : null}
                      <span>·</span>
                      <span>{formatMatchDuration(item.durationSec)}</span>
                      <span>·</span>
                      <span>
                        {item.livesLeft > 0
                          ? `${item.livesLeft} ${item.livesLeft === 1 ? 'life' : 'lives'} left`
                          : 'Eliminated'}
                      </span>
                    </div>

                    {item.standings.length > 0 ? (
                      <div className="fw-cookie-history__standings">
                        {item.standings.map((player, idx) => (
                          <span key={`${item.id}-${player.name}-${idx}`} className="fw-cookie-history__player">
                            <span className="fw-mono">#{idx + 1}</span> {player.name}
                            {user
                              ? player.botLabel
                                ? ` (${player.botLabel})`
                                : ''
                              : player.isBot
                                ? ' (Bot)'
                                : ''}:{' '}
                            <span className="fw-mono">{player.score}</span>{' '}
                            <span className={player.lives > 0 ? 'fw-cookie-history__alive' : 'fw-cookie-history__out'}>
                              ({player.lives > 0 ? `${player.lives}♥` : 'Out'})
                            </span>
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      {/* Rectangular Avatar Upload & Picker Popup */}
      <AvatarPickerModal
        open={avatarPickerOpen}
        uid={user?.uid ?? null}
        currentAvatarId={avatarId}
        currentAvatarUrl={
          avatarSourceMode === 'catalog'
            ? undefined
            : (customAvatarUrl ?? user?.photoURL ?? undefined)
        }
        googlePhotoUrl={user?.photoURL ?? null}
        onSelectAvatarId={(nextId) => onSelectAvatar(nextId)}
        onCustomAvatarChange={(nextUrl) => {
          setCustomAvatarUrl(nextUrl);
          setAvatarSourceMode(loadAvatarSourceMode(user?.uid));
        }}
        onClose={() => setAvatarPickerOpen(false)}
      />

      {/* Separate Edit Profile & Account Security Popup */}
      {editProfileOpen
        ? createPortal(
        <div
          className="fw-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fw-edit-profile-popup-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !bioBusy && !credBusy) {
              setEditProfileOpen(false);
            }
          }}
        >
          <div className="fw-modal fw-edit-profile-modal">
            <div className="fw-modal__head">
              <div>
                <h2 id="fw-edit-profile-popup-title" className="fw-h3">
                  Edit Profile
                </h2>
                <p className="fw-small">
                  Update your username, bio, favorite mode, or account security.
                </p>
              </div>
              <button
                type="button"
                className="fw-icon-box-btn"
                onClick={() => setEditProfileOpen(false)}
                aria-label="Close edit profile"
                disabled={bioBusy || credBusy}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="fw-edit-profile-modal__body">
              {bioNotice ? (
                <p
                  className={bioNotice.kind === 'err' ? 'fw-feedback-error' : 'fw-feedback-ok'}
                  role="status"
                >
                  {bioNotice.text}
                </p>
              ) : null}

              <form className="fw-stack-sm" onSubmit={handleSaveOwnPrefs}>
                <label className="fw-field-label" htmlFor="fw-profile-username">
                  Username
                </label>
                <div className="fw-input-wrap">
                  <input
                    id="fw-profile-username"
                    className={[
                      'fw-input',
                      cardNameUnchanged || cardNameCheck.status === 'valid' ? 'fw-input--valid' : '',
                      !cardNameUnchanged &&
                      (cardNameCheck.status === 'taken' || cardNameCheck.status === 'invalid')
                        ? 'fw-input--taken'
                        : '',
                      !cardNameUnchanged && cardNameCheck.status === 'taken' ? 'fw-input--has-tag' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    type="text"
                    required
                    minLength={2}
                    maxLength={24}
                    value={profileNameInput}
                    onChange={(e) => setProfileNameInput(e.target.value)}
                    placeholder="Enter a unique username"
                    disabled={bioBusy}
                  />
                  {!cardNameUnchanged && cardNameCheck.status === 'taken' ? (
                    <span className="fw-input-inline-status">Taken</span>
                  ) : null}
                </div>

                <label className="fw-field-label" htmlFor="fw-profile-bio">
                  Bio / Tagline
                </label>
                <textarea
                  id="fw-profile-bio"
                  className="fw-input fw-textarea"
                  rows={3}
                  maxLength={160}
                  value={bioInput}
                  onChange={(e) => setBioInput(e.target.value)}
                  placeholder="Share your Roche playstyle or favorite challenge…"
                  disabled={bioBusy}
                />

                <label className="fw-field-label" htmlFor="fw-profile-favmode">
                  Favorite Mode
                </label>
                <select
                  id="fw-profile-favmode"
                  className="fw-input"
                  value={favoriteModeInput}
                  onChange={(e) => setFavoriteModeInput(e.target.value)}
                  disabled={bioBusy}
                >
                  {FAVORITE_MODE_OPTIONS.map((mode) => (
                    <option key={mode} value={mode}>
                      {mode}
                    </option>
                  ))}
                </select>

                <div className="fw-modal__foot">
                  <button
                    type="button"
                    className="fw-btn fw-btn--ghost"
                    onClick={() => setEditProfileOpen(false)}
                    disabled={bioBusy}
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    className="fw-btn fw-btn--primary"
                    disabled={bioBusy}
                  >
                    <Check size={15} aria-hidden="true" />
                    <span>{bioBusy ? 'Saving…' : 'Save Changes'}</span>
                  </button>
                </div>
              </form>

              {user ? (
                <>
                  <hr className="fw-divider" />
                  <div className="fw-stack-sm">
                    <span className="fw-field-label">Account &amp; Security</span>
                    {credNotice ? (
                      <p
                        className={credNotice.kind === 'err' ? 'fw-feedback-error' : 'fw-feedback-ok'}
                        role="status"
                      >
                        {credNotice.text}
                      </p>
                    ) : null}
                    <div className="fw-edit-profile-email-row">
                      <span className="fw-small fw-mono">{user.email}</span>
                      <span className="fw-small">
                        {user.emailVerified ? 'Verified' : 'Unverified'}
                      </span>
                    </div>

                    {canManagePassword ? (
                      <>
                        <form className="fw-stack-sm fw-cred-section" onSubmit={handleUpdateEmail}>
                          <span className="fw-field-label">Change email address</span>
                          <input
                            className="fw-input"
                            type="email"
                            required
                            value={newEmail}
                            onChange={(e) => setNewEmail(e.target.value)}
                            placeholder="New email address"
                            autoComplete="email"
                            disabled={credBusy}
                          />
                          <input
                            className="fw-input"
                            type="password"
                            required
                            value={emailPassword}
                            onChange={(e) => setEmailPassword(e.target.value)}
                            placeholder="Current password"
                            autoComplete="current-password"
                            disabled={credBusy}
                          />
                          <button type="submit" className="fw-btn fw-btn--ghost fw-btn--sm" disabled={credBusy}>
                            <UserCheck size={14} aria-hidden="true" />
                            <span>Update Email</span>
                          </button>
                        </form>

                        <form className="fw-stack-sm fw-cred-section" onSubmit={handleUpdatePassword}>
                          <span className="fw-field-label">Change password</span>
                          <input
                            className="fw-input"
                            type="password"
                            required
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            placeholder="Current password"
                            autoComplete="current-password"
                            disabled={credBusy}
                          />
                          <input
                            className="fw-input"
                            type="password"
                            required
                            minLength={6}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="New password (min 6 chars)"
                            autoComplete="new-password"
                            disabled={credBusy}
                          />
                          <input
                            className="fw-input"
                            type="password"
                            required
                            minLength={6}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Confirm new password"
                            autoComplete="new-password"
                            disabled={credBusy}
                          />
                          <div className="fw-lobby__actions">
                            <button type="submit" className="fw-btn fw-btn--primary fw-btn--sm" disabled={credBusy}>
                              <KeyRound size={14} aria-hidden="true" />
                              <span>Update Password</span>
                            </button>
                            <button
                              type="button"
                              className="fw-btn fw-btn--ghost fw-btn--sm"
                              onClick={handleSendResetForCurrent}
                              disabled={credBusy}
                            >
                              Reset via Email
                            </button>
                          </div>
                        </form>
                      </>
                    ) : (
                      <p className="fw-small">
                        Signed in with Google. Manage your email and password through your Google account settings.
                      </p>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </main>
  );
}
