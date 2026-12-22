import type {
  FuseSpeed,
  LifeRegainMode,
  MatchDifficulty,
  RoomSettings,
  SyllableDifficulty,
  TimeoutDestination,
  WordConstraint,
  WordLengthMode,
} from '@fuseword/protocol';

function pickOne<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}

export function createRandomizedSettings(playerCount: number): RoomSettings {
  const minSeats = Math.max(1, Math.min(8, playerCount));
  const seatPool: number[] = [];
  for (let s = minSeats; s <= 8; s += 1) {
    seatPool.push(s);
  }
  const maxPlayers = pickOne(seatPool);
  const scope: 'solo' | 'duel' | 'party' =
    maxPlayers === 1 ? 'solo' : maxPlayers === 2 ? 'duel' : 'party';

  const timeoutPool: TimeoutDestination[] =
    scope === 'solo'
      ? ['stay']
      : ['next', 'stay', 'random', 'holder-choice', 'keep-life'];

  const roundsPool: (number | null)[] = [null, 5, 10, 15, 20, 30, 50];
  const timePoolMs: (number | null)[] = [
    null,
    60_000,
    120_000,
    180_000,
    300_000,
    600_000,
    900_000,
  ];
  const lengthModes: WordLengthMode[] = [
    'fixed',
    'climb-words',
    'climb-rounds',
    'wave',
    'last-life-boost',
  ];
  const difficulties: MatchDifficulty[] = ['easy', 'standard', 'hard', 'random'];
  const fuseSpeeds: FuseSpeed[] = ['relaxed', 'standard', 'blitz', 'sudden', 'random'];
  const syllableDiffs: SyllableDifficulty[] = [
    'easy',
    'standard',
    'prefixes',
    'endings',
    'rare-blitz',
    'long-chunks',
    'hard',
    'random',
  ];
  const constraints: WordConstraint[] = [
    'none',
    'escalating-length',
    'no-repeat-starter',
    'chain-last-letter',
    'no-double-letters',
    'min-3-vowels',
    'edge-match',
  ];
  const lifeRegains: LifeRegainMode[] = [
    'off',
    'every-word',
    'streak-3',
    'streak-5',
    'long-word-7',
    'speed-2s',
    'rare-letter',
  ];

  const chosenDifficulty = pickOne(difficulties);

  return {
    livesPerPlayer: pickOne([1, 2, 3, 4, 5]),
    minWordLength: pickOne([3, 4, 5, 6, 7, 8]),
    wordLengthMode: pickOne(lengthModes),
    fuseSpeed: pickOne(fuseSpeeds),
    difficulty: chosenDifficulty,
    syllableDifficulty: pickOne(syllableDiffs),
    wordConstraint: pickOne(constraints),
    lifeRegainMode: pickOne(lifeRegains),
    maxRounds: pickOne(roundsPool),
    matchTimeMs: pickOne(timePoolMs),
    maxPlayers,
    allowLateJoin: scope === 'party' ? pickOne([true, false]) : false,
    timeoutDestination: pickOne(timeoutPool),
  };
}
