import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  Eye,
  History,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  MessageSquare,
  RefreshCw,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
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
import { FeedbackScreen } from './FeedbackScreen.js';
import { AdminFeedbackScreen } from './AdminFeedbackScreen.js';

type ProfileScreenProps = {
  user: User | null;
  profile: UserProfileDoc | null;
  nickname: string;
  avatarId: string;
  matchHistory: UserGameHistoryEntry[];
  onClearHistory: () => void;
  onOpenMatchReplay: (matchId: string) => void;
  onSelectAvatar: (avatarId: string) => void;
  onNicknameUpdated: (nextNickname: string) => void;
  onProfileReloaded: () => Promise<void>;
  onBack: () => void;
};

type AuthTab = 'signin' | 'signup' | 'forgot';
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
  onClearHistory,
  onOpenMatchReplay,
  onSelectAvatar,
  onNicknameUpdated,
  onProfileReloaded,
  onBack,
}: ProfileScreenProps) {
  const [subView, setSubView] = useState<ProfileSubView>('overview');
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

  const [editName, setEditName] = useState(profile?.displayName ?? user?.displayName ?? nickname);
  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [credBusy, setCredBusy] = useState(false);
  const [credNotice, setCredNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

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

  const signupNameCheck = useUsernameAvailability(authName, {
    uid: null,
    enabled: !user && authTab === 'signup',
  });
  const editNameCheck = useUsernameAvailability(editName, {
    uid: user?.uid ?? null,
    enabled: Boolean(user),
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

  return (
    <main className="fw-page fw-profile-page fw-stack" aria-labelledby="fw-profile-title">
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

      {!user ? (
        <div className="fw-profile-grid">
          <section className="fw-card fw-stack" aria-label="Account sign in">
            <div className="fw-stack-sm">
              <p className="fw-kicker">Account</p>
              <h1 id="fw-profile-title" className="fw-h2">
                {authTab === 'signin'
                  ? 'Sign in with email'
                  : authTab === 'signup'
                    ? 'Create your account'
                    : 'Reset your password'}
              </h1>
              <p className="fw-small">
                Save your avatar, match scores, and guest matches across devices.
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
                <div className="fw-field-row">
                  <label className="fw-field-label" htmlFor="fw-signup-name">
                    Username
                  </label>
                  {signupNameCheck.badgeText ? (
                    <span className={`fw-username-badge fw-username-badge--${signupNameCheck.status}`}>
                      {signupNameCheck.status === 'valid' ? (
                        <Check size={12} aria-hidden="true" />
                      ) : signupNameCheck.status === 'taken' || signupNameCheck.status === 'invalid' ? (
                        <X size={12} aria-hidden="true" />
                      ) : signupNameCheck.status === 'checking' ? (
                        <Loader2 size={12} className="fw-spin" aria-hidden="true" />
                      ) : null}
                      <span>{signupNameCheck.badgeText}</span>
                    </span>
                  ) : null}
                </div>
                <input
                  id="fw-signup-name"
                  className={
                    signupNameCheck.status === 'valid'
                      ? 'fw-input fw-input--valid'
                      : signupNameCheck.status === 'taken' || signupNameCheck.status === 'invalid'
                        ? 'fw-input fw-input--taken'
                        : 'fw-input'
                  }
                  type="text"
                  required
                  minLength={2}
                  maxLength={24}
                  autoComplete="nickname"
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  placeholder="Choose a unique username"
                  disabled={authBusy}
                  aria-describedby="fw-signup-name-hint"
                />
                {signupNameCheck.status !== 'empty' ? (
                  <p
                    id="fw-signup-name-hint"
                    className={
                      signupNameCheck.status === 'taken' || signupNameCheck.status === 'invalid'
                        ? 'fw-small fw-username-hint--taken'
                        : signupNameCheck.status === 'valid'
                          ? 'fw-small fw-username-hint--valid'
                          : 'fw-small'
                    }
                  >
                    {signupNameCheck.detailText}
                  </p>
                ) : null}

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

          <section className="fw-card fw-stack" aria-label="Avatar pack">
            <div className="fw-row-between">
              <div className="fw-stack-sm" style={{ gap: 2 }}>
                <h2 className="fw-h3">Avatar Pack</h2>
                <p className="fw-small">60 pre-built avatars · saved to your profile</p>
              </div>
              <img
                src={activeAvatarUri}
                alt="Selected avatar preview"
                className="fw-profile-avatar-sm"
              />
            </div>

            <div className="fw-avatar-packs" role="tablist" aria-label="Avatar style packs">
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
      ) : (
        <div className="fw-stack">
          <section className="fw-card fw-profile-hero" aria-label="Profile overview">
            <div className="fw-profile-hero__identity">
              <img
                src={activeAvatarUri}
                alt={`${activeDisplayName}'s avatar`}
                className="fw-profile-avatar-lg"
              />
              <div className="fw-stack-sm" style={{ gap: 4 }}>
                <h1 id="fw-profile-title" className="fw-h2">
                  {activeDisplayName}
                </h1>
                <p className="fw-small fw-mono">{user.email ?? 'Signed in'}</p>
                <span className="fw-profile-verify-tag">
                  <ShieldCheck size={13} aria-hidden="true" />
                  <span>{user.emailVerified ? 'Verified account' : 'Email verification pending'}</span>
                </span>
              </div>
            </div>

            <dl className="fw-profile-stats" aria-label="Career statistics">
              <div className="fw-profile-stat">
                <dt>Best Score</dt>
                <dd className="fw-mono">{(profile?.bestScore ?? 0).toLocaleString('en-US')}</dd>
              </div>
              <div className="fw-profile-stat">
                <dt>Total Score</dt>
                <dd className="fw-mono">{(profile?.totalScore ?? 0).toLocaleString('en-US')}</dd>
              </div>
              <div className="fw-profile-stat">
                <dt>Matches</dt>
                <dd className="fw-mono">{profile?.matchesPlayed ?? 0}</dd>
              </div>
              <div className="fw-profile-stat">
                <dt>Wins</dt>
                <dd className="fw-mono">{profile?.wins ?? 0}</dd>
              </div>
            </dl>
          </section>

          {!user.emailVerified ? (
            <div className="fw-card fw-verify-banner" role="status">
              <p className="fw-small" style={{ color: 'var(--fw-text)' }}>
                Verify your email address to sync your avatar and match scores to your cloud profile.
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

          <div className="fw-profile-grid">
            <section className="fw-card fw-stack" aria-label="Avatar picker">
              <div className="fw-stack-sm" style={{ gap: 2 }}>
                <h2 className="fw-h3">Avatar Pack (60)</h2>
                <p className="fw-small">Click any avatar to equip it across lobbies and matches.</p>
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
                <div className="fw-field-row">
                  <label className="fw-field-label" htmlFor="fw-edit-name">
                    Display name
                  </label>
                  {editNameCheck.badgeText ? (
                    <span className={`fw-username-badge fw-username-badge--${editNameCheck.status}`}>
                      {editNameCheck.status === 'valid' ? (
                        <Check size={12} aria-hidden="true" />
                      ) : editNameCheck.status === 'taken' || editNameCheck.status === 'invalid' ? (
                        <X size={12} aria-hidden="true" />
                      ) : editNameCheck.status === 'checking' ? (
                        <Loader2 size={12} className="fw-spin" aria-hidden="true" />
                      ) : null}
                      <span>{editNameCheck.badgeText}</span>
                    </span>
                  ) : null}
                </div>
                <div className="fw-nickname-row">
                  <input
                    id="fw-edit-name"
                    className={
                      editNameCheck.status === 'valid'
                        ? 'fw-input fw-input--valid'
                        : editNameCheck.status === 'taken' || editNameCheck.status === 'invalid'
                          ? 'fw-input fw-input--taken'
                          : 'fw-input'
                    }
                    type="text"
                    required
                    minLength={2}
                    maxLength={24}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    disabled={credBusy}
                    aria-describedby="fw-edit-name-hint"
                  />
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
                {editNameCheck.status !== 'empty' ? (
                  <p
                    id="fw-edit-name-hint"
                    className={
                      editNameCheck.status === 'taken' || editNameCheck.status === 'invalid'
                        ? 'fw-small fw-username-hint--taken'
                        : editNameCheck.status === 'valid'
                          ? 'fw-small fw-username-hint--valid'
                          : 'fw-small'
                    }
                  >
                    {editNameCheck.detailText}
                  </p>
                ) : null}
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
          </div>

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
                No completed matches recorded in cookies yet. Finish a match to save full stats here.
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
        </div>
      )}
    </main>
  );
}
