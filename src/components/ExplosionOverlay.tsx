import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

type ExplosionOverlayProps = {
  holderName: string;
  livesLeft: number;
  eliminated: boolean;
  forfeited?: boolean;
};

export function ExplosionOverlay({ holderName, livesLeft, eliminated, forfeited }: ExplosionOverlayProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }

      if (flashRef.current) {
        gsap.fromTo(
          flashRef.current,
          { opacity: 0 },
          {
            keyframes: [
              { opacity: 0.85, duration: 0.12, ease: 'power1.out' },
              { opacity: 0, duration: 0.36, ease: 'power1.out' },
            ],
          },
        );
      }

      if (panelRef.current) {
        gsap.fromTo(
          panelRef.current,
          { scale: 1.06 },
          { scale: 1, duration: 0.5, ease: 'power2.out' },
        );
      }
    },
    { scope: rootRef },
  );

  return (
    <div className="fw-explosion" role="alert" aria-live="assertive" ref={rootRef}>
      <div className="fw-explosion__flash" aria-hidden="true" ref={flashRef} />
      <div className="fw-explosion__panel" ref={panelRef}>
        <p className="fw-explosion__label">{forfeited ? 'Forfeit' : 'Explosion'}</p>
        <p className="fw-explosion__title">{forfeited ? 'OUT!' : 'BOOM!'}</p>
        <p className="fw-explosion__copy">
          {holderName}
          {forfeited
            ? ' stayed offline too long and forfeits.'
            : eliminated
              ? ' is eliminated.'
              : ' lost a life.'}
        </p>
        <p className="fw-explosion__copy">
          {eliminated
            ? 'No lives remaining.'
            : `${livesLeft} ${livesLeft === 1 ? 'life' : 'lives'} remaining.`}
        </p>
      </div>
    </div>
  );
}
