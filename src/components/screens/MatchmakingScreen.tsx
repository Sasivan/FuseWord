import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, LogOut, Radar, UserPlus, Users } from 'lucide-react';
import type { ClientSnapshot } from '@fuseword/protocol';
import { getAvatarDataUri } from '../../lib/avatars.js';
import type { SocialState } from '../../lib/social.js';
import type { ProfileModalTarget } from '../PlayerProfileModal.js';
import { ShareRoomModal } from '../ShareRoomModal.js';

type MatchmakingScreenProps = {
  snapshot: ClientSnapshot;
  myPlayerId: string | null;
  myUid?: string | null;
  myName?: string;
  myAvatarId?: string;
  social?: SocialState;
  onRefreshSocial?: () => Promise<void> | void;
  onInviteToLobby?: (targetUid: string, targetName: string) => Promise<void> | void;
  onInspectPlayer?: (target: ProfileModalTarget) => void;
  onLeave: () => void;
};

export function MatchmakingScreen({
  snapshot,
  myPlayerId,
  myUid,
  myName,
  myAvatarId,
  social,
  onRefreshSocial,
  onInviteToLobby,
  onInspectPlayer,
  onLeave,
}: MatchmakingScreenProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const playerCount = snapshot.players.length;
  const minRequired = snapshot.minPlayersToStart;
  const maxPlayers = snapshot.settings.maxPlayers;
  const isArming = snapshot.phase === 'countdown';
  const countdownDuration = snapshot.countdownDurationMs;

  const armingKey =
    isArming && countdownDuration !== null
      ? `${snapshot.roomCode}:${countdownDuration}`
      : null;

  const [countdownState, setCountdownState] = useState<{
    key: string;
    left: number;
  } | null>(null);

  useEffect(() => {
    if (armingKey === null || countdownDuration === null) return;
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
      if (remaining <= 0) window.clearInterval(interval);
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

  const needed = Math.max(0, minRequired - playerCount);
  const fillPercent = Math.min(100, Math.round((playerCount / minRequired) * 100));

  function handleCopyCode() {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(snapshot.roomCode).catch(() => {});
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  }

  return (
    <main className="fw-page fw-matchmaking fw-stack" aria-labelledby="fw-matchmaking-title">
      <div className="fw-page-topbar">
        <div className="fw-nav-cluster">
          <button
            type="button"
            className="fw-icon-box-btn"
            onClick={onLeave}
            aria-label="Leave matchmaking and go back"
            title="Back"
          >
            <ArrowLeft size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      <section className="fw-card fw-matchmaking__card">
        <div className="fw-matchmaking__top">
          <div className="fw-matchmaking__status">
            <span
              className={
                isArming
                  ? 'fw-matchmaking__radar fw-matchmaking__radar--ready'
                  : 'fw-matchmaking__radar'
              }
              aria-hidden="true"
            >
              <Radar size={22} />
            </span>
            <div>
              <p className="fw-kicker">Random Public Lobby · {minRequired}–{maxPlayers} Players</p>
              <h1 id="fw-matchmaking-title" className="fw-h2">
                {isArming
                  ? `Match launching in ${countLeft ?? 5}s`
                  : 'Searching for players…'}
              </h1>
              <p className="fw-small">
                {isArming
                  ? `Minimum ${minRequired} players reached. Others can still join up to ${maxPlayers} before start.`
                  : `Waiting for ${needed} more ${needed === 1 ? 'player' : 'players'} to auto-start the match.`}
              </p>
            </div>
          </div>

          <div className="fw-matchmaking__controls">
            <div className="fw-matchmaking__code">
              <span className="fw-mono fw-matchmaking__code-text">{snapshot.roomCode}</span>
              <button
                type="button"
                className="fw-icon-box-btn"
                onClick={handleCopyCode}
                aria-label={copiedCode ? 'Room code copied' : 'Copy room code'}
                title={copiedCode ? 'Copied' : 'Copy code'}
              >
                {copiedCode ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              </button>
              <button
                type="button"
                className="fw-icon-box-btn"
                onClick={() => setShareOpen(true)}
                aria-label="Invite friends or share room link"
                title="Invite friends"
              >
                <UserPlus size={14} aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              className="fw-btn fw-btn--ghost fw-btn--sm"
              onClick={onLeave}
              aria-label="Leave matchmaking"
            >
              <LogOut size={14} aria-hidden="true" />
              <span>Leave</span>
            </button>
          </div>
        </div>

        <div className="fw-matchmaking__meter" role="status" aria-live="polite">
          <div className="fw-matchmaking__meter-row">
            <span className="fw-small">
              <Users size={13} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6 }} />
              <strong>{playerCount}</strong> of {minRequired} minimum joined · {maxPlayers} max seats
            </span>
            <span className={isArming ? 'fw-countdown-num fw-mono' : 'fw-mono fw-small'}>
              {isArming ? `${countLeft ?? 5}s` : `${playerCount}/${minRequired}`}
            </span>
          </div>
          <div className="fw-matchmaking__bar" aria-hidden="true">
            <div
              className={
                isArming
                  ? 'fw-matchmaking__bar-fill fw-matchmaking__bar-fill--ready'
                  : 'fw-matchmaking__bar-fill'
              }
              style={{ width: `${fillPercent}%` }}
            />
          </div>
        </div>

        <ul className="fw-matchmaking__slots" aria-label="Players in matchmaking lobby">
          {snapshot.players.map((player) => (
            <li key={player.id} className="fw-matchmaking__slot fw-matchmaking__slot--filled">
              <img
                src={getAvatarDataUri(player.avatarId)}
                alt=""
                className="fw-matchmaking__avatar"
              />
              <div className="fw-matchmaking__slot-info">
                <span className="fw-matchmaking__slot-name">
                  {player.nickname}
                  {player.id === myPlayerId ? ' (You)' : ''}
                </span>
                <span className="fw-matchmaking__slot-meta">
                  {player.isHost ? 'Room Lead' : 'Joined'}
                </span>
              </div>
              <span className="fw-matchmaking__check" aria-label="Connected">
                <Check size={13} aria-hidden="true" />
              </span>
            </li>
          ))}

          {Array.from({ length: Math.max(0, minRequired - playerCount) }, (_, idx) => (
            <li key={`open-${idx}`} className="fw-matchmaking__slot fw-matchmaking__slot--searching">
              <span className="fw-matchmaking__pulse" aria-hidden="true" />
              <div className="fw-matchmaking__slot-info">
                <span className="fw-matchmaking__slot-name">Searching…</span>
                <span className="fw-matchmaking__slot-meta">Waiting for random player</span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <ShareRoomModal
        open={shareOpen}
        roomCode={snapshot.roomCode}
        myUid={myUid}
        myName={myName}
        myAvatarId={myAvatarId}
        social={social}
        onRefreshSocial={onRefreshSocial}
        onInviteToLobby={onInviteToLobby}
        onOpenPlayerModal={onInspectPlayer}
        onClose={() => setShareOpen(false)}
      />
    </main>
  );
}
