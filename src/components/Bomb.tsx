import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

type BombProps = {
  holderName: string;
  phase: 'idle' | 'passed' | 'exploded';
  showHolderLabel?: boolean;
};

export function Bomb({ holderName, phase, showHolderLabel = true }: BombProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const bombRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!bombRef.current) {
        return;
      }
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }

      if (phase === 'passed') {
        gsap
          .timeline()
          .to(bombRef.current, { y: -10, scale: 1.06, duration: 0.18, ease: 'power2.out' })
          .to(bombRef.current, { y: 0, scale: 1, duration: 0.24, ease: 'power2.inOut' });
      } else if (phase === 'exploded') {
        gsap
          .timeline()
          .to(bombRef.current, { scale: 1.18, duration: 0.12, ease: 'power2.out' })
          .to(bombRef.current, { scale: 0.72, duration: 0.2, ease: 'power2.in' })
          .to(bombRef.current, { scale: 0.25, opacity: 0.25, duration: 0.28, ease: 'power1.out' });
      }
    },
    { scope: wrapRef, dependencies: [phase] },
  );

  return (
    <div className="fw-bomb-wrap" data-phase={phase} ref={wrapRef}>
      <div className="fw-bomb" key={holderName} ref={bombRef} aria-hidden="true">
        <span className="fw-bomb__face">BOM</span>
        <span className="fw-bomb__fuse" />
        <span className="fw-bomb__spark" />
      </div>
      {showHolderLabel ? (
        <p className="fw-bomb__holder">
          Holding: <strong>{holderName}</strong>
        </p>
      ) : null}
    </div>
  );
}
