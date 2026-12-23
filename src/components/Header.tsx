import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BookOpen,
  Check,
  CheckCheck,
  CheckCircle2,
  History,
  Info,
  LogIn,
  LogOut,
  Moon,
  Settings,
  Shield,
  Sun,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { getAvatarDataUri } from '../lib/avatars.js';
import {
  formatNotificationAge,
  subscribeNotificationToasts,
  type AppNotificationItem,
  type NotificationSender,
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
  avatarUrl?: string | null;
  onOpenIdentity?: () => void;
  onHome: () => void;
  round?: number | null;
  roundCenterX?: number | null;
  isHomepage?: boolean;
  isSignedIn?: boolean;
  userEmail?: string | null;
  onSignIn?: () => void;
  onSignOut?: () => Promise<void> | void;
  inActiveMatch?: boolean;
  lightMode?: boolean;
  onToggleTheme?: () => void;
  notifications?: AppNotificationItem[];
  unreadNotificationCount?: number;
  onMarkNotificationRead?: (id: string) => void;
  onMarkAllNotificationsRead?: () => void;
  onAcceptLobbyInvite?: (invite: LobbyInviteItem) => Promise<void> | void;
  onDeclineLobbyInvite?: (invite: LobbyInviteItem) => Promise<void> | void;
  onAcceptFriendRequest?: (request: FriendRequestItem) => Promise<void> | void;
  onDeclineFriendRequest?: (request: FriendRequestItem) => Promise<void> | void;
  onOpenAdminFeedback?: () => void;
  adminOpenCount?: number;
  adminOpen?: boolean;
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
  avatarUrl = null,
  onHome,
  round = null,
  roundCenterX = null,
  isHomepage = false,
  isSignedIn = false,
  userEmail = null,
  onSignIn,
  onSignOut,
  inActiveMatch = false,
  lightMode = false,
  onToggleTheme,
  notifications = [],
  unreadNotificationCount = 0,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onAcceptLobbyInvite,
  onDeclineLobbyInvite,
  onAcceptFriendRequest,
  onDeclineFriendRequest,
  onOpenAdminFeedback,
  adminOpenCount = 0,
  adminOpen = false,
  previewNotifOpen = false,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(previewNotifOpen);
  const [notifFilter, setNotifFilter] = useState<'all' | NotificationSender>('all');
  const [activeToast, setActiveToast] = useState<Omit<AppNotificationItem, 'unread'> | null>(null);
  const [busyNotifId, setBusyNotifId] = useState<string | null>(null);
  const [avatarImgFailedUrl, setAvatarImgFailedUrl] = useState<string | null>(null);
  const menuWrapRef = useRef<HTMLDivElement>(null);
  const notifWrapRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeNotificationToasts((item) => {
      setActiveToast(item);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setActiveToast(null);
        toastTimerRef.current = null;
      }, 4500);
    });
    return () => {
      unsubscribe();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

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
  const fallbackAvatarSrc = getAvatarDataUri(avatarId);
  const useRemotePhoto = Boolean(avatarUrl && avatarImgFailedUrl !== avatarUrl);
  const avatarSrc = useRemotePhoto ? avatarUrl! : fallbackAvatarSrc;

  function renderAvatarMenu() {
    return (
      <div className="fw-header-menu-wrap" ref={menuWrapRef}>
        <button
          type="button"
          className={
            menuOpen
              ? 'fw-header__avatar-circle-btn fw-header__avatar-circle-btn--active'
              : 'fw-header__avatar-circle-btn'
          }
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={`Open account menu (${displayName})`}
          title={displayName}
          onClick={() => {
            setNotifOpen(false);
            setMenuOpen((prev) => !prev);
          }}
        >
          <img
            src={avatarSrc}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => {
              if (avatarUrl) setAvatarImgFailedUrl(avatarUrl);
            }}
            className="fw-header__avatar-circle-img"
          />
        </button>

        {menuOpen ? (
          <div className="fw-header-menu" role="menu" aria-label="Account menu">
            <div className="fw-header-menu__profile">
              <img
                src={avatarSrc}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => {
                  if (avatarUrl) setAvatarImgFailedUrl(avatarUrl);
                }}
                className="fw-header-menu__profile-avatar"
              />
              <div className="fw-header-menu__profile-meta">
                <span className="fw-header-menu__profile-name">{displayName}</span>
                <span className="fw-header-menu__profile-sub">
                  {isSignedIn ? userEmail || 'Signed in' : 'Guest player'}
                </span>
              </div>
            </div>

            <div className="fw-header-menu__sep" role="separator" />

            <button
              type="button"
              role="menuitem"
              className={
                profileOpen && !adminOpen
                  ? 'fw-header-menu__item fw-header-menu__item--active'
                  : 'fw-header-menu__item'
              }
              onClick={() => runAndClose(onOpenProfile)}
            >
              <span className="fw-header-menu__left">
                {isSignedIn ? (
                  <User size={15} aria-hidden="true" />
                ) : (
                  <LogIn size={15} aria-hidden="true" />
                )}
                <span>{isSignedIn ? 'Profile' : 'Sign in / Profile'}</span>
              </span>
            </button>

            {onOpenAdminFeedback ? (
              <button
                type="button"
                role="menuitem"
                className={
                  adminOpen
                    ? 'fw-header-menu__item fw-header-menu__item--active'
                    : 'fw-header-menu__item'
                }
                onClick={() => runAndClose(onOpenAdminFeedback)}
              >
                <span className="fw-header-menu__left">
                  <Shield size={15} aria-hidden="true" />
                  <span>Admin</span>
                </span>
                {adminOpenCount > 0 ? (
                  <span className="fw-header-menu__count fw-mono">{adminOpenCount}</span>
                ) : null}
              </button>
            ) : null}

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

            {isSignedIn && onSignOut ? (
              <button
                type="button"
                role="menuitem"
                className="fw-header-menu__item fw-header-menu__item--danger"
                onClick={() => {
                  setMenuOpen(false);
                  setNotifOpen(false);
                  void onSignOut();
                }}
              >
                <span className="fw-header-menu__left">
                  <LogOut size={15} aria-hidden="true" />
                  <span>Sign out</span>
                </span>
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    );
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
              setNotifOpen(false);
              onHome();
            }}
            aria-label={
              inActiveMatch
                ? 'Roche — quit active match to leave'
                : 'Roche — go to the home screen'
            }
          >
            <span className="fw-header__logo-mark" aria-hidden="true">
              <img
                src="/fuseword-logo.png"
                alt=""
                className="fw-header__logo-img fw-logo-asset--dark"
              />
              <img
                src="/assets/aistudio/image_bf453f42.png"
                alt=""
                className="fw-header__logo-img fw-header__logo-img--light fw-logo-asset--light"
              />
            </span>
            <span className="fw-header__word">Roche</span>
          </button>
        </div>

        {round !== null ? (
          <>
            <div className="fw-header__spacer" aria-hidden="true" />
            <div
              className={
                roundCenterX !== null
                  ? 'fw-header__round fw-header__round--arena'
                  : 'fw-header__round'
              }
              style={roundCenterX !== null ? { left: `${roundCenterX}px` } : undefined}
              aria-label={`Round ${round}`}
            >
              Round {round}
            </div>
          </>
        ) : (
          <div className="fw-header__spacer" aria-hidden="true" />
        )}

        {isHomepage ? (
          <div className="fw-header__actions">
            {onToggleTheme ? (
              <>
                <button
                  type="button"
                  className="fw-icon-btn"
                  aria-pressed={lightMode}
                  aria-label={lightMode ? 'Switch to dark theme' : 'Switch to light theme'}
                  title={lightMode ? 'Dark theme' : 'Light theme'}
                  onClick={onToggleTheme}
                >
                  {lightMode ? (
                    <Moon size={16} aria-hidden="true" />
                  ) : (
                    <Sun size={16} aria-hidden="true" />
                  )}
                </button>
                <span className="fw-header__sep" aria-hidden="true" />
              </>
            ) : null}
            {isSignedIn ? (
              renderAvatarMenu()
            ) : (
              <button
                type="button"
                className="fw-header__signin-btn"
                onClick={() => {
                  setMenuOpen(false);
                  setNotifOpen(false);
                  (onSignIn ?? onOpenProfile)();
                }}
              >
                <LogIn size={15} aria-hidden="true" />
                <span>Sign in</span>
              </button>
            )}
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
                  setActiveToast(null);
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

              {activeToast && !notifOpen ? (
                <div
                  className={`fw-notif-toast fw-notif-toast--${activeToast.tone}`}
                  role={activeToast.tone === 'error' ? 'alert' : 'status'}
                >
                  <button
                    type="button"
                    className="fw-notif-toast__body"
                    onClick={() => {
                      setActiveToast(null);
                      setNotifFilter(activeToast.sender);
                      setNotifOpen(true);
                    }}
                  >
                    <span className="fw-notif-sender-tag fw-mono">
                      {activeToast.sender === 'friends' ? 'Friends' : 'System'}
                    </span>
                    <span className="fw-notif-toast__title">{activeToast.title}</span>
                    {activeToast.detail && activeToast.detail !== activeToast.title ? (
                      <span className="fw-notif-toast__detail">{activeToast.detail}</span>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    className="fw-notif-close"
                    onClick={() => setActiveToast(null)}
                    aria-label="Dismiss notification"
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                </div>
              ) : null}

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

                  <div className="fw-notif-tabs" role="tablist" aria-label="Filter notifications by sender">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'system', label: 'System' },
                        { id: 'friends', label: 'Friends' },
                      ] as const
                    ).map((tab) => {
                      const count =
                        tab.id === 'all'
                          ? notifications.filter((n) => n.unread).length
                          : notifications.filter((n) => n.sender === tab.id && n.unread).length;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={notifFilter === tab.id}
                          className={
                            notifFilter === tab.id
                              ? 'fw-notif-tab fw-notif-tab--active'
                              : 'fw-notif-tab'
                          }
                          onClick={() => setNotifFilter(tab.id)}
                        >
                          <span>{tab.label}</span>
                          {count > 0 ? <span className="fw-notif-tab__count fw-mono">{count}</span> : null}
                        </button>
                      );
                    })}
                  </div>

                  {(() => {
                    const filteredNotifications =
                      notifFilter === 'all'
                        ? notifications
                        : notifications.filter((item) => item.sender === notifFilter);
                    if (filteredNotifications.length === 0) {
                      return (
                        <div className="fw-notif-empty">
                          <p className="fw-small">
                            {notifFilter === 'all'
                              ? 'No notifications right now.'
                              : `No ${notifFilter} notifications right now.`}
                          </p>
                        </div>
                      );
                    }
                    return (
                      <ul className="fw-notif-list">
                        {filteredNotifications.map((item) => {
                          const isBusy = busyNotifId === item.id;
                          const rowClasses = [
                            'fw-notif-row',
                            item.unread ? 'fw-notif-row--unread' : '',
                            item.tone === 'error'
                              ? 'fw-notif-row--error'
                              : item.tone === 'success'
                                ? 'fw-notif-row--success'
                                : item.tone === 'warning'
                                  ? 'fw-notif-row--warning'
                                  : '',
                          ]
                            .filter(Boolean)
                            .join(' ');
                          return (
                            <li key={item.id} className={rowClasses}>
                              <div className="fw-notif-row__top">
                                <div className="fw-notif-row__lead">
                                  {item.avatarId ? (
                                    <img
                                      src={getAvatarDataUri(item.avatarId)}
                                      alt=""
                                      className="fw-notif-row__avatar"
                                    />
                                  ) : (
                                    <span
                                      className={`fw-notif-row__icon fw-notif-row__icon--${item.tone}`}
                                      aria-hidden="true"
                                    >
                                      {item.kind === 'friend-request' ? (
                                        <UserPlus size={14} />
                                      ) : item.tone === 'error' ? (
                                        <AlertCircle size={14} />
                                      ) : item.tone === 'success' ? (
                                        <CheckCircle2 size={14} />
                                      ) : item.tone === 'warning' ? (
                                        <Bell size={14} />
                                      ) : (
                                        <Info size={14} />
                                      )}
                                    </span>
                                  )}
                                  <div className="fw-notif-row__copy">
                                    <span className="fw-notif-sender-tag fw-mono">
                                      {item.sender === 'friends'
                                        ? item.senderLabel !== 'Friends'
                                          ? `Friends · ${item.senderLabel}`
                                          : 'Friends'
                                        : item.senderLabel || 'System'}
                                    </span>
                                    <span className="fw-notif-row__title">{item.title}</span>
                                    {item.detail && item.detail !== item.title ? (
                                      <span className="fw-notif-row__detail">{item.detail}</span>
                                    ) : null}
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
                              {item.kind === 'admin-feedback' && onOpenAdminFeedback ? (
                                <button
                                  type="button"
                                  className="fw-btn fw-btn--primary fw-btn--sm"
                                  onClick={() => {
                                    onMarkNotificationRead?.(item.id);
                                    runAndClose(onOpenAdminFeedback);
                                  }}
                                >
                                  Open Inbox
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
                    );
                  })()}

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

            {onToggleTheme ? (
              <button
                type="button"
                className="fw-icon-btn"
                aria-pressed={lightMode}
                aria-label={lightMode ? 'Switch to dark theme' : 'Switch to light theme'}
                title={lightMode ? 'Dark theme' : 'Light theme'}
                onClick={onToggleTheme}
              >
                {lightMode ? (
                  <Moon size={16} aria-hidden="true" />
                ) : (
                  <Sun size={16} aria-hidden="true" />
                )}
              </button>
            ) : null}

            <button
              type="button"
              className="fw-icon-btn"
              onClick={() => {
                setMenuOpen(false);
                setNotifOpen(false);
                onOpenSettings();
              }}
              aria-label="Open theme and settings"
              title="Settings"
            >
              <Settings size={16} aria-hidden="true" />
            </button>

            <span className="fw-header__sep" aria-hidden="true" />

            {inActiveMatch ? (
              <div
                className="fw-header__avatar-locked"
                aria-label={`Playing as ${displayName}`}
                title={displayName}
              >
                <img
                  src={avatarSrc}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => {
                    if (avatarUrl) setAvatarImgFailedUrl(avatarUrl);
                  }}
                  className="fw-header__avatar-circle-img"
                />
              </div>
            ) : isSignedIn ? (
              renderAvatarMenu()
            ) : (
              <button
                type="button"
                className="fw-header__signin-btn"
                onClick={() => {
                  setMenuOpen(false);
                  setNotifOpen(false);
                  (onSignIn ?? onOpenProfile)();
                }}
              >
                <LogIn size={15} aria-hidden="true" />
                <span>Sign in</span>
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
