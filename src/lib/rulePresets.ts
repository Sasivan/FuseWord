import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import type {
  FuseSpeed,
  LifeRegainMode,
  MatchDifficulty,
  RoomSettings,
  SyllableDifficulty,
  TimeoutDestination,
  WordConstraint,
  WordLengthMode,
  WrongWordPenalty,
} from '@fuseword/protocol';
import { OperationType, auth, db, handleFirestoreError } from './firebase.js';

export type CustomRulePatch = Pick<
  RoomSettings,
  | 'livesPerPlayer'
  | 'minWordLength'
  | 'wordLengthMode'
  | 'fuseSpeed'
  | 'difficulty'
  | 'syllableDifficulty'
  | 'wordConstraint'
  | 'lifeRegainMode'
  | 'maxRounds'
  | 'matchTimeMs'
  | 'timeoutDestination'
  | 'wrongWordPenalty'
>;

export type SavedCustomPreset = {
  id: string;
  name: string;
  patch: CustomRulePatch;
  savedAtMs: number;
};

export const MAX_CUSTOM_PRESET_NAME = 24;
const USER_PRESET_STORAGE_PREFIX = 'fuseword.customRulePresets.uid.';

function storageKeyForUid(uid: string): string {
  return `${USER_PRESET_STORAGE_PREFIX}${uid}`;
}

export function sanitizeRulePatch(input: unknown): CustomRulePatch | null {
  if (!input || typeof input !== 'object') return null;
  const parsed = input as Partial<CustomRulePatch>;
  if (
    typeof parsed.livesPerPlayer !== 'number' ||
    typeof parsed.minWordLength !== 'number' ||
    typeof parsed.fuseSpeed !== 'string' ||
    typeof parsed.syllableDifficulty !== 'string' ||
    typeof parsed.wordConstraint !== 'string'
  ) {
    return null;
  }
  return {
    livesPerPlayer: Math.max(1, Math.min(5, Math.round(parsed.livesPerPlayer))),
    minWordLength: Math.max(3, Math.min(8, Math.round(parsed.minWordLength))),
    wordLengthMode: (parsed.wordLengthMode ?? 'fixed') as WordLengthMode,
    fuseSpeed: parsed.fuseSpeed as FuseSpeed,
    difficulty: (parsed.difficulty ?? 'standard') as MatchDifficulty,
    syllableDifficulty: parsed.syllableDifficulty as SyllableDifficulty,
    wordConstraint: parsed.wordConstraint as WordConstraint,
    lifeRegainMode: (parsed.lifeRegainMode ?? 'off') as LifeRegainMode,
    maxRounds: typeof parsed.maxRounds === 'number' ? parsed.maxRounds : null,
    matchTimeMs: typeof parsed.matchTimeMs === 'number' ? parsed.matchTimeMs : null,
    timeoutDestination: (parsed.timeoutDestination ?? 'next') as TimeoutDestination,
    wrongWordPenalty: (parsed.wrongWordPenalty ?? 'retry') as WrongWordPenalty,
  };
}

export function readCachedUserPresets(uid: string | null | undefined): SavedCustomPreset[] {
  if (!uid || typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(storageKeyForUid(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: SavedCustomPreset[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Partial<SavedCustomPreset>;
      const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, MAX_CUSTOM_PRESET_NAME) : '';
      const patch = sanitizeRulePatch(rec.patch);
      if (!name || !patch) continue;
      out.push({
        id: typeof rec.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(rec.id)
          ? rec.id
          : `preset-${Date.now()}-${out.length}`,
        name,
        patch,
        savedAtMs: typeof rec.savedAtMs === 'number' ? rec.savedAtMs : Date.now(),
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function writeCachedUserPresets(uid: string, presets: SavedCustomPreset[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(storageKeyForUid(uid), JSON.stringify(presets.slice(0, 30)));
  } catch {
    // ignore storage errors
  }
}

export async function loadUserRulePresetsFromDb(uid: string): Promise<SavedCustomPreset[]> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return readCachedUserPresets(uid);
  }
  const path = `users/${uid}/rulePresets`;
  try {
    const q = query(
      collection(db, path),
      where('ownerUid', '==', uid),
      limit(30),
    );
    const snap = await getDocs(q);
    const list: SavedCustomPreset[] = [];
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as Record<string, unknown>;
      const name = typeof data.name === 'string' ? data.name.trim().slice(0, MAX_CUSTOM_PRESET_NAME) : '';
      const patch = sanitizeRulePatch(data.patch);
      if (!name || !patch) continue;
      list.push({
        id: docSnap.id,
        name,
        patch,
        savedAtMs: typeof data.savedAtMs === 'number' ? data.savedAtMs : Date.now(),
      });
    }
    list.sort((a, b) => a.savedAtMs - b.savedAtMs);
    writeCachedUserPresets(uid, list);
    return list;
  } catch (error) {
    // Fall back gracefully to local cache if user profile doc isn't created yet
    const cached = readCachedUserPresets(uid);
    if (cached.length > 0) return cached;
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch {
      // handled silently to avoid breaking lobby rules UI
    }
    return cached;
  }
}

export async function saveUserRulePresetToDb(
  uid: string,
  preset: SavedCustomPreset,
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const docPath = `users/${uid}/rulePresets/${preset.id}`;
  try {
    await setDoc(doc(db, docPath), {
      id: preset.id,
      ownerUid: uid,
      name: preset.name.trim().slice(0, MAX_CUSTOM_PRESET_NAME),
      patch: {
        livesPerPlayer: preset.patch.livesPerPlayer,
        minWordLength: preset.patch.minWordLength,
        wordLengthMode: preset.patch.wordLengthMode ?? 'fixed',
        fuseSpeed: preset.patch.fuseSpeed,
        difficulty: preset.patch.difficulty ?? 'standard',
        syllableDifficulty: preset.patch.syllableDifficulty,
        wordConstraint: preset.patch.wordConstraint,
        lifeRegainMode: preset.patch.lifeRegainMode ?? 'off',
        maxRounds: preset.patch.maxRounds ?? null,
        matchTimeMs: preset.patch.matchTimeMs ?? null,
        timeoutDestination: preset.patch.timeoutDestination ?? 'next',
        wrongWordPenalty: preset.patch.wrongWordPenalty ?? 'retry',
      },
      savedAtMs: Math.round(preset.savedAtMs),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    } catch {
      // Keep local cached preset even if cloud write is skipped
    }
  }
}

export async function deleteUserRulePresetFromDb(uid: string, presetId: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const docPath = `users/${uid}/rulePresets/${presetId}`;
  try {
    await deleteDoc(doc(db, docPath));
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.DELETE, docPath);
    } catch {
      // ignore if cloud delete fails
    }
  }
}
