import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  Check,
  CheckCheck,
  History,
  Menu,
  Settings,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { getAvatarDataUri } from '../lib/avatars.js';
import {
  formatNotificationAge,
  type AppNotificationItem,
} from '../lib/notifications.js';
import type { FriendRequestItem, LobbyInviteItem } from '../lib/social.js';

type HeaderProps = {
  onOpenGuide: () => void;
  guideOpen?: boolean;
  onOpenHistory: () => void;
  historyOpen?: boolean;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  profileOpen?: boolean;
  nickname: string;
  avatarId?: string;
  onOpenIdentity: () => void;
  onHome: () => void;
  round?: number | null;
  inActiveMatch?: boolean;
  notifications?: AppNotificationItem[];
  unreadNotificationCount?: number;
  onMarkNotificationRead?: (id: string) => void;
  onMarkAllNotificationsRead?: () => void;
  onAcceptLobbyInvite?: (invite: LobbyInviteItem) => Promise<void> | void;
  onDeclineLobbyInvite?: (invite: LobbyInviteItem) => Promise<void> | void;
  onAcceptFriendRequest?: (request: FriendRequestItem) => Promise<void> | void;
  onDeclineFriendRequest?: (request: FriendRequestItem) => Promise<void> | void;
  previewNotifOpen?: boolean;
};

