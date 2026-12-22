import {
  BOT_TIERS,
  BOT_TIER_IDS,
  type BotTierId,
  type BotTierInfo,
} from '@fuseword/protocol';
import type { RandomSource, WordValidationRules } from '@fuseword/engine';

export type GlobalBotPersona = {
  name: string;
  country: string;
  avatarId: string;
  tierId: BotTierId;
  peakRound: number;
  targetMaxScore: number;
};

/**
 * Fixed roster of 100 unique bots paired with permanent rank tiers
 * (Bronze..Legendary), avatar IDs from the 60-avatar catalog, round skill
 * ceilings (peakRound), and max score targets (targetMaxScore).
 * A bot's name and rank are permanently linked across all lobbies & sessions.
 */
export const GLOBAL_BOT_PERSONAS: readonly GlobalBotPersona[] = [
  // Bronze (spark) — 12 bots | peakRound 3–6 | targetMaxScore 1400–2600
  { name: 'Rohan', country: 'India', avatarId: 'adv-01', tierId: 'spark', peakRound: 3, targetMaxScore: 1450 },
  { name: 'Toby', country: 'Australia', avatarId: 'thm-01', tierId: 'spark', peakRound: 4, targetMaxScore: 1620 },
  { name: 'Mina', country: 'South Korea', avatarId: 'lor-01', tierId: 'spark', peakRound: 4, targetMaxScore: 1750 },
  { name: 'Paco', country: 'Mexico', avatarId: 'pix-01', tierId: 'spark', peakRound: 3, targetMaxScore: 1520 },
  { name: 'Bela', country: 'Hungary', avatarId: 'not-01', tierId: 'spark', peakRound: 5, targetMaxScore: 1980 },
  { name: 'Kiki', country: 'Japan', avatarId: 'lor-02', tierId: 'spark', peakRound: 4, targetMaxScore: 1840 },
  { name: 'Samir', country: 'Tunisia', avatarId: 'adv-02', tierId: 'spark', peakRound: 5, targetMaxScore: 2150 },
  { name: 'Nora', country: 'Denmark', avatarId: 'not-02', tierId: 'spark', peakRound: 6, targetMaxScore: 2420 },
  { name: 'Davi', country: 'Brazil', avatarId: 'pix-02', tierId: 'spark', peakRound: 5, targetMaxScore: 2050 },
  { name: 'Lulu', country: 'Thailand', avatarId: 'thm-02', tierId: 'spark', peakRound: 4, targetMaxScore: 1690 },
  { name: 'Oskar', country: 'Austria', avatarId: 'adv-03', tierId: 'spark', peakRound: 6, targetMaxScore: 2560 },
  { name: 'Gita', country: 'Indonesia', avatarId: 'lor-03', tierId: 'spark', peakRound: 5, targetMaxScore: 2290 },

  // Silver (ember) — 13 bots | peakRound 5–8 | targetMaxScore 2400–3700
  { name: 'Chidi', country: 'Ghana', avatarId: 'thm-09', tierId: 'ember', peakRound: 5, targetMaxScore: 2450 },
  { name: 'Mei-Lin', country: 'China', avatarId: 'lor-04', tierId: 'ember', peakRound: 6, targetMaxScore: 2780 },
  { name: 'Mateo', country: 'Mexico', avatarId: 'adv-04', tierId: 'ember', peakRound: 6, targetMaxScore: 2890 },
  { name: 'Aino', country: 'Finland', avatarId: 'pix-10', tierId: 'ember', peakRound: 7, targetMaxScore: 3120 },
  { name: 'Yusuf', country: 'Morocco', avatarId: 'not-03', tierId: 'ember', peakRound: 5, targetMaxScore: 2560 },
  { name: 'Tessa', country: 'Canada', avatarId: 'lor-05', tierId: 'ember', peakRound: 7, targetMaxScore: 3260 },
  { name: 'Ivan', country: 'Serbia', avatarId: 'adv-05', tierId: 'ember', peakRound: 6, targetMaxScore: 2940 },
  { name: 'Sana', country: 'Pakistan', avatarId: 'not-04', tierId: 'ember', peakRound: 8, targetMaxScore: 3580 },
  { name: 'Kofi', country: 'Kenya', avatarId: 'thm-05', tierId: 'ember', peakRound: 6, targetMaxScore: 2710 },
  { name: 'Hugo', country: 'France', avatarId: 'pix-03', tierId: 'ember', peakRound: 7, targetMaxScore: 3340 },
  { name: 'Nia', country: 'Tanzania', avatarId: 'lor-06', tierId: 'ember', peakRound: 5, targetMaxScore: 2630 },
  { name: 'Leo', country: 'Italy', avatarId: 'adv-06', tierId: 'ember', peakRound: 8, targetMaxScore: 3690 },
  { name: 'Maya', country: 'Israel', avatarId: 'not-05', tierId: 'ember', peakRound: 7, targetMaxScore: 3080 },

  // Gold (wick) — 13 bots | peakRound 7–11 | targetMaxScore 3400–4900
  { name: 'Hana', country: 'Japan', avatarId: 'lor-07', tierId: 'wick', peakRound: 8, targetMaxScore: 3720 },
  { name: 'Sofia', country: 'Spain', avatarId: 'lor-08', tierId: 'wick', peakRound: 9, targetMaxScore: 4120 },
  { name: 'Aarav', country: 'India', avatarId: 'adv-07', tierId: 'wick', peakRound: 7, targetMaxScore: 3480 },
  { name: 'Omar', country: 'Jordan', avatarId: 'not-06', tierId: 'wick', peakRound: 8, targetMaxScore: 3890 },
  { name: 'Mila', country: 'Poland', avatarId: 'lor-09', tierId: 'wick', peakRound: 10, targetMaxScore: 4460 },
  { name: 'Diego', country: 'Argentina', avatarId: 'adv-08', tierId: 'wick', peakRound: 9, targetMaxScore: 4230 },
  { name: 'Linh', country: 'Vietnam', avatarId: 'pix-06', tierId: 'wick', peakRound: 8, targetMaxScore: 3960 },
  { name: 'Bram', country: 'Netherlands', avatarId: 'not-07', tierId: 'wick', peakRound: 10, targetMaxScore: 4590 },
  { name: 'Zoe', country: 'Greece', avatarId: 'thm-03', tierId: 'wick', peakRound: 7, targetMaxScore: 3590 },
  { name: 'Emre', country: 'Turkey', avatarId: 'thm-08', tierId: 'wick', peakRound: 11, targetMaxScore: 4840 },
  { name: 'Clara', country: 'Portugal', avatarId: 'lor-10', tierId: 'wick', peakRound: 9, targetMaxScore: 4310 },
  { name: 'Femi', country: 'Nigeria', avatarId: 'pix-04', tierId: 'wick', peakRound: 10, targetMaxScore: 4680 },
  { name: 'Rory', country: 'Ireland', avatarId: 'adv-09', tierId: 'wick', peakRound: 11, targetMaxScore: 4890 },

  // Platinum (flare) — 13 bots | peakRound 10–14 | targetMaxScore 4600–6100
  { name: 'Lucas', country: 'Brazil', avatarId: 'adv-10', tierId: 'flare', peakRound: 11, targetMaxScore: 4950 },
  { name: 'Priya', country: 'India', avatarId: 'lor-01', tierId: 'flare', peakRound: 12, targetMaxScore: 5280 },
  { name: 'Tariq', country: 'Egypt', avatarId: 'not-08', tierId: 'flare', peakRound: 10, targetMaxScore: 4680 },
  { name: 'Freya', country: 'Sweden', avatarId: 'not-09', tierId: 'flare', peakRound: 13, targetMaxScore: 5640 },
  { name: 'Kenji', country: 'Japan', avatarId: 'pix-05', tierId: 'flare', peakRound: 12, targetMaxScore: 5390 },
  { name: 'Isla', country: 'Australia', avatarId: 'thm-04', tierId: 'flare', peakRound: 11, targetMaxScore: 5060 },
  { name: 'Tarek', country: 'Lebanon', avatarId: 'adv-01', tierId: 'flare', peakRound: 13, targetMaxScore: 5790 },
  { name: 'Camila', country: 'Colombia', avatarId: 'lor-02', tierId: 'flare', peakRound: 12, targetMaxScore: 5470 },
  { name: 'Juno', country: 'Singapore', avatarId: 'pix-07', tierId: 'flare', peakRound: 14, targetMaxScore: 6040 },
  { name: 'Amina', country: 'Tanzania', avatarId: 'not-10', tierId: 'flare', peakRound: 10, targetMaxScore: 4810 },
  { name: 'Marco', country: 'Chile', avatarId: 'thm-06', tierId: 'flare', peakRound: 13, targetMaxScore: 5880 },
  { name: 'Ines', country: 'Spain', avatarId: 'lor-03', tierId: 'flare', peakRound: 11, targetMaxScore: 5150 },
  { name: 'Pavel', country: 'Czechia', avatarId: 'adv-02', tierId: 'flare', peakRound: 14, targetMaxScore: 6090 },

  // Diamond (blaze) — 13 bots | peakRound 13–18 | targetMaxScore 5800–7300
  { name: 'Amara', country: 'Nigeria', avatarId: 'not-01', tierId: 'blaze', peakRound: 14, targetMaxScore: 6180 },
  { name: 'Yuna', country: 'South Korea', avatarId: 'pix-08', tierId: 'blaze', peakRound: 15, targetMaxScore: 6490 },
  { name: 'Liam', country: 'Ireland', avatarId: 'adv-03', tierId: 'blaze', peakRound: 13, targetMaxScore: 5920 },
  { name: 'Elena', country: 'Greece', avatarId: 'lor-04', tierId: 'blaze', peakRound: 16, targetMaxScore: 6780 },
  { name: 'Zara', country: 'Pakistan', avatarId: 'not-02', tierId: 'blaze', peakRound: 15, targetMaxScore: 6560 },
  { name: 'Ananya', country: 'India', avatarId: 'lor-05', tierId: 'blaze', peakRound: 17, targetMaxScore: 7040 },
  { name: 'Chloe', country: 'France', avatarId: 'not-03', tierId: 'blaze', peakRound: 14, targetMaxScore: 6290 },
  { name: 'Sora', country: 'Japan', avatarId: 'thm-07', tierId: 'blaze', peakRound: 16, targetMaxScore: 6850 },
  { name: 'Dev', country: 'India', avatarId: 'pix-09', tierId: 'blaze', peakRound: 18, targetMaxScore: 7260 },
  { name: 'Nadia', country: 'Morocco', avatarId: 'lor-06', tierId: 'blaze', peakRound: 15, targetMaxScore: 6620 },
  { name: 'Anton', country: 'Germany', avatarId: 'adv-04', tierId: 'blaze', peakRound: 17, targetMaxScore: 7120 },
  { name: 'Kira', country: 'Ukraine', avatarId: 'thm-10', tierId: 'blaze', peakRound: 16, targetMaxScore: 6910 },
  { name: 'Jonas', country: 'Denmark', avatarId: 'pix-01', tierId: 'blaze', peakRound: 18, targetMaxScore: 7290 },

  // Crown (pyro) — 12 bots | peakRound 16–22 | targetMaxScore 7000–8300
  { name: 'Benoit', country: 'Belgium', avatarId: 'pix-02', tierId: 'pyro', peakRound: 18, targetMaxScore: 7480 },
  { name: 'Vikram', country: 'India', avatarId: 'adv-05', tierId: 'pyro', peakRound: 19, targetMaxScore: 7690 },
  { name: 'Vera', country: 'Russia', avatarId: 'lor-07', tierId: 'pyro', peakRound: 17, targetMaxScore: 7210 },
  { name: 'Caleb', country: 'USA', avatarId: 'not-04', tierId: 'pyro', peakRound: 20, targetMaxScore: 7940 },
  { name: 'Leila', country: 'Iran', avatarId: 'lor-08', tierId: 'pyro', peakRound: 18, targetMaxScore: 7560 },
  { name: 'Tomas', country: 'Slovakia', avatarId: 'adv-06', tierId: 'pyro', peakRound: 21, targetMaxScore: 8120 },
  { name: 'Hao', country: 'China', avatarId: 'pix-03', tierId: 'pyro', peakRound: 19, targetMaxScore: 7780 },
  { name: 'Astrid', country: 'Norway', avatarId: 'not-05', tierId: 'pyro', peakRound: 22, targetMaxScore: 8260 },
  { name: 'Rami', country: 'Jordan', avatarId: 'thm-01', tierId: 'pyro', peakRound: 16, targetMaxScore: 7060 },
  { name: 'Iris', country: 'Netherlands', avatarId: 'lor-09', tierId: 'pyro', peakRound: 20, targetMaxScore: 7890 },
  { name: 'Andre', country: 'Switzerland', avatarId: 'adv-07', tierId: 'pyro', peakRound: 21, targetMaxScore: 8180 },
  { name: 'Yuki', country: 'Japan', avatarId: 'pix-04', tierId: 'pyro', peakRound: 19, targetMaxScore: 7640 },

  // Ace (nova) — 12 bots | peakRound 19–26 | targetMaxScore 8000–9100
  { name: 'Noah', country: 'Canada', avatarId: 'adv-08', tierId: 'nova', peakRound: 21, targetMaxScore: 8360 },
  { name: 'Rafael', country: 'Portugal', avatarId: 'pix-05', tierId: 'nova', peakRound: 22, targetMaxScore: 8540 },
  { name: 'Sienna', country: 'UK', avatarId: 'lor-10', tierId: 'nova', peakRound: 20, targetMaxScore: 8190 },
  { name: 'Kaito', country: 'Japan', avatarId: 'not-06', tierId: 'nova', peakRound: 24, targetMaxScore: 8820 },
  { name: 'Meera', country: 'India', avatarId: 'lor-01', tierId: 'nova', peakRound: 23, targetMaxScore: 8670 },
  { name: 'Felix', country: 'Germany', avatarId: 'adv-09', tierId: 'nova', peakRound: 21, targetMaxScore: 8420 },
  { name: 'Dalia', country: 'Egypt', avatarId: 'not-07', tierId: 'nova', peakRound: 25, targetMaxScore: 8960 },
  { name: 'Mateja', country: 'Croatia', avatarId: 'pix-06', tierId: 'nova', peakRound: 22, targetMaxScore: 8580 },
  { name: 'Gael', country: 'Mexico', avatarId: 'thm-02', tierId: 'nova', peakRound: 24, targetMaxScore: 8890 },
  { name: 'Lina', country: 'Sweden', avatarId: 'lor-02', tierId: 'nova', peakRound: 19, targetMaxScore: 8080 },
  { name: 'Ezra', country: 'USA', avatarId: 'adv-10', tierId: 'nova', peakRound: 26, targetMaxScore: 9070 },
  { name: 'Talia', country: 'New Zealand', avatarId: 'thm-03', tierId: 'nova', peakRound: 23, targetMaxScore: 8740 },

  // Legendary (apex) — 12 bots | peakRound 22–30 | targetMaxScore 8900–9950
  { name: 'Henrik', country: 'Norway', avatarId: 'thm-07', tierId: 'apex', peakRound: 26, targetMaxScore: 9480 },
  { name: 'Nikhil', country: 'India', avatarId: 'adv-01', tierId: 'apex', peakRound: 27, targetMaxScore: 9620 },
  { name: 'Aurelia', country: 'Romania', avatarId: 'lor-03', tierId: 'apex', peakRound: 24, targetMaxScore: 9240 },
  { name: 'Dante', country: 'Italy', avatarId: 'pix-07', tierId: 'apex', peakRound: 28, targetMaxScore: 9740 },
  { name: 'Kaelen', country: 'Ireland', avatarId: 'not-08', tierId: 'apex', peakRound: 25, targetMaxScore: 9380 },
  { name: 'Soren', country: 'Denmark', avatarId: 'adv-02', tierId: 'apex', peakRound: 29, targetMaxScore: 9850 },
  { name: 'Rina', country: 'Japan', avatarId: 'lor-04', tierId: 'apex', peakRound: 26, targetMaxScore: 9520 },
  { name: 'Arjun', country: 'India', avatarId: 'pix-08', tierId: 'apex', peakRound: 30, targetMaxScore: 9940 },
  { name: 'Valeria', country: 'Colombia', avatarId: 'not-09', tierId: 'apex', peakRound: 23, targetMaxScore: 9120 },
  { name: 'Zane', country: 'South Africa', avatarId: 'thm-04', tierId: 'apex', peakRound: 28, targetMaxScore: 9790 },
  { name: 'Elina', country: 'Finland', avatarId: 'lor-05', tierId: 'apex', peakRound: 25, targetMaxScore: 9410 },
  { name: 'Cyrus', country: 'Iran', avatarId: 'bot-01', tierId: 'apex', peakRound: 30, targetMaxScore: 9950 },
];

