import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

export type PreviewPlayer = {
  id: string;
  name: string;
  lives: number;
  score?: number;
  avatarId?: string;
  avatarUrl?: string;
  isBot: boolean;
  botGradeLabel?: string;
  botLevel?: number;
  botCountry?: string;
  connected: boolean;
};

type PlayerRowProps = {
  player: PreviewPlayer;
  isHolder: boolean;
  isTarget: boolean;
  onSelectTarget: (playerId: string) => void;
};

export function Lives({
  lives,
  name,
  isHolder,
}: {
  lives: number;
  name: string;
  isHolder?: boolean;
}) {
  const rowRef = useRef<HTMLSpanElement>(null);
  const previousLives = useRef(lives);

  useGSAP(
    () => {
      if (!rowRef.current) {
        return;
      }
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        previousLives.current = lives;
        return;
      }
      if (lives >= previousLives.current) {
        previousLives.current = lives;
        return;
      }

      const glyphs = rowRef.current.querySelectorAll<HTMLElement>('.fw-life');
      const lost = glyphs[Math.max(0, lives)];

      if (lost) {
        gsap.fromTo(
          lost,
          { scale: 1.25 },
          { scale: 1, opacity: 0.34, duration: 0.3, ease: 'power2.out' },
        );
      }

      previousLives.current = lives;
    },
    { scope: rowRef, dependencies: [lives, name] },
  );

  const slots = [2, 1, 0];

  return (
    <span
      className="fw-lives"
      role="img"
      aria-label={`${name} has ${lives} of 3 lives remaining`}
      ref={rowRef}
    >
      {slots.map((index) => (
        <span
          key={index}
          className={index < lives ? 'fw-life fw-life--lit' : 'fw-life fw-life--out'}
          aria-hidden="true"
        >
          {index < lives ? (isHolder ? '◆' : '○') : '○'}
        </span>
      ))}
    </span>
  );
}

export function PlayerRow({ player, isHolder, isTarget, onSelectTarget }: PlayerRowProps) {
  const eliminated = player.lives <= 0;
  const selectable = !isHolder && !eliminated && player.connected;

  return (
    <li
      className={[
        'fw-player',
        isHolder ? 'fw-player--holder' : '',
        eliminated ? 'fw-player--out' : '',
        !player.connected && !eliminated ? 'fw-player--offline' : '',
        isTarget ? 'fw-player--target' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <button
        type="button"
        className="fw-player__main"
        disabled={!selectable}
        aria-pressed={isTarget}
        aria-label={
          isHolder
            ? `${player.name}, holding the bomb`
            : selectable
              ? `Pass the bomb to ${player.name}`
              : `${player.name}, ${eliminated ? 'eliminated' : 'offline'}`
        }
        onClick={() => onSelectTarget(player.id)}
      >
        <span className="fw-player__name">{player.name}</span>
        {isHolder ? <span className="fw-tag fw-tag--rust">Holding</span> : null}
        {player.isBot ? <span className="fw-tag">Bot</span> : null}
        {!player.connected && !eliminated ? <span className="fw-tag">Offline</span> : null}
        {eliminated ? <span className="fw-tag">Out</span> : null}
        {isTarget ? <span className="fw-tag fw-tag--mustard">Target</span> : null}
      </button>
      <Lives lives={Math.max(0, player.lives)} name={player.name} isHolder={isHolder} />
    </li>
  );
}
