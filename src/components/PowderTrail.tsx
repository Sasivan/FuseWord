import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';

type PowderTrailProps = {
  holderId: string | null;
  angleDeg: number;
  ring: 'one' | 'inner' | 'outer';
  exploded: boolean;
};

const RING_RADIUS: Record<PowderTrailProps['ring'], number> = {
  one: 228,
  inner: 140,
  outer: 232,
};

const END_TRIM: Record<PowderTrailProps['ring'], number> = {
  one: 36,
  inner: 28,
  outer: 36,
};

export function PowderTrail({ holderId, angleDeg, ring, exploded }: PowderTrailProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const drawRef = useRef<SVGPathElement>(null);
  const drawnKeyRef = useRef<string | null>(null);
  const [size, setSize] = useState({ width: 640, height: 640 });

  useEffect(() => {
    const node = svgRef.current;
    if (!node) return;

    const update = () => {
      const rect = node.getBoundingClientRect();
      const next = { width: Math.round(rect.width), height: Math.round(rect.height) };
      setSize((prev) =>
        prev.width === next.width && prev.height === next.height ? prev : next,
      );
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const visible = holderId !== null && !exploded;
  const radius = RING_RADIUS[ring];
  const angleRad = (angleDeg * Math.PI) / 180;
  const centre = { x: size.width / 2, y: size.height / 2 };
  const endRadius = radius - END_TRIM[ring];
  const end = {
    x: centre.x + endRadius * Math.sin(angleRad),
    y: centre.y - endRadius * Math.cos(angleRad),
  };
  const bow = ring === 'inner' ? 14 : 24;
  const control = {
    x: (centre.x + end.x) / 2 + bow * Math.cos(angleRad),
    y: (centre.y + end.y) / 2 + bow * Math.sin(angleRad),
  };
  const d = `M ${centre.x} ${centre.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`;
  const drawKey = `${holderId ?? 'none'}|${angleDeg}|${ring}`;

  useEffect(() => {
    const path = drawRef.current;
    if (!path || !visible) return;

    const length = path.getTotalLength();
    if (!length) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      gsap.set(path, { strokeDasharray: length, strokeDashoffset: 0 });
      drawnKeyRef.current = drawKey;
      return;
    }

    if (drawnKeyRef.current !== drawKey) {
      drawnKeyRef.current = drawKey;
      gsap.fromTo(
        path,
        { strokeDasharray: length, strokeDashoffset: length },
        { strokeDashoffset: 0, duration: 0.55, ease: 'power2.out', overwrite: true },
      );
    } else {
      gsap.set(path, { strokeDasharray: length, strokeDashoffset: 0, overwrite: true });
    }
  }, [d, drawKey, visible]);

  if (!visible) {
    return null;
  }

  return (
    <svg
      className="fw-arena__trail"
      ref={svgRef}
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio="none"
    >
      <path className="fw-arena__trail-powder" d={d} />
      <path className="fw-arena__trail-path" d={d} ref={drawRef} />
    </svg>
  );
}
