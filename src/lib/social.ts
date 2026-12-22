import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { DEFAULT_AVATAR_ID, isValidAvatarId } from './avatars.js';
import { deriveLeagueLabelFromAggregate } from './league.js';
import {
  OperationType,
  auth,
  clampDisplayName,
  db,
  handleFirestoreError,
  type UserProfileDoc,
} from './firebase.js';

export type PublicPlayerProfile = {
  uid: string;
  displayName: string;
  displayNameLower: string;
  avatarId: string;
  bio: string;
  favoriteMode: string;
  rankLabel: string;
  bestScore: number;
  totalScore: number;
  matchesPlayed: number;
  wins: number;
  bestWord?: string;
  onlineStatus: 'online' | 'in-lobby' | 'offline';
  isDemo: boolean;
  isBot?: boolean;
  botGradeLabel?: string;
  botRating?: number;
};

export type FriendRequestItem = {
  id: string;
  fromUid: string;
  fromName: string;
  fromAvatarId: string;
  toUid: string;
  toName: string;
  toAvatarId: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAtMs: number;
};

export type FriendItem = {
  friendshipId: string;
  uid: string;
  displayName: string;
  avatarId: string;
  bio: string;
  favoriteMode: string;
  bestScore: number;
  matchesPlayed: number;
  wins: number;
  onlineStatus: 'online' | 'in-lobby' | 'offline';
};

export type LobbyInviteItem = {
  id: string;
  fromUid: string;
  fromName: string;
  fromAvatarId: string;
  toUid: string;
  roomCode: string;
  modeLabel: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAtMs: number;
};

export type SocialState = {
  friends: FriendItem[];
  incomingRequests: FriendRequestItem[];
  outgoingRequests: FriendRequestItem[];
  incomingInvites: LobbyInviteItem[];
  sentInvites: LobbyInviteItem[];
};

export type OwnProfilePreferences = {
  bio: string;
  favoriteMode: string;
};

const OWN_PREFS_PREFIX = 'fuseword.profilePrefs.';

export const FAVORITE_MODE_OPTIONS: readonly string[] = [
  'Blitz · 3+ Ltrs',
  'Classic Survival',
  'Climb Words',
  'Unique Start',
  'Sudden Death',
  'Chill Practice',
];

export const DEMO_PLAYERS: readonly PublicPlayerProfile[] = [];

export function deriveRankLabel(
  wins: number,
  bestScore: number,
  matchesPlayed = 0,
  totalScore = 0,
): string {
  return deriveLeagueLabelFromAggregate(wins, bestScore, matchesPlayed, totalScore);
}

export function loadOwnProfilePreferences(uid?: string | null): OwnProfilePreferences {
  const key = `${OWN_PREFS_PREFIX}${uid || 'guest'}`;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OwnProfilePreferences>;
      return {
        bio: typeof parsed.bio === 'string' ? parsed.bio.slice(0, 160) : '',
        favoriteMode:
          typeof parsed.favoriteMode === 'string' && parsed.favoriteMode.trim()
            ? parsed.favoriteMode.slice(0, 40)
            : FAVORITE_MODE_OPTIONS[0],
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    bio: '',
    favoriteMode: FAVORITE_MODE_OPTIONS[0],
  };
}

export function saveOwnProfilePreferences(
  uid: string | null | undefined,
  prefs: OwnProfilePreferences,
): OwnProfilePreferences {
  const clean: OwnProfilePreferences = {
    bio: prefs.bio.trim().slice(0, 160),
    favoriteMode: (prefs.favoriteMode.trim() || FAVORITE_MODE_OPTIONS[0]).slice(0, 40),
  };
  const key = `${OWN_PREFS_PREFIX}${uid || 'guest'}`;
  try {
    window.localStorage.setItem(key, JSON.stringify(clean));
  } catch {
    // ignore storage errors
  }
  return clean;
}

