import { memo, useState } from 'react';
import type { User } from 'firebase/auth';
import { CheckCircle2, MessageSquare, SendHorizontal } from 'lucide-react';
import {
  submitUserFeedback,
  type FeedbackCategory,
} from '../lib/firebase.js';
import { pushNotification } from '../lib/notifications.js';
import { CustomSelect, type CustomSelectOption } from './CustomSelect.js';

type HomeFeedbackSectionProps = {
  user?: User | null;
  displayName?: string;
  onRequestSignIn?: () => void;
};

const CATEGORY_OPTIONS: CustomSelectOption[] = [
  { value: 'gameplay', label: 'Gameplay & Balance' },
  { value: 'feature', label: 'Feature Idea' },
  { value: 'bug', label: 'Bug Report' },
  { value: 'other', label: 'General Feedback' },
];

export const HomeFeedbackSection = memo(function HomeFeedbackSection({
  user = null,
  displayName = 'Player',
}: HomeFeedbackSectionProps) {
  const [category, setCategory] = useState<FeedbackCategory>('gameplay');
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorText, setErrorText] = useState('');

  const charCount = message.length;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = message.trim();
    if (trimmed.length < 5) {
      setErrorText('Please enter at least 5 characters.');
      setSent(false);
      return;
    }

    setBusy(true);
    setErrorText('');
    setSent(false);
    try {
      await submitUserFeedback({
        category,
        message: trimmed,
        authorName: user
          ? displayName || user.displayName || 'Player'
          : guestName.trim() || displayName || 'Guest',
        authorEmail: user ? undefined : guestEmail.trim(),
      });
      setMessage('');
      setSent(true);
      pushNotification({
        sender: 'system',
        senderLabel: 'System',
        kind: 'message',
        tone: 'success',
        title: 'Feedback sent',
        detail: 'Your note has been saved and delivered to the admin inbox.',
      });
    } catch (error) {
      const text =
        error instanceof Error ? error.message : 'Could not send feedback right now.';
      setErrorText(text);
      pushNotification({
        sender: 'system',
        senderLabel: 'System',
        kind: 'error',
        tone: 'error',
        title: 'Feedback error',
        detail: text,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      data-scroll-band
      className="fw-landing-scroll fw-scroll-band fw-scroll-band--visible"
      aria-labelledby="fw-home-feedback-title"
    >
      <div className="fw-landing-band-head">
        <h2 id="fw-home-feedback-title" className="fw-title fw-landing-band-title">
          Help shape Roche.
        </h2>
        <p className="fw-body">
          Spotted a bug, lag, or balance tweak? Anyone can share feedback right here — no account
          needed. Every note goes straight to the admin inbox.
        </p>
      </div>

      <div className="fw-landing-panel fw-home-feedback-card">
        <div className="fw-home-feedback__intro">
          <div className="fw-landing-panel__head">
            <span className="fw-landing-panel__icon" aria-hidden="true">
              <MessageSquare size={17} />
            </span>
            <h3 className="fw-h3">Send Feedback</h3>
          </div>
          <p className="fw-small">
            Include the screen or mode where you noticed something so we can verify and ship fixes
            faster.{' '}
            {user
              ? `Sending as ${displayName || user.displayName || 'Player'}.`
              : 'Name and email are optional for guests.'}
          </p>
          {sent ? (
            <div className="fw-home-feedback__ok" role="status">
              <CheckCircle2 size={15} aria-hidden="true" />
              <span>Feedback saved — admin has been notified. Thank you!</span>
            </div>
          ) : null}
          {errorText ? (
            <p className="fw-feedback-error fw-small" role="alert">
              {errorText}
            </p>
          ) : null}
        </div>

        <form className="fw-home-feedback__form" onSubmit={handleSubmit}>
          {!user ? (
            <div className="fw-home-feedback__guest-row">
              <label className="fw-field">
                <span className="fw-field__label">Name (optional)</span>
                <input
                  type="text"
                  className="fw-input"
                  maxLength={24}
                  disabled={busy}
                  value={guestName}
                  placeholder={displayName && displayName !== 'Player' ? displayName : 'Guest'}
                  onChange={(e) => setGuestName(e.target.value)}
                />
              </label>
              <label className="fw-field">
                <span className="fw-field__label">Email (optional)</span>
                <input
                  type="email"
                  className="fw-input"
                  maxLength={128}
                  disabled={busy}
                  value={guestEmail}
                  placeholder="you@example.com"
                  onChange={(e) => {
                    setGuestEmail(e.target.value);
                    if (errorText) setErrorText('');
                  }}
                />
              </label>
            </div>
          ) : null}

          <div className="fw-home-feedback__row">
            <label className="fw-field fw-home-feedback__cat">
              <span className="fw-field__label">Category</span>
              <CustomSelect
                value={category}
                options={CATEGORY_OPTIONS}
                ariaLabel="Feedback category"
                onChange={(val) => setCategory(val as FeedbackCategory)}
                disabled={busy}
              />
            </label>
            <div className="fw-home-feedback__meta fw-mono">
              {charCount}/1500
            </div>
          </div>

          <label className="fw-field">
            <span className="fw-field__label">Message</span>
            <textarea
              className="fw-input fw-home-feedback__textarea"
              rows={3}
              maxLength={1500}
              value={message}
              disabled={busy}
              placeholder="Tell us what felt smooth, buggy, or what you want added next…"
              onChange={(e) => {
                setMessage(e.target.value);
                if (errorText) setErrorText('');
                if (sent) setSent(false);
              }}
            />
          </label>

          <div className="fw-home-feedback__actions">
            <button
              type="submit"
              className="fw-btn fw-btn--primary"
              disabled={busy || message.trim().length < 5}
            >
              <SendHorizontal size={15} aria-hidden="true" />
              <span>{busy ? 'Sending…' : 'Send Feedback'}</span>
            </button>
          </div>
        </form>
      </div>
    </section>
  );
});
