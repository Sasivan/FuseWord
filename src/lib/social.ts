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
  isDemo?: boolean;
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
  isDemo?: boolean;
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
  isDemo?: boolean;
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
const DEMO_SOCIAL_PREFIX = 'fuseword.demoSocial.v1.';

export const FAVORITE_MODE_OPTIONS: readonly string[] = [
  'Blitz · 3+ Ltrs',
  'Classic Survival',
  'Climb Words',
  'Unique Start',
  'Sudden Death',
  'Chill Practice',
];

export const DEMO_PLAYERS: readonly PublicPlayerProfile[] = [
  {
    uid: 'demo_viper',
    displayName: 'Viper',
    displayNameLower: 'viper',
    avatarId: 'adv-03',
    bio: 'Fast finger finisher. Hunting 10-letter chains before the fuse sparks.',
    favoriteMode: 'Blitz · 3+ Ltrs',
    rankLabel: 'Ace',
    bestScore: 1840,
    totalScore: 29450,
    matchesPlayed: 46,
    wins: 31,
    bestWord: 'QUICKSILVER',
    onlineStatus: 'online',
    isDemo: true,
  },
  {
    uid: 'demo_novapulse',
    displayName: 'NovaPulse',
    displayNameLower: 'novapulse',
    avatarId: 'pix-05',
    bio: 'Late-night word sprint regular. Always down for a 4-player custom room.',
    favoriteMode: 'Climb Words',
    rankLabel: 'Striker',
    bestScore: 1420,
    totalScore: 18600,
    matchesPlayed: 34,
    wins: 19,
    bestWord: 'CHRYSANTHEMUM',
    onlineStatus: 'in-lobby',
    isDemo: true,
  },
  {
    uid: 'demo_kairobyte',
    displayName: 'KairoByte',
    displayNameLower: 'kairobyte',
    avatarId: 'bot-04',
    bio: 'Syllable collector focused on rare trigrams and sudden-death duels.',
    favoriteMode: 'Sudden Death',
    rankLabel: 'Grandmaster',
    bestScore: 2310,
    totalScore: 44120,
    matchesPlayed: 68,
    wins: 49,
    bestWord: 'PHOSPHORESCENCE',
    onlineStatus: 'online',
    isDemo: true,
  },
  {
    uid: 'demo_siennaspark',
    displayName: 'SiennaSpark',
    displayNameLower: 'siennaspark',
    avatarId: 'lor-09',
    bio: 'Clean streaks, zero repeats. Love No-Doubles and Unique Start rooms.',
    favoriteMode: 'Unique Start',
    rankLabel: 'Vanguard',
    bestScore: 1290,
    totalScore: 14320,
    matchesPlayed: 29,
    wins: 15,
    bestWord: 'TRANSPARENT',
    onlineStatus: 'online',
    isDemo: true,
  },
  {
    uid: 'demo_cipherrex',
    displayName: 'CipherRex',
    displayNameLower: 'cipherrex',
    avatarId: 'not-07',
    bio: 'Testing tricky prefixes & endings against top ranked bots.',
    favoriteMode: 'Classic Survival',
    rankLabel: 'Tactician',
    bestScore: 1150,
    totalScore: 9840,
    matchesPlayed: 22,
    wins: 11,
    bestWord: 'LABYRINTHINE',
    onlineStatus: 'offline',
    isDemo: true,
  },
  {
    uid: 'demo_echowren',
    displayName: 'EchoWren',
    displayNameLower: 'echowren',
    avatarId: 'thm-07',
    bio: 'Warming up daily in live syllable drills before multiplayer lobbies.',
    favoriteMode: 'Chill Practice',
    rankLabel: 'Challenger',
    bestScore: 940,
    totalScore: 6780,
    matchesPlayed: 18,
    wins: 8,
    bestWord: 'SYNCHRONIZE',
    onlineStatus: 'online',
    isDemo: true,
  },
];

const DEMO_BY_UID = new Map(DEMO_PLAYERS.map((p) => [p.uid, p]));
const DEMO_BY_LOWER = new Map(DEMO_PLAYERS.map((p) => [p.displayNameLower, p]));