export function isDemoUid(_uid: string): boolean {
  void _uid;
  return false;
}

function toTimestampMs(val: unknown): number {
  const ts = val as Timestamp | undefined;
  return ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now();
}

function fromPublicDoc(raw: Record<string, unknown>): PublicPlayerProfile {
  const wins = Number(raw.wins ?? 0);
  const bestScore = Number(raw.bestScore ?? 0);
  const totalScore = Number(raw.totalScore ?? 0);
  const matchesPlayed = Number(raw.matchesPlayed ?? 0);
  const displayName = String(raw.displayName ?? 'Player');
  return {
    uid: String(raw.uid ?? ''),
    displayName,
    displayNameLower: String(raw.displayNameLower ?? displayName.toLowerCase()),
    avatarId: isValidAvatarId(String(raw.avatarId ?? '')) ? String(raw.avatarId) : DEFAULT_AVATAR_ID,
    bio: String(raw.bio ?? ''),
    favoriteMode: String(raw.favoriteMode ?? FAVORITE_MODE_OPTIONS[0]),
    rankLabel: deriveRankLabel(wins, bestScore, matchesPlayed, totalScore),
    bestScore,
    totalScore,
    matchesPlayed,
    wins,
    onlineStatus: 'online',
    isDemo: false,
  };
}

