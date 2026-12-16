import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { Bomb } from './Bomb.js';
import { SyllableTile } from './SyllableTile.js';

gsap.registerPlugin(useGSAP);

type BombHolderProps = {
  holderName: string;
  isMe: boolean;
  syllable: string | null;
  phase: 'idle' | 'passed' | 'exploded';
};

export function BombHolder({ holderName, isMe, syllable, phase }: BombHolderProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const ribbonRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!ribbonRef.current) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

      gsap.fromTo(
        ribbonRef.current,
        { scale: 0.92, opacity: 0.6 },
        { scale: 1, opacity: 1, duration: 0.22, ease: 'back.out(2)' },
      );
    },
    { scope: wrapRef, dependencies: [holderName] },
  );

  return (
    <div className={isMe ? 'fw-holder fw-holder--mine' : 'fw-holder'} ref={wrapRef}>
      <div className="fw-holder__ribbon" ref={ribbonRef} key={holderName}>
        <span className="fw-holder__label">Bomb holder</span>
        <span className="fw-holder__name">
          {holderName}
          {isMe ? ' — you' : ''}
        </span>
      </div>
      <Bomb holderName={holderName} phase={phase} showHolderLabel={false} />
      {syllable ? <SyllableTile syllable={syllable} /> : null}
    </div>
  );
}
