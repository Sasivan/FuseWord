import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import firebaseAppletConfig from '../../firebase-applet-config.json';
import { DEFAULT_AVATAR_ID, isValidAvatarId } from './avatars.js';

const isDev = import.meta.env.DEV;

const envApiKey = import.meta.env.VITE_FIREBASE_API_KEY as string | undefined;
const envAuthDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined;
const envProjectId = import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined;
const envStorageBucket = import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined;
const envMessagingSenderId = import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined;
const envAppId = import.meta.env.VITE_FIREBASE_APP_ID as string | undefined;
const envDatabaseId = import.meta.env.VITE_FIREBASE_DATABASE_ID as string | undefined;

const effectiveConfig = {
  apiKey: envApiKey || (isDev ? firebaseAppletConfig.apiKey : ''),
  authDomain: envAuthDomain || (isDev ? firebaseAppletConfig.authDomain : ''),
  projectId: envProjectId || (isDev ? firebaseAppletConfig.projectId : ''),
  storageBucket: envStorageBucket || (isDev ? firebaseAppletConfig.storageBucket : ''),
  messagingSenderId: envMessagingSenderId || (isDev ? firebaseAppletConfig.messagingSenderId : ''),
  appId: envAppId || (isDev ? firebaseAppletConfig.appId : ''),
  firestoreDatabaseId:
    envDatabaseId || (isDev ? firebaseAppletConfig.firestoreDatabaseId : '(default)') || '(default)',
};

export const FIREBASE_PROJECT_ID = effectiveConfig.projectId;
export const FIREBASE_AUTH_PROVIDERS_URL = `https://console.firebase.google.com/project/${effectiveConfig.projectId}/authentication/providers`;
export const ADMIN_EMAIL = 'sasivan177@gmail.com';
export const GOOGLE_DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;

let cachedDriveAccessToken: string | null = null;
let driveAuthInProgress = false;

export function isAdminUser(user: User | null | undefined): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email &&
      user.email.trim().toLowerCase() === ADMIN_EMAIL,
  );
}

const app = getApps().length > 0 ? getApp() : initializeApp(effectiveConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, effectiveConfig.firestoreDatabaseId);

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
} as const;

export type OperationType = (typeof OperationType)[keyof typeof OperationType];

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}



export type UserProfileDoc = {
  uid: string;
  displayName: string;
  avatarId: string;
  bestScore: number;
  totalScore: number;
  matchesPlayed: number;
  wins: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
};

export type FeedbackCategory = 'bug' | 'feature' | 'gameplay' | 'other';
export type FeedbackStatus = 'open' | 'reviewed' | 'resolved';

export type FeedbackDoc = {
  id: string;
  uid: string;
  authorName: string;
  authorEmail: string;
  category: FeedbackCategory;
  message: string;
  status: FeedbackStatus;
  adminNote: string;
  createdAtMs: number;
  updatedAtMs: number;
};

export function clampDisplayName(raw: string | null | undefined, fallback = 'Player'): string {
  const cleaned = [...(raw ?? '')]
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code > 0x1f && code !== 0x7f && ch !== '<' && ch !== '>';
    })
    .join('')
    .trim()
    .slice(0, 24);
  if (cleaned.length >= 2) return cleaned;
  return fallback.slice(0, 24);
}

function clampAvatarId(raw: string | null | undefined): string {
  return isValidAvatarId(raw) ? raw : DEFAULT_AVATAR_ID;
}

