import { memo, useEffect, useState } from 'react';
import { RotateCw } from 'lucide-react';

const LEXICON_CYCLES = [
  { syl: 'STR', before: 'AB', hit: 'STR', after: 'ACT' },
  { syl: 'QU', before: '', hit: 'QU', after: 'ARTZ' },
  { syl: 'BLE', before: 'CA', hit: 'BLE', after: '' },
  { syl: 'PRO', before: '', hit: 'PRO', after: 'TON' },
] as const;

const ORBIT_SEATS = [0, 1, 2, 3, 4, 5] as const;

export const HomeOrbitWidget = memo(function HomeOrbitWidget() {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setTick((prev) => prev + 1);
    }, 1900);
    return () => window.clearInterval(id);
  }, []);

  const orbitSeat = tick % 6;
  const syl = LEXICON_CYCLES[tick % LEXICON_CYCLES.length].syl;

  return (
    <div className="fw-home-orbit" aria-hidden="true">
      <div className="fw-home-orbit__ring" />
      {ORBIT_SEATS.map((idx) => (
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
        <span className="fw-mono fw-home-orbit__syl">{syl}</span>
      </div>
    </div>
  );
});

export const HomeLexiconWidget = memo(function HomeLexiconWidget() {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setIdx((prev) => (prev + 1) % LEXICON_CYCLES.length);
    }, 1900);
    return () => window.clearInterval(id);
  }, []);

  const current = LEXICON_CYCLES[idx];

  return (
    <div className="fw-home-lexicon" aria-hidden="true">
      <div className="fw-gv-tiles" key={`home-lex-${idx}`}>
        {current.syl.split('').map((ch, i) => (
          <span
            key={i}
            className="fw-gv-tile"
            style={{ animationDelay: `${i * 45}ms` }}
          >
            {ch}
          </span>
        ))}
      </div>
      <div className="fw-gv-word fw-mono">
        <span>{current.before}</span>
        <mark className="fw-gv-mark">{current.hit}</mark>
        <span>{current.after}</span>
      </div>
    </div>
  );
});
