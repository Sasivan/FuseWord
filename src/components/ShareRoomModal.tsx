import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Link2, X } from 'lucide-react';

type ShareRoomModalProps = {
  open: boolean;
  roomCode: string;
  onClose: () => void;
};

export function ShareRoomModal({ open, roomCode, onClose }: ShareRoomModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [copiedField, setCopiedField] = useState<'code' | 'link' | null>(null);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLElement>('button')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const lobbyLink =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?room=${encodeURIComponent(roomCode)}`
      : `/?room=${encodeURIComponent(roomCode)}`;

  function copyValue(kind: 'code' | 'link', value: string) {
    navigator.clipboard?.writeText(value);
    setCopiedField(kind);
    window.setTimeout(() => {
      setCopiedField((prev) => (prev === kind ? null : prev));
    }, 1800);
  }

  return (
    <div className="fw-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        ref={panelRef}
        className="fw-modal-panel fw-share-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="fw-share-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="fw-row-between">
          <div className="fw-stack-sm">
            <h2 id="fw-share-title" className="fw-h2">
              Share Lobby
            </h2>
            <p className="fw-small">
              Invite friends with the room code or direct lobby link.
            </p>
          </div>
          <button
            type="button"
            className="fw-icon-btn"
            onClick={onClose}
            aria-label="Close share dialog"
            title="Close"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="fw-share-field">
          <span className="fw-field-label">Room Code</span>
          <div className="fw-share-field__row">
            <code className="fw-share-field__code fw-mono">{roomCode}</code>
            <button
              type="button"
              className={
                copiedField === 'code'
                  ? 'fw-btn fw-btn--ready fw-btn--sm'
                  : 'fw-btn fw-btn--ghost fw-btn--sm'
              }
              onClick={() => copyValue('code', roomCode)}
            >
              {copiedField === 'code' ? (
                <>
                  <Check size={14} aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy size={14} aria-hidden="true" />
                  <span>Copy Code</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="fw-share-field">
          <span className="fw-field-label">Lobby Link</span>
          <div className="fw-share-field__row">
            <span className="fw-share-field__link fw-mono" title={lobbyLink}>
              <Link2 size={14} aria-hidden="true" className="fw-share-field__link-icon" />
              <span className="fw-share-field__link-text">{lobbyLink}</span>
            </span>
            <button
              type="button"
              className={
                copiedField === 'link'
                  ? 'fw-btn fw-btn--ready fw-btn--sm'
                  : 'fw-btn fw-btn--spark fw-btn--sm'
              }
              onClick={() => copyValue('link', lobbyLink)}
            >
              {copiedField === 'link' ? (
                <>
                  <Check size={14} aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy size={14} aria-hidden="true" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
