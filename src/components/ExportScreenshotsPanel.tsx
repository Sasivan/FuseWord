import { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  FolderUp,
  Image as ImageIcon,
  Monitor,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import {
  clearDriveAccessToken,
  connectGoogleDrive,
  formatAuthError,
  getDriveAccessToken,
} from '../lib/firebase.js';
import {
  EXPORT_TARGETS,
  VIEWPORT_PRESETS,
  type CapturedScreenshot,
  type ExportRenderContext,
  type ExportTargetId,
  type ViewportPresetId,
} from '../lib/exportTypes.js';
import {
  downloadScreenshotsZip,
  runScreenshotCaptureBatch,
  triggerDataUrlDownload,
} from '../lib/screenshotExporter.js';
import {
  DriveAuthExpiredError,
  exportCapturesToGoogleDrive,
  type DriveExportResult,
} from '../lib/googleDriveExport.js';

type ExportScreenshotsPanelProps = {
  context: ExportRenderContext;
};

type BusyPhase = 'idle' | 'capturing' | 'uploading' | 'zipping';

function viewportIcon(id: ViewportPresetId) {
  switch (id) {
    case 'desktop':
      return <Monitor size={14} aria-hidden="true" />;
    case 'tablet':
      return <Tablet size={14} aria-hidden="true" />;
    case 'mobile':
      return <Smartphone size={14} aria-hidden="true" />;
  }
}

export function ExportScreenshotsPanel({ context }: ExportScreenshotsPanelProps) {
  const [selectedViewports, setSelectedViewports] = useState<ViewportPresetId[]>([
    'desktop',
    'tablet',
    'mobile',
  ]);
  const [selectedTargets, setSelectedTargets] = useState<ExportTargetId[]>(() =>
    EXPORT_TARGETS.map((t) => t.id),
  );
  const [captures, setCaptures] = useState<CapturedScreenshot[]>([]);
  const [previewFilter, setPreviewFilter] = useState<ViewportPresetId | 'all'>('all');
  const [lightboxShot, setLightboxShot] = useState<CapturedScreenshot | null>(null);

  const [busyPhase, setBusyPhase] = useState<BusyPhase>('idle');
  const [progress, setProgress] = useState<{ done: number; total: number; label: string }>({
    done: 0,
    total: 0,
    label: '',
  });
  const [driveConnected, setDriveConnected] = useState(() => Boolean(getDriveAccessToken()));
  const [driveResult, setDriveResult] = useState<DriveExportResult | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const cancelledRef = useRef(false);
  const capturedThemeRef = useRef<string | null>(null);

  const activeViewports = useMemo(
    () => VIEWPORT_PRESETS.filter((v) => selectedViewports.includes(v.id)),
    [selectedViewports],
  );
  const totalPlannedShots = activeViewports.length * selectedTargets.length;
  const isBusy = busyPhase !== 'idle';

  const pageTargets = useMemo(() => EXPORT_TARGETS.filter((t) => t.category === 'page'), []);
  const popupTargets = useMemo(() => EXPORT_TARGETS.filter((t) => t.category === 'popup'), []);

  const filteredCaptures = useMemo(
    () =>
      previewFilter === 'all'
        ? captures
        : captures.filter((c) => c.viewport.id === previewFilter),
    [captures, previewFilter],
  );

  function toggleViewport(id: ViewportPresetId) {
    setSelectedViewports((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function toggleTarget(id: ExportTargetId) {
    setSelectedTargets((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function applyTargetPreset(mode: 'all' | 'pages' | 'popups' | 'none') {
    if (mode === 'all') {
      setSelectedTargets(EXPORT_TARGETS.map((t) => t.id));
    } else if (mode === 'pages') {
      setSelectedTargets(pageTargets.map((t) => t.id));
    } else if (mode === 'popups') {
      setSelectedTargets(popupTargets.map((t) => t.id));
    } else {
      setSelectedTargets([]);
    }
  }

  async function ensureFreshCaptures(): Promise<CapturedScreenshot[] | null> {
    if (totalPlannedShots === 0) {
      setNotice({
        kind: 'err',
        text: 'Select at least one screen size and one page or popup.',
      });
      return null;
    }

    cancelledRef.current = false;
    setBusyPhase('capturing');
    setNotice(null);
    setProgress({ done: 0, total: totalPlannedShots, label: 'Preparing capture frame…' });

    const list = await runScreenshotCaptureBatch({
      targetIds: selectedTargets,
      viewports: activeViewports,
      context,
      onProgress: (done, total, label) => {
        setProgress({ done, total, label });
      },
      isCancelled: () => cancelledRef.current,
    });

    if (cancelledRef.current) {
      setBusyPhase('idle');
      setNotice({ kind: 'err', text: 'Screenshot capture was cancelled.' });
      return null;
    }

    capturedThemeRef.current = context.themeId;
    setCaptures(list);
    return list;
  }

  async function handleCaptureGallery() {
    try {
      const list = await ensureFreshCaptures();
      if (list) {
        setNotice({
          kind: 'ok',
          text: `Captured ${list.length} screenshot${list.length === 1 ? '' : 's'} with full uncut pages.`,
        });
      }
    } catch (error) {
      setNotice({
        kind: 'err',
        text: error instanceof Error ? error.message : 'Screenshot capture failed.',
      });
    } finally {
      setBusyPhase('idle');
    }
  }

  async function handleDownloadZip() {
    try {
      let batch = captures;
      const matchesCurrentSelection =
        capturedThemeRef.current === context.themeId &&
        batch.length === totalPlannedShots &&
        batch.length > 0 &&
        selectedViewports.every((vp) => batch.some((b) => b.viewport.id === vp)) &&
        selectedTargets.every((tid) => batch.some((b) => b.targetId === tid));

      if (!matchesCurrentSelection) {
        const freshlyCaptured = await ensureFreshCaptures();
        if (!freshlyCaptured) return;
        batch = freshlyCaptured;
      }

      setBusyPhase('zipping');
      setNotice(null);
      await downloadScreenshotsZip(batch);
      setNotice({
        kind: 'ok',
        text: `Downloaded ${batch.length} PNG screenshot${batch.length === 1 ? '' : 's'} as a ZIP archive.`,
      });
    } catch (error) {
      setNotice({
        kind: 'err',
        text: error instanceof Error ? error.message : 'Could not build ZIP download.',
      });
    } finally {
      setBusyPhase('idle');
    }
  }

  async function handleConnectDriveOnly() {
    setNotice(null);
    try {
      await connectGoogleDrive();
      setDriveConnected(true);
      setNotice({
        kind: 'ok',
        text: 'Google Drive connected. Ready to create a folder and save screenshots.',
      });
    } catch (error) {
      setNotice({ kind: 'err', text: formatAuthError(error).message });
    }
  }

  async function handleExportToDrive() {
    setNotice(null);
    setDriveResult(null);

    let accessToken = getDriveAccessToken();
    if (!accessToken) {
      try {
        const connected = await connectGoogleDrive();
        accessToken = connected.accessToken;
        setDriveConnected(true);
      } catch (error) {
        setNotice({ kind: 'err', text: formatAuthError(error).message });
        return;
      }
    }

    try {
      let batch = captures;
      const matchesCurrentSelection =
        capturedThemeRef.current === context.themeId &&
        batch.length === totalPlannedShots &&
        batch.length > 0 &&
        selectedViewports.every((vp) => batch.some((b) => b.viewport.id === vp)) &&
        selectedTargets.every((tid) => batch.some((b) => b.targetId === tid));

      if (!matchesCurrentSelection) {
        const freshlyCaptured = await ensureFreshCaptures();
        if (!freshlyCaptured) return;
        batch = freshlyCaptured;
      }

      setBusyPhase('uploading');
      setProgress({
        done: 0,
        total: batch.length,
        label: 'Creating Google Drive folder…',
      });

      const result = await exportCapturesToGoogleDrive({
        accessToken,
        captures: batch,
        onProgress: (done, total, label) => {
          setProgress({ done, total, label });
        },
      });

      setDriveResult(result);
      setNotice({
        kind: 'ok',
        text: `Saved ${result.uploadedCount} screenshots to Google Drive folder "${result.folderName}".`,
      });
    } catch (error) {
      if (error instanceof DriveAuthExpiredError) {
        clearDriveAccessToken();
        setDriveConnected(false);
      }
      setNotice({
        kind: 'err',
        text: error instanceof Error ? error.message : 'Google Drive upload failed.',
      });
    } finally {
      setBusyPhase('idle');
    }
  }

  function handleCopyFolderUrl() {
    if (!driveResult) return;
    navigator.clipboard?.writeText(driveResult.folderUrl);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  }

  const pct =
    progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;

  return (
    <div className="fw-stack">
      <section className="fw-card fw-stack" aria-label="Export all screenshots">
        <div className="fw-row-between" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div className="fw-stack-sm" style={{ gap: 4 }}>
            <h2 className="fw-h3 fw-history__title">
              <Camera size={16} aria-hidden="true" />
              <span>Export All Pages &amp; Popups</span>
            </h2>
            <p className="fw-small">
              Captures full uncut pages (including all 3 Homescreen scroll bands) and interactive
              modals across Desktop, Tablet, and Mobile viewports.
            </p>
          </div>

          {!driveConnected ? (
            <button
              type="button"
              className="gsi-material-button"
              onClick={() => void handleConnectDriveOnly()}
              disabled={isBusy}
              aria-label="Connect Google Drive for screenshot folder export"
            >
              <span className="gsi-material-button-content-wrapper">
                <span className="gsi-material-button-icon" aria-hidden="true">
                  <svg viewBox="0 0 48 48" width="18" height="18" style={{ display: 'block' }}>
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                </span>
                <span className="gsi-material-button-contents">Connect Google Drive</span>
              </span>
            </button>
          ) : (
            <span className="fw-export-drive-badge">
              <Check size={13} aria-hidden="true" />
              <span>Google Drive Ready</span>
            </span>
          )}
        </div>

        {/* Viewport Sizes */}
        <div className="fw-stack-sm" style={{ gap: 8 }}>
          <span className="fw-field-label">Screen Sizes ({selectedViewports.length} selected)</span>
          <div className="fw-export-sizes">
            {VIEWPORT_PRESETS.map((vp) => {
              const checked = selectedViewports.includes(vp.id);
              return (
                <button
                  key={vp.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  disabled={isBusy}
                  className={checked ? 'fw-export-size-btn fw-export-size-btn--on' : 'fw-export-size-btn'}
                  onClick={() => toggleViewport(vp.id)}
                >
                  {viewportIcon(vp.id)}
                  <span>{vp.label}</span>
                  {checked ? <Check size={13} aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* Pages & Popups Selector */}
        <div className="fw-stack-sm" style={{ gap: 10 }}>
          <div className="fw-row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
            <span className="fw-field-label">
              Pages &amp; Popups ({selectedTargets.length} / {EXPORT_TARGETS.length} · {totalPlannedShots}{' '}
              total PNGs)
            </span>
            <div className="fw-export-presets">
              <button
                type="button"
                className="fw-btn fw-btn--ghost fw-btn--sm"
                disabled={isBusy}
                onClick={() => applyTargetPreset('all')}
              >
                All ({EXPORT_TARGETS.length})
              </button>
              <button
                type="button"
                className="fw-btn fw-btn--ghost fw-btn--sm"
                disabled={isBusy}
                onClick={() => applyTargetPreset('pages')}
              >
                Pages ({pageTargets.length})
              </button>
              <button
                type="button"
                className="fw-btn fw-btn--ghost fw-btn--sm"
                disabled={isBusy}
                onClick={() => applyTargetPreset('popups')}
              >
                Popups ({popupTargets.length})
              </button>
              <button
                type="button"
                className="fw-btn fw-btn--ghost fw-btn--sm"
                disabled={isBusy}
                onClick={() => applyTargetPreset('none')}
              >
                Clear
              </button>
            </div>
          </div>

          <div className="fw-export-target-groups">
            <div className="fw-export-target-group">
              <span className="fw-small fw-export-group-label">Pages (Full Scroll, Uncut)</span>
              <div className="fw-export-target-grid">
                {pageTargets.map((target) => {
                  const checked = selectedTargets.includes(target.id);
                  return (
                    <label
                      key={target.id}
                      className={checked ? 'fw-export-check fw-export-check--on' : 'fw-export-check'}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isBusy}
                        onChange={() => toggleTarget(target.id)}
                      />
                      <span>{target.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="fw-export-target-group">
              <span className="fw-small fw-export-group-label">Popups &amp; Modals</span>
              <div className="fw-export-target-grid">
                {popupTargets.map((target) => {
                  const checked = selectedTargets.includes(target.id);
                  return (
                    <label
                      key={target.id}
                      className={checked ? 'fw-export-check fw-export-check--on' : 'fw-export-check'}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isBusy}
                        onChange={() => toggleTarget(target.id)}
                      />
                      <span>{target.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="fw-export-actions">
          <button
            type="button"
            className="fw-btn fw-btn--primary"
            disabled={isBusy || totalPlannedShots === 0}
            onClick={() => void handleExportToDrive()}
          >
            <FolderUp size={15} aria-hidden="true" />
            <span>
              {busyPhase === 'uploading'
                ? 'Saving to Google Drive…'
                : 'Capture & Save to Google Drive'}
            </span>
          </button>

          <button
            type="button"
            className="fw-btn fw-btn--spark"
            disabled={isBusy || totalPlannedShots === 0}
            onClick={() => void handleDownloadZip()}
          >
            <Download size={15} aria-hidden="true" />
            <span>{busyPhase === 'zipping' ? 'Building ZIP…' : 'Download ZIP'}</span>
          </button>

          <button
            type="button"
            className="fw-btn fw-btn--ghost"
            disabled={isBusy || totalPlannedShots === 0}
            onClick={() => void handleCaptureGallery()}
          >
            <ImageIcon size={15} aria-hidden="true" />
            <span>{busyPhase === 'capturing' ? 'Capturing…' : 'Capture Previews'}</span>
          </button>

          {isBusy ? (
            <button
              type="button"
              className="fw-btn fw-btn--ghost fw-btn--sm"
              onClick={() => {
                cancelledRef.current = true;
              }}
            >
              Cancel
            </button>
          ) : null}
        </div>

        {isBusy ? (
          <div className="fw-export-progress" role="status" aria-live="polite">
            <div className="fw-row-between">
              <span className="fw-small">{progress.label}</span>
              <span className="fw-small fw-mono">
                {progress.done}/{progress.total} ({pct}%)
              </span>
            </div>
            <div className="fw-export-progress__track" aria-hidden="true">
              <div className="fw-export-progress__fill" style={{ width: `${pct}%` }} />
            </div>
          </div>
        ) : null}

        {notice ? (
          <p
            className={notice.kind === 'err' ? 'fw-feedback-error' : 'fw-feedback-ok'}
            role="status"
          >
            {notice.text}
          </p>
        ) : null}

        {driveResult ? (
          <div className="fw-export-drive-result" role="status">
            <div className="fw-stack-sm" style={{ gap: 2 }}>
              <strong style={{ fontSize: '0.94rem' }}>{driveResult.folderName}</strong>
              <span className="fw-small fw-mono">{driveResult.folderUrl}</span>
            </div>
            <div className="fw-lobby__actions">
              <a
                href={driveResult.folderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="fw-btn fw-btn--primary fw-btn--sm"
              >
                <ExternalLink size={14} aria-hidden="true" />
                <span>Open Drive Folder</span>
              </a>
              <button
                type="button"
                className="fw-btn fw-btn--ghost fw-btn--sm"
                onClick={handleCopyFolderUrl}
              >
                {copiedLink ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {captures.length > 0 ? (
        <section className="fw-card fw-stack" aria-label="Captured screenshots preview">
          <div className="fw-row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
            <h3 className="fw-h3">Captured Gallery ({filteredCaptures.length})</h3>
            <div className="fw-profile-tabs" role="tablist" aria-label="Filter captures by screen size">
              <button
                type="button"
                role="tab"
                aria-selected={previewFilter === 'all'}
                className={previewFilter === 'all' ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
                onClick={() => setPreviewFilter('all')}
              >
                All ({captures.length})
              </button>
              {VIEWPORT_PRESETS.map((vp) => {
                const count = captures.filter((c) => c.viewport.id === vp.id).length;
                if (count === 0) return null;
                return (
                  <button
                    key={vp.id}
                    type="button"
                    role="tab"
                    aria-selected={previewFilter === vp.id}
                    className={
                      previewFilter === vp.id ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'
                    }
                    onClick={() => setPreviewFilter(vp.id)}
                  >
                    {vp.shortLabel} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="fw-export-gallery">
            {filteredCaptures.map((shot) => (
              <article key={shot.id} className="fw-export-card">
                <button
                  type="button"
                  className="fw-export-card__thumb-btn"
                  onClick={() => setLightboxShot(shot)}
                  aria-label={`Inspect ${shot.targetLabel} at ${shot.viewport.label}`}
                >
                  <img
                    src={shot.dataUrl}
                    alt={`${shot.targetLabel} (${shot.viewport.label})`}
                    className="fw-export-card__img"
                    loading="lazy"
                  />
                </button>
                <div className="fw-export-card__meta">
                  <div className="fw-stack-sm" style={{ gap: 2, minWidth: 0 }}>
                    <span className="fw-export-card__title">{shot.targetLabel}</span>
                    <span className="fw-small fw-mono">
                      {shot.viewport.shortLabel} · {shot.width}×{shot.height}px
                    </span>
                  </div>
                  <button
                    type="button"
                    className="fw-icon-box-btn"
                    onClick={() => triggerDataUrlDownload(shot.dataUrl, shot.fileName)}
                    aria-label={`Download ${shot.fileName}`}
                    title={`Download ${shot.fileName}`}
                  >
                    <Download size={14} aria-hidden="true" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {lightboxShot ? (
        <div
          className="fw-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${lightboxShot.targetLabel} preview`}
          onClick={() => setLightboxShot(null)}
        >
          <div
            className="fw-modal-panel fw-export-lightbox"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="fw-row-between">
              <div className="fw-stack-sm" style={{ gap: 2 }}>
                <h3 className="fw-h3">{lightboxShot.targetLabel}</h3>
                <span className="fw-small fw-mono">
                  {lightboxShot.viewport.label} · {lightboxShot.width}×{lightboxShot.height}px
                </span>
              </div>
              <div className="fw-lobby__actions">
                <button
                  type="button"
                  className="fw-btn fw-btn--primary fw-btn--sm"
                  onClick={() => triggerDataUrlDownload(lightboxShot.dataUrl, lightboxShot.fileName)}
                >
                  <Download size={14} aria-hidden="true" />
                  <span>Download PNG</span>
                </button>
                <button
                  type="button"
                  className="fw-icon-box-btn"
                  onClick={() => setLightboxShot(null)}
                  aria-label="Close preview"
                  title="Close"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="fw-export-lightbox__scroll">
              <img
                src={lightboxShot.dataUrl}
                alt={`${lightboxShot.targetLabel} full preview`}
                className="fw-export-lightbox__img"
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