async function toUsernameDocId(raw: string): Promise<string> {
  const normalized = raw.trim().toLowerCase();
  const bytes = new TextEncoder().encode(normalized);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    return `u_${hex}`;
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (const byte of bytes) {
    h1 ^= byte;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= byte;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `u_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export async function checkUsernameInFirestore(
  rawName: string,
  myUid?: string | null,
): Promise<'available' | 'taken'> {
  const clean = clampDisplayName(rawName, '');
  if (clean.length < 2) return 'taken';
  const docId = await toUsernameDocId(clean);
  const path = `usernames/${docId}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', docId));
    if (!snap.exists()) return 'available';
    const data = snap.data() as { uid?: string } | undefined;
    if (myUid && data?.uid === myUid) return 'available';
    return 'taken';
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

async function claimUsernameDoc(
  user: User,
  displayName: string,
  previousDisplayName?: string | null,
): Promise<void> {
  if (!user.emailVerified) return;
  const normalized = displayName.trim().toLowerCase();
  const nextId = await toUsernameDocId(normalized);
  const nextPath = `usernames/${nextId}`;

  let existingSnap;
  try {
    existingSnap = await getDoc(doc(db, 'usernames', nextId));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, nextPath);
  }

  if (existingSnap.exists()) {
    const data = existingSnap.data() as { uid?: string; displayName?: string };
    if (data.uid !== user.uid) {
      throw new Error('That username is already taken.');
    }
    if (data.displayName !== displayName) {
      try {
        await updateDoc(doc(db, 'usernames', nextId), {
          displayName,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, nextPath);
      }
    }
  } else {
    try {
      await setDoc(doc(db, 'usernames', nextId), {
        uid: user.uid,
        usernameLower: normalized,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, nextPath);
    }
  }

  if (previousDisplayName) {
    const prevNormalized = previousDisplayName.trim().toLowerCase();
    if (prevNormalized.length >= 2 && prevNormalized !== normalized) {
      const prevId = await toUsernameDocId(prevNormalized);
      const prevPath = `usernames/${prevId}`;
      try {
        const prevSnap = await getDoc(doc(db, 'usernames', prevId));
        if (prevSnap.exists() && (prevSnap.data() as { uid?: string }).uid === user.uid) {
          await deleteDoc(doc(db, 'usernames', prevId));
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, prevPath);
      }
    }
  }
}

export function formatAuthError(error: unknown): { message: string; isProviderDisabled?: boolean } {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/operation-not-allowed':
      return {
        message:
          'Email/Password sign-in is not enabled yet in Firebase Console. Enable it under Authentication → Sign-in method, or continue with Google.',
        isProviderDisabled: true,
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return { message: 'Invalid email or password.' };
    case 'auth/email-already-in-use':
      return { message: 'An account with this email already exists.' };
    case 'auth/weak-password':
      return { message: 'Password must be at least 6 characters long.' };
    case 'auth/invalid-email':
      return { message: 'Please enter a valid email address.' };
    case 'auth/too-many-requests':
      return { message: 'Too many attempts. Wait a moment and try again.' };
    case 'auth/requires-recent-login':
      return { message: 'Please re-enter your current password to confirm this change.' };
    case 'auth/popup-closed-by-user':
      return { message: 'Sign-in popup was closed before completing.' };
    case 'auth/popup-blocked':
      return { message: 'Popup was blocked by your browser. Allow popups for this site and try again.' };
    default:
      return {
        message: error instanceof Error ? error.message : 'Authentication failed. Please try again.',
      };
  }
}

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (!user && !driveAuthInProgress) {
      cachedDriveAccessToken = null;
    }
    callback(user);
  });
}

export function getDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function clearDriveAccessToken(): void {
  cachedDriveAccessToken = null;
}

export async function connectGoogleDrive(): Promise<{ user: User; accessToken: string }> {
  const provider = new GoogleAuthProvider();
  for (const scope of GOOGLE_DRIVE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({ prompt: 'select_account' });
  driveAuthInProgress = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Google Drive permission token. Please try again.');
    }
    cachedDriveAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedDriveAccessToken };
  } finally {
    driveAuthInProgress = false;
  }
}

export async function signUpWithEmail(params: {
  displayName: string;
  email: string;
  password: string;
  avatarId: string;
}): Promise<User> {
  const safeName = clampDisplayName(params.displayName);
  const availability = await checkUsernameInFirestore(safeName, null);
  if (availability === 'taken') {
    throw new Error('That username is already taken. Please choose another one.');
  }
  const credential = await createUserWithEmailAndPassword(
    auth,
    params.email.trim(),
    params.password,
  );
  await updateProfile(credential.user, { displayName: safeName });
  try {
    await sendEmailVerification(credential.user);
  } catch {
    // non-fatal if rate-limited
  }
  if (credential.user.emailVerified) {
    await ensureUserProfile(credential.user, safeName, params.avatarId);
  }
  return credential.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const credential = await signInWithPopup(auth, provider);
  return credential.user;
}

export async function requestPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerificationEmail(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function refreshAuthUser(user: User): Promise<User> {
  await reload(user);
  await user.getIdToken(true);
  return auth.currentUser ?? user;
}

export async function signOutUser(): Promise<void> {
  cachedDriveAccessToken = null;
  await signOut(auth);
}

export function hasPasswordProvider(user: User | null): boolean {
  if (!user) return false;
  return user.providerData.some((p) => p.providerId === 'password');
}

export async function updateAccountDisplayName(
  user: User,
  nextName: string,
  avatarId: string,
): Promise<string> {
  const safeName = clampDisplayName(nextName);
  const status = await checkUsernameInFirestore(safeName, user.uid);
  if (status === 'taken') {
    throw new Error('That username is already taken.');
  }
  await updateProfile(user, { displayName: safeName });
  if (user.emailVerified) {
    await saveUserProfileDetails(user.uid, { displayName: safeName, avatarId });
  }
  return safeName;
}

export async function updateAccountEmail(
  user: User,
  currentPassword: string,
  newEmail: string,
): Promise<void> {
  if (!user.email) {
    throw new Error('No email address is attached to this account.');
  }
  const cred = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, cred);
  await verifyBeforeUpdateEmail(user, newEmail.trim());
}

