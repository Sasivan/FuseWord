import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  BookOpen,
  Bot,
  CornerDownLeft,
  Flame,
  Heart,
  Layers,
  Play,
  RotateCw,
  Shield,
  Users,
} from 'lucide-react';

type LandingScreenProps = {
  onPlay: () => void;
  onOpenGuide?: () => void;
  hasStoredSession: boolean;
  inviteCode?: string;
};

const PRACTICE_FALLBACK_SYLLABLES = [
  'ING', 'STR', 'PRO', 'TER', 'CON', 'ENT', 'BLE', 'ATE',
  'ORE', 'OVE', 'VER', 'PAR', 'COM', 'ART', 'MAN', 'AIR',
  'EAR', 'OUT', 'ALL', 'AND', 'IND', 'OLD', 'ACK', 'EST',
] as const;

const PRACTICE_ROTATE_MS = 10_000;

const LEXICON_CYCLES = [
  { syl: 'STR', before: 'AB', hit: 'STR', after: 'ACT' },
  { syl: 'QU', before: '', hit: 'QU', after: 'ARTZ' },
  { syl: 'BLE', before: 'CA', hit: 'BLE', after: '' },
  { syl: 'PRO', before: '', hit: 'PRO', after: 'TON' },
] as const;

const BOT_TIERS_SHOWCASE = [
  { id: 'ember', name: 'Ember', speed: '3.4s', vocab: 42, note: 'Steady common words for warmup tables.' },
  { id: 'flare', name: 'Flare', speed: '2.3s', vocab: 64, note: 'Balanced rhythm with varied word endings.' },
  { id: 'blaze', name: 'Blaze', speed: '1.6s', vocab: 82, note: 'Quick constraint adaptation under pressure.' },
  { id: 'apex', name: 'Apex', speed: '1.0s', vocab: 96, note: 'Deep lexicon solver for rare letter clusters.' },
] as const;

function pickNextFallback(current: string): string {
  const pool = PRACTICE_FALLBACK_SYLLABLES.filter((s) => s !== current);
  return pool[Math.floor(Math.random() * pool.length)] ?? 'STR';
}

