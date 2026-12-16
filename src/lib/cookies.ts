import type { RoomMode } from '@fuseword/protocol';

export type UserGameStanding = {
  name: string;
  score: number;
  lives: number;
  isBot: boolean;
  botLabel?: string;
};

export type UserGameHistoryEntry = {
  id: string;
  roomCode: string;
  roomMode: RoomMode;
  playedAt: number;
  durationSec: number;
  score: number;
  won: boolean;
  rank: number;
  totalPlayers: number;
  botCount: number;
  livesLeft: number;
  rounds: number;
  wordsPlayed: number;
  bestWord?: string;
  bestWordPts?: number;
  winnerName?: string;
  constraints: string;
  inProgress?: boolean;
  standings: UserGameStanding[];
};

const COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 30;
const COOKIE_MAX_ENCODED_BYTES = 3400;
const MAX_HISTORY_ENTRIES = 14;

function cookieNameForUser(uid: string): string {
  const cleanUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'user';
  return `fw_hist_${cleanUid}`;
}

export function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const cookies = document.cookie ? document.cookie.split('; ') : [];
  const prefix = `${name}=`;
  for (const part of cookies) {
    if (part.startsWith(prefix)) {
      const raw = part.slice(prefix.length);
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
  }
  return null;
}

export function setCookie(name: string, value: string, maxAgeSec = COOKIE_MAX_AGE_SEC): void {
  if (typeof document === 'undefined') return;
  const encoded = encodeURIComponent(value);
  const secureFlag =
    typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${name}=${encoded}; path=/; max-age=${maxAgeSec}; SameSite=Lax${secureFlag}`;
}

export function deleteCookie(name: string): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${name}=; path=/; max-age=0; SameSite=Lax`;
}

function isValidEntry(value: unknown): value is UserGameHistoryEntry {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    typeof record.roomCode === 'string' &&
    (record.roomMode === 'public' || record.roomMode === 'private') &&
    typeof record.playedAt === 'number' &&
    typeof record.score === 'number' &&
    typeof record.won === 'boolean' &&
    typeof record.rank === 'number' &&
    typeof record.totalPlayers === 'number' &&
    Array.isArray(record.standings)
  );
}

function fitToCookieBudget(entries: UserGameHistoryEntry[]): UserGameHistoryEntry[] {
  const trimmed = entries.slice(0, MAX_HISTORY_ENTRIES).map((entry, idx) => ({
    ...entry,
    standings: idx < 3 ? entry.standings.slice(0, 6) : entry.standings.slice(0, 3),
  }));

  while (
    trimmed.length > 1 &&
    encodeURIComponent(JSON.stringify(trimmed)).length > COOKIE_MAX_ENCODED_BYTES
  ) {
    trimmed.pop();
  }

  if (
    trimmed.length === 1 &&
    encodeURIComponent(JSON.stringify(trimmed)).length > COOKIE_MAX_ENCODED_BYTES
  ) {
    trimmed[0] = { ...trimmed[0], standings: trimmed[0].standings.slice(0, 2) };
  }

  return trimmed;
}

export function loadUserGameHistory(uid: string): UserGameHistoryEntry[] {
  if (!uid) return [];
  const raw = getCookie(cookieNameForUser(uid));
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidEntry);
  } catch {
    return [];
  }
}

export function appendUserGameHistory(
  uid: string,
  entry: UserGameHistoryEntry,
): UserGameHistoryEntry[] {
  if (!uid) return [];
  const current = loadUserGameHistory(uid).filter((item) => item.id !== entry.id);
  const next = fitToCookieBudget([entry, ...current]);
  setCookie(cookieNameForUser(uid), JSON.stringify(next));
  return next;
}

export function saveUserGameHistoryList(
  uid: string,
  entries: UserGameHistoryEntry[],
): UserGameHistoryEntry[] {
  if (!uid) return [];
  const deduped = new Map<string, UserGameHistoryEntry>();
  for (const item of entries) {
    if (isValidEntry(item) && !deduped.has(item.id)) {
      deduped.set(item.id, item);
    }
  }
  const sorted = [...deduped.values()].sort((a, b) => b.playedAt - a.playedAt);
  const next = fitToCookieBudget(sorted);
  setCookie(cookieNameForUser(uid), JSON.stringify(next));
  return next;
}

export function clearUserGameHistory(uid: string): void {
  if (!uid) return;
  deleteCookie(cookieNameForUser(uid));
}