export type BotIntelligenceProfile = {
  tier: BotTierInfo;
  minDelayMs: number;
  maxDelayMs: number;
  stumbleChance: number;
  maxBand: 0 | 1 | 2 | 3;
  preferredBand: 0 | 1 | 2 | 3;
  maxWordLen: number;
  preferLongWords: boolean;
  tacticalTargeting: number; // 0 = random, 1 = always targets weakest/highest threat
};

const TIER_INFO_BY_ID: Record<BotTierId, BotTierInfo> = Object.fromEntries(
  BOT_TIERS.map((t) => [t.id, t]),
) as Record<BotTierId, BotTierInfo>;

export const BOT_INTELLIGENCE_PROFILES: Record<BotTierId, BotIntelligenceProfile> = {
  spark: {
    tier: TIER_INFO_BY_ID.spark,
    minDelayMs: 3_100,
    maxDelayMs: 5_400,
    stumbleChance: 0.34,
    maxBand: 0,
    preferredBand: 0,
    maxWordLen: 5,
    preferLongWords: false,
    tacticalTargeting: 0,
  },
  ember: {
    tier: TIER_INFO_BY_ID.ember,
    minDelayMs: 2_600,
    maxDelayMs: 4_800,
    stumbleChance: 0.26,
    maxBand: 0,
    preferredBand: 0,
    maxWordLen: 6,
    preferLongWords: false,
    tacticalTargeting: 0.1,
  },
  wick: {
    tier: TIER_INFO_BY_ID.wick,
    minDelayMs: 2_200,
    maxDelayMs: 4_200,
    stumbleChance: 0.20,
    maxBand: 1,
    preferredBand: 1,
    maxWordLen: 7,
    preferLongWords: false,
    tacticalTargeting: 0.2,
  },
  flare: {
    tier: TIER_INFO_BY_ID.flare,
    minDelayMs: 1_850,
    maxDelayMs: 3_600,
    stumbleChance: 0.14,
    maxBand: 1,
    preferredBand: 1,
    maxWordLen: 9,
    preferLongWords: false,
    tacticalTargeting: 0.35,
  },
  blaze: {
    tier: TIER_INFO_BY_ID.blaze,
    minDelayMs: 1_550,
    maxDelayMs: 3_100,
    stumbleChance: 0.10,
    maxBand: 2,
    preferredBand: 2,
    maxWordLen: 10,
    preferLongWords: false,
    tacticalTargeting: 0.50,
  },
  pyro: {
    tier: TIER_INFO_BY_ID.pyro,
    minDelayMs: 1_300,
    maxDelayMs: 2_650,
    stumbleChance: 0.07,
    maxBand: 2,
    preferredBand: 2,
    maxWordLen: 12,
    preferLongWords: true,
    tacticalTargeting: 0.65,
  },
  nova: {
    tier: TIER_INFO_BY_ID.nova,
    minDelayMs: 1_050,
    maxDelayMs: 2_200,
    stumbleChance: 0.04,
    maxBand: 3,
    preferredBand: 2,
    maxWordLen: 15,
    preferLongWords: true,
    tacticalTargeting: 0.78,
  },
  apex: {
    tier: TIER_INFO_BY_ID.apex,
    minDelayMs: 800,
    maxDelayMs: 1_750,
    stumbleChance: 0.015,
    maxBand: 3,
    preferredBand: 3,
    maxWordLen: 24,
    preferLongWords: true,
    tacticalTargeting: 0.88,
  },
};

