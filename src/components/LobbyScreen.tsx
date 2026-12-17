import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  Copy,
  Crown,
  Infinity as InfinityIcon,
  LogOut,
  Shuffle,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  BOT_TIERS,
  type BotTierId,
  type ClientSnapshot,
  type ErrorCode,
  type RoomSettings,
} from '@fuseword/protocol';
import { getAvatarDataUri } from '../lib/avatars.js';
import { useUsernameAvailability } from '../lib/usernameCheck.js';
import { createRandomizedSettings } from '../lib/randomRules.js';
import { CustomSelect, type CustomSelectOption } from './CustomSelect.js';
import { MatchRulesEditor } from './MatchRulesEditor.js';
import { ShareRoomModal } from './ShareRoomModal.js';
import type { SocialState } from '../lib/social.js';
import type { ProfileModalTarget } from './PlayerProfileModal.js';

type LobbyScreenProps = {
  snapshot: ClientSnapshot | null;
  myPlayerId: string | null;
  uid?: string | null;
  connected: boolean;
  onCreate: (nickname: string) => void;
  onJoin: (roomCode: string, nickname: string) => void;
  onSetReady: (ready: boolean) => void;
  onStartMatch: () => void;
  onAddBot: (tierId?: BotTierId) => void;
  onUpdateBotTier: (playerId: string, tierId: BotTierId) => void;
  onRemoveBot: (playerId: string) => void;
  onUpdateSettings: (settings: RoomSettings) => void;
  onLeaveMatch: () => void;
  onInspectPlayer?: (target: ProfileModalTarget) => void;
  myName?: string;
  myAvatarId?: string;
  social?: SocialState;
  onRefreshSocial?: () => Promise<void> | void;
  onInviteToLobby?: (targetUid: string, targetName: string) => Promise<void> | void;
  lastError: ErrorCode | null;
};

const BOT_ADD_OPTIONS: CustomSelectOption[] = [
  { value: 'random', label: 'Random' },
  ...BOT_TIERS.map((tier) => ({
    value: tier.id,
    label: tier.label,
    meta: String(tier.rating),
  })),
];

const BOT_INLINE_OPTIONS: CustomSelectOption[] = BOT_TIERS.map((tier) => ({
  value: tier.id,
  label: tier.shortLabel,
}));

