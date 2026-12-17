import { useEffect, useMemo, useState } from 'react';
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
  AVATAR_CATALOG,
  AVATAR_PACKS,
  getAvatarDataUri,
  type AvatarPackKey,
} from '../../lib/avatars.js';
import {
  ADMIN_EMAIL,
  FIREBASE_AUTH_PROVIDERS_URL,
  formatAuthError,
  hasPasswordProvider,
  isAdminUser,
  refreshAuthUser,
  requestPasswordReset,
  resendVerificationEmail,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
  signUpWithEmail,
  updateAccountDisplayName,
  updateAccountEmail,
  updateAccountPassword,
  type UserProfileDoc,
} from '../../lib/firebase.js';
import { claimServerUsername, useUsernameAvailability } from '../../lib/usernameCheck.js';
import {
  acceptDemoOutgoingDemoSim,
  acceptFriendRequest,
  declineOrCancelFriendRequest,
  DEMO_PLAYERS,
  deriveRankLabel,
  FAVORITE_MODE_OPTIONS,
  isDemoUid,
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
import { getTheme, type AppThemeId } from '../../lib/light-mode.js';
import { ExportScreenshotsPanel } from '../ExportScreenshotsPanel.js';
import { FeedbackScreen } from './FeedbackScreen.js';
import { AdminFeedbackScreen } from './AdminFeedbackScreen.js';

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
};

