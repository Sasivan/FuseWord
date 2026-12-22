import { useEffect, useRef } from 'react';

type LiquidPlayButtonProps = {
  size?: 'lg' | 'sm';
  armed: boolean;
  isArming: boolean;
  durationMs: number | null;
  armingKey: string | null;
  label?: string;
  ariaPressed?: boolean;
  ariaLabel?: string;
  title?: string;
  disabled?: boolean;
  onClick: () => void;
  onDoubleClick?: () => void;
};

type Droplet = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
};

type Bubble = {
  x: number; // normalized 0..1
  y: number; // normalized 0..1 within water body
  r: number;
  speedX: number;
  phase: number;
  alpha: number;
};

type ThemeColors = {
  accent: string;
  accentHover: string;
  accentInk: string;
  isLightAccent: boolean;
  text: string;
  fontFamily: string;
  fontSize: string;
  fontWeight: string;
  letterSpacing: string;
};

const COLUMNS = 28;
const TENSION = 0.044;
const DAMPING = 0.046;
const SPREAD = 0.26;
const DEFAULT_FILL_MS = 5000;
const BASE_DRAIN_MS = 2200;

type FluidMode = 'idle' | 'filling' | 'full' | 'draining';
type LocalIntent = { kind: 'arm' | 'disarm'; at: number } | null;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function easeFluidFill(t: number): number {
  const x = clamp(t, 0, 1);
  // Subtle S-curve blended with steady linear rate so the 5s fill starts visibly,
  // rises evenly across the full 5 seconds, and cushions softly into the top brim.
  const smooth = x * x * (3 - 2 * x);
  return x * 0.78 + smooth * 0.22;
}

