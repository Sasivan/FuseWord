import { useEffect, useRef } from 'react';

type LiquidSyllableTilesProps = {
  letters: string[];
  active: boolean;
  frozen?: boolean;
  durationMs: number | null;
  resetKey: string;
  ariaLabel: string;
};

type Bubble = {
  x: number; // normalized 0..1 across full row width
  y: number; // normalized 0..1 within liquid body
  r: number;
  speedX: number;
  phase: number;
  alpha: number;
};

type ThemeColors = {
  accent: string;
  accentHover: string;
  isLightAccent: boolean;
  fontFamily: string;
  fontSize: string;
  fontWeight: string;
};

type TileRect = {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  letter: string;
};

const COLUMNS = 32;
const TENSION = 0.044;
const DAMPING = 0.046;
const SPREAD = 0.26;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function parseColorRgb(raw: string): [number, number, number] | null {
  const value = raw.trim();
  if (!value) return null;
  if (value.startsWith('#')) {
    let hex = value.slice(1);
    if (hex.length === 3) {
      hex = hex
        .split('')
        .map((c) => c + c)
        .join('');
    }
    if (hex.length !== 6) return null;
    const r = Number.parseInt(hex.slice(0, 2), 16);
    const g = Number.parseInt(hex.slice(2, 4), 16);
    const b = Number.parseInt(hex.slice(4, 6), 16);
    if ([r, g, b].some(Number.isNaN)) return null;
    return [r, g, b];
  }
  const rgbMatch = value.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
  if (!rgbMatch) return null;
  return [
    clamp(Number(rgbMatch[1]), 0, 255),
    clamp(Number(rgbMatch[2]), 0, 255),
    clamp(Number(rgbMatch[3]), 0, 255),
  ];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const linear = [r, g, b].map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function readThemeColors(tileEl: HTMLElement | null): ThemeColors {
  const rootCs = getComputedStyle(document.documentElement);
  const accent = rootCs.getPropertyValue('--fw-accent').trim() || '#e5484d';
  const accentHover = rootCs.getPropertyValue('--fw-accent-hover').trim() || '#cf353b';
  const rgb = parseColorRgb(accent);
  const isLightAccent = (rgb ? relativeLuminance(rgb) : 0.2) > 0.36;
  const tileCs = tileEl ? getComputedStyle(tileEl) : null;
  return {
    accent,
    accentHover,
    isLightAccent,
    fontFamily: tileCs?.fontFamily || "'JetBrains Mono', ui-monospace, monospace",
    fontSize: tileCs?.fontSize || '19px',
    fontWeight: tileCs?.fontWeight || '700',
  };
}

function createBubbles(count: number): Bubble[] {
  const out: Bubble[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push({
      x: (i + 0.5) / count + (((i * 37) % 10) - 5) * 0.015,
      y: 0.24 + ((i * 53) % 100) * 0.0058,
      r: 1.1 + ((i * 19) % 8) * 0.19,
      speedX: 0.065 + ((i * 29) % 10) * 0.009,
      phase: i * 1.17,
      alpha: 0.18 + ((i * 17) % 10) * 0.016,
    });
  }
  return out;
}

function traceSharedWavePath(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseY: number,
  heights: Float32Array,
  offsetY: number,
  driftPhase: number,
  driftAmp: number,
) {
  ctx.beginPath();
  ctx.moveTo(-2, h + 4);
  const step = w / (COLUMNS - 1);
  for (let i = 0; i < COLUMNS; i += 1) {
    const x = i * step;
    const t = i / (COLUMNS - 1);
    const waveDrift = Math.sin(t * Math.PI * 2.1 - driftPhase) * driftAmp;
    const y = baseY + heights[i] + offsetY + waveDrift;
    if (i === 0) {
      ctx.lineTo(x, y);
    } else {
      const prevX = (i - 1) * step;
      const prevT = (i - 1) / (COLUMNS - 1);
      const prevDrift = Math.sin(prevT * Math.PI * 2.1 - driftPhase) * driftAmp;
      const prevY = baseY + heights[i - 1] + offsetY + prevDrift;
      ctx.quadraticCurveTo(prevX, prevY, (prevX + x) * 0.5, (prevY + y) * 0.5);
    }
  }
  const lastY =
    baseY +
    heights[COLUMNS - 1] +
    offsetY +
    Math.sin(Math.PI * 2.1 - driftPhase) * driftAmp;
  ctx.lineTo(w + 2, lastY);
  ctx.lineTo(w + 2, h + 4);
  ctx.closePath();
}

function traceCombinedTileClips(ctx: CanvasRenderingContext2D, rects: TileRect[]) {
  ctx.beginPath();
  for (let i = 0; i < rects.length; i += 1) {
    const b = rects[i];
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(b.x, b.y, b.w, b.h, b.r);
    } else {
      const r = Math.min(b.r, b.w * 0.5, b.h * 0.5);
      ctx.moveTo(b.x + r, b.y);
      ctx.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, r);
      ctx.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, r);
      ctx.arcTo(b.x, b.y + b.h, b.x, b.y, r);
      ctx.arcTo(b.x, b.y, b.x + b.w, b.y, r);
      ctx.closePath();
    }
  }
}

