import { useCallback, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Shuffle } from 'lucide-react';
import {
  AVATAR_CATALOG,
  AVATAR_PACKS,
  DEFAULT_AVATAR_ID,
  getAvatarDataUri,
  type AvatarPackKey,
} from '../../lib/avatars.js';
import {
  RANDOM_PLAYER_NAMES,
  checkUsernameAvailability,
  claimServerUsername,
  useUsernameAvailability,
} from '../../lib/usernameCheck.js';
import { pushNotification } from '../../lib/notifications.js';

type UsernameGateScreenProps = {
  initialNickname: string;
  initialAvatarId: string;
  uid?: string | null;
  connected: boolean;
  onConfirm: (nextNickname: string, nextAvatarId: string) => Promise<void> | void;
  onBack: () => void;
};

function shuffleCandidates(current: string): string[] {
  const list = RANDOM_PLAYER_NAMES.filter(
    (name) => name.toLowerCase() !== current.toLowerCase(),
  );
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function UsernameGateScreen({
  initialNickname,
  initialAvatarId,
  uid = null,
  connected,
  onConfirm,
  onBack,
}: UsernameGateScreenProps) {
  const [draft, setDraft] = useState(initialNickname);
  const [draftAvatarId, setDraftAvatarId] = useState(initialAvatarId || DEFAULT_AVATAR_ID);
  const [packFilter, setPackFilter] = useState<AvatarPackKey | 'all'>('all');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitErrorRaw] = useState<string | null>(null);
  const setSubmitError = useCallback((next: string | null) => {
    setSubmitErrorRaw(next);
    if (next) {
      pushNotification({
        sender: 'system',
        senderLabel: 'System',
        kind: 'error',
        tone: 'error',
        title: 'Username error',
        detail: next,
      });
    }
  }, []);

  const trimmed = draft.trim();
  const isSameAsSaved =
    trimmed.length >= 2 &&
    trimmed.toLowerCase() === initialNickname.trim().toLowerCase();

  const availability = useUsernameAvailability(draft, {
    uid,
    enabled: connected && !isSameAsSaved,
  });

  const isTaken = !isSameAsSaved && availability.status === 'taken';
  const isInvalid =
    trimmed.length > 0 &&
    !isSameAsSaved &&
    (availability.status === 'invalid' || trimmed.length < 2);
  const isValid =
    trimmed.length >= 2 && (isSameAsSaved || !connected || availability.status === 'valid');
  const canContinue = !submitting && trimmed.length >= 2 && !isTaken && !isInvalid && (isSameAsSaved || !connected || availability.status === 'valid');

  const visibleAvatars =
    packFilter === 'all'
      ? AVATAR_CATALOG
      : AVATAR_CATALOG.filter((item) => item.pack === packFilter);

  async function handleRandomName() {
    setSubmitError(null);
    const candidates = shuffleCandidates(trimmed);
    if (connected) {
      for (const candidate of candidates) {
        const check = await checkUsernameAvailability(candidate, { uid });
        if (check.status === 'valid') {
          setDraft(candidate);
          return;
        }
      }
    }
    const base = candidates[0] ?? 'Spark';
    setDraft(`${base}${Math.floor(10 + Math.random() * 89)}`);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canContinue) return;

    setSubmitting(true);
    setSubmitError(null);
    let finalName = trimmed;

    if (connected && !isSameAsSaved) {
      const claim = await claimServerUsername(trimmed, initialNickname);
      if (!claim.ok) {
        setSubmitting(false);
        setSubmitError(
          claim.reason === 'taken'
            ? `"${trimmed}" is already taken.`
            : 'Enter 2–24 characters.',
        );
        return;
      }
      finalName = claim.displayName;
    }

    try {
      await onConfirm(finalName, draftAvatarId);
    } catch {
      setSubmitError('Could not save username.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="fw-page fw-ugate-page" aria-labelledby="fw-ugate-title">
      <div className="fw-page-topbar">
        <div className="fw-nav-cluster">
          <button
            type="button"
            className="fw-icon-box-btn"
            onClick={onBack}
            aria-label="Back to home"
            title="Back"
          >
            <ArrowLeft size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="fw-ugate-stage">
      <section className="fw-ugate-card" aria-label="Player setup">
        <form className="fw-ugate-left" onSubmit={(e) => void handleSubmit(e)}>
          <div className="fw-ugate-preview">
            <img
              src={getAvatarDataUri(draftAvatarId)}
              alt=""
              className="fw-ugate-preview__img"
            />
            <div className="fw-ugate-preview__meta">
              <h1 id="fw-ugate-title" className="fw-h2">
                {trimmed || 'Choose Username'}
              </h1>
              {isValid ? (
                <span className="fw-ugate-status fw-ugate-status--ok">
                  <Check size={13} aria-hidden="true" />
                  <span>Ready</span>
                </span>
              ) : isTaken ? (
                <span className="fw-ugate-status fw-ugate-status--err">Taken</span>
              ) : null}
            </div>
          </div>

          <div className="fw-ugate-field">
            <label className="fw-field-label" htmlFor="fw-ugate-input">
              Username
            </label>
            <div className="fw-nickname-row">
              <div className="fw-input-wrap">
                <input
                  id="fw-ugate-input"
                  className={[
                    'fw-input',
                    isValid ? 'fw-input--valid' : '',
                    isTaken || isInvalid ? 'fw-input--taken' : '',
                    isTaken ? 'fw-input--has-tag' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  type="text"
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    setSubmitError(null);
                  }}
                  placeholder="Enter username"
                  required
                  minLength={2}
                  maxLength={24}
                  autoFocus
                  autoComplete="nickname"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={submitting}
                />
                {isTaken ? <span className="fw-input-inline-status">Taken</span> : null}
              </div>
              <button
                type="button"
                className="fw-icon-box-btn"
                onClick={() => void handleRandomName()}
                disabled={submitting}
                aria-label="Random username"
                title="Random username"
              >
                <Shuffle size={16} aria-hidden="true" />
              </button>
            </div>
          </div>

          {submitError ? (
            <p className="fw-feedback-error" role="alert">
              {submitError}
            </p>
          ) : null}

          <div className="fw-ugate-actions">
            <button
              type="submit"
              className="fw-btn fw-btn--primary fw-btn--lg fw-ugate-submit"
              disabled={!canContinue}
            >
              <span>{submitting ? 'Saving…' : 'Continue'}</span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </form>

        <div className="fw-ugate-divider" aria-hidden="true" />

        <div className="fw-ugate-right">
          <div className="fw-ugate-right__head">
            <span className="fw-field-label">Avatar</span>
            <div className="fw-avatar-packs fw-ugate-packs" role="tablist" aria-label="Avatar packs">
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
          </div>

          <div
            className="fw-avatar-grid fw-ugate-avatar-grid"
            role="radiogroup"
            aria-label="Avatar options"
          >
            {visibleAvatars.map((item) => {
              const selected = item.id === draftAvatarId;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={`${item.label} avatar`}
                  title={item.label}
                  className={selected ? 'fw-avatar-tile fw-avatar-tile--selected' : 'fw-avatar-tile'}
                  onClick={() => setDraftAvatarId(item.id)}
                >
                  <img
                    src={getAvatarDataUri(item.id)}
                    alt=""
                    className="fw-avatar-tile__img"
                  />
                </button>
              );
            })}
          </div>
        </div>
      </section>
      </div>
    </main>
  );
}
