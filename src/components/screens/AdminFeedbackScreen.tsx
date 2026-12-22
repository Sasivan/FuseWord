import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, RefreshCw, Shield, Trash2 } from 'lucide-react';
import {
  deleteFeedbackAdmin,
  loadAllFeedbackAdmin,
  updateFeedbackStatusAdmin,
  type FeedbackCategory,
  type FeedbackDoc,
  type FeedbackStatus,
} from '../../lib/firebase.js';
import { CustomSelect, type CustomSelectOption } from '../CustomSelect.js';
import { pushNotification } from '../../lib/notifications.js';

type AdminFeedbackScreenProps = {
  adminEmail: string;
  onBack: () => void;
};

type AdminFilter = 'all' | FeedbackStatus;

const STATUS_OPTIONS: CustomSelectOption[] = [
  { value: 'open', label: 'Open' },
  { value: 'reviewed', label: 'Reviewed' },
  { value: 'resolved', label: 'Resolved' },
];

const CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  bug: 'Bug',
  feature: 'Feature',
  gameplay: 'Gameplay',
  other: 'Other',
};

export function AdminFeedbackScreen({
  adminEmail,
  onBack,
}: AdminFeedbackScreenProps) {
  const [items, setItems] = useState<FeedbackDoc[]>([]);
  const [filter, setFilter] = useState<AdminFilter>('all');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [draftStatuses, setDraftStatuses] = useState<Record<string, FeedbackStatus>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [notice, setNoticeRaw] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const setNotice = useCallback((next: { kind: 'ok' | 'err'; text: string } | null) => {
    setNoticeRaw(next);
    if (next) {
      pushNotification({
        sender: 'system',
        senderLabel: 'System',
        kind: next.kind === 'err' ? 'error' : 'message',
        tone: next.kind === 'err' ? 'error' : 'success',
        title: next.kind === 'err' ? 'Admin error' : 'Admin',
        detail: next.text,
      });
    }
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setNotice(null);
    try {
      const list = await loadAllFeedbackAdmin();
      setItems(list);
      const nextStatuses: Record<string, FeedbackStatus> = {};
      const nextNotes: Record<string, string> = {};
      for (const entry of list) {
        nextStatuses[entry.id] = entry.status;
        nextNotes[entry.id] = entry.adminNote;
      }
      setDraftStatuses(nextStatuses);
      setDraftNotes(nextNotes);
    } catch {
      setNotice({ kind: 'err', text: 'Failed to load feedback entries from Firestore.' });
    } finally {
      setLoading(false);
    }
  }, [setNotice]);

  useEffect(() => {
    let active = true;
    void loadAllFeedbackAdmin()
      .then((list) => {
        if (!active) return;
        setItems(list);
        const nextStatuses: Record<string, FeedbackStatus> = {};
        const nextNotes: Record<string, string> = {};
        for (const entry of list) {
          nextStatuses[entry.id] = entry.status;
          nextNotes[entry.id] = entry.adminNote;
        }
        setDraftStatuses(nextStatuses);
        setDraftNotes(nextNotes);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setNotice({ kind: 'err', text: 'Failed to load feedback entries from Firestore.' });
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [setNotice]);

  const filteredItems = useMemo(() => {
    if (filter === 'all') return items;
    return items.filter((item) => item.status === filter);
  }, [items, filter]);

  const counts = useMemo(
    () => ({
      open: items.filter((i) => i.status === 'open').length,
      reviewed: items.filter((i) => i.status === 'reviewed').length,
      resolved: items.filter((i) => i.status === 'resolved').length,
    }),
    [items],
  );

  async function handleSave(item: FeedbackDoc) {
    const nextStatus = draftStatuses[item.id] ?? item.status;
    const nextNote = draftNotes[item.id] ?? item.adminNote;
    setBusyId(item.id);
    setNotice(null);
    try {
      await updateFeedbackStatusAdmin(item.id, {
        status: nextStatus,
        adminNote: nextNote,
      });
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id
            ? { ...row, status: nextStatus, adminNote: nextNote.trim().slice(0, 500), updatedAtMs: Date.now() }
            : row,
        ),
      );
      setNotice({ kind: 'ok', text: `Updated feedback from ${item.authorName}.` });
    } catch {
      setNotice({ kind: 'err', text: 'Could not save update. Please try again.' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(item: FeedbackDoc) {
    setBusyId(item.id);
    setNotice(null);
    try {
      await deleteFeedbackAdmin(item.id);
      setItems((prev) => prev.filter((row) => row.id !== item.id));
      setNotice({ kind: 'ok', text: `Removed feedback entry from ${item.authorName}.` });
    } catch {
      setNotice({ kind: 'err', text: 'Could not delete feedback entry.' });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="fw-page fw-profile-page fw-stack" aria-labelledby="fw-admin-title">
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

        <button
          type="button"
          className="fw-icon-box-btn"
          onClick={() => void refresh()}
          disabled={loading}
          aria-label="Refresh feedback inbox"
          title="Refresh"
        >
          <RefreshCw size={15} aria-hidden="true" />
        </button>
      </div>

      <div className="fw-stack-sm">
        <p className="fw-kicker">Admin Console · {adminEmail}</p>
        <h1 id="fw-admin-title" className="fw-title fw-history__title">
          <Shield size={22} aria-hidden="true" />
          <span>Feedback Inbox</span>
        </h1>
        <p className="fw-body">
          Review player reports, respond with notes, and mark resolved items.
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

      <section className="fw-card fw-stack" aria-label="Submitted player feedback">
        <div className="fw-history__head fw-history__head--wrap">
          <div className="fw-profile-tabs" role="tablist" aria-label="Filter feedback by status">
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'all'}
              className={filter === 'all' ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
              onClick={() => setFilter('all')}
            >
              All ({items.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'open'}
              className={filter === 'open' ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
              onClick={() => setFilter('open')}
            >
              Open ({counts.open})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'reviewed'}
              className={filter === 'reviewed' ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
              onClick={() => setFilter('reviewed')}
            >
              Reviewed ({counts.reviewed})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'resolved'}
              className={filter === 'resolved' ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
              onClick={() => setFilter('resolved')}
            >
              Resolved ({counts.resolved})
            </button>
          </div>
        </div>

        {loading ? (
          <p className="fw-small">Loading player feedback…</p>
        ) : filteredItems.length === 0 ? (
          <p className="fw-history__empty">No feedback entries match this filter.</p>
        ) : (
          <ul className="fw-feedback-list">
            {filteredItems.map((item) => {
              const statusVal = draftStatuses[item.id] ?? item.status;
              const noteVal = draftNotes[item.id] ?? item.adminNote;
              const isBusy = busyId === item.id;
              return (
                <li key={item.id} className="fw-feedback-item fw-feedback-item--admin">
                  <div className="fw-feedback-item__head">
                    <div className="fw-feedback-item__who">
                      <strong>{item.authorName}</strong>
                      {item.authorEmail ? (
                        <span className="fw-small fw-mono">{item.authorEmail}</span>
                      ) : null}
                      <span className="fw-feedback-item__cat fw-mono">
                        {CATEGORY_LABELS[item.category]}
                      </span>
                    </div>
                    <span className="fw-small">
                      {new Date(item.createdAtMs).toLocaleString()}
                    </span>
                  </div>

                  <p className="fw-feedback-item__msg">{item.message}</p>

                  <div className="fw-admin-controls">
                    <div className="fw-admin-controls__status">
                      <CustomSelect
                        size="sm"
                        ariaLabel={`Status for feedback ${item.id}`}
                        value={statusVal}
                        disabled={isBusy}
                        options={STATUS_OPTIONS}
                        onChange={(val) =>
                          setDraftStatuses((prev) => ({
                            ...prev,
                            [item.id]: val as FeedbackStatus,
                          }))
                        }
                      />
                    </div>
                    <input
                      type="text"
                      className="fw-input fw-admin-controls__note"
                      maxLength={500}
                      placeholder="Write admin note / reply…"
                      value={noteVal}
                      disabled={isBusy}
                      onChange={(e) =>
                        setDraftNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                    />
                    <button
                      type="button"
                      className="fw-btn fw-btn--primary fw-btn--sm"
                      disabled={isBusy}
                      onClick={() => void handleSave(item)}
                      aria-label="Save feedback update"
                    >
                      <Check size={14} aria-hidden="true" />
                      <span>Save</span>
                    </button>
                    <button
                      type="button"
                      className="fw-icon-box-btn"
                      disabled={isBusy}
                      onClick={() => void handleDelete(item)}
                      aria-label="Delete feedback entry"
                      title="Delete feedback"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