export function deriveRankLabel(wins: number, bestScore: number): string {
  if (wins >= 40 || bestScore >= 2000) return 'Grandmaster';
  if (wins >= 25 || bestScore >= 1500) return 'Ace';
  if (wins >= 12 || bestScore >= 1000) return 'Striker';
  if (wins >= 5 || bestScore >= 500) return 'Challenger';
  return 'Contender';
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
    bio: 'Ready to defuse syllables under pressure.',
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

type StoredDemoSocial = {
  seeded: boolean;
  friendUids: string[];
  incomingRequests: FriendRequestItem[];
  outgoingRequests: FriendRequestItem[];
  sentInvites: LobbyInviteItem[];
  declinedInviteIds: string[];
};

function demoStorageKey(uid?: string | null): string {
  return `${DEMO_SOCIAL_PREFIX}${uid || 'guest'}`;
}

function loadDemoSocial(uid?: string | null): StoredDemoSocial {
  const key = demoStorageKey(uid);
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredDemoSocial>;
      if (parsed && parsed.seeded) {
        return {
          seeded: true,
          friendUids: Array.isArray(parsed.friendUids) ? parsed.friendUids : [],
          incomingRequests: Array.isArray(parsed.incomingRequests) ? parsed.incomingRequests : [],
          outgoingRequests: Array.isArray(parsed.outgoingRequests) ? parsed.outgoingRequests : [],
          sentInvites: Array.isArray(parsed.sentInvites) ? parsed.sentInvites : [],
          declinedInviteIds: Array.isArray(parsed.declinedInviteIds) ? parsed.declinedInviteIds : [],
        };
      }
    }
  } catch {
    // ignore corrupted storage
  }

  const now = Date.now();
  const initial: StoredDemoSocial = {
    seeded: true,
    friendUids: ['demo_viper', 'demo_siennaspark'],
    incomingRequests: [
      {
        id: 'demo_req_novapulse',
        fromUid: 'demo_novapulse',
        fromName: 'NovaPulse',
        fromAvatarId: 'pix-05',
        toUid: uid || 'guest',
        toName: 'You',
        toAvatarId: DEFAULT_AVATAR_ID,
        status: 'pending',
        createdAtMs: now - 12 * 60 * 1000,
        isDemo: true,
      },
    ],
    outgoingRequests: [],
    sentInvites: [],
    declinedInviteIds: [],
  };

  saveDemoSocial(uid, initial);
  return initial;
}