export function getBotProfile(tierId?: BotTierId): BotIntelligenceProfile {
  return BOT_INTELLIGENCE_PROFILES[tierId ?? 'flare'];
}

export function createInitialBotMatchRating(
  baseRating: number,
  random: RandomSource = Math.random,
): number {
  const jitter = Math.round((random() - 0.5) * 400);
  return Math.max(400, Math.min(9900, Math.round(baseRating + jitter)));
}

export type BotPerformanceOutcome =
  | 'word-fast'
  | 'word-normal'
  | 'stumble'
  | 'explosion';

export function adjustBotMatchRating(
  currentRating: number,
  baseRating: number,
  outcome: BotPerformanceOutcome,
  random: RandomSource = Math.random,
): number {
  let delta = 0;
  if (outcome === 'word-fast') {
    delta = 70 + Math.floor(random() * 110);
  } else if (outcome === 'word-normal') {
    delta = Math.round((random() - 0.3) * 80);
  } else if (outcome === 'stumble') {
    delta = -(90 + Math.floor(random() * 110));
  } else if (outcome === 'explosion') {
    delta = -(140 + Math.floor(random() * 160));
  }
  const minFloor = Math.max(400, baseRating - 650);
  const maxCeil = Math.min(9900, baseRating + 650);
  return Math.max(minFloor, Math.min(maxCeil, Math.round(currentRating + delta)));
}

export function effectiveProfileForRating(
  tierId: BotTierId | undefined,
  liveRating?: number,
): BotIntelligenceProfile {
  const base = getBotProfile(tierId);
  if (liveRating === undefined) {
    return base;
  }

  // Pick nearest tier parameters to the bot's live match rating while keeping organic variance
  let nearest = base;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const id of BOT_TIER_IDS) {
    const candidate = BOT_INTELLIGENCE_PROFILES[id];
    const diff = Math.abs(candidate.tier.rating - liveRating);
    if (diff < bestDiff) {
      bestDiff = diff;
      nearest = candidate;
    }
  }

  const ratio = Math.max(-1, Math.min(1, (liveRating - nearest.tier.rating) / 650));
  const speedShift = Math.round(ratio * -240);
  const minDelayMs = Math.max(680, nearest.minDelayMs + speedShift);
  const maxDelayMs = Math.max(minDelayMs + 500, nearest.maxDelayMs + speedShift);
  const stumbleChance = Math.max(0.01, Math.min(0.45, nearest.stumbleChance - ratio * 0.04));
  const tacticalTargeting = Math.max(0, Math.min(0.95, nearest.tacticalTargeting + ratio * 0.12));

  return {
    ...nearest,
    minDelayMs,
    maxDelayMs,
    stumbleChance,
    tacticalTargeting,
  };
}

