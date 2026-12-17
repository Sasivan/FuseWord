import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createFuse,
  createPlayer,
  disconnectPlayer,
  recordUsedWord,
  type MatchState,
} from '../../engine/src/index.js';
import {
  MAX_ROOM_BOTS,
  PROTOCOL_VERSION,
  isClientSnapshot,
  parseClientMessage,
  type ClientSnapshot,
} from '../src/index.js';

const v = PROTOCOL_VERSION;

test('create-room and join-room parse with v and type', () => {
  assert.deepEqual(parseClientMessage({ v, type: 'create-room', nickname: 'Sam' }), {
    v,
    type: 'create-room',
    nickname: 'Sam',
  });
  assert.deepEqual(
    parseClientMessage({ v, type: 'join-room', roomCode: ' abc123 ', nickname: 'Sam' }),
    { v, type: 'join-room', roomCode: 'ABC123', nickname: 'Sam' },
  );
});

test('create-room carries an optional, bounded botCount (S5-T2)', () => {
  assert.deepEqual(
    parseClientMessage({ v, type: 'create-room', nickname: 'Sam', botCount: 0 }),
    { v, type: 'create-room', nickname: 'Sam', botCount: 0 },
  );
  assert.deepEqual(
    parseClientMessage({ v, type: 'create-room', nickname: 'Sam', botCount: MAX_ROOM_BOTS }),
    { v, type: 'create-room', nickname: 'Sam', botCount: MAX_ROOM_BOTS },
  );
  assert.deepEqual(parseClientMessage({ v, type: 'create-room', nickname: 'Sam' }), {
    v,
    type: 'create-room',
    nickname: 'Sam',
  });

  for (const bad of [-1, MAX_ROOM_BOTS + 1, 1.5, Number.NaN, '3', null, true]) {
    assert.equal(
      parseClientMessage({ v, type: 'create-room', nickname: 'Sam', botCount: bad }),
      null,
      `botCount ${String(bad)} must be rejected`,
    );
  }
});

test('resume-room parses room code, player id and token', () => {
  assert.deepEqual(
    parseClientMessage({
      v,
      type: 'resume-room',
      roomCode: 'ABC123',
      playerId: 'p1',
      resumeToken: 'tok',
    }),
    { v, type: 'resume-room', roomCode: 'ABC123', playerId: 'p1', resumeToken: 'tok' },
  );
});

test('set-ready, start-match and leave-room parse', () => {
  assert.deepEqual(parseClientMessage({ v, type: 'set-ready', ready: true }), {
    v,
    type: 'set-ready',
    ready: true,
  });
  assert.deepEqual(parseClientMessage({ v, type: 'start-match' }), {
    v,
    type: 'start-match',
  });
  assert.deepEqual(parseClientMessage({ v, type: 'leave-room' }), {
    v,
    type: 'leave-room',
  });
  assert.deepEqual(parseClientMessage({ v, type: 'return-to-lobby' }), {
    v,
    type: 'return-to-lobby',
  });
  assert.deepEqual(parseClientMessage({ v, type: 'update-nickname', nickname: 'Kestrel' }), {
    v,
    type: 'update-nickname',
    nickname: 'Kestrel',
  });
  assert.deepEqual(
    parseClientMessage({ v, type: 'update-nickname', nickname: 'Kestrel', avatarId: 'bot-03' }),
    {
      v,
      type: 'update-nickname',
      nickname: 'Kestrel',
      avatarId: 'bot-03',
    },
  );
  assert.equal(
    parseClientMessage({ v, type: 'update-nickname', nickname: 'Kestrel', avatarId: 'bad/id' }),
    null,
  );
  assert.equal(parseClientMessage({ v, type: 'update-nickname', nickname: '' }), null);
});

test('submit-word requires an explicit targetId (E-05 OPEN seam)', () => {
  assert.deepEqual(
    parseClientMessage({ v, type: 'submit-word', word: 'sing', targetId: 'p2' }),
    { v, type: 'submit-word', word: 'sing', targetId: 'p2' },
  );
  assert.equal(parseClientMessage({ v, type: 'submit-word', word: 'sing' }), null);
});

test('non-objects, arrays and missing envelope are rejected', () => {
  for (const bad of [null, undefined, 42, 'submit-word', [], true]) {
    assert.equal(parseClientMessage(bad), null);
  }
  assert.equal(parseClientMessage({ type: 'create-room', nickname: 'Sam' }), null);
  assert.equal(parseClientMessage({ v, nickname: 'Sam' }), null);
  assert.equal(parseClientMessage({ v: 99, type: 'create-room', nickname: 'Sam' }), null);
  assert.equal(parseClientMessage({ v: '1', type: 'create-room', nickname: 'Sam' }), null);
});

test('unknown message types are rejected', () => {
  assert.equal(parseClientMessage({ v, type: 'explode-now' }), null);
  assert.equal(parseClientMessage({ v, type: 'ping' }), null);
});

