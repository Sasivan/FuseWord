import type { ClientPlayer } from '@fuseword/protocol';

type ResultScreenProps = {
  players: ClientPlayer[];
  myPlayerId: string | null;
  iWon: boolean;
  isHost: boolean;
  onRematch: () => void;
  onMenu: () => void;
  onLeave: () => void;
};

export function ResultScreen({
  players,
  myPlayerId,
  iWon,
  isHost,
  onRematch,
  onMenu,
  onLeave,
}: ResultScreenProps) {
  const me = players.find((p) => p.id === myPlayerId) ?? null;
  const standing = players.filter((p) => p.lives > 0);
  const eliminated = players.filter((p) => p.lives <= 0);
  const ordered = [...standing, ...eliminated];
  const winner = standing.length === 1 ? standing[0] : null;

  const headline = iWon ? 'Victory!' : winner ? `${winner.nickname} wins` : 'Match over';

  return (
    <main className="fw-page fw-page--medium fw-stack" aria-labelledby="fw-result-title">
      <div className="fw-stack-sm" style={{ textAlign: 'center', alignItems: 'center' }}>
        <p className="fw-kicker">Match complete</p>
        <h1
          id="fw-result-title"
          className={iWon ? 'fw-title fw-title--spark' : 'fw-title'}
        >
          {headline}
        </h1>
        {me ? (
          <p className="fw-lead" role="status">
            You finished with {me.lives} {me.lives === 1 ? 'life' : 'lives'} remaining.
          </p>
        ) : null}
      </div>

      <section className="fw-card fw-stack-sm" aria-labelledby="fw-result-standings">
        <h2 id="fw-result-standings" className="fw-h3">
          Final standings
        </h2>
        {ordered.length === 0 ? (
          <p className="fw-body">No standings available.</p>
        ) : (
          <ol className="fw-standings-list">
            {ordered.map((player, index) => {
              const isWinner = winner?.id === player.id;
              return (
                <li
                  key={player.id}
                  className={
                    isWinner
                      ? 'fw-standing-item fw-standing-item--winner'
                      : 'fw-standing-item'
                  }
                >
                  <div className="fw-standing-item__left">
                    <span className="fw-standing-item__rank">#{index + 1}</span>
                    <span>
                      {player.nickname}
                      {player.id === myPlayerId ? ' (You)' : ''}
                      {player.isBot ? ' · Bot' : ''}
                    </span>
                  </div>
                  <span className="fw-small fw-mono">
                    {player.lives > 0
                      ? `${player.lives} ${player.lives === 1 ? 'life' : 'lives'}`
                      : 'Eliminated'}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <div className="fw-lobby__actions" style={{ justifyContent: 'center' }}>
        {isHost ? (
          <button
            type="button"
            className="fw-btn fw-btn--primary fw-btn--lg"
            onClick={onRematch}
            aria-label="Return the room to the lobby and start a new match"
          >
            Play Again
          </button>
        ) : (
          <span className="fw-body" role="status">
            Waiting for the host to start a rematch…
          </span>
        )}
        <button
          type="button"
          className="fw-btn fw-btn--ghost"
          onClick={onMenu}
          aria-label="Back to the menu (leaves this room)"
        >
          Main Menu
        </button>
        <button
          type="button"
          className="fw-btn fw-btn--subtle"
          onClick={onLeave}
          aria-label="Leave this room and return to the start screen"
        >
          Leave Room
        </button>
      </div>
    </main>
  );
}
