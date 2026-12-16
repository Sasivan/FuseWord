export type TokenBucket = {
  capacity: number;
  refillPerSecond: number;
  tokens: number;
  lastRefillMs: number;
};

export function createTokenBucket(
  capacity: number,
  refillPerSecond: number,
  nowMs: number,
): TokenBucket {
  return { capacity, refillPerSecond, tokens: capacity, lastRefillMs: nowMs };
}

export function tryConsume(bucket: TokenBucket, nowMs: number): boolean {
  const elapsedSeconds = Math.max(0, nowMs - bucket.lastRefillMs) / 1000;
  bucket.tokens = Math.min(
    bucket.capacity,
    bucket.tokens + elapsedSeconds * bucket.refillPerSecond,
  );
  bucket.lastRefillMs = nowMs;

  if (bucket.tokens >= 1) {
    bucket.tokens -= 1;
    return true;
  }

  return false;
}
