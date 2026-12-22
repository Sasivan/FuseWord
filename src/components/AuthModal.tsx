import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyRound, LogIn, Mail, UserPlus, X } from 'lucide-react';
import {
  formatAuthError,
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../lib/firebase.js';
import { pushNotification } from '../lib/notifications.js';

export type AuthModalMode = 'signin' | 'signup' | 'reset';

type AuthModalProps = {
  open: boolean;
  initialMode?: AuthModalMode;
  defaultDisplayName?: string;
  defaultAvatarId?: string;
  onAuthenticated: () => Promise<void> | void;
  onClose: () => void;
};

function AuthModalBody({
  initialMode = 'signup',
  defaultAvatarId = 'ember',
  onAuthenticated,
  onClose,
}: Omit<AuthModalProps, 'open'>) {
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setErrorRaw] = useState<string | null>(null);
  const [info, setInfoRaw] = useState<string | null>(null);
  const setError = useCallback((next: string | null) => {
    setErrorRaw(next);
    if (next) {
      pushNotification({
        sender: 'system',
        senderLabel: 'System',
        kind: 'error',
        tone: 'error',
        title: 'Sign-in error',
        detail: next,
      });
    }
  }, []);
  const setInfo = useCallback((next: string | null) => {
    setInfoRaw(next);
    if (next) {
      pushNotification({
        sender: 'system',
        senderLabel: 'System',
        kind: 'message',
        tone: 'success',
        title: 'Account update',
        detail: next,
      });
    }
  }, []);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    panelRef.current?.querySelector<HTMLElement>('input, button')?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onClose]);

  async function handleGoogle() {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await signInWithGoogle();
      await onAuthenticated();
      onClose();
    } catch (err) {
      setError(formatAuthError(err).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail) return;

    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === 'reset') {
        await requestPasswordReset(cleanEmail);
        setInfo('Password reset link sent. Check your inbox.');
        return;
      }
      if (mode === 'signup') {
        if (password.length < 6) {
          setError('Password must be at least 6 characters.');
          return;
        }
        if (password !== confirmPassword) {
          setError('Passwords do not match.');
          return;
        }
        const cleanName = displayName.trim();
        if (cleanName.length < 2) {
          setError('Username must be at least 2 characters.');
          return;
        }
        await signUpWithEmail({
          displayName: cleanName,
          email: cleanEmail,
          password,
          avatarId: defaultAvatarId,
        });
        await onAuthenticated();
        onClose();
        return;
      }
      await signInWithEmail(cleanEmail, password);
      await onAuthenticated();
      onClose();
    } catch (err) {
      setError(formatAuthError(err).message);
    } finally {
      setBusy(false);
    }
  }

  const title =
    mode === 'signup' ? 'Create Account' : mode === 'reset' ? 'Reset Password' : 'Sign In';

  const subtitle =
    mode === 'signup'
      ? 'Save your profile, friends, and match history.'
      : mode === 'reset'
        ? 'Enter your email to receive a reset link.'
        : 'Welcome back to Roche.';

  return (
    <div
      className="fw-modal-backdrop"
      role="presentation"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="fw-modal-panel fw-auth-modal fw-auth-split"
        role="dialog"
        aria-modal="true"
        aria-labelledby="fw-auth-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <aside className="fw-auth-split__brand" aria-hidden="true">
          <div className="fw-auth-split__logo-stage">
            <div className="fw-auth-split__logo-frame">
              <img
                src="/fuseword-logo.png"
                alt=""
                className="fw-auth-split__logo fw-logo-asset--dark"
              />
              <img
                src="/assets/aistudio/image_bf453f42.png"
                alt=""
                className="fw-auth-split__logo fw-auth-split__logo--light fw-logo-asset--light"
              />
            </div>
          </div>
          <div className="fw-auth-split__copy">
            <span className="fw-auth-split__name">Roche</span>
            <p className="fw-auth-split__tagline">
              Sync your profile, add friends, track match history, and invite players straight into
              your lobby.
            </p>
          </div>
        </aside>

        <section className="fw-auth-split__form">
          <div className="fw-modal-head">
            <div className="fw-stack-sm" style={{ gap: 2 }}>
              <h2 id="fw-auth-modal-title" className="fw-h2">
                {title}
              </h2>
              <p className="fw-small">{subtitle}</p>
            </div>
            <button
              type="button"
              className="fw-icon-box-btn fw-modal-close"
              onClick={onClose}
              disabled={busy}
              aria-label="Close sign in dialog"
              title="Close"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="fw-auth-tabs" role="tablist" aria-label="Account mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={mode === 'signup' ? 'fw-auth-tab fw-auth-tab--active' : 'fw-auth-tab'}
              onClick={() => {
                setMode('signup');
                setError(null);
                setInfo(null);
              }}
            >
              <UserPlus size={15} aria-hidden="true" />
              <span>Sign up</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={mode === 'signin' ? 'fw-auth-tab fw-auth-tab--active' : 'fw-auth-tab'}
              onClick={() => {
                setMode('signin');
                setError(null);
                setInfo(null);
              }}
            >
              <LogIn size={15} aria-hidden="true" />
              <span>Sign in</span>
            </button>
          </div>

          {mode !== 'reset' ? (
            <>
              <button
                type="button"
                className="fw-btn fw-btn--ghost fw-btn--block"
                disabled={busy}
                onClick={() => void handleGoogle()}
              >
                <Mail size={15} aria-hidden="true" />
                <span>Continue with Google</span>
              </button>
              <div className="fw-auth-divider" aria-hidden="true">
                <span>or</span>
              </div>
            </>
          ) : null}

          <form className="fw-stack-sm fw-auth-fields" onSubmit={(e) => void handleSubmit(e)}>
            {mode === 'signup' ? (
              <>
                <label className="fw-field-label" htmlFor="fw-auth-username">
                  Username
                </label>
                <input
                  id="fw-auth-username"
                  type="text"
                  className="fw-input"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                  minLength={2}
                  maxLength={24}
                  autoComplete="nickname"
                  placeholder="Choose a username"
                  disabled={busy}
                />
              </>
            ) : null}

            <label className="fw-field-label" htmlFor="fw-auth-email">
              Email
            </label>
            <input
              id="fw-auth-email"
              type="email"
              className="fw-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              placeholder="you@example.com"
              disabled={busy}
            />

            {mode !== 'reset' ? (
              <>
                <label className="fw-field-label" htmlFor="fw-auth-password">
                  Password
                </label>
                <input
                  id="fw-auth-password"
                  type="password"
                  className="fw-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  placeholder="At least 6 characters"
                  disabled={busy}
                />
              </>
            ) : null}

            {mode === 'signup' ? (
              <>
                <label className="fw-field-label" htmlFor="fw-auth-confirm">
                  Confirm password
                </label>
                <input
                  id="fw-auth-confirm"
                  type="password"
                  className="fw-input"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  placeholder="Repeat password"
                  disabled={busy}
                />
              </>
            ) : null}

            {error ? (
              <p className="fw-feedback-error" role="alert">
                {error}
              </p>
            ) : null}
            {info ? (
              <p className="fw-feedback-ok" role="status">
                {info}
              </p>
            ) : null}

            <div className="fw-auth-actions">
              <button
                type="submit"
                className="fw-btn fw-btn--primary fw-btn--block fw-auth-submit"
                disabled={busy}
              >
                {mode === 'signup' ? (
                  <>
                    <UserPlus size={15} aria-hidden="true" />
                    <span>{busy ? 'Creating…' : 'Sign up'}</span>
                  </>
                ) : mode === 'reset' ? (
                  <>
                    <KeyRound size={15} aria-hidden="true" />
                    <span>{busy ? 'Sending…' : 'Send reset link'}</span>
                  </>
                ) : (
                  <>
                    <LogIn size={15} aria-hidden="true" />
                    <span>{busy ? 'Signing in…' : 'Sign in'}</span>
                  </>
                )}
              </button>

              {mode === 'signin' ? (
                <button
                  type="button"
                  className="fw-btn fw-btn--subtle fw-btn--sm"
                  onClick={() => {
                    setMode('reset');
                    setError(null);
                    setInfo(null);
                  }}
                >
                  Forgot password?
                </button>
              ) : mode === 'reset' ? (
                <button
                  type="button"
                  className="fw-btn fw-btn--subtle fw-btn--sm"
                  onClick={() => {
                    setMode('signin');
                    setError(null);
                    setInfo(null);
                  }}
                >
                  Back to sign in
                </button>
              ) : null}
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}

export function AuthModal({
  open,
  initialMode = 'signup',
  defaultDisplayName = '',
  defaultAvatarId = 'ember',
  onAuthenticated,
  onClose,
}: AuthModalProps) {
  if (!open) return null;
  return (
    <AuthModalBody
      key={`auth-${initialMode}`}
      initialMode={initialMode}
      defaultDisplayName={defaultDisplayName}
      defaultAvatarId={defaultAvatarId}
      onAuthenticated={onAuthenticated}
      onClose={onClose}
    />
  );
}
