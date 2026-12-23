import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Copy,
  Download,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import {
  bulkDeleteFeedbackAdmin,
  bulkUpdateFeedbackStatusAdmin,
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

type AdminStatusFilter = 'all' | FeedbackStatus;
type AdminCategoryFilter = 'all' | FeedbackCategory;
type AdminSenderFilter = 'all' | 'signed-in' | 'guest';
type AdminSortOrder = 'newest' | 'oldest' | 'status';

const STATUS_OPTIONS: CustomSelectOption[] = [
  { value: 'open', label: 'Open' },
  { value: 'reviewed', label: 'Reviewed' },
  { value: 'resolved', label: 'Resolved' },
];

const CATEGORY_FILTER_OPTIONS: CustomSelectOption[] = [
  { value: 'all', label: 'All Categories' },
  { value: 'bug', label: 'Bug' },
  { value: 'feature', label: 'Feature' },
  { value: 'gameplay', label: 'Gameplay' },
  { value: 'other', label: 'Other' },
];

const SENDER_FILTER_OPTIONS: CustomSelectOption[] = [
  { value: 'all', label: 'All Senders' },
  { value: 'signed-in', label: 'Signed-in' },
  { value: 'guest', label: 'Guests' },
];

const SORT_OPTIONS: CustomSelectOption[] = [
  { value: 'newest', label: 'Newest First' },
  { value: 'oldest', label: 'Oldest First' },
  { value: 'status', label: 'By Status' },
];

const CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  bug: 'Bug',
  feature: 'Feature',
  gameplay: 'Gameplay',
  other: 'Other',
};

