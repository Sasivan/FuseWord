import type {
  FriendRequestItem,
  LobbyInviteItem,
  SocialState,
} from './social.js';

export type AppNotificationItem = {
  id: string;
  kind: 'lobby-invite' | 'friend-request' | 'verification';
  title: string;
  detail: string;
  avatarId?: string;
  createdAtMs: number;
  unread: boolean;
  invite?: LobbyInviteItem;
  request?: FriendRequestItem;
};

const READ_STORAGE_PREFIX = 'fuseword.notifications.read.v1.';

function storageKey(uid: string | null | undefined): string {
  return `${READ_STORAGE_PREFIX}${uid || 'guest'}`;
}

export function loadReadNotificationIds(uid: string | null | undefined): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(storageKey(uid));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

export function saveReadNotificationIds(
  uid: string | null | undefined,
  ids: Iterable<string>,
): Set<string> {
  const next = new Set(ids);
  if (typeof window !== 'undefined') {
    try {
      const trimmed = Array.from(next).slice(-120);
      window.localStorage.setItem(storageKey(uid), JSON.stringify(trimmed));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export function buildNotificationItems(params: {
  social: SocialState;
  readIds: Set<string>;
  needsVerification?: boolean;
}): AppNotificationItem[] {
  const items: AppNotificationItem[] = [];

  for (const invite of params.social.incomingInvites) {
    const id = `invite:${invite.id}`;
    items.push({
      id,
      kind: 'lobby-invite',
      title: `${invite.fromName} invited you to #${invite.roomCode}`,
      detail: `${invite.modeLabel} · Tap Join to enter lobby`,
      avatarId: invite.fromAvatarId,
      createdAtMs: invite.createdAtMs,
      unread: !params.readIds.has(id),
      invite,
    });
  }

  for (const req of params.social.incomingRequests) {
    const id = `friend:${req.id}`;
    items.push({
      id,
      kind: 'friend-request',
      title: `${req.fromName} sent a friend request`,
      detail: 'Accept to add them to your friends roster',
      avatarId: req.fromAvatarId,
      createdAtMs: req.createdAtMs,
      unread: !params.readIds.has(id),
      request: req,
    });
  }

  if (params.needsVerification) {
    const id = 'system:verify-email';
    items.push({
      id,
      kind: 'verification',
      title: 'Verify your account email',
      detail: 'Verify your email in Profile to unlock live friend invites & sync',
      createdAtMs: Date.now() - 60_000,
      unread: !params.readIds.has(id),
    });
  }

  return items.sort((a, b) => {
    if (a.unread !== b.unread) return a.unread ? -1 : 1;
    return b.createdAtMs - a.createdAtMs;
  });
}

export function formatNotificationAge(createdAtMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - createdAtMs) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}