export function pickRandomBotTier(random: RandomSource = Math.random): BotTierId {
  const index = Math.floor(random() * BOT_TIER_IDS.length);
  return BOT_TIER_IDS[Math.min(index, BOT_TIER_IDS.length - 1)];
}

export function pickGlobalBotPersona(
  takenNames: ReadonlySet<string>,
  random: RandomSource = Math.random,
  preferredTierId?: BotTierId,
): GlobalBotPersona {
  const pool = preferredTierId
    ? GLOBAL_BOT_PERSONAS.filter((p) => p.tierId === preferredTierId)
    : GLOBAL_BOT_PERSONAS;
  const effectivePool = pool.length > 0 ? pool : GLOBAL_BOT_PERSONAS;
  const available = effectivePool.filter((p) => !takenNames.has(p.name));
  if (available.length > 0) {
    const idx = Math.floor(random() * available.length);
    return available[Math.min(idx, available.length - 1)];
  }
  const base = effectivePool[Math.floor(random() * effectivePool.length)];
  let suffix = 2;
  while (takenNames.has(`${base.name} ${suffix}`)) {
    suffix += 1;
  }
  return { ...base, name: `${base.name} ${suffix}` };
}

/**
 * Everyday primary-school words (Class 1–3 baseline) so young-tier bots
 * favor natural kid-level vocabulary without any external API or AI.
 */
