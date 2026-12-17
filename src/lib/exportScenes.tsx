import type { ReactNode } from 'react';
import type { ClientSnapshot, RoomSettings, SessionHistoryItem } from '@fuseword/protocol';
import type { UserGameHistoryEntry } from './cookies.js';
import type { ExportRenderContext, ExportTargetId } from './exportTypes.js';
import type { WordLogEntry } from './matchArchive.js';
import type { AppNotificationItem } from './notifications.js';
import { DEMO_PLAYERS, type SocialState } from './social.js';
import { Header } from '../components/Header.js';
import { SettingsPopup } from '../components/SettingsPopup.js';
import { ShareRoomModal } from '../components/ShareRoomModal.js';
import { EditUsernameModal } from '../components/EditUsernameModal.js';
import { PlayerProfileModal } from '../components/PlayerProfileModal.js';
import { GameOverModal } from '../components/GameOverModal.js';
import { GameScreen } from '../components/GameScreen.js';
import { LobbyScreen } from '../components/LobbyScreen.js';
import { LandingScreen } from '../components/screens/LandingScreen.js';
import { MenuScreen } from '../components/screens/MenuScreen.js';
import { MatchmakingScreen } from '../components/screens/MatchmakingScreen.js';
import { GuideScreen } from '../components/screens/GuideScreen.js';
import { HistoryScreen } from '../components/screens/HistoryScreen.js';
import { ProfileScreen } from '../components/screens/ProfileScreen.js';

function noop() {}
async function noopAsync() {}

const SAMPLE_SETTINGS: RoomSettings = {
  livesPerPlayer: 3,
  maxRounds: null,
  matchTimeMs: null,
  maxPlayers: 8,
  timeoutDestination: 'next',
  minWordLength: 3,
  wordLengthMode: 'climb-words',
  fuseSpeed: 'standard',
  syllableDifficulty: 'standard',
  wordConstraint: 'no-double-letters',
  lifeRegainMode: 'streak-3',
  allowLateJoin: true,
};

function buildSampleSocial(base: SocialState): SocialState {
  if (
    base.friends.length > 0 ||
    base.incomingRequests.length > 0 ||
    base.incomingInvites.length > 0
  ) {
    return base;
  }

  const viper = DEMO_PLAYERS[0];
  const nova = DEMO_PLAYERS[1];
  const kairo = DEMO_PLAYERS[2];
  const now = Date.now();

  return {
    friends: [
      {
        friendshipId: 'demo_friend_viper',
        uid: viper.uid,
        displayName: viper.displayName,
        avatarId: viper.avatarId,
        bio: viper.bio,
        favoriteMode: viper.favoriteMode,
        bestScore: viper.bestScore,
        matchesPlayed: viper.matchesPlayed,
        wins: viper.wins,
        onlineStatus: viper.onlineStatus,
        isDemo: true,
      },
      {
        friendshipId: 'demo_friend_nova',
        uid: nova.uid,
        displayName: nova.displayName,
        avatarId: nova.avatarId,
        bio: nova.bio,
        favoriteMode: nova.favoriteMode,
        bestScore: nova.bestScore,
        matchesPlayed: nova.matchesPlayed,
        wins: nova.wins,
        onlineStatus: nova.onlineStatus,
        isDemo: true,
      },
    ],
    incomingRequests: [
      {
        id: 'req_kairo_preview',
        fromUid: kairo.uid,
        fromName: kairo.displayName,
        fromAvatarId: kairo.avatarId,
        toUid: 'me',
        toName: 'Player',
        toAvatarId: 'adv-01',
        status: 'pending',
        createdAtMs: now - 120_000,
        isDemo: true,
      },
    ],
    outgoingRequests: [],
    incomingInvites: [
      {
        id: 'inv_nova_preview',
        fromUid: nova.uid,
        fromName: nova.displayName,
        fromAvatarId: nova.avatarId,
        toUid: 'me',
        roomCode: 'FX9412',
        modeLabel: 'Private Lobby',
        status: 'pending',
        createdAtMs: now - 65_000,
        isDemo: true,
      },
    ],
    sentInvites: [],
  };
}

