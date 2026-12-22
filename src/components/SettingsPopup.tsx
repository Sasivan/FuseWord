import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Palette,
  Share2,
  UserPlus,
  X,
} from 'lucide-react';
import { APP_THEMES, type AppThemeId } from '../lib/light-mode.js';
import {
  InviteFriendsPanel,
  type InviteFriendsSharedProps,
} from './ShareRoomModal.js';

export type SettingsSubPage = 'main' | 'themes' | 'invite';

type SettingsPopupProps = {
  open: boolean;
  onClose: () => void;
  themeId: AppThemeId;
  onSelectTheme: (themeId: AppThemeId) => void;
  inviteProps?: InviteFriendsSharedProps;
  initialSubPage?: SettingsSubPage;
};

function SettingsPopupBody({
  onClose,
  themeId,
  onSelectTheme,
  inviteProps,
  initialSubPage = 'main',
}: Omit<SettingsPopupProps, 'open'>) {
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [subPage, setSubPage] = useState<SettingsSubPage>(initialSubPage);

  useEffect(() => {
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    panelRef.current
      ?.querySelector<HTMLElement>('button, [href], input, select, textarea, [tabindex]')
      ?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      returnFocusRef.current?.focus?.({ preventScroll: true });
    };
  }, [onClose]);

  const activeTheme = APP_THEMES.find((t) => t.id === themeId) ?? APP_THEMES[0];
  const inviteSignedIn = inviteProps?.isSignedIn ?? Boolean(inviteProps?.myUid);
  const headingTitle =
    subPage === 'themes'
      ? 'Color Theme'
      : subPage === 'invite'
        ? inviteSignedIn
          ? 'Invite Friends'
          : 'Share Room'
        : 'Settings';

  const headingSub =
    subPage === 'themes'
      ? 'Choose your palette.'
      : subPage === 'invite'
        ? inviteSignedIn
          ? 'Invite friends or copy link.'
          : 'Copy room code or link.'
        : 'Theme and room sharing.';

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
        <div className="fw-modal-head">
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

          <div className="fw-settings__head-right">
            <button
              type="button"
              className="fw-icon-box-btn fw-modal-close"
              onClick={onClose}
              aria-label="Close settings"
              title="Close"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        {subPage === 'main' ? (
          <div className="fw-settings__section">
            <span className="fw-field-label">Preferences</span>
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
                    {inviteSignedIn ? <UserPlus size={16} /> : <Share2 size={16} />}
                  </span>
                  <span className="fw-settings-nav-row__text">
                    <span className="fw-settings-nav-row__title">
                      {inviteSignedIn ? 'Invite Friends' : 'Share Room'}
                    </span>
                    <span className="fw-small">
                      {inviteProps?.roomCode
                        ? `#${inviteProps.roomCode}`
                        : inviteSignedIn
                          ? 'Friends & link'
                          : 'Code & link'}
                    </span>
                  </span>
                </span>
                <span className="fw-settings-nav-row__right">
                  <ChevronRight size={16} className="fw-settings-nav-row__chev" aria-hidden="true" />
                </span>
              </button>
            </div>
          </div>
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
            isSignedIn={inviteSignedIn}
            social={inviteProps?.social}
            onRefreshSocial={inviteProps?.onRefreshSocial}
            onInviteToLobby={inviteProps?.onInviteToLobby}
            onOpenPlayerModal={inviteProps?.onOpenPlayerModal}
            onRequestSignIn={inviteProps?.onRequestSignIn}
          />
        )}
      </div>
    </div>
  );
}

export function SettingsPopup({ open, ...rest }: SettingsPopupProps) {
  if (!open) return null;
  return <SettingsPopupBody key={`settings-open-${rest.initialSubPage ?? 'main'}`} {...rest} />;
}