function drainDipOffset(normX: number, dipStrength: number): number {
  if (dipStrength <= 0.01) return 0;
  // Positive Y goes downward: center pulls down like a draining funnel while
  // edges cling slightly higher against the side walls (surface tension).
  const center = Math.sin(normX * Math.PI);
  const edgeLift = Math.pow(Math.abs(normX * 2 - 1), 3);
  return (center * 1.15 - edgeLift * 0.45) * dipStrength;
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

function contrastInkForAccent(accent: string): { ink: string; isLightAccent: boolean } {
  const rgb = parseColorRgb(accent);
  const lum = rgb ? relativeLuminance(rgb) : 0.2;
  const isLightAccent = lum > 0.36;
  // Always turn the submerged Play label black across every theme when the liquid fills across it.
  // Contrast ratios on theme accents: crimson #e5484d ~5.0:1, light #dc2626 ~4.4:1,
  // amber #f59e0b ~10.6:1, emerald #10b981 ~8.9:1, cobalt #3b82f6 ~5.5:1.
  return {
    ink: '#000000',
    isLightAccent,
  };
}

function readThemeColors(el: HTMLElement): ThemeColors {
  const rootCs = getComputedStyle(document.documentElement);
  const btnCs = getComputedStyle(el);
  const accent = rootCs.getPropertyValue('--fw-accent').trim() || '#e5484d';
  const accentHover = rootCs.getPropertyValue('--fw-accent-hover').trim() || '#cf353b';
  const { ink: accentInk, isLightAccent } = contrastInkForAccent(accent);
  return {
    accent,
    accentHover,
    accentInk,
    isLightAccent,
    text: rootCs.getPropertyValue('--fw-text').trim() || '#f5f5f7',
    fontFamily: btnCs.fontFamily || "'Bricolage Grotesque', system-ui, sans-serif",
    fontSize: btnCs.fontSize || '15.5px',
    fontWeight: btnCs.fontWeight || '700',
    letterSpacing: btnCs.letterSpacing || '0.02em',
  };
}

function createBubbles(count: number): Bubble[] {
  const out: Bubble[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push({
      x: (i + 0.5) / count + ((i * 37) % 10 - 5) * 0.014,
      y: 0.22 + ((i * 53) % 100) * 0.0062,
      r: 1.4 + ((i * 19) % 10) * 0.22,
      speedX: 0.055 + ((i * 29) % 10) * 0.0085,
      phase: i * 1.17,
      alpha: 0.16 + ((i * 17) % 10) * 0.018,
    });
  }
  return out;
}

function traceWaveSurface(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseY: number,
  heights: Float32Array,
  offsetY: number,
  driftPhase: number,
  driftAmp: number,
  drainDip: number,
) {
  ctx.beginPath();
  ctx.moveTo(-2, h + 4);
  const step = w / (COLUMNS - 1);
  for (let i = 0; i < COLUMNS; i += 1) {
    const x = i * step;
    const t = i / (COLUMNS - 1);
    const waveDrift = Math.sin(t * Math.PI * 2.2 - driftPhase) * driftAmp;
    const dip = drainDipOffset(t, drainDip);
    const y = baseY + heights[i] + offsetY + waveDrift + dip;
    if (i === 0) {
      ctx.lineTo(x, y);
    } else {
      const prevX = (i - 1) * step;
      const prevT = (i - 1) / (COLUMNS - 1);
      const prevDrift = Math.sin(prevT * Math.PI * 2.2 - driftPhase) * driftAmp;
      const prevDip = drainDipOffset(prevT, drainDip);
      const prevY = baseY + heights[i - 1] + offsetY + prevDrift + prevDip;
      const midX = (prevX + x) * 0.5;
      const midY = (prevY + y) * 0.5;
      ctx.quadraticCurveTo(prevX, prevY, midX, midY);
    }
  }
  const lastY =
    baseY +
    heights[COLUMNS - 1] +
    offsetY +
    Math.sin(Math.PI * 2.2 - driftPhase) * driftAmp +
    drainDipOffset(1, drainDip);
  ctx.lineTo(w + 2, lastY);
  ctx.lineTo(w + 2, h + 4);
  ctx.closePath();
}

export function LiquidPlayButton({
  size = 'lg',
  armed,
  isArming,
  durationMs,
  armingKey,
  label = 'Play',
  ariaPressed,
  ariaLabel,
  title,
  disabled = false,
  onClick,
  onDoubleClick,
}: LiquidPlayButtonProps) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastArmingKeyRef = useRef<string | null>(null);
  const stateRef = useRef({
    size,
    armed,
    isArming,
    durationMs: durationMs && durationMs > 0 ? durationMs : DEFAULT_FILL_MS,
    label,
  });
  const simRef = useRef({
    heights: new Float32Array(COLUMNS),
    velocities: new Float32Array(COLUMNS),
    mode: (armed && !isArming ? 'full' : 'idle') as FluidMode,
    fill: armed && !isArming ? 1 : 0,
    fillVel: 0,
    fillStartTime: 0,
    fillDurationMs: DEFAULT_FILL_MS,
    drainDip: 0,
    pourAlpha: 0,
    droplets: [] as Droplet[],
    bubbles: createBubbles(size === 'lg' ? 10 : 7),
    dropTimer: 0,
    time: 0,
    lastFrame: 0,
    pointerPulseX: -1,
    pointerPulseStrength: 0,
    hovered: false,
    localIntent: null as LocalIntent,
    wasFull: armed && !isArming,
    wasPouring: false,
  });
  const colorsRef = useRef<ThemeColors | null>(null);

  const beginFill = (tNow: number, targetDurationMs: number) => {
    const sim = simRef.current;
    const dur = targetDurationMs > 0 ? targetDurationMs : DEFAULT_FILL_MS;
    const clampedFill = clamp(sim.fill, 0, 0.99);
    // Seamlessly continue rising from current fill height along the full 5s curve.
    sim.mode = 'filling';
    sim.fillDurationMs = dur;
    sim.fillStartTime = tNow - clampedFill * dur;
    sim.wasFull = false;
    sim.pourAlpha = Math.max(sim.pourAlpha, 0.25);
    if (sim.fill < 0.02) {
      sim.droplets = [];
      sim.fillVel = 0;
    }
    const mid = Math.floor(COLUMNS / 2);
    sim.velocities[mid] += 3.8;
    sim.velocities[mid - 1] += 2.1;
    sim.velocities[mid + 1] += 2.1;
    sim.velocities[mid - 2] -= 1.6;
    sim.velocities[mid + 2] -= 1.6;
  };

  const beginDrain = () => {
    const sim = simRef.current;
    if (sim.mode === 'idle' || sim.mode === 'draining') return;
    sim.mode = 'draining';
    sim.wasFull = false;
    sim.fillVel = Math.min(sim.fillVel, -0.06);
    // Central vortex pull-down + side wall bounce wave as liquid releases downward
    const mid = Math.floor(COLUMNS / 2);
    for (let i = 0; i < COLUMNS; i += 1) {
      const dist = Math.abs(i - mid) / mid;
      const pull = (1 - dist * dist) * 3.4 - dist * 1.4;
      sim.velocities[i] += pull;
    }
  };

  useEffect(() => {
    const dur = durationMs && durationMs > 0 ? durationMs : DEFAULT_FILL_MS;
    stateRef.current = {
      size,
      armed,
      isArming,
      durationMs: dur,
      label,
    };

    const sim = simRef.current;
    const tNow = performance.now();

    if (isArming) {
      sim.localIntent = null;
      if (lastArmingKeyRef.current !== armingKey) {
        lastArmingKeyRef.current = armingKey;
        if (sim.mode !== 'full') {
          beginFill(tNow, dur);
        }
      }
      return;
    }

    lastArmingKeyRef.current = null;

    // Respect immediate user click intent while click debounce / server roundtrip completes
    if (sim.localIntent) {
      const age = tNow - sim.localIntent.at;
      if (sim.localIntent.kind === 'arm' && armed) {
        sim.localIntent = null;
      } else if (sim.localIntent.kind === 'disarm' && !armed) {
        sim.localIntent = null;
      } else if (age < 1200) {
        return;
      } else {
        sim.localIntent = null;
      }
    }

    if (armed) {
      if (sim.mode === 'idle' || sim.mode === 'draining') {
        beginFill(tNow, DEFAULT_FILL_MS);
      }
    } else if (sim.mode === 'filling' || sim.mode === 'full') {
      beginDrain();
    }
  }, [size, armed, isArming, durationMs, armingKey, label]);

  useEffect(() => {
    const btn = btnRef.current;
    const canvas = canvasRef.current;
    if (!btn || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = false;

    let themeRafId = 0;
    const refreshColors = () => {
      colorsRef.current = readThemeColors(btn);
    };
    const scheduleColorRefresh = () => {
      refreshColors();
      if (themeRafId) window.cancelAnimationFrame(themeRafId);
      themeRafId = window.requestAnimationFrame(() => {
        themeRafId = 0;
        refreshColors();
      });
    };
    refreshColors();

    const themeObserver = new MutationObserver(() => {
      scheduleColorRefresh();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-accent'],
    });
    window.addEventListener('fuseword:theme-change', scheduleColorRefresh);

    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      const rect = btn.getBoundingClientRect();
      // Match the canvas padding-box (inset: 0) exactly so text and stream stay dead-center.
      width = Math.max(1, Math.round(btn.clientWidth || rect.width));
      height = Math.max(1, Math.round(btn.clientHeight || rect.height));
      dpr = clamp(window.devicePixelRatio || 1, 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      refreshColors();
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(btn);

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
      const st = stateRef.current;
      const colors = colorsRef.current ?? readThemeColors(btn);

      if (sim.lastFrame === 0) sim.lastFrame = now;
      const dt = clamp((now - sim.lastFrame) / 1000, 0.001, 0.032);
      sim.lastFrame = now;
      sim.time += dt;

      // Clear expired click intent cleanly once debounce + server roundtrip window passes
      if (sim.localIntent && now - sim.localIntent.at >= 1200) {
        const expiredKind = sim.localIntent.kind;
        sim.localIntent = null;
        if (expiredKind === 'arm' && !st.armed && !st.isArming) {
          beginDrain();
        } else if (expiredKind === 'disarm' && (st.armed || st.isArming)) {
          beginFill(now, st.isArming ? st.durationMs : DEFAULT_FILL_MS);
        }
      }

      // Advance fluid fill/drain dynamics (strict 5-second fill rule + gravity drain)
      let pouring = false;
      let draining = false;

      if (sim.mode === 'filling') {
        const elapsed = Math.max(0, now - sim.fillStartTime);
        const linearProgress = clamp(elapsed / sim.fillDurationMs, 0, 1);
        const targetFill = easeFluidFill(linearProgress);
        // Smooth inertial velocity tracking so rise feels weighty & never snaps
        const fillError = targetFill - sim.fill;
        sim.fillVel += (fillError * 8.5 - sim.fillVel * 5.2) * dt;
        sim.fill = clamp(sim.fill + sim.fillVel * dt, 0, 1);
        // Prevent lagging excessively behind the 5s clock
        if (Math.abs(targetFill - sim.fill) > 0.08) {
          sim.fill += (targetFill - sim.fill) * clamp(dt * 4, 0, 1);
        }
        // Taper pouring stream smoothly just before hitting full brim
        pouring = linearProgress < 0.965;
        if (linearProgress >= 1 && sim.fill >= 0.985) {
          sim.fill = 1;
          sim.fillVel = 0;
          sim.mode = 'full';
          pouring = false;
        }
      } else if (sim.mode === 'full') {
        sim.fill += (1 - sim.fill) * clamp(dt * 6, 0, 1);
        if (Math.abs(1 - sim.fill) < 0.002) sim.fill = 1;
        sim.fillVel = 0;
        pouring = false;
      } else if (sim.mode === 'draining') {
        draining = true;
        pouring = false;
        // Gravity-driven drain physics: accelerates naturally downward out of rest,
        // tapers smoothly with surface drag in the bottom 25%, matching ~BASE_DRAIN_MS from full.
        const maxDrainSpeed = 1000 / BASE_DRAIN_MS; // ~0.45 / s avg, peak slightly faster
        const desiredSpeed =
          sim.fill > 0.25
            ? maxDrainSpeed * 1.18
            : maxDrainSpeed * (0.28 + (sim.fill / 0.25) * 0.9);
        const gravityAccel = 1.9;
        sim.fillVel = Math.max(-desiredSpeed, sim.fillVel - gravityAccel * dt);
        sim.fill = Math.max(0, sim.fill + sim.fillVel * dt);

        if (sim.fill <= 0.003) {
          sim.fill = 0;
          sim.fillVel = 0;
          sim.mode = 'idle';
          sim.droplets = [];
          sim.heights.fill(0);
          sim.velocities.fill(0);
        }
      } else {
        sim.fill = 0;
        sim.fillVel = 0;
        pouring = false;
      }

      // Smooth center funnel dip when draining down (liquid clings to side walls)
      const targetDip = draining
        ? clamp(Math.sin(clamp(sim.fill, 0, 1) * Math.PI) * (st.size === 'lg' ? 6.8 : 5.2), 0, 7.2)
        : 0;
      sim.drainDip += (targetDip - sim.drainDip) * clamp(dt * (draining ? 7.5 : 5.5), 0, 1);
      if (sim.drainDip < 0.02) sim.drainDip = 0;

      // Smooth stream pinch-off alpha & trailing drop when pour stops
      const targetPourAlpha = pouring ? 1 : 0;
      sim.pourAlpha += (targetPourAlpha - sim.pourAlpha) * clamp(dt * (pouring ? 12 : 6.5), 0, 1);
      if (sim.pourAlpha < 0.01) sim.pourAlpha = 0;
      if (sim.wasPouring && !pouring && sim.fill > 0.02 && sim.fill < 0.97 && sim.droplets.length < 22) {
        // One final falling pinch-off droplet from the top nozzle
        sim.droplets.push({
          x: width * 0.5,
          y: 3,
          vx: (Math.sin(sim.time * 19) * 6),
          vy: 28,
          r: st.size === 'lg' ? 2.4 : 1.9,
          life: 0,
          maxLife: 0.45,
        });
      }
      sim.wasPouring = pouring;

      // Detect transition to full fill -> gentle settling slosh wave from left to right
      const isFull = sim.mode === 'full' || (sim.mode === 'filling' && sim.fill >= 0.985);
      if (isFull && !sim.wasFull && !reducedMotion) {
        sim.wasFull = true;
        for (let i = 0; i < COLUMNS; i += 1) {
          const norm = i / (COLUMNS - 1);
          sim.velocities[i] += Math.sin((norm - 0.5) * Math.PI) * 3.1;
        }
      } else if (sim.fill < 0.9) {
        sim.wasFull = false;
      }

      // Pointer hover ripple impulse
      if (sim.pointerPulseStrength > 0.01 && sim.fill > 0.06 && !reducedMotion) {
        const idx = clamp(Math.round(sim.pointerPulseX * (COLUMNS - 1)), 1, COLUMNS - 2);
        sim.velocities[idx] += sim.pointerPulseStrength * 0.95;
        sim.pointerPulseStrength *= 0.8;
      }

      // Physics step for 1D shallow-water spring surface
      if (!reducedMotion && (sim.fill > 0.008 || sim.droplets.length > 0)) {
        const mid = (COLUMNS - 1) * 0.5;
        if (pouring && sim.pourAlpha > 0.1) {
          // Oscillating dipole ripple at center-top impact so waves travel outward
          const centerIdx = Math.round(mid);
          const waveDrive = Math.sin(sim.time * 12) * 1.15 + Math.sin(sim.time * 20) * 0.45;
          const swayOffset = Math.round(Math.sin(sim.time * 5.8));
          const hitIdx = clamp(centerIdx + swayOffset, 3, COLUMNS - 4);
          sim.velocities[hitIdx] += (0.52 + waveDrive * 0.82) * dt * 15;
          sim.velocities[hitIdx - 2] -= (0.28 + waveDrive * 0.44) * dt * 12;
          sim.velocities[hitIdx + 2] -= (0.28 + waveDrive * 0.44) * dt * 12;

          // Spawn splash droplets leaping outward from stream impact
          sim.dropTimer -= dt;
          if (sim.dropTimer <= 0 && sim.droplets.length < 22) {
            sim.dropTimer = 0.065 + (sim.fill > 0.72 ? 0.025 : 0);
            const side = Math.sin(sim.time * 43) >= 0 ? 1 : -1;
            const impactY = clamp(height * (1 - sim.fill), 3, height - 3);
            sim.droplets.push({
              x: width * 0.5 + side * (2 + Math.abs(Math.cos(sim.time * 19)) * 4),
              y: impactY,
              vx: side * (24 + Math.abs(Math.sin(sim.time * 29)) * 46),
              vy: -(48 + Math.abs(Math.cos(sim.time * 23)) * 52),
              r: 1.3 + Math.abs(Math.sin(sim.time * 31)) * 1.3,
              life: 0,
              maxLife: 0.44 + Math.abs(Math.sin(sim.time * 11)) * 0.18,
            });
          }
        } else if (draining && sim.fill > 0.03) {
          // Lively receding slosh as water drains downward under gravity
          const speedScale = clamp(Math.abs(sim.fillVel) * 2.2, 0.4, 1.35);
          const drainSlosh = Math.sin(sim.time * 4.4) * 1.35 * speedScale;
          sim.velocities[2] += drainSlosh * dt * 10;
          sim.velocities[COLUMNS - 3] -= drainSlosh * dt * 10;
          const centerDipImpulse = Math.cos(sim.time * 6.2) * 0.55 * speedScale;
          const cIdx = Math.round(mid);
          sim.velocities[cIdx] += centerDipImpulse * dt * 9;
        } else if (isFull) {
          // Subtle continuous left-to-right slosh driving floating physics
          const sloshForce = Math.sin(sim.time * 2.15) * 0.55;
          sim.velocities[2] += sloshForce * dt * 8;
          sim.velocities[COLUMNS - 3] -= sloshForce * dt * 8;
        } else if (sim.fill > 0.01) {
          const amp = sim.hovered ? 0.95 : 0.52;
          const sloshForce = Math.sin(sim.time * 2.6) * amp;
          sim.velocities[2] += sloshForce * dt * 9;
          sim.velocities[COLUMNS - 3] -= sloshForce * dt * 9;
        }

        // Integrate springs with bounded velocities and soft reflection at limits
        const maxAmp = draining ? 6.4 : 5.5;
        const maxVel = 5.5;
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

        // Neighbor wave propagation passes
        for (let pass = 0; pass < 3; pass += 1) {
          for (let i = 0; i < COLUMNS; i += 1) {
            if (i > 0) {
              leftDeltas[i] = SPREAD * (sim.heights[i] - sim.heights[i - 1]);
              sim.velocities[i - 1] = clamp(
                sim.velocities[i - 1] + leftDeltas[i] * 0.42,
                -maxVel,
                maxVel,
              );
            }
            if (i < COLUMNS - 1) {
              rightDeltas[i] = SPREAD * (sim.heights[i] - sim.heights[i + 1]);
              sim.velocities[i + 1] = clamp(
                sim.velocities[i + 1] + rightDeltas[i] * 0.42,
                -maxVel,
                maxVel,
              );
            }
          }
          for (let i = 0; i < COLUMNS; i += 1) {
            if (i > 0) sim.heights[i - 1] = clamp(sim.heights[i - 1] + leftDeltas[i] * 0.25, -maxAmp, maxAmp);
            if (i < COLUMNS - 1) sim.heights[i + 1] = clamp(sim.heights[i + 1] + rightDeltas[i] * 0.25, -maxAmp, maxAmp);
          }
        }

        // Step droplets
        for (let i = sim.droplets.length - 1; i >= 0; i -= 1) {
          const d = sim.droplets[i];
          d.life += dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          d.vy += 210 * dt;
          if (d.life >= d.maxLife || d.y > height + 4) {
            sim.droplets.splice(i, 1);
          }
        }

        // Step bubbles: drift left-to-right when filling/full, gently sink with liquid when draining
        for (let i = 0; i < sim.bubbles.length; i += 1) {
          const b = sim.bubbles[i];
          if (draining) {
            b.x += b.speedX * 0.45 * dt;
            b.y = clamp(b.y + 0.14 * dt, 0.15, 0.96);
          } else {
            const currentMult = isFull ? 1.15 + Math.sin(sim.time * 1.4 + b.phase) * 0.35 : 0.72;
            b.x += b.speedX * currentMult * dt;
            if (b.y > 0.85) b.y -= 0.08 * dt;
          }
          if (b.x > 1.08) b.x = -0.08;
        }
      }

      // Render (reset transform matrix every frame so DPR scaling can never compound)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.save();

      if (sim.fill > 0.003 || sim.pourAlpha > 0.02 || sim.droplets.length > 0) {
        // Smooth brim headroom ramp so there is zero step jump near full fill
        const fullHeadroom = reducedMotion ? 0 : 2.6;
        const brimBlend = clamp((sim.fill - 0.84) / 0.16, 0, 1);
        const headroomOffset = brimBlend * fullHeadroom;
        const baseY = isFull
          ? fullHeadroom
          : clamp(
              height * (1 - sim.fill) + headroomOffset,
              fullHeadroom,
              Math.max(fullHeadroom, height - 1),
            );
        const driftPhase = sim.time * (isFull ? 2.5 : draining ? 4.6 : 3.6);
        const driftAmp = reducedMotion
          ? 0
          : isFull
            ? 2.1
            : draining
              ? clamp(sim.fill * 4.4, 0.9, 3.0)
              : clamp(sim.fill * 4.2, 1.1, 2.7);

        // 1) Center-top pouring water stream (before liquid clip so it enters cleanly from top edge)
        if (sim.pourAlpha > 0.02 && !reducedMotion) {
          const streamSway = Math.sin(sim.time * 9.5) * 1.4;
          const centerX = width * 0.5;
          const isLg = st.size === 'lg';
          const streamHalfTop = (isLg ? 6.6 : 5.0) * (0.55 + sim.pourAlpha * 0.45);
          const streamHalfMid =
            (isLg ? 3.8 : 2.9) *
            (0.86 + Math.sin(sim.time * 15) * 0.14) *
            sim.pourAlpha;
          const streamHalfBot = (isLg ? 5.2 : 3.8) * sim.pourAlpha;
          const targetY = clamp(baseY + sim.heights[Math.round(COLUMNS / 2)] + 4, 2, height);

          ctx.save();
          ctx.globalAlpha = clamp(sim.pourAlpha, 0, 1);

          // Main pouring column
          const streamGrad = ctx.createLinearGradient(0, 0, 0, Math.max(4, targetY));
          streamGrad.addColorStop(0, colors.accentHover);
          streamGrad.addColorStop(0.55, colors.accent);
          streamGrad.addColorStop(1, colors.accent);

          ctx.fillStyle = streamGrad;
          ctx.beginPath();
          ctx.moveTo(centerX - streamHalfTop, -1);
          ctx.quadraticCurveTo(
            centerX - streamHalfMid + streamSway * 0.7,
            targetY * 0.48,
            centerX - streamHalfBot + streamSway * 0.35,
            targetY,
          );
          ctx.lineTo(centerX + streamHalfBot + streamSway * 0.35, targetY);
          ctx.quadraticCurveTo(
            centerX + streamHalfMid + streamSway * 0.7,
            targetY * 0.48,
            centerX + streamHalfTop,
            -1,
          );
          ctx.closePath();
          ctx.fill();

          // Glossy center highlight filament inside the pouring stream
          ctx.strokeStyle = colors.isLightAccent
            ? 'rgba(255, 255, 255, 0.42)'
            : 'rgba(255, 255, 255, 0.56)';
          ctx.lineWidth = isLg ? 1.6 : 1.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(centerX - 0.4, 0);
          ctx.quadraticCurveTo(
            centerX + streamSway * 0.8 + Math.sin(sim.time * 18) * 0.8,
            targetY * 0.5,
            centerX - 0.1 + streamSway * 0.35,
            Math.max(1, targetY - 2),
          );
          ctx.stroke();

          ctx.restore();
        }

        // 2) Secondary back wave layer (depth parallax)
        if (!reducedMotion) {
          ctx.save();
          ctx.globalAlpha = isFull ? 0.34 : 0.42;
          traceWaveSurface(
            ctx,
            width,
            height,
            baseY,
            sim.heights,
            isFull ? -1.4 : -2.2,
            driftPhase * 0.72 + 1.9,
            driftAmp * 1.12,
            sim.drainDip * 0.85,
          );
          ctx.fillStyle = colors.accentHover;
          ctx.fill();
          ctx.restore();
        }

        // 3) Main liquid water body
        ctx.save();
        if (reducedMotion) {
          ctx.beginPath();
          if (sim.fill >= 0.998) {
            ctx.rect(-2, -2, width + 4, height + 4);
          } else {
            ctx.rect(-2, height * (1 - sim.fill), width + 4, height * sim.fill + 4);
          }
          ctx.closePath();
        } else {
          traceWaveSurface(
            ctx,
            width,
            height,
            baseY,
            sim.heights,
            0,
            driftPhase,
            driftAmp,
            sim.drainDip,
          );
        }

        // Clip all internal physics visuals + submerged text to the exact water boundary!
        ctx.clip();

        // Rich vertical water gradient in active theme color
        const bodyGrad = ctx.createLinearGradient(0, Math.max(0, baseY - 6), 0, height);
        bodyGrad.addColorStop(0, colors.accent);
        bodyGrad.addColorStop(1, colors.accentHover);
        ctx.fillStyle = bodyGrad;
        ctx.fillRect(0, 0, width, height);

        if (!reducedMotion) {
          // Horizontal left-to-right sloshing current ribbons (clearly visible once filled!)
          const flowSpeed = isFull ? 1.55 : 0.95;
          const sloshShift = ((sim.time * flowSpeed * 42) % (width * 2.2)) - width * 0.6;

          // Moving buoyant sheen band traveling left -> right
          const sheenGrad = ctx.createLinearGradient(
            sloshShift - width * 0.45,
            0,
            sloshShift + width * 0.45,
            0,
          );
          sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
          sheenGrad.addColorStop(
            0.5,
            colors.isLightAccent
              ? isFull
                ? 'rgba(255, 255, 255, 0.28)'
                : 'rgba(255, 255, 255, 0.18)'
              : isFull
                ? 'rgba(255, 255, 255, 0.22)'
                : 'rgba(255, 255, 255, 0.14)',
          );
          sheenGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = sheenGrad;
          ctx.fillRect(0, 0, width, height);

          // Two translucent floating wave bands inside the liquid moving left -> right
          const bandBaseY = isFull ? height * 0.42 : Math.max(baseY + 8, height * 0.56);
          ctx.save();
          ctx.globalAlpha = colors.isLightAccent ? (isFull ? 0.2 : 0.12) : isFull ? 0.16 : 0.1;
          ctx.fillStyle = colors.isLightAccent ? '#fff7d6' : '#ffffff';
          ctx.beginPath();
          ctx.moveTo(-2, height + 4);
          for (let x = 0; x <= width + 6; x += 6) {
            const nx = x / width;
            const y =
              bandBaseY +
              Math.sin(nx * Math.PI * 2.4 - sim.time * 2.6) * (isFull ? 4.8 : 3.2) +
              Math.cos(nx * Math.PI * 1.2 - sim.time * 1.35) * 2.4;
            ctx.lineTo(x, y);
          }
          ctx.lineTo(width + 4, height + 4);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          // Deeper slow counter-current swell
          if (isFull) {
            ctx.save();
            ctx.globalAlpha = colors.isLightAccent ? 0.16 : 0.14;
            ctx.fillStyle = '#000000';
            ctx.beginPath();
            ctx.moveTo(-2, height + 4);
            for (let x = 0; x <= width + 6; x += 6) {
              const nx = x / width;
              const y =
                height * 0.68 +
                Math.sin(nx * Math.PI * 2.0 - sim.time * 1.9 + 1.4) * 3.6 +
                Math.cos(nx * Math.PI * 3.1 - sim.time * 2.7) * 1.2;
              ctx.lineTo(x, y);
            }
            ctx.lineTo(width + 4, height + 4);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }

          // Floating micro-bubbles drifting smoothly left-to-right
          for (let i = 0; i < sim.bubbles.length; i += 1) {
            const b = sim.bubbles[i];
            const bx = b.x * width;
            const bodyTop = Math.max(0, baseY);
            const bodyH = Math.max(6, height - bodyTop);
            const bob = Math.sin(sim.time * 2.5 + b.phase) * (isFull ? 4.5 : 2.5);
            const by = bodyTop + b.y * bodyH + bob;
            if (by > bodyTop + 1 && by < height - 1) {
              ctx.save();
              ctx.globalAlpha = isFull ? b.alpha * 1.15 : b.alpha * 0.85;
              ctx.fillStyle = colors.isLightAccent ? 'rgba(17, 19, 21, 0.28)' : '#ffffff';
              ctx.beginPath();
              ctx.arc(bx, by, b.r, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }

          // Surface foam/highlight glow right where the center-top pour hits the water
          if (sim.pourAlpha > 0.08 && !isFull) {
            const hitX = width * 0.5;
            const hitY = baseY + sim.heights[Math.round(COLUMNS / 2)];
            const glowGrad = ctx.createRadialGradient(hitX, hitY, 1, hitX, hitY, 18);
            glowGrad.addColorStop(0, `rgba(255, 255, 255, ${0.42 * sim.pourAlpha})`);
            glowGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = glowGrad;
            ctx.fillRect(hitX - 20, hitY - 10, 40, 20);
          }
        }

        // 4) Crisp submerged 'Play' label clipped seamlessly by the moving water surface!
        ctx.fillStyle = colors.accentInk;
        ctx.font = `${colors.fontWeight} ${colors.fontSize} ${colors.fontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        // Apply exact letter spacing when supported
        if ('letterSpacing' in ctx && colors.letterSpacing && colors.letterSpacing !== 'normal') {
          (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
            colors.letterSpacing;
        }
        ctx.fillText(st.label, width * 0.5, height * 0.5 + 0.5);

        ctx.restore();

        // 5) Bright glossy meniscus line tracing the live water surface crest
        if (!reducedMotion && sim.fill > 0.02) {
          ctx.save();
          ctx.beginPath();
          const step = width / (COLUMNS - 1);
          for (let i = 0; i < COLUMNS; i += 1) {
            const x = i * step;
            const t = i / (COLUMNS - 1);
            const y =
              baseY +
              sim.heights[i] +
              Math.sin(t * Math.PI * 2.2 - driftPhase) * driftAmp +
              drainDipOffset(t, sim.drainDip);
            if (i === 0) {
              ctx.moveTo(x, y);
            } else {
              const prevX = (i - 1) * step;
              const prevT = (i - 1) / (COLUMNS - 1);
              const prevY =
                baseY +
                sim.heights[i - 1] +
                Math.sin(prevT * Math.PI * 2.2 - driftPhase) * driftAmp +
                drainDipOffset(prevT, sim.drainDip);
              ctx.quadraticCurveTo(prevX, prevY, (prevX + x) * 0.5, (prevY + y) * 0.5);
            }
          }
          ctx.strokeStyle = colors.isLightAccent
            ? 'rgba(255, 250, 224, 0.72)'
            : 'rgba(255, 255, 255, 0.58)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();
        }

        // 6) Tiny splash droplets leaping off the pouring impact point
        if (!reducedMotion && sim.droplets.length > 0) {
          ctx.save();
          for (let i = 0; i < sim.droplets.length; i += 1) {
            const d = sim.droplets[i];
            const alpha = clamp(1 - d.life / d.maxLife, 0, 1);
            ctx.globalAlpha = alpha * 0.9;
            ctx.fillStyle = colors.accent;
            ctx.beginPath();
            ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }
      } finally {
        ctx.restore();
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
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const btn = btnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    if (rect.width <= 0) return;
    simRef.current.pointerPulseX = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    simRef.current.pointerPulseStrength = 0.6;
  };

  const sizeClass = size === 'sm' ? 'fw-play-box--sm' : 'fw-play-box--lg';
  const activeClass = armed || isArming ? 'fw-liquid-play--active' : '';
  const fillingClass = isArming ? 'fw-liquid-play--filling' : '';

  return (
    <button
      ref={btnRef}
      type="button"
      disabled={disabled}
      className={`fw-play-box fw-liquid-play ${sizeClass} ${activeClass} ${fillingClass}`.trim()}
      aria-pressed={ariaPressed}
      aria-label={ariaLabel}
      title={title}
      onClick={() => {
        if (btnRef.current) {
          colorsRef.current = readThemeColors(btnRef.current);
        }
        const sim = simRef.current;
        const now = performance.now();
        const isCurrentlyActive =
          sim.mode === 'filling' ||
          sim.mode === 'full' ||
          (sim.mode === 'idle' && (stateRef.current.armed || stateRef.current.isArming));
        if (!isCurrentlyActive) {
          sim.localIntent = { kind: 'arm', at: now };
          beginFill(now, stateRef.current.isArming ? stateRef.current.durationMs : DEFAULT_FILL_MS);
        } else {
          sim.localIntent = { kind: 'disarm', at: now };
          beginDrain();
        }
        onClick();
      }}
      onDoubleClick={onDoubleClick}
      onPointerEnter={() => {
        if (btnRef.current) {
          colorsRef.current = readThemeColors(btnRef.current);
        }
        simRef.current.hovered = true;
        const mid = Math.floor(COLUMNS / 2);
        simRef.current.velocities[mid] += 1.8;
      }}
      onPointerLeave={() => {
        simRef.current.hovered = false;
      }}
      onPointerMove={handlePointerMove}
    >
      <span className="fw-liquid-play__label">{label}</span>
      <canvas ref={canvasRef} className="fw-liquid-play__canvas" aria-hidden="true" />
    </button>
  );
}