function buildSampleNotifications(social: SocialState): AppNotificationItem[] {
  const invite = social.incomingInvites[0];
  const req = social.incomingRequests[0];
  const now = Date.now();
  const list: AppNotificationItem[] = [];

  if (invite) {
    list.push({
      id: `invite:${invite.id}`,
      kind: 'lobby-invite',
      title: `${invite.fromName} invited you to #${invite.roomCode}`,
      detail: `${invite.modeLabel} · Tap Join to enter lobby`,
      avatarId: invite.fromAvatarId,
      createdAtMs: invite.createdAtMs,
      unread: true,
      invite,
    });
  }
  if (req) {
    list.push({
      id: `friend:${req.id}`,
      kind: 'friend-request',
      title: `${req.fromName} sent a friend request`,
      detail: 'Accept to add them to your friends roster',
      avatarId: req.fromAvatarId,
      createdAtMs: req.createdAtMs,
      unread: true,
      request: req,
    });
  }
  if (list.length === 0) {
    list.push({
      id: 'preview:demo',
      kind: 'verification',
      title: 'NovaPulse invited you to #FX9412',
      detail: 'Private Lobby · Tap Join to enter lobby',
      avatarId: 'pix-05',
      createdAtMs: now - 90_000,
      unread: true,
    });
  }
  return list;
}

function buildSampleLobbySnapshot(nickname: string, avatarId: string): ClientSnapshot {
  return {
    roomCode: 'FX9412',
    roomMode: 'private',
    minPlayersToStart: 2,
    phase: 'lobby',
    holderId: null,
    currentSyllable: null,
    fuseDurationMs: null,
    round: 0,
    countdownDurationMs: null,
    settings: SAMPLE_SETTINGS,
    players: [
      {
        id: 'p1',
        nickname,
        avatarId,
        lives: 3,
        score: 0,
        isBot: false,
        connected: true,
        ready: true,
        isHost: true,
      },
      {
        id: 'p2',
        nickname: 'NovaPulse',
        avatarId: 'pix-05',
        lives: 3,
        score: 0,
        isBot: false,
        connected: true,
        ready: true,
        isHost: false,
      },
      {
        id: 'bot1',
        nickname: 'Blaze-5',
        avatarId: 'bot-03',
        lives: 3,
        score: 0,
        isBot: true,
        botTier: 'blaze',
        botGradeLabel: 'Blaze',
        botLevel: 5,
        botRating: 1600,
        connected: true,
        ready: true,
        isHost: false,
      },
      {
        id: 'bot2',
        nickname: 'Apex-8',
        avatarId: 'bot-08',
        lives: 3,
        score: 0,
        isBot: true,
        botTier: 'apex',
        botGradeLabel: 'Apex',
        botLevel: 8,
        botRating: 2450,
        connected: true,
        ready: true,
        isHost: false,
      },
    ],
  };
}

function buildSampleMatchmakingSnapshot(nickname: string, avatarId: string): ClientSnapshot {
  return {
    roomCode: 'QP7081',
    roomMode: 'public',
    minPlayersToStart: 3,
    phase: 'lobby',
    holderId: null,
    currentSyllable: null,
    fuseDurationMs: null,
    round: 0,
    countdownDurationMs: null,
    settings: {
      ...SAMPLE_SETTINGS,
      wordLengthMode: 'fixed',
      wordConstraint: 'none',
      lifeRegainMode: 'off',
    },
    players: [
      {
        id: 'p1',
        nickname,
        avatarId,
        lives: 3,
        score: 0,
        isBot: false,
        connected: true,
        ready: true,
        isHost: true,
      },
      {
        id: 'p2',
        nickname: 'Viper',
        avatarId: 'adv-03',
        lives: 3,
        score: 0,
        isBot: false,
        connected: true,
        ready: true,
        isHost: false,
      },
    ],
  };
}