export async function updateAccountPassword(
  user: User,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  if (!user.email) {
    throw new Error('No email address is attached to this account.');
  }
  const cred = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, cred);
  await updatePassword(user, newPassword);
}

export async function loadUserProfile(uid: string): Promise<UserProfileDoc | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfileDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureUserProfile(
  user: User,
  fallbackName: string,
  fallbackAvatarId: string,
): Promise<UserProfileDoc | null> {
  const existing = await loadUserProfile(user.uid);
  if (existing) {
    if (user.emailVerified && existing.displayName) {
      await claimUsernameDoc(user, existing.displayName).catch(() => {});
    }
    return existing;
  }

  if (!user.emailVerified) {
    return null;
  }

  const path = `users/${user.uid}`;
  let displayName = clampDisplayName(user.displayName || fallbackName);
  const avatarId = clampAvatarId(fallbackAvatarId);

  // Ensure initial profile claim does not collide with an existing user's username
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const status = await checkUsernameInFirestore(displayName, user.uid);
    if (status === 'available') break;
    const suffix = Math.floor(10 + Math.random() * 90);
    const base = clampDisplayName(user.displayName || fallbackName).slice(0, 21);
    displayName = `${base}_${suffix}`;
  }

  await claimUsernameDoc(user, displayName);

  const payload = {
    uid: user.uid,
    displayName,
    avatarId,
    bestScore: 0,
    totalScore: 0,
    matchesPlayed: 0,
    wins: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', user.uid), payload);
    return {
      uid: user.uid,
      displayName,
      avatarId,
      bestScore: 0,
      totalScore: 0,
      matchesPlayed: 0,
      wins: 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveUserProfileDetails(
  uid: string,
  details: { displayName: string; avatarId: string },
): Promise<void> {
  const user = auth.currentUser;
  if (!user || user.uid !== uid || !user.emailVerified) return;

  const path = `users/${uid}`;
  const displayName = clampDisplayName(details.displayName);
  const avatarId = clampAvatarId(details.avatarId);

  const existing = await loadUserProfile(uid);
  if (!existing) {
    await ensureUserProfile(user, displayName, avatarId);
    return;
  }

  if (existing.displayName.trim().toLowerCase() !== displayName.trim().toLowerCase() || existing.displayName !== displayName) {
    await claimUsernameDoc(user, displayName, existing.displayName);
  }

  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName,
      avatarId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordMatchScore(
  uid: string,
  result: { score: number; won: boolean; fallbackName: string; fallbackAvatarId: string },
): Promise<UserProfileDoc | null> {
  return syncGuestMatchesToProfile(
    uid,
    [{ score: result.score, won: result.won }],
    result.fallbackName,
    result.fallbackAvatarId,
  );
}

export async function syncGuestMatchesToProfile(
  uid: string,
  matches: ReadonlyArray<{ score: number; won: boolean }>,
  fallbackName: string,
  fallbackAvatarId: string,
): Promise<UserProfileDoc | null> {
  const user = auth.currentUser;
  if (!user || user.uid !== uid || !user.emailVerified || matches.length === 0) return null;

  const path = `users/${uid}`;
  let current = await loadUserProfile(uid);
  if (!current) {
    current = await ensureUserProfile(user, fallbackName, fallbackAvatarId);
    if (!current) return null;
  }

  let bestAdded = 0;
  let scoreSum = 0;
  let winsCount = 0;
  for (const m of matches) {
    const safeScore = Math.max(0, Math.min(10_000_000, Math.floor(m.score)));
    bestAdded = Math.max(bestAdded, safeScore);
    scoreSum += safeScore;
    if (m.won) winsCount += 1;
  }

  const nextBest = Math.min(10_000_000, Math.max(current.bestScore, bestAdded));
  const nextTotal = Math.min(100_000_000, current.totalScore + scoreSum);
  const nextMatches = Math.min(1_000_000, current.matchesPlayed + matches.length);
  const nextWins = Math.min(nextMatches, current.wins + winsCount);

  try {
    await updateDoc(doc(db, 'users', uid), {
      bestScore: nextBest,
      totalScore: nextTotal,
      matchesPlayed: nextMatches,
      wins: nextWins,
      updatedAt: serverTimestamp(),
    });
    return {
      ...current,
      bestScore: nextBest,
      totalScore: nextTotal,
      matchesPlayed: nextMatches,
      wins: nextWins,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function toFeedbackDoc(id: string, raw: Record<string, unknown>): FeedbackDoc {
  const created = raw.createdAt as Timestamp | undefined;
  const updated = raw.updatedAt as Timestamp | undefined;
  return {
    id,
    uid: String(raw.uid ?? ''),
    authorName: String(raw.authorName ?? 'Player'),
    authorEmail: String(raw.authorEmail ?? ''),
    category: (raw.category as FeedbackCategory) ?? 'other',
    message: String(raw.message ?? ''),
    status: (raw.status as FeedbackStatus) ?? 'open',
    adminNote: String(raw.adminNote ?? ''),
    createdAtMs: created && typeof created.toMillis === 'function' ? created.toMillis() : Date.now(),
    updatedAtMs: updated && typeof updated.toMillis === 'function' ? updated.toMillis() : Date.now(),
  };
}


export async function submitUserFeedback(params: {
  category: FeedbackCategory;
  message: string;
  authorName: string;
  authorEmail?: string;
}): Promise<FeedbackDoc> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in or create an account to send feedback.');
  }
  const cleanMessage = params.message.trim().slice(0, 1500);
  if (cleanMessage.length < 5) {
    throw new Error('Feedback message must be at least 5 characters.');
  }

  const uid = user.uid;
  const authorName = clampDisplayName(params.authorName || user.displayName || 'Player', 'Player');
  const authorEmail = (user.email ?? '').trim().slice(0, 128);

  const feedbackId = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const path = `feedback/${feedbackId}`;

  const payload = {
    uid,
    authorName,
    authorEmail,
    category: params.category,
    message: cleanMessage,
    status: 'open' as FeedbackStatus,
    adminNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'feedback', feedbackId), payload);
    return {
      id: feedbackId,
      uid,
      authorName,
      authorEmail,
      category: params.category,
      message: cleanMessage,
      status: 'open',
      adminNote: '',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadMyFeedback(uid: string): Promise<FeedbackDoc[]> {
  const path = `feedback`;
  try {
    const q = query(collection(db, 'feedback'), where('uid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => toFeedbackDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadAllFeedbackAdmin(): Promise<FeedbackDoc[]> {
  const path = `feedback`;
  try {
    const q = query(collection(db, 'feedback'), orderBy('createdAt', 'desc'), limit(250));
    const snap = await getDocs(q);
    return snap.docs.map((d) => toFeedbackDoc(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateFeedbackStatusAdmin(
  feedbackId: string,
  patch: { status: FeedbackStatus; adminNote: string },
): Promise<void> {
  const path = `feedback/${feedbackId}`;
  try {
    await updateDoc(doc(db, 'feedback', feedbackId), {
      status: patch.status,
      adminNote: patch.adminNote.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function bulkUpdateFeedbackStatusAdmin(
  feedbackIds: string[],
  status: FeedbackStatus,
): Promise<void> {
  const uniqueIds = Array.from(new Set(feedbackIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;
  try {
    const chunkSize = 400;
    for (let i = 0; i < uniqueIds.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const id of uniqueIds.slice(i, i + chunkSize)) {
        batch.update(doc(db, 'feedback', id), {
          status,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'feedback');
  }
}

export async function deleteFeedbackAdmin(feedbackId: string): Promise<void> {
  const path = `feedback/${feedbackId}`;
  try {
    await deleteDoc(doc(db, 'feedback', feedbackId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function bulkDeleteFeedbackAdmin(feedbackIds: string[]): Promise<void> {
  const uniqueIds = Array.from(new Set(feedbackIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;
  try {
    const chunkSize = 400;
    for (let i = 0; i < uniqueIds.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const id of uniqueIds.slice(i, i + chunkSize)) {
        batch.delete(doc(db, 'feedback', id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'feedback');
  }
}

export function subscribeAdminFeedback(
  onItems: (items: FeedbackDoc[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  const user = auth.currentUser;
  if (!isAdminUser(user)) {
    onItems([]);
    return () => {};
  }
  const q = query(collection(db, 'feedback'), orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onItems(snap.docs.map((d) => toFeedbackDoc(d.id, d.data() as Record<string, unknown>)));
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'feedback');
      } catch {
        // Error already logged with structured context via handleFirestoreError
      }
    },
  );
}
