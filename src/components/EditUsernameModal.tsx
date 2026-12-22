import { useState } from 'react';
import { Check, Shuffle, X } from 'lucide-react';
import {
  AVATAR_CATALOG,
  AVATAR_PACKS,
  DEFAULT_AVATAR_ID,
  getAvatarDataUri,
  type AvatarPackKey,
} from '../lib/avatars.js';
import {
  RANDOM_PLAYER_NAMES,
  checkUsernameAvailability,
  claimServerUsername,
  useUsernameAvailability,
} from '../lib/usernameCheck.js';
import { PlayerAvatar } from './PlayerAvatar.js';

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

type EditUsernameModalProps = {
  open: boolean;
  initialNickname: string;
  avatarId?: string;
  avatarUrl?: string | null;
  uid?: string | null;
  connected: boolean;
  onSave: (nextNickname: string, nextAvatarId: string) => Promise<void> | void;
  onClose: () => void;
};

function EditUsernameModalBody({
  initialNickname,
  avatarId = DEFAULT_AVATAR_ID,
  avatarUrl = null,
  uid = null,
  connected,
  onSave,
  onClose,
}: Omit<EditUsernameModalProps, 'open'>) {
  const [draft, setDraft] = useState(initialNickname);
  const [draftAvatarId, setDraftAvatarId] = useState(avatarId || DEFAULT_AVATAR_ID);
  const [packFilter, setPackFilter] = useState<AvatarPackKey | 'all'>('all');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const trimmed = draft.trim();
  const isUnchangedName =
    trimmed.length >= 2 && trimmed.toLowerCase() === initialNickname.trim().toLowerCase();
  const avatarChanged = draftAvatarId !== (avatarId || DEFAULT_AVATAR_ID);

  const availability = useUsernameAvailability(draft, {
    uid,
    enabled: connected,
  });

  const isTakenOrInvalid =
    !isUnchangedName && (availability.status === 'taken' || availability.status === 'invalid');
  const isValid = isUnchangedName || availability.status === 'valid';
  const canSave = !submitting && (isUnchangedName || (connected && availability.status === 'valid'));

  const visibleAvatars =
    packFilter === 'all'
      ? AVATAR_CATALOG
      : AVATAR_CATALOG.filter((item) => item.pack === packFilter);

  async function handleRandomName() {
    setSubmitError(null);
    const candidates = shuffleCandidates(trimmed);
    for (const candidate of candidates) {
      const check = await checkUsernameAvailability(candidate, { uid });
      if (check.status === 'valid') {
        setDraft(candidate);
        return;
      }
    }
    const base = candidates[0] ?? 'Spark';
    setDraft(`${base}${Math.floor(10 + Math.random() * 89)}`);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;

    if (isUnchangedName && !avatarChanged) {
      onClose();
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    let finalName = trimmed || initialNickname.trim() || 'Player';
    if (!isUnchangedName) {
      const claim = await claimServerUsername(trimmed, initialNickname);
      if (!claim.ok) {
        setSubmitting(false);
        setSubmitError(
          claim.reason === 'taken'
            ? `"${trimmed}" was just taken. Try another username.`
            : 'Please enter a valid username (2–24 characters).',
        );
        return;
      }
      finalName = claim.displayName;
    }

    try {
      await onSave(finalName, draftAvatarId);
      onClose();
    } catch {
      setSubmitError('Could not save identity changes right now.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fw-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fw-edit-username-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="fw-modal-panel fw-identity-modal fw-stack">
        <div className="fw-modal-head">
          <div className="fw-stack-sm" style={{ gap: 2 }}>
            <p className="fw-kicker">Player Identity</p>
            <h2 id="fw-edit-username-title" className="fw-h2">
              Edit Username &amp; Avatar
            </h2>
          </div>
          <button
            type="button"
            className="fw-icon-box-btn fw-modal-close"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close identity editor"
            title="Close"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <form className="fw-stack-sm" onSubmit={handleSubmit}>
          <div className="fw-seat-preview" aria-hidden="true">
            <PlayerAvatar
              avatarId={draftAvatarId}
              avatarUrl={avatarUrl}
              alt=""
              className="fw-seat-preview__avatar-img"
            />
            <div className="fw-seat-preview__text">
              <span className="fw-seat-preview__name">{trimmed || 'Player'}</span>
              <span className="fw-seat-preview__sub">Shown in lobbies, matches &amp; invites</span>
            </div>
          </div>

          <label className="fw-field-label" htmlFor="fw-modal-username-input">
            Username (2–24 characters)
          </label>
          <div className="fw-nickname-row">
            <div className="fw-input-wrap">
              <input
                id="fw-modal-username-input"
                className={[
                  'fw-input',
                  isValid ? 'fw-input--valid' : '',
                  isTakenOrInvalid ? 'fw-input--taken' : '',
                  !isUnchangedName && availability.status === 'taken' ? 'fw-input--has-tag' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                type="text"
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value);
                  setSubmitError(null);
                }}
                placeholder="Enter a unique username"
                required
                minLength={2}
                maxLength={24}
                autoFocus
                autoComplete="nickname"
                autoCapitalize="none"
                spellCheck={false}
                disabled={submitting}
              />
              {!isUnchangedName && availability.status === 'taken' ? (
                <span className="fw-input-inline-status">Taken</span>
              ) : null}
            </div>
            <button
              type="button"
              className="fw-icon-box-btn"
              onClick={() => void handleRandomName()}
              disabled={!connected || submitting}
              aria-label="Generate random available username"
              title="Random available name"
            >
              <Shuffle size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="fw-identity-modal__avatars">
            <span className="fw-field-label">Choose Avatar</span>
            <div className="fw-avatar-packs" role="tablist" aria-label="Avatar packs">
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
            <div className="fw-avatar-grid fw-avatar-grid--compact" role="radiogroup" aria-label="Avatar options">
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

          {submitError ? (
            <p className="fw-small fw-username-hint--taken" role="status">
              {submitError}
            </p>
          ) : null}

          <div className="fw-lobby__actions" style={{ marginTop: 6 }}>
            <button
              type="button"
              className="fw-btn fw-btn--ghost"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="fw-btn fw-btn--primary"
              disabled={!canSave}
            >
              <Check size={15} aria-hidden="true" />
              <span>{submitting ? 'Saving…' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function EditUsernameModal({
  open,
  initialNickname,
  avatarId,
  avatarUrl,
  uid,
  connected,
  onSave,
  onClose,
}: EditUsernameModalProps) {
  if (!open) return null;
  return (
    <EditUsernameModalBody
      key={`${initialNickname}-${avatarId ?? ''}-open`}
      initialNickname={initialNickname}
      avatarId={avatarId}
      avatarUrl={avatarUrl}
      uid={uid}
      connected={connected}
      onSave={onSave}
      onClose={onClose}
    />
  );
}
