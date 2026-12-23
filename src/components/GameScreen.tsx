import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ArrowLeft, Home, Lock, LogOut, SendHorizontal, Share2 } from 'lucide-react';
import type {
  ClientPlayer,
  ClientSnapshot,
  ErrorCode,
  RoomSettings,
  ServerMessage,
} from '@fuseword/protocol';
import type { WordLogEntry } from '../lib/matchArchive.js';
import type { UserGameHistoryEntry } from '../lib/cookies.js';
import { PlayerAvatar } from './PlayerAvatar.js';
import { RankIcon } from './RankIcon.js';
import { LiquidSyllableTiles } from './LiquidSyllableTiles.js';
import type { SocialState } from '../lib/social.js';
import type { PreviewPlayer } from './PlayerRow.js';
import { GameOverModal } from './GameOverModal.js';
import type { ProfileModalTarget } from './PlayerProfileModal.js';
import { ShareRoomModal } from './ShareRoomModal.js';

gsap.registerPlugin(useGSAP);

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const EXPLOSION_MS = 900;

export type MatchCompleteReport = {
  archiveId: string;
  inProgress?: boolean;
  score: number;
  won: boolean;
  rank: number;
  totalPlayers: number;
  botCount: number;
  livesLeft: number;
  rounds: number;
  durationSec: number;
  wordsPlayed: number;
  bestWord?: string;
  bestWordPts?: number;
  winnerName?: string;
  snapshot: ClientSnapshot;
  wordLog: WordLogEntry[];
};

type GameScreenProps = {
  snapshot: ClientSnapshot;
  myPlayerId: string | null;
  onSubmitWord: (word: string, targetId: string) => void;
  onLeave: () => void;
  onLeaveMatch?: () => void;
  lightMode: boolean;
  lastError: ErrorCode | null;
  lastEvent: ServerMessage | null;
  onChooseTarget?: (targetId: string) => void;
  onSetReady: (ready: boolean) => void;
  onStartMatch?: () => void;
  onUpdateSettings: (settings: RoomSettings) => void;
  onReturnToLobby: () => void;
  onInspectPlayer?: (target: ProfileModalTarget) => void;
  onMatchSnapshotUpdate?: (result: MatchCompleteReport) => void;
  onMatchComplete?: (result: MatchCompleteReport) => void;
  readOnly?: boolean;
  initialWordLog?: WordLogEntry[];
  onBackFromReplay?: () => void;
  onHomeFromReplay?: () => void;
  social?: SocialState;
  myUid?: string | null;
  myName?: string;
  myAvatarId?: string;
  isSignedIn?: boolean;
  onRefreshSocial?: () => Promise<void> | void;
  onInviteToLobby?: (targetUid: string, targetName: string) => Promise<void> | void;
  onRequestSignIn?: () => void;
  onArenaCenterChange?: (centerX: number | null) => void;
  matchHistory?: UserGameHistoryEntry[];
};

function toPreviewPlayer(player: ClientPlayer): PreviewPlayer {
  return {
    id: player.id,
    name: player.nickname,
    lives: player.lives,
    score: player.score,
    avatarId: player.avatarId,
    avatarUrl: player.avatarUrl,
    isBot: player.isBot,
    botGradeLabel: player.botGradeLabel,
    botLevel: player.botLevel,
    botCountry: player.botCountry,
    connected: player.connected,
  };
}


function syllableSegments(
  word: string,
  syllable: string | null | undefined,
): Array<{ text: string; highlight: boolean }> {
  const lowerWord = word.toLowerCase();
  const needle = (syllable ?? '').toLowerCase();
  if (!lowerWord || !needle) {
    return lowerWord ? [{ text: word, highlight: false }] : [];
  }

  const segments: Array<{ text: string; highlight: boolean }> = [];
  let cursor = 0;
  while (cursor < lowerWord.length) {
    const hit = lowerWord.indexOf(needle, cursor);
    if (hit === -1) {
      segments.push({ text: word.slice(cursor), highlight: false });
      break;
    }
    if (hit > cursor) {
      segments.push({ text: word.slice(cursor, hit), highlight: false });
    }
    segments.push({ text: word.slice(hit, hit + needle.length), highlight: true });
    cursor = hit + needle.length;
  }
  return segments;
}

function nextTargetAfter(
  players: PreviewPlayer[],
  holderId: string | null,
): string | null {
  const eligible = players.filter(
    (p) => p.id !== holderId && p.lives > 0 && p.connected,
  );
  if (eligible.length === 0) return null;

  const holderIndex = holderId
    ? players.findIndex((p) => p.id === holderId)
    : -1;

  if (holderIndex === -1) {
    return eligible[0].id;
  }

  for (let step = 1; step <= players.length; step += 1) {
    const candidate = players[(holderIndex + step) % players.length];
    if (eligible.some((p) => p.id === candidate.id)) {
      return candidate.id;
    }
  }

  return null;
}

function layoutSeats(
  players: PreviewPlayer[],
  myPlayerId: string | null,
): Array<{ player: PreviewPlayer; angleDeg: number }> {
  const count = players.length;
  if (count === 0) return [];

  const myIndex = players.findIndex((p) => p.id === myPlayerId);
  return players.map((player, index) => {
    const shifted = myIndex === -1 ? index : (index - myIndex + count) % count;
    return { player, angleDeg: (360 / count) * shifted };
  });
}

function ringRadiusFor(width: number, height: number, count: number): number {
  const marginX = count > 6 ? 82 : 76;
  const marginY = count > 6 ? 64 : 58;
  const fitted = Math.min(width / 2 - marginX, height / 2 - marginY);
  return Math.max(90, Math.min(fitted, 340));
}

