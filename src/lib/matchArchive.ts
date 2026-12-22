import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { ClientSnapshot } from '@fuseword/protocol';
import {
  appendUserGameHistory,
  clearUserGameHistory,
  loadUserGameHistory,
  type UserGameHistoryEntry,
} from './cookies.js';
import { db, handleFirestoreError, OperationType } from './firebase.js';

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
const MAX_CLOUD_HISTORY = 50;
const MAX_SUMMARY_JSON = 8000;
const MAX_SNAPSHOT_JSON = 120000;
const MAX_WORDLOG_JSON = 120000;
export const GUEST_HISTORY_KEY = 'guest';

const memoryCloudArchives = new Map<string, MatchArchiveEntry>();

function sanitizeArchiveId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned.length > 0 ? cleaned : `m_${Date.now()}`;
}

function sanitizeRoomCode(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
  return cleaned.length > 0 ? cleaned : 'ROOM';
}

function loadAllGuestArchivesRaw(): MatchArchiveEntry[] {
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

function saveAllGuestArchivesRaw(entries: MatchArchiveEntry[]): void {
  if (typeof window === 'undefined') return;
  const trimmed = [...entries]
    .sort((a, b) => (b.summary.playedAt ?? 0) - (a.summary.playedAt ?? 0))
    .slice(0, MAX_STORED_ARCHIVES);
  try {
    localStorage.setItem(ARCHIVES_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    try {
      localStorage.setItem(ARCHIVES_STORAGE_KEY, JSON.stringify(trimmed.slice(0, 10)));
    } catch {
      // ignore
    }
  }
}

function trimWordLogToLimit(wordLog: WordLogEntry[]): string {
  let json = JSON.stringify(wordLog);
  if (json.length <= MAX_WORDLOG_JSON) return json;
  let slice = wordLog;
  while (slice.length > 0 && json.length > MAX_WORDLOG_JSON) {
    slice = slice.slice(-Math.max(1, Math.floor(slice.length * 0.75)));
    json = JSON.stringify(slice);
  }
  return json.length <= MAX_WORDLOG_JSON ? json : '[]';
}

function buildCloudPayload(uid: string, archive: MatchArchiveEntry) {
  const safeId = sanitizeArchiveId(archive.id);
  const summary: UserGameHistoryEntry = {
    ...archive.summary,
    id: safeId,
    roomCode: sanitizeRoomCode(archive.summary.roomCode),
  };
  let summaryJson = JSON.stringify(summary);
  if (summaryJson.length > MAX_SUMMARY_JSON) {
    summaryJson = JSON.stringify({
      ...summary,
      standings: summary.standings.slice(0, 8),
      constraints: summary.constraints.slice(0, 160),
    }).slice(0, MAX_SUMMARY_JSON);
  }
  let snapshotJson = JSON.stringify(archive.snapshot);
  if (snapshotJson.length > MAX_SNAPSHOT_JSON) {
    snapshotJson = JSON.stringify({
      ...archive.snapshot,
      players: archive.snapshot.players.map((p) => ({
        ...p,
        avatarUrl: undefined,
      })),
    }).slice(0, MAX_SNAPSHOT_JSON);
  }
  const wordLogJson = trimWordLogToLimit(archive.wordLog);

  return {
    id: safeId,
    ownerUid: uid,
    playedAt: Math.max(0, Math.min(4102444800000, Math.round(summary.playedAt || Date.now()))),
    roomCode: summary.roomCode,
    roomMode: summary.roomMode === 'public' ? 'public' : 'private',
    score: Math.max(0, Math.min(10000000, Math.round(summary.score || 0))),
    won: Boolean(summary.won),
    inProgress: Boolean(summary.inProgress),
    myPlayerId: (archive.myPlayerId ?? '').slice(0, 128),
    summaryJson,
    snapshotJson,
    wordLogJson,
  };
}

function parseCloudArchiveDoc(data: Record<string, unknown>, fallbackId: string): MatchArchiveEntry | null {
  try {
    const id = typeof data.id === 'string' ? data.id : fallbackId;
    const ownerUid = typeof data.ownerUid === 'string' ? data.ownerUid : null;
    const summaryJson = typeof data.summaryJson === 'string' ? data.summaryJson : '';
    const snapshotJson = typeof data.snapshotJson === 'string' ? data.snapshotJson : '';
    const wordLogJson = typeof data.wordLogJson === 'string' ? data.wordLogJson : '[]';
    if (!summaryJson || !snapshotJson) return null;
    const summary = JSON.parse(summaryJson) as UserGameHistoryEntry;
    const snapshot = JSON.parse(snapshotJson) as ClientSnapshot;
    const wordLog = JSON.parse(wordLogJson) as WordLogEntry[];
    if (!summary || typeof summary !== 'object' || !snapshot || typeof snapshot !== 'object') {
      return null;
    }
    return {
      id,
      summary,
      snapshot,
      wordLog: Array.isArray(wordLog) ? wordLog : [],
      myPlayerId: typeof data.myPlayerId === 'string' && data.myPlayerId ? data.myPlayerId : null,
      ownerUid,
      syncedToProfile: !summary.inProgress,
    };
  } catch {
    return null;
  }
}

export async function saveMatchArchiveToDb(
  uid: string,
  archive: MatchArchiveEntry,
): Promise<void> {
  const safeId = sanitizeArchiveId(archive.id);
  const path = `users/${uid}/matchHistory/${safeId}`;
  const ref = doc(db, 'users', uid, 'matchHistory', safeId);
  const payload = buildCloudPayload(uid, { ...archive, id: safeId });
  memoryCloudArchives.set(safeId, { ...archive, id: safeId, ownerUid: uid });

  let exists = false;
  try {
    const snap = await getDoc(ref);
    exists = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (exists) {
    try {
      await updateDoc(ref, {
        playedAt: payload.playedAt,
        score: payload.score,
        won: payload.won,
        inProgress: payload.inProgress,
        myPlayerId: payload.myPlayerId,
        summaryJson: payload.summaryJson,
        snapshotJson: payload.snapshotJson,
        wordLogJson: payload.wordLogJson,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  // Best-effort PII-free mirror for public match history viewing
  try {
    const pubRef = doc(db, 'publicProfiles', uid, 'matchHistory', safeId);
    const pubSnap = await getDoc(pubRef).catch(() => null);
    const summary = archive.summary;
    const baseFields = {
      id: safeId,
      ownerUid: uid,
      playedAt: Math.max(0, Math.min(4102444800000, Math.round(summary.playedAt || Date.now()))),
      roomCode: (summary.roomCode || 'ROOM').slice(0, 16),
      roomMode: summary.roomMode === 'public' ? 'public' : 'private',
      score: Math.max(0, Math.min(10000000, Math.round(summary.score || 0))),
      won: Boolean(summary.won),
      rank: Math.max(1, Math.min(16, Math.round(summary.rank || 1))),
      totalPlayers: Math.max(1, Math.min(16, Math.round(summary.totalPlayers || 1))),
      botCount: Math.max(0, Math.min(16, Math.round(summary.botCount || 0))),
      rounds: Math.max(0, Math.min(500, Math.round(summary.rounds || 0))),
      durationSec: Math.max(0, Math.min(86400, Math.round(summary.durationSec || 0))),
      wordsPlayed: Math.max(0, Math.min(2000, Math.round(summary.wordsPlayed || 0))),
      constraints: String(summary.constraints || '').slice(0, 160),
    };
    if (pubSnap && pubSnap.exists()) {
      await updateDoc(pubRef, { ...baseFields, updatedAt: serverTimestamp() });
    } else {
      await setDoc(pubRef, {
        ...baseFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-fatal mirror failure (e.g., before verification or offline)
  }
}

export type PublicMatchSummary = {
  id: string;
  ownerUid: string;
  playedAt: number;
  roomCode: string;
  roomMode: 'public' | 'private';
  score: number;
  won: boolean;
  rank: number;
  totalPlayers: number;
  botCount: number;
  rounds: number;
  durationSec: number;
  wordsPlayed: number;
  constraints: string;
};

export async function fetchPublicMatchHistory(targetUid: string): Promise<PublicMatchSummary[]> {
  if (!targetUid) return [];
  try {
    const q = query(
      collection(db, 'publicProfiles', targetUid, 'matchHistory'),
      where('ownerUid', '==', targetUid),
      orderBy('playedAt', 'desc'),
      limit(20),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const r = d.data() as Record<string, unknown>;
      return {
        id: String(r.id ?? d.id),
        ownerUid: String(r.ownerUid ?? targetUid),
        playedAt: Number(r.playedAt ?? 0),
        roomCode: String(r.roomCode ?? ''),
        roomMode: r.roomMode === 'public' ? 'public' : 'private',
        score: Number(r.score ?? 0),
        won: Boolean(r.won),
        rank: Number(r.rank ?? 1),
        totalPlayers: Number(r.totalPlayers ?? 1),
        botCount: Number(r.botCount ?? 0),
        rounds: Number(r.rounds ?? 0),
        durationSec: Number(r.durationSec ?? 0),
        wordsPlayed: Number(r.wordsPlayed ?? 0),
        constraints: String(r.constraints ?? ''),
      };
    });
  } catch {
    return [];
  }
}

export async function loadMatchHistoryFromDb(uid: string): Promise<UserGameHistoryEntry[]> {
  const colPath = `users/${uid}/matchHistory`;
  try {
    const q = query(
      collection(db, 'users', uid, 'matchHistory'),
      where('ownerUid', '==', uid),
      orderBy('playedAt', 'desc'),
      limit(MAX_CLOUD_HISTORY),
    );
    const snap = await getDocs(q);
    const entries: UserGameHistoryEntry[] = [];
    for (const d of snap.docs) {
      const parsed = parseCloudArchiveDoc(d.data() as Record<string, unknown>, d.id);
      if (parsed) {
        memoryCloudArchives.set(parsed.id, parsed);
        entries.push(parsed.summary);
      }
    }
    entries.sort((a, b) => (b.playedAt ?? 0) - (a.playedAt ?? 0));
    return entries;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function loadMatchArchiveFromDb(
  uid: string,
  matchId: string,
): Promise<MatchArchiveEntry | null> {
  const safeId = sanitizeArchiveId(matchId);
  const cached = memoryCloudArchives.get(safeId);
  if (cached && cached.ownerUid === uid) return cached;

  const path = `users/${uid}/matchHistory/${safeId}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'matchHistory', safeId));
    if (!snap.exists()) return null;
    const parsed = parseCloudArchiveDoc(snap.data() as Record<string, unknown>, snap.id);
    if (parsed) {
      memoryCloudArchives.set(parsed.id, parsed);
    }
    return parsed;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function clearMatchHistoryFromDb(uid: string): Promise<void> {
  const colPath = `users/${uid}/matchHistory`;
  try {
    const q = query(
      collection(db, 'users', uid, 'matchHistory'),
      where('ownerUid', '==', uid),
      limit(MAX_CLOUD_HISTORY),
    );
    const snap = await getDocs(q);
    if (snap.empty) {
      for (const [key, val] of memoryCloudArchives) {
        if (val.ownerUid === uid) memoryCloudArchives.delete(key);
      }
      return;
    }
    if (snap.docs.length === 1) {
      await deleteDoc(snap.docs[0].ref);
    } else {
      const batch = writeBatch(db);
      for (const d of snap.docs) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
    for (const [key, val] of memoryCloudArchives) {
      if (val.ownerUid === uid) memoryCloudArchives.delete(key);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, colPath);
  }
}

export function loadMatchHistoryList(uid: string | null): UserGameHistoryEntry[] {
  if (!uid) {
    return loadUserGameHistory(GUEST_HISTORY_KEY);
  }
  return Array.from(memoryCloudArchives.values())
    .filter((entry) => entry.ownerUid === uid)
    .map((entry) => entry.summary)
    .sort((a, b) => (b.playedAt ?? 0) - (a.playedAt ?? 0));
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
  const safeId = sanitizeArchiveId(params.summary.id);
  const cleanSummary: UserGameHistoryEntry = {
    ...params.summary,
    id: safeId,
    roomCode: sanitizeRoomCode(params.summary.roomCode),
  };

  const archive: MatchArchiveEntry = {
    id: safeId,
    summary: cleanSummary,
    snapshot: params.snapshot,
    wordLog: params.wordLog,
    myPlayerId: params.myPlayerId,
    ownerUid: params.uid,
    syncedToProfile: params.syncedToProfile,
  };

  if (params.uid) {
    // Signed-in users store complete match history & snapshots in Firestore, never browser storage.
    memoryCloudArchives.set(safeId, archive);
    const history = Array.from(memoryCloudArchives.values())
      .filter((entry) => entry.ownerUid === params.uid)
      .map((entry) => entry.summary)
      .sort((a, b) => (b.playedAt ?? 0) - (a.playedAt ?? 0));
    void saveMatchArchiveToDb(params.uid, archive).catch((error) => {
      console.error('Failed to save match archive to Firestore:', error);
    });
    return { history, archive };
  }

  const history = appendUserGameHistory(GUEST_HISTORY_KEY, cleanSummary);
  const existing = loadAllGuestArchivesRaw().filter((item) => item.id !== archive.id);
  saveAllGuestArchivesRaw([archive, ...existing]);
  return { history, archive };
}

export function mergeGuestMatchesForSignedInUser(uid: string): {
  mergedHistory: UserGameHistoryEntry[];
  unsyncedForCloud: MatchArchiveEntry[];
} {
  const allLocalArchives = loadAllGuestArchivesRaw();
  const migratedArchives = allLocalArchives
    .filter((entry) => entry.ownerUid === null || entry.ownerUid === uid)
    .map((entry) => ({
      ...entry,
      id: sanitizeArchiveId(entry.id),
      ownerUid: uid,
    }));

  // Purge signed-in / migrated archives from browser storage so DB is the single source of truth.
  if (migratedArchives.length > 0) {
    const remaining = allLocalArchives.filter((entry) => entry.ownerUid !== null && entry.ownerUid !== uid);
    saveAllGuestArchivesRaw(remaining);
    clearUserGameHistory(GUEST_HISTORY_KEY);
    clearUserGameHistory(uid);
    for (const entry of migratedArchives) {
      memoryCloudArchives.set(entry.id, entry);
      void saveMatchArchiveToDb(uid, entry).catch((error) => {
        console.error('Failed to migrate guest match archive to Firestore:', error);
      });
    }
  } else {
    clearUserGameHistory(uid);
  }

  const unsyncedForCloud = migratedArchives.filter(
    (entry) => !entry.syncedToProfile && !entry.summary.inProgress,
  );
  const mergedHistory = loadMatchHistoryList(uid);
  return { mergedHistory, unsyncedForCloud };
}

export function markArchivesSyncedToProfile(ids: ReadonlyArray<string>): void {
  if (ids.length === 0) return;
  const idSet = new Set(ids);
  for (const id of idSet) {
    const cached = memoryCloudArchives.get(id);
    if (cached && !cached.syncedToProfile) {
      memoryCloudArchives.set(id, { ...cached, syncedToProfile: true });
    }
  }
}

export function findMatchArchive(matchId: string): MatchArchiveEntry | null {
  const safeId = sanitizeArchiveId(matchId);
  const fromMemory = memoryCloudArchives.get(safeId);
  if (fromMemory) return fromMemory;
  const found = loadAllGuestArchivesRaw().find((entry) => entry.id === matchId || entry.id === safeId);
  return found ?? null;
}

export function clearMatchHistoryForUser(uid: string | null): void {
  if (uid) {
    for (const [key, val] of memoryCloudArchives) {
      if (val.ownerUid === uid) memoryCloudArchives.delete(key);
    }
    clearUserGameHistory(uid);
    void clearMatchHistoryFromDb(uid).catch((error) => {
      console.error('Failed to clear Firestore match history:', error);
    });
    return;
  }
  clearUserGameHistory(GUEST_HISTORY_KEY);
  const all = loadAllGuestArchivesRaw();
  saveAllGuestArchivesRaw(all.filter((entry) => entry.ownerUid !== null));
}
