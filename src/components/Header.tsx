import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  History,
  Lock,
  LogIn,
  LogOut,
  Menu,
  Palette,
  Settings,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getAvatarDataUri } from '../lib/avatars.js';
import { APP_THEMES, type AppThemeId } from '../lib/light-mode.js';

type HeaderProps = {
  muted: boolean;
  onToggleSound: () => void;
  themeId: AppThemeId;
  onSelectTheme: (themeId: AppThemeId) => void;
  onOpenGuide: () => void;
  guideOpen?: boolean;
  onOpenHistory: () => void;
  historyOpen?: boolean;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  profileOpen?: boolean;
  signedIn?: boolean;
  avatarId?: string;
  onSignOut?: () => void;
  onHome: () => void;
  round?: number | null;
  inActiveMatch?: boolean;
  socialBadgeCount?: number;
};

export function Header({
  muted,
  onToggleSound,
  themeId,
  onSelectTheme,
  onOpenGuide,
  guideOpen = false,
  onOpenHistory,
  historyOpen = false,
  onOpenSettings,
  onOpenProfile,
  profileOpen = false,
  signedIn = false,
  avatarId,
  onSignOut,
  onHome,
  round = null,
  inActiveMatch = false,
  socialBadgeCount = 0,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [themeExpanded, setThemeExpanded] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
        setThemeExpanded(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        setThemeExpanded(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  function runAndClose(action: () => void) {
    setMenuOpen(false);
    setThemeExpanded(false);
    action();
  }

  return (
    <header className="fw-header">
      <div className="fw-header__inner">
        <div className="fw-header__left">
          <button
            type="button"
            className="fw-header__logo"
            onClick={() => {
              setMenuOpen(false);
              onHome();
            }}
            aria-label={
              inActiveMatch
                ? 'Fuseword — quit active match to leave'
                : 'Fuseword — go to the home screen'
            }
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 32 32"
              aria-hidden="true"
              focusable="false"
            >
              <circle
                cx="14"
                cy="18"
                r="8"
                fill="currentColor"
                opacity="0.16"
                stroke="currentColor"
                strokeWidth="2"
              />
              <path
                d="M18.5 11.5 C20.5 9 22 8.5 24.5 7"
                fill="none"
                stroke="var(--fw-spark)"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <polygon
                points="25,3.5 26,6 28.5,7 26,8 25,10.5 24,8 21.5,7 24,6"
                fill="var(--fw-accent)"
              />
            </svg>
            <span className="fw-header__word">Fuseword</span>
          </button>
        </div>

        {round !== null ? (
          <div className="fw-header__round" aria-label={`Round ${round}`}>
            Round {round}
          </div>
        ) : (
          <div className="fw-header__spacer" aria-hidden="true" />
        )}

        <div className="fw-header__actions">
          <div className="fw-header-menu-wrap" ref={menuWrapRef}>
            <button
              type="button"
              className={
                menuOpen
                  ? 'fw-icon-btn fw-icon-btn--active fw-header-menu-trigger'
                  : 'fw-icon-btn fw-header-menu-trigger'
              }
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Open navigation menu"
              title="Menu"
              onClick={() => {
                setMenuOpen((prev) => !prev);
                setThemeExpanded(false);
              }}
            >
              {signedIn ? (
                <img
                  src={getAvatarDataUri(avatarId)}
                  alt=""
                  className="fw-header__avatar-thumb"
                />
              ) : (
                <Menu size={16} aria-hidden="true" />
              )}
              {socialBadgeCount > 0 ? (
                <span className="fw-header-badge" aria-label={`${socialBadgeCount} notifications`}>
                  {socialBadgeCount}
                </span>
              ) : null}
            </button>

            {menuOpen ? (
              <div className="fw-header-menu" role="menu" aria-label="Application menu">
                {inActiveMatch ? (
                  <div className="fw-header-menu__locknote">
                    <Lock size={12} aria-hidden="true" />
                    <span>Quit match to switch pages</span>
                  </div>
                ) : null}

                <button
                  type="button"
                  role="menuitem"
                  className={[
                    'fw-header-menu__item',
                    profileOpen ? 'fw-header-menu__item--active' : '',
                    inActiveMatch ? 'fw-header-menu__item--locked' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  aria-disabled={inActiveMatch}
                  onClick={() => runAndClose(onOpenProfile)}
                >
                  <span className="fw-header-menu__left">
                    <User size={15} aria-hidden="true" />
                    <span>Profile & Friends</span>
                  </span>
                  {inActiveMatch ? (
                    <Lock size={12} className="fw-header-menu__lock" aria-hidden="true" />
                  ) : socialBadgeCount > 0 ? (
                    <span className="fw-header-menu__count fw-mono">{socialBadgeCount}</span>
                  ) : null}
                </button>

                <button
                  type="button"
                  role="menuitem"
                  className={[
                    'fw-header-menu__item',
                    historyOpen ? 'fw-header-menu__item--active' : '',
                    inActiveMatch ? 'fw-header-menu__item--locked' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  aria-disabled={inActiveMatch}
                  onClick={() => runAndClose(onOpenHistory)}
                >
                  <span className="fw-header-menu__left">
                    <History size={15} aria-hidden="true" />
                    <span>History</span>
                  </span>
                  {inActiveMatch ? (
                    <Lock size={12} className="fw-header-menu__lock" aria-hidden="true" />
                  ) : null}
                </button>

                <button
                  type="button"
                  role="menuitem"
                  className={[
                    'fw-header-menu__item',
                    guideOpen ? 'fw-header-menu__item--active' : '',
                    inActiveMatch ? 'fw-header-menu__item--locked' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  aria-disabled={inActiveMatch}
                  onClick={() => runAndClose(onOpenGuide)}
                >
                  <span className="fw-header-menu__left">
                    <BookOpen size={15} aria-hidden="true" />
                    <span>Guide</span>
                  </span>
                  {inActiveMatch ? (
                    <Lock size={12} className="fw-header-menu__lock" aria-hidden="true" />
                  ) : null}
                </button>

                <div className="fw-header-menu__sep" role="separator" />

                <button
                  type="button"
                  role="menuitem"
                  className="fw-header-menu__item"
                  onClick={() => runAndClose(onOpenSettings)}
                >
                  <span className="fw-header-menu__left">
                    <Settings size={15} aria-hidden="true" />
                    <span>Settings</span>
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  aria-expanded={themeExpanded}
                  className={
                    themeExpanded
                      ? 'fw-header-menu__item fw-header-menu__item--active'
                      : 'fw-header-menu__item'
                  }
                  onClick={() => setThemeExpanded((prev) => !prev)}
                >
                  <span className="fw-header-menu__left">
                    <Palette size={15} aria-hidden="true" />
                    <span>Theme</span>
                  </span>
                  <span className="fw-header-menu__meta">
                    {APP_THEMES.find((t) => t.id === themeId)?.label.split(' ')[0] ?? 'Theme'}
                  </span>
                </button>

                {themeExpanded ? (
                  <div className="fw-header-menu__themes" role="group" aria-label="Choose theme">
                    {APP_THEMES.map((theme) => {
                      const active = theme.id === themeId;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          className={
                            active
                              ? 'fw-header-menu__theme-btn fw-header-menu__theme-btn--active'
                              : 'fw-header-menu__theme-btn'
                          }
                          onClick={() => onSelectTheme(theme.id)}
                          title={theme.label}
                        >
                          <span
                            className="fw-header-menu__swatch"
                            style={{ background: theme.accent }}
                            aria-hidden="true"
                          />
                          <span>{theme.label}</span>
                          {active ? <Check size={12} aria-hidden="true" /> : null}
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                <button
                  type="button"
                  role="menuitem"
                  className="fw-header-menu__item"
                  onClick={() => runAndClose(onToggleSound)}
                >
                  <span className="fw-header-menu__left">
                    {muted ? (
                      <VolumeX size={15} aria-hidden="true" />
                    ) : (
                      <Volume2 size={15} aria-hidden="true" />
                    )}
                    <span>{muted ? 'Unmute Sound' : 'Mute Sound'}</span>
                  </span>
                  <span className="fw-header-menu__meta">{muted ? 'Off' : 'On'}</span>
                </button>

                <div className="fw-header-menu__sep" role="separator" />

                {signedIn ? (
                  <button
                    type="button"
                    role="menuitem"
                    className={
                      inActiveMatch
                        ? 'fw-header-menu__item fw-header-menu__item--locked'
                        : 'fw-header-menu__item'
                    }
                    aria-disabled={inActiveMatch}
                    onClick={() => runAndClose(() => onSignOut?.())}
                  >
                    <span className="fw-header-menu__left">
                      <LogOut size={15} aria-hidden="true" />
                      <span>Sign Out</span>
                    </span>
                    {inActiveMatch ? (
                      <Lock size={12} className="fw-header-menu__lock" aria-hidden="true" />
                    ) : null}
                  </button>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    className={
                      inActiveMatch
                        ? 'fw-header-menu__item fw-header-menu__item--locked'
                        : 'fw-header-menu__item'
                    }
                    aria-disabled={inActiveMatch}
                    onClick={() => runAndClose(onOpenProfile)}
                  >
                    <span className="fw-header-menu__left">
                      <LogIn size={15} aria-hidden="true" />
                      <span>Sign In</span>
                    </span>
                    {inActiveMatch ? (
                      <Lock size={12} className="fw-header-menu__lock" aria-hidden="true" />
                    ) : null}
                  </button>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}
