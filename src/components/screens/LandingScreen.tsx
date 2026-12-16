import { useCallback, useEffect, useRef, useState } from 'react';
import { CornerDownLeft, Play } from 'lucide-react';

type LandingScreenProps = {
  onPlay: () => void;
  hasStoredSession: boolean;
  inviteCode?: string;
};

const PRACTICE_FALLBACK_SYLLABLES = [
  'ING', 'STR', 'PRO', 'TER', 'CON', 'ENT', 'BLE', 'ATE',
  'ORE', 'OVE', 'VER', 'PAR', 'COM', 'ART', 'MAN', 'AIR',
  'EAR', 'OUT', 'ALL', 'AND', 'IND', 'OLD', 'ACK', 'EST',
] as const;

const PRACTICE_ROTATE_MS = 10_000;

function pickNextFallback(current: string): string {
  const pool = PRACTICE_FALLBACK_SYLLABLES.filter((s) => s !== current);
  return pool[Math.floor(Math.random() * pool.length)] ?? 'STR';
}

export function LandingScreen({ onPlay, hasStoredSession, inviteCode = '' }: LandingScreenProps) {
  const [syllable, setSyllable] = useState<string>(() => pickNextFallback(''));
  const [syllableSeq, setSyllableSeq] = useState(0);
  const [input, setInput] = useState('');
  const [flash, setFlash] = useState<'ok' | 'err' | null>(null);
  const [checking, setChecking] = useState(false);
  const flashTimerRef = useRef<number | null>(null);
  const currentSyllableRef = useRef(syllable);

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

  return (
    <main className="fw-page fw-landing-page" aria-labelledby="fw-landing-title">
      <section className="fw-landing-hero">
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
      </section>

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
    </main>
  );
}