export function LiquidSyllableTiles({
  letters,
  active,
  frozen = false,
  durationMs,
  resetKey,
  ariaLabel,
}: LiquidSyllableTilesProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tileRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const colorsRef = useRef<ThemeColors | null>(null);
  const rectsRef = useRef<TileRect[]>([]);
  const lettersRef = useRef<string[]>(letters);
  const burnRef = useRef({
    active,
    frozen,
    durationMs: durationMs && durationMs > 0 ? durationMs : 5000,
    startedAt: 0,
    resetKey: '',
  });
  const simRef = useRef({
    heights: new Float32Array(COLUMNS),
    velocities: new Float32Array(COLUMNS),
    fill: 0,
    bubbles: createBubbles(10),
    time: 0,
    lastFrame: 0,
  });

  useEffect(() => {
    lettersRef.current = letters;
  }, [letters]);

  useEffect(() => {
    const dur = durationMs && durationMs > 0 ? durationMs : 5000;
    const prevKey = burnRef.current.resetKey;
    const keyChanged = prevKey !== resetKey;

    if (keyChanged) {
      burnRef.current = {
        active,
        frozen,
        durationMs: dur,
        startedAt: performance.now(),
        resetKey,
      };
      // Reset smoothly from bottom whenever a new syllable/turn starts.
      simRef.current.fill = 0;
      simRef.current.heights.fill(0);
      simRef.current.velocities.fill(0);
      if (active) {
        // Gentle synchronized ripple across the full tank as the fluid begins rising.
        for (let i = 0; i < COLUMNS; i += 1) {
          const norm = i / (COLUMNS - 1);
          simRef.current.velocities[i] = Math.sin(norm * Math.PI * 2) * 1.45;
        }
      }
    } else {
      const wasActive = burnRef.current.active;
      burnRef.current.active = active;
      burnRef.current.frozen = frozen;
      burnRef.current.durationMs = dur;
      if (active && !wasActive) {
        burnRef.current.startedAt = performance.now();
        simRef.current.fill = 0;
      }
    }
  }, [active, frozen, durationMs, resetKey]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;

    const measureTiles = () => {
      const wrapRect = wrap.getBoundingClientRect();
      width = Math.max(1, Math.round(wrapRect.width));
      height = Math.max(1, Math.round(wrapRect.height));
      dpr = clamp(window.devicePixelRatio || 1, 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);

      const nextRects: TileRect[] = [];
      const count = lettersRef.current.length;
      for (let i = 0; i < count; i += 1) {
        const el = tileRefs.current[i];
        if (!el) continue;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const border = parseFloat(cs.borderLeftWidth) || 1.5;
        const radius = Math.max(0, (parseFloat(cs.borderTopLeftRadius) || 7) - border * 0.7);
        nextRects.push({
          x: r.left - wrapRect.left + border,
          y: r.top - wrapRect.top + border,
          w: Math.max(1, r.width - border * 2),
          h: Math.max(1, r.height - border * 2),
          r: radius,
          letter: lettersRef.current[i] ?? '',
        });
      }
      rectsRef.current = nextRects;
      colorsRef.current = readThemeColors(tileRefs.current[0] ?? null);
    };

    measureTiles();

    const ro = new ResizeObserver(measureTiles);
    ro.observe(wrap);

    let themeRafId = 0;
    const refreshColors = () => {
      colorsRef.current = readThemeColors(tileRefs.current[0] ?? null);
    };
    const scheduleColorRefresh = () => {
      refreshColors();
      if (themeRafId) window.cancelAnimationFrame(themeRafId);
      themeRafId = window.requestAnimationFrame(() => {
        themeRafId = 0;
        refreshColors();
      });
    };

    const themeObserver = new MutationObserver(scheduleColorRefresh);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-accent'],
    });
    window.addEventListener('fuseword:theme-change', scheduleColorRefresh);

    const leftDeltas = new Float32Array(COLUMNS);
    const rightDeltas = new Float32Array(COLUMNS);

    let rafId = 0;
    let disposed = false;

    const drawFrame = () => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(drawFrame);

      try {
        const now = performance.now();
        const sim = simRef.current;
        const burn = burnRef.current;
        const rects = rectsRef.current;
        const colors = colorsRef.current ?? readThemeColors(tileRefs.current[0] ?? null);

        if (rects.length !== lettersRef.current.length && lettersRef.current.length > 0) {
          measureTiles();
        }

        if (sim.lastFrame === 0) sim.lastFrame = now;
        const dt = clamp((now - sim.lastFrame) / 1000, 0.001, 0.032);
        sim.lastFrame = now;
        sim.time += dt;

        // Target synchronized fill strictly bottom-to-top from the bomb's elapsed fuse time.
        let targetFill = 0;
        if (burn.frozen) {
          targetFill = sim.fill;
        } else if (burn.active && burn.durationMs > 0) {
          const elapsed = Math.max(0, now - burn.startedAt);
          targetFill = clamp(elapsed / burn.durationMs, 0, 1);
        } else {
          targetFill = 0;
        }

        // Smooth inertial approach (zero snap/teleport on turn switch or pause)
        const rate = burn.active ? 7.5 : 5.2;
        sim.fill += (targetFill - sim.fill) * clamp(dt * rate, 0, 1);
        if (Math.abs(targetFill - sim.fill) < 0.0015) sim.fill = targetFill;

        // Continuous shared wave surface physics across ALL boxes equally
        if (sim.fill > 0.008 && !burn.frozen) {
          const sloshAmp = sim.fill >= 0.96 ? 0.55 : 0.85;
          const slosh = Math.sin(sim.time * 2.8) * sloshAmp;
          sim.velocities[2] += slosh * dt * 8.5;
          sim.velocities[COLUMNS - 3] -= slosh * dt * 8.5;

          const rippleCenter = Math.round((COLUMNS - 1) * 0.5 + Math.sin(sim.time * 1.9) * (COLUMNS * 0.22));
          if (rippleCenter >= 2 && rippleCenter <= COLUMNS - 3) {
            sim.velocities[rippleCenter] += Math.sin(sim.time * 5.2) * 0.28 * dt * 9;
          }

          const maxAmp = 3.8;
          const maxVel = 4.2;
          for (let i = 0; i < COLUMNS; i += 1) {
            const force = -TENSION * sim.heights[i] - DAMPING * sim.velocities[i];
            sim.velocities[i] = clamp(sim.velocities[i] + force, -maxVel, maxVel);
            sim.heights[i] += sim.velocities[i];
            if (sim.heights[i] > maxAmp) {
              sim.heights[i] = maxAmp;
              if (sim.velocities[i] > 0) sim.velocities[i] *= -0.35;
            } else if (sim.heights[i] < -maxAmp) {
              sim.heights[i] = -maxAmp;
              if (sim.velocities[i] < 0) sim.velocities[i] *= -0.35;
            }
          }

          for (let pass = 0; pass < 3; pass += 1) {
            for (let i = 0; i < COLUMNS; i += 1) {
              if (i > 0) {
                leftDeltas[i] = SPREAD * (sim.heights[i] - sim.heights[i - 1]);
                sim.velocities[i - 1] = clamp(sim.velocities[i - 1] + leftDeltas[i] * 0.4, -maxVel, maxVel);
              }
              if (i < COLUMNS - 1) {
                rightDeltas[i] = SPREAD * (sim.heights[i] - sim.heights[i + 1]);
                sim.velocities[i + 1] = clamp(sim.velocities[i + 1] + rightDeltas[i] * 0.4, -maxVel, maxVel);
              }
            }
            for (let i = 0; i < COLUMNS; i += 1) {
              if (i > 0) sim.heights[i - 1] = clamp(sim.heights[i - 1] + leftDeltas[i] * 0.24, -maxAmp, maxAmp);
              if (i < COLUMNS - 1) sim.heights[i + 1] = clamp(sim.heights[i + 1] + rightDeltas[i] * 0.24, -maxAmp, maxAmp);
            }
          }

          for (let i = 0; i < sim.bubbles.length; i += 1) {
            const b = sim.bubbles[i];
            b.x += b.speedX * (0.85 + Math.sin(sim.time * 1.4 + b.phase) * 0.25) * dt;
            if (b.x > 1.08) b.x = -0.08;
          }
        }

        // Render shared water tank clipped simultaneously into every box
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);

        if (sim.fill <= 0.004 || rects.length === 0) return;

        ctx.save();
        // Clip strictly to the inner rounded rects of ALL syllable boxes at once
        traceCombinedTileClips(ctx, rects);
        ctx.clip();

        // Shared horizontal top & bottom across all boxes (they sit on the exact same row)
        const tankTop = rects[0].y;
        const tankBottom = rects[0].y + rects[0].h;
        const tankH = Math.max(1, tankBottom - tankTop);
        const headroom = 1.6;
        const brimBlend = clamp((sim.fill - 0.86) / 0.14, 0, 1);
        const baseY = clamp(
          tankBottom - tankH * sim.fill + brimBlend * headroom,
          tankTop + headroom,
          tankBottom,
        );
        const driftPhase = sim.time * 3.1;
        const driftAmp = clamp(sim.fill * 3.2, 0.9, 2.2) * (sim.fill >= 0.97 ? 0.65 : 1);

        // 1) Secondary back wave layer (depth parallax across all boxes)
        ctx.save();
        ctx.globalAlpha = 0.4;
        traceSharedWavePath(
          ctx,
          width,
          height,
          baseY,
          sim.heights,
          -1.8,
          driftPhase * 0.7 + 1.8,
          driftAmp * 1.1,
        );
        ctx.fillStyle = colors.accentHover;
        ctx.fill();
        ctx.restore();

        // 2) Main synchronized liquid water body across all boxes
        ctx.save();
        traceSharedWavePath(ctx, width, height, baseY, sim.heights, 0, driftPhase, driftAmp);
        ctx.clip();

        const bodyGrad = ctx.createLinearGradient(0, tankTop, 0, tankBottom);
        bodyGrad.addColorStop(0, colors.accent);
        bodyGrad.addColorStop(1, colors.accentHover);
        ctx.fillStyle = bodyGrad;
        ctx.fillRect(0, 0, width, height);

        // Moving left-to-right sheen across all boxes together
        const sloshShift = ((sim.time * 48) % (width * 2.2)) - width * 0.6;
        const sheenGrad = ctx.createLinearGradient(
          sloshShift - width * 0.4,
          0,
          sloshShift + width * 0.4,
          0,
        );
        sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        sheenGrad.addColorStop(
          0.5,
          colors.isLightAccent ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 255, 255, 0.18)',
        );
        sheenGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = sheenGrad;
        ctx.fillRect(0, 0, width, height);

        // Floating micro-bubbles drifting smoothly left-to-right across the shared tank
        const bodyH = Math.max(4, tankBottom - baseY);
        for (let i = 0; i < sim.bubbles.length; i += 1) {
          const b = sim.bubbles[i];
          const bx = b.x * width;
          const by = baseY + b.y * bodyH + Math.sin(sim.time * 2.4 + b.phase) * 2.2;
          if (by > baseY + 1 && by < tankBottom - 1) {
            ctx.save();
            ctx.globalAlpha = b.alpha;
            ctx.fillStyle = colors.isLightAccent ? 'rgba(17, 19, 21, 0.28)' : '#ffffff';
            ctx.beginPath();
            ctx.arc(bx, by, b.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }

        // 3) Crisp submerged letter in black clipped seamlessly to the rising wave boundary
        ctx.fillStyle = '#000000';
        ctx.font = `${colors.fontWeight} ${colors.fontSize} ${colors.fontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < rects.length; i += 1) {
          const tile = rects[i];
          const glyph = lettersRef.current[i] ?? tile.letter;
          ctx.fillText(glyph, tile.x + tile.w * 0.5, tile.y + tile.h * 0.5 + 0.5);
        }

        ctx.restore();

        // 4) Bright glossy meniscus line tracing the synchronized crest across all boxes
        if (sim.fill > 0.02) {
          ctx.save();
          ctx.beginPath();
          const step = width / (COLUMNS - 1);
          for (let i = 0; i < COLUMNS; i += 1) {
            const x = i * step;
            const t = i / (COLUMNS - 1);
            const y = baseY + sim.heights[i] + Math.sin(t * Math.PI * 2.1 - driftPhase) * driftAmp;
            if (i === 0) {
              ctx.moveTo(x, y);
            } else {
              const prevX = (i - 1) * step;
              const prevT = (i - 1) / (COLUMNS - 1);
              const prevY =
                baseY + sim.heights[i - 1] + Math.sin(prevT * Math.PI * 2.1 - driftPhase) * driftAmp;
              ctx.quadraticCurveTo(prevX, prevY, (prevX + x) * 0.5, (prevY + y) * 0.5);
            }
          }
          ctx.strokeStyle = colors.isLightAccent
            ? 'rgba(255, 250, 224, 0.72)'
            : 'rgba(255, 255, 255, 0.56)';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.restore();
        }

        ctx.restore();
      } catch {
        // Keep animation loop alive across unexpected resize/theme races
      }
    };

    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      if (themeRafId) window.cancelAnimationFrame(themeRafId);
      ro.disconnect();
      themeObserver.disconnect();
      window.removeEventListener('fuseword:theme-change', scheduleColorRefresh);
    };
  }, [letters.length]);

  if (letters.length === 0) {
    return (
      <div className="fw-tac-syllable__tiles" aria-label={ariaLabel}>
        <span className="fw-tac-syllable__tile fw-tac-syllable__tile--empty">?</span>
      </div>
    );
  }

  return (
    <div
      ref={wrapRef}
      className="fw-tac-syllable__tiles fw-tac-syllable__tiles--liquid"
      aria-label={ariaLabel}
    >
      {letters.map((letter, index) => (
        <span
          key={`${index}-${letters.length}`}
          ref={(el) => {
            tileRefs.current[index] = el;
          }}
          className="fw-tac-syllable__tile fw-tac-syllable__tile--liquid"
        >
          <span className="fw-tac-syllable__glyph">{letter}</span>
        </span>
      ))}
      <canvas ref={canvasRef} className="fw-tac-syllable__liquid-canvas" aria-hidden="true" />
    </div>
  );
}