export function Header({
  onOpenGuide,
  guideOpen = false,
  onOpenHistory,
  historyOpen = false,
  onOpenSettings,
  onOpenProfile,
  profileOpen = false,
  nickname,
  avatarId,
  onOpenIdentity,
  onHome,
  round = null,
  inActiveMatch = false,
  notifications = [],
  unreadNotificationCount = 0,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onAcceptLobbyInvite,
  onDeclineLobbyInvite,
  onAcceptFriendRequest,
  onDeclineFriendRequest,
  previewNotifOpen = false,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(previewNotifOpen);
  const [busyNotifId, setBusyNotifId] = useState<string | null>(null);
  const menuWrapRef = useRef<HTMLDivElement>(null);
  const notifWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen && !notifOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuOpen && menuWrapRef.current && !menuWrapRef.current.contains(target)) {
        setMenuOpen(false);
      }
      if (notifOpen && notifWrapRef.current && !notifWrapRef.current.contains(target)) {
        setNotifOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        setNotifOpen(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen, notifOpen]);

  function runAndClose(action: () => void) {
    setMenuOpen(false);
    setNotifOpen(false);
    action();
  }

  async function runNotifAction(id: string, task: (() => Promise<void> | void) | undefined) {
    if (!task) return;
    setBusyNotifId(id);
    try {
      await task();
      onMarkNotificationRead?.(id);
    } finally {
      setBusyNotifId(null);
    }
  }

  const displayName = nickname.trim() || 'Player';

  return (
    <header className="fw-header">
      <div className="fw-header__inner">
        <div className="fw-header__left">
          <button
            type="button"
            className="fw-header__logo"
            onClick={() => {
              setMenuOpen(false);
              setNotifOpen(false);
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

        {inActiveMatch ? (
          <div className="fw-header__actions">
            <div
              className="fw-header__identity-locked"
              aria-label={`Playing as ${displayName}`}
              title={displayName}
            >
              <img
                src={getAvatarDataUri(avatarId)}
                alt=""
                className="fw-header__avatar-thumb"
              />
            </div>
          </div>
        ) : (
          <div className="fw-header__actions">
            <div className="fw-header-menu-wrap" ref={notifWrapRef}>
              <button
                type="button"
                className={
                  notifOpen
                    ? 'fw-icon-btn fw-icon-btn--active fw-header-menu-trigger'
                    : 'fw-icon-btn fw-header-menu-trigger'
                }
                aria-haspopup="dialog"
                aria-expanded={notifOpen}
                aria-label={
                  unreadNotificationCount > 0
                    ? `Notifications (${unreadNotificationCount} unread)`
                    : 'Notifications'
                }
                title="Notifications"
                onClick={() => {
                  setMenuOpen(false);
                  setNotifOpen((prev) => !prev);
                }}
              >
                <Bell size={16} aria-hidden="true" />
                {unreadNotificationCount > 0 ? (
                  <span
                    className="fw-header-badge"
                    aria-label={`${unreadNotificationCount} unread notifications`}
                  >
                    {unreadNotificationCount}
                  </span>
                ) : null}
              </button>

              {notifOpen ? (
                <div
                  className="fw-notif-popover"
                  role="dialog"
                  aria-label="Notifications"
                >
                  <div className="fw-notif-popover__head">
                    <span className="fw-notif-popover__title">
                      Notifications
                      {unreadNotificationCount > 0 ? ` (${unreadNotificationCount})` : ''}
                    </span>
                    <button
                      type="button"
                      className="fw-notif-close"
                      onClick={() => setNotifOpen(false)}
                      aria-label="Close notifications"
                      title="Close"
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  </div>

                  {notifications.length === 0 ? (
                    <div className="fw-notif-empty">
                      <p className="fw-small">No notifications right now.</p>
                    </div>
                  ) : (
                    <ul className="fw-notif-list">
                      {notifications.map((item) => {
                        const isBusy = busyNotifId === item.id;
                        return (
                          <li
                            key={item.id}
                            className={
                              item.unread
                                ? 'fw-notif-row fw-notif-row--unread'
                                : 'fw-notif-row'
                            }
                          >
                            <div className="fw-notif-row__top">
                              <div className="fw-notif-row__lead">
                                {item.avatarId ? (
                                  <img
                                    src={getAvatarDataUri(item.avatarId)}
                                    alt=""
                                    className="fw-notif-row__avatar"
                                  />
                                ) : (
                                  <span className="fw-notif-row__icon" aria-hidden="true">
                                    {item.kind === 'friend-request' ? (
                                      <UserPlus size={14} />
                                    ) : (
                                      <Bell size={14} />
                                    )}
                                  </span>
                                )}
                                <div className="fw-notif-row__copy">
                                  <span className="fw-notif-row__title">{item.title}</span>
                                  <span className="fw-notif-row__detail">{item.detail}</span>
                                </div>
                              </div>
                              <span className="fw-notif-row__age fw-mono">
                                {formatNotificationAge(item.createdAtMs)}
                              </span>
                            </div>

                            <div className="fw-notif-row__actions">
                              {item.invite && onAcceptLobbyInvite ? (
                                <button
                                  type="button"
                                  className="fw-btn fw-btn--primary fw-btn--sm"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void runNotifAction(item.id, async () => {
                                      setNotifOpen(false);
                                      await onAcceptLobbyInvite(item.invite!);
                                    })
                                  }
                                >
                                  Join
                                </button>
                              ) : null}
                              {item.invite && onDeclineLobbyInvite ? (
                                <button
                                  type="button"
                                  className="fw-btn fw-btn--ghost fw-btn--sm"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void runNotifAction(item.id, () =>
                                      onDeclineLobbyInvite(item.invite!),
                                    )
                                  }
                                >
                                  Decline
                                </button>
                              ) : null}
                              {item.request && onAcceptFriendRequest ? (
                                <button
                                  type="button"
                                  className="fw-btn fw-btn--primary fw-btn--sm"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void runNotifAction(item.id, () =>
                                      onAcceptFriendRequest(item.request!),
                                    )
                                  }
                                >
                                  Accept
                                </button>
                              ) : null}
                              {item.request && onDeclineFriendRequest ? (
                                <button
                                  type="button"
                                  className="fw-btn fw-btn--ghost fw-btn--sm"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void runNotifAction(item.id, () =>
                                      onDeclineFriendRequest(item.request!),
                                    )
                                  }
                                >
                                  Decline
                                </button>
                              ) : null}
                              {item.kind === 'verification' ? (
                                <button
                                  type="button"
                                  className="fw-btn fw-btn--ghost fw-btn--sm"
                                  onClick={() => runAndClose(onOpenProfile)}
                                >
                                  Open Profile
                                </button>
                              ) : null}

                              {item.unread && onMarkNotificationRead ? (
                                <button
                                  type="button"
                                  className="fw-notif-mark-btn"
                                  onClick={() => onMarkNotificationRead(item.id)}
                                  title="Mark as read"
                                >
                                  <Check size={12} aria-hidden="true" />
                                  <span>Mark read</span>
                                </button>
                              ) : (
                                <span className="fw-notif-read-tag">Read</span>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {notifications.length > 0 && onMarkAllNotificationsRead ? (
                    <div className="fw-notif-popover__foot">
                      <button
                        type="button"
                        className="fw-notif-mark-all"
                        disabled={unreadNotificationCount === 0}
                        onClick={onMarkAllNotificationsRead}
                      >
                        <CheckCheck size={14} aria-hidden="true" />
                        <span>Mark all read</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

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
                  setNotifOpen(false);
                  setMenuOpen((prev) => !prev);
                }}
              >
                <Menu size={16} aria-hidden="true" />
              </button>

              {menuOpen ? (
                <div className="fw-header-menu" role="menu" aria-label="Application menu">
                  <button
                    type="button"
                    role="menuitem"
                    className={
                      profileOpen
                        ? 'fw-header-menu__item fw-header-menu__item--active'
                        : 'fw-header-menu__item'
                    }
                    onClick={() => runAndClose(onOpenProfile)}
                  >
                    <span className="fw-header-menu__left">
                      <User size={15} aria-hidden="true" />
                      <span>Profile</span>
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className={
                      historyOpen
                        ? 'fw-header-menu__item fw-header-menu__item--active'
                        : 'fw-header-menu__item'
                    }
                    onClick={() => runAndClose(onOpenHistory)}
                  >
                    <span className="fw-header-menu__left">
                      <History size={15} aria-hidden="true" />
                      <span>History</span>
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className={
                      guideOpen
                        ? 'fw-header-menu__item fw-header-menu__item--active'
                        : 'fw-header-menu__item'
                    }
                    onClick={() => runAndClose(onOpenGuide)}
                  >
                    <span className="fw-header-menu__left">
                      <BookOpen size={15} aria-hidden="true" />
                      <span>Guide</span>
                    </span>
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
                </div>
              ) : null}
            </div>

            <span className="fw-header__sep" aria-hidden="true" />

            <button
              type="button"
              className="fw-header__identity-btn"
              onClick={() => {
                setMenuOpen(false);
                setNotifOpen(false);
                onOpenIdentity();
              }}
              aria-label={`Edit identity (${displayName})`}
              title="Edit username & avatar"
            >
              <img
                src={getAvatarDataUri(avatarId)}
                alt=""
                className="fw-header__avatar-thumb"
              />
              <span className="fw-header__identity-name">{displayName}</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
