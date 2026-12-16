import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Eye,
  History,
  LogIn,
  RefreshCw,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import type { SessionHistoryItem } from '@fuseword/protocol';
import type { UserGameHistoryEntry } from '../../lib/cookies.js';
import { findMatchArchive } from '../../lib/matchArchive.js';

type HistoryScreenProps = {
  sessions: SessionHistoryItem[];
  joinedRoomCodes: string[];
  currentRoomCode?: string | null;
  connected: boolean;
  user: User | null;
  matchHistory: UserGameHistoryEntry[];
  onRejoin: (roomCode: string) => void;
  onRefreshSessions: () => void;
  onClearMatchHistory: () => void;
  onOpenMatchReplay: (matchId: string) => void;
  onOpenProfile: () => void;
  onBack: () => void;
};

type SessionFilter = 'all' | 'active' | 'over';

function phaseLabel(item: SessionHistoryItem): string {
  if (item.status === 'over') return 'Session Over';
  switch (item.phase) {
    case 'lobby':
      return item.roomMode === 'public' ? 'Searching' : 'In Lobby';
    case 'countdown':
      return 'Launching';
    case 'running':
      return item.round > 0 ? `Round ${item.round}` : 'In Match';
    case 'ended':
      return 'Rematch Lobby';
    default:
      return 'Active';
  }
}

function formatMatchDuration(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return mins > 0 ? `${mins}m ${rem}s` : `${rem}s`;
}

