import { BookOpen, History, Home, Moon, Settings, Sun, User, Volume2, VolumeX } from 'lucide-react';
import { getAvatarDataUri } from '../lib/avatars.js';

type HeaderProps = {
  muted: boolean;
  onToggleSound: () => void;
  lightMode: boolean;
  onToggleLightMode: () => void;
  onOpenGuide: () => void;
  guideOpen?: boolean;
  onOpenHistory: () => void;
  historyOpen?: boolean;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  profileOpen?: boolean;
  signedIn?: boolean;
  avatarId?: string;
  onHome: () => void;
  round?: number | null;
};

export function Header({
  muted,
  onToggleSound,
  lightMode,
  onToggleLightMode,
  onOpenGuide,
  guideOpen = false,
  onOpenHistory,
  historyOpen = false,
  onOpenSettings,
  onOpenProfile,
  profileOpen = false,
  signedIn = false,
  avatarId,
  onHome,
  round = null,
}: HeaderProps) {
  return (
    <header className="fw-header">
      <div className="fw-header__inner">
        <div className="fw-header__left">
          <button
            type="button"
            className="fw-header__logo"
            onClick={onHome}
            aria-label="Fuseword — go to the home screen"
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
          <button
            type="button"
            className="fw-icon-btn"
            aria-label="Go to home screen"
            title="Home"
            onClick={onHome}
          >
            <Home size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="fw-icon-btn"
            aria-pressed={lightMode}
            aria-label={lightMode ? 'Switch to dark theme' : 'Switch to light theme'}
            title={lightMode ? 'Dark mode' : 'Light mode'}
            onClick={onToggleLightMode}
          >
            {lightMode ? (
              <Moon size={16} aria-hidden="true" />
            ) : (
              <Sun size={16} aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            className="fw-icon-btn"
            aria-pressed={muted}
            aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
            title={muted ? 'Sound off' : 'Sound on'}
            onClick={onToggleSound}
          >
            {muted ? (
              <VolumeX size={16} aria-hidden="true" />
            ) : (
              <Volume2 size={16} aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            className={guideOpen ? 'fw-icon-btn fw-icon-btn--active' : 'fw-icon-btn'}
            aria-pressed={guideOpen}
            aria-label="Open game guide"
            title="Guide"
            onClick={onOpenGuide}
          >
            <BookOpen size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={historyOpen ? 'fw-icon-btn fw-icon-btn--active' : 'fw-icon-btn'}
            aria-pressed={historyOpen}
            aria-label="Open room and match history"
            title="History"
            onClick={onOpenHistory}
          >
            <History size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="fw-icon-btn"
            aria-haspopup="dialog"
            aria-label="Open settings"
            title="Settings"
            onClick={onOpenSettings}
          >
            <Settings size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={profileOpen ? 'fw-icon-btn fw-icon-btn--active' : 'fw-icon-btn'}
            aria-pressed={profileOpen}
            aria-label={signedIn ? 'Open profile and account' : 'Sign in or open profile'}
            title={signedIn ? 'Profile' : 'Sign in / Profile'}
            onClick={onOpenProfile}
          >
            {signedIn ? (
              <img
                src={getAvatarDataUri(avatarId)}
                alt=""
                className="fw-header__avatar-thumb"
              />
            ) : (
              <User size={16} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