function buildSampleGameSnapshot(
  nickname: string,
  avatarId: string,
  phase: 'running' | 'ended',
): ClientSnapshot {
  return {
    roomCode: 'FX9412',
    roomMode: 'private',
    minPlayersToStart: 2,
    phase,
    holderId: phase === 'running' ? 'p1' : null,
    currentSyllable: 'STR',
    fuseDurationMs: phase === 'running' ? 9500 : null,
    round: 4,
    countdownDurationMs: null,
    activeConstraintHint: '4+ letters · No double letters',
    minWordLengthActive: 4,
    settings: SAMPLE_SETTINGS,
    players: [
      {
        id: 'p1',
        nickname,
        avatarId,
        lives: 3,
        score: 640,
        isBot: false,
        connected: true,
        ready: true,
        isHost: true,
      },
      {
        id: 'p2',
        nickname: 'Viper',
        avatarId: 'adv-03',
        lives: 2,
        score: 515,
        isBot: false,
        connected: true,
        ready: true,
        isHost: false,
      },
      {
        id: 'p3',
        nickname: 'NovaPulse',
        avatarId: 'pix-05',
        lives: 1,
        score: 380,
        isBot: false,
        connected: true,
        ready: false,
        isHost: false,
      },
      {
        id: 'bot1',
        nickname: 'Blaze-5',
        avatarId: 'bot-03',
        lives: 2,
        score: 430,
        isBot: true,
        botTier: 'blaze',
        botGradeLabel: 'Blaze',
        botLevel: 5,
        botRating: 1600,
        connected: true,
        ready: true,
        isHost: false,
      },
      {
        id: 'bot2',
        nickname: 'Ember-2',
        avatarId: 'bot-02',
        lives: 0,
        score: 190,
        isBot: true,
        botTier: 'ember',
        botGradeLabel: 'Ember',
        botLevel: 2,
        botRating: 850,
        connected: true,
        ready: true,
        isHost: false,
      },
    ],
  };
}

const SAMPLE_WORD_LOG: WordLogEntry[] = [
  {
    id: 'w1',
    kind: 'word',
    actor: 'Viper',
    word: 'ORCHESTRA',
    target: 'Player',
    points: 145,
    turnMs: 1840,
    scoreTags: ['9 letters', 'Speed +25', 'Streak x3'],
    lifeRegained: 1,
  },
  {
    id: 'w2',
    kind: 'word',
    actor: 'Blaze-5',
    word: 'INSTRUMENT',
    target: 'Viper',
    points: 130,
    turnMs: 2150,
    scoreTags: ['10 letters', 'Clean'],
  },
  {
    id: 'w3',
    kind: 'word',
    actor: 'NovaPulse',
    word: 'STRATEGY',
    target: 'Blaze-5',
    points: 110,
    turnMs: 2620,
    scoreTags: ['8 letters'],
  },
  {
    id: 'e1',
    kind: 'event',
    actor: 'Ember-2',
    text: 'Eliminated · Fuse expired',
    meta: 'Rd 3',
  },
  {
    id: 'w4',
    kind: 'word',
    actor: 'Player',
    word: 'ASTRONOMY',
    target: 'NovaPulse',
    points: 135,
    turnMs: 1910,
    scoreTags: ['9 letters', 'Speed +20'],
  },
];

const SAMPLE_SESSIONS: SessionHistoryItem[] = [
  {
    roomCode: 'FX9412',
    roomMode: 'private',
    status: 'active',
    phase: 'lobby',
    playerCount: 4,
    humanCount: 2,
    botCount: 2,
    maxPlayers: 8,
    minPlayersToStart: 2,
    round: 1,
    hostName: 'Player',
    constraintSummary: 'Climb Words · No Doubles',
    sessionSeq: 12,
  },
  {
    roomCode: 'QP7081',
    roomMode: 'public',
    status: 'active',
    phase: 'running',
    playerCount: 5,
    humanCount: 3,
    botCount: 2,
    maxPlayers: 8,
    minPlayersToStart: 3,
    round: 4,
    hostName: 'Viper',
    constraintSummary: 'Standard · Classic',
    sessionSeq: 11,
  },
];

