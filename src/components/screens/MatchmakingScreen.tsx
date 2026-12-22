import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Clock, LogOut, Radar, Share2, Users } from 'lucide-react';
import type { ClientSnapshot } from '@fuseword/protocol';
import { PlayerAvatar } from '../PlayerAvatar.js';
import type { SocialState } from '../../lib/social.js';
import type { ProfileModalTarget } from '../PlayerProfileModal.js';
import { ShareRoomModal } from '../ShareRoomModal.js';

type MatchmakingScreenProps = {
  snapshot: ClientSnapshot;
  myPlayerId: string | null;
  myUid?: string | null;
  myName?: string;
  myAvatarId?: string;
  isSignedIn?: boolean;
  social?: SocialState;
  onRefreshSocial?: () => Promise<void> | void;
  onInviteToLobby?: (targetUid: string, targetName: string) => Promise<void> | void;
  onInspectPlayer?: (target: ProfileModalTarget) => void;
  onRequestSignIn?: () => void;
  onLeave: () => void;
};

export function MatchmakingScreen({
  snapshot,
  myPlayerId,
  myUid,
  myName,
  myAvatarId,
  isSignedIn,
  social,
  onRefreshSocial,
  onInviteToLobby,
  onInspectPlayer,
  onRequestSignIn,
  onLeave,
}: MatchmakingScreenProps) {
  const signedIn = isSignedIn ?? Boolean(myUid);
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

  const searchElapsedSeed = snapshot.searchElapsedMs ?? 0;
  const [elapsedTick, setElapsedTick] = useState<{ key: string; sec: number }>({
    key: snapshot.roomCode,
    sec: Math.floor(searchElapsedSeed / 1000),
  });

  useEffect(() => {
    if (isArming) return;
    const baseMs = searchElapsedSeed;
    const startedAt = Date.now();
    const tick = () => {
      const totalSec = Math.floor((baseMs + Math.max(0, Date.now() - startedAt)) / 1000);
      setElapsedTick((prev) =>
        prev.key === snapshot.roomCode && prev.sec === totalSec
          ? prev
          : { key: snapshot.roomCode, sec: totalSec },
      );
    };
    const init = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(init);
      window.clearInterval(interval);
    };
  }, [snapshot.roomCode, searchElapsedSeed, isArming]);

  const elapsedSeconds =
    elapsedTick.key === snapshot.roomCode ? elapsedTick.sec : Math.floor(searchElapsedSeed / 1000);
  const elapsedLabel = `${Math.floor(elapsedSeconds / 60)}:${String(elapsedSeconds % 60).padStart(2, '0')}`;

  const fillPercent = Math.min(100, Math.round((playerCount / minRequired) * 100));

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
              <p className="fw-kicker">
                Public Lobby · Room <span className="fw-mono">{snapshot.roomCode}</span>
              </p>
              <h1 id="fw-matchmaking-title" className="fw-h2">
                {isArming
                  ? `Match launching in ${countLeft ?? 5}s`
                  : 'Searching for players…'}
              </h1>
              <p className="fw-small">
                {isArming
                  ? `Match locked in. Others can still join up to ${maxPlayers} before start.`
                  : 'Waiting for more players to join the table…'}
              </p>
            </div>
          </div>

          <div className="fw-matchmaking__controls">
            <div className="fw-matchmaking__timer fw-mono" aria-label={`Searching for ${elapsedLabel}`}>
              <Clock size={14} aria-hidden="true" />
              <span>{elapsedLabel}</span>
            </div>

            {playerCount < maxPlayers ? (
              <button
                type="button"
                className="fw-icon-box-btn"
                onClick={() => setShareOpen(true)}
                aria-label={signedIn ? 'Invite friends or share room link' : 'Share room code and link'}
                title={signedIn ? 'Share & invite friends' : 'Share room link'}
              >
                <Share2 size={15} aria-hidden="true" />
              </button>
            ) : null}

            <button
              type="button"
              className="fw-icon-box-btn"
              onClick={onLeave}
              aria-label="Leave matchmaking"
              title="Leave"
            >
              <LogOut size={15} aria-hidden="true" />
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
              <PlayerAvatar
                avatarId={player.avatarId}
                avatarUrl={player.avatarUrl}
                alt=""
                className="fw-matchmaking__avatar"
              />
              <div className="fw-matchmaking__slot-info">
                <span className="fw-matchmaking__slot-name">
                  {player.nickname}
                  {player.id === myPlayerId ? ' (You)' : ''}
                </span>
                <span className="fw-matchmaking__slot-meta">Joined</span>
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
                <span className="fw-matchmaking__slot-meta">Open seat</span>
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
        isSignedIn={signedIn}
        social={social}
        onRefreshSocial={onRefreshSocial}
        onInviteToLobby={onInviteToLobby}
        onOpenPlayerModal={onInspectPlayer}
        onRequestSignIn={() => {
          setShareOpen(false);
          onRequestSignIn?.();
        }}
        onClose={() => setShareOpen(false)}
      />
    </main>
  );
}