const STATUS_RANK: Record<FeedbackStatus, number> = {
  open: 0,
  reviewed: 1,
  resolved: 2,
};

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AdminFeedbackScreen({
  adminEmail,
  onBack,
}: AdminFeedbackScreenProps) {
  const [items, setItems] = useState<FeedbackDoc[]>([]);
  const [statusFilter, setStatusFilter] = useState<AdminStatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<AdminCategoryFilter>('all');
  const [senderFilter, setSenderFilter] = useState<AdminSenderFilter>('all');
  const [sortOrder, setSortOrder] = useState<AdminSortOrder>('newest');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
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

  const hydrateDrafts = useCallback((list: FeedbackDoc[]) => {
    const nextStatuses: Record<string, FeedbackStatus> = {};
    const nextNotes: Record<string, string> = {};
    for (const entry of list) {
      nextStatuses[entry.id] = entry.status;
      nextNotes[entry.id] = entry.adminNote;
    }
    setDraftStatuses(nextStatuses);
    setDraftNotes(nextNotes);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setNotice(null);
    setConfirmDeleteId(null);
    setConfirmBulkDelete(false);
    try {
      const list = await loadAllFeedbackAdmin();
      setItems(list);
      hydrateDrafts(list);
      setSelectedIds(new Set());
    } catch {
      setNotice({ kind: 'err', text: 'Failed to load feedback entries from Firestore.' });
    } finally {
      setLoading(false);
    }
  }, [hydrateDrafts, setNotice]);

  useEffect(() => {
    let active = true;
    void loadAllFeedbackAdmin()
      .then((list) => {
        if (!active) return;
        setItems(list);
        hydrateDrafts(list);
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
  }, [hydrateDrafts, setNotice]);

  const counts = useMemo(
    () => ({
      total: items.length,
      open: items.filter((i) => i.status === 'open').length,
      reviewed: items.filter((i) => i.status === 'reviewed').length,
      resolved: items.filter((i) => i.status === 'resolved').length,
      guests: items.filter((i) => i.uid === 'guest').length,
    }),
    [items],
  );

  const filteredItems = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (senderFilter === 'guest' && item.uid !== 'guest') return false;
      if (senderFilter === 'signed-in' && item.uid === 'guest') return false;
      if (!needle) return true;
      return (
        item.authorName.toLowerCase().includes(needle) ||
        item.authorEmail.toLowerCase().includes(needle) ||
        item.message.toLowerCase().includes(needle) ||
        item.adminNote.toLowerCase().includes(needle) ||
        item.id.toLowerCase().includes(needle) ||
        item.category.toLowerCase().includes(needle)
      );
    });

    if (sortOrder === 'oldest') {
      return [...list].sort((a, b) => a.createdAtMs - b.createdAtMs);
    }
    if (sortOrder === 'status') {
      return [...list].sort(
        (a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || b.createdAtMs - a.createdAtMs,
      );
    }
    return [...list].sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [items, statusFilter, categoryFilter, senderFilter, searchQuery, sortOrder]);

  const allVisibleSelected =
    filteredItems.length > 0 && filteredItems.every((item) => selectedIds.has(item.id));
  const selectedCount = selectedIds.size;

  function toggleSelect(id: string) {
    setConfirmBulkDelete(false);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function toggleSelectAllVisible() {
    setConfirmBulkDelete(false);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const item of filteredItems) next.delete(item.id);
      } else {
        for (const item of filteredItems) next.add(item.id);
      }
      return next;
    });
  }

  async function handleSave(item: FeedbackDoc, statusOverride?: FeedbackStatus) {
    const nextStatus = statusOverride ?? draftStatuses[item.id] ?? item.status;
    const nextNote = draftNotes[item.id] ?? item.adminNote;
    setBusyId(item.id);
    setNotice(null);
    try {
      await updateFeedbackStatusAdmin(item.id, {
        status: nextStatus,
        adminNote: nextNote,
      });
      const cleanNote = nextNote.trim().slice(0, 500);
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id
            ? { ...row, status: nextStatus, adminNote: cleanNote, updatedAtMs: Date.now() }
            : row,
        ),
      );
      setDraftStatuses((prev) => ({ ...prev, [item.id]: nextStatus }));
      setDraftNotes((prev) => ({ ...prev, [item.id]: cleanNote }));
      setNotice({ kind: 'ok', text: `Updated feedback from ${item.authorName}.` });
    } catch {
      setNotice({ kind: 'err', text: 'Could not save update. Please try again.' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(item: FeedbackDoc) {
    setBusyId(item.id);
    setConfirmDeleteId(null);
    setNotice(null);
    try {
      await deleteFeedbackAdmin(item.id);
      setItems((prev) => prev.filter((row) => row.id !== item.id));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
      setNotice({ kind: 'ok', text: `Deleted feedback entry from ${item.authorName}.` });
    } catch {
      setNotice({ kind: 'err', text: 'Could not delete feedback entry.' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleBulkStatus(nextStatus: FeedbackStatus) {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setBulkBusy(true);
    setConfirmBulkDelete(false);
    setNotice(null);
    try {
      await bulkUpdateFeedbackStatusAdmin(ids, nextStatus);
      const idSet = new Set(ids);
      setItems((prev) =>
        prev.map((row) =>
          idSet.has(row.id) ? { ...row, status: nextStatus, updatedAtMs: Date.now() } : row,
        ),
      );
      setDraftStatuses((prev) => {
        const copy = { ...prev };
        for (const id of ids) copy[id] = nextStatus;
        return copy;
      });
      setSelectedIds(new Set());
      setNotice({ kind: 'ok', text: `Marked ${ids.length} item(s) as ${nextStatus}.` });
    } catch {
      setNotice({ kind: 'err', text: 'Could not apply bulk status update.' });
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleBulkDelete() {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setBulkBusy(true);
    setConfirmBulkDelete(false);
    setNotice(null);
    try {
      await bulkDeleteFeedbackAdmin(ids);
      const idSet = new Set(ids);
      setItems((prev) => prev.filter((row) => !idSet.has(row.id)));
      setSelectedIds(new Set());
      setNotice({ kind: 'ok', text: `Deleted ${ids.length} feedback item(s).` });
    } catch {
      setNotice({ kind: 'err', text: 'Could not delete selected feedback items.' });
    } finally {
      setBulkBusy(false);
    }
  }

  function handleCopyEmail(item: FeedbackDoc) {
    if (!item.authorEmail || !navigator.clipboard) return;
    void navigator.clipboard.writeText(item.authorEmail).then(() => {
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === item.id ? null : prev));
      }, 1800);
    });
  }

  function handleExportJson() {
    const payload = filteredItems.map((item) => ({
      id: item.id,
      senderType: item.uid === 'guest' ? 'guest' : 'signed-in',
      uid: item.uid,
      authorName: item.authorName,
      authorEmail: item.authorEmail,
      category: item.category,
      status: item.status,
      message: item.message,
      adminNote: item.adminNote,
      createdAt: new Date(item.createdAtMs).toISOString(),
      updatedAt: new Date(item.updatedAtMs).toISOString(),
    }));
    triggerDownload(
      `roche-feedback-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
  }

  function handleExportCsv() {
    const headers = [
      'ID',
      'Sender Type',
      'Name',
      'Email',
      'Category',
      'Status',
      'Message',
      'Admin Note',
      'Created At',
    ];
    const rows = filteredItems.map((item) =>
      [
        item.id,
        item.uid === 'guest' ? 'guest' : 'signed-in',
        item.authorName,
        item.authorEmail,
        item.category,
        item.status,
        item.message,
        item.adminNote,
        new Date(item.createdAtMs).toISOString(),
      ]
        .map((cell) => escapeCsvCell(String(cell)))
        .join(','),
    );
    triggerDownload(
      `roche-feedback-${new Date().toISOString().slice(0, 10)}.csv`,
      [headers.join(','), ...rows].join('\n'),
      'text/csv;charset=utf-8',
    );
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

        <div className="fw-nav-cluster">
          <button
            type="button"
            className="fw-btn fw-btn--ghost fw-btn--sm"
            disabled={filteredItems.length === 0}
            onClick={handleExportCsv}
            title="Export filtered feedback as CSV"
          >
            <Download size={14} aria-hidden="true" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            className="fw-btn fw-btn--ghost fw-btn--sm"
            disabled={filteredItems.length === 0}
            onClick={handleExportJson}
            title="Export filtered feedback as JSON"
          >
            <Download size={14} aria-hidden="true" />
            <span>JSON</span>
          </button>
          <button
            type="button"
            className="fw-icon-box-btn"
            onClick={() => void refresh()}
            disabled={loading || bulkBusy}
            aria-label="Refresh feedback inbox"
            title="Refresh"
          >
            <RefreshCw size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="fw-stack-sm">
        <p className="fw-kicker">Admin Console · {adminEmail}</p>
        <h1 id="fw-admin-title" className="fw-title fw-history__title">
          <Shield size={22} aria-hidden="true" />
          <span>Feedback Inbox</span>
        </h1>
        <p className="fw-body">
          Manage all player and guest feedback, filter or search entries, reply with notes, update status, bulk triage, export, or delete.
        </p>
      </div>

      <section className="fw-admin-stats" aria-label="Feedback summary counts">
        <button
          type="button"
          className={`fw-admin-stat-card ${statusFilter === 'all' ? 'fw-admin-stat-card--active' : ''}`}
          onClick={() => setStatusFilter('all')}
        >
          <span className="fw-admin-stat-card__label">Total</span>
          <span className="fw-admin-stat-card__val fw-mono">{counts.total}</span>
        </button>
        <button
          type="button"
          className={`fw-admin-stat-card ${statusFilter === 'open' ? 'fw-admin-stat-card--active' : ''}`}
          onClick={() => setStatusFilter('open')}
        >
          <span className="fw-admin-stat-card__label">Open</span>
          <span className="fw-admin-stat-card__val fw-mono fw-admin-stat-card__val--open">
            {counts.open}
          </span>
        </button>
        <button
          type="button"
          className={`fw-admin-stat-card ${statusFilter === 'reviewed' ? 'fw-admin-stat-card--active' : ''}`}
          onClick={() => setStatusFilter('reviewed')}
        >
          <span className="fw-admin-stat-card__label">Reviewed</span>
          <span className="fw-admin-stat-card__val fw-mono">{counts.reviewed}</span>
        </button>
        <button
          type="button"
          className={`fw-admin-stat-card ${statusFilter === 'resolved' ? 'fw-admin-stat-card--active' : ''}`}
          onClick={() => setStatusFilter('resolved')}
        >
          <span className="fw-admin-stat-card__label">Resolved</span>
          <span className="fw-admin-stat-card__val fw-mono fw-admin-stat-card__val--resolved">
            {counts.resolved}
          </span>
        </button>
        <button
          type="button"
          className={`fw-admin-stat-card ${senderFilter === 'guest' ? 'fw-admin-stat-card--active' : ''}`}
          onClick={() =>
            setSenderFilter((prev) => (prev === 'guest' ? 'all' : 'guest'))
          }
        >
          <span className="fw-admin-stat-card__label">Guests</span>
          <span className="fw-admin-stat-card__val fw-mono">{counts.guests}</span>
        </button>
      </section>

      {notice ? (
        <p
          className={notice.kind === 'err' ? 'fw-feedback-error' : 'fw-feedback-ok'}
          role="status"
        >
          {notice.text}
        </p>
      ) : null}

      <section className="fw-card fw-stack" aria-label="Submitted player feedback">
        <div className="fw-admin-toolbar">
          <div className="fw-admin-search">
            <Search size={14} aria-hidden="true" className="fw-admin-search__icon" />
            <input
              type="search"
              className="fw-input fw-admin-search__input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search message, name, email, note, or ID…"
              aria-label="Search feedback entries"
            />
          </div>

          <div className="fw-admin-filters">
            <div className="fw-admin-filter-select">
              <CustomSelect
                size="sm"
                ariaLabel="Filter by category"
                value={categoryFilter}
                options={CATEGORY_FILTER_OPTIONS}
                onChange={(val) => setCategoryFilter(val as AdminCategoryFilter)}
              />
            </div>
            <div className="fw-admin-filter-select">
              <CustomSelect
                size="sm"
                ariaLabel="Filter by sender type"
                value={senderFilter}
                options={SENDER_FILTER_OPTIONS}
                onChange={(val) => setSenderFilter(val as AdminSenderFilter)}
              />
            </div>
            <div className="fw-admin-filter-select">
              <CustomSelect
                size="sm"
                ariaLabel="Sort feedback entries"
                value={sortOrder}
                options={SORT_OPTIONS}
                onChange={(val) => setSortOrder(val as AdminSortOrder)}
              />
            </div>
          </div>
        </div>

        <div className="fw-history__head fw-history__head--wrap">
          <div className="fw-profile-tabs" role="tablist" aria-label="Filter feedback by status">
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === 'all'}
              className={statusFilter === 'all' ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
              onClick={() => setStatusFilter('all')}
            >
              All ({counts.total})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === 'open'}
              className={statusFilter === 'open' ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
              onClick={() => setStatusFilter('open')}
            >
              Open ({counts.open})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === 'reviewed'}
              className={
                statusFilter === 'reviewed' ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'
              }
              onClick={() => setStatusFilter('reviewed')}
            >
              Reviewed ({counts.reviewed})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === 'resolved'}
              className={
                statusFilter === 'resolved' ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'
              }
              onClick={() => setStatusFilter('resolved')}
            >
              Resolved ({counts.resolved})
            </button>
          </div>

          {filteredItems.length > 0 ? (
            <label className="fw-admin-select-all fw-small">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleSelectAllVisible}
                disabled={bulkBusy}
              />
              <span>Select all shown ({filteredItems.length})</span>
            </label>
          ) : null}
        </div>

        {selectedCount > 0 ? (
          <div className="fw-admin-bulk-bar" role="region" aria-label="Bulk actions">
            <span className="fw-small fw-mono">
              <strong>{selectedCount}</strong> selected
            </span>
            <div className="fw-admin-bulk-bar__actions">
              <button
                type="button"
                className="fw-btn fw-btn--ghost fw-btn--sm"
                disabled={bulkBusy}
                onClick={() => void handleBulkStatus('open')}
              >
                Mark Open
              </button>
              <button
                type="button"
                className="fw-btn fw-btn--ghost fw-btn--sm"
                disabled={bulkBusy}
                onClick={() => void handleBulkStatus('reviewed')}
              >
                Mark Reviewed
              </button>
              <button
                type="button"
                className="fw-btn fw-btn--primary fw-btn--sm"
                disabled={bulkBusy}
                onClick={() => void handleBulkStatus('resolved')}
              >
                <CheckCheck size={14} aria-hidden="true" />
                <span>Mark Resolved</span>
              </button>

              {confirmBulkDelete ? (
                <>
                  <button
                    type="button"
                    className="fw-btn fw-btn--danger fw-btn--sm"
                    disabled={bulkBusy}
                    onClick={() => void handleBulkDelete()}
                  >
                    Confirm Delete ({selectedCount})
                  </button>
                  <button
                    type="button"
                    className="fw-icon-box-btn"
                    disabled={bulkBusy}
                    onClick={() => setConfirmBulkDelete(false)}
                    aria-label="Cancel bulk delete"
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="fw-btn fw-btn--ghost fw-btn--sm"
                  disabled={bulkBusy}
                  onClick={() => setConfirmBulkDelete(true)}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>Delete Selected</span>
                </button>
              )}
            </div>
          </div>
        ) : null}

        {loading ? (
          <p className="fw-small">Loading player feedback…</p>
        ) : filteredItems.length === 0 ? (
          <p className="fw-history__empty">No feedback entries match these filters.</p>
        ) : (
          <ul className="fw-feedback-list">
            {filteredItems.map((item) => {
              const statusVal = draftStatuses[item.id] ?? item.status;
              const noteVal = draftNotes[item.id] ?? item.adminNote;
              const isBusy = busyId === item.id || bulkBusy;
              const isGuest = item.uid === 'guest';
              const isDirty = statusVal !== item.status || noteVal !== item.adminNote;
              const isSelected = selectedIds.has(item.id);
              const confirmingDelete = confirmDeleteId === item.id;

              return (
                <li
                  key={item.id}
                  className={[
                    'fw-feedback-item',
                    'fw-feedback-item--admin',
                    isSelected ? 'fw-feedback-item--selected' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <div className="fw-feedback-item__head">
                    <div className="fw-feedback-item__who">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={isBusy}
                        onChange={() => toggleSelect(item.id)}
                        aria-label={`Select feedback from ${item.authorName}`}
                      />
                      <strong>{item.authorName}</strong>
                      <span
                        className={`fw-feedback-sender-tag fw-mono ${
                          isGuest ? 'fw-feedback-sender-tag--guest' : ''
                        }`}
                      >
                        {isGuest ? 'Guest' : 'Account'}
                      </span>
                      {item.authorEmail ? (
                        <button
                          type="button"
                          className="fw-feedback-email-btn fw-mono"
                          onClick={() => handleCopyEmail(item)}
                          title="Click to copy email address"
                        >
                          <span>{item.authorEmail}</span>
                          {copiedId === item.id ? (
                            <Check size={12} aria-hidden="true" />
                          ) : (
                            <Copy size={12} aria-hidden="true" />
                          )}
                        </button>
                      ) : null}
                      <span className="fw-feedback-item__cat fw-mono">
                        {CATEGORY_LABELS[item.category]}
                      </span>
                      <span className={`fw-feedback-status fw-feedback-status--${item.status}`}>
                        {item.status.toUpperCase()}
                      </span>
                      {isDirty ? (
                        <span className="fw-admin-unsaved fw-mono">Unsaved</span>
                      ) : null}
                    </div>
                    <span className="fw-small fw-mono">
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
                    {item.status !== 'resolved' ? (
                      <button
                        type="button"
                        className="fw-btn fw-btn--ghost fw-btn--sm"
                        disabled={isBusy}
                        onClick={() => void handleSave(item, 'resolved')}
                        title="Quick mark resolved"
                      >
                        <CheckCheck size={14} aria-hidden="true" />
                        <span>Resolve</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="fw-btn fw-btn--ghost fw-btn--sm"
                        disabled={isBusy}
                        onClick={() => void handleSave(item, 'open')}
                        title="Reopen entry"
                      >
                        <RotateCcw size={14} aria-hidden="true" />
                        <span>Reopen</span>
                      </button>
                    )}

                    {confirmingDelete ? (
                      <div className="fw-admin-delete-confirm">
                        <button
                          type="button"
                          className="fw-btn fw-btn--danger fw-btn--sm"
                          disabled={isBusy}
                          onClick={() => void handleDelete(item)}
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          className="fw-icon-box-btn"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(null)}
                          aria-label="Cancel delete"
                        >
                          <X size={14} aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="fw-icon-box-btn"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label="Delete feedback entry"
                        title="Delete feedback"
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    )}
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