export async function syncMyPublicProfile(params: {
  profile: UserProfileDoc;
  bio: string;
  favoriteMode: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.uid !== params.profile.uid) return;

  const path = `publicProfiles/${user.uid}`;
  const displayName = clampDisplayName(params.profile.displayName);
  const displayNameLower = displayName.toLowerCase();
  const avatarId = isValidAvatarId(params.profile.avatarId)
    ? params.profile.avatarId
    : DEFAULT_AVATAR_ID;
  const bio = params.bio.trim().slice(0, 160);
  const favoriteMode = (params.favoriteMode.trim() || FAVORITE_MODE_OPTIONS[0]).slice(0, 40);
  const rawMatches = Math.min(1_000_000, Math.max(0, Math.floor(params.profile.matchesPlayed)));
  const rawWins = Math.min(rawMatches, Math.max(0, Math.floor(params.profile.wins)));
  const rawBest = Math.min(10_000_000, Math.max(0, Math.floor(params.profile.bestScore)));
  const rawTotal = Math.min(100_000_000, Math.max(0, Math.floor(params.profile.totalScore)));

  let snap;
  try {
    snap = await getDoc(doc(db, 'publicProfiles', user.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) {
    try {
      await setDoc(doc(db, 'publicProfiles', user.uid), {
        uid: user.uid,
        displayName,
        displayNameLower,
        avatarId,
        bio,
        favoriteMode,
        bestScore: rawBest,
        totalScore: rawTotal,
        matchesPlayed: rawMatches,
        wins: rawWins,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    return;
  }

  const prev = snap.data() as Record<string, unknown>;
  const matchesPlayed = Math.min(
    1_000_000,
    Math.max(rawMatches, Math.floor(Number(prev.matchesPlayed ?? 0)) || 0),
  );
  const wins = Math.min(
    matchesPlayed,
    Math.max(rawWins, Math.floor(Number(prev.wins ?? 0)) || 0),
  );
  const bestScore = Math.min(
    10_000_000,
    Math.max(rawBest, Math.floor(Number(prev.bestScore ?? 0)) || 0),
  );
  const totalScore = Math.min(
    100_000_000,
    Math.max(rawTotal, Math.floor(Number(prev.totalScore ?? 0)) || 0),
  );

  const patch: Record<string, unknown> = {};
  if (prev.displayName !== displayName) patch.displayName = displayName;
  if (prev.displayNameLower !== displayNameLower) patch.displayNameLower = displayNameLower;
  if (prev.avatarId !== avatarId) patch.avatarId = avatarId;
  if (prev.bio !== bio) patch.bio = bio;
  if (prev.favoriteMode !== favoriteMode) patch.favoriteMode = favoriteMode;
  if (Number(prev.bestScore ?? 0) !== bestScore) patch.bestScore = bestScore;
  if (Number(prev.totalScore ?? 0) !== totalScore) patch.totalScore = totalScore;
  if (Number(prev.matchesPlayed ?? 0) !== matchesPlayed) patch.matchesPlayed = matchesPlayed;
  if (Number(prev.wins ?? 0) !== wins) patch.wins = wins;

  if (Object.keys(patch).length === 0) return;

  patch.updatedAt = serverTimestamp();

  try {
    await updateDoc(doc(db, 'publicProfiles', user.uid), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function searchPlayersByUsername(
  rawQuery: string,
  myUid: string | null,
): Promise<PublicPlayerProfile[]> {
  const clean = rawQuery.trim().toLowerCase();
  const user = auth.currentUser;
  if (!user || clean.length < 1) {
    return [];
  }

  try {
    const base = collection(db, 'publicProfiles');
    const q = query(
      base,
      where('isPublic', '==', true),
      where('displayNameLower', '>=', clean),
      where('displayNameLower', '<=', `${clean}\uf8ff`),
      limit(15),
    );

    const snap = await getDocs(q);
    return snap.docs
      .map((d) => fromPublicDoc(d.data() as Record<string, unknown>))
      .filter((p) => p.uid && p.uid !== myUid);
  } catch (error) {
    console.warn('Public profile directory search unavailable:', error);
    return [];
  }
}

export async function syncMyPublicFriendLinks(
  myUid: string | null,
  friends: readonly FriendItem[],
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !myUid || user.uid !== myUid) return;
  try {
    const existingSnap = await getDocs(
      query(
        collection(db, 'publicProfiles', user.uid, 'friends'),
        where('ownerUid', '==', user.uid),
        limit(100),
      ),
    );
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const currentIds = new Set(friends.map((f) => f.uid).filter((id) => id && id !== user.uid));
    const batch = writeBatch(db);
    let dirty = false;
    for (const fid of currentIds) {
      if (!existingIds.has(fid)) {
        batch.set(doc(db, 'publicProfiles', user.uid, 'friends', fid), {
          ownerUid: user.uid,
          friendUid: fid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        dirty = true;
      }
    }
    for (const eid of existingIds) {
      if (!currentIds.has(eid)) {
        batch.delete(doc(db, 'publicProfiles', user.uid, 'friends', eid));
        dirty = true;
      }
    }
    if (dirty) await batch.commit();
  } catch {
    // Non-fatal mirror sync failure
  }
}

export async function fetchMutualFriends(
  targetUid: string,
  myFriends: readonly FriendItem[],
): Promise<FriendItem[]> {
  const user = auth.currentUser;
  if (!user || !targetUid || targetUid === user.uid || myFriends.length === 0) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'publicProfiles', targetUid, 'friends'),
        where('ownerUid', '==', targetUid),
        limit(100),
      ),
    );
    const targetFriendIds = new Set(snap.docs.map((d) => d.id));
    return myFriends.filter((f) => targetFriendIds.has(f.uid));
  } catch {
    return [];
  }
}

export async function fetchPublicProfile(params: {
  uid?: string | null;
  nickname: string;
}): Promise<PublicPlayerProfile | null> {
  const user = auth.currentUser;
  if (!user) return null;

  if (params.uid) {
    try {
      const snap = await getDoc(doc(db, 'publicProfiles', params.uid));
      if (snap.exists()) {
        return fromPublicDoc(snap.data() as Record<string, unknown>);
      }
    } catch {
      // fall through to username lookup
    }
  }

  const lower = params.nickname.trim().toLowerCase();
  if (lower.length >= 2) {
    try {
      const q = query(
        collection(db, 'publicProfiles'),
        where('isPublic', '==', true),
        where('displayNameLower', '==', lower),
        limit(1),
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        return fromPublicDoc(snap.docs[0].data() as Record<string, unknown>);
      }
    } catch {
      return null;
    }
  }

  return null;
}

export async function loadSocialState(uid: string | null): Promise<SocialState> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !uid) {
    return {
      friends: [],
      incomingRequests: [],
      outgoingRequests: [],
      incomingInvites: [],
      sentInvites: [],
    };
  }

  try {
    const [reqInSnap, reqOutSnap, frASnap, frBSnap, invInSnap, invOutSnap] = await Promise.all([
      getDocs(query(collection(db, 'friendRequests'), where('toUid', '==', uid), limit(30))),
      getDocs(query(collection(db, 'friendRequests'), where('fromUid', '==', uid), limit(30))),
      getDocs(query(collection(db, 'friendships'), where('userA', '==', uid), limit(50))),
      getDocs(query(collection(db, 'friendships'), where('userB', '==', uid), limit(50))),
      getDocs(query(collection(db, 'lobbyInvites'), where('toUid', '==', uid), limit(25))),
      getDocs(query(collection(db, 'lobbyInvites'), where('fromUid', '==', uid), limit(25))),
    ]);

    const toReq = (id: string, raw: Record<string, unknown>): FriendRequestItem => ({
      id,
      fromUid: String(raw.fromUid ?? ''),
      fromName: String(raw.fromName ?? 'Player'),
      fromAvatarId: String(raw.fromAvatarId ?? DEFAULT_AVATAR_ID),
      toUid: String(raw.toUid ?? ''),
      toName: String(raw.toName ?? 'Player'),
      toAvatarId: String(raw.toAvatarId ?? DEFAULT_AVATAR_ID),
      status: (raw.status as FriendRequestItem['status']) ?? 'pending',
      createdAtMs: toTimestampMs(raw.createdAt),
    });

    const toInvite = (id: string, raw: Record<string, unknown>): LobbyInviteItem => ({
      id,
      fromUid: String(raw.fromUid ?? ''),
      fromName: String(raw.fromName ?? 'Player'),
      fromAvatarId: String(raw.fromAvatarId ?? DEFAULT_AVATAR_ID),
      toUid: String(raw.toUid ?? ''),
      roomCode: String(raw.roomCode ?? ''),
      modeLabel: String(raw.modeLabel ?? 'Private Room'),
      status: (raw.status as LobbyInviteItem['status']) ?? 'pending',
      createdAtMs: toTimestampMs(raw.createdAt),
    });

    const realFriendEntries: Array<{
      friendshipId: string;
      otherUid: string;
      otherName: string;
      otherAvatarId: string;
    }> = [];

    for (const d of frASnap.docs) {
      const raw = d.data() as Record<string, unknown>;
      realFriendEntries.push({
        friendshipId: d.id,
        otherUid: String(raw.userB ?? ''),
        otherName: String(raw.userBName ?? 'Player'),
        otherAvatarId: String(raw.userBAvatarId ?? DEFAULT_AVATAR_ID),
      });
    }
    for (const d of frBSnap.docs) {
      const raw = d.data() as Record<string, unknown>;
      realFriendEntries.push({
        friendshipId: d.id,
        otherUid: String(raw.userA ?? ''),
        otherName: String(raw.userAName ?? 'Player'),
        otherAvatarId: String(raw.userAAvatarId ?? DEFAULT_AVATAR_ID),
      });
    }

    const hydratedFriends = await Promise.all(
      realFriendEntries.map(async (entry): Promise<FriendItem> => {
        const pub = await fetchPublicProfile({
          uid: entry.otherUid,
          nickname: entry.otherName,
        });
        return {
          friendshipId: entry.friendshipId,
          uid: entry.otherUid,
          displayName: pub?.displayName ?? entry.otherName,
          avatarId: pub?.avatarId ?? entry.otherAvatarId,
          bio: pub?.bio ?? '',
          favoriteMode: pub?.favoriteMode ?? FAVORITE_MODE_OPTIONS[0],
          bestScore: pub?.bestScore ?? 0,
          matchesPlayed: pub?.matchesPlayed ?? 0,
          wins: pub?.wins ?? 0,
          onlineStatus: 'online',
        };
      }),
    );

    const incomingRequests = reqInSnap.docs
      .map((d) => toReq(d.id, d.data() as Record<string, unknown>))
      .filter((r) => r.status === 'pending')
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const outgoingRequests = reqOutSnap.docs
      .map((d) => toReq(d.id, d.data() as Record<string, unknown>))
      .filter((r) => r.status === 'pending')
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const incomingInvites = invInSnap.docs
      .map((d) => toInvite(d.id, d.data() as Record<string, unknown>))
      .filter((inv) => inv.status === 'pending')
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const sentInvites = invOutSnap.docs
      .map((d) => toInvite(d.id, d.data() as Record<string, unknown>))
      .filter((inv) => inv.status === 'pending')
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    void syncMyPublicFriendLinks(user.uid, hydratedFriends);

    return {
      friends: hydratedFriends,
      incomingRequests,
      outgoingRequests,
      incomingInvites,
      sentInvites,
    };
  } catch (error) {
    console.warn('Could not load Firestore social collections:', error);
    return {
      friends: [],
      incomingRequests: [],
      outgoingRequests: [],
      incomingInvites: [],
      sentInvites: [],
    };
  }
}

export function subscribeIncomingLobbyInvites(
  uid: string | null,
  verified: boolean,
  onChange: (invites: LobbyInviteItem[]) => void,
): () => void {
  if (!uid || !verified) {
    onChange([]);
    return () => {};
  }

  const q = query(
    collection(db, 'lobbyInvites'),
    where('toUid', '==', uid),
    limit(20),
  );

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            fromUid: String(raw.fromUid ?? ''),
            fromName: String(raw.fromName ?? 'Player'),
            fromAvatarId: String(raw.fromAvatarId ?? DEFAULT_AVATAR_ID),
            toUid: String(raw.toUid ?? ''),
            roomCode: String(raw.roomCode ?? ''),
            modeLabel: String(raw.modeLabel ?? 'Private Room'),
            status: (raw.status as LobbyInviteItem['status']) ?? 'pending',
            createdAtMs: toTimestampMs(raw.createdAt),
          } satisfies LobbyInviteItem;
        })
        .filter((inv) => inv.status === 'pending')
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onChange(items);
    },
    () => {
      onChange([]);
    },
  );
}

