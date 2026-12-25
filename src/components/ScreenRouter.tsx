import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { User } from 'firebase/auth';
import type { Socket } from 'socket.io-client';
import {
  PROTOCOL_VERSION,
  type BotTierId,
  type ClientSnapshot,
  type ErrorCode,
  type ServerMessage,
  type SessionHistoryItem,
} from '@fuseword/protocol';
import {
  clearRejoinSession,
  clearStoredSession,
  connectSocket,
  loadJoinedRooms,
  loadRejoinSession,
  loadStoredNickname,
  loadStoredSession,
  onServerMessage,
  rememberJoinedRoom,
  send,
  storeRejoinSession,
  storeSession,
  storeStoredPrefs,
} from '../lib/socket.js';
import {
  CUSTOM_AVATAR_EVENT,
  loadAvatarSourceMode,
  loadCustomAvatarDataUrl,
  loadStoredAvatarId,
  sanitizeAvatarUrl,
  storeAvatarId,
} from '../lib/avatars.js';
import {
  ensureUserProfile,
  isAdminUser,
  recordMatchScore,
  saveUserProfileDetails,
  signOutUser,
  subscribeAdminFeedback,
  subscribeAuth,
  syncGuestMatchesToProfile,
  updateAccountDisplayName,
  type FeedbackDoc,
  type UserProfileDoc,
} from '../lib/firebase.js';
import { claimServerUsername, pickDefaultNickname } from '../lib/usernameCheck.js';
import {
  navigateTo,
  onNativeRouteChange,
  replaceRoute,
  screenForPath,
  usePathRoute,
} from '../lib/router.js';
import {
  getTheme,
  setLightMode,
  setTheme,
  type AppThemeId,
} from '../lib/light-mode.js';
import {
  acceptFriendRequest,
  declineOrCancelFriendRequest,
  loadOwnProfilePreferences,
  loadSocialState,
  respondToLobbyInvite,
  sendLobbyInvite,
  subscribeIncomingLobbyInvites,
  syncMyPublicProfile,
  type FriendRequestItem,
  type LobbyInviteItem,
  type SocialState,
} from '../lib/social.js';
import {
  buildNotificationItems,
  describeSocketError,
  getPushedNotifications,
  loadReadNotificationIds,
  pushNotification,
  saveReadNotificationIds,
  subscribePushedNotifications,
} from '../lib/notifications.js';
import type { UserGameHistoryEntry } from '../lib/cookies.js';
import {
  clearMatchHistoryForUser,
  findMatchArchive,
  loadMatchArchiveFromDb,
  loadMatchHistoryFromDb,
  loadMatchHistoryList,
  markArchivesSyncedToProfile,
  mergeGuestMatchesForSignedInUser,
  recordCompletedMatchArchive,
  type MatchArchiveEntry,
} from '../lib/matchArchive.js';
import { Header } from './Header.js';
import { AuthModal, type AuthModalMode } from './AuthModal.js';
import { SettingsPopup } from './SettingsPopup.js';
import { EditUsernameModal } from './EditUsernameModal.js';
import { PlayerProfileModal, type ProfileModalTarget } from './PlayerProfileModal.js';
import { LobbyScreen } from './LobbyScreen.js';
import { GameScreen, type MatchCompleteReport } from './GameScreen.js';
import { LandingScreen } from './screens/LandingScreen.js';
import { UsernameGateScreen } from './screens/UsernameGateScreen.js';
import { MenuScreen, type MenuIntent } from './screens/MenuScreen.js';
import { MatchmakingScreen } from './screens/MatchmakingScreen.js';

const ProfileScreen = lazy(() =>
  import('./screens/ProfileScreen.js').then((m) => ({ default: m.ProfileScreen })),
);
const HistoryScreen = lazy(() =>
  import('./screens/HistoryScreen.js').then((m) => ({ default: m.HistoryScreen })),
);
const GuideScreen = lazy(() =>
  import('./screens/GuideScreen.js').then((m) => ({ default: m.GuideScreen })),
);

type NavScreen =
  | 'landing'
  | 'username'
  | 'menu'
  | 'matchmaking'
  | 'lobby'
  | 'game';

