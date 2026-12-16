import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

type SyllableTileProps = {
  syllable: string;
};

export function SyllableTile({ syllable }: SyllableTileProps) {
  const tileRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!tileRef.current) {
        return;
      }
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }

      gsap.fromTo(
        tileRef.current,
        { y: 8, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.18, ease: 'power2.out' },
      );
    },
    { scope: tileRef, dependencies: [syllable] },
  );

  return (
    <div className="fw-syllable" key={syllable} ref={tileRef} aria-label={`Syllable ${syllable}`}>
      {syllable.split('').map((letter, index) => (
        <span key={`${letter}-${index}`}>{letter}</span>
      ))}
    </div>
  );
}
