import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { playSound, setSoundMuted } from '../lib/sounds.js';
import { Bomb } from './Bomb.js';
import { ExplosionOverlay } from './ExplosionOverlay.js';
import { PlayerRow, type PreviewPlayer } from './PlayerRow.js';
import { SyllableTile } from './SyllableTile.js';

type Phase = 'playing' | 'exploded';

const PLAYERS: PreviewPlayer[] = [
  { id: 'alex', name: 'Alex', lives: 3, isBot: false, connected: true },
  { id: 'sam', name: 'Sam', lives: 2, isBot: false, connected: true },
  { id: 'bot01', name: 'Bot01', lives: 3, isBot: true, connected: true },
];

gsap.registerPlugin(useGSAP);

const EXPLOSION_MS = 1200;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export function MatchPreview() {
  const [players, setPlayers] = useState<PreviewPlayer[]>(PLAYERS);
  const [holderId, setHolderId] = useState('alex');
  const [targetId, setTargetId] = useState('sam');
  const [syllable, setSyllable] = useState('ing');
  const [word, setWord] = useState('');
  const [feedback, setFeedback] = useState('');
  const [phase, setPhase] = useState<Phase>('playing');
  const [bombPhase, setBombPhase] = useState<'idle' | 'passed' | 'exploded'>('idle');
  const [muted, setMuted] = useState(true);
  const [lastExplosion, setLastExplosion] = useState<{
    name: string;
    livesLeft: number;
    eliminated: boolean;
  } | null>(null);
  const passTimer = useRef<number | undefined>(undefined);
  const stageRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const feedbackRef = useRef<HTMLParagraphElement>(null);

  const holder = players.find((player) => player.id === holderId) ?? players[0];

  // Sound starts muted: Howler stays muted until the player opts in.
  useEffect(() => {
    setSoundMuted(true);
  }, []);

  useEffect(() => {
    return () => {
      window.clearTimeout(passTimer.current);
    };
  }, []);

  const { contextSafe } = useGSAP({ scope: stageRef });

  function toggleSound() {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  }

  function rejectWith(message: string) {
    setFeedback(message);
    playSound('reject');
    shakeInput();
    pulseFeedback();
  }

  const runShakeTween = contextSafe((el: HTMLInputElement) => {
    gsap.fromTo(
      el,
      { x: -4 },
      { x: 4, duration: 0.05, repeat: 3, yoyo: true, ease: 'power1.inOut', clearProps: 'x' },
    );
  });

  const runPulseTween = contextSafe((el: HTMLParagraphElement) => {
    gsap.fromTo(
      el,
      { opacity: 0.4 },
      { opacity: 1, duration: 0.18, ease: 'power1.out' },
    );
  });

  function shakeInput() {
    if (!inputRef.current) {
      return;
    }
    if (window.matchMedia(REDUCED_MOTION_QUERY).matches) {
      return;
    }
    runShakeTween(inputRef.current);
  }

  function pulseFeedback() {
    if (!feedbackRef.current) {
      return;
    }
    if (window.matchMedia(REDUCED_MOTION_QUERY).matches) {
      return;
    }
    runPulseTween(feedbackRef.current);
  }

  function selectTarget(playerId: string) {
    setTargetId(playerId);
    setFeedback('');
  }

  function playPassAnimation() {
    const reduced = window.matchMedia(REDUCED_MOTION_QUERY).matches;

    if (reduced) {
      return;
    }

    setBombPhase('passed');
    window.clearTimeout(passTimer.current);
    passTimer.current = window.setTimeout(() => setBombPhase('idle'), 420);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const normalised = word.trim().toLowerCase();

    if (!normalised) {
      rejectWith('Type a word first.');
      return;
    }

    const target = players.find((player) => player.id === targetId);

    if (!target || target.id === holder.id || target.lives <= 0 || !target.connected) {
      rejectWith('Choose another player as the target.');
      return;
    }

    // Local preview feedback only: the server remains the authority for
    // dictionary, syllable and used-word checks (R-12), and no timing
    // value is generated or shown here (R-06).
    if (!/^[a-z]+$/.test(normalised)) {
      rejectWith('Lowercase letters only.');
      return;
    }
    if (normalised.length < 3) {
      rejectWith('Words need at least 3 letters.');
      return;
    }
    if (!normalised.includes(syllable)) {
      rejectWith(`Your word must contain ${syllable}.`);
      return;
    }

    const nextHolderId = target.id;

    setHolderId(nextHolderId);
    setWord('');
    setFeedback(`${normalised} accepted. The bomb is with ${target.name}.`);
    setSyllable((current) => (current === 'ing' ? 'at' : 'ing'));
    playSound('accept');
    playSound('pass');
    pulseFeedback();
    playPassAnimation();
  }

  function triggerExplosion() {
    if (phase !== 'playing') {
      return;
    }

    const nextPlayers = players.map((player) =>
      player.id === holder.id ? { ...player, lives: Math.max(0, player.lives - 1) } : player,
    );
    const nextHolder = nextPlayers.find((player) => player.id === holder.id)!;
    const eliminated = nextHolder.lives <= 0;
    const fallback = nextPlayers.find(
      (player) => player.id !== holder.id && player.lives > 0 && player.connected,
    );

    setLastExplosion({
      name: holder.name,
      livesLeft: nextHolder.lives,
      eliminated,
    });
    setPlayers(nextPlayers);
    setPhase('exploded');
    setBombPhase('exploded');
    setFeedback('');
    playSound('explosion');

    if (eliminated && fallback) {
      setHolderId(fallback.id);
      setTargetId(nextPlayers.find((player) => player.id === fallback.id)?.id ?? holder.id);
    }

    window.setTimeout(() => {
      setPhase('playing');
      setBombPhase('idle');
      setFeedback(
        eliminated
          ? `${holder.name} is out. The bomb is with ${
              fallback ? fallback.name : holder.name
            }.`
          : `${holder.name} lost a life and still holds the bomb.`,
      );
    }, EXPLOSION_MS);
  }

  return (
    <main className="fw-match">
      <header className="fw-match__top">
        <p className="fw-label">Live match preview</p>
        <button
          type="button"
          className="fw-sound"
          aria-pressed={muted}
          onClick={toggleSound}
        >
          Sound: {muted ? 'Off' : 'On'}
        </button>
      </header>

      <section className="fw-match__stage" aria-label="Bomb and current syllable" ref={stageRef}>
        <Bomb holderName={holder.name} phase={bombPhase} />
        <SyllableTile syllable={syllable} />
        <p className="fw-match__hint">
          Type a word containing the syllable, choose who gets the bomb, then send it.
        </p>

        <form className="fw-word-form" onSubmit={handleSubmit}>
          <label className="fw-word-form__label" htmlFor="preview-word">
            Your word
          </label>
          <input
            id="preview-word"
            ref={inputRef}
            className="fw-word-form__input"
            type="text"
            value={word}
            onChange={(event) => setWord(event.target.value)}
            placeholder="Type a word"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            inputMode="text"
            enterKeyHint="done"
          />
          <button type="submit" className="fw-btn fw-btn--rust">
            Send word
          </button>
        </form>

        <p className="fw-feedback" role="status" aria-live="polite" ref={feedbackRef}>
          {feedback}
        </p>
      </section>

      <section aria-labelledby="fw-players-heading">
        <h2 id="fw-players-heading" className="fw-players__heading">
          Players
        </h2>
        <p className="fw-players__sub">Choose the next holder, then send a valid word.</p>
        <ul className="fw-players">
          {players.map((player) => (
            <PlayerRow
              key={player.id}
              player={player}
              isHolder={player.id === holder.id}
              isTarget={player.id === targetId && player.id !== holder.id}
              onSelectTarget={selectTarget}
            />
          ))}
        </ul>
      </section>

      <div className="fw-preview-actions">
        <button type="button" className="fw-btn fw-btn--ghost" onClick={triggerExplosion}>
          Preview explosion
        </button>
        <p className="fw-preview-actions__note">
          Local preview only. The server is the authority for words and timing.
        </p>
      </div>

      {phase === 'exploded' && lastExplosion ? (
        <ExplosionOverlay
          holderName={lastExplosion.name}
          livesLeft={lastExplosion.livesLeft}
          eliminated={lastExplosion.eliminated}
        />
      ) : null}
    </main>
  );
}