const PRIMARY_CORE_WORDS: ReadonlySet<string> = new Set([
  'about', 'after', 'again', 'air', 'all', 'and', 'animal', 'ant', 'apple', 'are', 'arm', 'art', 'ask',
  'baby', 'back', 'bad', 'bag', 'bake', 'ball', 'banana', 'band', 'bank', 'bark', 'barn', 'bat', 'bath',
  'battle', 'bear', 'beat', 'bed', 'bee', 'bell', 'belt', 'bench', 'best', 'big', 'bike', 'bird', 'bite',
  'black', 'block', 'blue', 'boat', 'body', 'bone', 'book', 'boot', 'born', 'both', 'box', 'boy', 'bread',
  'break', 'brick', 'bring', 'brother', 'brown', 'brush', 'bug', 'bus', 'bush', 'busy', 'but', 'butter',
  'button', 'buy', 'cake', 'call', 'camp', 'can', 'candle', 'candy', 'cap', 'car', 'card', 'care', 'cart',
  'cat', 'catch', 'cattle', 'cave', 'chair', 'chalk', 'chat', 'check', 'cheek', 'cheese', 'cherry', 'chest',
  'chick', 'child', 'chin', 'chip', 'clap', 'class', 'clay', 'clean', 'clear', 'climb', 'clock', 'close',
  'cloth', 'cloud', 'clown', 'club', 'coat', 'cold', 'color', 'comb', 'come', 'common', 'cook', 'cool',
  'corn', 'cotton', 'count', 'cow', 'crab', 'crack', 'crash', 'crawl', 'cream', 'creek', 'crib', 'crop',
  'cross', 'crow', 'crown', 'cry', 'cub', 'cup', 'curl', 'cut', 'dad', 'dance', 'dark', 'date', 'day',
  'dear', 'deep', 'deer', 'desk', 'dig', 'dim', 'dinner', 'dirt', 'dish', 'dog', 'doll', 'done', 'door',
  'dot', 'down', 'drag', 'draw', 'dream', 'dress', 'drill', 'drink', 'drip', 'drive', 'drop', 'drum', 'dry',
  'duck', 'dust', 'each', 'ear', 'early', 'earth', 'east', 'easy', 'eat', 'edge', 'egg', 'eight', 'elf',
  'end', 'ever', 'every', 'eye', 'face', 'fact', 'fair', 'fall', 'family', 'fan', 'far', 'farm', 'fast',
  'fat', 'father', 'fear', 'feed', 'feel', 'feet', 'fell', 'felt', 'fence', 'few', 'field', 'fig', 'fight',
  'fill', 'fin', 'find', 'fine', 'finger', 'fire', 'first', 'fish', 'fist', 'fit', 'five', 'fix', 'flag',
  'flame', 'flap', 'flat', 'flew', 'flip', 'float', 'flock', 'floor', 'flour', 'flow', 'flower', 'fly',
  'foam', 'fog', 'fold', 'folk', 'food', 'foot', 'for', 'forest', 'fork', 'form', 'fort', 'found', 'four',
  'fox', 'free', 'fresh', 'friend', 'frog', 'from', 'front', 'frost', 'fruit', 'fry', 'full', 'fun', 'fur',
  'game', 'garden', 'gate', 'gave', 'get', 'getting', 'gift', 'girl', 'give', 'glad', 'glass', 'glide',
  'globe', 'glow', 'glue', 'goat', 'gold', 'good', 'goose', 'got', 'grab', 'grade', 'grain', 'grand',
  'grape', 'grass', 'gray', 'great', 'green', 'grew', 'grin', 'grip', 'grow', 'gum', 'had', 'hair', 'half',
  'hall', 'ham', 'hammer', 'hand', 'handle', 'hang', 'happy', 'hard', 'hare', 'harm', 'harp', 'hat', 'have',
  'hay', 'head', 'heal', 'hear', 'heart', 'heat', 'heavy', 'heel', 'held', 'hello', 'help', 'hen', 'her',
  'herd', 'here', 'hero', 'hide', 'high', 'hill', 'him', 'hint', 'hip', 'his', 'hit', 'hive', 'hog', 'hold',
  'hole', 'home', 'honest', 'honey', 'hood', 'hoof', 'hook', 'hoop', 'hop', 'hope', 'horn', 'horse', 'hose',
  'hot', 'hour', 'house', 'how', 'hug', 'huge', 'hum', 'hump', 'hunt', 'hurry', 'hurt', 'hut', 'ice', 'idea',
  'ill', 'inch', 'ink', 'inn', 'into', 'iron', 'island', 'jam', 'jar', 'jaw', 'jay', 'jeans', 'jeep', 'jet',
  'job', 'jog', 'join', 'joke', 'jolly', 'joy', 'jug', 'juice', 'jump', 'june', 'just', 'keep', 'kept',
  'key', 'kick', 'kid', 'kind', 'king', 'kiss', 'kit', 'kitchen', 'kite', 'kitten', 'knee', 'knew', 'knife',
  'knit', 'knob', 'knock', 'knot', 'know', 'lab', 'lace', 'lad', 'ladder', 'lady', 'lake', 'lamb', 'lamp',
  'land', 'lane', 'lap', 'large', 'last', 'late', 'laugh', 'lava', 'lawn', 'lay', 'lazy', 'lead', 'leaf',
  'leak', 'lean', 'leap', 'learn', 'least', 'leave', 'led', 'left', 'leg', 'lemon', 'lend', 'less', 'let',
  'letter', 'lid', 'lie', 'life', 'lift', 'light', 'like', 'lily', 'limb', 'lime', 'line', 'link', 'lion',
  'lip', 'list', 'lit', 'little', 'live', 'load', 'loaf', 'loan', 'lock', 'log', 'lone', 'long', 'look',
  'loop', 'loose', 'lord', 'lose', 'loss', 'lost', 'lot', 'loud', 'love', 'low', 'luck', 'lump', 'lunch',
  'mad', 'made', 'magic', 'mail', 'main', 'make', 'male', 'mall', 'man', 'mane', 'mango', 'many', 'map',
  'maple', 'march', 'mare', 'mark', 'market', 'marsh', 'mask', 'mast', 'mat', 'match', 'mate', 'math',
  'matter', 'may', 'maze', 'meal', 'mean', 'meat', 'meet', 'melt', 'melon', 'men', 'mend', 'menu', 'mess',
  'met', 'metal', 'mice', 'mid', 'mild', 'mile', 'milk', 'mill', 'mind', 'mine', 'mint', 'miss', 'mist',
  'mitt', 'mix', 'moan', 'moat', 'mob', 'mock', 'mode', 'mold', 'mole', 'mom', 'money', 'monkey', 'month',
  'mood', 'moon', 'mop', 'more', 'morning', 'moss', 'most', 'moth', 'mother', 'motor', 'mound', 'mount',
  'mouse', 'mouth', 'move', 'mow', 'much', 'mud', 'mug', 'mule', 'music', 'must', 'nail', 'name', 'nap',
  'near', 'neat', 'neck', 'need', 'nest', 'net', 'never', 'new', 'news', 'next', 'nice', 'nick', 'night',
  'nine', 'nod', 'noise', 'none', 'noodle', 'noon', 'north', 'nose', 'not', 'note', 'noun', 'now', 'number',
  'nurse', 'nut', 'oak', 'oar', 'oat', 'ocean', 'odd', 'off', 'often', 'oil', 'old', 'olive', 'once', 'one',
  'onion', 'only', 'open', 'orange', 'orbit', 'order', 'other', 'otter', 'our', 'out', 'oval', 'oven', 'over',
  'owl', 'own', 'ox', 'pack', 'pad', 'page', 'paid', 'pail', 'pain', 'paint', 'pair', 'pal', 'pale', 'palm',
  'pan', 'panda', 'pane', 'pants', 'papa', 'paper', 'park', 'part', 'party', 'pass', 'past', 'paste', 'pat',
  'patch', 'path', 'pattern', 'paw', 'pay', 'pea', 'peace', 'peach', 'peak', 'pear', 'pearl', 'pebble',
  'peck', 'peek', 'peel', 'peep', 'peg', 'pen', 'pencil', 'penny', 'people', 'pepper', 'perch', 'person',
  'pest', 'pet', 'petal', 'phone', 'photo', 'piano', 'pick', 'picnic', 'pie', 'piece', 'pig', 'pile', 'pill',
  'pillow', 'pilot', 'pin', 'pinch', 'pine', 'pink', 'pint', 'pipe', 'pit', 'pitch', 'pizza', 'place',
  'plaid', 'plain', 'plan', 'plane', 'planet', 'plank', 'plant', 'plate', 'play', 'plaza', 'please', 'plenty',
  'plot', 'plow', 'plug', 'plum', 'plump', 'plus', 'pocket', 'pod', 'poem', 'poet', 'point', 'poke', 'pole',
  'police', 'polish', 'pond', 'pony', 'pool', 'poor', 'pop', 'porch', 'pork', 'port', 'pose', 'post', 'pot',
  'potato', 'pouch', 'pound', 'pour', 'power', 'pray', 'press', 'pretty', 'price', 'pride', 'prince', 'print',
  'prize', 'proud', 'prune', 'pudding', 'puddle', 'puff', 'pug', 'pull', 'pulp', 'pump', 'punch', 'pup',
  'pupil', 'puppy', 'pure', 'purple', 'purse', 'push', 'put', 'puzzle', 'quack', 'quail', 'queen', 'quick',
  'quiet', 'quilt', 'quit', 'quite', 'quiz', 'rabbit', 'race', 'rack', 'radio', 'radish', 'raft', 'rag',
  'rage', 'raid', 'rail', 'rain', 'raise', 'rake', 'ram', 'ramp', 'ran', 'ranch', 'rang', 'range', 'rank',
  'rap', 'rare', 'rash', 'rat', 'rate', 'rather', 'rattle', 'raw', 'ray', 'reach', 'read', 'ready', 'real',
  'rear', 'reason', 'red', 'reed', 'reef', 'reel', 'rent', 'rest', 'ribbon', 'rice', 'rich', 'rid', 'riddle',
  'ride', 'ridge', 'right', 'rim', 'rind', 'ring', 'ringing', 'rinse', 'rip', 'ripe', 'rise', 'risk', 'river',
  'road', 'roam', 'roar', 'roast', 'rob', 'robe', 'robin', 'robot', 'rock', 'rocket', 'rod', 'rode', 'roll',
  'roof', 'room', 'roost', 'root', 'rope', 'rose', 'rot', 'rough', 'round', 'route', 'row', 'royal', 'rub',
  'ruby', 'rug', 'rule', 'run', 'rung', 'rush', 'rust', 'sack', 'sad', 'saddle', 'safe', 'sag', 'sage',
  'said', 'sail', 'saint', 'salad', 'sale', 'salt', 'same', 'sand', 'sandal', 'sang', 'sank', 'sap', 'sash',
  'sat', 'sauce', 'save', 'saw', 'say', 'scale', 'scar', 'scare', 'scarf', 'scatter', 'scene', 'scent',
  'school', 'scoop', 'scoot', 'scope', 'score', 'scout', 'scrap', 'scrape', 'scratch', 'scream', 'screen',
  'screw', 'scrub', 'sea', 'seal', 'seam', 'search', 'season', 'seat', 'second', 'secret', 'see', 'seed',
  'seek', 'seem', 'seen', 'self', 'sell', 'send', 'sense', 'sent', 'serve', 'server', 'set', 'seven', 'sew',
  'shade', 'shadow', 'shaft', 'shake', 'shall', 'shame', 'shape', 'share', 'shark', 'sharp', 'shave', 'shawl',
  'she', 'shed', 'sheep', 'sheet', 'shelf', 'shell', 'shine', 'shiny', 'ship', 'shirt', 'shock', 'shoe',
  'shook', 'shoot', 'shop', 'shore', 'short', 'shot', 'should', 'shout', 'shove', 'shovel', 'show', 'shower',
  'shred', 'shrimp', 'shrink', 'shrub', 'shrug', 'shut', 'shy', 'sick', 'side', 'sigh', 'sight', 'sign',
  'silk', 'silly', 'silver', 'simple', 'since', 'sing', 'singing', 'sink', 'sip', 'sir', 'sister', 'sit',
  'site', 'sitting', 'six', 'size', 'skate', 'sketch', 'ski', 'skid', 'skill', 'skim', 'skin', 'skip',
  'skirt', 'skunk', 'sky', 'slab', 'slam', 'slant', 'slap', 'slate', 'sled', 'sleek', 'sleep', 'sleet',
  'sleeve', 'slice', 'slick', 'slide', 'slim', 'slime', 'sling', 'slip', 'slit', 'slope', 'slot', 'slow',
  'slug', 'slump', 'smack', 'small', 'smart', 'smash', 'smear', 'smell', 'smile', 'smock', 'smoke', 'smooth',
  'snack', 'snag', 'snail', 'snake', 'snap', 'snare', 'snarl', 'sneak', 'sneeze', 'sniff', 'snip', 'snore',
  'snort', 'snout', 'snow', 'snug', 'soak', 'soap', 'soar', 'sob', 'soccer', 'sock', 'soda', 'sofa', 'soft',
  'soil', 'sold', 'sole', 'solid', 'solve', 'some', 'son', 'song', 'soon', 'soot', 'sore', 'sorry', 'sort',
  'soul', 'sound', 'soup', 'sour', 'south', 'sow', 'space', 'spade', 'span', 'spare', 'spark', 'sparrow',
  'speak', 'spear', 'speck', 'speech', 'speed', 'spell', 'spend', 'spent', 'spice', 'spider', 'spike', 'spill',
  'spin', 'spine', 'spire', 'spit', 'splash', 'split', 'spoil', 'spoke', 'sponge', 'spook', 'spool', 'spoon',
  'sport', 'spot', 'spout', 'spray', 'spread', 'spring', 'sprint', 'sprout', 'spruce', 'spun', 'spur', 'spy',
  'squad', 'square', 'squash', 'squat', 'squeak', 'squeal', 'squeeze', 'squid', 'squint', 'squirm', 'squirt',
  'stab', 'stack', 'staff', 'stage', 'stain', 'stair', 'stake', 'stale', 'stalk', 'stall', 'stamp', 'stand',
  'star', 'starch', 'stare', 'start', 'starve', 'stash', 'state', 'stay', 'steak', 'steal', 'steam', 'steed',
  'steel', 'steep', 'steer', 'stem', 'step', 'stern', 'stew', 'stick', 'sticky', 'stiff', 'still', 'stilt',
  'sting', 'stink', 'stint', 'stir', 'stitch', 'stock', 'stole', 'stomp', 'stone', 'stood', 'stool', 'stoop',
  'stop', 'store', 'stork', 'storm', 'story', 'stout', 'stove', 'stow', 'strap', 'straw', 'stray', 'streak',
  'stream', 'street', 'stress', 'stretch', 'strict', 'stride', 'strike', 'string', 'strip', 'stripe', 'strive',
  'stroke', 'stroll', 'strong', 'struck', 'strum', 'strut', 'stub', 'stuck', 'stud', 'study', 'stuff',
  'stump', 'stun', 'stung', 'stunk', 'stunt', 'style', 'sub', 'such', 'suck', 'sudden', 'suds', 'sugar',
  'suit', 'sulk', 'sum', 'summer', 'sun', 'sung', 'sunk', 'sunny', 'super', 'supper', 'sure', 'surf', 'surge',
  'swab', 'swamp', 'swan', 'swap', 'swarm', 'swat', 'sway', 'swear', 'sweat', 'sweep', 'sweet', 'swell',
  'swept', 'swift', 'swim', 'swine', 'swing', 'swipe', 'swirl', 'swish', 'switch', 'swoop', 'sword', 'swore',
  'sworn', 'swung', 'syrup', 'table', 'tack', 'taco', 'tact', 'tad', 'tag', 'tail', 'take', 'tale', 'talk',
  'tall', 'tame', 'tan', 'tang', 'tank', 'tap', 'tape', 'tar', 'target', 'tart', 'task', 'taste', 'tasty',
  'taught', 'tax', 'taxi', 'tea', 'teach', 'team', 'tear', 'tease', 'teeth', 'tell', 'temp', 'ten', 'tend',
  'tennis', 'tent', 'term', 'test', 'text', 'than', 'thank', 'that', 'thaw', 'the', 'their', 'them', 'theme',
  'then', 'there', 'these', 'they', 'thick', 'thief', 'thigh', 'thin', 'thing', 'think', 'third', 'thirst',
  'this', 'thorn', 'those', 'though', 'thought', 'thread', 'threat', 'three', 'threw', 'thrift', 'thrill',
  'thrive', 'throat', 'throb', 'throne', 'throng', 'throw', 'thrown', 'thrush', 'thrust', 'thud', 'thug',
  'thumb', 'thump', 'thunder', 'thus', 'tick', 'ticket', 'tickle', 'tidal', 'tide', 'tidy', 'tie', 'tiger',
  'tight', 'tile', 'till', 'tilt', 'timber', 'time', 'timid', 'tin', 'tinge', 'tingle', 'tinker', 'tinkle',
  'tint', 'tiny', 'tip', 'tiptoe', 'tire', 'tired', 'title', 'toad', 'toast', 'today', 'toddle', 'toe',
  'toffee', 'together', 'toil', 'token', 'told', 'toll', 'tomato', 'tomb', 'tome', 'tomorrow', 'ton', 'tone',
  'tongs', 'tongue', 'tonic', 'tonight', 'too', 'took', 'tool', 'toot', 'tooth', 'top', 'topic', 'topple',
  'torch', 'tore', 'torn', 'tortoise', 'toss', 'tot', 'total', 'tote', 'touch', 'tough', 'tour', 'tow',
  'toward', 'towel', 'tower', 'town', 'toy', 'trace', 'track', 'tract', 'trade', 'traffic', 'trail', 'train',
  'trait', 'tram', 'tramp', 'trance', 'trap', 'trash', 'travel', 'tray', 'tread', 'treat', 'tree', 'trek',
  'tremble', 'trench', 'trend', 'trial', 'tribe', 'trick', 'trickle', 'tried', 'trifle', 'trim', 'trio',
  'trip', 'triple', 'trod', 'troll', 'troop', 'trophy', 'trot', 'trouble', 'trough', 'trout', 'truce',
  'truck', 'trudge', 'true', 'truly', 'trump', 'trumpet', 'trunk', 'trust', 'truth', 'try', 'tub', 'tube',
  'tuck', 'tuft', 'tug', 'tulip', 'tumble', 'tummy', 'tuna', 'tune', 'tunic', 'tunnel', 'turf', 'turkey',
  'turn', 'turnip', 'turtle', 'tusk', 'tutor', 'tutu', 'tweed', 'tweet', 'twelve', 'twenty', 'twice', 'twig',
  'twilight', 'twin', 'twine', 'twinge', 'twinkle', 'twirl', 'twist', 'twitch', 'two', 'type', 'ugly',
  'umbrella', 'umpire', 'unable', 'uncle', 'under', 'undo', 'unfair', 'unfold', 'unhappy', 'unicorn',
  'uniform', 'union', 'unique', 'unit', 'unite', 'universe', 'unkind', 'unknown', 'unless', 'unlike',
  'unload', 'unlock', 'unpack', 'unplug', 'unsafe', 'untie', 'until', 'unusual', 'unwrap', 'up', 'update',
  'upgrade', 'uphill', 'uphold', 'upon', 'upper', 'upright', 'uproar', 'uproot', 'upset', 'upside',
  'upstairs', 'upward', 'urban', 'urchin', 'urge', 'urgent', 'use', 'used', 'useful', 'user', 'usher',
  'usual', 'utensil', 'utter', 'vacant', 'vacation', 'vacuum', 'vague', 'vain', 'valet', 'valid', 'valley',
  'valor', 'value', 'valve', 'van', 'vane', 'vanish', 'vanity', 'vapor', 'vary', 'vase', 'vast', 'vat',
  'vault', 'veal', 'veer', 'vegan', 'vegetable', 'vehicle', 'veil', 'vein', 'velvet', 'vendor', 'venom',
  'vent', 'venture', 'venue', 'verb', 'verge', 'verify', 'verse', 'version', 'versus', 'very', 'vessel',
  'vest', 'vet', 'veteran', 'vex', 'via', 'vial', 'vibe', 'vibrate', 'vice', 'vicinity', 'victim', 'victor',
  'victory', 'video', 'view', 'vigil', 'vigor', 'viking', 'vile', 'villa', 'village', 'villain', 'vine',
  'vinegar', 'vintage', 'viola', 'violet', 'violin', 'viper', 'viral', 'virtual', 'virtue', 'virus', 'visa',
  'vise', 'visible', 'vision', 'visit', 'visitor', 'visor', 'vista', 'visual', 'vital', 'vitamin', 'vivid',
  'vixen', 'vocal', 'vodka', 'vogue', 'voice', 'void', 'volcano', 'volley', 'volt', 'volume', 'volunteer',
  'vomit', 'voodoo', 'vortex', 'vote', 'voter', 'vouch', 'vow', 'vowel', 'voyage', 'vulture', 'wad',
  'waddle', 'wade', 'wafer', 'waffle', 'waft', 'wag', 'wage', 'wager', 'wagon', 'wail', 'waist', 'wait',
  'waiter', 'waive', 'wake', 'waken', 'walk', 'walker', 'wall', 'wallet', 'wallop', 'wallow', 'walnut',
  'walrus', 'waltz', 'wand', 'wander', 'wane', 'want', 'war', 'ward', 'warden', 'ware', 'warm', 'warmth',
  'warn', 'warp', 'warrant', 'warrior', 'wart', 'wary', 'was', 'wash', 'washer', 'wasp', 'waste', 'watch',
  'water', 'watt', 'wave', 'waver', 'wavy', 'wax', 'way', 'weak', 'weaken', 'wealth', 'wean', 'weapon',
  'wear', 'weary', 'weasel', 'weather', 'weave', 'web', 'wed', 'wedding', 'wedge', 'wee', 'weed', 'week',
  'weekend', 'weekly', 'weep', 'weevil', 'weigh', 'weight', 'weird', 'welcome', 'weld', 'welfare', 'well',
  'welt', 'went', 'wept', 'were', 'west', 'western', 'wet', 'whack', 'whale', 'wharf', 'what', 'wheat',
  'wheel', 'wheeze', 'whelk', 'whelp', 'when', 'whence', 'where', 'whet', 'whether', 'whew', 'whey',
  'which', 'whiff', 'while', 'whim', 'whimper', 'whine', 'whinny', 'whip', 'whir', 'whirl', 'whisk',
  'whisker', 'whiskey', 'whisper', 'whistle', 'whit', 'white', 'whittle', 'whiz', 'who', 'whoa', 'whole',
  'whom', 'whoop', 'whose', 'why', 'wick', 'wicked', 'wicker', 'wicket', 'wide', 'widen', 'widow', 'width',
  'wield', 'wife', 'wig', 'wiggle', 'wild', 'wildebeest', 'wilderness', 'wildlife', 'wile', 'will',
  'willow', 'wilt', 'wily', 'wimp', 'win', 'wince', 'winch', 'wind', 'window', 'windy', 'wine', 'wing',
  'wink', 'winner', 'winnow', 'winter', 'wipe', 'wiper', 'wire', 'wiry', 'wisdom', 'wise', 'wish', 'wisp',
  'wistful', 'wit', 'witch', 'with', 'wither', 'withhold', 'within', 'without', 'witness', 'witty', 'wizard',
  'wobble', 'woe', 'wok', 'woke', 'woken', 'wolf', 'woman', 'womb', 'wombat', 'women', 'won', 'wonder',
  'wont', 'woo', 'wood', 'wooden', 'woodland', 'woodpecker', 'woods', 'woody', 'woof', 'wool', 'woolen',
  'woolly', 'word', 'wordy', 'wore', 'work', 'worker', 'world', 'worm', 'worn', 'worry', 'worse', 'worship',
  'worst', 'worth', 'worthy', 'would', 'wound', 'wove', 'woven', 'wow', 'wrangle', 'wrap', 'wrapper',
  'wrath', 'wreak', 'wreath', 'wreck', 'wren', 'wrench', 'wrest', 'wrestle', 'wretch', 'wriggle', 'wring',
  'wrinkle', 'wrist', 'writ', 'write', 'writer', 'writhe', 'written', 'wrong', 'wrote', 'wrought', 'wrung',
  'wry', 'yacht', 'yak', 'yam', 'yank', 'yap', 'yard', 'yarn', 'yawn', 'yeah', 'year', 'yearn', 'yeast',
  'yell', 'yellow', 'yelp', 'yen', 'yep', 'yes', 'yesterday', 'yet', 'yeti', 'yew', 'yield', 'yip', 'yodel',
  'yoga', 'yogurt', 'yoke', 'yokel', 'yolk', 'yonder', 'you', 'young', 'your', 'yours', 'yourself', 'youth',
  'yowl', 'yuck', 'yule', 'yummy', 'yup', 'zap', 'zeal', 'zealot', 'zebra', 'zero', 'zest', 'zestful',
  'zigzag', 'zilch', 'zinc', 'zing', 'zinnia', 'zip', 'zipper', 'zodiac', 'zombie', 'zone', 'zoo', 'zoom',
]);