function useFuseCountdown(
  durationMs: number | null,
  active: boolean,
  windowKey: string,
): { progress: number; remainingMs: number } {
  const activeKey =
    active && durationMs !== null && durationMs > 0
      ? `${windowKey}:${durationMs}`
      : null;

  const [windowState, setWindowState] = useState<{
    key: string;
    start: number;
    duration: number;
    now: number;
  } | null>(null);

  useEffect(() => {
    if (activeKey === null || durationMs === null) {
      return;
    }
    const startedAt = Date.now();
    const initTimer = window.setTimeout(() => {
      setWindowState((prev) =>
        prev && prev.key === activeKey
          ? prev
          : { key: activeKey, start: startedAt, duration: durationMs, now: startedAt },
      );
    }, 0);
    const interval = window.setInterval(() => {
      const tick = Date.now();
      setWindowState((prev) =>
        prev && prev.key === activeKey
          ? { ...prev, now: tick }
          : { key: activeKey, start: startedAt, duration: durationMs, now: tick },
      );
    }, 200);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, [activeKey, durationMs]);

  if (activeKey === null || !windowState || windowState.key !== activeKey) {
    return { progress: 0, remainingMs: durationMs ?? 0 };
  }
  const elapsed = Math.max(0, windowState.now - windowState.start);
  const progress = Math.min(1, elapsed / windowState.duration);
  const remainingMs = Math.max(0, windowState.duration - elapsed);
  return { progress, remainingMs };
}

function formatClock(ms: number, lit: boolean): string {
  if (!lit) return '00:00';
  const secs = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function RadarRings({
  ringRadius,
  size,
}: {
  ringRadius: number;
  size: { width: number; height: number };
}) {
  const cx = size.width / 2;
  const cy = size.height / 2;
  const mainTrack = Math.max(96, ringRadius);
  const outer = mainTrack + 36;
  const outerWide = Math.max(outer + 56, Math.round(Math.min(size.width, size.height) * 0.48));
  const innerA = Math.round(mainTrack * 0.68);
  const innerB = Math.round(mainTrack * 0.44);
  const halfSpanX = Math.max(outer + 48, size.width / 2);
  const halfSpanY = Math.max(outer + 48, size.height / 2);
  const diagSpan = Math.max(outer * 0.85, Math.min(size.width, size.height) * 0.48);

  const ticks = useMemo(() => {
    const list: Array<{ x1: number; y1: number; x2: number; y2: number; major: boolean }> = [];
    const total = 72;
    for (let i = 0; i < total; i += 1) {
      const rad = (i * 5 * Math.PI) / 180;
      const major = i % 6 === 0;
      const r1 = mainTrack - (major ? 14 : 9);
      const r2 = mainTrack - 3;
      list.push({
        x1: cx + r1 * Math.sin(rad),
        y1: cy - r1 * Math.cos(rad),
        x2: cx + r2 * Math.sin(rad),
        y2: cy - r2 * Math.cos(rad),
        major,
      });
    }
    return list;
  }, [cx, cy, mainTrack]);

  return (
    <svg className="fw-tac-radar" aria-hidden="true" focusable="false">
      {/* Full-arena responsive crosshairs */}
      <line x1={cx - halfSpanX} y1={cy} x2={cx + halfSpanX} y2={cy} className="fw-tac-radar__axis" />
      <line x1={cx} y1={cy - halfSpanY} x2={cx} y2={cy + halfSpanY} className="fw-tac-radar__axis" />
      <line
        x1={cx - diagSpan}
        y1={cy - diagSpan}
        x2={cx + diagSpan}
        y2={cy + diagSpan}
        className="fw-tac-radar__diag"
      />
      <line
        x1={cx + diagSpan}
        y1={cy - diagSpan}
        x2={cx - diagSpan}
        y2={cy + diagSpan}
        className="fw-tac-radar__diag"
      />

      {/* Concentric rings */}
      <circle cx={cx} cy={cy} r={outerWide} className="fw-tac-radar__ambient" />
      <circle cx={cx} cy={cy} r={outer} className="fw-tac-radar__outer" />
      <circle cx={cx} cy={cy} r={mainTrack + 12} className="fw-tac-radar__dashed" />
      <circle cx={cx} cy={cy} r={mainTrack} className="fw-tac-radar__band" />
      <circle cx={cx} cy={cy} r={mainTrack - 16} className="fw-tac-radar__thin" />
      <circle cx={cx} cy={cy} r={innerA} className="fw-tac-radar__thin" />
      <circle cx={cx} cy={cy} r={innerB} className="fw-tac-radar__thin" />

      {/* Graduated radial ticks */}
      {ticks.map((t, idx) => (
        <line
          key={idx}
          x1={t.x1}
          y1={t.y1}
          x2={t.x2}
          y2={t.y2}
          className={t.major ? 'fw-tac-radar__tick fw-tac-radar__tick--major' : 'fw-tac-radar__tick'}
        />
      ))}
    </svg>
  );
}

function DynamiteCore({
  lit,
  remainingMs,
  urgent,
  exploded,
}: {
  lit: boolean;
  remainingMs: number;
  urgent: boolean;
  exploded: boolean;
}) {
  const clockText = exploded ? 'BOOM' : formatClock(remainingMs, lit);

  return (
    <div
      className={[
        'fw-tac-hubwrap',
        urgent ? 'fw-tac-hubwrap--urgent' : '',
        exploded ? 'fw-tac-hubwrap--blast' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label={exploded ? 'Bomb detonated' : lit ? `Bomb timer ${clockText}` : 'Bomb disarmed'}
    >
      <svg
        width="174"
        height="112"
        viewBox="0 0 180 116"
        className="fw-tac-bomb-svg"
        aria-hidden="true"
        focusable="false"
      >
        {/* Wires behind sticks */}
        <path
          d="M66 42 C52 16, 108 12, 114 40"
          fill="none"
          stroke="#3b82f6"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path
          d="M44 48 C18 32, 22 92, 46 86"
          fill="none"
          stroke="#ef4444"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M84 40 C86 12, 138 18, 128 54"
          fill="none"
          stroke="#eab308"
          strokeWidth="3"
          strokeLinecap="round"
        />

        {/* Dynamite sticks */}
        <rect x="34" y="42" width="112" height="16" rx="5" fill="#dc4c3e" stroke="#1b1210" strokeWidth="2.5" />
        <rect x="30" y="57" width="120" height="17" rx="5" fill="#c93b2e" stroke="#1b1210" strokeWidth="2.5" />
        <rect x="36" y="73" width="108" height="16" rx="5" fill="#b42f24" stroke="#1b1210" strokeWidth="2.5" />

        {/* Stick highlights */}
        <line x1="42" y1="47" x2="138" y2="47" stroke="#f87171" strokeWidth="2" opacity="0.6" strokeLinecap="round" />
        <line x1="38" y1="62" x2="142" y2="62" stroke="#f87171" strokeWidth="2" opacity="0.45" strokeLinecap="round" />

        {/* End caps */}
        <ellipse cx="36" cy="50" rx="4" ry="7" fill="#7f1d1d" stroke="#1b1210" strokeWidth="2" />
        <ellipse cx="32" cy="65.5" rx="4" ry="7.5" fill="#7f1d1d" stroke="#1b1210" strokeWidth="2" />
        <ellipse cx="38" cy="81" rx="4" ry="7" fill="#7f1d1d" stroke="#1b1210" strokeWidth="2" />

        {/* Straps binding bundle */}
        <rect x="50" y="40" width="12" height="51" rx="2" fill="#2c3034" stroke="#111315" strokeWidth="2" />
        <rect x="118" y="40" width="12" height="51" rx="2" fill="#2c3034" stroke="#111315" strokeWidth="2" />

        {/* Yellow looped wire across front */}
        <path
          d="M104 72 C136 106, 164 82, 132 54"
          fill="none"
          stroke="#f59e0b"
          strokeWidth="3.2"
          strokeLinecap="round"
        />

        {/* Digital timer box */}
        <rect x="64" y="49" width="52" height="32" rx="4" fill="#3a3f44" stroke="#111315" strokeWidth="2.5" />
        <rect x="69" y="54" width="42" height="22" rx="2.5" fill="#121517" stroke="#22272c" strokeWidth="1.5" />
        <text
          x="90"
          y="70"
          textAnchor="middle"
          className={
            exploded
              ? 'fw-tac-bomb-digits fw-tac-bomb-digits--blast'
              : urgent
                ? 'fw-tac-bomb-digits fw-tac-bomb-digits--urgent'
                : 'fw-tac-bomb-digits'
          }
        >
          {clockText}
        </text>
      </svg>
    </div>
  );
}

function OperativeAvatar({
  isBot,
  isHolder,
}: {
  isBot: boolean;
  isHolder: boolean;
}) {
  return (
    <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      {isBot ? (
        <>
          <line x1="16" y1="3.5" x2="16" y2="7.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <circle cx="16" cy="3" r="1.8" fill={isHolder ? 'var(--fw-accent)' : 'var(--fw-spark)'} />
          <rect x="8.5" y="7.5" width="15" height="11" rx="3.5" fill="currentColor" opacity="0.92" />
          <rect x="11" y="11" width="10" height="3.2" rx="1.5" fill="var(--fw-bg)" />
          <circle cx="13.5" cy="12.6" r="1" fill={isHolder ? 'var(--fw-accent)' : 'var(--fw-spark)'} />
          <circle cx="18.5" cy="12.6" r="1" fill={isHolder ? 'var(--fw-accent)' : 'var(--fw-spark)'} />
          <path d="M7 28 C7 22, 10.8 19.8, 16 19.8 C21.2 19.8, 25 22, 25 28 Z" fill="currentColor" opacity="0.88" />
        </>
      ) : (
        <>
          <circle cx="16" cy="11.5" r="5.5" fill="currentColor" opacity="0.94" />
          <path
            d="M11 10.8 L21 10.2 L20.4 13.2 L11.4 13.2 Z"
            fill="var(--fw-bg)"
          />
          <path
            d="M6.5 28 C6.5 21.2, 10.5 18.6, 16 18.6 C21.5 18.6, 25.5 21.2, 25.5 28 Z"
            fill="currentColor"
            opacity="0.9"
          />
        </>
      )}
    </svg>
  );
}

const AVATAR_RING_RADIUS = 25;
const AVATAR_RING_CIRCUMFERENCE = 2 * Math.PI * AVATAR_RING_RADIUS;
function AvatarTimerRing({
  isHolder,
  burnActive,
  burnDurationMs,
  burnKey,
  isOut,
  isBot,
  avatarId,
  avatarUrl,
}: {
  isHolder: boolean;
  burnActive: boolean;
  burnDurationMs: number | null;
  burnKey: string;
  isOut: boolean;
  isBot: boolean;
  avatarId?: string;
  avatarUrl?: string;
}) {
  const showRing = isHolder && burnActive && burnDurationMs !== null && burnDurationMs > 0;
  const ringStyle: CSSProperties | undefined = showRing
    ? ({
        '--fw-ring-len': `${AVATAR_RING_CIRCUMFERENCE}`,
        animationDuration: `${burnDurationMs}ms`,
      } as CSSProperties)
    : undefined;

  return (
    <span className="fw-tac-node__avatar-wrap" aria-hidden="true">
      <svg className="fw-tac-node__ring-svg" width="56" height="56" viewBox="0 0 56 56">
        <circle
          cx="28"
          cy="28"
          r={AVATAR_RING_RADIUS}
          className={
            isOut
              ? 'fw-tac-node__ring-track fw-tac-node__ring-track--out'
              : isHolder
                ? 'fw-tac-node__ring-track fw-tac-node__ring-track--holder'
                : 'fw-tac-node__ring-track'
          }
        />
        {showRing ? (
          <circle
            key={burnKey}
            cx="28"
            cy="28"
            r={AVATAR_RING_RADIUS}
            className="fw-tac-node__ring-progress"
            strokeDasharray={AVATAR_RING_CIRCUMFERENCE}
            transform="rotate(-90 28 28)"
            style={ringStyle}
          />
        ) : null}
      </svg>
      <span className="fw-tac-node__avatar">
        {avatarId || avatarUrl ? (
          <PlayerAvatar
            avatarId={avatarId}
            avatarUrl={avatarUrl}
            alt=""
            className="fw-tac-node__avatar-img"
          />
        ) : (
          <OperativeAvatar isBot={isBot} isHolder={isHolder} />
        )}
      </span>
    </span>
  );
}

function DiamondPips({
  lives,
  blasted,
  totalLives = 3,
}: {
  lives: number;
  blasted?: boolean;
  totalLives?: number;
}) {
  const shown = Math.max(0, lives);
  const blastSlot = blasted ? shown : -1;
  return (
    <span
      className="fw-tac-pips"
      role="img"
      aria-label={`${shown} of ${totalLives} lives`}
    >
      {Array.from({ length: totalLives }, (_, slot) => (
        <span
          key={slot}
          className={
            slot === blastSlot
              ? 'fw-tac-pip fw-tac-pip--blast'
              : slot < shown
                ? 'fw-tac-pip fw-tac-pip--lit'
                : 'fw-tac-pip'
          }
          aria-hidden="true"
        />
      ))}
    </span>
  );
}



export function GameScreen({
  snapshot,
  myPlayerId,
  onSubmitWord,
  onLeave,
  onLeaveMatch,
  lightMode,
  lastError,
  lastEvent,
  onChooseTarget,
  onSetReady,
  onStartMatch,
  onUpdateSettings,
  onReturnToLobby,
  onInspectPlayer,
  onMatchSnapshotUpdate,
  onMatchComplete,
  readOnly = false,
  initialWordLog,
  onBackFromReplay,
  onHomeFromReplay,
  social,
  myUid = null,
  myName = 'Player',
  myAvatarId,
  isSignedIn,
  onRefreshSocial,
  onInviteToLobby,
  onRequestSignIn,
  onArenaCenterChange,
  matchHistory,
}: GameScreenProps) {
  type ExplosionState = {
    seq: number;
    holderId: string;
    livesLeft: number;
    eliminated: boolean;
    forfeited?: boolean;
  } | null;

  const [word, setWord] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [explosion, setExplosion] = useState<ExplosionState>(null);
  const explosionSeqRef = useRef(0);
  const [rejectedFlash, setRejectedFlash] = useState(false);
  const [bombPhase, setBombPhase] = useState<'idle' | 'passed' | 'exploded'>('idle');
  const [streak, setStreak] = useState(0);
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [turnTick, setTurnTick] = useState(0);
  const [matchRunId, setMatchRunId] = useState(0);
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    if (typeof window === 'undefined') return 320;
    const raw = Number(window.localStorage.getItem('fuseword.sidebarWidth'));
    return Number.isFinite(raw) ? Math.max(250, Math.min(580, Math.round(raw))) : 320;
  });
  const [isResizingSidebar, setIsResizingSidebar] = useState(false);
  const [playersHeight, setPlayersHeight] = useState<number | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem('fuseword.playersPanelHeight');
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? Math.max(110, Math.min(540, Math.round(parsed))) : null;
  });
  const [isSplitting, setIsSplitting] = useState(false);
  const round = snapshot.round > 0 ? snapshot.round : 1;
  const totalLives = snapshot.settings.livesPerPlayer;
  const [wordLog, setWordLog] = useState<WordLogEntry[]>(() => initialWordLog ?? []);
  const wordLogRef = useRef<WordLogEntry[]>(initialWordLog ?? []);
  useEffect(() => {
    wordLogRef.current = wordLog;
  }, [wordLog]);

  const stageRef = useRef<HTMLElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const playersPanelRef = useRef<HTMLDivElement>(null);
  const orbitRef = useRef<HTMLDivElement>(null);
  const [orbitSize, setOrbitSize] = useState({ width: 640, height: 420 });
  const inputRef = useRef<HTMLInputElement>(null);
  const rejectTimer = useRef<number | undefined>(undefined);
  const explosionTimer = useRef<number | undefined>(undefined);
  const passTimer = useRef<number | undefined>(undefined);
  const lastEventRef = useRef<ServerMessage | null>(null);
  const prevPhaseRef = useRef(snapshot.phase);
  const prevHolderRef = useRef<string | null>(snapshot.holderId);
  const reportedEndKeyRef = useRef<string | null>(null);
  const matchStartedAtRef = useRef<number>(0);
  const archiveIdRef = useRef<string>('');
  const myWordStatsRef = useRef<{ count: number; bestWord?: string; bestWordPts?: number }>({
    count: 0,
  });

  const buildArchiveReport = useCallback(
    (
      snap: ClientSnapshot,
      logs: WordLogEntry[],
      inProgress: boolean,
    ): MatchCompleteReport | null => {
      if (!myPlayerId) return null;
      const meEntry = snap.players.find((p) => p.id === myPlayerId);
      if (!meEntry) return null;
      const ordered = [...snap.players].sort((a, b) => {
        const aAlive = a.lives > 0 ? 1 : 0;
        const bAlive = b.lives > 0 ? 1 : 0;
        if (aAlive !== bAlive) return bAlive - aAlive;
        if (b.score !== a.score) return b.score - a.score;
        return b.lives - a.lives;
      });
      const standing = snap.players.filter((p) => p.lives > 0);
      const winner = standing.length === 1 ? standing[0] : ordered[0] ?? null;
      const won = !inProgress && Boolean(winner && winner.id === myPlayerId);
      const rankIndex = ordered.findIndex((p) => p.id === myPlayerId);
      const startedAt = matchStartedAtRef.current || Date.now();
      const durationSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      if (!archiveIdRef.current) {
        archiveIdRef.current = `${snap.roomCode}-${startedAt}`;
      }
      return {
        archiveId: archiveIdRef.current,
        inProgress,
        score: meEntry.score,
        won,
        rank: rankIndex >= 0 ? rankIndex + 1 : ordered.length,
        totalPlayers: snap.players.length,
        botCount: snap.players.filter((p) => p.isBot).length,
        livesLeft: Math.max(0, meEntry.lives),
        rounds: snap.round > 0 ? snap.round : 1,
        durationSec,
        wordsPlayed: myWordStatsRef.current.count,
        ...(myWordStatsRef.current.bestWord
          ? {
              bestWord: myWordStatsRef.current.bestWord,
              bestWordPts: myWordStatsRef.current.bestWordPts,
            }
          : {}),
        ...(winner ? { winnerName: winner.nickname } : {}),
        snapshot: snap,
        wordLog: logs,
      };
    },
    [myPlayerId],
  );

  const { contextSafe } = useGSAP({ scope: stageRef });

  const roomMatchTimeMs = snapshot.settings.matchTimeMs;
  const { remainingMs: roomTimeLeftMs } = useFuseCountdown(
    roomMatchTimeMs,
    !readOnly && snapshot.phase === 'running' && roomMatchTimeMs !== null && roomMatchTimeMs > 0,
    `room-time:${snapshot.roomCode}:${matchRunId}`,
  );

  useEffect(() => {
    if (readOnly) return;
    const prevPhase = prevPhaseRef.current;
    prevPhaseRef.current = snapshot.phase;
    if (snapshot.phase === 'running' && prevPhase !== 'running') {
      reportedEndKeyRef.current = null;
      const now = Date.now();
      matchStartedAtRef.current = now;
      archiveIdRef.current = `${snapshot.roomCode}-${now}`;
      myWordStatsRef.current = { count: 0 };
      const resetTimer = window.setTimeout(() => {
        setWord('');
        setExplosion(null);
        setRejectedFlash(false);
        setBombPhase('idle');
        setStreak(0);
        setWordLog([]);
        wordLogRef.current = [];
        setSelectedTargetId(null);
        setTurnTick((t) => t + 1);
        setMatchRunId((id) => id + 1);
      }, 0);
      return () => window.clearTimeout(resetTimer);
    }
    if (snapshot.phase === 'running' && matchStartedAtRef.current === 0) {
      const now = Date.now();
      matchStartedAtRef.current = now;
      if (!archiveIdRef.current) {
        archiveIdRef.current = `${snapshot.roomCode}-${now}`;
      }
    }
    if (snapshot.phase === 'ended' && prevPhase !== 'ended') {
      const endKey = `${snapshot.roomCode}:${matchRunId}:${snapshot.round}`;
      if (reportedEndKeyRef.current !== endKey && myPlayerId) {
        reportedEndKeyRef.current = endKey;
        const reportTimer = window.setTimeout(() => {
          const report = buildArchiveReport(snapshot, wordLogRef.current, false);
          if (report) {
            onMatchComplete?.(report);
          }
        }, 50);
        return () => window.clearTimeout(reportTimer);
      }
    }
  }, [snapshot, myPlayerId, matchRunId, onMatchComplete, readOnly, buildArchiveReport]);

  useEffect(() => {
    if (readOnly || snapshot.phase !== 'running' || !myPlayerId) return;
    const saveTimer = window.setTimeout(() => {
      const report = buildArchiveReport(snapshot, wordLog, true);
      if (report) {
        onMatchSnapshotUpdate?.(report);
      }
    }, 180);
    return () => window.clearTimeout(saveTimer);
  }, [readOnly, snapshot, wordLog, myPlayerId, onMatchSnapshotUpdate, buildArchiveReport]);

  useEffect(() => {
    if (readOnly) return;
    if (snapshot.holderId === prevHolderRef.current) return;
    prevHolderRef.current = snapshot.holderId;
    const clearTimer = window.setTimeout(() => {
      setWord('');
      setRejectedFlash(false);
    }, 0);
    return () => window.clearTimeout(clearTimer);
  }, [snapshot.holderId, readOnly]);

  useEffect(() => {
    const node = orbitRef.current;
    if (!node) return;
    const update = () => {
      const rect = node.getBoundingClientRect();
      const next = { width: Math.round(rect.width), height: Math.round(rect.height) };
      setOrbitSize((prev) =>
        prev.width === next.width && prev.height === next.height ? prev : next,
      );
      if (onArenaCenterChange) {
        const arenaEl = node.closest('.fw-tac__arena');
        if (arenaEl) {
          const arenaRect = arenaEl.getBoundingClientRect();
          onArenaCenterChange(Math.round(arenaRect.left + arenaRect.width / 2));
        }
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    const arenaNode = node.closest('.fw-tac__arena');
    if (arenaNode) observer.observe(arenaNode);
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
      onArenaCenterChange?.(null);
    };
  }, [onArenaCenterChange]);

  const players = useMemo(() => snapshot.players.map(toPreviewPlayer), [snapshot.players]);
  const holder = players.find((p) => p.id === snapshot.holderId) ?? null;
  const iAmHolder = holder !== null && holder.id === myPlayerId;
  const seats = useMemo(() => layoutSeats(players, myPlayerId), [players, myPlayerId]);
  const ringRadius = ringRadiusFor(orbitSize.width, orbitSize.height, players.length);

  const strictClockwise = snapshot.settings.timeoutDestination === 'next';
  const eligibleTargets = useMemo(
    () => players.filter((p) => p.id !== snapshot.holderId && p.lives > 0 && p.connected),
    [players, snapshot.holderId],
  );
  const isSoloStanding = useMemo(
    () => players.filter((p) => p.lives > 0 && p.connected).length <= 1,
    [players],
  );
  const defaultTargetId = useMemo(
    () => nextTargetAfter(players, snapshot.holderId),
    [players, snapshot.holderId],
  );
  const targetId = isSoloStanding
    ? myPlayerId
    : strictClockwise
      ? defaultTargetId
      : selectedTargetId && eligibleTargets.some((p) => p.id === selectedTargetId)
        ? selectedTargetId
        : defaultTargetId;
  const targetPlayer = players.find((p) => p.id === targetId) ?? null;

  const me = players.find((p) => p.id === myPlayerId) ?? null;
  const iAmOut = me !== null && me.lives <= 0;
  const running = !readOnly && snapshot.phase === 'running';
  const halted = running && snapshot.holderId === null;
  const awaitingChoice =
    running &&
    !halted &&
    snapshot.holderId !== null &&
    snapshot.fuseDurationMs === null &&
    snapshot.settings.timeoutDestination === 'holder-choice';

  const turnKey = `${snapshot.holderId ?? 'none'}:${turnTick}`;

  const burnActive =
    !readOnly && running && !halted && !awaitingChoice && snapshot.holderId !== null && snapshot.fuseDurationMs !== null;
  const burnKey = `${snapshot.holderId ?? 'none'}:${round}:${turnTick}:${snapshot.fuseDurationMs ?? 0}`;
  const { remainingMs } = useFuseCountdown(
    snapshot.fuseDurationMs,
    burnActive,
    `${snapshot.holderId ?? 'none'}:${round}:${turnTick}`,
  );
  const timerUrgent = burnActive && remainingMs > 0 && remainingMs <= 3000;

  useEffect(() => {
    if (!readOnly && running && iAmHolder && !awaitingChoice) inputRef.current?.focus();
  }, [readOnly, running, iAmHolder, awaitingChoice, turnKey]);

  const runShakeTween = contextSafe((el: HTMLInputElement) => {
    gsap.fromTo(
      el,
      { x: -6 },
      { x: 6, duration: 0.045, repeat: 4, yoyo: true, ease: 'power1.inOut', clearProps: 'x' },
    );
  });

  function shakeInput() {
    setRejectedFlash(true);
    window.clearTimeout(rejectTimer.current);
    rejectTimer.current = window.setTimeout(() => setRejectedFlash(false), 520);
    if (!inputRef.current) return;
    if (window.matchMedia(REDUCED_MOTION_QUERY).matches) return;
    runShakeTween(inputRef.current);
  }

  function playPassAnimation() {
    if (window.matchMedia(REDUCED_MOTION_QUERY).matches) return;
    setBombPhase('passed');
    window.clearTimeout(passTimer.current);
    passTimer.current = window.setTimeout(() => setBombPhase('idle'), 420);
  }

  const animRef = useRef({ shakeInput, playPassAnimation });
  useEffect(() => {
    animRef.current = { shakeInput, playPassAnimation };
  });

  useEffect(() => {
    if (readOnly) return;
    if (!lastEvent || lastEvent === lastEventRef.current) return;
    const eventToProcess = lastEvent;

    const timer = window.setTimeout(() => {
      if (eventToProcess === lastEventRef.current) return;
      lastEventRef.current = eventToProcess;

      if (eventToProcess.type === 'word-accepted') {
        const toPlayer = players.find((p) => p.id === eventToProcess.toPlayerId);
        const fromPlayer = players.find((p) => p.id === eventToProcess.fromPlayerId);
        setRejectedFlash(false);
        setWord('');
        if (eventToProcess.fromPlayerId === myPlayerId) {
          setStreak((prev) => prev + 1);
          const pts = eventToProcess.pointsAwarded ?? 0;
          const prevStats = myWordStatsRef.current;
          const nextBest =
            !prevStats.bestWord || pts >= (prevStats.bestWordPts ?? 0)
              ? { bestWord: eventToProcess.word.toUpperCase(), bestWordPts: pts }
              : { bestWord: prevStats.bestWord, bestWordPts: prevStats.bestWordPts };
          myWordStatsRef.current = {
            count: prevStats.count + 1,
            ...nextBest,
          };
        }
        setWordLog((prev) =>
          [
            {
              id: `${Date.now()}-${eventToProcess.word}-${prev.length}`,
              kind: 'word' as const,
              actor: fromPlayer?.name ?? 'Player',
              word: eventToProcess.word.toUpperCase(),
              points: eventToProcess.pointsAwarded ?? 0,
              target:
                eventToProcess.fromPlayerId === eventToProcess.toPlayerId
                  ? ''
                  : (toPlayer?.name ?? 'Next'),
              ...(eventToProcess.turnMs !== undefined ? { turnMs: eventToProcess.turnMs } : {}),
              ...(eventToProcess.scoreTags && eventToProcess.scoreTags.length > 0
                ? { scoreTags: eventToProcess.scoreTags }
                : {}),
              ...(eventToProcess.lifeRegained ? { lifeRegained: eventToProcess.lifeRegained } : {}),
            },
            ...prev,
          ].slice(0, 60),
        );
        setTurnTick((t) => t + 1);
        animRef.current.playPassAnimation();
      } else if (eventToProcess.type === 'word-rejected') {
        if (!eventToProcess.byPlayerId || eventToProcess.byPlayerId === myPlayerId) {
          animRef.current.shakeInput();
        }
        if (eventToProcess.reason === 'already-used' && eventToProcess.word) {
          const actorPlayer = eventToProcess.byPlayerId
            ? players.find((p) => p.id === eventToProcess.byPlayerId)
            : null;
          setWordLog((prev) =>
            [
              {
                id: `${Date.now()}-repeat-${eventToProcess.word}-${prev.length}`,
                kind: 'repeat' as const,
                actor: actorPlayer?.name ?? 'Player',
                word: eventToProcess.word!.toUpperCase(),
              },
              ...prev,
            ].slice(0, 40),
          );
        }
      } else if (eventToProcess.type === 'explosion') {
        const holderPlayer = players.find((p) => p.id === eventToProcess.holderId);
        explosionSeqRef.current += 1;
        setExplosion({
          seq: explosionSeqRef.current,
          holderId: eventToProcess.holderId,
          livesLeft: eventToProcess.livesLeft,
          eliminated: eventToProcess.eliminated,
          forfeited: eventToProcess.forfeited ?? false,
        });
        setBombPhase('exploded');
        setWord('');
        setRejectedFlash(false);
        setTurnTick((t) => t + 1);
        if (eventToProcess.holderId === myPlayerId) setStreak(0);
        const actorName = holderPlayer?.name ?? 'Fuse';
        const blastMeta = eventToProcess.forfeited
          ? 'Forfeited'
          : eventToProcess.eliminated
            ? 'Out'
            : `${eventToProcess.livesLeft} left`;
        setWordLog((prev) =>
          [
            {
              id: `${Date.now()}-blast-${prev.length}`,
              kind: 'event' as const,
              actor: holderPlayer ? actorName : undefined,
              text: holderPlayer
                ? eventToProcess.forfeited
                  ? 'disconnected'
                  : eventToProcess.eliminated
                    ? 'eliminated'
                    : '-1 life'
                : 'Fuse burned down',
              meta: holderPlayer ? blastMeta : undefined,
            },
            ...prev,
          ].slice(0, 40),
        );
        window.clearTimeout(explosionTimer.current);
        explosionTimer.current = window.setTimeout(() => {
          setExplosion(null);
          setBombPhase('idle');
        }, EXPLOSION_MS);
      } else if (eventToProcess.type === 'word-passed') {
        const fromPlayer = players.find((p) => p.id === eventToProcess.fromPlayerId);
        const toPlayer = players.find((p) => p.id === eventToProcess.toPlayerId);
        setWord('');
        setRejectedFlash(false);
        setWordLog((prev) =>
          [
            {
              id: `${Date.now()}-pass-${prev.length}`,
              kind: 'event' as const,
              actor: fromPlayer?.name ?? 'Holder',
              text: `→ ${toPlayer?.name ?? 'Next'}`,
              meta: 'Pass',
            },
            ...prev,
          ].slice(0, 40),
        );
        setTurnTick((t) => t + 1);
        animRef.current.playPassAnimation();
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, [readOnly, lastEvent, myPlayerId, players]);

  useEffect(() => {
    return () => {
      window.clearTimeout(rejectTimer.current);
      window.clearTimeout(explosionTimer.current);
      window.clearTimeout(passTimer.current);
    };
  }, []);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readOnly) return;
    const normalised = word.trim().toLowerCase();
    if (!normalised) {
      shakeInput();
      return;
    }
    if (!targetId) {
      shakeInput();
      return;
    }
    onSubmitWord(normalised, targetId);
  }

  useEffect(() => {
    if (!readOnly && lastError) {
      animRef.current.shakeInput();
    }
  }, [lastError, readOnly]);

  const inputPlaceholder = readOnly
    ? 'Archived match snapshot — read-only'
    : awaitingChoice
      ? iAmHolder
        ? 'Select a player to receive the bomb…'
        : holder
          ? `${holder.name} is picking the next target…`
          : 'Waiting for target choice…'
      : iAmHolder
        ? targetPlayer && eligibleTargets.length > 1
          ? `Type a word to pass to ${targetPlayer.name}…`
          : 'Type a word and press Enter…'
        : iAmOut
          ? holder
            ? `Spectating… (${holder.name} holds the bomb)`
            : 'Spectating match…'
          : holder
            ? `Waiting for your turn… (${holder.name} is typing)`
            : 'Waiting for your turn…';

  const syllableChars = (snapshot.currentSyllable ?? '').toUpperCase().split('');
  const showTargetBadge =
    !readOnly &&
    !strictClockwise &&
    iAmHolder &&
    !awaitingChoice &&
    running &&
    eligibleTargets.length > 1;
  const archiveWinner = readOnly
    ? [...players].sort((a, b) => {
        const aAlive = a.lives > 0 ? 1 : 0;
        const bAlive = b.lives > 0 ? 1 : 0;
        if (aAlive !== bAlive) return bAlive - aAlive;
        const aScore = a.score ?? 0;
        const bScore = b.score ?? 0;
        if (bScore !== aScore) return bScore - aScore;
        return b.lives - a.lives;
      })[0] ?? null
    : null;

  function clampSidebarWidth(candidate: number): number {
    const workspaceWidth = workspaceRef.current?.clientWidth ?? 1200;
    const maxSafe = Math.max(300, Math.min(580, workspaceWidth - 420));
    return Math.max(250, Math.min(maxSafe, Math.round(candidate)));
  }

  function commitSidebarWidth(nextWidth: number) {
    const clamped = clampSidebarWidth(nextWidth);
    setSidebarWidth(clamped);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('fuseword.sidebarWidth', String(clamped));
      } catch {
        // ignore storage quota errors
      }
    }
  }

  function handleSidebarResizeStart(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = sidebarWidth;
    let latestWidth = startWidth;
    setIsResizingSidebar(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      latestWidth = clampSidebarWidth(startWidth + (startX - moveEvent.clientX));
      setSidebarWidth(latestWidth);
    };

    const stopResize = () => {
      setIsResizingSidebar(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', stopResize);
      window.removeEventListener('pointercancel', stopResize);
      commitSidebarWidth(latestWidth);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', stopResize);
    window.addEventListener('pointercancel', stopResize);
  }

  function clampPlayersHeight(candidate: number): number {
    const sidebarH = sidebarRef.current?.clientHeight ?? 620;
    const maxSafe = Math.max(180, Math.min(560, sidebarH - 170));
    return Math.max(110, Math.min(maxSafe, Math.round(candidate)));
  }

  function commitPlayersHeight(nextHeight: number | null) {
    const value = nextHeight === null ? null : clampPlayersHeight(nextHeight);
    setPlayersHeight(value);
    if (typeof window !== 'undefined') {
      try {
        if (value === null) {
          window.localStorage.removeItem('fuseword.playersPanelHeight');
        } else {
          window.localStorage.setItem('fuseword.playersPanelHeight', String(value));
        }
      } catch {
        // ignore storage quota errors
      }
    }
  }

  function handlePlayersSplitStart(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    const startY = event.clientY;
    const measured = playersPanelRef.current?.getBoundingClientRect().height ?? 280;
    const startHeight = playersHeight ?? measured;
    let latestHeight = startHeight;
    setIsSplitting(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      latestHeight = clampPlayersHeight(startHeight + (moveEvent.clientY - startY));
      setPlayersHeight(latestHeight);
    };

    const stopSplit = () => {
      setIsSplitting(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', stopSplit);
      window.removeEventListener('pointercancel', stopSplit);
      commitPlayersHeight(latestHeight);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', stopSplit);
    window.addEventListener('pointercancel', stopSplit);
  }

  return (
    <main className="fw-tac" data-light-mode={lightMode} ref={stageRef}>
      <div
        ref={workspaceRef}
        className="fw-tac__workspace"
        data-resizing={isResizingSidebar ? 'true' : undefined}
        style={{ '--fw-tac-sidebar-w': `${sidebarWidth}px` } as React.CSSProperties}
      >
        <section
          className="fw-tac__arena"
          aria-label="Bomb holder and players"
        >
          <div
            ref={orbitRef}
            className="fw-tac-orbit"
            style={{ '--fw-tac-ring': `${ringRadius}px` } as React.CSSProperties}
          >
            <RadarRings ringRadius={ringRadius} size={orbitSize} />
            {explosion ? (
              <div
                key={explosion.seq}
                className="fw-tac-blast-wrap"
                aria-hidden="true"
              >
                <span className="fw-tac-blast-ring" />
                <span className="fw-tac-blast-ring fw-tac-blast-ring--echo" />
                <svg className="fw-tac-blast-particles" viewBox="0 0 200 200">
                  {Array.from({ length: 28 }, (_, i) => {
                    const angle = (i / 28) * Math.PI * 2 + (i % 3) * 0.08;
                    const r = 64 + (i % 4) * 5;
                    const cx = 100 + Math.cos(angle) * r;
                    const cy = 100 + Math.sin(angle) * r;
                    const size = 1.6 + (i % 3) * 0.9;
                    return (
                      <circle
                        key={i}
                        cx={cx.toFixed(1)}
                        cy={cy.toFixed(1)}
                        r={size.toFixed(1)}
                      />
                    );
                  })}
                  {Array.from({ length: 18 }, (_, i) => {
                    const angle = (i / 18) * Math.PI * 2 + 0.17;
                    const r = 48 + (i % 3) * 4;
                    const cx = 100 + Math.cos(angle) * r;
                    const cy = 100 + Math.sin(angle) * r;
                    return (
                      <circle
                        key={`in-${i}`}
                        cx={cx.toFixed(1)}
                        cy={cy.toFixed(1)}
                        r={i % 2 === 0 ? '2' : '1.3'}
                      />
                    );
                  })}
                </svg>
              </div>
            ) : null}
            <DynamiteCore
              lit={burnActive}
              remainingMs={remainingMs}
              urgent={timerUrgent}
              exploded={Boolean(explosion)}
            />

            <ul className="fw-tac-orbit__nodes" aria-label="Players">
              {seats.map(({ player, angleDeg }) => {
                const isHolder = player.id === snapshot.holderId;
                const isOut = player.lives <= 0;
                const isBlasted = Boolean(explosion && explosion.holderId === player.id);
                const isEligibleOpponent =
                  running &&
                  !halted &&
                  iAmHolder &&
                  player.id !== myPlayerId &&
                  !isOut &&
                  player.connected &&
                  (!strictClockwise || awaitingChoice);
                const isCurrentTarget = showTargetBadge && player.id === targetId;

                return (
                  <li
                    key={player.id}
                    className={[
                      'fw-tac-node',
                      isHolder ? 'fw-tac-node--holder' : '',
                      isOut ? 'fw-tac-node--out' : '',
                      !player.connected && !isOut ? 'fw-tac-node--offline' : '',
                      bombPhase === 'passed' && isHolder ? 'fw-tac-node--passed' : '',
                      isBlasted ? 'fw-tac-node--blasted' : '',
                      isEligibleOpponent ? 'fw-tac-node--selectable' : '',
                      isCurrentTarget ? 'fw-tac-node--target' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{ '--fw-tac-angle': `${angleDeg}deg` } as React.CSSProperties}
                    onClick={
                      isEligibleOpponent
                        ? () => {
                            if (awaitingChoice) {
                              onChooseTarget?.(player.id);
                            } else {
                              setSelectedTargetId(player.id);
                              inputRef.current?.focus();
                            }
                          }
                        : undefined
                    }
                    title={
                      isEligibleOpponent
                        ? awaitingChoice
                          ? `Pass the bomb to ${player.name}`
                          : `Aim pass at ${player.name}`
                        : player.isBot && (isSignedIn ?? Boolean(myUid)) && player.botGradeLabel
                          ? `${player.name} · ${player.botGradeLabel}${player.botCountry ? ` · ${player.botCountry}` : ''}`
                          : player.isBot && player.botCountry
                            ? `${player.name} · ${player.botCountry}`
                            : undefined
                    }
                    aria-label={
                      isHolder
                        ? `${player.name}, holding the bomb`
                        : isOut
                          ? `${player.name}, eliminated`
                          : !player.connected
                            ? `${player.name}, offline`
                            : isCurrentTarget
                              ? `${player.name}, selected target`
                              : player.name
                    }
                  >
                    <AvatarTimerRing
                      isHolder={isHolder}
                      burnActive={burnActive}
                      burnDurationMs={snapshot.fuseDurationMs}
                      burnKey={burnKey}
                      isOut={isOut}
                      isBot={player.isBot}
                      avatarId={player.avatarId}
                      avatarUrl={player.avatarUrl}
                    />
                    <div className="fw-tac-node__tag">
                      <span className="fw-tac-node__name">
                        {player.name}
                        {player.id === myPlayerId ? ' (You)' : ''}
                      </span>
                      <DiamondPips
                        lives={Math.max(0, player.lives)}
                        totalLives={totalLives}
                        blasted={isBlasted}
                      />
                      {isCurrentTarget ? (
                        <span className="fw-tac-node__target-chip">TARGET</span>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="fw-tac-console">
            {iAmHolder && awaitingChoice ? (
              <div className="fw-tac__target-choice">
                <h3 className="fw-tac__target-choice-title">Choose target</h3>
                <p className="fw-tac__target-choice-desc">
                  Select a player to receive the bomb.
                </p>
                <div className="fw-tac__target-choice-list">
                  {eligibleTargets.map((player) => (
                    <button
                      key={player.id}
                      type="button"
                      className="fw-tac__target-choice-option"
                      onClick={() => onChooseTarget?.(player.id)}
                      aria-label={`Choose ${player.name} as target`}
                    >
                      <span>
                        {player.name}
                        {player.isBot ? ' · Bot' : ''}
                      </span>
                      <span className="fw-small fw-mono">
                        {player.lives} {player.lives === 1 ? 'life' : 'lives'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="fw-tac-syllable fw-tac-syllable--compact">
              <LiquidSyllableTiles
                letters={syllableChars}
                active={burnActive}
                frozen={Boolean(explosion)}
                durationMs={snapshot.fuseDurationMs}
                resetKey={burnKey}
                ariaLabel={`Current syllable ${snapshot.currentSyllable?.toUpperCase() ?? ''}`}
              />
            </div>

            {snapshot.activeConstraintHint ? (
              <p className="fw-tac-constraint-cue" aria-label="Active word constraint">
                {snapshot.activeConstraintHint}
              </p>
            ) : null}

            {readOnly ? (
              <div className="fw-tac-archive-banner" role="status">
                <span className="fw-tac-archive-banner__left">
                  <Lock size={13} aria-hidden="true" />
                  <span>
                    {snapshot.phase === 'ended' ? 'Final Match Snapshot' : 'Saved Session Snapshot'} ·{' '}
                    Room {snapshot.roomCode} · Round {round}
                    {archiveWinner
                      ? ` · ${snapshot.phase === 'ended' ? 'Winner' : 'Leader'}: ${archiveWinner.name}`
                      : ''}
                  </span>
                </span>
                <div className="fw-tac-archive-banner__actions">
                  {onBackFromReplay ? (
                    <button
                      type="button"
                      className="fw-icon-box-btn"
                      onClick={onBackFromReplay}
                      aria-label="Go back"
                      title="Back"
                    >
                      <ArrowLeft size={14} aria-hidden="true" />
                    </button>
                  ) : null}
                  {onHomeFromReplay ? (
                    <button
                      type="button"
                      className="fw-icon-box-btn"
                      onClick={onHomeFromReplay}
                      aria-label="Go to home screen"
                      title="Home"
                    >
                      <Home size={14} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}

            <form
              className={[
                'fw-tac-form',
                !readOnly && iAmHolder && !awaitingChoice ? 'fw-tac-form--active' : '',
                rejectedFlash ? 'fw-tac-form--rejected' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onSubmit={handleSubmit}
            >
              <label className="fw-visually-hidden" htmlFor="fw-word">
                Your word
              </label>
              <div className="fw-tac-form__wrap">
                <input
                  id="fw-word"
                  ref={inputRef}
                  className="fw-tac-form__input"
                  type="text"
                  value={readOnly ? '' : word}
                  onChange={(event) => {
                    if (readOnly) return;
                    const nextVal = event.target.value;
                    setWord(nextVal);
                    if (rejectedFlash) setRejectedFlash(false);
                  }}
                  placeholder={
                    !readOnly && iAmHolder && !awaitingChoice && syllableChars.length > 0
                      ? ''
                      : inputPlaceholder
                  }
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="send"
                  disabled={readOnly || !iAmHolder || awaitingChoice}
                />
                {!readOnly && iAmHolder && !awaitingChoice && !word && syllableChars.length > 0 ? (
                  <div className="fw-tac-form__hint" aria-hidden="true">
                    <span className="fw-tac-form__hint-code fw-mono">
                      `
                      <span className="fw-tac-form__hint-syl">
                        {snapshot.currentSyllable?.toUpperCase()}
                      </span>
                      `
                    </span>
                  </div>
                ) : null}
                {!readOnly && iAmHolder && !awaitingChoice && word ? (
                  <div className="fw-tac-form__mirror" aria-hidden="true">
                    {syllableSegments(word, snapshot.currentSyllable).map((seg, index) =>
                      seg.highlight ? (
                        <mark key={index} className="fw-tac-form__hit">
                          {seg.text}
                        </mark>
                      ) : (
                        <span key={index}>{seg.text}</span>
                      ),
                    )}
                  </div>
                ) : null}
              </div>
              <button
                type="submit"
                className="fw-tac-form__send"
                disabled={readOnly || !iAmHolder || awaitingChoice || !targetId}
                aria-label={readOnly ? 'Read-only snapshot' : 'Send word'}
                title={readOnly ? 'Read-only snapshot' : 'Send word'}
              >
                {readOnly ? <Lock size={15} aria-hidden="true" /> : <SendHorizontal size={16} aria-hidden="true" />}
              </button>
            </form>
          </div>
        </section>

        <div
          className="fw-tac-resizer"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize players and word log panel"
          aria-valuemin={250}
          aria-valuemax={580}
          aria-valuenow={sidebarWidth}
          tabIndex={0}
          title="Drag to resize right panel · Double-click to reset"
          onPointerDown={handleSidebarResizeStart}
          onDoubleClick={() => commitSidebarWidth(320)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              commitSidebarWidth(sidebarWidth + 24);
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              commitSidebarWidth(sidebarWidth - 24);
            } else if (e.key === 'Home' || e.key === 'End') {
              e.preventDefault();
              commitSidebarWidth(320);
            }
          }}
        />

        <aside
          ref={sidebarRef}
          className="fw-tac__sidebar"
          data-splitting={isSplitting ? 'true' : undefined}
          aria-label="Match panel"
        >
          <div
            ref={playersPanelRef}
            className={
              playersHeight !== null
                ? 'fw-tac-panel fw-tac-panel--players fw-tac-panel--custom-h'
                : 'fw-tac-panel fw-tac-panel--players'
            }
            style={
              playersHeight !== null
                ? ({ '--fw-tac-players-h': `${playersHeight}px` } as React.CSSProperties)
                : undefined
            }
          >
            <div className="fw-tac-panel__head">
              <h2 className="fw-tac-panel__title">PLAYERS ({players.length})</h2>
            </div>
            <ul className="fw-tac-panel__list">
              {players.map((player) => {
                const isHolder = player.id === snapshot.holderId;
                const isArchiveWin =
                  readOnly &&
                  snapshot.phase === 'ended' &&
                  archiveWinner?.id === player.id;
                const statusLabel = isArchiveWin
                  ? 'WINNER'
                  : player.lives <= 0
                    ? 'OUT'
                    : readOnly
                      ? `${player.lives} ${player.lives === 1 ? 'LIFE' : 'LIVES'}`
                      : isHolder
                        ? 'HOLDING'
                        : !player.connected
                          ? 'OFFLINE'
                          : 'WAITING';

                return (
                  <li
                    key={player.id}
                    className={[
                      'fw-tac-strip',
                      isHolder ? 'fw-tac-strip--holder' : '',
                      player.lives <= 0 ? 'fw-tac-strip--out' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    <div className="fw-tac-strip__info">
                      <div className="fw-tac-strip__row">
                        <span className="fw-tac-strip__avatar-wrap" aria-hidden="true">
                          {player.avatarId || player.avatarUrl ? (
                            <PlayerAvatar
                              avatarId={player.avatarId}
                              avatarUrl={player.avatarUrl}
                              alt=""
                              className="fw-tac-strip__avatar"
                            />
                          ) : (
                            <OperativeAvatar isBot={player.isBot} isHolder={isHolder} />
                          )}
                        </span>
                        <span className="fw-tac-strip__name">
                          {onInspectPlayer ? (
                            <button
                              type="button"
                              className="fw-player-link fw-tac-strip__name-btn"
                              onClick={() =>
                                onInspectPlayer({
                                  nickname: player.name,
                                  avatarId: player.avatarId,
                                  avatarUrl: player.avatarUrl,
                                  isBot: player.isBot,
                                  botGradeLabel: player.botGradeLabel,
                                  score: player.score,
                                  lives: player.lives,
                                })
                              }
                            >
                              {player.name.toUpperCase()}
                            </button>
                          ) : (
                            player.name.toUpperCase()
                          )}
                          {player.id === myPlayerId ? ' (YOU)' : ''}
                        </span>
                        {(isSignedIn ?? Boolean(myUid)) && player.isBot ? (
                          <RankIcon
                            tier={player.botGradeLabel ?? 'bronze'}
                            size={14}
                            className="fw-tac-strip__rank-icon"
                            title={player.botGradeLabel ?? 'Bot'}
                          />
                        ) : null}
                      </div>
                      <span
                        className={
                          isHolder
                            ? 'fw-tac-strip__state fw-tac-strip__state--hold'
                            : 'fw-tac-strip__state'
                        }
                      >
                        {statusLabel}
                      </span>
                    </div>

                    <div className="fw-tac-strip__right">
                      <span className="fw-tac-strip__pts">
                        {(player.score ?? 0).toLocaleString('en-US')} PTS
                      </span>
                      <span
                        className="fw-tac-dots fw-tac-dots--vertical"
                        role="img"
                        aria-label={`${player.name} has ${Math.max(0, player.lives)} of ${totalLives} lives`}
                      >
                        {Array.from({ length: totalLives }, (_, slot) => (
                          <span
                            key={slot}
                            className={
                              slot < player.lives ? 'fw-tac-dot fw-tac-dot--lit' : 'fw-tac-dot'
                            }
                            aria-hidden="true"
                          />
                        ))}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div
            className="fw-tac-split-resizer"
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize players list and word log"
            aria-valuemin={110}
            aria-valuemax={540}
            aria-valuenow={playersHeight ?? 320}
            tabIndex={0}
            title="Drag to resize Players & Word Log · Double-click to reset"
            onPointerDown={handlePlayersSplitStart}
            onDoubleClick={() => commitPlayersHeight(null)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                const base =
                  playersHeight ?? playersPanelRef.current?.getBoundingClientRect().height ?? 280;
                commitPlayersHeight(base + 24);
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                const base =
                  playersHeight ?? playersPanelRef.current?.getBoundingClientRect().height ?? 280;
                commitPlayersHeight(base - 24);
              } else if (e.key === 'Home' || e.key === 'End') {
                e.preventDefault();
                commitPlayersHeight(null);
              }
            }}
          />

          <div className="fw-tac-panel fw-tac-panel--log">
            <h2 className="fw-tac-panel__title">WORD LOG</h2>
            <ul className="fw-tac-log" aria-label="Words played this match">
              {wordLog.length === 0 ? (
                <li className="fw-tac-log__empty">No words played yet.</li>
              ) : (
                wordLog.map((entry, index) => (
                  <li
                    key={entry.id}
                    className={[
                      'fw-tac-log__row',
                      index === 0 ? 'fw-tac-log__row--new' : '',
                      entry.kind === 'event' ? 'fw-tac-log__row--event' : '',
                      entry.kind === 'repeat' ? 'fw-tac-log__row--repeat' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {entry.kind === 'word' ? (
                      <>
                        <div className="fw-tac-log__left">
                          <div className="fw-tac-log__main">
                            <span className="fw-tac-log__actor">{entry.actor}</span>
                            <span className="fw-tac-log__word">{entry.word}</span>
                            {entry.target ? (
                              <span className="fw-tac-log__arrow">→ {entry.target}</span>
                            ) : null}
                          </div>
                          {entry.scoreTags && entry.scoreTags.length > 0 ? (
                            <span className="fw-tac-log__tags">
                              {entry.scoreTags.slice(0, 3).join(' · ')}
                            </span>
                          ) : null}
                        </div>
                        <div className="fw-tac-log__right">
                          {entry.lifeRegained ? (
                            <span className="fw-tac-log__life">+{entry.lifeRegained}♥</span>
                          ) : null}
                          <span className="fw-tac-log__time">
                            {entry.turnMs !== undefined
                              ? `${(entry.turnMs / 1000).toFixed(1)}s`
                              : ''}
                          </span>
                          <span className="fw-tac-log__pts">
                            {entry.points > 0 ? `+${entry.points}` : ''}
                          </span>
                        </div>
                      </>
                    ) : entry.kind === 'repeat' ? (
                      <>
                        <div className="fw-tac-log__left">
                          <div className="fw-tac-log__main">
                            <span className="fw-tac-log__actor">{entry.actor}</span>
                            <span className="fw-tac-log__word fw-tac-log__word--repeat">
                              {entry.word}
                            </span>
                          </div>
                        </div>
                        <div className="fw-tac-log__right">
                          <span className="fw-tac-log__tag--repeat">Repeated</span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="fw-tac-log__left">
                          <div className="fw-tac-log__main">
                            {entry.actor ? (
                              <span className="fw-tac-log__actor">{entry.actor}</span>
                            ) : null}
                            <span className="fw-tac-log__event-text">{entry.text}</span>
                          </div>
                        </div>
                        <div className="fw-tac-log__right">
                          {entry.meta ? (
                            <span className="fw-tac-log__meta">{entry.meta}</span>
                          ) : null}
                        </div>
                      </>
                    )}
                  </li>
                ))
              )}
            </ul>
          </div>

          <footer className="fw-tac-sidebar__footer">
            <div className="fw-tac-sidebar__meta">
              <span className="fw-tac-sidebar__stats">
                Streak: {streak} · Lives: {Math.max(0, me?.lives ?? 0)}/{totalLives}
              </span>
              {roomMatchTimeMs !== null ? (
                <span
                  className={
                    roomTimeLeftMs <= 30_000
                      ? 'fw-tac-sidebar__roomtime fw-tac-sidebar__roomtime--urgent'
                      : 'fw-tac-sidebar__roomtime'
                  }
                  aria-label="Room match time remaining"
                  title="Room time left"
                >
                  {formatClock(roomTimeLeftMs, snapshot.phase === 'running')}
                </span>
              ) : null}
            </div>
            <div className="fw-tac-sidebar__actions">
              {!readOnly ? (
                <button
                  type="button"
                  className="fw-tac-leave-box fw-tac-share-box"
                  onClick={() => setShareOpen(true)}
                  aria-label={(isSignedIn ?? Boolean(myUid)) ? 'Invite friends to room' : 'Share room code and link'}
                  title={(isSignedIn ?? Boolean(myUid)) ? 'Invite friends' : 'Share room'}
                >
                  <Share2 size={16} aria-hidden="true" />
                </button>
              ) : null}
              <button
                type="button"
                className="fw-tac-leave-box"
                onClick={() => {
                  if (readOnly) {
                    (onBackFromReplay ?? onLeave)();
                    return;
                  }
                  if (snapshot.phase === 'running') {
                    const snapReport = buildArchiveReport(snapshot, wordLogRef.current, true);
                    if (snapReport) {
                      onMatchSnapshotUpdate?.(snapReport);
                    }
                  }
                  (onLeaveMatch ?? onLeave)();
                }}
                aria-label={readOnly ? 'Back to history' : 'Leave match'}
                title={readOnly ? 'Back to history' : 'Leave match'}
              >
                {readOnly ? <ArrowLeft size={16} aria-hidden="true" /> : <LogOut size={16} aria-hidden="true" />}
              </button>
            </div>
          </footer>
        </aside>
      </div>

      {!readOnly ? (
        <ShareRoomModal
          open={shareOpen}
          roomCode={snapshot.roomCode}
          myUid={myUid}
          myName={myName}
          myAvatarId={myAvatarId}
          isSignedIn={isSignedIn ?? Boolean(myUid)}
          social={social}
          onRefreshSocial={onRefreshSocial}
          onInviteToLobby={onInviteToLobby}
          onOpenPlayerModal={(target) => {
            setShareOpen(false);
            onInspectPlayer?.(target);
          }}
          onRequestSignIn={() => {
            setShareOpen(false);
            onRequestSignIn?.();
          }}
          onClose={() => setShareOpen(false)}
        />
      ) : null}

      {!readOnly && snapshot.phase === 'ended' ? (
        <GameOverModal
          snapshot={snapshot}
          myPlayerId={myPlayerId}
          onSetReady={onSetReady}
          onStartMatch={onStartMatch}
          onUpdateSettings={onUpdateSettings}
          onReturnToLobby={onReturnToLobby}
          onLeaveRoom={onLeave}
          onInspectPlayer={onInspectPlayer}
          isSignedIn={isSignedIn ?? Boolean(myUid)}
          uid={myUid ?? null}
          onRequestSignIn={onRequestSignIn}
          matchHistory={matchHistory}
        />
      ) : null}
    </main>
  );
}