export function ScreenRouter() {
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [snapshot, setSnapshot] = useState<ClientSnapshot | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [lastError, setLastError] = useState<ErrorCode | null>(null);
  const [lastEvent, setLastEvent] = useState<ServerMessage | null>(null);
  const [sessions, setSessions] = useState<SessionHistoryItem[]>([]);
  const [joinedRoomCodes, setJoinedRoomCodes] = useState<string[]>(() => loadJoinedRooms());
  const route = usePathRoute();
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [inMatchGuardOpen, setInMatchGuardOpen] = useState(false);
  const [editNameOpen, setEditNameOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileInitialSubView, setProfileInitialSubView] = useState<
    'overview' | 'feedback' | 'admin' | undefined
  >(undefined);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('signup');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [replayArchiveId, setReplayArchiveId] = useState<string | null>(null);
  const [loadedReplayArchive, setLoadedReplayArchive] = useState<MatchArchiveEntry | null>(null);
  const [replayReturnTo, setReplayReturnTo] = useState<'history' | 'profile'>('history');
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileDoc | null>(null);
  const [adminFeedbackItems, setAdminFeedbackItems] = useState<FeedbackDoc[]>([]);
  const seenFeedbackIdsRef = useRef<Set<string> | null>(null);
  const [socialState, setSocialState] = useState<SocialState>({
    friends: [],
    incomingRequests: [],
    outgoingRequests: [],
    incomingInvites: [],
    sentInvites: [],
  });
  const [inspectTarget, setInspectTarget] = useState<ProfileModalTarget | null>(null);
  const [readNotifIds, setReadNotifIds] = useState<Set<string>>(() =>
    loadReadNotificationIds(null),
  );
  const [pushedNotifs, setPushedNotifs] = useState(() => getPushedNotifications());
  useEffect(() => subscribePushedNotifications(setPushedNotifs), []);
  const [userGameHistory, setUserGameHistory] = useState<UserGameHistoryEntry[]>(() =>
    loadMatchHistoryList(null),
  );
  const [nickname, setNickname] = useState(() => {
    const saved = loadStoredNickname();
    if (saved.trim().length >= 2) return saved;
    const generated = pickDefaultNickname();
    storeStoredPrefs({ nickname: generated });
    return generated;
  });
  const [avatarId, setAvatarId] = useState(() => loadStoredAvatarId());
  const [avatarRev, setAvatarRev] = useState(0);
  useEffect(() => {
    const onAvatarChange = () => setAvatarRev((n) => n + 1);
    window.addEventListener(CUSTOM_AVATAR_EVENT, onAvatarChange);
    return () => window.removeEventListener(CUSTOM_AVATAR_EVENT, onAvatarChange);
  }, []);
  const [themeId, setThemeId] = useState<AppThemeId>(() => getTheme());
  const lightMode = themeId === 'light';
  const [arenaCenterX, setArenaCenterX] = useState<number | null>(null);
  const [hasStoredSession, setHasStoredSession] = useState(() => loadStoredSession() !== null);
  const [inviteCode] = useState(() => {
    if (typeof window === 'undefined') return '';
    const param = new URLSearchParams(window.location.search).get('room') ?? '';
    return param.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
  });

  const mainRef = useRef<HTMLDivElement>(null);
  const prevNavRef = useRef<NavScreen>('landing');
  const nicknameRef = useRef(nickname);
  const avatarIdRef = useRef(avatarId);
  const authPhotoUrlRef = useRef<string | undefined>(undefined);
  const authUidRef = useRef<string | null>(null);
  const syncingCloudIdsRef = useRef<Set<string>>(new Set());
  const pendingRejoinRef = useRef<string | null>(null);
  const pendingMenuIntentRef = useRef<MenuIntent | null>(null);
  const pendingLobbyInviteRef = useRef<{ targetUid: string; targetName: string } | null>(null);

  useEffect(() => {
    nicknameRef.current = nickname;
  }, [nickname]);

  useEffect(() => {
    avatarIdRef.current = avatarId;
  }, [avatarId]);

  const getSocketAvatarUrl = useCallback((): string | undefined => {
    const mode = loadAvatarSourceMode(authUser?.uid);
    if (mode !== 'google') return undefined;
    return sanitizeAvatarUrl(authUser?.photoURL);
  }, [authUser?.uid, authUser?.photoURL]);

  const activeAvatarUrl = (() => {
    void avatarRev;
    const mode = loadAvatarSourceMode(authUser?.uid);
    if (mode === 'catalog') return null;
    if (mode === 'custom') return loadCustomAvatarDataUrl(authUser?.uid) ?? null;
    return sanitizeAvatarUrl(authUser?.photoURL) ?? null;
  })();

  useEffect(() => {
    authPhotoUrlRef.current = getSocketAvatarUrl();
  }, [getSocketAvatarUrl, avatarRev]);

  useEffect(() => {
    authUidRef.current = authUser?.uid ?? null;
  }, [authUser?.uid]);

  const refreshSocialState = useCallback(async (uidOverride?: string | null) => {
    const uid = uidOverride !== undefined ? uidOverride : authUidRef.current;
    const next = await loadSocialState(uid);
    setSocialState(next);
  }, []);

  const syncProfileForUser = useCallback(
    async (user: User | null) => {
      if (!user) {
        setUserProfile(null);
        setUserGameHistory(loadMatchHistoryList(null));
        setReadNotifIds(loadReadNotificationIds(null));
        await refreshSocialState(null);
        return;
      }

      setReadNotifIds(loadReadNotificationIds(user.uid));

      const { mergedHistory, unsyncedForCloud } = mergeGuestMatchesForSignedInUser(user.uid);
      setUserGameHistory(mergedHistory);

      try {
        const loaded = await ensureUserProfile(
          user,
          nicknameRef.current || user.displayName || 'Player',
          avatarIdRef.current,
        );
        setUserProfile(loaded);
        if (loaded) {
          if (loaded.displayName) {
            setNickname(loaded.displayName);
            storeStoredPrefs({ nickname: loaded.displayName });
            void claimServerUsername(loaded.displayName, nicknameRef.current);
          }
          if (loaded.avatarId) {
            setAvatarId(loaded.avatarId);
            storeAvatarId(loaded.avatarId);
          }
          if (user.emailVerified) {
            const prefs = loadOwnProfilePreferences(user.uid);
            void syncMyPublicProfile({
              profile: loaded,
              bio: prefs.bio,
              favoriteMode: prefs.favoriteMode,
            }).catch(() => {});
          }
        } else if (user.displayName && !nicknameRef.current) {
          setNickname(user.displayName);
          storeStoredPrefs({ nickname: user.displayName });
          void claimServerUsername(user.displayName, nicknameRef.current);
        }

        if (user.emailVerified && unsyncedForCloud.length > 0) {
          const toSync = unsyncedForCloud.filter(
            (entry) => !syncingCloudIdsRef.current.has(entry.id),
          );
          if (toSync.length > 0) {
            for (const entry of toSync) {
              syncingCloudIdsRef.current.add(entry.id);
            }
            const syncedProfile = await syncGuestMatchesToProfile(
              user.uid,
              toSync.map((entry) => ({
                score: entry.summary.score,
                won: entry.summary.won,
              })),
              loaded?.displayName || nicknameRef.current || user.displayName || 'Player',
              loaded?.avatarId || avatarIdRef.current,
            );
            markArchivesSyncedToProfile(toSync.map((entry) => entry.id));
            if (syncedProfile) {
              setUserProfile(syncedProfile);
              const prefs = loadOwnProfilePreferences(user.uid);
              void syncMyPublicProfile({
                profile: syncedProfile,
                bio: prefs.bio,
                favoriteMode: prefs.favoriteMode,
              }).catch(() => {});
            }
          }
        }
        try {
          await loadMatchHistoryFromDb(user.uid);
          setUserGameHistory(loadMatchHistoryList(user.uid));
        } catch (historyError) {
          console.error('Failed to load Firestore match history:', historyError);
        }
      } catch (error) {
        console.error('Failed to sync user profile:', error);
      } finally {
        await refreshSocialState(user.uid);
      }
    },
    [refreshSocialState],
  );

  useEffect(() => {
    void refreshSocialState(null);
    return subscribeAuth((user) => {
      setAuthUser(user);
      void syncProfileForUser(user);
    });
  }, [syncProfileForUser, refreshSocialState]);

  useEffect(() => {
    return subscribeIncomingLobbyInvites(
      authUser?.uid ?? null,
      Boolean(authUser?.emailVerified),
      (incomingInvites) => {
        setSocialState((prev) => ({ ...prev, incomingInvites }));
      },
    );
  }, [authUser?.uid, authUser?.emailVerified]);

  const isAdmin = isAdminUser(authUser);

  useEffect(() => {
    if (!isAdmin) {
      seenFeedbackIdsRef.current = null;
      return;
    }
    return subscribeAdminFeedback((items) => {
      setAdminFeedbackItems(items);
      const prevSeen = seenFeedbackIdsRef.current;
      if (prevSeen === null) {
        seenFeedbackIdsRef.current = new Set(items.map((item) => item.id));
        return;
      }
      for (const item of items) {
        if (!prevSeen.has(item.id) && item.status === 'open') {
          prevSeen.add(item.id);
          const catLabel = item.category.charAt(0).toUpperCase() + item.category.slice(1);
          pushNotification({
            id: `feedback-toast:${item.id}`,
            sender: 'system',
            senderLabel: `Feedback · ${catLabel}`,
            kind: 'admin-feedback',
            tone: item.category === 'bug' ? 'warning' : 'info',
            title: `New feedback from ${item.authorName}`,
            detail:
              item.message.length > 96
                ? `${item.message.slice(0, 96).trimEnd()}…`
                : item.message,
          });
        }
      }
    });
  }, [isAdmin]);

  useEffect(() => {
    if (!replayArchiveId || !authUser) {
      return;
    }
    let cancelled = false;
    void loadMatchArchiveFromDb(authUser.uid, replayArchiveId)
      .then((entry) => {
        if (!cancelled) setLoadedReplayArchive(entry);
      })
      .catch((error) => {
        console.error('Failed to load match replay from Firestore:', error);
      });
    return () => {
      cancelled = true;
    };
  }, [replayArchiveId, authUser]);

  const rawPathScreen: NavScreen =
    route.screen === 'menu' || route.screen === 'username' || route.screen === 'landing'
      ? route.screen
      : 'landing';
  const pathScreen: NavScreen =
    authUser && rawPathScreen === 'username' ? 'menu' : rawPathScreen;

  const isPublicSearching =
    snapshot !== null &&
    snapshot.roomMode === 'public' &&
    (snapshot.phase === 'lobby' || snapshot.phase === 'countdown');

  const effectiveNav: NavScreen =
    snapshot?.phase === 'ended'
      ? 'game'
      : snapshot?.phase === 'running'
        ? 'game'
        : isPublicSearching
          ? 'matchmaking'
          : snapshot
            ? 'lobby'
            : pathScreen;

  useEffect(() => {
    const socket = connectSocket();
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      send(socket, { v: PROTOCOL_VERSION, type: 'list-sessions' });
      if (nicknameRef.current.trim().length >= 2) {
        void claimServerUsername(nicknameRef.current);
      }
      const pendingIntent = pendingMenuIntentRef.current;
      if (pendingIntent) {
        pendingMenuIntentRef.current = null;
        const safeName = nicknameRef.current.trim() || 'Player';
        const curAvatar = avatarIdRef.current;
        const curAvatarUrl = authPhotoUrlRef.current;
        const avatarUrlField = curAvatarUrl ? { avatarUrl: curAvatarUrl } : {};
        switch (pendingIntent.kind) {
          case 'quick-play':
            send(socket, {
              v: PROTOCOL_VERSION,
              type: 'quick-play',
              nickname: safeName,
              avatarId: curAvatar,
              ...avatarUrlField,
            });
            break;
          case 'create':
            send(socket, {
              v: PROTOCOL_VERSION,
              type: 'create-room',
              nickname: safeName,
              avatarId: curAvatar,
              ...avatarUrlField,
            });
            break;
          case 'custom':
            send(socket, {
              v: PROTOCOL_VERSION,
              type: 'create-room',
              nickname: safeName,
              soloDefault: true,
              avatarId: curAvatar,
              ...avatarUrlField,
            });
            break;
          case 'join':
            send(socket, {
              v: PROTOCOL_VERSION,
              type: 'join-room',
              roomCode: pendingIntent.roomCode.trim().toUpperCase(),
              nickname: safeName,
              avatarId: curAvatar,
              ...avatarUrlField,
            });
            break;
        }
        return;
      }
      const stored = loadStoredSession();
      if (stored) {
        setMyPlayerId(stored.playerId);
        send(socket, {
          v: PROTOCOL_VERSION,
          type: 'resume-room',
          roomCode: stored.roomCode,
          playerId: stored.playerId,
          resumeToken: stored.resumeToken,
        });
      }
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    onServerMessage(socket, (message: ServerMessage) => {
      switch (message.type) {
        case 'welcome': {
          pendingRejoinRef.current = null;
          const sessionPayload = {
            roomCode: message.roomCode,
            playerId: message.playerId,
            resumeToken: message.resumeToken,
          };
          setMyPlayerId(message.playerId);
          storeSession(sessionPayload);
          storeRejoinSession(sessionPayload);
          storeStoredPrefs({ roomCode: message.roomCode });
          setJoinedRoomCodes(rememberJoinedRoom(message.roomCode));
          setHasStoredSession(true);
          setLastError(null);
          setLastEvent(null);
          const pendingInvite = pendingLobbyInviteRef.current;
          if (pendingInvite) {
            pendingLobbyInviteRef.current = null;
            setProfileOpen(false);
            setInspectTarget(null);
            void sendLobbyInvite({
              myUid: authUidRef.current,
              myName: nicknameRef.current || 'Player',
              myAvatarId: avatarIdRef.current,
              targetUid: pendingInvite.targetUid,
              targetName: pendingInvite.targetName,
              roomCode: message.roomCode,
              modeLabel: 'Private Lobby',
            }).then(() => refreshSocialState());
          }
          break;
        }
        case 'room-state':
          setSnapshot(message.snapshot);
          break;
        case 'session-history':
          setSessions(message.sessions);
          for (const item of message.sessions) {
            if (item.status === 'over') {
              clearRejoinSession(item.roomCode);
            }
          }
          break;
        case 'error': {
          if (message.code === 'resume-failed') {
            clearStoredSession();
            setMyPlayerId(null);
            setHasStoredSession(false);
            const fallbackRoom = pendingRejoinRef.current;
            if (fallbackRoom) {
              pendingRejoinRef.current = null;
              clearRejoinSession(fallbackRoom);
              const safeName = nicknameRef.current.trim() || 'Player';
              const curAvatarUrl = authPhotoUrlRef.current;
              send(socket, {
                v: PROTOCOL_VERSION,
                type: 'join-room',
                roomCode: fallbackRoom,
                nickname: safeName,
                avatarId: avatarIdRef.current,
                ...(curAvatarUrl ? { avatarUrl: curAvatarUrl } : {}),
              });
              break;
            }
          }
          pendingRejoinRef.current = null;
          setLastError(message.code);
          {
            const desc = describeSocketError(message.code);
            pushNotification({
              sender: 'system',
              senderLabel: 'System',
              kind: 'error',
              tone: 'error',
              title: desc.title,
              detail: desc.detail,
            });
          }
          break;
        }
        case 'word-accepted':
        case 'word-rejected':
        case 'explosion':
        case 'word-passed':
        case 'player-presence':
        case 'choose-target':
          setLastEvent(message);
          break;
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [refreshSocialState]);

  useEffect(() => {
    function onUnload() {
      if (snapshot) {
        const socket = socketRef.current;
        if (socket) {
          socket.emit('message', {
            v: PROTOCOL_VERSION,
            type: 'leave-room',
          });
          socket.disconnect();
        }
        clearStoredSession();
      }
    }
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('pagehide', onUnload);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('pagehide', onUnload);
    };
  }, [snapshot]);

  useEffect(() => {
    if (snapshot && !guideOpen && !historyOpen && !profileOpen && !replayArchiveId) {
      replaceRoute(effectiveNav);
    }
  }, [effectiveNav, snapshot, guideOpen, historyOpen, profileOpen, replayArchiveId]);

  useEffect(() => {
    if (!snapshot) return;
    return onNativeRouteChange(() => {
      const screen = screenForPath(window.location.pathname);
      const awayFromRoom =
        screen === null ||
        screen === 'landing' ||
        screen === 'username' ||
        screen === 'menu';
      if (awayFromRoom) setConfirmLeaveOpen(true);
    });
  }, [snapshot]);

  function cancelLeaveRoom() {
    setConfirmLeaveOpen(false);
    navigateTo(effectiveNav);
  }

  useEffect(() => {
    if (!confirmLeaveOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setConfirmLeaveOpen(false);
        navigateTo(effectiveNav);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmLeaveOpen, effectiveNav]);

  function confirmLeaveRoom() {
    setConfirmLeaveOpen(false);
    handleLeaveRoom();
    navigateTo('landing');
  }

  useEffect(() => {
    if (effectiveNav === prevNavRef.current) return;
    prevNavRef.current = effectiveNav;
    const heading = mainRef.current?.querySelector<HTMLElement>(
      'main h1, main h2, main [tabindex="-1"]',
    );
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }, [effectiveNav]);

  function emit(message: Parameters<typeof send>[1]) {
    const socket = socketRef.current;
    if (!socket) return;
    setLastError(null);
    send(socket, message);
  }

  function handleSelectTheme(nextTheme: AppThemeId) {
    setThemeId(nextTheme);
    setTheme(nextTheme);
  }

  function handleToggleTheme() {
    setLightMode(!lightMode);
    setThemeId(getTheme());
  }

  function handleSelectAvatar(nextAvatarId: string) {
    setAvatarId(nextAvatarId);
    storeAvatarId(nextAvatarId);
    if (snapshot && snapshot.phase !== 'running') {
      const curAvatarUrl = getSocketAvatarUrl();
      emit({
        v: PROTOCOL_VERSION,
        type: 'update-nickname',
        nickname: nicknameRef.current || 'Player',
        avatarId: nextAvatarId,
        ...(curAvatarUrl ? { avatarUrl: curAvatarUrl } : {}),
      });
    }
    if (authUser && authUser.emailVerified) {
      void saveUserProfileDetails(authUser.uid, {
        displayName: nickname || authUser.displayName || 'Player',
        avatarId: nextAvatarId,
      })
        .then(() => {
          setUserProfile((prev) => (prev ? { ...prev, avatarId: nextAvatarId } : prev));
        })
        .catch((error) => {
          console.error('Failed to save avatar selection:', error);
        });
    }
  }

  function handleNicknameUpdated(nextNickname: string, nextAvatarId?: string) {
    setNickname(nextNickname);
    storeStoredPrefs({ nickname: nextNickname });
    if (nextAvatarId) {
      setAvatarId(nextAvatarId);
      storeAvatarId(nextAvatarId);
    }
    if (snapshot && snapshot.phase !== 'running') {
      const curAvatarUrl = getSocketAvatarUrl();
      emit({
        v: PROTOCOL_VERSION,
        type: 'update-nickname',
        nickname: nextNickname,
        ...(nextAvatarId ? { avatarId: nextAvatarId } : {}),
        ...(curAvatarUrl ? { avatarUrl: curAvatarUrl } : {}),
      });
    }
  }

  async function handleSaveIdentityModal(nextNickname: string, nextAvatarId: string) {
    handleNicknameUpdated(nextNickname, nextAvatarId);
    if (authUser) {
      await updateAccountDisplayName(authUser, nextNickname, nextAvatarId);
      await syncProfileForUser(authUser);
    }
  }

  const saveArchiveReport = useCallback(
    (result: MatchCompleteReport, syncCloud: boolean) => {
      const s = result.snapshot;
      const settings = s.settings;
      const ruleParts: string[] = [];
      if (settings.fuseSpeed !== 'standard') ruleParts.push(`${settings.fuseSpeed} fuse`);
      if (settings.minWordLength > 3) ruleParts.push(`${settings.minWordLength}+ letters`);
      if (settings.wordLengthMode && settings.wordLengthMode !== 'fixed') {
        ruleParts.push(settings.wordLengthMode);
      }
      if (settings.difficulty && settings.difficulty !== 'standard') {
        ruleParts.push(`${settings.difficulty} diff`);
      }
      if (settings.syllableDifficulty !== 'standard') {
        ruleParts.push(`${settings.syllableDifficulty} syl`);
      }
      if (settings.wordConstraint !== 'none') ruleParts.push(settings.wordConstraint);
      if (settings.lifeRegainMode && settings.lifeRegainMode !== 'off') {
        ruleParts.push('life-regain');
      }
      if (settings.wrongWordPenalty && settings.wrongWordPenalty !== 'retry') {
        ruleParts.push(settings.wrongWordPenalty);
      }

      const orderedStandings = [...s.players]
        .sort((a, b) => {
          const aAlive = a.lives > 0 ? 1 : 0;
          const bAlive = b.lives > 0 ? 1 : 0;
          if (aAlive !== bAlive) return bAlive - aAlive;
          if (b.score !== a.score) return b.score - a.score;
          return b.lives - a.lives;
        })
        .map((p) => ({
          name: p.nickname,
          score: p.score,
          lives: Math.max(0, p.lives),
          isBot: p.isBot,
          ...(p.isBot && p.botGradeLabel ? { botLabel: p.botGradeLabel } : {}),
        }));

      const entryId = result.archiveId || `${s.roomCode}-${Date.now()}`;
      const { history } = recordCompletedMatchArchive({
        summary: {
          id: entryId,
          roomCode: s.roomCode,
          roomMode: s.roomMode,
          playedAt: Date.now(),
          durationSec: result.durationSec,
          score: result.score,
          won: result.won,
          rank: result.rank,
          totalPlayers: result.totalPlayers,
          botCount: result.botCount,
          livesLeft: result.livesLeft,
          rounds: result.rounds,
          wordsPlayed: result.wordsPlayed,
          ...(result.inProgress ? { inProgress: true } : {}),
          ...(result.bestWord ? { bestWord: result.bestWord } : {}),
          ...(result.bestWordPts !== undefined ? { bestWordPts: result.bestWordPts } : {}),
          ...(result.winnerName ? { winnerName: result.winnerName } : {}),
          constraints: ruleParts.length > 0 ? ruleParts.join(' · ') : 'Classic',
          standings: orderedStandings,
        },
        snapshot: s,
        wordLog: result.wordLog,
        myPlayerId,
        uid: authUser?.uid ?? null,
        syncedToProfile: false,
      });
      setUserGameHistory(history);

      if (!syncCloud || result.inProgress || !authUser || !authUser.emailVerified) return;
      if (syncingCloudIdsRef.current.has(entryId)) return;
      syncingCloudIdsRef.current.add(entryId);
      void recordMatchScore(authUser.uid, {
        score: result.score,
        won: result.won,
        fallbackName: nicknameRef.current || authUser.displayName || 'Player',
        fallbackAvatarId: avatarIdRef.current,
      })
        .then((updated) => {
          markArchivesSyncedToProfile([entryId]);
          if (updated) {
            setUserProfile(updated);
            const prefs = loadOwnProfilePreferences(authUser.uid);
            void syncMyPublicProfile({
              profile: updated,
              bio: prefs.bio,
              favoriteMode: prefs.favoriteMode,
            }).catch(() => {});
          }
        })
        .catch((error) => {
          syncingCloudIdsRef.current.delete(entryId);
          console.error('Failed to record match score:', error);
        });
    },
    [authUser, myPlayerId],
  );

  const handleMatchSnapshotUpdate = useCallback(
    (result: MatchCompleteReport) => {
      saveArchiveReport(result, false);
    },
    [saveArchiveReport],
  );

  const handleMatchComplete = useCallback(
    (result: MatchCompleteReport) => {
      saveArchiveReport(result, true);
    },
    [saveArchiveReport],
  );

  function handleLeaveRoom() {
    setGuideOpen(false);
    setHistoryOpen(false);
    setReplayArchiveId(null);
    if (snapshot?.roomCode) {
      clearRejoinSession(snapshot.roomCode);
    }
    emit({ v: PROTOCOL_VERSION, type: 'leave-room' });
    clearStoredSession();
    setHasStoredSession(false);
    setLastEvent(null);
    setSnapshot(null);
    setMyPlayerId(null);
    navigateTo('menu');
  }

  function handleLeaveMatch() {
    setGuideOpen(false);
    setProfileOpen(false);
    setHistoryOpen(false);
    setInMatchGuardOpen(false);
    setReplayArchiveId(null);
    const isCurrentHost = Boolean(
      snapshot && myPlayerId && snapshot.players.find((p) => p.id === myPlayerId)?.isHost,
    );
    if (isCurrentHost) {
      emit({ v: PROTOCOL_VERSION, type: 'return-to-lobby' });
      return;
    }
    if (snapshot?.roomCode) {
      clearRejoinSession(snapshot.roomCode);
    }
    emit({ v: PROTOCOL_VERSION, type: 'leave-match' });
    clearStoredSession();
    setHasStoredSession(false);
    setLastEvent(null);
    setSnapshot(null);
    setMyPlayerId(null);
    navigateTo('menu');
  }

  function handleRejoinSession(targetRoomCode: string) {
    const safeName = nickname.trim() || 'Player';
    const normalized = targetRoomCode.trim().toUpperCase();
    setGuideOpen(false);
    setHistoryOpen(false);
    setProfileOpen(false);
    setReplayArchiveId(null);
    if (snapshot && snapshot.roomCode === normalized) {
      return;
    }
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      pendingMenuIntentRef.current = { kind: 'join', roomCode: normalized };
      socket?.connect();
      return;
    }
    if (snapshot) {
      if (snapshot.roomCode) {
        clearRejoinSession(snapshot.roomCode);
      }
      emit({ v: PROTOCOL_VERSION, type: 'leave-room' });
      clearStoredSession();
      setHasStoredSession(false);
      setLastEvent(null);
      setSnapshot(null);
      setMyPlayerId(null);
    }
    storeStoredPrefs({ roomCode: normalized });
    const rejoinCreds = loadRejoinSession(normalized);
    if (rejoinCreds) {
      pendingRejoinRef.current = normalized;
      setMyPlayerId(rejoinCreds.playerId);
      storeSession(rejoinCreds);
      emit({
        v: PROTOCOL_VERSION,
        type: 'resume-room',
        roomCode: rejoinCreds.roomCode,
        playerId: rejoinCreds.playerId,
        resumeToken: rejoinCreds.resumeToken,
      });
      return;
    }
    pendingRejoinRef.current = null;
    const myAvatarUrl = getSocketAvatarUrl();
    emit({
      v: PROTOCOL_VERSION,
      type: 'join-room',
      roomCode: normalized,
      nickname: safeName,
      avatarId,
      ...(myAvatarUrl ? { avatarUrl: myAvatarUrl } : {}),
    });
  }

  function handleMenuChoose(intent: MenuIntent) {
    const safeName = nickname.trim() || 'Player';
    setGuideOpen(false);
    setHistoryOpen(false);
    setProfileOpen(false);
    setReplayArchiveId(null);
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      pendingMenuIntentRef.current = intent;
      socket?.connect();
      return;
    }
    pendingMenuIntentRef.current = null;
    const myAvatarUrl = getSocketAvatarUrl();
    const avatarUrlField = myAvatarUrl ? { avatarUrl: myAvatarUrl } : {};
    switch (intent.kind) {
      case 'quick-play':
        emit({
          v: PROTOCOL_VERSION,
          type: 'quick-play',
          nickname: safeName,
          avatarId,
          ...avatarUrlField,
        });
        break;
      case 'create':
        emit({
          v: PROTOCOL_VERSION,
          type: 'create-room',
          nickname: safeName,
          avatarId,
          ...avatarUrlField,
        });
        break;
      case 'join':
        handleRejoinSession(intent.roomCode);
        break;
      case 'custom':
        emit({
          v: PROTOCOL_VERSION,
          type: 'create-room',
          nickname: safeName,
          soloDefault: true,
          avatarId,
          ...avatarUrlField,
        });
        break;
    }
  }

  function openAuthModal(mode: AuthModalMode = 'signup') {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }

  async function handleInviteToLobby(targetUid: string, targetName: string) {
    if (!authUser) {
      openAuthModal('signup');
      return;
    }
    if (snapshot?.roomCode) {
      try {
        await sendLobbyInvite({
          myUid: authUser.uid,
          myName: nickname || authUser.displayName || 'Player',
          myAvatarId: avatarId,
          targetUid,
          targetName,
          roomCode: snapshot.roomCode,
          modeLabel: snapshot.roomMode === 'public' ? 'Random Room' : 'Private Lobby',
        });
        pushNotification({
          sender: 'friends',
          senderLabel: targetName || 'Friends',
          kind: 'message',
          tone: 'success',
          title: `Invite sent to ${targetName}`,
          detail: `Room #${snapshot.roomCode}`,
        });
        await refreshSocialState();
      } catch (err) {
        pushNotification({
          sender: 'friends',
          senderLabel: 'Friends',
          kind: 'error',
          tone: 'error',
          title: 'Could not send invite',
          detail: err instanceof Error ? err.message : 'Please try again.',
        });
      }
      return;
    }

    pendingLobbyInviteRef.current = { targetUid, targetName };
    const safeName = nickname.trim() || 'Player';
    const myAvatarUrl = getSocketAvatarUrl();
    emit({
      v: PROTOCOL_VERSION,
      type: 'create-room',
      nickname: safeName,
      avatarId,
      ...(myAvatarUrl ? { avatarUrl: myAvatarUrl } : {}),
    });
  }

  async function handleAcceptLobbyInvite(invite: LobbyInviteItem) {
    if (!authUser) {
      openAuthModal('signin');
      return;
    }
    try {
      await respondToLobbyInvite(invite, 'accepted');
      await refreshSocialState();
      handleRejoinSession(invite.roomCode);
    } catch (err) {
      pushNotification({
        sender: 'friends',
        senderLabel: invite.fromName || 'Friends',
        kind: 'error',
        tone: 'error',
        title: 'Could not accept invite',
        detail: err instanceof Error ? err.message : 'Please try again.',
      });
    }
  }

  async function handleDeclineLobbyInvite(invite: LobbyInviteItem) {
    if (!authUser) return;
    try {
      await respondToLobbyInvite(invite, 'declined');
      await refreshSocialState();
    } catch (err) {
      pushNotification({
        sender: 'friends',
        senderLabel: invite.fromName || 'Friends',
        kind: 'error',
        tone: 'error',
        title: 'Could not decline invite',
        detail: err instanceof Error ? err.message : 'Please try again.',
      });
    }
  }

  async function handleAcceptFriendRequest(request: FriendRequestItem) {
    if (!authUser) {
      openAuthModal('signin');
      return;
    }
    try {
      await acceptFriendRequest({
        myUid: authUser.uid,
        myName: nickname || authUser.displayName || 'Player',
        myAvatarId: avatarId,
        request,
      });
      pushNotification({
        sender: 'friends',
        senderLabel: request.fromName || 'Friends',
        kind: 'message',
        tone: 'success',
        title: `${request.fromName} is now your friend`,
        detail: 'You can now invite them directly to lobbies.',
        avatarId: request.fromAvatarId,
      });
      await refreshSocialState();
    } catch (err) {
      pushNotification({
        sender: 'friends',
        senderLabel: request.fromName || 'Friends',
        kind: 'error',
        tone: 'error',
        title: 'Could not accept friend request',
        detail: err instanceof Error ? err.message : 'Please try again.',
      });
    }
  }

  async function handleDeclineFriendRequest(request: FriendRequestItem) {
    if (!authUser) return;
    try {
      await declineOrCancelFriendRequest(authUser.uid, request);
      await refreshSocialState();
    } catch (err) {
      pushNotification({
        sender: 'friends',
        senderLabel: request.fromName || 'Friends',
        kind: 'error',
        tone: 'error',
        title: 'Could not decline friend request',
        detail: err instanceof Error ? err.message : 'Please try again.',
      });
    }
  }

  const inActiveMatch = Boolean(snapshot && snapshot.phase === 'running');

  function onHome() {
    if (inActiveMatch) {
      setInMatchGuardOpen(true);
      return;
    }
    setGuideOpen(false);
    setProfileOpen(false);
    setHistoryOpen(false);
    setReplayArchiveId(null);
    if (effectiveNav === 'lobby' || effectiveNav === 'game' || effectiveNav === 'matchmaking') {
      handleLeaveRoom();
      navigateTo('landing');
      return;
    }
    navigateTo('landing');
  }

  const showingGuide =
    !inActiveMatch &&
    (guideOpen || (!snapshot && !profileOpen && !historyOpen && route.screen === 'guide'));
  const showingHistory =
    !inActiveMatch &&
    !showingGuide &&
    (historyOpen || (!snapshot && !profileOpen && route.screen === 'history'));
  const showingProfile = !inActiveMatch && Boolean(authUser) && profileOpen;
  const replayArchive =
    !inActiveMatch && replayArchiveId
      ? loadedReplayArchive?.id === replayArchiveId
        ? loadedReplayArchive
        : findMatchArchive(replayArchiveId)
      : null;
  const isHomepage =
    !showingGuide &&
    !showingProfile &&
    !showingHistory &&
    !replayArchive &&
    effectiveNav === 'landing';

  let screen: ReactNode;
  if (showingGuide) {
    screen = (
      <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
        <GuideScreen
          onBack={() => {
            setGuideOpen(false);
            if (!snapshot && route.screen === 'guide') {
              navigateTo('menu');
            }
          }}
          onPlay={() => {
            setGuideOpen(false);
            if (snapshot) {
              setProfileOpen(false);
              setHistoryOpen(false);
              return;
            }
            navigateTo('menu');
          }}
        />
      </Suspense>
    );
  } else if (showingProfile) {
    screen = (
      <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
        <ProfileScreen
          user={authUser}
          profile={userProfile}
          nickname={nickname}
          avatarId={avatarId}
          themeId={themeId}
          matchHistory={userGameHistory}
          currentRoomCode={snapshot?.roomCode ?? null}
          social={socialState}
          onRefreshSocial={() => refreshSocialState()}
          onOpenPlayerModal={(target) => setInspectTarget(target)}
          onInviteToLobby={handleInviteToLobby}
          onAcceptLobbyInvite={handleAcceptLobbyInvite}
          onClearHistory={() => {
            clearMatchHistoryForUser(authUser?.uid ?? null);
            setUserGameHistory([]);
          }}
          onOpenMatchReplay={(matchId) => {
            setReplayReturnTo('profile');
            setProfileOpen(false);
            setHistoryOpen(false);
            setReplayArchiveId(matchId);
          }}
          onSelectAvatar={handleSelectAvatar}
          onNicknameUpdated={handleNicknameUpdated}
          onProfileReloaded={() => syncProfileForUser(authUser)}
          initialSubView={profileInitialSubView}
          onBack={() => {
            setProfileInitialSubView(undefined);
            setProfileOpen(false);
          }}
        />
      </Suspense>
    );
  } else if (showingHistory) {
    screen = (
      <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
        <HistoryScreen
          sessions={sessions}
          joinedRoomCodes={joinedRoomCodes}
          currentRoomCode={snapshot?.roomCode ?? null}
          connected={connected}
          user={authUser}
          matchHistory={userGameHistory}
          onRejoin={handleRejoinSession}
          onRefreshSessions={() => emit({ v: PROTOCOL_VERSION, type: 'list-sessions' })}
          onClearMatchHistory={() => {
            clearMatchHistoryForUser(authUser?.uid ?? null);
            setUserGameHistory([]);
          }}
          onOpenMatchReplay={(matchId) => {
            setReplayReturnTo('history');
            setHistoryOpen(false);
            setProfileOpen(false);
            setReplayArchiveId(matchId);
          }}
          onBack={() => {
            setHistoryOpen(false);
            if (!snapshot && route.screen === 'history') {
              navigateTo('menu');
            }
          }}
        />
      </Suspense>
    );
  } else if (replayArchive) {
    screen = (
      <GameScreen
        snapshot={replayArchive.snapshot}
        myPlayerId={replayArchive.myPlayerId}
        onSubmitWord={() => {}}
        onLeave={() => {
          setReplayArchiveId(null);
          if (replayReturnTo === 'profile') {
            setProfileOpen(true);
          } else {
            setHistoryOpen(true);
          }
        }}
        lightMode={lightMode}
        lastError={null}
        lastEvent={null}
        onSetReady={() => {}}
        onUpdateSettings={() => {}}
        onReturnToLobby={() => {}}
        readOnly
        isSignedIn={Boolean(authUser)}
        myUid={authUser?.uid ?? null}
        initialWordLog={replayArchive.wordLog}
        onBackFromReplay={() => {
          setReplayArchiveId(null);
          if (replayReturnTo === 'profile') {
            setProfileOpen(true);
          } else {
            setHistoryOpen(true);
          }
        }}
        onHomeFromReplay={onHome}
      />
    );
  } else {
    switch (effectiveNav) {
      case 'landing':
        screen = (
          <LandingScreen
            hasStoredSession={hasStoredSession}
            inviteCode={inviteCode}
            user={authUser}
            displayName={nickname || authUser?.displayName || 'Player'}
            onRequestSignIn={() => openAuthModal('signup')}
            onPlay={() => navigateTo(authUser ? 'menu' : 'username')}
            onOpenGuide={() => {
              setProfileOpen(false);
              setHistoryOpen(false);
              setReplayArchiveId(null);
              setGuideOpen(true);
            }}
          />
        );
        break;
      case 'username':
        screen = (
          <UsernameGateScreen
            initialNickname={nickname}
            initialAvatarId={avatarId}
            uid={authUser?.uid ?? null}
            connected={connected}
            onConfirm={async (nextName, nextAvatarId) => {
              await handleSaveIdentityModal(nextName, nextAvatarId);
              navigateTo('menu');
            }}
            onBack={() => navigateTo('landing')}
          />
        );
        break;
      case 'menu':
        screen = (
          <MenuScreen
            nickname={nickname}
            connected={connected}
            joinedRoomCodes={joinedRoomCodes}
            socialBadgeCount={
              authUser
                ? socialState.incomingRequests.length + socialState.incomingInvites.length
                : 0
            }
            isSignedIn={Boolean(authUser)}
            onChoose={handleMenuChoose}
            onBack={() => navigateTo(authUser ? 'landing' : 'username')}
            onOpenHistory={() => {
              setReplayArchiveId(null);
              setHistoryOpen(true);
              emit({ v: PROTOCOL_VERSION, type: 'list-sessions' });
            }}
            onOpenProfile={() => {
              if (!authUser) {
                openAuthModal('signup');
                return;
              }
              setReplayArchiveId(null);
              setHistoryOpen(false);
              setGuideOpen(false);
              setProfileOpen(true);
            }}
            onSignIn={() => openAuthModal('signup')}
            lastError={lastError}
            initialRoomCode={inviteCode}
            sessions={sessions}
            matchHistory={userGameHistory}
            friends={socialState.friends}
            social={socialState}
            myUid={authUser?.uid ?? null}
            myName={nickname || authUser?.displayName || 'Player'}
            myAvatarId={avatarId}
            onRefreshSocial={() => refreshSocialState()}
            onInviteToLobby={handleInviteToLobby}
            onRequestSignIn={() => openAuthModal('signup')}
            onInspectFriend={(target) => setInspectTarget(target)}
          />
        );
        break;
      case 'matchmaking':
        screen = snapshot ? (
          <MatchmakingScreen
            snapshot={snapshot}
            myPlayerId={myPlayerId}
            myUid={authUser?.uid ?? null}
            myName={nickname || authUser?.displayName || 'Player'}
            myAvatarId={avatarId}
            isSignedIn={Boolean(authUser)}
            social={socialState}
            onRefreshSocial={() => refreshSocialState()}
            onInviteToLobby={handleInviteToLobby}
            onInspectPlayer={(target) => setInspectTarget(target)}
            onRequestSignIn={() => openAuthModal('signup')}
            onLeave={handleLeaveRoom}
          />
        ) : null;
        break;
      case 'lobby':
        screen = (
          <LobbyScreen
            snapshot={snapshot}
            myPlayerId={myPlayerId}
            uid={authUser?.uid ?? null}
            connected={connected}
            onCreate={(next) => {
              void claimServerUsername(next, nickname);
              setNickname(next);
              storeStoredPrefs({ nickname: next });
              const myAvatarUrl = getSocketAvatarUrl();
              emit({
                v: PROTOCOL_VERSION,
                type: 'create-room',
                nickname: next,
                avatarId,
                ...(myAvatarUrl ? { avatarUrl: myAvatarUrl } : {}),
              });
            }}
            onJoin={(roomCode, next) => {
              void claimServerUsername(next, nickname);
              setNickname(next);
              storeStoredPrefs({ roomCode, nickname: next });
              const myAvatarUrl = getSocketAvatarUrl();
              emit({
                v: PROTOCOL_VERSION,
                type: 'join-room',
                roomCode,
                nickname: next,
                avatarId,
                ...(myAvatarUrl ? { avatarUrl: myAvatarUrl } : {}),
              });
            }}
            onSetReady={(ready) => emit({ v: PROTOCOL_VERSION, type: 'set-ready', ready })}
            onStartMatch={() => emit({ v: PROTOCOL_VERSION, type: 'start-match' })}
            onAddBot={(tierId?: BotTierId) =>
              emit({
                v: PROTOCOL_VERSION,
                type: 'add-bot',
                ...(tierId ? { tierId } : {}),
              })
            }
            onUpdateBotTier={(playerId, tierId) =>
              emit({ v: PROTOCOL_VERSION, type: 'update-bot-tier', playerId, tierId })
            }
            onRemoveBot={(playerId) =>
              emit({ v: PROTOCOL_VERSION, type: 'remove-bot', playerId })
            }
            onUpdateSettings={(settings) =>
              emit({ v: PROTOCOL_VERSION, type: 'update-settings', ...settings })
            }
            onLeaveMatch={handleLeaveRoom}
            onInspectPlayer={(target) => setInspectTarget(target)}
            myName={nickname || authUser?.displayName || 'Player'}
            myAvatarId={avatarId}
            isSignedIn={Boolean(authUser)}
            social={socialState}
            onRefreshSocial={() => refreshSocialState()}
            onInviteToLobby={handleInviteToLobby}
            onRequestSignIn={() => openAuthModal('signup')}
            lastError={lastError}
          />
        );
        break;
      case 'game':
        screen = snapshot ? (
          <GameScreen
            snapshot={snapshot}
            myPlayerId={myPlayerId}
            onSubmitWord={(word, targetId) =>
              emit({ v: PROTOCOL_VERSION, type: 'submit-word', word, targetId })
            }
            onChooseTarget={(targetId) =>
              emit({ v: PROTOCOL_VERSION, type: 'choose-target', targetId })
            }
            onLeave={handleLeaveRoom}
            onLeaveMatch={handleLeaveMatch}
            lightMode={lightMode}
            lastError={lastError}
            lastEvent={lastEvent}
            onSetReady={(ready) => emit({ v: PROTOCOL_VERSION, type: 'set-ready', ready })}
            onStartMatch={() => emit({ v: PROTOCOL_VERSION, type: 'start-match' })}
            onUpdateSettings={(settings) =>
              emit({ v: PROTOCOL_VERSION, type: 'update-settings', ...settings })
            }
            onReturnToLobby={() => emit({ v: PROTOCOL_VERSION, type: 'return-to-lobby' })}
            onInspectPlayer={(target) => setInspectTarget(target)}
            onMatchSnapshotUpdate={handleMatchSnapshotUpdate}
            onMatchComplete={handleMatchComplete}
            social={socialState}
            myUid={authUser?.uid ?? null}
            myName={nickname || authUser?.displayName || 'Player'}
            myAvatarId={avatarId}
            isSignedIn={Boolean(authUser)}
            onRefreshSocial={() => refreshSocialState()}
            onInviteToLobby={handleInviteToLobby}
            onRequestSignIn={() => openAuthModal('signup')}
            onArenaCenterChange={setArenaCenterX}
            matchHistory={userGameHistory}
          />
        ) : null;
        break;
    }
  }

  const notificationItems = buildNotificationItems({
    social: socialState,
    readIds: readNotifIds,
    needsVerification: Boolean(authUser && !authUser.emailVerified),
    pushed: pushedNotifs,
    adminFeedback: isAdmin ? adminFeedbackItems : undefined,
  });
  const unreadNotificationCount = notificationItems.filter((item) => item.unread).length;

  function handleMarkNotificationRead(id: string) {
    setReadNotifIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return saveReadNotificationIds(authUser?.uid ?? null, next);
    });
  }

  function handleMarkAllNotificationsRead() {
    setReadNotifIds((prev) => {
      const next = new Set(prev);
      for (const item of notificationItems) {
        next.add(item.id);
      }
      return saveReadNotificationIds(authUser?.uid ?? null, next);
    });
  }

  return (
    <div className="fw-app" ref={mainRef}>
      <Header
        onOpenGuide={() => {
          if (inActiveMatch) {
            setInMatchGuardOpen(true);
            return;
          }
          setProfileOpen(false);
          setHistoryOpen(false);
          setReplayArchiveId(null);
          const next = !showingGuide;
          setGuideOpen(next);
          if (!next && !snapshot && route.screen === 'guide') {
            navigateTo('menu');
          }
        }}
        guideOpen={showingGuide}
        onOpenHistory={() => {
          if (inActiveMatch) {
            setInMatchGuardOpen(true);
            return;
          }
          setGuideOpen(false);
          setProfileOpen(false);
          setReplayArchiveId(null);
          const next = !showingHistory;
          setHistoryOpen(next);
          if (next) {
            emit({ v: PROTOCOL_VERSION, type: 'list-sessions' });
          } else if (!snapshot && route.screen === 'history') {
            navigateTo('menu');
          }
        }}
        historyOpen={showingHistory}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenProfile={() => {
          if (inActiveMatch) {
            setInMatchGuardOpen(true);
            return;
          }
          if (!authUser) {
            openAuthModal('signup');
            return;
          }
          setGuideOpen(false);
          setHistoryOpen(false);
          setReplayArchiveId(null);
          setProfileInitialSubView('overview');
          setProfileOpen((prev) => (profileInitialSubView === 'admin' ? true : !prev));
        }}
        profileOpen={showingProfile}
        nickname={nickname}
        avatarId={avatarId}
        avatarUrl={activeAvatarUrl}
        onOpenIdentity={() => {
          if (!inActiveMatch) setEditNameOpen(true);
        }}
        onHome={onHome}
        round={inActiveMatch ? (snapshot?.round && snapshot.round > 0 ? snapshot.round : 1) : null}
        roundCenterX={inActiveMatch ? arenaCenterX : null}
        isHomepage={isHomepage}
        isSignedIn={Boolean(authUser)}
        userEmail={authUser?.email ?? null}
        onSignIn={() => openAuthModal('signup')}
        onSignOut={() => {
          setProfileOpen(false);
          return signOutUser();
        }}
        inActiveMatch={inActiveMatch}
        lightMode={lightMode}
        onToggleTheme={handleToggleTheme}
        notifications={notificationItems}
        unreadNotificationCount={unreadNotificationCount}
        onMarkNotificationRead={handleMarkNotificationRead}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        onAcceptLobbyInvite={handleAcceptLobbyInvite}
        onDeclineLobbyInvite={handleDeclineLobbyInvite}
        onAcceptFriendRequest={handleAcceptFriendRequest}
        onDeclineFriendRequest={handleDeclineFriendRequest}
        onOpenAdminFeedback={
          isAdmin
            ? () => {
                if (inActiveMatch) {
                  setInMatchGuardOpen(true);
                  return;
                }
                setGuideOpen(false);
                setHistoryOpen(false);
                setReplayArchiveId(null);
                setProfileInitialSubView('admin');
                setProfileOpen(true);
              }
            : undefined
        }
        adminOpen={showingProfile && profileInitialSubView === 'admin'}
        adminOpenCount={
          isAdmin ? adminFeedbackItems.filter((item) => item.status === 'open').length : 0
        }
      />
      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        defaultAvatarId={avatarId}
        onAuthenticated={() => {}}
        onClose={() => setAuthModalOpen(false)}
      />
      <EditUsernameModal
        open={editNameOpen}
        initialNickname={nickname}
        avatarId={avatarId}
        avatarUrl={activeAvatarUrl}
        uid={authUser?.uid ?? null}
        connected={connected}
        onSave={handleSaveIdentityModal}
        onClose={() => setEditNameOpen(false)}
      />
      <SettingsPopup
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        themeId={themeId}
        onSelectTheme={handleSelectTheme}
        inviteProps={{
          roomCode: snapshot?.roomCode ?? null,
          myUid: authUser?.uid ?? null,
          myName: nickname || authUser?.displayName || 'Player',
          myAvatarId: avatarId,
          isSignedIn: Boolean(authUser),
          social: socialState,
          onRefreshSocial: () => refreshSocialState(),
          onInviteToLobby: handleInviteToLobby,
          onOpenPlayerModal: (target) => {
            setSettingsOpen(false);
            setInspectTarget(target);
          },
          onRequestSignIn: () => {
            setSettingsOpen(false);
            openAuthModal('signup');
          },
        }}
      />
      <PlayerProfileModal
        target={inspectTarget}
        myUid={authUser?.uid ?? null}
        myName={nickname || authUser?.displayName || 'Player'}
        myAvatarId={avatarId}
        currentRoomCode={snapshot?.roomCode ?? null}
        social={socialState}
        onSocialUpdated={() => refreshSocialState()}
        onInviteToLobby={handleInviteToLobby}
        onRequestSignIn={() => {
          setInspectTarget(null);
          openAuthModal('signup');
        }}
        onClose={() => setInspectTarget(null)}
      />
      <div
        key={
          showingGuide
            ? 'guide'
            : showingProfile
              ? 'profile'
              : showingHistory
                ? 'history'
                : replayArchive
                  ? `replay-${replayArchive.id}`
                  : effectiveNav
        }
        className="fw-screen-transition"
      >
        {screen}
      </div>
      {inMatchGuardOpen ? (
        <div
          className="fw-modal-backdrop"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="fw-matchguard-title"
          aria-describedby="fw-matchguard-body"
        >
          <div className="fw-modal-panel">
            <h2 id="fw-matchguard-title" className="fw-h2">
              {snapshot && myPlayerId && snapshot.players.find((p) => p.id === myPlayerId)?.isHost
                ? 'Return room to lobby?'
                : 'Leave active match?'}
            </h2>
            <p id="fw-matchguard-body" className="fw-body">
              {snapshot && myPlayerId && snapshot.players.find((p) => p.id === myPlayerId)?.isHost
                ? 'You cannot switch to Guide, Profile, or other pages while a round is live. Return to the lobby to leave or change settings.'
                : 'You cannot switch to Guide, Profile, or other pages while a round is live. Leave the match to return to the menu.'}
            </p>
            <div className="fw-lobby__actions">
              <button
                type="button"
                className="fw-btn fw-btn--ghost"
                onClick={() => setInMatchGuardOpen(false)}
              >
                Stay in Match
              </button>
              <button
                type="button"
                className="fw-btn fw-btn--primary"
                onClick={handleLeaveMatch}
              >
                {snapshot && myPlayerId && snapshot.players.find((p) => p.id === myPlayerId)?.isHost
                  ? 'Return to Lobby'
                  : 'Exit to Menu'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {confirmLeaveOpen ? (
        <div
          className="fw-modal-backdrop"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="fw-confirm-title"
          aria-describedby="fw-confirm-body"
        >
          <div className="fw-modal-panel">
            <h2 id="fw-confirm-title" className="fw-h2">
              Leave the room?
            </h2>
            <p id="fw-confirm-body" className="fw-body">
              You are currently in a match. Going back will leave the room and give up your seat.
            </p>
            <div className="fw-lobby__actions">
              <button
                type="button"
                className="fw-btn fw-btn--ghost"
                onClick={cancelLeaveRoom}
                aria-label="Stay in the room"
              >
                Stay
              </button>
              <button
                type="button"
                className="fw-btn fw-btn--primary"
                onClick={confirmLeaveRoom}
                aria-label="Yes, leave the room"
              >
                Leave room
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