const RARE_LETTERS = new Set(['q', 'x', 'z', 'j']);
const UNCOMMON_LETTERS = new Set(['k', 'v', 'w', 'y', 'f', 'h']);
const ADVANCED_SUFFIXES = [
  'ology', 'graphy', 'phobia', 'ization', 'ication', 'escence',
  'itious', 'acious', 'aceous', 'mental', 'ically', 'esque',
  'tion', 'sion', 'ment', 'ance', 'ence', 'ious', 'eous',
];

/**
 * Offline linguistic complexity heuristic (0 = easiest, 10+ = master).
 * Maps words cleanly into 4 vocabulary bands:
 *   Band 0: Class 1 – Class 3 (primary everyday words)
 *   Band 1: Class 5 – Class 8 (middle-school words)
 *   Band 2: Class 10 – Class 12 (senior secondary words)
 *   Band 3: Undergrad – Professor (advanced / rare / long words)
 */
export function classifyWordBand(word: string): 0 | 1 | 2 | 3 {
  if (PRIMARY_CORE_WORDS.has(word) && word.length <= 7) {
    return 0;
  }

  let score = Math.max(0, (word.length - 3) * 1.15);
  let consecutiveConsonants = 0;

  for (let i = 0; i < word.length; i += 1) {
    const ch = word[i];
    if (RARE_LETTERS.has(ch)) {
      score += 2.2;
    } else if (UNCOMMON_LETTERS.has(ch)) {
      score += 0.5;
    }

    if ('aeiou'.includes(ch)) {
      consecutiveConsonants = 0;
    } else {
      consecutiveConsonants += 1;
      if (consecutiveConsonants >= 3) {
        score += 1.2;
      }
    }
  }

  for (const suffix of ADVANCED_SUFFIXES) {
    if (word.length > suffix.length + 2 && word.endsWith(suffix)) {
      score += 1.6;
      break;
    }
  }

  if (word.length <= 5 && score <= 2.8) return 0;
  if (word.length <= 7 && score <= 5.4) return 1;
  if (word.length <= 10 && score <= 8.5) return 2;
  return 3;
}