export async function sendFriendRequest(params: {
  myUid: string | null;
  myName: string;
  myAvatarId: string;
  target: PublicPlayerProfile;
}): Promise<FriendRequestItem> {
  const cleanMyName = clampDisplayName(params.myName, 'Player');
  const safeAvatar = isValidAvatarId(params.myAvatarId) ? params.myAvatarId : DEFAULT_AVATAR_ID;

  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.uid !== params.myUid) {
    throw new Error('Sign in with a verified email account to add live players.');
  }

  const requestId = `fr_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const path = `friendRequests/${requestId}`;
  try {
    await setDoc(doc(db, 'friendRequests', requestId), {
      fromUid: user.uid,
      fromName: cleanMyName,
      fromAvatarId: safeAvatar,
      toUid: params.target.uid,
      toName: clampDisplayName(params.target.displayName),
      toAvatarId: isValidAvatarId(params.target.avatarId)
        ? params.target.avatarId
        : DEFAULT_AVATAR_ID,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: requestId,
      fromUid: user.uid,
      fromName: cleanMyName,
      fromAvatarId: safeAvatar,
      toUid: params.target.uid,
      toName: params.target.displayName,
      toAvatarId: params.target.avatarId,
      status: 'pending',
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function acceptFriendRequest(params: {
  myUid: string | null;
  myName: string;
  myAvatarId: string;
  request: FriendRequestItem;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.uid !== params.myUid) {
    throw new Error('Verify your account to accept friend requests.');
  }

  const uidA = params.request.fromUid < user.uid ? params.request.fromUid : user.uid;
  const uidB = params.request.fromUid < user.uid ? user.uid : params.request.fromUid;
  const pairId = `${uidA}__${uidB}`;
  const cleanMyName = clampDisplayName(params.myName, 'Player');
  const safeAvatar = isValidAvatarId(params.myAvatarId) ? params.myAvatarId : DEFAULT_AVATAR_ID;
  const isUserA = uidA === user.uid;

  const batch = writeBatch(db);
  batch.update(doc(db, 'friendRequests', params.request.id), {
    status: 'accepted',
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'friendships', pairId), {
    userA: uidA,
    userB: uidB,
    userAName: isUserA ? cleanMyName : clampDisplayName(params.request.fromName),
    userBName: isUserA ? clampDisplayName(params.request.fromName) : cleanMyName,
    userAAvatarId: isUserA ? safeAvatar : params.request.fromAvatarId,
    userBAvatarId: isUserA ? params.request.fromAvatarId : safeAvatar,
    requestId: params.request.id,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  if (params.request.fromUid && params.request.fromUid !== user.uid) {
    batch.set(doc(db, 'publicProfiles', user.uid, 'friends', params.request.fromUid), {
      ownerUid: user.uid,
      friendUid: params.request.fromUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `friendships/${pairId}`);
  }
}

export async function declineOrCancelFriendRequest(
  _myUid: string | null,
  request: FriendRequestItem,
): Promise<void> {
  void _myUid;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const path = `friendRequests/${request.id}`;
  try {
    if (request.fromUid === user.uid) {
      await deleteDoc(doc(db, 'friendRequests', request.id));
    } else {
      await updateDoc(doc(db, 'friendRequests', request.id), {
        status: 'declined',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeFriend(
  _myUid: string | null,
  friend: FriendItem,
): Promise<void> {
  void _myUid;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const path = `friendships/${friend.friendshipId}`;
  try {
    await deleteDoc(doc(db, 'friendships', friend.friendshipId));
    if (friend.uid && friend.uid !== user.uid) {
      await deleteDoc(doc(db, 'publicProfiles', user.uid, 'friends', friend.uid)).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function sendLobbyInvite(params: {
  myUid: string | null;
  myName: string;
  myAvatarId: string;
  targetUid: string;
  targetName: string;
  roomCode: string;
  modeLabel?: string;
}): Promise<LobbyInviteItem> {
  const cleanRoomCode = params.roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
  const cleanMyName = clampDisplayName(params.myName, 'Player');
  const safeAvatar = isValidAvatarId(params.myAvatarId) ? params.myAvatarId : DEFAULT_AVATAR_ID;
  const modeLabel = (params.modeLabel || 'Private Lobby').slice(0, 48);

  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.uid !== params.myUid) {
    throw new Error('Sign in with a verified email account to send live lobby invites.');
  }

  const inviteId = `li_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const path = `lobbyInvites/${inviteId}`;
  try {
    await setDoc(doc(db, 'lobbyInvites', inviteId), {
      fromUid: user.uid,
      fromName: cleanMyName,
      fromAvatarId: safeAvatar,
      toUid: params.targetUid,
      roomCode: cleanRoomCode,
      modeLabel,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: inviteId,
      fromUid: user.uid,
      fromName: cleanMyName,
      fromAvatarId: safeAvatar,
      toUid: params.targetUid,
      roomCode: cleanRoomCode,
      modeLabel,
      status: 'pending',
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function respondToLobbyInvite(
  invite: LobbyInviteItem,
  action: 'accepted' | 'declined',
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const path = `lobbyInvites/${invite.id}`;
  try {
    await updateDoc(doc(db, 'lobbyInvites', invite.id), {
      status: action,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
