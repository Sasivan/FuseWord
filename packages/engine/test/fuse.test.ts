import assert from 'node:assert/strict';
import test from 'node:test';

import {
  MAX_FUSE_MS,
  MIN_FUSE_MS,
  createFuse,
  isFuseExpired,
  relightFuse,
  withHolder,
  type MatchState,
  type RandomSource,
} from '../src/index.js';

function seededRandom(seed: number): RandomSource {
  let value = seed >>> 0;

  return () => {
    value = (value * 1_664_525 + 1_013_904_223) >>> 0;
    return value / 0x1_0000_0000;
  };
}

function stateWithRoll(now: number, roll: number): MatchState {
  return {
    state: 'running',
    holderId: 'alice',
    fuse: createFuse(now, () => roll),
    currentSyllable: 'at',
    usedWords: new Set(),
    players: {
      alice: { id: 'alice', lives: 3, joinedAt: 0, isBot: false, disconnectedAt: null, disconnectedMs: 0 },
    },
  };
}

test('R-07 fuse duration is drawn from 6–12 seconds inclusive', () => {
  const random = seededRandom(42);
  const seen = new Set<number>();
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;

  for (let draw = 0; draw < 10_000; draw += 1) {
    const { durationMs } = createFuse(0, random);

    assert.ok(Number.isInteger(durationMs), 'duration must be whole milliseconds');
    assert.ok(durationMs >= MIN_FUSE_MS, `${durationMs} < ${MIN_FUSE_MS}`);
    assert.ok(durationMs <= MAX_FUSE_MS, `${durationMs} > ${MAX_FUSE_MS}`);

    min = Math.min(min, durationMs);
    max = Math.max(max, durationMs);
    seen.add(durationMs);
  }

  assert.equal(MIN_FUSE_MS, 6_000);
  assert.equal(MAX_FUSE_MS, 12_000);
  assert.ok(seen.size > 1, 'distribution must be non-degenerate');

  assert.equal(createFuse(0, () => 0).durationMs, MIN_FUSE_MS);
  assert.equal(createFuse(0, () => 1 - Number.EPSILON).durationMs, MAX_FUSE_MS);
});

test('R-08 fuse persists across passes', () => {
  const state = stateWithRoll(0, 0.5);
  assert.equal(state.fuse.durationMs, 9_000);

  const passed = withHolder(state, 'bob');

  assert.equal(passed.holderId, 'bob');
  assert.equal(passed.fuse, state.fuse, 'pass must not replace the fuse');
  assert.equal(passed.fuse.litAt, 0, 'pass must not re-light the fuse');
  assert.equal(isFuseExpired(passed.fuse, 8_999), false);
  assert.equal(isFuseExpired(passed.fuse, 9_000), true, 'explosion at t=9s, not t=12s');
});

test('R-09 fuse resets after an explosion', () => {
  const state = stateWithRoll(0, 0.5);
  assert.equal(isFuseExpired(state.fuse, 9_000), true);

  const relit = relightFuse(state, 9_000, () => 0);

  assert.notEqual(relit.fuse, state.fuse, 'explosion must draw a new fuse');
  assert.equal(relit.fuse.litAt, 9_000, 'new fuse starts at the explosion');
  assert.equal(relit.fuse.durationMs, 6_000);
  assert.equal(isFuseExpired(relit.fuse, 14_999), false);
  assert.equal(isFuseExpired(relit.fuse, 15_000), true);

  const longReset = relightFuse(state, 9_000, () => 1 - Number.EPSILON);
  assert.equal(isFuseExpired(longReset.fuse, 20_999), false);
  assert.equal(isFuseExpired(longReset.fuse, 21_000), true);
});

test('R-10 fuse is lit at match start', () => {
  const fuse = createFuse(1_234, () => 0.5);
  assert.equal(fuse.litAt, 1_234);
});