test('wrong field types and missing fields are rejected', () => {
  assert.equal(parseClientMessage({ v, type: 'create-room' }), null);
  assert.equal(parseClientMessage({ v, type: 'create-room', nickname: 7 }), null);
  assert.equal(parseClientMessage({ v, type: 'create-room', nickname: '' }), null);
  assert.equal(parseClientMessage({ v, type: 'set-ready', ready: 'yes' }), null);
  assert.equal(parseClientMessage({ v, type: 'join-room', nickname: 'Sam' }), null);
  assert.equal(
    parseClientMessage({ v, type: 'resume-room', roomCode: 'ABC123', playerId: 'p1' }),
    null,
  );
});

test('oversized strings are rejected at the well-formedness bound', () => {
  assert.equal(
    parseClientMessage({ v, type: 'create-room', nickname: 'x'.repeat(25) }),
    null,
  );
  assert.equal(
    parseClientMessage({
      v,
      type: 'submit-word',
      word: 'x'.repeat(33),
      targetId: 'p2',
    }),
    null,
  );
  assert.equal(
    parseClientMessage({ v, type: 'join-room', roomCode: 'x'.repeat(17), nickname: 'Sam' }),
    null,
  );
});

test('extra fields are stripped, not carried through', () => {
  const parsed = parseClientMessage({
    v,
    type: 'create-room',
    nickname: 'Sam',
    isHost: true,
    lives: 99,
  });

  assert.deepEqual(parsed, { v, type: 'create-room', nickname: 'Sam' });
});

test('parser never mutates its input', () => {
  const input = { v, type: 'submit-word', word: 'sing', targetId: 'p2' };
  const before = JSON.stringify(input);
  parseClientMessage(input);
  assert.equal(JSON.stringify(input), before);
});

const VALID_SETTINGS = {
  livesPerPlayer: 3,
  maxRounds: null,
  matchTimeMs: null,
  maxPlayers: 8,
  timeoutDestination: 'next' as const,
  minWordLength: 3,
  fuseSpeed: 'standard' as const,
  syllableDifficulty: 'standard' as const,
  wordConstraint: 'none' as const,
  lifeRegainMode: 'off' as const,
  allowLateJoin: true,
};

const VALID_SNAPSHOT: ClientSnapshot = {
  roomCode: 'ABC123',
  roomMode: 'private',
  minPlayersToStart: 2,
  phase: 'running',
  players: [
    {
      id: 'p1',
      nickname: 'Sam',
      lives: 3,
      score: 120,
      isBot: false,
      connected: true,
      ready: true,
      isHost: true,
    },
    {
      id: 'p2',
      nickname: 'Bot01',
      lives: 2,
      score: 60,
      isBot: true,
      connected: true,
      ready: false,
      isHost: false,
    },
  ],
  holderId: 'p1',
  currentSyllable: 'ing',
  fuseDurationMs: 9000,
  settings: VALID_SETTINGS,
  round: 2,
  countdownDurationMs: null,
};

test('a well-formed snapshot passes', () => {
  assert.equal(isClientSnapshot(VALID_SNAPSHOT), true);
  assert.equal(
    isClientSnapshot({ ...VALID_SNAPSHOT, holderId: null, currentSyllable: null }),
    true,
  );
});

test('S5-T3/C-23 countdown is valid: duration-only, never deadline-shaped', () => {
  const snapshot: ClientSnapshot = {
    ...VALID_SNAPSHOT,
    phase: 'countdown',
    holderId: null,
    currentSyllable: null,
    fuseDurationMs: null,
    countdownDurationMs: 5000,
  };

  assert.equal(isClientSnapshot(snapshot), true);

  const wire = JSON.stringify(snapshot);
  for (const forbidden of [
    'litAt',
    'deadline',
    'remaining',
    'armedAt',
    'expiresAt',
    'startAtMs',
  ]) {
    assert.equal(wire.includes(forbidden), false, `snapshot leaks ${forbidden}`);
  }
  assert.equal(wire.includes('"countdownDurationMs":5000'), true);
});

test('C-23 settings/round bounds are enforced by the snapshot guard', () => {
  assert.equal(isClientSnapshot({ ...VALID_SNAPSHOT, settings: { ...VALID_SETTINGS, livesPerPlayer: 5 } }), true);
  assert.equal(isClientSnapshot({ ...VALID_SNAPSHOT, settings: { ...VALID_SETTINGS, livesPerPlayer: 9 } }), false);
  assert.equal(isClientSnapshot({ ...VALID_SNAPSHOT, minPlayersToStart: 1, settings: { ...VALID_SETTINGS, maxPlayers: 1 } }), true);
  assert.equal(isClientSnapshot({ ...VALID_SNAPSHOT, settings: { ...VALID_SETTINGS, lifeRegainMode: 'streak-3', wordConstraint: 'edge-match' } }), true);
  assert.equal(isClientSnapshot({ ...VALID_SNAPSHOT, settings: { ...VALID_SETTINGS, wordConstraint: 'min-3-vowels' } }), true);
  assert.equal(isClientSnapshot({ ...VALID_SNAPSHOT, settings: { ...VALID_SETTINGS, syllableDifficulty: 'rare-blitz', wordLengthMode: 'last-life-boost' } }), true);
  assert.equal(isClientSnapshot({ ...VALID_SNAPSHOT, settings: { ...VALID_SETTINGS, syllableDifficulty: 'long-chunks', wordLengthMode: 'wave' } }), true);
  assert.equal(isClientSnapshot({ ...VALID_SNAPSHOT, settings: { ...VALID_SETTINGS, maxPlayers: 9 } }), false);
  assert.equal(isClientSnapshot({ ...VALID_SNAPSHOT, settings: { ...VALID_SETTINGS, maxPlayers: 99 } }), false);
  assert.equal(isClientSnapshot({ ...VALID_SNAPSHOT, settings: { ...VALID_SETTINGS, matchTimeMs: 5 } }), false);
  assert.equal(isClientSnapshot({ ...VALID_SNAPSHOT, round: -1 }), false);
  assert.equal(isClientSnapshot({ ...VALID_SNAPSHOT, countdownDurationMs: 1_700_000_000_000 }), false);
});