function saveDemoSocial(uid: string | null | undefined, state: StoredDemoSocial): void {
  try {
    window.localStorage.setItem(demoStorageKey(uid), JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function isDemoUid(uid: string): boolean {
  return DEMO_BY_UID.has(uid);
}

export function getDemoPlayerByUid(uid: string): PublicPlayerProfile | null {
  return DEMO_BY_UID.get(uid) ?? null;
}

export function getDemoPlayerByName(name: string): PublicPlayerProfile | null {
  return DEMO_BY_LOWER.get(name.trim().toLowerCase()) ?? null;
}

function toTimestampMs(val: unknown): number {
  const ts = val as Timestamp | undefined;
  return ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now();
}

function fromPublicDoc(raw: Record<string, unknown>): PublicPlayerProfile {
  const wins = Number(raw.wins ?? 0);
  const bestScore = Number(raw.bestScore ?? 0);
  const displayName = String(raw.displayName ?? 'Player');
  return {
    uid: String(raw.uid ?? ''),
    displayName,
    displayNameLower: String(raw.displayNameLower ?? displayName.toLowerCase()),
    avatarId: isValidAvatarId(String(raw.avatarId ?? '')) ? String(raw.avatarId) : DEFAULT_AVATAR_ID,
    bio: String(raw.bio ?? ''),
    favoriteMode: String(raw.favoriteMode ?? FAVORITE_MODE_OPTIONS[0]),
    rankLabel: deriveRankLabel(wins, bestScore),
    bestScore,
    totalScore: Number(raw.totalScore ?? 0),
    matchesPlayed: Number(raw.matchesPlayed ?? 0),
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

  try {
    const snap = await getDoc(doc(db, 'publicProfiles', user.uid));
    if (!snap.exists()) {
      await setDoc(doc(db, 'publicProfiles', user.uid), {
        uid: user.uid,
        displayName,
        displayNameLower,
        avatarId,
        bio,
        favoriteMode,
        bestScore: Math.max(0, Math.floor(params.profile.bestScore)),
        totalScore: Math.max(0, Math.floor(params.profile.totalScore)),
        matchesPlayed: Math.max(0, Math.floor(params.profile.matchesPlayed)),
        wins: Math.max(0, Math.floor(params.profile.wins)),
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'publicProfiles', user.uid), {
        displayName,
        displayNameLower,
        avatarId,
        bio,
        favoriteMode,
        bestScore: Math.max(0, Math.floor(params.profile.bestScore)),
        totalScore: Math.max(0, Math.floor(params.profile.totalScore)),
        matchesPlayed: Math.max(0, Math.floor(params.profile.matchesPlayed)),
        wins: Math.max(0, Math.floor(params.profile.wins)),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function searchPlayersByUsername(
  rawQuery: string,
  myUid: string | null,
): Promise<PublicPlayerProfile[]> {
  const clean = rawQuery.trim().toLowerCase();
  const demoMatches = DEMO_PLAYERS.filter(
    (p) =>
      p.uid !== myUid &&
      (clean.length === 0 || p.displayNameLower.includes(clean)),
  );

  const user = auth.currentUser;
  if (!user) {
    return demoMatches;
  }

  try {
    const base = collection(db, 'publicProfiles');
    const q = clean.length >= 1
      ? query(
          base,
          where('isPublic', '==', true),
          where('displayNameLower', '>=', clean),
          where('displayNameLower', '<=', `${clean}\uf8ff`),
          limit(15),
        )
      : query(base, where('isPublic', '==', true), limit(15));

    const snap = await getDocs(q);
    const firestorePlayers = snap.docs
      .map((d) => fromPublicDoc(d.data() as Record<string, unknown>))
      .filter((p) => p.uid && p.uid !== myUid);

    const seen = new Set(firestorePlayers.map((p) => p.displayNameLower));
    return [
      ...firestorePlayers,
      ...demoMatches.filter((p) => !seen.has(p.displayNameLower)),
    ];
  } catch (error) {
    console.warn('Public profile directory search fell back to demo roster:', error);
    return demoMatches;
  }
}

export async function fetchPublicProfile(params: {
  uid?: string | null;
  nickname: string;
}): Promise<PublicPlayerProfile | null> {
  if (params.uid) {
    const demo = getDemoPlayerByUid(params.uid);
    if (demo) return demo;
  }
  const demoByName = getDemoPlayerByName(params.nickname);
  if (demoByName) return demoByName;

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
  const demo = loadDemoSocial(uid);
  const demoFriends: FriendItem[] = demo.friendUids
    .map((id) => getDemoPlayerByUid(id))
    .filter((p): p is PublicPlayerProfile => Boolean(p))
    .map((p) => ({
      friendshipId: `demo__${p.uid}`,
      uid: p.uid,
      displayName: p.displayName,
      avatarId: p.avatarId,
      bio: p.bio,
      favoriteMode: p.favoriteMode,
      bestScore: p.bestScore,
      matchesPlayed: p.matchesPlayed,
      wins: p.wins,
      onlineStatus: p.onlineStatus,
      isDemo: true,
    }));

  const user = auth.currentUser;
  if (!user || !user.emailVerified || !uid) {
    return {
      friends: demoFriends,
      incomingRequests: demo.incomingRequests.filter((r) => r.status === 'pending'),
      outgoingRequests: demo.outgoingRequests.filter((r) => r.status === 'pending'),
      incomingInvites: [],
      sentInvites: demo.sentInvites,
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
          bio: pub?.bio ?? 'Fuseword contender',
          favoriteMode: pub?.favoriteMode ?? FAVORITE_MODE_OPTIONS[0],
          bestScore: pub?.bestScore ?? 0,
          matchesPlayed: pub?.matchesPlayed ?? 0,
          wins: pub?.wins ?? 0,
          onlineStatus: 'online',
          isDemo: false,
        };
      }),
    );

    const incomingRequests = [
      ...reqInSnap.docs
        .map((d) => toReq(d.id, d.data() as Record<string, unknown>))
        .filter((r) => r.status === 'pending'),
      ...demo.incomingRequests.filter((r) => r.status === 'pending'),
    ].sort((a, b) => b.createdAtMs - a.createdAtMs);

    const outgoingRequests = [
      ...reqOutSnap.docs
        .map((d) => toReq(d.id, d.data() as Record<string, unknown>))
        .filter((r) => r.status === 'pending'),
      ...demo.outgoingRequests.filter((r) => r.status === 'pending'),
    ].sort((a, b) => b.createdAtMs - a.createdAtMs);

    const incomingInvites = invInSnap.docs
      .map((d) => toInvite(d.id, d.data() as Record<string, unknown>))
      .filter((inv) => inv.status === 'pending')
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const sentInvites = [
      ...invOutSnap.docs
        .map((d) => toInvite(d.id, d.data() as Record<string, unknown>))
        .filter((inv) => inv.status === 'pending'),
      ...demo.sentInvites,
    ].sort((a, b) => b.createdAtMs - a.createdAtMs);

    return {
      friends: [...hydratedFriends, ...demoFriends],
      incomingRequests,
      outgoingRequests,
      incomingInvites,
      sentInvites,
    };
  } catch (error) {
    console.warn('Could not load Firestore social collections:', error);
    return {
      friends: demoFriends,
      incomingRequests: demo.incomingRequests.filter((r) => r.status === 'pending'),
      outgoingRequests: demo.outgoingRequests.filter((r) => r.status === 'pending'),
      incomingInvites: [],
      sentInvites: demo.sentInvites,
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

  if (params.target.isDemo || isDemoUid(params.target.uid)) {
    const demo = loadDemoSocial(params.myUid);
    if (demo.friendUids.includes(params.target.uid)) {
      throw new Error(`${params.target.displayName} is already your friend.`);
    }
    const existingPending = demo.outgoingRequests.find(
      (r) => r.toUid === params.target.uid && r.status === 'pending',
    );
    if (existingPending) return existingPending;

    const req: FriendRequestItem = {
      id: `demo_req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      fromUid: params.myUid || 'guest',
      fromName: cleanMyName,
      fromAvatarId: safeAvatar,
      toUid: params.target.uid,
      toName: params.target.displayName,
      toAvatarId: params.target.avatarId,
      status: 'pending',
      createdAtMs: Date.now(),
      isDemo: true,
    };
    demo.outgoingRequests = [req, ...demo.outgoingRequests];
    saveDemoSocial(params.myUid, demo);
    return req;
  }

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
  if (params.request.isDemo || isDemoUid(params.request.fromUid)) {
    const demo = loadDemoSocial(params.myUid);
    demo.incomingRequests = demo.incomingRequests.filter((r) => r.id !== params.request.id);
    if (!demo.friendUids.includes(params.request.fromUid)) {
      demo.friendUids = [params.request.fromUid, ...demo.friendUids];
    }
    saveDemoSocial(params.myUid, demo);
    return;
  }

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

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `friendships/${pairId}`);
  }
}

export async function declineOrCancelFriendRequest(
  myUid: string | null,
  request: FriendRequestItem,
): Promise<void> {
  if (request.isDemo || isDemoUid(request.fromUid) || isDemoUid(request.toUid)) {
    const demo = loadDemoSocial(myUid);
    demo.incomingRequests = demo.incomingRequests.filter((r) => r.id !== request.id);
    demo.outgoingRequests = demo.outgoingRequests.filter((r) => r.id !== request.id);
    saveDemoSocial(myUid, demo);
    return;
  }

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

export async function acceptDemoOutgoingDemoSim(
  myUid: string | null,
  targetUid: string,
): Promise<boolean> {
  if (!isDemoUid(targetUid)) return false;
  const demo = loadDemoSocial(myUid);
  const hasOut = demo.outgoingRequests.some((r) => r.toUid === targetUid && r.status === 'pending');
  if (!hasOut) return false;
  demo.outgoingRequests = demo.outgoingRequests.filter((r) => r.toUid !== targetUid);
  if (!demo.friendUids.includes(targetUid)) {
    demo.friendUids = [targetUid, ...demo.friendUids];
  }
  saveDemoSocial(myUid, demo);
  return true;
}

export async function removeFriend(
  myUid: string | null,
  friend: FriendItem,
): Promise<void> {
  if (friend.isDemo || isDemoUid(friend.uid)) {
    const demo = loadDemoSocial(myUid);
    demo.friendUids = demo.friendUids.filter((id) => id !== friend.uid);
    saveDemoSocial(myUid, demo);
    return;
  }

  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const path = `friendships/${friend.friendshipId}`;
  try {
    await deleteDoc(doc(db, 'friendships', friend.friendshipId));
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

  if (isDemoUid(params.targetUid)) {
    const demo = loadDemoSocial(params.myUid);
    const invite: LobbyInviteItem = {
      id: `demo_inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      fromUid: params.myUid || 'guest',
      fromName: cleanMyName,
      fromAvatarId: safeAvatar,
      toUid: params.targetUid,
      roomCode: cleanRoomCode,
      modeLabel,
      status: 'pending',
      createdAtMs: Date.now(),
      isDemo: true,
    };
    demo.sentInvites = [invite, ...demo.sentInvites].slice(0, 10);
    saveDemoSocial(params.myUid, demo);
    return invite;
  }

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
  if (invite.isDemo) return;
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