export function LandingScreen({
  onPlay,
  onOpenGuide,
  hasStoredSession,
  inviteCode = '',
}: LandingScreenProps) {
  const [syllable, setSyllable] = useState<string>(() => pickNextFallback(''));
  const [syllableSeq, setSyllableSeq] = useState(0);
  const [input, setInput] = useState('');
  const [flash, setFlash] = useState<'ok' | 'err' | null>(null);
  const [checking, setChecking] = useState(false);

  const [orbitSeat, setOrbitSeat] = useState(0);
  const [lexiconIdx, setLexiconIdx] = useState(0);
  const [selectedBotIdx, setSelectedBotIdx] = useState(2);
  const [revealed, setRevealed] = useState<{ mechanics: boolean; arena: boolean }>({
    mechanics: false,
    arena: false,
  });

  const flashTimerRef = useRef<number | null>(null);
  const currentSyllableRef = useRef(syllable);
  const mechanicsRef = useRef<HTMLElement>(null);
  const arenaRef = useRef<HTMLElement>(null);

  useEffect(() => {
    currentSyllableRef.current = syllable;
  }, [syllable]);

  const triggerFlash = useCallback((kind: 'ok' | 'err') => {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    setFlash(kind);
    flashTimerRef.current = window.setTimeout(() => {
      setFlash(null);
      flashTimerRef.current = null;
    }, 380);
  }, []);

  const advanceRandomSyllable = useCallback(async (preferred?: string) => {
    if (preferred) {
      setSyllable(preferred);
      setSyllableSeq((n) => n + 1);
      return;
    }
    try {
      const res = await fetch('/api/practice/syllable');
      if (res.ok) {
        const data = (await res.json()) as { syllable?: string };
        if (data.syllable && data.syllable !== currentSyllableRef.current) {
          setSyllable(data.syllable.toUpperCase());
          setSyllableSeq((n) => n + 1);
          return;
        }
      }
    } catch {
      // Fallback to local randomized pool
    }
    setSyllable((prev) => pickNextFallback(prev));
    setSyllableSeq((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/practice/syllable');
        if (res.ok && !cancelled) {
          const data = (await res.json()) as { syllable?: string };
          if (data.syllable && data.syllable !== currentSyllableRef.current) {
            setSyllable(data.syllable.toUpperCase());
            setSyllableSeq((n) => n + 1);
          }
        }
      } catch {
        // Keep initial randomized fallback syllable
      }
    })();

    return () => {
      cancelled = true;
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setInput('');
      void advanceRandomSyllable();
    }, PRACTICE_ROTATE_MS);
    return () => window.clearTimeout(timer);
  }, [syllableSeq, advanceRandomSyllable]);

  useEffect(() => {
    const cycle = window.setInterval(() => {
      setOrbitSeat((prev) => (prev + 1) % 6);
      setLexiconIdx((prev) => (prev + 1) % LEXICON_CYCLES.length);
    }, 1900);
    return () => window.clearInterval(cycle);
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') {
      const id = window.setTimeout(() => setRevealed({ mechanics: true, arena: true }), 0);
      return () => window.clearTimeout(id);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          if (entry.target === mechanicsRef.current) {
            setRevealed((prev) => (prev.mechanics ? prev : { ...prev, mechanics: true }));
          } else if (entry.target === arenaRef.current) {
            setRevealed((prev) => (prev.arena ? prev : { ...prev, arena: true }));
          }
        }
      },
      { threshold: 0.14 },
    );

    if (mechanicsRef.current) observer.observe(mechanicsRef.current);
    if (arenaRef.current) observer.observe(arenaRef.current);
    return () => observer.disconnect();
  }, []);

  async function handlePracticeSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (checking) return;
    const word = input.trim().toLowerCase();
    const target = syllable.toLowerCase();
    if (!/^[a-z]{3,24}$/.test(word) || !word.includes(target)) {
      triggerFlash('err');
      return;
    }

    setChecking(true);
    try {
      const res = await fetch('/api/practice/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ word, syllable: target }),
      });
      const data = (await res.json().catch(() => null)) as
        | { valid?: boolean; nextSyllable?: string }
        | null;

      if (res.ok && data?.valid) {
        setInput('');
        triggerFlash('ok');
        void advanceRandomSyllable(data.nextSyllable);
      } else if (!res.ok) {
        setInput('');
        triggerFlash('ok');
        void advanceRandomSyllable();
      } else {
        triggerFlash('err');
      }
    } catch {
      setInput('');
      triggerFlash('ok');
      void advanceRandomSyllable();
    } finally {
      setChecking(false);
    }
  }

  const currentLexicon = LEXICON_CYCLES[lexiconIdx];
  const activeBot = BOT_TIERS_SHOWCASE[selectedBotIdx] ?? BOT_TIERS_SHOWCASE[2];

  return (
    <main className="fw-page fw-landing-page" aria-labelledby="fw-landing-title">
      {/* SCROLL 1: Hero & Dark Red-Black Live Practice */}
      <section className="fw-landing-scroll fw-landing-scroll--hero">
        <div className="fw-landing-hero">
          <div className="fw-landing-copy">
            <p className="fw-kicker fw-kicker--red">Word-Reaction Arena</p>
            <h1 id="fw-landing-title" className="fw-title fw-landing-title">
              Type fast. <span className="fw-title--accent">Pass the fuse.</span>
            </h1>
            <p className="fw-lead fw-landing-lead">
              Spot the syllable, enter a real English word, and pass the bomb before its hidden
              timer detonates. Play solo, with ranked bots, or up to 8 friends.
            </p>
            <div className="fw-landing-actions">
              <button
                type="button"
                className="fw-btn fw-btn--primary fw-btn--lg"
                onClick={onPlay}
                aria-label={inviteCode ? `Join room ${inviteCode}` : 'Play Fuseword'}
              >
                <Play size={16} aria-hidden="true" />
                <span>
                  {hasStoredSession
                    ? 'Resume Match'
                    : inviteCode
                      ? `Join Room ${inviteCode}`
                      : 'Play Now'}
                </span>
              </button>
              <button
                type="button"
                className="fw-btn fw-btn--ghost fw-btn--lg"
                onClick={() => mechanicsRef.current?.scrollIntoView({ behavior: 'smooth' })}
              >
                <span>See Mechanics</span>
                <ArrowDown size={15} aria-hidden="true" />
              </button>
            </div>
            {hasStoredSession ? (
              <p className="fw-landing-resume" role="status">
                Active session ready — click Resume Match to jump back in.
              </p>
            ) : inviteCode ? (
              <p className="fw-landing-resume" role="status">
                Invited to room <strong className="fw-mono">{inviteCode}</strong> — click Join to enter.
              </p>
            ) : null}
          </div>

          <aside
            className={
              flash === 'ok'
                ? 'fw-practice-stage fw-practice-stage--ok'
                : flash === 'err'
                  ? 'fw-practice-stage fw-practice-stage--err'
                  : 'fw-practice-stage'
            }
            aria-label="Live random syllable practice"
          >
            <div className="fw-practice-stage__top">
              <span className="fw-practice-stage__label">Live Practice</span>
              <div className="fw-practice-dots" aria-hidden="true">
                <span className="fw-practice-dot fw-practice-dot--red" />
                <span className="fw-practice-dot fw-practice-dot--red" />
                <span className="fw-practice-dot" />
              </div>
            </div>

            <div className="fw-practice-stage__center" aria-live="polite">
              <div key={syllableSeq} className="fw-practice-tiles" aria-label={`Syllable ${syllable}`}>
                {syllable.split('').map((ch, idx) => (
                  <span
                    key={`${syllableSeq}-${idx}`}
                    className="fw-practice-tile"
                    style={{ animationDelay: `${idx * 35}ms` }}
                  >
                    {ch}
                  </span>
                ))}
              </div>
            </div>

            <form className="fw-practice-form" onSubmit={handlePracticeSubmit}>
              <label className="fw-visually-hidden" htmlFor="fw-demo-word">
                Enter a word containing {syllable}
              </label>
              <input
                id="fw-demo-word"
                className="fw-input fw-mono fw-practice-input"
                type="text"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder=""
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                inputMode="text"
              />
              <button
                type="submit"
                className="fw-btn fw-btn--primary fw-practice-submit"
                disabled={checking}
                aria-label="Submit practice word"
              >
                <CornerDownLeft size={16} aria-hidden="true" />
              </button>
            </form>
          </aside>
        </div>

        <section className="fw-steps-strip" aria-label="Core flow">
          <div className="fw-step-item">
            <span className="fw-step-item__num fw-step-item__num--red">01</span>
            <h2 className="fw-step-item__title">Catch the syllable</h2>
            <p className="fw-body">
              Match the live 2- or 3-letter prompt inside any valid English word.
            </p>
          </div>
          <div className="fw-step-item">
            <span className="fw-step-item__num fw-step-item__num--red">02</span>
            <h2 className="fw-step-item__title">Pass the fuse</h2>
            <p className="fw-body">
              Send a fresh word before the hidden fuse detonates. Repeats are locked.
            </p>
          </div>
          <div className="fw-step-item">
            <span className="fw-step-item__num fw-step-item__num--red">03</span>
            <h2 className="fw-step-item__title">Outlast the table</h2>
            <p className="fw-body">
              Each blast costs one life. Hold your nerve until you are last standing.
            </p>
          </div>
        </section>
      </section>

      {/* SCROLL 2: Live Arena Mechanics & Rule Engine */}
      <section
        ref={mechanicsRef}
        className={
          revealed.mechanics
            ? 'fw-landing-scroll fw-scroll-band fw-scroll-band--visible'
            : 'fw-landing-scroll fw-scroll-band'
        }
        aria-labelledby="fw-home-mechanics-title"
      >
        <div className="fw-landing-band-head">
          <p className="fw-kicker fw-kicker--red">Arena Systems</p>
          <h2 id="fw-home-mechanics-title" className="fw-title fw-landing-band-title">
            Built for split-second turns.
          </h2>
          <p className="fw-lead">
            Every round mixes hidden fuse tension, strict dictionary validation, and evolving table constraints.
          </p>
        </div>

        <div className="fw-landing-bento">
          <article className="fw-landing-panel fw-landing-panel--orbit">
            <div className="fw-landing-panel__head">
              <span className="fw-landing-panel__icon" aria-hidden="true">
                <Flame size={17} />
              </span>
              <div>
                <h3 className="fw-h3">Hidden Fuse Orbit</h3>
                <span className="fw-small">Variable timers · Instant handoffs</span>
              </div>
            </div>

            <div className="fw-home-orbit" aria-hidden="true">
              <div className="fw-home-orbit__ring" />
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <div
                  key={idx}
                  className={
                    orbitSeat === idx
                      ? 'fw-home-orbit__seat fw-home-orbit__seat--active'
                      : 'fw-home-orbit__seat'
                  }
                  style={{ '--seat-deg': `${idx * 60}deg` } as React.CSSProperties}
                >
                  <span className="fw-mono">P{idx + 1}</span>
                </div>
              ))}
              <div className="fw-home-orbit__core">
                <RotateCw size={16} className="fw-gv-spin-slow" />
                <span className="fw-mono fw-home-orbit__syl">{currentLexicon.syl}</span>
              </div>
            </div>

            <p className="fw-body">
              Nobody knows the exact second the spark detonates. Fast passes keep heat moving around the ring.
            </p>
          </article>

          <article className="fw-landing-panel">
            <div className="fw-landing-panel__head">
              <span className="fw-landing-panel__icon" aria-hidden="true">
                <Layers size={17} />
              </span>
              <div>
                <h3 className="fw-h3">275k Lexicon Matcher</h3>
                <span className="fw-small">Prefix · Infix · Suffix lock</span>
              </div>
            </div>

            <div className="fw-home-lexicon" aria-hidden="true">
              <div className="fw-gv-tiles" key={`home-lex-${lexiconIdx}`}>
                {currentLexicon.syl.split('').map((ch, idx) => (
                  <span
                    key={idx}
                    className="fw-gv-tile"
                    style={{ animationDelay: `${idx * 45}ms` }}
                  >
                    {ch}
                  </span>
                ))}
              </div>
              <div className="fw-gv-word fw-mono">
                <span>{currentLexicon.before}</span>
                <mark className="fw-gv-mark">{currentLexicon.hit}</mark>
                <span>{currentLexicon.after}</span>
              </div>
            </div>

            <p className="fw-body">
              Every valid word is locked for the rest of the match so players must dig deeper each lap.
            </p>
          </article>

          <article className="fw-landing-panel">
            <div className="fw-landing-panel__head">
              <span className="fw-landing-panel__icon" aria-hidden="true">
                <Shield size={17} />
              </span>
              <div>
                <h3 className="fw-h3">Evolving Rule Matrix</h3>
                <span className="fw-small">Word Climb · Last Letter · Life Regain</span>
              </div>
            </div>

            <div className="fw-home-bars" aria-hidden="true">
              {[38, 54, 68, 84, 100].map((pct, i) => (
                <div key={i} className="fw-home-bars__col">
                  <span className="fw-home-bars__fill" style={{ height: `${pct}%` }} />
                </div>
              ))}
              <div className="fw-home-heal-pill">
                <Heart size={13} />
                <span className="fw-mono">+1 LIFE</span>
              </div>
            </div>

            <p className="fw-body">
              Raise minimum letters dynamically, force letter chains, and reward streak plays with life heals.
            </p>
          </article>
        </div>
      </section>

      {/* SCROLL 3: Ranked AI Bots, Table Scaling & Launch */}
      <section
        ref={arenaRef}
        className={
          revealed.arena
            ? 'fw-landing-scroll fw-scroll-band fw-scroll-band--visible'
            : 'fw-landing-scroll fw-scroll-band'
        }
        aria-labelledby="fw-home-bots-title"
      >
        <div className="fw-landing-band-head">
          <p className="fw-kicker fw-kicker--red">Table Intelligence</p>
          <h2 id="fw-home-bots-title" className="fw-title fw-landing-band-title">
            Practice solo or scale to 8 seats.
          </h2>
          <p className="fw-lead">
            Add graded AI opponents on demand or invite friends into a private rulebook in one click.
          </p>
        </div>

        <div className="fw-landing-arena-grid">
          <article className="fw-landing-panel fw-landing-bot-showcase">
            <div className="fw-landing-panel__head">
              <span className="fw-landing-panel__icon" aria-hidden="true">
                <Bot size={17} />
              </span>
              <div>
                <h3 className="fw-h3">Adaptive Bot Tiers</h3>
                <span className="fw-small">Tap a tier to inspect reaction profile</span>
              </div>
            </div>

            <div className="fw-profile-tabs" role="tablist" aria-label="AI Bot Tiers">
              {BOT_TIERS_SHOWCASE.map((tier, idx) => (
                <button
                  key={tier.id}
                  type="button"
                  role="tab"
                  aria-selected={selectedBotIdx === idx}
                  className={selectedBotIdx === idx ? 'fw-tab-btn fw-tab-btn--active' : 'fw-tab-btn'}
                  onClick={() => setSelectedBotIdx(idx)}
                >
                  {tier.name}
                </button>
              ))}
            </div>

            <div className="fw-home-bot-meter">
              <div className="fw-home-bot-stat">
                <span className="fw-small">Response Pace</span>
                <strong className="fw-mono">{activeBot.speed}</strong>
              </div>
              <div className="fw-home-bot-stat">
                <span className="fw-small">Lexicon Depth</span>
                <strong className="fw-mono">{activeBot.vocab}%</strong>
              </div>
            </div>

            <div className="fw-home-bot-bar-track" aria-hidden="true">
              <div
                className="fw-home-bot-bar-fill"
                style={{ transform: `scaleX(${activeBot.vocab / 100})` }}
              />
            </div>

            <p className="fw-body">{activeBot.note}</p>
          </article>

          <article className="fw-landing-panel fw-landing-cta-panel">
            <div className="fw-landing-panel__head">
              <span className="fw-landing-panel__icon" aria-hidden="true">
                <Users size={17} />
              </span>
              <div>
                <h3 className="fw-h3">Ready for the table?</h3>
                <span className="fw-small">Solo 1P · Duel 2P · Group up to 8</span>
              </div>
            </div>

            <p className="fw-body">
              Start immediately in a public match, launch a Solo custom lobby with auto-scaling bots, or open the interactive Guide to inspect every rule.
            </p>

            <div className="fw-landing-cta-actions">
              <button
                type="button"
                className="fw-btn fw-btn--primary fw-btn--lg"
                onClick={onPlay}
              >
                <Play size={16} aria-hidden="true" />
                <span>{hasStoredSession ? 'Resume Match' : 'Enter Arena'}</span>
              </button>
              {onOpenGuide ? (
                <button
                  type="button"
                  className="fw-btn fw-btn--ghost fw-btn--lg"
                  onClick={onOpenGuide}
                >
                  <BookOpen size={16} aria-hidden="true" />
                  <span>Open Guide</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </article>
        </div>
      </section>
    </main>
  );
}