type BotLexiconIndex = {
  bands: [string[], string[], string[], string[]];
  all: string[];
};

const lexiconIndexCache = new WeakMap<ReadonlySet<string>, BotLexiconIndex>();

function getLexiconIndex(dictionary: ReadonlySet<string>): BotLexiconIndex {
  let cached = lexiconIndexCache.get(dictionary);
  if (cached) return cached;

  const bands: [string[], string[], string[], string[]] = [[], [], [], []];
  const all: string[] = [];

  for (const word of dictionary) {
    all.push(word);
    const band = classifyWordBand(word);
    bands[band].push(word);
  }

  cached = { bands, all };
  lexiconIndexCache.set(dictionary, cached);
  return cached;
}

function matchesConstraints(
  word: string,
  syllable: string,
  usedWords: ReadonlySet<string>,
  rules?: WordValidationRules,
): boolean {
  if (usedWords.has(word) || !word.includes(syllable)) {
    return false;
  }

  const minLen = Math.max(3, rules?.minWordLength ?? 3);
  if (word.length < minLen) {
    return false;
  }

  const constraint = rules?.wordConstraint ?? 'none';
  const prev = rules?.previousWord ?? null;

  if (constraint === 'no-repeat-starter' && prev && prev.length > 0) {
    if (word[0] === prev[0]) return false;
  } else if (constraint === 'chain-last-letter' && prev && prev.length > 0) {
    if (word[0] !== prev[prev.length - 1]) return false;
  } else if (constraint === 'no-double-letters') {
    for (let i = 1; i < word.length; i += 1) {
      if (word[i] === word[i - 1]) return false;
    }
  } else if (constraint === 'min-3-vowels') {
    let vowels = 0;
    for (let i = 0; i < word.length; i += 1) {
      if ('aeiouy'.includes(word[i])) vowels += 1;
    }
    if (vowels < 3) return false;
  } else if (constraint === 'edge-match') {
    if (word.length < 2 || word[0] !== word[word.length - 1]) return false;
  }

  return true;
}

