import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowLeft, MessageSquare, RefreshCw, SendHorizontal } from 'lucide-react';
import {
  loadMyFeedback,
  submitUserFeedback,
  type FeedbackCategory,
  type FeedbackDoc,
} from '../../lib/firebase.js';
import { CustomSelect, type CustomSelectOption } from '../CustomSelect.js';
import { pushNotification } from '../../lib/notifications.js';

type FeedbackScreenProps = {
  user: User | null;
  displayName: string;
  onBack: () => void;
};

const CATEGORY_OPTIONS: CustomSelectOption[] = [
  { value: 'gameplay', label: 'Gameplay & Balance' },
  { value: 'feature', label: 'Feature Idea' },
  { value: 'bug', label: 'Bug Report' },
  { value: 'other', label: 'General Feedback' },
];

const CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  bug: 'Bug',
  feature: 'Feature',
  gameplay: 'Gameplay',
  other: 'Other',
};

export function FeedbackScreen({
  user,
  displayName,
  onBack,
}: FeedbackScreenProps) {
  const [category, setCategory] = useState<FeedbackCategory>('gameplay');
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingList, setLoadingList] = useState(() => Boolean(user));
  const [myFeedback, setMyFeedback] = useState<FeedbackDoc[]>([]);
  const [notice, setNoticeRaw] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const setNotice = useCallback((next: { kind: 'ok' | 'err'; text: string } | null) => {
    setNoticeRaw(next);
    if (next) {
      pushNotification({
        sender: 'system',
        senderLabel: 'System',
        kind: next.kind === 'err' ? 'error' : 'message',
        tone: next.kind === 'err' ? 'error' : 'success',
        title: next.kind === 'err' ? 'Feedback error' : 'Feedback',
        detail: next.text,
      });
    }
  }, []);

  const refreshList = useCallback(async () => {
    if (!user) {
      setMyFeedback([]);
      return;
    }
    setLoadingList(true);
    try {
      const items = await loadMyFeedback(user.uid);
      setMyFeedback(items);
    } catch {
      setNotice({ kind: 'err', text: 'Could not load your previous feedback right now.' });
    } finally {
      setLoadingList(false);
    }
  }, [user, setNotice]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void loadMyFeedback(user.uid)
      .then((items) => {
        if (!active) return;
        setMyFeedback(items);
        setLoadingList(false);
      })
      .catch(() => {
        if (!active) return;
        setNotice({ kind: 'err', text: 'Could not load your previous feedback right now.' });
        setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, [user, setNotice]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (message.trim().length < 5) {
      setNotice({ kind: 'err', text: 'Please enter at least 5 characters.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const created = await submitUserFeedback({
        category,
        message,
        authorName: user ? displayName : guestName.trim() || displayName || 'Guest',
        authorEmail: user ? undefined : guestEmail.trim(),
      });
      setMessage('');
      setMyFeedback((prev) => [created, ...prev]);
      setNotice({ kind: 'ok', text: 'Feedback sent. Thank you for helping improve Roche.' });
    } catch (error) {
      setNotice({
        kind: 'err',
        text: error instanceof Error ? error.message : 'Failed to submit feedback.',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="fw-page fw-profile-page fw-stack" aria-labelledby="fw-feedback-title">
      <div className="fw-page-topbar">
        <div className="fw-nav-cluster">
          <button
            type="button"
            className="fw-icon-box-btn"
            onClick={onBack}
            aria-label="Back to profile"
            title="Back"
          >
            <ArrowLeft size={16} aria-hidden="true" />
          </button>
        </div>

        {user ? (
          <button
            type="button"
            className="fw-icon-box-btn"
            onClick={() => void refreshList()}
            disabled={loadingList}
            aria-label="Refresh my feedback"
            title="Refresh"
          >
            <RefreshCw size={15} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="fw-stack-sm">
        <p className="fw-kicker">Player Feedback</p>
        <h1 id="fw-feedback-title" className="fw-title">
          Send Feedback
        </h1>
        <p className="fw-body">
          Share bug reports, rule ideas, or matchmaking suggestions directly with the developer — no account required.
        </p>
      </div>

      <div className="fw-profile-grid">
        <section className="fw-card fw-stack" aria-label="Submit feedback form">
          <div className="fw-stack-sm" style={{ gap: 2 }}>
            <h2 className="fw-h3 fw-history__title">
              <MessageSquare size={16} aria-hidden="true" />
              <span>New Message</span>
            </h2>
            <p className="fw-small">
              {user ? (
                <>
                  Sending as <strong className="fw-identity-inline__name">{displayName}</strong>
                </>
              ) : (
                'Name and email are optional for guests.'
              )}
            </p>
          </div>

          {notice ? (
            <p
              className={notice.kind === 'err' ? 'fw-feedback-error' : 'fw-feedback-ok'}
              role="status"
            >
              {notice.text}
            </p>
          ) : null}

          <form className="fw-stack-sm" onSubmit={handleSubmit}>
            {!user ? (
              <div className="fw-home-feedback__guest-row">
                <label className="fw-field">
                  <span className="fw-field-label">Name (optional)</span>
                  <input
                    type="text"
                    className="fw-input"
                    maxLength={24}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder={displayName && displayName !== 'Player' ? displayName : 'Guest'}
                    disabled={busy}
                  />
                </label>
                <label className="fw-field">
                  <span className="fw-field-label">Email (optional)</span>
                  <input
                    type="email"
                    className="fw-input"
                    maxLength={128}
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="you@example.com"
                    disabled={busy}
                  />
                </label>
              </div>
            ) : null}

            <label className="fw-field-label" htmlFor="fw-fb-category">
              Category
            </label>
            <CustomSelect
              id="fw-fb-category"
              ariaLabel="Feedback category"
              value={category}
              disabled={busy}
              options={CATEGORY_OPTIONS}
              onChange={(val) => setCategory(val as FeedbackCategory)}
            />

            <label className="fw-field-label" htmlFor="fw-fb-message">
              Message (5–1500 characters)
            </label>
            <textarea
              id="fw-fb-message"
              className="fw-textarea"
              rows={6}
              minLength={5}
              maxLength={1500}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe what happened, what felt great, or what should improve..."
              disabled={busy}
            />

            <button
              type="submit"
              className="fw-btn fw-btn--primary fw-btn--block"
              disabled={busy || message.trim().length < 5}
            >
              <SendHorizontal size={15} aria-hidden="true" />
              <span>{busy ? 'Sending…' : 'Submit Feedback'}</span>
            </button>
          </form>
        </section>

        <section className="fw-card fw-stack" aria-label="Your submitted feedback">
          <div className="fw-stack-sm" style={{ gap: 2 }}>
            <h2 className="fw-h3">
              {user ? `Your Submissions (${myFeedback.length})` : `Sent This Session (${myFeedback.length})`}
            </h2>
            <p className="fw-small">
              {user
                ? 'Track status and developer replies.'
                : 'Sign in if you want to track status and developer replies across sessions.'}
            </p>
          </div>

          {loadingList ? (
            <p className="fw-small">Loading your submissions…</p>
          ) : myFeedback.length === 0 ? (
            <p className="fw-history__empty">
              {user
                ? 'You have not submitted any feedback yet.'
                : 'Messages you send during this session will appear here.'}
            </p>
          ) : (
            <ul className="fw-feedback-list">
              {myFeedback.map((item) => (
                <li key={item.id} className="fw-feedback-item">
                  <div className="fw-feedback-item__head">
                    <span className="fw-feedback-item__cat fw-mono">
                      {CATEGORY_LABELS[item.category]}
                    </span>
                    <span className={`fw-feedback-status fw-feedback-status--${item.status}`}>
                      {item.status.toUpperCase()}
                    </span>
                  </div>
                  <p className="fw-feedback-item__msg">{item.message}</p>
                  {item.adminNote ? (
                    <p className="fw-feedback-item__note">
                      <strong>Admin reply:</strong> {item.adminNote}
                    </p>
                  ) : null}
                  <span className="fw-small">
                    {new Date(item.createdAtMs).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