const SAMPLE_HISTORY: UserGameHistoryEntry[] = [
  {
    id: 'sample-win-1',
    roomCode: 'FX9412',
    roomMode: 'private',
    playedAt: Date.now() - 480_000,
    durationSec: 214,
    score: 1420,
    won: true,
    rank: 1,
    totalPlayers: 4,
    botCount: 2,
    livesLeft: 2,
    rounds: 5,
    wordsPlayed: 22,
    bestWord: 'TRANSPARENT',
    bestWordPts: 165,
    winnerName: 'Player',
    constraints: 'climb-words · no-double-letters',
    standings: [
      { name: 'Player', score: 1420, lives: 2, isBot: false },
      { name: 'Viper', score: 1180, lives: 0, isBot: false },
      { name: 'Blaze-5', score: 940, lives: 0, isBot: true, botLabel: 'Blaze' },
      { name: 'NovaPulse', score: 680, lives: 0, isBot: false },
    ],
  },
];

export function ExportSceneStage({
  targetId,
  context,
}: {
  targetId: ExportTargetId;
  context: ExportRenderContext;
}): ReactNode {
  const safeName = context.nickname.trim() || 'Player';
  const social = buildSampleSocial(context.social);
  const notifications = buildSampleNotifications(social);
  const unreadCount = notifications.filter((n) => n.unread).length;
  const lobbySnapshot = buildSampleLobbySnapshot(safeName, context.avatarId);
  const matchmakingSnapshot = buildSampleMatchmakingSnapshot(safeName, context.avatarId);
  const runningGameSnapshot = buildSampleGameSnapshot(safeName, context.avatarId, 'running');
  const endedGameSnapshot = buildSampleGameSnapshot(safeName, context.avatarId, 'ended');
  const historyList = context.matchHistory.length > 0 ? context.matchHistory : SAMPLE_HISTORY;

  const renderHeader = (opts?: {
    round?: number | null;
    inActiveMatch?: boolean;
    guideOpen?: boolean;
    historyOpen?: boolean;
    profileOpen?: boolean;
    previewNotifOpen?: boolean;
  }) => (
    <Header
      onOpenGuide={noop}
      guideOpen={opts?.guideOpen}
      onOpenHistory={noop}
      historyOpen={opts?.historyOpen}
      onOpenSettings={noop}
      onOpenProfile={noop}
      profileOpen={opts?.profileOpen}
      nickname={safeName}
      avatarId={context.avatarId}
      onOpenIdentity={noop}
      onHome={noop}
      round={opts?.round ?? null}
      inActiveMatch={opts?.inActiveMatch ?? false}
      notifications={notifications}
      unreadNotificationCount={unreadCount}
      onMarkNotificationRead={noop}
      onMarkAllNotificationsRead={noop}
      previewNotifOpen={opts?.previewNotifOpen}
    />
  );

  switch (targetId) {
    case 'page-home':
      return (
        <div className="fw-app">
          {renderHeader()}
          <LandingScreen
            hasStoredSession={false}
            inviteCode=""
            onPlay={noop}
            onOpenGuide={noop}
          />
        </div>
      );

    case 'page-menu':
      return (
        <div className="fw-app">
          {renderHeader()}
          <MenuScreen
            nickname={safeName}
            connected
            joinedRoomCodes={['FX9412']}
            socialBadgeCount={unreadCount}
            onChoose={noop}
            onBack={noop}
            onOpenHistory={noop}
            onOpenProfile={noop}
            lastError={null}
            sessions={SAMPLE_SESSIONS}
          />
        </div>
      );

    case 'page-lobby':
      return (
        <div className="fw-app">
          {renderHeader()}
          <LobbyScreen
            snapshot={lobbySnapshot}
            myPlayerId="p1"
            uid={context.user?.uid ?? null}
            connected
            onCreate={noop}
            onJoin={noop}
            onSetReady={noop}
            onStartMatch={noop}
            onAddBot={noop}
            onUpdateBotTier={noop}
            onRemoveBot={noop}
            onUpdateSettings={noop}
            onLeaveMatch={noop}
            onInspectPlayer={noop}
            myName={safeName}
            myAvatarId={context.avatarId}
            social={social}
            onRefreshSocial={noopAsync}
            onInviteToLobby={noopAsync}
            lastError={null}
          />
        </div>
      );

    case 'page-matchmaking':
      return (
        <div className="fw-app">
          {renderHeader()}
          <MatchmakingScreen
            snapshot={matchmakingSnapshot}
            myPlayerId="p1"
            myUid={context.user?.uid ?? null}
            myName={safeName}
            myAvatarId={context.avatarId}
            social={social}
            onRefreshSocial={noopAsync}
            onInviteToLobby={noopAsync}
            onInspectPlayer={noop}
            onLeave={noop}
          />
        </div>
      );

    case 'page-game':
      return (
        <div className="fw-app">
          {renderHeader({ round: 4, inActiveMatch: true })}
          <GameScreen
            snapshot={runningGameSnapshot}
            myPlayerId="p1"
            onSubmitWord={noop}
            onLeave={noop}
            onLeaveMatch={noop}
            lightMode={context.themeId === 'light'}
            muted
            lastError={null}
            lastEvent={null}
            onChooseTarget={noop}
            onSetReady={noop}
            onStartMatch={noop}
            onUpdateSettings={noop}
            onReturnToLobby={noop}
            onOpenSettings={noop}
            onInspectPlayer={noop}
            readOnly
            initialWordLog={SAMPLE_WORD_LOG}
          />
        </div>
      );

    case 'page-guide':
      return (
        <div className="fw-app">
          {renderHeader({ guideOpen: true })}
          <GuideScreen onBack={noop} onPlay={noop} />
        </div>
      );

    case 'page-history':
      return (
        <div className="fw-app">
          {renderHeader({ historyOpen: true })}
          <HistoryScreen
            sessions={SAMPLE_SESSIONS}
            joinedRoomCodes={['FX9412']}
            currentRoomCode={null}
            connected
            user={context.user}
            matchHistory={historyList}
            onRejoin={noop}
            onRefreshSessions={noop}
            onClearMatchHistory={noop}
            onOpenMatchReplay={noop}
            onBack={noop}
          />
        </div>
      );

    case 'page-profile':
      return (
        <div className="fw-app">
          {renderHeader({ profileOpen: true })}
          <ProfileScreen
            user={context.user}
            profile={context.profile}
            nickname={safeName}
            avatarId={context.avatarId}
            themeId={context.themeId}
            matchHistory={historyList}
            currentRoomCode="FX9412"
            social={social}
            onRefreshSocial={noopAsync}
            onOpenPlayerModal={noop}
            onInviteToLobby={noopAsync}
            onAcceptLobbyInvite={noopAsync}
            onClearHistory={noop}
            onOpenMatchReplay={noop}
            onSelectAvatar={noop}
            onNicknameUpdated={noop}
            onProfileReloaded={noopAsync}
            onBack={noop}
          />
        </div>
      );

    case 'popup-settings':
      return (
        <div className="fw-app">
          {renderHeader()}
          <MenuScreen
            nickname={safeName}
            connected
            joinedRoomCodes={['FX9412']}
            socialBadgeCount={unreadCount}
            onChoose={noop}
            onBack={noop}
            onOpenHistory={noop}
            onOpenProfile={noop}
            sessions={SAMPLE_SESSIONS}
          />
          <SettingsPopup
            open
            onClose={noop}
            muted={false}
            onToggleSound={noop}
            themeId={context.themeId}
            onSelectTheme={noop}
            initialSubPage="main"
          />
        </div>
      );

    case 'popup-themes':
      return (
        <div className="fw-app">
          {renderHeader()}
          <MenuScreen
            nickname={safeName}
            connected
            joinedRoomCodes={['FX9412']}
            socialBadgeCount={unreadCount}
            onChoose={noop}
            onBack={noop}
            onOpenHistory={noop}
            onOpenProfile={noop}
            sessions={SAMPLE_SESSIONS}
          />
          <SettingsPopup
            open
            onClose={noop}
            muted={false}
            onToggleSound={noop}
            themeId={context.themeId}
            onSelectTheme={noop}
            initialSubPage="themes"
          />
        </div>
      );

    case 'popup-invite':
      return (
        <div className="fw-app">
          {renderHeader()}
          <LobbyScreen
            snapshot={lobbySnapshot}
            myPlayerId="p1"
            uid={context.user?.uid ?? null}
            connected
            onCreate={noop}
            onJoin={noop}
            onSetReady={noop}
            onStartMatch={noop}
            onAddBot={noop}
            onUpdateBotTier={noop}
            onRemoveBot={noop}
            onUpdateSettings={noop}
            onLeaveMatch={noop}
            myName={safeName}
            myAvatarId={context.avatarId}
            social={social}
            lastError={null}
          />
          <ShareRoomModal
            open
            roomCode="FX9412"
            myUid={context.user?.uid ?? null}
            myName={safeName}
            myAvatarId={context.avatarId}
            social={social}
            onRefreshSocial={noopAsync}
            onInviteToLobby={noopAsync}
            onClose={noop}
          />
        </div>
      );

    case 'popup-identity':
      return (
        <div className="fw-app">
          {renderHeader()}
          <MenuScreen
            nickname={safeName}
            connected
            joinedRoomCodes={['FX9412']}
            socialBadgeCount={unreadCount}
            onChoose={noop}
            onBack={noop}
            onOpenHistory={noop}
            onOpenProfile={noop}
            sessions={SAMPLE_SESSIONS}
          />
          <EditUsernameModal
            open
            initialNickname={safeName}
            avatarId={context.avatarId}
            uid={context.user?.uid ?? null}
            connected
            onSave={noopAsync}
            onClose={noop}
          />
        </div>
      );

    case 'popup-notifications':
      return (
        <div className="fw-app">
          {renderHeader({ previewNotifOpen: true })}
          <MenuScreen
            nickname={safeName}
            connected
            joinedRoomCodes={['FX9412']}
            socialBadgeCount={unreadCount}
            onChoose={noop}
            onBack={noop}
            onOpenHistory={noop}
            onOpenProfile={noop}
            sessions={SAMPLE_SESSIONS}
          />
        </div>
      );

    case 'popup-player-profile':
      return (
        <div className="fw-app">
          {renderHeader()}
          <LobbyScreen
            snapshot={lobbySnapshot}
            myPlayerId="p1"
            uid={context.user?.uid ?? null}
            connected
            onCreate={noop}
            onJoin={noop}
            onSetReady={noop}
            onStartMatch={noop}
            onAddBot={noop}
            onUpdateBotTier={noop}
            onRemoveBot={noop}
            onUpdateSettings={noop}
            onLeaveMatch={noop}
            myName={safeName}
            myAvatarId={context.avatarId}
            social={social}
            lastError={null}
          />
          <PlayerProfileModal
            target={{
              uid: DEMO_PLAYERS[0].uid,
              nickname: DEMO_PLAYERS[0].displayName,
              avatarId: DEMO_PLAYERS[0].avatarId,
            }}
            myUid={context.user?.uid ?? null}
            myName={safeName}
            myAvatarId={context.avatarId}
            currentRoomCode="FX9412"
            social={social}
            onSocialUpdated={noopAsync}
            onInviteToLobby={noopAsync}
            onClose={noop}
          />
        </div>
      );

    case 'popup-gameover':
      return (
        <div className="fw-app">
          {renderHeader({ round: 4, inActiveMatch: true })}
          <GameScreen
            snapshot={endedGameSnapshot}
            myPlayerId="p1"
            onSubmitWord={noop}
            onLeave={noop}
            onLeaveMatch={noop}
            lightMode={context.themeId === 'light'}
            muted
            lastError={null}
            lastEvent={null}
            onChooseTarget={noop}
            onSetReady={noop}
            onStartMatch={noop}
            onUpdateSettings={noop}
            onReturnToLobby={noop}
            readOnly
            initialWordLog={SAMPLE_WORD_LOG}
          />
          <GameOverModal
            snapshot={endedGameSnapshot}
            myPlayerId="p1"
            onSetReady={noop}
            onStartMatch={noop}
            onUpdateSettings={noop}
            onReturnToLobby={noop}
            onLeaveRoom={noop}
          />
        </div>
      );
  }
}
