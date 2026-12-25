import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  CornerDownLeft,
  Flame,
  Heart,
  Layers,
  Play,
  Shield,
  Shuffle,
  Users,
  Zap,
} from 'lucide-react';
import { HomeFeedbackSection } from '../HomeFeedbackSection.js';
import { HomeLexiconWidget, HomeOrbitWidget } from '../HomeShowcaseWidgets.js';
import { API_BASE_URL } from '../../lib/socket.js';

gsap.registerPlugin(ScrollTrigger, useGSAP);

type LandingScreenProps = {
  onPlay: () => void;
  onOpenGuide?: () => void;
  hasStoredSession: boolean;
  inviteCode?: string;
  user?: User | null;
  displayName?: string;
  onRequestSignIn?: () => void;
};

const PRACTICE_FALLBACK_SYLLABLES = [
  'ING', 'STR', 'PRO', 'TER', 'CON', 'ENT', 'BLE', 'ATE',
  'ORE', 'OVE', 'VER', 'PAR', 'COM', 'ART', 'MAN', 'AIR',
  'EAR', 'OUT', 'ALL', 'AND', 'IND', 'OLD', 'ACK', 'EST',
  'ACT', 'AMP', 'ANG', 'ANK', 'APT', 'ARC', 'ARK', 'ARM',
  'ASH', 'ASP', 'AST', 'AVE', 'BAN', 'BAR', 'BAT', 'BED',
  'BEL', 'BEN', 'BER', 'BET', 'BIN', 'BIT', 'BLA', 'BLE',
  'BLI', 'BLO', 'BON', 'BOT', 'BOX', 'BRA', 'BRE', 'BRI',
  'BRO', 'BUR', 'BUS', 'BUT', 'CAL', 'CAM', 'CAN', 'CAP',
  'CAR', 'CAS', 'CAT', 'CHA', 'CHE', 'CHI', 'CHO', 'CLA',
  'CLE', 'CLI', 'CLO', 'COL', 'COP', 'COR', 'COT', 'CRA',
  'CRE', 'CRI', 'CRO', 'CRU', 'CUR', 'CUT', 'DAM', 'DAN',
  'DAR', 'DAT', 'DAY', 'DEA', 'DEL', 'DEN', 'DER', 'DES',
  'DIA', 'DIM', 'DIN', 'DIP', 'DIR', 'DIS', 'DOC', 'DON',
  'DRA', 'DRE', 'DRI', 'DRO', 'EAS', 'EAT', 'ECT', 'ELL',
  'EMP', 'ENG', 'ERA', 'ERN', 'ERS', 'ERT', 'ERY', 'ESS',
  'FAN', 'FAR', 'FAT', 'FEN', 'FER', 'FIL', 'FIN', 'FIR',
] as const;

const PRACTICE_ROTATE_MS = 10_000;

const fallbackRecentQueue: string[] = [];
const MAX_FALLBACK_HISTORY = 36;

function pickNextFallback(current: string): string {
  if (current && !fallbackRecentQueue.includes(current)) {
    fallbackRecentQueue.push(current);
    if (fallbackRecentQueue.length > MAX_FALLBACK_HISTORY) fallbackRecentQueue.shift();
  }
  const historySet = new Set(fallbackRecentQueue);
  const fresh = PRACTICE_FALLBACK_SYLLABLES.filter((s) => !historySet.has(s) && s !== current);
  const pool = fresh.length > 0 ? fresh : PRACTICE_FALLBACK_SYLLABLES.filter((s) => s !== current);
  const next = pool[Math.floor(Math.random() * pool.length)] ?? 'STR';
  fallbackRecentQueue.push(next);
  if (fallbackRecentQueue.length > MAX_FALLBACK_HISTORY) fallbackRecentQueue.shift();
  return next;
}

function splitWords(text: string, accent = false) {
  return text.split(' ').map((word, idx, arr) => (
    <span
      key={`${word}-${idx}`}
      className={accent ? 'fw-gsap-word fw-title--accent' : 'fw-gsap-word'}
    >
      {word}
      {idx < arr.length - 1 ? '\u00A0' : ''}
    </span>
  ));
}