test('C-22 fuseDurationMs (duration only) is accepted; deadline-shaped values fail', () => {
  assert.equal(isClientSnapshot({ ...VALID_SNAPSHOT, fuseDurationMs: 9000 }), true);
  assert.equal(isClientSnapshot({ ...VALID_SNAPSHOT, fuseDurationMs: null }), true);
  assert.equal(isClientSnapshot({ ...VALID_SNAPSHOT, fuseDurationMs: 1_700_000_000_000 }), false);
  assert.equal(isClientSnapshot({ ...VALID_SNAPSHOT, fuseDurationMs: -1 }), false);
  assert.equal(isClientSnapshot({ ...VALID_SNAPSHOT, fuseDurationMs: Number.NaN }), false);
  assert.equal(isClientSnapshot({ ...VALID_SNAPSHOT, fuseDurationMs: '9000' }), false);
});

test('snapshots with timing-shaped or malformed fields fail', () => {
  assert.equal(isClientSnapshot(null), false);
  assert.equal(isClientSnapshot({ ...VALID_SNAPSHOT, phase: 'paused' }), false);
  assert.equal(isClientSnapshot({ ...VALID_SNAPSHOT, players: 'p1' }), false);
  assert.equal(
    isClientSnapshot({
      ...VALID_SNAPSHOT,
      players: [{ ...VALID_SNAPSHOT.players[0], lives: 2.5 }],
    }),
    false,
  );
  assert.equal(
    isClientSnapshot({
      ...VALID_SNAPSHOT,
      players: [{ ...VALID_SNAPSHOT.players[0], lives: 3, joinedAt: 123 }],
    }),
    true,
  );
});

test('R-06 snapshot built from a timing-bearing MatchState leaks nothing', () => {
  const now = 1_700_000_000_000;
  const fuse = createFuse(now, () => 0.5);

  let state: MatchState = {
    state: 'running',
    holderId: 'alex',
    fuse,
    currentSyllable: 'ing',
    usedWords: new Set<string>(),
    players: {
      alex: createPlayer('alex', now - 60_000),
      sam: {
        ...createPlayer('sam', now - 30_000),
        disconnectedAt: now - 5_000,
        disconnectedMs: 7_777,
      },
    },
  };
  state = disconnectPlayer(state, 'sam', now - 5_000);
  state = recordUsedWord(state, 'singing');

  const snapshot: ClientSnapshot = {
    roomCode: 'ABC123',
    roomMode: 'private',
    minPlayersToStart: 2,
    phase: state.state === 'running' ? 'running' : 'lobby',
    players: Object.values(state.players).map((player) => ({
      id: player.id,
      nickname: player.id === 'alex' ? 'Alex' : 'Sam',
      lives: player.lives,
      score: 0,
      isBot: player.isBot,
      connected: player.disconnectedAt === null,
      ready: true,
      isHost: player.id === 'alex',
    })),
    holderId: state.holderId,
    currentSyllable: state.currentSyllable,
    settings: VALID_SETTINGS,
    round: 1,
    countdownDurationMs: null,
    fuseDurationMs: fuse.durationMs,
  };

  assert.equal(isClientSnapshot(snapshot), true);

  const wire = JSON.stringify(snapshot);
  const secrets: Array<[string, string]> = [
    ['litAt value', String(fuse.litAt)],
    ['expiry value', String(fuse.litAt + fuse.durationMs)],
    ['joinedAt value', String(now - 60_000)],
    ['disconnectedAt value', String(now - 5_000)],
    ['disconnectedMs value', '7777'],
    ['used word', 'singing'],
  ];
  for (const [label, secret] of secrets) {
    assert.equal(wire.includes(secret), false, `snapshot leaks ${label}: ${secret}`);
  }
  for (const key of [
    'litAt',
    'deadline',
    'expires',
    'remaining',
    'elapsed',
    'joinedAt',
    'disconnectedAt',
    'disconnectedMs',
    'usedWords',
  ]) {
    assert.equal(wire.includes(key), false, `snapshot contains key ${key}`);
  }
  assert.equal(wire.includes('"fuseDurationMs":9000'), true);
});
