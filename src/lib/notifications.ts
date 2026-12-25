import type { ErrorCode } from '@fuseword/protocol';
import type {
  FriendRequestItem,
  LobbyInviteItem,
  SocialState,
} from './social.js';

export type NotificationSender = 'system' | 'friends';
export type NotificationTone = 'info' | 'success' | 'warning' | 'error';

export type AppNotificationItem = {
  id: string;
  kind:
    | 'lobby-invite'
    | 'friend-request'
    | 'verification'
    | 'admin-feedback'
    | 'system'
    | 'error'
    | 'message';
  sender: NotificationSender;
  senderLabel: string;
  tone: NotificationTone;
  title: string;
  detail: string;
  avatarId?: string;
  createdAtMs: number;
  unread: boolean;
  invite?: LobbyInviteItem;
  request?: FriendRequestItem;
  feedbackId?: string;
};

export type AdminFeedbackNotifInput = {
  id: string;
  authorName: string;
  category: string;
  message: string;
  status: string;
  createdAtMs: number;
};

export type PushNotificationInput = {
  id?: string;
  sender: NotificationSender;
  senderLabel?: string;
  kind?: AppNotificationItem['kind'];
  tone?: NotificationTone;
  title: string;
  detail?: string;
  avatarId?: string;
};

const READ_STORAGE_PREFIX = 'fuseword.notifications.read.v1.';
const MAX_PUSHED_NOTIFICATIONS = 40;
const DEDUPE_WINDOW_MS = 1800;

type PushedNotificationRecord = Omit<AppNotificationItem, 'unread'>;

let pushedRecords: PushedNotificationRecord[] = [];
let pushedSeq = 0;
const listeners = new Set<(items: PushedNotificationRecord[]) => void>();
const toastListeners = new Set<(item: PushedNotificationRecord) => void>();

function emitPushed(): void {
  const snapshot = pushedRecords;
  for (const listener of listeners) {
    listener(snapshot);
  }
}

export function getPushedNotifications(): PushedNotificationRecord[] {
  return pushedRecords;
}

export function subscribePushedNotifications(
  listener: (items: PushedNotificationRecord[]) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function subscribeNotificationToasts(
  listener: (item: PushedNotificationRecord) => void,
): () => void {
  toastListeners.add(listener);
  return () => {
    toastListeners.delete(listener);
  };
}

export function pushNotification(input: PushNotificationInput): void {
  const now = Date.now();
  const detail = (input.detail ?? '').trim();
  const title = input.title.trim();
  if (!title && !detail) return;

  const last = pushedRecords[0];
  if (
    last &&
    last.sender === input.sender &&
    last.title === title &&
    last.detail === detail &&
    now - last.createdAtMs < DEDUPE_WINDOW_MS
  ) {
    return;
  }

  pushedSeq += 1;
  const senderLabel =
    input.senderLabel?.trim() || (input.sender === 'friends' ? 'Friends' : 'System');
  const record: PushedNotificationRecord = {
    id: input.id ?? `msg:${input.sender}:${now}:${pushedSeq}`,
    kind:
      input.kind ??
      (input.tone === 'error' ? 'error' : input.sender === 'friends' ? 'message' : 'system'),
    sender: input.sender,
    senderLabel,
    tone: input.tone ?? (input.kind === 'error' ? 'error' : 'info'),
    title: title || senderLabel,
    detail: detail || title,
    avatarId: input.avatarId,
    createdAtMs: now,
  };

  pushedRecords = [record, ...pushedRecords.filter((item) => item.id !== record.id)].slice(
    0,
    MAX_PUSHED_NOTIFICATIONS,
  );
  emitPushed();
  for (const listener of toastListeners) {
    listener(record);
  }
}

export function clearPushedNotifications(): void {
  pushedRecords = [];
  emitPushed();
}

export function describeSocketError(code: ErrorCode): { title: string; detail: string } {
  switch (code) {
    case 'unknown-room':
      return {
        title: 'Room not found',
        detail: 'Double-check the room code and try again.',
      };
    case 'room-full':
      return {
        title: 'Room is full',
        detail: 'That room already has the maximum number of players.',
      };
    case 'match-already-running':
      return {
        title: 'Match in progress',
        detail: 'That room is locked while the match is running.',
      };
    case 'invalid-nickname':
      return {
        title: 'Invalid username',
        detail: 'Choose a valid username before entering a room.',
      };
    case 'resume-failed':
      return {
        title: 'Session expired',
        detail: 'Could not rejoin your previous seat.',
      };
    case 'not-host':
      return {
        title: 'Host only',
        detail: 'Only the room host can perform that action.',
      };
    case 'not-enough-players':
      return {
        title: 'Not enough players',
        detail: 'You need more players in the room to start.',
      };
    case 'not-in-room':
      return {
        title: 'Not in a room',
        detail: 'Join or create a room first.',
      };
    case 'rate-limited':
      return {
        title: 'Too many requests',
        detail: 'Please slow down and try again in a moment.',
      };
    case 'malformed-message':
      return {
        title: 'Change rejected',
        detail: 'Could not apply that change right now.',
      };
    case 'unsupported-version':
      return {
        title: 'App out of date',
        detail: 'Refresh the page to load the latest version.',
      };
    default:
      return {
        title: 'Action failed',
        detail: 'Could not complete that request. Please try again.',
      };
  }
}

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
      const trimmed = Array.from(next).slice(-160);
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
  pushed?: PushedNotificationRecord[];
  adminFeedback?: AdminFeedbackNotifInput[];
}): AppNotificationItem[] {
  const items: AppNotificationItem[] = [];

  for (const invite of params.social.incomingInvites) {
    const id = `invite:${invite.id}`;
    items.push({
      id,
      kind: 'lobby-invite',
      sender: 'friends',
      senderLabel: invite.fromName || 'Friends',
      tone: 'info',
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
      sender: 'friends',
      senderLabel: req.fromName || 'Friends',
      tone: 'info',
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
      sender: 'system',
      senderLabel: 'System',
      tone: 'warning',
      title: 'Verify your account email',
      detail: 'Verify your email in Profile to unlock live friend invites & sync',
      createdAtMs: Date.now() - 60_000,
      unread: !params.readIds.has(id),
    });
  }

  if (params.adminFeedback) {
    for (const fb of params.adminFeedback) {
      if (fb.status !== 'open') continue;
      const id = `feedback:${fb.id}`;
      const catLabel = fb.category.charAt(0).toUpperCase() + fb.category.slice(1);
      const snippet = fb.message.length > 96 ? `${fb.message.slice(0, 96).trimEnd()}…` : fb.message;
      items.push({
        id,
        kind: 'admin-feedback',
        sender: 'system',
        senderLabel: `Feedback · ${catLabel}`,
        tone: fb.category === 'bug' ? 'warning' : 'info',
        title: `New feedback from ${fb.authorName}`,
        detail: snippet,
        createdAtMs: fb.createdAtMs,
        unread: !params.readIds.has(id),
        feedbackId: fb.id,
      });
    }
  }

  if (params.pushed) {
    for (const rec of params.pushed) {
      items.push({
        ...rec,
        unread: !params.readIds.has(rec.id),
      });
    }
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
