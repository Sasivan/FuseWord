import type { ClientSnapshot } from '@fuseword/protocol';
import {
  appendUserGameHistory,
  clearUserGameHistory,
  loadUserGameHistory,
  saveUserGameHistoryList,
  type UserGameHistoryEntry,
} from './cookies.js';

export type WordLogEntry =
  | {
      id: string;
      kind: 'word';
      actor: string;
      word: string;
      points: number;
      target: string;
      turnMs?: number;
      scoreTags?: string[];
      lifeRegained?: number;
    }
  | {
      id: string;
      kind: 'repeat';
      actor: string;
      word: string;
    }
  | {
      id: string;
      kind: 'event';
      actor?: string;
      text: string;
      meta?: string;
    };

export type MatchArchiveEntry = {
  id: string;
  summary: UserGameHistoryEntry;
  snapshot: ClientSnapshot;
  wordLog: WordLogEntry[];
  myPlayerId: string | null;
  ownerUid: string | null;
  syncedToProfile: boolean;
};

const ARCHIVES_STORAGE_KEY = 'fuseword.matchArchives.v1';
const MAX_STORED_ARCHIVES = 24;
export const GUEST_HISTORY_KEY = 'guest';

function loadAllArchivesRaw(): MatchArchiveEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ARCHIVES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is MatchArchiveEntry =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as MatchArchiveEntry).id === 'string' &&
        typeof (item as MatchArchiveEntry).summary === 'object' &&
        typeof (item as MatchArchiveEntry).snapshot === 'object' &&
        Array.isArray((item as MatchArchiveEntry).wordLog),
    );
  } catch {
    return [];
  }
}

function saveAllArchivesRaw(entries: MatchArchiveEntry[]): void {
  if (typeof window === 'undefined') return;
  const trimmed = [...entries]
    .sort((a, b) => (b.summary.playedAt ?? 0) - (a.summary.playedAt ?? 0))
    .slice(0, MAX_STORED_ARCHIVES);
  try {
    localStorage.setItem(ARCHIVES_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Trim further if storage quota is tight
    try {
      localStorage.setItem(ARCHIVES_STORAGE_KEY, JSON.stringify(trimmed.slice(0, 10)));
    } catch {
      // ignore
    }
  }
}

export function loadMatchHistoryList(uid: string | null): UserGameHistoryEntry[] {
  if (!uid) {
    return loadUserGameHistory(GUEST_HISTORY_KEY);
  }
  const cookieEntries = loadUserGameHistory(uid);
  if (cookieEntries.length > 0) {
    return cookieEntries;
  }
  return loadAllArchivesRaw()
    .filter((entry) => entry.ownerUid === uid)
    .map((entry) => entry.summary);
}

export function recordCompletedMatchArchive(params: {
  summary: UserGameHistoryEntry;
  snapshot: ClientSnapshot;
  wordLog: WordLogEntry[];
  myPlayerId: string | null;
  uid: string | null;
  syncedToProfile: boolean;
}): {
  history: UserGameHistoryEntry[];
  archive: MatchArchiveEntry;
} {
  const storageKey = params.uid ?? GUEST_HISTORY_KEY;
  const history = appendUserGameHistory(storageKey, params.summary);

  const archive: MatchArchiveEntry = {
    id: params.summary.id,
    summary: params.summary,
    snapshot: params.snapshot,
    wordLog: params.wordLog,
    myPlayerId: params.myPlayerId,
    ownerUid: params.uid,
    syncedToProfile: params.syncedToProfile,
  };

  const existing = loadAllArchivesRaw().filter((item) => item.id !== archive.id);
  saveAllArchivesRaw([archive, ...existing]);

  return { history, archive };
}

export function mergeGuestMatchesForSignedInUser(uid: string): {
  mergedHistory: UserGameHistoryEntry[];
  unsyncedForCloud: MatchArchiveEntry[];
} {
  const guestCookie = loadUserGameHistory(GUEST_HISTORY_KEY);
  const existingUserCookie = loadUserGameHistory(uid);
  const allArchives = loadAllArchivesRaw();

  let archivesChanged = false;
  const updatedArchives = allArchives.map((entry) => {
    if (entry.ownerUid === null) {
      archivesChanged = true;
      return { ...entry, ownerUid: uid };
    }
    return entry;
  });

  if (archivesChanged) {
    saveAllArchivesRaw(updatedArchives);
  }

  const migratedSummaries = updatedArchives
    .filter((entry) => entry.ownerUid === uid)
    .map((entry) => entry.summary);

  const mergedHistory = saveUserGameHistoryList(uid, [
    ...existingUserCookie,
    ...guestCookie,
    ...migratedSummaries,
  ]);

  if (guestCookie.length > 0) {
    clearUserGameHistory(GUEST_HISTORY_KEY);
  }

  const unsyncedForCloud = updatedArchives.filter(
    (entry) => entry.ownerUid === uid && !entry.syncedToProfile && !entry.summary.inProgress,
  );

  return { mergedHistory, unsyncedForCloud };
}

export function markArchivesSyncedToProfile(ids: ReadonlyArray<string>): void {
  if (ids.length === 0) return;
  const idSet = new Set(ids);
  const all = loadAllArchivesRaw();
  let changed = false;
  const next = all.map((entry) => {
    if (idSet.has(entry.id) && !entry.syncedToProfile) {
      changed = true;
      return { ...entry, syncedToProfile: true };
    }
    return entry;
  });
  if (changed) {
    saveAllArchivesRaw(next);
  }
}

export function findMatchArchive(matchId: string): MatchArchiveEntry | null {
  const found = loadAllArchivesRaw().find((entry) => entry.id === matchId);
  return found ?? null;
}

export function clearMatchHistoryForUser(uid: string | null): void {
  clearUserGameHistory(uid ?? GUEST_HISTORY_KEY);
  const all = loadAllArchivesRaw();
  const kept = all.filter((entry) => (uid ? entry.ownerUid !== uid : entry.ownerUid !== null));
  saveAllArchivesRaw(kept);
}
