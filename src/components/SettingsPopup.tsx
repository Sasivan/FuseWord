import { useEffect, useRef, useState } from 'react';
import { Check, Volume2, VolumeX, X } from 'lucide-react';
import { APP_THEMES, type AppThemeId } from '../lib/light-mode.js';
import { getSoundVolume, setSoundVolume } from '../lib/sounds.js';

type SettingsPopupProps = {
  open: boolean;
  onClose: () => void;
  muted: boolean;
  onToggleSound: () => void;
  themeId: AppThemeId;
  onSelectTheme: (themeId: AppThemeId) => void;
};

export function SettingsPopup({
  open,
  onClose,
  muted,
  onToggleSound,
  themeId,
  onSelectTheme,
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
        className="fw-modal-panel fw-settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="fw-settings-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="fw-row-between">
          <div className="fw-stack-sm" style={{ gap: 2 }}>
            <h2 id="fw-settings-title" className="fw-h2">
              Audio & Theme
            </h2>
            <p className="fw-small">Adjust table sound and choose your color theme.</p>
          </div>
          <button
            type="button"
            className="fw-icon-box-btn"
            onClick={onClose}
            aria-label="Close settings"
            title="Close"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="fw-settings__section">
          <span className="fw-field-label">Sound</span>
          <div className="fw-settings__row">
            <button
              type="button"
              className={muted ? 'fw-btn fw-btn--ghost fw-btn--sm' : 'fw-btn fw-btn--primary fw-btn--sm'}
              aria-pressed={!muted}
              onClick={onToggleSound}
            >
              {muted ? <VolumeX size={15} aria-hidden="true" /> : <Volume2 size={15} aria-hidden="true" />}
              <span>{muted ? 'Muted' : 'Sound On'}</span>
            </button>
            <label className="fw-settings__volume" htmlFor="fw-settings-volume">
              <input
                id="fw-settings-volume"
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(volume * 100)}
                onChange={(event) => handleVolumeChange(Number(event.target.value) / 100)}
                aria-label="Sound volume"
              />
              <span className="fw-settings__volume-value">{Math.round(volume * 100)}%</span>
            </label>
          </div>
        </div>

        <div className="fw-settings__section">
          <span className="fw-field-label">Theme</span>
          <div className="fw-theme-grid" role="radiogroup" aria-label="Color theme">
            {APP_THEMES.map((theme) => {
              const selected = theme.id === themeId;
              return (
                <button
                  key={theme.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={selected ? 'fw-theme-card fw-theme-card--active' : 'fw-theme-card'}
                  onClick={() => onSelectTheme(theme.id)}
                >
                  <span className="fw-theme-swatch" aria-hidden="true">
                    <span className="fw-theme-swatch__half" style={{ background: theme.bg }} />
                    <span className="fw-theme-swatch__half" style={{ background: theme.surface }} />
                    <span className="fw-theme-swatch__accent" style={{ background: theme.accent }} />
                  </span>
                  <span className="fw-theme-card__label">{theme.label}</span>
                  {selected ? <Check size={14} className="fw-theme-card__check" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
