import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Palette,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { APP_THEMES, type AppThemeId } from '../lib/light-mode.js';
import { getSoundVolume, setSoundVolume } from '../lib/sounds.js';
import {
  InviteFriendsPanel,
  type InviteFriendsSharedProps,
} from './ShareRoomModal.js';

type SettingsSubPage = 'main' | 'themes' | 'invite';

type SettingsPopupProps = {
  open: boolean;
  onClose: () => void;
  muted: boolean;
  onToggleSound: () => void;
  themeId: AppThemeId;
  onSelectTheme: (themeId: AppThemeId) => void;
  inviteProps?: InviteFriendsSharedProps;
  initialSubPage?: SettingsSubPage;
};

function SettingsPopupBody({
  onClose,
  muted,
  onToggleSound,
  themeId,
  onSelectTheme,
  inviteProps,
  initialSubPage = 'main',
}: Omit<SettingsPopupProps, 'open'>) {
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [volume, setVolume] = useState(() => getSoundVolume());
  const [subPage, setSubPage] = useState<SettingsSubPage>(initialSubPage);

  useEffect(() => {
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    panelRef.current
      ?.querySelector<HTMLElement>('button, [href], input, select, textarea, [tabindex]')
      ?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      returnFocusRef.current?.focus?.();
    };
  }, [onClose]);

  function handleVolumeChange(next: number) {
    setVolume(next);
    setSoundVolume(next);
  }

  const activeTheme = APP_THEMES.find((t) => t.id === themeId) ?? APP_THEMES[0];
  const headingTitle =
    subPage === 'themes'
      ? 'Color Theme'
      : subPage === 'invite'
        ? 'Invite Friends'
        : 'Settings';
  const headingSub =
    subPage === 'themes'
      ? 'Choose your preferred arena palette.'
      : subPage === 'invite'
        ? 'Invite friends or search players by username.'
        : 'Adjust sound, theme appearance, and friend invites.';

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
          <div className="fw-settings__head-left">
            {subPage !== 'main' ? (
              <button
                type="button"
                className="fw-icon-box-btn"
                onClick={() => setSubPage('main')}
                aria-label="Back to settings"
                title="Back"
              >
                <ArrowLeft size={16} aria-hidden="true" />
              </button>
            ) : null}
            <div className="fw-stack-sm" style={{ gap: 2 }}>
              <h2 id="fw-settings-title" className="fw-h2">
                {headingTitle}
              </h2>
              <p className="fw-small">{headingSub}</p>
            </div>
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

        {subPage === 'main' ? (
          <>
            <div className="fw-settings__section">
              <span className="fw-field-label">Sound</span>
              <div className="fw-settings__row">
                <button
                  type="button"
                  className={
                    muted
                      ? 'fw-btn fw-btn--ghost fw-btn--sm'
                      : 'fw-btn fw-btn--primary fw-btn--sm'
                  }
                  aria-pressed={!muted}
                  onClick={onToggleSound}
                >
                  {muted ? (
                    <VolumeX size={15} aria-hidden="true" />
                  ) : (
                    <Volume2 size={15} aria-hidden="true" />
                  )}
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
              <span className="fw-field-label">Options</span>
              <div className="fw-settings-nav-list">
                <button
                  type="button"
                  className="fw-settings-nav-row"
                  onClick={() => setSubPage('themes')}
                >
                  <span className="fw-settings-nav-row__left">
                    <span className="fw-settings-nav-row__icon" aria-hidden="true">
                      <Palette size={16} />
                    </span>
                    <span className="fw-settings-nav-row__text">
                      <span className="fw-settings-nav-row__title">Theme</span>
                      <span className="fw-small">{activeTheme.label}</span>
                    </span>
                  </span>
                  <span className="fw-settings-nav-row__right">
                    <span className="fw-theme-swatch fw-theme-swatch--mini" aria-hidden="true">
                      <span className="fw-theme-swatch__half" style={{ background: activeTheme.bg }} />
                      <span className="fw-theme-swatch__half" style={{ background: activeTheme.surface }} />
                      <span className="fw-theme-swatch__accent" style={{ background: activeTheme.accent }} />
                    </span>
                    <ChevronRight size={16} className="fw-settings-nav-row__chev" aria-hidden="true" />
                  </span>
                </button>

                <button
                  type="button"
                  className="fw-settings-nav-row"
                  onClick={() => setSubPage('invite')}
                >
                  <span className="fw-settings-nav-row__left">
                    <span className="fw-settings-nav-row__icon" aria-hidden="true">
                      <UserPlus size={16} />
                    </span>
                    <span className="fw-settings-nav-row__text">
                      <span className="fw-settings-nav-row__title">Invite Friends</span>
                      <span className="fw-small">
                        {inviteProps?.roomCode
                          ? `Room #${inviteProps.roomCode} · Invite or search`
                          : 'Search players & invite to lobby'}
                      </span>
                    </span>
                  </span>
                  <span className="fw-settings-nav-row__right">
                    <ChevronRight size={16} className="fw-settings-nav-row__chev" aria-hidden="true" />
                  </span>
                </button>
              </div>
            </div>
          </>
        ) : subPage === 'themes' ? (
          <div className="fw-settings__section">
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
                    {selected ? (
                      <Check size={14} className="fw-theme-card__check" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <InviteFriendsPanel
            roomCode={inviteProps?.roomCode ?? null}
            myUid={inviteProps?.myUid ?? null}
            myName={inviteProps?.myName ?? 'Player'}
            myAvatarId={inviteProps?.myAvatarId}
            social={inviteProps?.social}
            onRefreshSocial={inviteProps?.onRefreshSocial}
            onInviteToLobby={inviteProps?.onInviteToLobby}
            onOpenPlayerModal={inviteProps?.onOpenPlayerModal}
          />
        )}
      </div>
    </div>
  );
}

export function SettingsPopup({ open, ...rest }: SettingsPopupProps) {
  if (!open) return null;
  return <SettingsPopupBody key="settings-open" {...rest} />;
}
