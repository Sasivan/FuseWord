import { useEffect, useRef, useState } from 'react';
import { getSoundVolume, setSoundVolume } from '../lib/sounds.js';

type SettingsPopupProps = {
  open: boolean;
  onClose: () => void;
  muted: boolean;
  onToggleSound: () => void;
  lightMode: boolean;
  onToggleLightMode: () => void;
};

export function SettingsPopup({
  open,
  onClose,
  muted,
  onToggleSound,
  lightMode,
  onToggleLightMode,
}: SettingsPopupProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [volume, setVolume] = useState(() => getSoundVolume());

  useEffect(() => {
    if (!open) return;

    returnFocusRef.current = document.activeElement as HTMLElement | null;
    panelRef.current?.querySelector<HTMLElement>('button, [href], input, select, textarea, [tabindex]')?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      returnFocusRef.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  function handleVolumeChange(next: number) {
    setVolume(next);
    setSoundVolume(next);
  }

  return (
    <div className="fw-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        ref={panelRef}
        className="fw-modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="fw-settings-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="fw-row-between">
          <h2 id="fw-settings-title" className="fw-h2">
            Audio & Theme
          </h2>
          <button
            type="button"
            className="fw-btn fw-btn--subtle"
            onClick={onClose}
            aria-label="Close settings"
          >
            Close
          </button>
        </div>

        <div className="fw-settings__row">
          <button
            type="button"
            className="fw-btn fw-btn--ghost"
            aria-pressed={muted}
            onClick={onToggleSound}
          >
            Sound: {muted ? 'Off' : 'On'}
          </button>
          <label className="fw-settings__volume" htmlFor="fw-settings-volume">
            <span>Volume</span>
            <input
              id="fw-settings-volume"
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(volume * 100)}
              onChange={(event) => handleVolumeChange(Number(event.target.value) / 100)}
            />
            <span className="fw-settings__volume-value">{Math.round(volume * 100)}%</span>
          </label>
        </div>

        <div className="fw-settings__row">
          <span className="fw-body">Appearance</span>
          <button
            type="button"
            className="fw-btn fw-btn--ghost"
            aria-pressed={lightMode}
            onClick={onToggleLightMode}
          >
            {lightMode ? 'Light theme' : 'Dark theme'}
          </button>
        </div>
      </div>
    </div>
  );
}