export function HistoryScreen({
  sessions,
  joinedRoomCodes,
  currentRoomCode,
  connected,
  user,
  matchHistory,
  onRejoin,
  onRefreshSessions,
  onClearMatchHistory,
  onOpenMatchReplay,
  onOpenProfile,
  onBack,
}: HistoryScreenProps) {
  const [filter, setFilter] = useState<SessionFilter>('all');
  const joinedSet = useMemo(() => new Set(joinedRoomCodes), [joinedRoomCodes]);

  const orderedSessions = useMemo(() => {
    const filtered = sessions.filter((item) => {
      if (filter === 'active') return item.status === 'active';
      if (filter === 'over') return item.status === 'over';
      return true;
    });
    return filtered.sort((a, b) => {
      if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
      const aMine = joinedSet.has(a.roomCode) ? 1 : 0;
      const bMine = joinedSet.has(b.roomCode) ? 1 : 0;
      if (aMine !== bMine) return bMine - aMine;
      return b.sessionSeq - a.sessionSeq;
    });
  }, [sessions, filter, joinedSet]);

  const activeCount = sessions.filter((s) => s.status === 'active').length;
  const overCount = sessions.filter((s) => s.status === 'over').length;

  return (
    <main className="fw-page fw-history-page fw-stack" aria-labelledby="fw-history-page-title">
      <div className="fw-page-topbar">
        <div className="fw-nav-cluster">
          <button
            type="button"
            className="fw-backlink"
            onClick={onBack}
            aria-label="Go back"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Back</span>
          </button>
        </div>

        <button
          type="button"
          className="fw-icon-box-btn"
          onClick={onRefreshSessions}
          disabled={!connected}
          aria-label="Refresh room history"
          title="Refresh sessions"
        >
          <RefreshCw size={15} aria-hidden="true" />
        </button>
      </div>

      <div className="fw-stack-sm">
        <p className="fw-kicker">Activity</p>
        <h1 id="fw-history-page-title" className="fw-title">
          Room & Match History
        </h1>
        <p className="fw-body">
          Rejoin live rooms directly, or click any saved match row to inspect its arena snapshot, survivors, and word log.
        </p>
      </div>

      <section className="fw-history" aria-label="Live and recent rooms">
        <div className="fw-history__head fw-history__head--wrap">
          <div className="fw-history__title-group">
            <h2 className="fw-h3 fw-history__title">
              <History size={16} aria-hidden="true" />
              <span>Room Sessions</span>
            </h2>
            <p className="fw-small">
              {activeCount} live · {overCount} ended
            </p>
          </div>

          <div className="fw-profile-tabs" role="tablist" aria-label="Filter room sessions">
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'all'}
              className={filter === 'all' ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
              onClick={() => setFilter('all')}
            >
              All
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'active'}
              className={filter === 'active' ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
              onClick={() => setFilter('active')}
            >
              Live ({activeCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'over'}
              className={filter === 'over' ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
              onClick={() => setFilter('over')}
            >
              Ended ({overCount})
            </button>
          </div>
        </div>

        {orderedSessions.length === 0 ? (
          <p className="fw-history__empty">
            {filter === 'active'
              ? 'No live rooms right now. Create a room or start a random match to see it here.'
              : filter === 'over'
                ? 'No ended rooms recorded in this server session yet.'
                : 'No room sessions recorded yet.'}
          </p>
        ) : (
          <ul className="fw-history__list">
            {orderedSessions.map((item) => {
              const isCurrent = currentRoomCode === item.roomCode;
              const isMine = joinedSet.has(item.roomCode);
              const isActive = item.status === 'active';
              const connectedHumans = item.connectedHumanCount ?? item.humanCount;
              const hasOfflineHumanSeat = connectedHumans < item.humanCount;
              const canDisplaceBot =
                (item.phase === 'lobby' || item.phase === 'countdown') &&
                item.maxPlayers >= 2 &&
                (item.botCount ?? 0) > 0;
              const canRejoinOwnSeat = isMine && hasOfflineHumanSeat;
              const isFull =
                item.playerCount >= item.maxPlayers &&
                !canRejoinOwnSeat &&
                !canDisplaceBot;

              return (
                <li
                  key={item.roomCode}
                  className={[
                    'fw-history-row',
                    isActive ? 'fw-history-row--active' : 'fw-history-row--over',
                    isCurrent ? 'fw-history-row--current' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <div className="fw-history-row__main">
                    <div className="fw-history-row__top">
                      <span className="fw-history-row__code fw-mono">{item.roomCode}</span>
                      <span className="fw-history-row__state">
                        {isActive ? 'LIVE' : 'OVER'}
                      </span>
                      <span className="fw-history-row__mode">
                        {item.roomMode === 'public' ? 'Random' : 'Private'}
                      </span>
                      {isMine ? <span className="fw-history-row__mine">Joined</span> : null}
                    </div>
                    <div className="fw-history-row__meta">
                      <span>{phaseLabel(item)}</span>
                      <span>·</span>
                      <span>Host: {item.hostName}</span>
                      <span>·</span>
                      <span>{item.constraintSummary}</span>
                      {item.winnerName && item.status === 'over' ? (
                        <>
                          <span>·</span>
                          <span>Winner: {item.winnerName}</span>
                        </>
                      ) : null}
                    </div>
                  </div>

                  <div className="fw-history-row__right">
                    {isActive ? (
                      <span className="fw-history-row__seats fw-mono" title="Players in session">
                        <Users size={12} aria-hidden="true" />
                        <span>
                          {item.playerCount}/{item.maxPlayers}
                        </span>
                      </span>
                    ) : null}

                    {isCurrent ? (
                      <button
                        type="button"
                        className="fw-btn fw-btn--primary fw-btn--sm"
                        onClick={onBack}
                        aria-label={`Return to current room ${item.roomCode}`}
                      >
                        Return
                      </button>
                    ) : isActive ? (
                      <button
                        type="button"
                        className="fw-btn fw-btn--ghost fw-btn--sm"
                        disabled={!connected || isFull}
                        onClick={() => onRejoin(item.roomCode)}
                        aria-label={`Rejoin live room ${item.roomCode}`}
                      >
                        <LogIn size={13} aria-hidden="true" />
                        <span>{isFull ? 'Full' : isMine ? 'Rejoin' : 'Join'}</span>
                      </button>
                    ) : (
                      <span className="fw-history-row__over-text">Ended</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="fw-card fw-stack" aria-label="Completed match history">
        <div className="fw-row-between">
          <div className="fw-stack-sm" style={{ gap: 2 }}>
            <h2 className="fw-h3 fw-history__title">
              <span>Completed Matches</span>
            </h2>
            <p className="fw-small">
              {user
                ? 'Saved to your account cookies and replay archive.'
                : 'Played as guest — saved locally and automatically synced when you sign in.'}
            </p>
          </div>
          {matchHistory.length > 0 ? (
            <button
              type="button"
              className="fw-icon-box-btn"
              onClick={onClearMatchHistory}
              aria-label="Clear saved match history"
              title="Clear history"
            >
              <Trash2 size={15} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {!user && matchHistory.length > 0 ? (
          <div className="fw-history-signin-box">
            <p className="fw-small">
              Sign in now to attach your {matchHistory.length} guest{' '}
              {matchHistory.length === 1 ? 'match' : 'matches'} to your cloud stats.
            </p>
            <button
              type="button"
              className="fw-btn fw-btn--ghost fw-btn--sm"
              onClick={onOpenProfile}
            >
              <UserCheck size={14} aria-hidden="true" />
              <span>Sign In & Sync</span>
            </button>
          </div>
        ) : null}

        {matchHistory.length === 0 ? (
          <p className="fw-history__empty">
            No completed matches recorded yet. Finish a match to save its final arena state and word log here.
          </p>
        ) : (
          <ul className="fw-cookie-history">
            {matchHistory.map((item) => {
              const hasArchive = findMatchArchive(item.id) !== null;
              return (
                <li
                  key={item.id}
                  role={hasArchive ? 'button' : undefined}
                  tabIndex={hasArchive ? 0 : undefined}
                  onClick={hasArchive ? () => onOpenMatchReplay(item.id) : undefined}
                  onKeyDown={
                    hasArchive
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onOpenMatchReplay(item.id);
                          }
                        }
                      : undefined
                  }
                  aria-label={
                    hasArchive
                      ? `Open snapshot for match ${item.roomCode}`
                      : undefined
                  }
                  className={[
                    'fw-cookie-history__item',
                    item.won ? 'fw-cookie-history__item--win' : '',
                    hasArchive ? 'fw-cookie-history__item--clickable' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <div className="fw-cookie-history__top">
                    <div className="fw-cookie-history__title-row">
                      <span className="fw-cookie-history__outcome">
                        {item.inProgress
                          ? 'In Progress'
                          : item.won
                            ? 'Victory'
                            : `Rank #${item.rank}/${item.totalPlayers}`}
                      </span>
                      <span className="fw-cookie-history__code fw-mono">
                        {item.roomCode}
                      </span>
                      <span className="fw-small">
                        {item.roomMode === 'public' ? 'Random' : 'Private'} · {item.constraints}
                      </span>
                    </div>
                    <div className="fw-cookie-history__actions">
                      <span className="fw-cookie-history__score fw-mono">
                        {item.score.toLocaleString('en-US')} pts
                      </span>
                      {hasArchive ? (
                        <span className="fw-cookie-history__snap-cue">
                          <Eye size={13} aria-hidden="true" />
                          <span>Snapshot</span>
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="fw-cookie-history__meta">
                    <span>{new Date(item.playedAt).toLocaleString()}</span>
                    <span>·</span>
                    <span>{item.rounds} {item.rounds === 1 ? 'round' : 'rounds'}</span>
                    <span>·</span>
                    <span>{item.wordsPlayed} {item.wordsPlayed === 1 ? 'word' : 'words'}</span>
                    {item.bestWord ? (
                      <>
                        <span>·</span>
                        <span className="fw-mono">
                          Best: {item.bestWord}
                          {item.bestWordPts ? ` (+${item.bestWordPts})` : ''}
                        </span>
                      </>
                    ) : null}
                    <span>·</span>
                    <span>{formatMatchDuration(item.durationSec)}</span>
                    <span>·</span>
                    <span>
                      {item.livesLeft > 0
                        ? `${item.livesLeft} ${item.livesLeft === 1 ? 'life' : 'lives'} left`
                        : 'Eliminated'}
                    </span>
                  </div>

                  {item.standings.length > 0 ? (
                    <div className="fw-cookie-history__standings">
                      {item.standings.map((player, idx) => (
                        <span key={`${item.id}-${player.name}-${idx}`} className="fw-cookie-history__player">
                          <span className="fw-mono">#{idx + 1}</span> {player.name}
                          {player.botLabel ? ` (${player.botLabel})` : ''}:{' '}
                          <span className="fw-mono">{player.score}</span>{' '}
                          <span className={player.lives > 0 ? 'fw-cookie-history__alive' : 'fw-cookie-history__out'}>
                            ({player.lives > 0 ? `${player.lives}♥` : 'Out'})
                          </span>
                        </span>
                      ))}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
