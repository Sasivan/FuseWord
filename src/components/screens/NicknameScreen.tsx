import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Loader2, Shuffle, X } from 'lucide-react';
import { getAvatarDataUri } from '../../lib/avatars.js';
import {
  checkUsernameAvailability,
  claimServerUsername,
  useUsernameAvailability,
} from '../../lib/usernameCheck.js';

type NicknameScreenProps = {
  connected: boolean;
  initialNickname: string;
  uid?: string | null;
  avatarId?: string;
  onContinue: (nickname: string) => void;
  onBack: () => void;
};

const RANDOM_NAMES = [
  'Cinder',
  'Flint',
  'Kestrel',
  'Quartz',
  'Bramble',
  'Spark',
  'Viper',
  'Cobalt',
  'Ember',
  'Falcon',
  'Cipher',
  'Tinder',
];

function shuffleCandidates(current: string): string[] {
  const list = RANDOM_NAMES.filter((name) => name.toLowerCase() !== current.toLowerCase());
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function NicknameScreen({
  connected,
  initialNickname,
  uid = null,
  avatarId,
  onContinue,
  onBack,
}: NicknameScreenProps) {
  const [nickname, setNickname] = useState(initialNickname);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const trimmed = nickname.trim();

  const availability = useUsernameAvailability(nickname, {
    uid,
    enabled: connected,
  });

  const canSubmit = connected && !submitting && availability.status === 'valid';

  async function handleRandomName() {
    setSubmitError(null);
    const candidates = shuffleCandidates(trimmed);
    for (const candidate of candidates) {
      const check = await checkUsernameAvailability(candidate, { uid });
      if (check.status === 'valid') {
        setNickname(candidate);
        return;
      }
    }
    const base = candidates[0] ?? 'Spark';
    setNickname(`${base}${Math.floor(10 + Math.random() * 89)}`);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setSubmitError(null);
    const claim = await claimServerUsername(trimmed, initialNickname);
    setSubmitting(false);
    if (!claim.ok) {
      setSubmitError(
        claim.reason === 'taken'
          ? `"${trimmed}" was just taken. Try another username.`
          : 'Please enter a valid username (2–24 characters).',
      );
      return;
    }
    onContinue(claim.displayName);
  }

  return (
    <main className="fw-page fw-page--narrow fw-stack" aria-labelledby="fw-nickname-title">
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
      </div>

      <div className="fw-stack-sm">
        <p className="fw-kicker">Player Setup</p>
        <h1 id="fw-nickname-title" className="fw-title">
          Choose your name
        </h1>
        <p className="fw-lead">
          Pick a unique nickname for your seat at the table.
        </p>
      </div>

      <form className="fw-card fw-stack" onSubmit={handleSubmit}>
        <div className="fw-seat-preview" aria-hidden="true">
          <img
            src={getAvatarDataUri(avatarId)}
            alt=""
            className="fw-seat-preview__avatar-img"
          />
          <div className="fw-seat-preview__text">
            <span className="fw-seat-preview__name">{trimmed || 'Player'}</span>
            <span className="fw-seat-preview__sub">Table seat preview · 3 lives</span>
          </div>
        </div>

        <div className="fw-stack-sm">
          <div className="fw-field-row">
            <label className="fw-field-label" htmlFor="fw-nickname-entry">
              Username (2–24 characters)
            </label>
            {connected && availability.badgeText ? (
              <span className={`fw-username-badge fw-username-badge--${availability.status}`}>
                {availability.status === 'valid' ? (
                  <Check size={12} aria-hidden="true" />
                ) : availability.status === 'taken' || availability.status === 'invalid' ? (
                  <X size={12} aria-hidden="true" />
                ) : availability.status === 'checking' ? (
                  <Loader2 size={12} className="fw-spin" aria-hidden="true" />
                ) : null}
                <span>{availability.badgeText}</span>
              </span>
            ) : null}
          </div>
          <div className="fw-nickname-row">
            <input
              id="fw-nickname-entry"
              className={
                availability.status === 'valid'
                  ? 'fw-input fw-input--valid'
                  : availability.status === 'taken' || availability.status === 'invalid'
                    ? 'fw-input fw-input--taken'
                    : 'fw-input'
              }
              type="text"
              value={nickname}
              onChange={(event) => {
                setNickname(event.target.value);
                setSubmitError(null);
              }}
              placeholder="Enter a unique username"
              required
              minLength={2}
              maxLength={24}
              autoComplete="nickname"
              autoCapitalize="none"
              spellCheck={false}
              inputMode="text"
              disabled={!connected || submitting}
              aria-describedby="fw-nickname-status"
            />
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
        </div>

        <button
          type="submit"
          className="fw-btn fw-btn--primary fw-btn--lg fw-btn--block"
          disabled={!canSubmit}
          aria-label="Continue with this username"
        >
          <span>{submitting ? 'Claiming…' : 'Continue'}</span>
          <ArrowRight size={16} aria-hidden="true" />
        </button>

        <p
          id="fw-nickname-status"
          className={
            submitError || availability.status === 'taken' || availability.status === 'invalid'
              ? 'fw-small fw-username-hint--taken'
              : availability.status === 'valid'
                ? 'fw-small fw-username-hint--valid'
                : 'fw-small'
          }
          role="status"
        >
          {submitError ? submitError : availability.detailText}
        </p>
      </form>
    </main>
  );
}