type AuthTab = 'signin' | 'signup' | 'forgot';
type ProfileTab = 'social' | 'customize' | 'history' | 'export' | 'account';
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
  themeId,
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
}: ProfileScreenProps) {
  const [subView, setSubView] = useState<ProfileSubView>('overview');
  const [activeTab, setActiveTab] = useState<ProfileTab>('social');
  const [authTab, setAuthTab] = useState<AuthTab>('signin');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState(nickname);
  const [authBusy, setAuthBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState<{
    kind: 'ok' | 'err';
    text: string;
    showConsoleLink?: boolean;
  } | null>(null);

  const [packFilter, setPackFilter] = useState<AvatarPackKey | 'all'>('all');

  const [prefsUid, setPrefsUid] = useState<string | null>(user?.uid ?? null);
  const [profileNameInput, setProfileNameInput] = useState(
    profile?.displayName ?? user?.displayName ?? nickname,
  );
  const [bioInput, setBioInput] = useState(() => loadOwnProfilePreferences(user?.uid ?? null).bio);
  const [favoriteModeInput, setFavoriteModeInput] = useState(
    () => loadOwnProfilePreferences(user?.uid ?? null).favoriteMode,
  );
  const [bioBusy, setBioBusy] = useState(false);
  const [bioNotice, setBioNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const currentUid = user?.uid ?? null;
  if (prefsUid !== currentUid) {
    setPrefsUid(currentUid);
    const nextPrefs = loadOwnProfilePreferences(currentUid);
    setBioInput(nextPrefs.bio);
    setFavoriteModeInput(nextPrefs.favoriteMode);
    setProfileNameInput(profile?.displayName ?? user?.displayName ?? nickname);
  }

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PublicPlayerProfile[]>([...DEMO_PLAYERS]);
  const [searchBusy, setSearchBusy] = useState(false);
  const [socialNotice, setSocialNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [socialBusyId, setSocialBusyId] = useState<string | null>(null);

  const [editName, setEditName] = useState(profile?.displayName ?? user?.displayName ?? nickname);
  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [credBusy, setCredBusy] = useState(false);
  const [credNotice, setCredNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (!active) return;
      setSearchBusy(true);
      void searchPlayersByUsername(searchQuery, user?.uid ?? null)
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

  const filteredAvatars = useMemo(
    () =>
      packFilter === 'all'
        ? AVATAR_CATALOG
        : AVATAR_CATALOG.filter((item) => item.pack === packFilter),
    [packFilter],
  );

  const isAdmin = isAdminUser(user);
  const canManagePassword = hasPasswordProvider(user);
  const activeDisplayName = profile?.displayName ?? user?.displayName ?? (nickname || 'Player');
  const activeAvatarUri = getAvatarDataUri(avatarId);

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
  const rankLabel = deriveRankLabel(computedLocalStats.wins, computedLocalStats.bestScore);

  const signupNameCheck = useUsernameAvailability(authName, {
    uid: null,
    enabled: !user && authTab === 'signup',
  });
  const editNameCheck = useUsernameAvailability(editName, {
    uid: user?.uid ?? null,
    enabled: Boolean(user),
  });
  const cardNameTrimmed = profileNameInput.trim();
  const cardNameUnchanged =
    cardNameTrimmed.length >= 2 &&
    cardNameTrimmed.toLowerCase() === activeDisplayName.trim().toLowerCase();
  const cardNameCheck = useUsernameAvailability(profileNameInput, {
    uid: user?.uid ?? null,
    enabled: activeTab === 'customize',
  });

  if (subView === 'admin' && isAdmin) {
    return (
      <AdminFeedbackScreen
        adminEmail={user?.email ?? ADMIN_EMAIL}
        onBack={() => setSubView('overview')}
      />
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
        setEditName(nextDisplayName);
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
      if (isDemoUid(target.uid)) {
        window.setTimeout(() => {
          void acceptDemoOutgoingDemoSim(user?.uid ?? null, target.uid).then((accepted) => {
            if (accepted) {
              void onRefreshSocial();
              setSocialNotice({
                kind: 'ok',
                text: `${target.displayName} accepted your friend request!`,
              });
            }
          });
        }, 1600);
      }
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

  async function handleSignIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthNotice(null);
    try {
      await signInWithEmail(authEmail, authPassword);
      setAuthPassword('');
      setAuthNotice({ kind: 'ok', text: 'Signed in successfully.' });
    } catch (error) {
      const formatted = formatAuthError(error);
      setAuthNotice({
        kind: 'err',
        text: formatted.message,
        showConsoleLink: formatted.isProviderDisabled,
      });
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignUp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (signupNameCheck.status !== 'valid') {
      setAuthNotice({
        kind: 'err',
        text: signupNameCheck.detailText || 'Choose a valid, available username.',
      });
      return;
    }
    setAuthBusy(true);
    setAuthNotice(null);
    try {
      const claim = await claimServerUsername(authName, nickname);
      if (!claim.ok) {
        setAuthNotice({
          kind: 'err',
          text:
            claim.reason === 'taken'
              ? `"${authName.trim()}" is already taken.`
              : 'Display name must be 2–24 characters.',
        });
        return;
      }
      await signUpWithEmail({
        displayName: claim.displayName,
        email: authEmail,
        password: authPassword,
        avatarId,
      });
      onNicknameUpdated(claim.displayName);
      setAuthPassword('');
      setAuthNotice({
        kind: 'ok',
        text: 'Account created. Check your inbox to verify your email and sync scores.',
      });
    } catch (error) {
      const formatted = formatAuthError(error);
      setAuthNotice({
        kind: 'err',
        text: formatted.message,
        showConsoleLink: formatted.isProviderDisabled,
      });
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleForgot(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthNotice(null);
    try {
      await requestPasswordReset(authEmail);
      setAuthNotice({
        kind: 'ok',
        text: 'Password reset email sent. Check your inbox and spam folder.',
      });
    } catch (error) {
      const formatted = formatAuthError(error);
      setAuthNotice({
        kind: 'err',
        text: formatted.message,
        showConsoleLink: formatted.isProviderDisabled,
      });
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleGoogleSignIn() {
    setAuthBusy(true);
    setAuthNotice(null);
    try {
      await signInWithGoogle();
    } catch (error) {
      const formatted = formatAuthError(error);
      setAuthNotice({ kind: 'err', text: formatted.message });
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSaveName(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    if (editNameCheck.status !== 'valid') {
      setCredNotice({
        kind: 'err',
        text: editNameCheck.detailText || 'Display name must be valid and available.',
      });
      return;
    }
    setCredBusy(true);
    setCredNotice(null);
    try {
      const claim = await claimServerUsername(editName, activeDisplayName);
      if (!claim.ok) {
        setCredNotice({
          kind: 'err',
          text:
            claim.reason === 'taken'
              ? `"${editName.trim()}" is already taken.`
              : 'Display name must be 2–24 characters.',
        });
        return;
      }
      const saved = await updateAccountDisplayName(user, claim.displayName, avatarId);
      onNicknameUpdated(saved);
      await onProfileReloaded();
      setCredNotice({ kind: 'ok', text: 'Display name updated.' });
    } catch (error) {
      setCredNotice({ kind: 'err', text: formatAuthError(error).message });
    } finally {
      setCredBusy(false);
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

  const pendingRequestCount = social.incomingRequests.length;
  const pendingInviteCount = social.incomingInvites.length;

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
              className="fw-icon-box-btn"
              onClick={() => setSubView('admin')}
              aria-label="Open admin feedback console"
              title="Admin Feedback"
            >
              <Shield size={16} aria-hidden="true" />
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
          <img
            src={activeAvatarUri}
            alt={`${activeDisplayName}'s avatar`}
            className="fw-profile-avatar-lg"
          />
          <div className="fw-stack-sm" style={{ gap: 4 }}>
            <div className="fw-profile-hero__title-row">
              <h1 id="fw-profile-title" className="fw-h2">
                {activeDisplayName}
              </h1>
              <span className="fw-player-tag">
                <Shield size={12} aria-hidden="true" />
                <span>{rankLabel}</span>
              </span>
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
              setActiveTab('customize');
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

      {/* Profile Section Navigation */}
      <div className="fw-profile-navtabs" role="tablist" aria-label="Profile sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'social'}
          className={activeTab === 'social' ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
          onClick={() => setActiveTab('social')}
        >
          <Users size={14} aria-hidden="true" />
          <span>
            Friends ({social.friends.length})
            {pendingRequestCount + pendingInviteCount > 0
              ? ` · ${pendingRequestCount + pendingInviteCount} new`
              : ''}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'customize'}
          className={activeTab === 'customize' ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
          onClick={() => {
            setProfileNameInput(activeDisplayName);
            setActiveTab('customize');
          }}
        >
          <Pencil size={14} aria-hidden="true" />
          <span>Edit Profile</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'history'}
          className={activeTab === 'history' ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
          onClick={() => setActiveTab('history')}
        >
          <History size={14} aria-hidden="true" />
          <span>Matches ({matchHistory.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'export'}
          className={activeTab === 'export' ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
          onClick={() => setActiveTab('export')}
        >
          <Camera size={14} aria-hidden="true" />
          <span>Export</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'account'}
          className={activeTab === 'account' ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
          onClick={() => setActiveTab('account')}
        >
          <KeyRound size={14} aria-hidden="true" />
          <span>Account</span>
        </button>
      </div>

      {activeTab === 'social' ? (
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
                          <span className="fw-social-row__name">
                            {friend.displayName}
                            {friend.isDemo ? (
                              <span className="fw-social-badge">Demo</span>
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
                  Search live players or demo contenders by username, view profiles, and send friend requests.
                </p>
              </div>

              <div className="fw-input-wrap">
                <input
                  type="search"
                  className="fw-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search username (e.g. Viper, KairoByte)…"
                  aria-label="Search players by username"
                />
              </div>

              {searchBusy && searchResults.length === 0 ? (
                <p className="fw-small">Searching players…</p>
              ) : searchResults.length === 0 ? (
                <p className="fw-history__empty">
                  No players found matching "{searchQuery.trim()}".
                </p>
              ) : (
                <ul className="fw-social-list fw-social-list--scroll">
                  {searchResults.map((player) => {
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
                            <span className="fw-social-row__name">
                              {player.displayName}
                              {player.isDemo ? (
                                <span className="fw-social-badge">Demo</span>
                              ) : null}
                            </span>
                            <span className="fw-small fw-mono">
                              {player.rankLabel} · Best {player.bestScore.toLocaleString('en-US')}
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
      ) : activeTab === 'customize' ? (
        <div className="fw-profile-grid">
          <section className="fw-card fw-stack" aria-label="Profile bio and favorite mode">
            <div className="fw-stack-sm" style={{ gap: 2 }}>
              <h2 className="fw-h3">Player Card Details</h2>
              <p className="fw-small">
                Visible when players click your name in lobbies, matches, or search results.
              </p>
            </div>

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
                placeholder="Share your Fuseword playstyle or favorite challenge…"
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

              <button
                type="submit"
                className="fw-btn fw-btn--primary"
                disabled={bioBusy}
              >
                <Check size={15} aria-hidden="true" />
                <span>{bioBusy ? 'Saving…' : 'Save Profile'}</span>
              </button>
            </form>
          </section>

          <section className="fw-card fw-stack" aria-label="Avatar picker">
            <div className="fw-row-between">
              <div className="fw-stack-sm" style={{ gap: 2 }}>
                <h2 className="fw-h3">Avatar Pack (60)</h2>
                <p className="fw-small">Click any avatar to equip it across lobbies and matches.</p>
              </div>
              <img
                src={activeAvatarUri}
                alt="Selected avatar preview"
                className="fw-profile-avatar-sm"
              />
            </div>

            <div className="fw-avatar-packs" role="tablist" aria-label="Avatar categories">
              {AVATAR_PACKS.map((pack) => (
                <button
                  key={pack.key}
                  type="button"
                  role="tab"
                  aria-selected={packFilter === pack.key}
                  className={
                    packFilter === pack.key ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'
                  }
                  onClick={() => setPackFilter(pack.key)}
                >
                  {pack.label}
                </button>
              ))}
            </div>

            <div className="fw-avatar-grid" role="listbox" aria-label="Selectable avatars">
              {filteredAvatars.map((item) => {
                const selected = item.id === avatarId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    aria-label={`${item.label} avatar`}
                    title={item.label}
                    className={
                      selected ? 'fw-avatar-tile fw-avatar-tile--selected' : 'fw-avatar-tile'
                    }
                    onClick={() => onSelectAvatar(item.id)}
                  >
                    <img
                      src={getAvatarDataUri(item.id)}
                      alt=""
                      className="fw-avatar-tile__img"
                      loading="lazy"
                    />
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      ) : activeTab === 'history' ? (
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
                            {player.botLabel ? ` (${player.botLabel})` : ''}:{' '}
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
      ) : activeTab === 'export' ? (
        <ExportScreenshotsPanel
          context={{
            themeId: themeId ?? getTheme(),
            nickname: activeDisplayName,
            avatarId,
            user,
            profile,
            matchHistory,
            social,
          }}
        />
      ) : !user ? (
        <section className="fw-card fw-stack" aria-label="Account sign in">
          <div className="fw-stack-sm">
            <p className="fw-kicker">Account</p>
            <h2 className="fw-h2">
              {authTab === 'signin'
                ? 'Sign in with email'
                : authTab === 'signup'
                  ? 'Create your account'
                  : 'Reset your password'}
            </h2>
            <p className="fw-small">
              Sync your public profile, friends list, lobby invites, and match scores across devices.
            </p>
          </div>

          <div className="fw-profile-tabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'signin'}
              className={authTab === 'signin' ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
              onClick={() => {
                setAuthTab('signin');
                setAuthNotice(null);
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'signup'}
              className={authTab === 'signup' ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
              onClick={() => {
                setAuthTab('signup');
                setAuthNotice(null);
              }}
            >
              Sign Up
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'forgot'}
              className={authTab === 'forgot' ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
              onClick={() => {
                setAuthTab('forgot');
                setAuthNotice(null);
              }}
            >
              Forgot Password
            </button>
          </div>

          {authTab === 'signin' ? (
            <form className="fw-stack-sm" onSubmit={handleSignIn}>
              <label className="fw-field-label" htmlFor="fw-signin-email">
                Email
              </label>
              <input
                id="fw-signin-email"
                className="fw-input"
                type="email"
                required
                autoComplete="email"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="you@example.com"
                disabled={authBusy}
              />

              <label className="fw-field-label" htmlFor="fw-signin-password">
                Password
              </label>
              <input
                id="fw-signin-password"
                className="fw-input"
                type="password"
                required
                autoComplete="current-password"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder="Enter your password"
                disabled={authBusy}
              />

              <button
                type="submit"
                className="fw-btn fw-btn--primary fw-btn--block"
                disabled={authBusy}
              >
                {authBusy ? 'Signing in…' : 'Sign In'}
              </button>
            </form>
          ) : authTab === 'signup' ? (
            <form className="fw-stack-sm" onSubmit={handleSignUp}>
              <label className="fw-field-label" htmlFor="fw-signup-name">
                Username
              </label>
              <div className="fw-input-wrap">
                <input
                  id="fw-signup-name"
                  className={[
                    'fw-input',
                    signupNameCheck.status === 'valid' ? 'fw-input--valid' : '',
                    signupNameCheck.status === 'taken' || signupNameCheck.status === 'invalid'
                      ? 'fw-input--taken'
                      : '',
                    signupNameCheck.status === 'taken' ? 'fw-input--has-tag' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  type="text"
                  required
                  minLength={2}
                  maxLength={24}
                  autoComplete="nickname"
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  placeholder="Choose a unique username"
                  disabled={authBusy}
                />
                {signupNameCheck.status === 'taken' ? (
                  <span className="fw-input-inline-status">Taken</span>
                ) : null}
              </div>

              <label className="fw-field-label" htmlFor="fw-signup-email">
                Email
              </label>
              <input
                id="fw-signup-email"
                className="fw-input"
                type="email"
                required
                autoComplete="email"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="you@example.com"
                disabled={authBusy}
              />

              <label className="fw-field-label" htmlFor="fw-signup-password">
                Password (min 6 characters)
              </label>
              <input
                id="fw-signup-password"
                className="fw-input"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder="Create a password"
                disabled={authBusy}
              />

              <button
                type="submit"
                className="fw-btn fw-btn--primary fw-btn--block"
                disabled={authBusy || signupNameCheck.status !== 'valid'}
              >
                {authBusy ? 'Creating account…' : 'Create Account'}
              </button>
            </form>
          ) : (
            <form className="fw-stack-sm" onSubmit={handleForgot}>
              <label className="fw-field-label" htmlFor="fw-forgot-email">
                Account email
              </label>
              <input
                id="fw-forgot-email"
                className="fw-input"
                type="email"
                required
                autoComplete="email"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="you@example.com"
                disabled={authBusy}
              />

              <button
                type="submit"
                className="fw-btn fw-btn--primary fw-btn--block"
                disabled={authBusy}
              >
                {authBusy ? 'Sending reset link…' : 'Send Reset Link'}
              </button>
            </form>
          )}

          {authNotice ? (
            <div
              className={
                authNotice.kind === 'err' ? 'fw-feedback-error' : 'fw-feedback-ok'
              }
              role="status"
            >
              <p style={{ margin: 0 }}>{authNotice.text}</p>
              {authNotice.showConsoleLink ? (
                <p style={{ margin: '6px 0 0', fontSize: 12.5 }}>
                  Console path:{' '}
                  <span className="fw-mono">{FIREBASE_AUTH_PROVIDERS_URL}</span>
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="fw-divider-label">
            <span>or</span>
          </div>

          <button
            type="button"
            className="fw-btn fw-btn--ghost fw-btn--block"
            onClick={handleGoogleSignIn}
            disabled={authBusy}
          >
            Continue with Google
          </button>
        </section>
      ) : (
        <section className="fw-card fw-stack" aria-label="Credentials and security">
          <div className="fw-stack-sm" style={{ gap: 2 }}>
            <h2 className="fw-h3">Credentials & Security</h2>
            <p className="fw-small">Update your display name, email, or password.</p>
          </div>

          {credNotice ? (
            <p
              className={credNotice.kind === 'err' ? 'fw-feedback-error' : 'fw-feedback-ok'}
              role="status"
            >
              {credNotice.text}
            </p>
          ) : null}

          <form className="fw-stack-sm" onSubmit={handleSaveName}>
            <label className="fw-field-label" htmlFor="fw-edit-name">
              Display name
            </label>
            <div className="fw-nickname-row">
              <div className="fw-input-wrap">
                <input
                  id="fw-edit-name"
                  className={[
                    'fw-input',
                    editNameCheck.status === 'valid' ? 'fw-input--valid' : '',
                    editNameCheck.status === 'taken' || editNameCheck.status === 'invalid'
                      ? 'fw-input--taken'
                      : '',
                    editNameCheck.status === 'taken' ? 'fw-input--has-tag' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  type="text"
                  required
                  minLength={2}
                  maxLength={24}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  disabled={credBusy}
                />
                {editNameCheck.status === 'taken' ? (
                  <span className="fw-input-inline-status">Taken</span>
                ) : null}
              </div>
              <button
                type="submit"
                className="fw-icon-box-btn"
                disabled={credBusy || editNameCheck.status !== 'valid'}
                aria-label="Save display name"
                title="Save display name"
              >
                <Check size={16} aria-hidden="true" />
              </button>
            </div>
          </form>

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
                <button
                  type="submit"
                  className="fw-btn fw-btn--ghost"
                  disabled={credBusy}
                >
                  <UserCheck size={15} aria-hidden="true" />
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
                  <button
                    type="submit"
                    className="fw-btn fw-btn--primary"
                    disabled={credBusy}
                  >
                    <KeyRound size={15} aria-hidden="true" />
                    <span>Update Password</span>
                  </button>
                  <button
                    type="button"
                    className="fw-btn fw-btn--ghost"
                    onClick={handleSendResetForCurrent}
                    disabled={credBusy}
                  >
                    Reset via Email
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="fw-cred-section">
              <p className="fw-small">
                Signed in with Google. Manage your email and password through your Google account settings.
              </p>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
