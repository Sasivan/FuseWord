export type RandomSource = () => number;

export type Fuse = {
  litAt: number;
  durationMs: number;
};

export const MIN_FUSE_MS = 6_000;
export const MAX_FUSE_MS = 12_000;

export function createFuse(
  now: number,
  random: RandomSource,
  minMs: number = MIN_FUSE_MS,
  maxMs: number = MAX_FUSE_MS,
): Fuse {
  const low = Math.max(1_000, Math.min(minMs, maxMs));
  const high = Math.max(low, maxMs);
  const spread = high - low + 1;
  const roll = random();
  const offset = Math.min(Math.max(Math.floor(roll * spread), 0), spread - 1);

  return { litAt: now, durationMs: low + offset };
}

export function isFuseExpired(fuse: Fuse, now: number): boolean {
  return now >= fuse.litAt + fuse.durationMs;
}