function searchBucket(
  bucket: string[],
  syllable: string,
  usedWords: ReadonlySet<string>,
  rules: WordValidationRules | undefined,
  maxWordLen: number,
  preferLongWords: boolean,
  random: RandomSource,
): string | null {
  const total = bucket.length;
  if (total === 0) return null;

  const start = Math.floor(random() * total);
  let bestCandidate: string | null = null;
  let inspectedMatches = 0;
  const maxMatchesToCompare = preferLongWords ? 8 : 1;

  for (let offset = 0; offset < total; offset += 1) {
    const candidate = bucket[(start + offset) % total];
    if (candidate.length > maxWordLen) continue;
    if (!matchesConstraints(candidate, syllable, usedWords, rules)) continue;

    if (!preferLongWords) {
      return candidate;
    }

    if (bestCandidate === null || candidate.length > bestCandidate.length) {
      bestCandidate = candidate;
    }
    inspectedMatches += 1;
    if (inspectedMatches >= maxMatchesToCompare && bestCandidate.length >= 8) {
      return bestCandidate;
    }
  }

  return bestCandidate;
}

/**
 * Picks a valid word matching the bot's education standard & room constraints.
 * 100% offline deterministic search over the server's dictionary.
 */
export function pickBotWordForTier(
  dictionary: ReadonlySet<string>,
  syllable: string,
  usedWords: ReadonlySet<string>,
  tierId: BotTierId | undefined,
  rules: WordValidationRules | undefined,
  random: RandomSource,
  liveRating?: number,
): string | null {
  // Small fixture dictionaries (tests): linear scan
  if (dictionary.size <= 500) {
    for (const candidate of dictionary) {
      if (matchesConstraints(candidate, syllable, usedWords, rules)) {
        return candidate;
      }
    }
    return null;
  }

  const profile = effectiveProfileForRating(tierId, liveRating);
  const index = getLexiconIndex(dictionary);

  // Order bands starting at preferredBand, then lower bands, then allowed higher bands,
  // with occasional organic variance near the selected tier
  const searchOrder: (0 | 1 | 2 | 3)[] = [];
  searchOrder.push(profile.preferredBand);
  for (let b = profile.preferredBand - 1; b >= 0; b -= 1) {
    searchOrder.push(b as 0 | 1 | 2 | 3);
  }
  for (let b = profile.preferredBand + 1; b <= profile.maxBand; b += 1) {
    searchOrder.push(b as 0 | 1 | 2 | 3);
  }

  for (const band of searchOrder) {
    const pick = searchBucket(
      index.bands[band],
      syllable,
      usedWords,
      rules,
      profile.maxWordLen,
      profile.preferLongWords,
      random,
    );
    if (pick !== null) return pick;
  }

  if (profile.maxBand < 3) {
    const stretchChance = profile.tier.level >= 4 ? 0.65 : 0.25;
    if (random() < stretchChance) {
      const nextBand = Math.min(3, profile.maxBand + 1) as 0 | 1 | 2 | 3;
      const stretched = searchBucket(
        index.bands[nextBand],
        syllable,
        usedWords,
        rules,
        profile.maxWordLen + 3,
        false,
        random,
      );
      if (stretched !== null) return stretched;
    }
  }

  return null;
}

export type BotCurveContext = {
  currentRound: number;
  currentScore: number;
  peakRound?: number;
  targetMaxScore?: number;
};

export function computeTieredBotDelayMs(
  tierId: BotTierId | undefined,
  remainingFuseMs: number,
  random: RandomSource,
  liveRating?: number,
  curve?: BotCurveContext,
): number {
  const profile = effectiveProfileForRating(tierId, liveRating);
  const safeRemaining = Math.max(900, remainingFuseMs);

  let effectiveStumble = profile.stumbleChance;
  let paceMultiplier = 1;

  if (curve) {
    const peakRound = curve.peakRound ?? profile.tier.level * 3 + 2;
    const targetMaxScore = curve.targetMaxScore ?? Math.min(9900, profile.tier.rating + 900);
    // Past the bot's peak round, it begins losing consistency organically.
    if (curve.currentRound > peakRound) {
      const roundsOver = curve.currentRound - peakRound;
      effectiveStumble = Math.min(0.78, effectiveStumble + roundsOver * 0.065);
      paceMultiplier += Math.min(0.65, roundsOver * 0.07);
    }
    // Keep each bot performing randomly near its own target score curve.
    const expectedScoreByRound = targetMaxScore * Math.min(1, Math.max(0.15, curve.currentRound / Math.max(6, peakRound + 6)));
    if (curve.currentScore > expectedScoreByRound * 1.08) {
      effectiveStumble = Math.min(0.8, effectiveStumble + 0.14);
      paceMultiplier += 0.2;
    } else if (curve.currentScore < expectedScoreByRound * 0.72 && curve.currentRound <= peakRound) {
      effectiveStumble = Math.max(0.02, effectiveStumble - 0.06);
      paceMultiplier = Math.max(0.75, paceMultiplier - 0.12);
    }
  }

  if (random() < effectiveStumble) {
    return safeRemaining + 600;
  }

  const span = Math.max(200, profile.maxDelayMs - profile.minDelayMs);
  const desired = Math.round((profile.minDelayMs + Math.floor(random() * span)) * paceMultiplier);
  const maxSafe = Math.max(700, Math.floor(safeRemaining * 0.78));
  return Math.min(desired, maxSafe);
}

export function chooseBotTargetId(
  tierId: BotTierId | undefined,
  clockwiseTargets: readonly { id: string; lives: number; score: number }[],
  random: RandomSource,
  liveRating?: number,
): string | null {
  if (clockwiseTargets.length === 0) return null;
  if (clockwiseTargets.length === 1) return clockwiseTargets[0].id;

  const profile = effectiveProfileForRating(tierId, liveRating);
  if (random() < profile.tacticalTargeting) {
    const sorted = [...clockwiseTargets].sort((a, b) => {
      if (a.lives !== b.lives) return a.lives - b.lives;
      return b.score - a.score;
    });
    return sorted[0].id;
  }

  // Standard pass follows clockwise seat rotation
  return clockwiseTargets[0].id;
}