function renderMatchedWord(word: string, syllable: string) {
  const clean = word.toUpperCase();
  const target = syllable.toUpperCase();
  const hit = clean.indexOf(target);
  if (hit === -1 || !target) return clean;
  return (
    <>
      <span>{clean.slice(0, hit)}</span>
      <mark className="fw-hero-live__mark">{clean.slice(hit, hit + target.length)}</mark>
      <span>{clean.slice(hit + target.length)}</span>
    </>
  );
}

export function LandingScreen({
  onPlay,
  onOpenGuide,
  inviteCode = '',
  user = null,
  displayName = 'Player',
  onRequestSignIn,
}: LandingScreenProps) {
  const [syllable, setSyllable] = useState<string>(() => pickNextFallback(''));
  const [syllableSeq, setSyllableSeq] = useState(0);
  const [input, setInput] = useState('');
  const [flash, setFlash] = useState<'ok' | 'err' | null>(null);
  const [streak, setStreak] = useState(0);
  const [burstKey, setBurstKey] = useState(0);

  const pageRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const flashTimerRef = useRef<number | null>(null);
  const currentSyllableRef = useRef(syllable);
  const syllableQueueRef = useRef<string[]>([]);

  useEffect(() => {
    currentSyllableRef.current = syllable;
  }, [syllable]);

  const triggerFlash = useCallback((kind: 'ok' | 'err') => {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    setFlash(kind);
    if (kind === 'ok') {
      setBurstKey((n) => n + 1);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setFlash(null);
      flashTimerRef.current = null;
    }, 460);
  }, []);

  const refillBuffer = useCallback(() => {
    if (syllableQueueRef.current.length >= 6) return;
    void fetch(`${API_BASE_URL}/api/practice/syllable`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { syllable?: string } | null) => {
        if (data?.syllable) {
          const syl = data.syllable.toUpperCase();
          if (!syllableQueueRef.current.includes(syl)) {
            syllableQueueRef.current.push(syl);
          }
        }
      })
      .catch(() => {});
  }, []);

  const advanceRandomSyllable = useCallback(
    (preferred?: string) => {
      let nextSyl = preferred?.toUpperCase();
      if (!nextSyl) {
        nextSyl =
          syllableQueueRef.current.shift() ||
          pickNextFallback(currentSyllableRef.current);
      }
      setSyllable(nextSyl);
      setSyllableSeq((n) => n + 1);
      refillBuffer();
    },
    [refillBuffer],
  );

  useEffect(() => {
    // Prime the syllable queue in background on mount
    refillBuffer();
    refillBuffer();
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, [refillBuffer]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setInput('');
      void advanceRandomSyllable();
    }, PRACTICE_ROTATE_MS);
    return () => window.clearTimeout(timer);
  }, [syllableSeq, advanceRandomSyllable]);

  useGSAP(
    () => {
      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) return;

      const tl = gsap.timeline({
        defaults: { ease: 'power3.out', force3D: true },
      });
      tl.from('.fw-hero-anim-word', {
        y: 22,
        opacity: 0,
        duration: 0.5,
        stagger: 0.045,
        clearProps: 'transform,opacity',
      })
        .from(
          '.fw-hero-anim-fade',
          {
            y: 14,
            opacity: 0,
            duration: 0.42,
            stagger: 0.06,
            clearProps: 'transform,opacity',
          },
          '-=0.3',
        )
        .from(
          '.fw-hero-anim-stage',
          {
            scale: 0.96,
            y: 14,
            opacity: 0,
            duration: 0.52,
            clearProps: 'transform,opacity',
          },
          '-=0.38',
        );

      gsap.from('.fw-step-item', {
        y: 20,
        opacity: 0,
        duration: 0.44,
        stagger: 0.07,
        ease: 'power2.out',
        force3D: true,
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: '.fw-steps-strip',
          start: 'top 90%',
          once: true,
        },
      });

      const bands = gsap.utils.toArray<HTMLElement>('[data-scroll-band]');
      bands.forEach((band) => {
        const words = band.querySelectorAll('.fw-gsap-word');
        const cards = band.querySelectorAll('.fw-landing-panel');

        if (words.length > 0) {
          gsap.from(words, {
            y: 18,
            opacity: 0,
            duration: 0.44,
            stagger: 0.032,
            ease: 'power3.out',
            force3D: true,
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: band,
              start: 'top 86%',
              once: true,
            },
          });
        }

        if (cards.length > 0) {
          gsap.from(cards, {
            y: 22,
            opacity: 0,
            duration: 0.46,
            stagger: 0.075,
            ease: 'power2.out',
            force3D: true,
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: band,
              start: 'top 82%',
              once: true,
            },
          });
        }
      });
    },
    { scope: pageRef },
  );

  function handlePracticeSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const word = input.trim().toLowerCase();
    const target = syllable.toLowerCase();
    if (!/^[a-z]{3,24}$/.test(word) || !word.includes(target)) {
      setStreak(0);
      triggerFlash('err');
      return;
    }

    // Instant zero-latency response: clear input and advance syllable immediately
    setInput('');
    setStreak((s) => s + 1);
    triggerFlash('ok');
    advanceRandomSyllable();
    inputRef.current?.focus();

    // Verify asynchronously in background against English dictionary
    void fetch(`${API_BASE_URL}/api/practice/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ word, syllable: target }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { valid?: boolean; nextSyllable?: string } | null) => {
        if (data && data.valid === false) {
          setStreak(0);
          triggerFlash('err');
        } else if (data?.nextSyllable) {
          const s = data.nextSyllable.toUpperCase();
          if (!syllableQueueRef.current.includes(s)) {
            syllableQueueRef.current.push(s);
          }
        }
      })
      .catch(() => {});
  }

  const trimmedInput = input.trim().toUpperCase();
  const hasMatch = trimmedInput.length > 0 && trimmedInput.includes(syllable.toUpperCase());

  return (
    <main ref={pageRef} className="fw-page fw-landing-page" aria-labelledby="fw-landing-title">
      {/* HERO: Editorial Headline + Interactive Live Syllable Arena */}
      <section className="fw-landing-scroll fw-landing-scroll--hero">
        <div className="fw-landing-hero fw-landing-hero--interactive">
          <div className="fw-landing-copy">
            <h1 id="fw-landing-title" className="fw-title fw-landing-title">
              <span className="fw-gsap-word fw-hero-anim-word">Type&nbsp;</span>
              <span className="fw-gsap-word fw-hero-anim-word">fast.&nbsp;</span>
              <span className="fw-gsap-word fw-hero-anim-word fw-title--accent">Pass&nbsp;</span>
              <span className="fw-gsap-word fw-hero-anim-word fw-title--accent">the&nbsp;</span>
              <span className="fw-gsap-word fw-hero-anim-word fw-title--accent">fuse.</span>
            </h1>
            <p className="fw-body fw-landing-lead fw-hero-anim-fade">
              A real-time syllable word game where a hidden fuse ticks around the table. Spot the
              prompt, type a valid English word, and pass the pressure before it detonates.
            </p>
            <div className="fw-landing-actions fw-hero-anim-fade">
              <button
                type="button"
                className="fw-btn fw-btn--primary fw-btn--lg"
                onClick={onPlay}
                aria-label={inviteCode ? `Join room ${inviteCode}` : 'Play Roche'}
              >
                <Play size={16} aria-hidden="true" />
                <span>{inviteCode ? `Join ${inviteCode}` : 'Play Now'}</span>
              </button>
              {onOpenGuide ? (
                <button
                  type="button"
                  className="fw-btn fw-btn--ghost fw-btn--lg"
                  onClick={onOpenGuide}
                >
                  <BookOpen size={16} aria-hidden="true" />
                  <span>Guide</span>
                </button>
              ) : null}
            </div>
            {inviteCode ? (
              <p className="fw-landing-resume fw-hero-anim-fade" role="status">
                Room <strong className="fw-mono">{inviteCode}</strong>
              </p>
            ) : null}
          </div>

          <aside
            className={[
              'fw-hero-live',
              'fw-hero-anim-stage',
              flash === 'ok' ? 'fw-hero-live--ok' : '',
              flash === 'err' ? 'fw-hero-live--err' : '',
              hasMatch ? 'fw-hero-live--match' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            aria-label="Live syllable challenge"
            onClick={() => inputRef.current?.focus()}
          >
            {burstKey > 0 ? (
              <span key={`burst-${burstKey}`} className="fw-hero-live__burst" aria-hidden="true" />
            ) : null}

            <div className="fw-hero-live__head">
              <span className="fw-hero-live__badge">
                <Flame size={14} aria-hidden="true" />
                <span>Live</span>
              </span>
              <div className="fw-hero-live__tools">
                {streak > 0 ? (
                  <span key={`streak-${streak}`} className="fw-hero-live__streak fw-mono">
                    <Zap size={12} aria-hidden="true" />
                    <span>{streak}</span>
                  </span>
                ) : null}
                <button
                  type="button"
                  className="fw-hero-live__shuffle"
                  onClick={(e) => {
                    e.stopPropagation();
                    setInput('');
                    void advanceRandomSyllable();
                    inputRef.current?.focus();
                  }}
                  aria-label="Next syllable"
                  title="Next syllable"
                >
                  <Shuffle size={14} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="fw-hero-live__stage" aria-live="polite">
              <div className="fw-hero-live__halo" aria-hidden="true" />
              <div key={syllableSeq} className="fw-hero-live__tiles" aria-label={`Syllable ${syllable}`}>
                {syllable.split('').map((ch, idx) => (
                  <span
                    key={`${syllableSeq}-${idx}`}
                    className={
                      hasMatch
                        ? 'fw-hero-live__tile fw-hero-live__tile--lit'
                        : 'fw-hero-live__tile'
                    }
                    style={{ animationDelay: `${idx * 55}ms` }}
                  >
                    {ch}
                  </span>
                ))}
              </div>
              <div className="fw-hero-live__preview fw-mono" aria-hidden="true">
                {trimmedInput ? renderMatchedWord(trimmedInput, syllable) : '\u00A0'}
              </div>
            </div>

            <div className="fw-hero-live__fuse" aria-hidden="true">
              <span
                key={`fuse-${syllableSeq}`}
                className="fw-hero-live__fuse-fill"
                style={{ animationDuration: `${PRACTICE_ROTATE_MS}ms` }}
              />
            </div>

            <form
              className="fw-practice-form"
              onSubmit={(e) => void handlePracticeSubmit(e)}
              onClick={(e) => e.stopPropagation()}
            >
              <label className="fw-visually-hidden" htmlFor="fw-demo-word">
                Word containing {syllable}
              </label>
              <input
                ref={inputRef}
                id="fw-demo-word"
                className="fw-input fw-mono fw-practice-input"
                type="text"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder={syllable}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                inputMode="text"
              />
              <button
                type="submit"
                className="fw-btn fw-btn--primary fw-practice-submit"
                aria-label="Submit word"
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
            <p className="fw-small">Every turn reveals a fresh 2–4 letter prompt at the center of the table.</p>
          </div>
          <div className="fw-step-item">
            <span className="fw-step-item__num fw-step-item__num--red">02</span>
            <h2 className="fw-step-item__title">Pass the fuse</h2>
            <p className="fw-small">Submit any valid, unused word containing that syllable to keep the fuse moving.</p>
          </div>
          <div className="fw-step-item">
            <span className="fw-step-item__num fw-step-item__num--red">03</span>
            <h2 className="fw-step-item__title">Outlast the table</h2>
            <p className="fw-small">Hold the bomb when the hidden timer runs out and you lose a life.</p>
          </div>
        </section>
      </section>

      {/* SCROLL 2: Arena Systems */}
      <section
        data-scroll-band
        className="fw-landing-scroll fw-scroll-band fw-scroll-band--visible"
        aria-labelledby="fw-home-mechanics-title"
      >
        <div className="fw-landing-band-head">
          <h2 id="fw-home-mechanics-title" className="fw-title fw-landing-band-title">
            {splitWords('Built for split-second turns.')}
          </h2>
          <p className="fw-body">
            Every round mixes hidden fuse timing, deep dictionary validation, and escalating rule
            shifts so no two matches play alike.
          </p>
        </div>

        <div className="fw-landing-bento">
          <article className="fw-landing-panel fw-landing-panel--orbit">
            <div className="fw-landing-panel__head">
              <span className="fw-landing-panel__icon" aria-hidden="true">
                <Flame size={17} />
              </span>
              <h3 className="fw-h3">Hidden Fuse Orbit</h3>
            </div>
            <p className="fw-small">
              The fuse length stays concealed while the active seat rotates around the ring. Every
              accepted word buys breathing room and raises the stakes.
            </p>

            <HomeOrbitWidget />
          </article>

          <article className="fw-landing-panel">
            <div className="fw-landing-panel__head">
              <span className="fw-landing-panel__icon" aria-hidden="true">
                <Layers size={17} />
              </span>
              <h3 className="fw-h3">275k Lexicon</h3>
            </div>
            <p className="fw-small">
              Server-verified English vocabulary with live substring highlighting and duplicate-word
              protection across the full match.
            </p>

            <HomeLexiconWidget />
          </article>

          <article className="fw-landing-panel">
            <div className="fw-landing-panel__head">
              <span className="fw-landing-panel__icon" aria-hidden="true">
                <Shield size={17} />
              </span>
              <h3 className="fw-h3">Evolving Rules</h3>
            </div>
            <p className="fw-small">
              Tune fuse speed, minimum word length, target mode, and alphabet recovery bonuses that
              reward full-letter streaks with an extra life.
            </p>

            <div className="fw-home-bars" aria-hidden="true">
              {[38, 54, 68, 84, 100].map((pct, i) => (
                <div key={i} className="fw-home-bars__col">
                  <span
                    className="fw-home-bars__fill"
                    style={{ transform: `scaleY(${pct / 100})` }}
                  />
                </div>
              ))}
              <div className="fw-home-heal-pill">
                <Heart size={13} />
                <span className="fw-mono">+1 LIFE</span>
              </div>
            </div>
          </article>
        </div>
      </section>

      {/* SCROLL 3: Play Solo or Together */}
      <section
        data-scroll-band
        className="fw-landing-scroll fw-scroll-band fw-scroll-band--visible"
        aria-labelledby="fw-home-bots-title"
      >
        <div className="fw-landing-band-head">
          <h2 id="fw-home-bots-title" className="fw-title fw-landing-band-title">
            {splitWords('Solo or up to 8 seats.')}
          </h2>
          <p className="fw-body">
            Warm up solo, jump straight into a live match, or host a private table for friends with custom rules.
          </p>
        </div>

        <div className="fw-landing-arena-grid">
          <article className="fw-landing-panel">
            <div className="fw-landing-panel__head">
              <span className="fw-landing-panel__icon" aria-hidden="true">
                <Bot size={17} />
              </span>
              <h3 className="fw-h3">Practice &amp; Private Tables</h3>
            </div>
            <p className="fw-small">
              Build your rhythm offline, tune every round rule in a custom lobby, and play at your own pace before stepping into live tables.
            </p>
          </article>

          <article className="fw-landing-panel fw-landing-cta-panel">
            <div className="fw-landing-panel__head">
              <span className="fw-landing-panel__icon" aria-hidden="true">
                <Users size={17} />
              </span>
              <h3 className="fw-h3">Enter Arena</h3>
            </div>
            <p className="fw-body">
              Play instantly as a guest with your saved handle, or sign in anytime to track match
              history, add friends, and send direct lobby invites.
            </p>

            <div className="fw-landing-cta-actions">
              <button
                type="button"
                className="fw-btn fw-btn--primary fw-btn--lg"
                onClick={onPlay}
              >
                <Play size={16} aria-hidden="true" />
                <span>Play Now</span>
              </button>
              {onOpenGuide ? (
                <button
                  type="button"
                  className="fw-btn fw-btn--ghost fw-btn--lg"
                  onClick={onOpenGuide}
                >
                  <BookOpen size={16} aria-hidden="true" />
                  <span>Guide</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </article>
        </div>
      </section>

      <HomeFeedbackSection
        user={user}
        displayName={displayName}
        onRequestSignIn={onRequestSignIn}
      />

      <footer className="fw-landing-footer" aria-label="Copyright and attributions">
        <span>© 2026 Roche</span>
        <div className="fw-landing-footer__links">
          <span>Avatars: DiceBear (CC BY 4.0 / CC0)</span>
          <span>Dictionary: an-array-of-english-words (MIT)</span>
          <span>Fonts: SIL OFL</span>
        </div>
      </footer>
    </main>
  );
}