function formatConstraintSpec(settings: RoomSettings): string | null {
  const parts: string[] = [];
  const lenMode = settings.wordLengthMode ?? 'fixed';
  if (settings.minWordLength > 3 || lenMode !== 'fixed') {
    const modeTag =
      lenMode === 'climb-words'
        ? 'Climb'
        : lenMode === 'climb-rounds'
          ? 'Round+'
          : lenMode === 'wave'
            ? 'Wave'
            : lenMode === 'last-life-boost'
              ? 'Last Life'
              : '';
    parts.push(modeTag ? `${settings.minWordLength}+ ${modeTag}` : `${settings.minWordLength}+ ltrs`);
  }
  if (settings.fuseSpeed !== 'standard') parts.push(settings.fuseSpeed);
  if (settings.syllableDifficulty !== 'standard') {
    const sylNames: Record<RoomSettings['syllableDifficulty'], string> = {
      easy: 'Common',
      standard: 'Balanced',
      hard: 'Tricky',
      prefixes: 'Prefixes',
      endings: 'Suffixes',
      'rare-blitz': 'Rare',
      'long-chunks': 'Chunks',
    };
    parts.push(sylNames[settings.syllableDifficulty]);
  }
  if (settings.wordConstraint !== 'none') {
    const names: Record<RoomSettings['wordConstraint'], string> = {
      none: '',
      'escalating-length': 'Escalating',
      'no-repeat-starter': 'Unique Start',
      'chain-last-letter': 'Last Letter',
      'no-double-letters': 'No Doubles',
      'min-3-vowels': '3+ Vowels',
      'edge-match': 'Same Edge',
    };
    parts.push(names[settings.wordConstraint]);
  }
  if (settings.lifeRegainMode && settings.lifeRegainMode !== 'off') {
    parts.push('+♥');
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

function errorText(code: ErrorCode): string {
  switch (code) {
    case 'unknown-room':
      return 'That room code was not found.';
    case 'room-full':
      return 'That room is full.';
    case 'invalid-nickname':
      return 'Please choose a different nickname.';
    case 'resume-failed':
      return 'That session could not be resumed. Join fresh or check the room code.';
    case 'not-host':
      return 'Only the host can perform that action.';
    case 'not-enough-players':
      return 'You need more players to start.';
    case 'match-already-running':
      return 'That match is locked while in progress.';
    case 'not-in-room':
      return 'You are not in a room.';
    case 'malformed-message':
      return 'Could not apply that change right now.';
    case 'unsupported-version':
      return 'Your client is out of date. Refresh the page.';
    default:
      return 'Something went wrong.';
  }
}

export function LobbyScreen({
  snapshot,
  myPlayerId,
  uid = null,
  connected,
  onCreate,
  onJoin,
  onSetReady,
  onStartMatch,
  onAddBot,
  onUpdateBotTier,
  onRemoveBot,
  onUpdateSettings,
  onLeaveMatch,
  onInspectPlayer,
  myName,
  myAvatarId,
  social,
  onRefreshSocial,
  onInviteToLobby,
  lastError,
}: LobbyScreenProps) {
  const [nickname, setNickname] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [newBotTier, setNewBotTier] = useState<BotTierId | 'random'>('random');
  const clickTimerRef = useRef<number | null>(null);
  const fallbackNameState = useUsernameAvailability(nickname, {
    uid,
    enabled: !snapshot && connected,
  });
  const canUseFallbackName = connected && fallbackNameState.status === 'valid';

  useEffect(() => {
    return () => {
      if (clickTimerRef.current !== null) {
        window.clearTimeout(clickTimerRef.current);
      }
    };
  }, []);

  function handleCopyCode(code: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  }

  const me = snapshot?.players.find((p) => p.id === myPlayerId) ?? null;
  const iAmHost = me?.isHost ?? false;
  const playerCount = snapshot?.players.length ?? 0;
  const isArming = snapshot?.phase === 'countdown';
  const settings = snapshot?.settings;
  const maxPlayers = settings?.maxPlayers ?? 8;

  const countdownDuration = snapshot?.countdownDurationMs ?? null;
  const countdownRound = snapshot?.round ?? 0;
  const armingKey =
    isArming && countdownDuration !== null
      ? `${countdownDuration}:${countdownRound}`
      : null;

  const [countdownState, setCountdownState] = useState<{
    key: string;
    left: number;
  } | null>(null);

  useEffect(() => {
    if (armingKey === null || countdownDuration === null) {
      return;
    }
    const startedAt = Date.now();
    const initTimer = window.setTimeout(() => {
      setCountdownState({
        key: armingKey,
        left: Math.ceil(countdownDuration / 1000),
      });
    }, 0);

    const interval = window.setInterval(() => {
      const elapsed = Math.max(0, Date.now() - startedAt);
      const remaining = Math.max(0, countdownDuration - elapsed);
      const nextSec = Math.ceil(remaining / 1000);
      setCountdownState((prev) =>
        prev && prev.key === armingKey && prev.left === nextSec
          ? prev
          : { key: armingKey, left: nextSec },
      );
      if (remaining <= 0) {
        window.clearInterval(interval);
      }
    }, 100);

    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, [armingKey, countdownDuration]);

  const countLeft =
    armingKey !== null && countdownState?.key === armingKey
      ? countdownState.left
      : armingKey !== null && countdownDuration !== null
        ? Math.ceil(countdownDuration / 1000)
        : null;

  const readyCount = snapshot?.players.filter((p) => p.ready).length ?? 0;
  const constraintSpec = settings ? formatConstraintSpec(settings) : null;

  function handlePlayClick() {
    if (clickTimerRef.current !== null) {
      window.clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }
    clickTimerRef.current = window.setTimeout(() => {
      clickTimerRef.current = null;
      onSetReady(!(me?.ready ?? false));
    }, 210);
  }

  function handlePlayDoubleClick() {
    if (clickTimerRef.current !== null) {
      window.clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }
    if (iAmHost) {
      onStartMatch();
    } else {
      onSetReady(!(me?.ready ?? false));
    }
  }

  return (
    <main className="fw-lobby" aria-labelledby="fw-lobby-title">
      <div className="fw-page-topbar">
        <div className="fw-nav-cluster">
          <button
            type="button"
            className="fw-icon-box-btn"
            onClick={onLeaveMatch}
            aria-label="Back to mode menu"
            title="Back"
          >
            <ArrowLeft size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      {!snapshot ? (
        <section className="fw-card fw-stack" aria-label="Create or join a room">
          <div className="fw-stack-sm">
            <p className="fw-kicker">Room setup</p>
            <h1 id="fw-lobby-title" className="fw-h2">
              Create or join a lobby
            </h1>
          </div>

          <form
            className="fw-stack-sm"
            onSubmit={(event) => {
              event.preventDefault();
              if (canUseFallbackName) onCreate(nickname.trim());
            }}
          >
            <label className="fw-field-label" htmlFor="fw-nickname">
              Nickname
            </label>
            <div className="fw-nickname-row">
              <div className="fw-input-wrap">
                <input
                  id="fw-nickname"
                  className={[
                    'fw-input',
                    fallbackNameState.status === 'valid' ? 'fw-input--valid' : '',
                    fallbackNameState.status === 'taken' || fallbackNameState.status === 'invalid'
                      ? 'fw-input--taken'
                      : '',
                    fallbackNameState.status === 'taken' ? 'fw-input--has-tag' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  type="text"
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value)}
                  placeholder="Your nickname"
                  maxLength={24}
                  autoComplete="nickname"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={!connected}
                />
                {fallbackNameState.status === 'taken' ? (
                  <span className="fw-input-inline-status">Taken</span>
                ) : null}
              </div>
              <button
                type="submit"
                className="fw-btn fw-btn--primary"
                disabled={!canUseFallbackName}
              >
                Create Room
              </button>
            </div>
          </form>

          <form
            className="fw-stack-sm"
            onSubmit={(event) => {
              event.preventDefault();
              if (canUseFallbackName && roomCode.trim().length > 0) {
                onJoin(roomCode.trim().toUpperCase(), nickname.trim());
              }
            }}
          >
            <label className="fw-field-label" htmlFor="fw-room-code">
              Room code
            </label>
            <div className="fw-nickname-row">
              <input
                id="fw-room-code"
                className="fw-input fw-mono"
                type="text"
                value={roomCode}
                onChange={(event) => setRoomCode(event.target.value)}
                placeholder="ABC123"
                maxLength={16}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                disabled={!connected}
              />
              <button
                type="submit"
                className="fw-btn fw-btn--ghost"
                disabled={!canUseFallbackName || roomCode.trim().length === 0}
              >
                Join Room
              </button>
            </div>
          </form>

          {!connected ? (
            <p className="fw-small" role="status">
              Connecting…
            </p>
          ) : null}
        </section>
      ) : (
        <>
          <section className="fw-lobby-stage" aria-label="Room controls">
            <div className="fw-lobby-stage__main">
              <div className="fw-lobby-stage__identity">
                <div className="fw-lobby-stage__kicker-row">
                  <span className="fw-lobby-stage__kicker">
                    {snapshot.roomMode === 'public' ? 'Public Lobby' : 'Private Lobby'}
                  </span>
                  {settings ? (
                    <dl className="fw-lobby-stage__specs" aria-label="Match summary">
                      <div className="fw-lobby-stage__spec">
                        <dt className="fw-visually-hidden">Seats</dt>
                        <dd className="fw-mono">
                          {playerCount}/{maxPlayers} seats
                        </dd>
                      </div>
                      <div className="fw-lobby-stage__spec">
                        <dt className="fw-visually-hidden">Lives</dt>
                        <dd>
                          {settings.livesPerPlayer} {settings.livesPerPlayer === 1 ? 'life' : 'lives'}
                        </dd>
                      </div>
                      <div className="fw-lobby-stage__spec">
                        <dt className="fw-visually-hidden">Rounds</dt>
                        <dd className="fw-lobby-stage__spec-icon">
                          {settings.maxRounds ? (
                            `${settings.maxRounds} rds`
                          ) : (
                            <>
                              <InfinityIcon size={13} aria-hidden="true" />
                              <span>rds</span>
                            </>
                          )}
                        </dd>
                      </div>
                      <div className="fw-lobby-stage__spec">
                        <dt className="fw-visually-hidden">Time limit</dt>
                        <dd className="fw-lobby-stage__spec-icon">
                          {settings.matchTimeMs === null ? (
                            <>
                              <InfinityIcon size={13} aria-hidden="true" />
                              <span>min</span>
                            </>
                          ) : (
                            `${Math.round(settings.matchTimeMs / 60_000)} min`
                          )}
                        </dd>
                      </div>
                      {constraintSpec ? (
                        <div className="fw-lobby-stage__spec">
                          <dt className="fw-visually-hidden">Active constraints</dt>
                          <dd>{constraintSpec}</dd>
                        </div>
                      ) : null}
                    </dl>
                  ) : null}
                </div>

                <div className="fw-lobby__code-block">
                  <div className="fw-lobby__code-box">
                    <h1 id="fw-lobby-title" className="fw-lobby__code">
                      {snapshot.roomCode}
                    </h1>
                    <button
                      type="button"
                      className="fw-lobby__code-copy"
                      onClick={() => handleCopyCode(snapshot.roomCode)}
                      aria-label={
                        copiedCode
                          ? `Room code ${snapshot.roomCode} copied`
                          : `Copy room code ${snapshot.roomCode}`
                      }
                      title="Copy room code"
                    >
                      {copiedCode ? (
                        <Check size={14} aria-hidden="true" />
                      ) : (
                        <Copy size={14} aria-hidden="true" />
                      )}
                      <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="fw-lobby-dock" role="toolbar" aria-label="Lobby controls">
                <div className="fw-dock-readiness fw-mono" aria-hidden="true">
                  <span
                    className={
                      isArming ? 'fw-dock-timer fw-dock-timer--active' : 'fw-dock-timer'
                    }
                  >
                    {isArming ? `${countLeft ?? 5}s` : '0s'}
                  </span>
                  <span className="fw-dock-ratio">
                    {readyCount}/{playerCount}
                  </span>
                </div>

                <span className="fw-dock-sep" aria-hidden="true" />

                <div className="fw-dock-item">
                  <button
                    type="button"
                    className="fw-dock-btn"
                    onClick={() => setShareOpen(true)}
                    aria-label="Invite friends or search players"
                    title="Invite friends"
                  >
                    <UserPlus size={18} aria-hidden="true" />
                  </button>
                  <span className="fw-dock-label" aria-hidden="true">
                    Invite
                  </span>
                </div>

                <span className="fw-dock-sep" aria-hidden="true" />

                <div className="fw-dock-item">
                  <button
                    type="button"
                    className="fw-dock-btn"
                    onClick={onLeaveMatch}
                    aria-label="Leave room"
                    title="Leave room"
                  >
                    <LogOut size={18} aria-hidden="true" />
                  </button>
                  <span className="fw-dock-label" aria-hidden="true">
                    Leave
                  </span>
                </div>
              </div>

              <span className="fw-visually-hidden" role="status" aria-live="polite">
                {copiedCode
                  ? `Room code ${snapshot.roomCode} copied.`
                  : isArming
                    ? `All players ready. Starting in ${countLeft ?? 5} seconds.`
                    : `${readyCount} of ${playerCount} players ready.`}
              </span>
            </div>
          </section>

          <div className="fw-lobby__grid">
            <section className="fw-lobby-card" aria-label="Players in room">
              <div className="fw-lobby-card__head">
                <div className="fw-lobby-card__titlegroup">
                  <h2 className="fw-h3 fw-lobby-card__title">
                    <Users size={16} aria-hidden="true" />
                    <span>
                      Players ({playerCount}/{maxPlayers})
                    </span>
                  </h2>
                </div>

                  {iAmHost ? (
                    <div className="fw-bot-add-bar">
                      <label className="fw-visually-hidden" htmlFor="fw-new-bot-tier">
                        Bot skill rank
                      </label>
                      <CustomSelect
                        id="fw-new-bot-tier"
                        ariaLabel="Bot skill rank"
                        size="sm"
                        align="right"
                        value={newBotTier}
                        disabled={isArming || playerCount >= 8}
                        options={BOT_ADD_OPTIONS}
                        onChange={(val) => setNewBotTier(val as BotTierId | 'random')}
                        title="Select skill rank for next bot"
                        className="fw-bot-tier-cselect"
                      />
                      <button
                        type="button"
                        className="fw-icon-box-btn"
                        onClick={() => onAddBot(newBotTier === 'random' ? undefined : newBotTier)}
                        disabled={isArming || playerCount >= 8}
                        aria-label="Add ranked bot"
                        title="Add bot"
                      >
                        <Bot size={16} aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}
                </div>

                <ul className="fw-roster">
                  {snapshot.players.map((player) => {
                    const statusText = !player.connected
                      ? 'Offline'
                      : player.ready
                        ? 'Ready'
                        : 'Waiting';

                    const roleMeta: string[] = [];
                    if (player.id === myPlayerId) roleMeta.push('You');
                    if (player.isHost) roleMeta.push('Host');
                    if (player.isBot) {
                      if (player.botGradeLabel && player.botRating) {
                        roleMeta.push(`${player.botGradeLabel} · ${player.botRating}`);
                      } else if (player.botGradeLabel && player.botLevel) {
                        roleMeta.push(`${player.botGradeLabel} · R${player.botLevel}`);
                      } else {
                        roleMeta.push('Bot');
                      }
                      if (player.botCountry) {
                        roleMeta.push(player.botCountry);
                      }
                    } else if (roleMeta.length === 0) {
                      roleMeta.push('Player');
                    }

                    return (
                      <li
                        key={player.id}
                        className={[
                          'fw-roster-row',
                          player.ready ? 'fw-roster-row--ready' : '',
                          !player.connected ? 'fw-roster-row--offline' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      >
                        <div className="fw-roster-row__left">
                          <span
                            className={
                              player.ready
                                ? 'fw-roster-avatar fw-roster-avatar--ready'
                                : 'fw-roster-avatar'
                            }
                            aria-hidden="true"
                          >
                            {player.avatarId ? (
                              <img
                                src={getAvatarDataUri(player.avatarId)}
                                alt=""
                                className="fw-roster-avatar__img"
                              />
                            ) : player.isBot ? (
                              <Bot size={15} />
                            ) : (
                              player.nickname.slice(0, 2).toUpperCase()
                            )}
                          </span>
                          <div className="fw-roster-row__info">
                            <span className="fw-roster-row__name">
                              {onInspectPlayer ? (
                                <button
                                  type="button"
                                  className="fw-player-link fw-roster-row__nick"
                                  onClick={() =>
                                    onInspectPlayer({
                                      nickname: player.nickname,
                                      avatarId: player.avatarId,
                                      isBot: player.isBot,
                                      botGradeLabel: player.botGradeLabel,
                                      botRating: player.botRating,
                                      score: player.score,
                                      lives: player.lives,
                                    })
                                  }
                                >
                                  {player.nickname}
                                </button>
                              ) : (
                                <span className="fw-roster-row__nick">{player.nickname}</span>
                              )}
                              {player.isHost ? (
                                <Crown size={13} className="fw-roster-crown" aria-label="Host" />
                              ) : null}
                            </span>
                            {roleMeta.length > 0 ? (
                              <span className="fw-roster-row__meta">
                                {roleMeta.join(' · ')}
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <div className="fw-roster-row__right">
                          {player.isBot && iAmHost ? (
                            <CustomSelect
                              size="inline"
                              align="right"
                              ariaLabel={`Skill rank for ${player.nickname}`}
                              value={player.botTier ?? 'flare'}
                              disabled={isArming}
                              options={BOT_INLINE_OPTIONS}
                              onChange={(val) =>
                                onUpdateBotTier(player.id, val as BotTierId)
                              }
                              className="fw-bot-tier-inline-cselect"
                            />
                          ) : player.id === myPlayerId && !iAmHost ? (
                            <button
                              type="button"
                              className={
                                player.ready
                                  ? 'fw-icon-box-btn fw-icon-box-btn--active'
                                  : 'fw-icon-box-btn'
                              }
                              aria-pressed={player.ready}
                              aria-label={
                                player.ready
                                  ? 'Ready (click to cancel)'
                                  : 'Click to mark ready'
                              }
                              title={player.ready ? 'Ready (click to cancel)' : 'Mark ready'}
                              onClick={() => onSetReady(!player.ready)}
                            >
                              <Check size={16} aria-hidden="true" />
                            </button>
                          ) : (
                            <span
                              className={
                                player.ready
                                  ? 'fw-roster-status fw-roster-status--ready'
                                  : 'fw-roster-status'
                              }
                            >
                              {player.ready ? <Check size={13} aria-hidden="true" /> : null}
                              <span>{statusText}</span>
                            </span>
                          )}
                          {player.isBot && iAmHost ? (
                            <button
                              type="button"
                              className="fw-roster-remove"
                              aria-label={`Remove ${player.nickname}`}
                              title={`Remove ${player.nickname}`}
                              onClick={() => onRemoveBot(player.id)}
                              disabled={isArming}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>

            {settings ? (
              <section className="fw-lobby-card" aria-label="Match rules">
                <div className="fw-lobby-card__head">
                  <div className="fw-lobby-card__titlegroup">
                    <h2 className="fw-h3 fw-lobby-card__title">
                      <SlidersHorizontal size={16} aria-hidden="true" />
                      <span>Rules</span>
                    </h2>
                  </div>
                  {iAmHost ? (
                    <button
                      type="button"
                      className="fw-icon-box-btn"
                      onClick={() => onUpdateSettings(createRandomizedSettings(playerCount))}
                      disabled={isArming}
                      aria-label={`Randomize all rules for ${playerCount} or more players`}
                      title="Randomize rules"
                    >
                      <Shuffle size={16} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>

                <MatchRulesEditor
                  settings={settings}
                  isHost={iAmHost}
                  playerCount={playerCount}
                  onUpdateSettings={onUpdateSettings}
                />
              </section>
            ) : null}

            {iAmHost ? (
              <div className="fw-lobby-play-bar" aria-label="Host launch controls">
                <div
                  className={
                    isArming ? 'fw-play-timer-wrap fw-play-timer-wrap--arming' : 'fw-play-timer-wrap'
                  }
                >
                  {isArming && countdownDuration !== null ? (
                    <svg
                      key={armingKey ?? 'arming'}
                      className="fw-play-timer-svg"
                      viewBox="0 0 164 52"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <rect
                        x="2"
                        y="2"
                        width="160"
                        height="48"
                        rx="8"
                        className="fw-play-timer-track"
                      />
                      <rect
                        x="2"
                        y="2"
                        width="160"
                        height="48"
                        rx="8"
                        pathLength={100}
                        className="fw-play-timer-fill"
                        style={{ animationDuration: `${countdownDuration}ms` }}
                      />
                    </svg>
                  ) : null}
                  <button
                    type="button"
                    className={
                      me?.ready
                        ? 'fw-play-box fw-play-box--lg fw-play-box--active'
                        : 'fw-play-box fw-play-box--lg'
                    }
                    aria-pressed={me?.ready ?? false}
                    aria-label={
                      me?.ready
                        ? `Play armed (${readyCount} of ${playerCount} ready). Click to cancel, double-click to start immediately`
                        : `Play (${readyCount} of ${playerCount} ready). Click to arm seat, double-click to start immediately`
                    }
                    title="Click to ready/unready · Double-click to start match immediately"
                    onClick={handlePlayClick}
                    onDoubleClick={handlePlayDoubleClick}
                  >
                    <span>Play</span>
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <ShareRoomModal
            open={shareOpen}
            roomCode={snapshot.roomCode}
            myUid={uid}
            myName={myName ?? me?.nickname ?? 'Player'}
            myAvatarId={myAvatarId ?? me?.avatarId}
            social={social}
            onRefreshSocial={onRefreshSocial}
            onInviteToLobby={onInviteToLobby}
            onOpenPlayerModal={onInspectPlayer}
            onClose={() => setShareOpen(false)}
          />
        </>
      )}

      {lastError ? (
        <p className="fw-feedback-error" role="alert">
          {errorText(lastError)}
        </p>
      ) : null}
    </main>
  );
}
