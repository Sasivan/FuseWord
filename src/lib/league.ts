import type { UserGameHistoryEntry } from './cookies.js';

export type LeagueTierId =
  | 'unranked'
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'diamond'
  | 'crown'
  | 'ace'
  | 'legendary';

export type LeagueTierDef = {
  id: LeagueTierId;
  label: string;
  minRating: number;
  maxRating: number | null;
  /** RR points required inside this tier to promote to the next tier. */
  rrSpan: number;
  /** Difficulty multiplier on losses & gain compression (Valorant-style MMR curve). */
  difficulty: number;
  color: string;
  /** Target average matches to clear this tier in real lobbies. */
  targetMatches: number;
};

export const LEAGUE_MIN_MATCH_DURATION_SEC = 45;
export const LEAGUE_MAX_MATCH_SCORE = 10_000;
export const LEAGUE_BENCHMARK_20_ROUND_SCORE = 8_000;
export const LEAGUE_FULL_CALIBRATION_MATCHES = 5;

/**
 * Escalating Valorant-inspired competitive tier ladder.
 * Climbing requires consistent top-half finishes against real players:
 *   Bronze (~20 matches) -> Silver (~30) -> Gold (~40) -> Platinum (~50) ->
 *   Diamond (~65) -> Crown (~80) -> Ace (~100) -> Legendary.
 */
export const LEAGUE_TIERS: readonly LeagueTierDef[] = [
  { id: 'bronze', label: 'Bronze', minRating: 0, maxRating: 199, rrSpan: 200, difficulty: 1.0, color: '#cd7f32', targetMatches: 20 },
  { id: 'silver', label: 'Silver', minRating: 200, maxRating: 519, rrSpan: 320, difficulty: 1.08, color: '#b8c4d0', targetMatches: 30 },
  { id: 'gold', label: 'Gold', minRating: 520, maxRating: 969, rrSpan: 450, difficulty: 1.16, color: '#f0b90b', targetMatches: 40 },
  { id: 'platinum', label: 'Platinum', minRating: 970, maxRating: 1569, rrSpan: 600, difficulty: 1.24, color: '#38bdf8', targetMatches: 50 },
  { id: 'diamond', label: 'Diamond', minRating: 1570, maxRating: 2349, rrSpan: 780, difficulty: 1.32, color: '#818cf8', targetMatches: 65 },
  { id: 'crown', label: 'Crown', minRating: 2350, maxRating: 3329, rrSpan: 980, difficulty: 1.4, color: '#c084fc', targetMatches: 80 },
  { id: 'ace', label: 'Ace', minRating: 3330, maxRating: 4529, rrSpan: 1200, difficulty: 1.48, color: '#fb7185', targetMatches: 100 },
  { id: 'legendary', label: 'Legendary', minRating: 4530, maxRating: null, rrSpan: 1000, difficulty: 1.56, color: '#fbbf24', targetMatches: 120 },
];

export const UNRANKED_TIER: LeagueTierDef = {
  id: 'unranked',
  label: 'Unranked',
  minRating: 0,
  maxRating: null,
  rrSpan: 100,
  difficulty: 1.0,
  color: '#94a3b8',
  targetMatches: 0,
};

export type LeagueMatchDelta = {
  matchId: string;
  playedAt: number;
  rank: number;
  totalPlayers: number;
  humanCount: number;
  humanMultiplier: number;
  deltaRR: number;
  ratingAfter: number;
  performanceBonus: number;
};

export type LeagueStanding = {
  ranked: boolean;
  tier: LeagueTierDef;
  tierIndex: number;
  nextTier: LeagueTierDef | null;
  /** Cumulative competitive rating (starts at 0, never drops below 0). */
  rating: number;
  /** Current tier RR displayed on a Valorant-style 0–100 bar. */
  tierRR: number;
  /** Raw points accumulated inside the current tier (e.g., 128 of 200). */
  rawTierPoints: number;
  /** Total points needed to clear the current tier (e.g., 200 for Bronze). */
  rawTierSpan: number;
  /** Progress percentage inside current tier (0..100). */
  progressPct: number;
  /** Last qualifying match's RR delta (+RR / -RR). */
  lastDeltaRR: number | null;
  /** Recent RR deltas (newest first, up to 8 matches). */
  recentDeltas: LeagueMatchDelta[];
  /** All qualifying match RR deltas keyed by matchId. */
  deltasByMatchId: Record<string, LeagueMatchDelta>;
  /** Average real-human RR allocation multiplier across qualifying matches (25..100%). */
  humanMatchPct: number;
  /** Estimated matches remaining to reach the next tier at typical positive pace. */
  matchesToNextEstimate: number | null;
  avgScore: number;
  /** 0..100 relative performance score against 8k (20-round) & 10k (30-round) benchmarks. */
  relativeScore: number;
  winRatePct: number;
  qualifyingMatches: number;
  totalRecordedMatches: number;
  neededForFullCalibration: number;
};

/**
 * Only counts matches where the player actually played:
 * - Completed the full match (!inProgress), OR
 * - Stayed active longer than LEAGUE_MIN_MATCH_DURATION_SEC (45s).
 * Quick join-and-leave matches are excluded from the league calculation.
 */
export function isMatchEligibleForLeague(entry: UserGameHistoryEntry): boolean {
  if (!entry.inProgress) {
    if (entry.durationSec < 15 && entry.wordsPlayed === 0) return false;
    return true;
  }
  return entry.durationSec >= LEAGUE_MIN_MATCH_DURATION_SEC;
}

/**
 * Real-human player multiplier (anti-bot-farming):
 *   1 real human (solo vs bots) -> 0.25x (25%)
 *   2 real humans               -> 0.45x (45%, +20% jump)
 *   3 real humans               -> 0.65x (65%, +20% jump)
 *   4 real humans               -> 0.80x (80%, +15% jump)
 *   5+ real humans              -> 1.00x (100%, full RR allocation)
 */
export function getHumanPlayerMultiplier(humanCount: number): number {
  const safe = Math.max(1, Math.round(humanCount));
  if (safe === 1) return 0.25;
  if (safe === 2) return 0.45;
  if (safe === 3) return 0.65;
  if (safe === 4) return 0.8;
  return 1.0;
}

export function getTierForRating(rating: number): {
  tier: LeagueTierDef;
  tierIndex: number;
  nextTier: LeagueTierDef | null;
  progressPct: number;
  tierRR: number;
  rawTierPoints: number;
  rawTierSpan: number;
} {
  const safeRating = Math.max(0, Math.round(rating));
  let tierIndex = 0;
  for (let i = LEAGUE_TIERS.length - 1; i >= 0; i -= 1) {
    if (safeRating >= LEAGUE_TIERS[i].minRating) {
      tierIndex = i;
      break;
    }
  }
  const tier = LEAGUE_TIERS[tierIndex];
  const nextTier = tierIndex < LEAGUE_TIERS.length - 1 ? LEAGUE_TIERS[tierIndex + 1] : null;
  if (!nextTier) {
    const overflow = safeRating - tier.minRating;
    return {
      tier,
      tierIndex,
      nextTier: null,
      progressPct: 100,
      tierRR: Math.min(999, overflow),
      rawTierPoints: overflow,
      rawTierSpan: tier.rrSpan,
    };
  }
  const span = Math.max(1, nextTier.minRating - tier.minRating);
  const rawTierPoints = Math.max(0, safeRating - tier.minRating);
  const progressPct = Math.max(0, Math.min(100, Math.round((rawTierPoints / span) * 100)));
  return {
    tier,
    tierIndex,
    nextTier,
    progressPct,
    tierRR: Math.min(99, progressPct),
    rawTierPoints,
    rawTierSpan: span,
  };
}

/**
 * Converts average match score (calibrated where ~20 rounds ≈ 8,000 pts and
 * 30 rounds max ≈ 10,000 pts) into a 0–100 Relative Score for profile display.
 */
export function computeRelativeScore(avgScore: number): number {
  const clamped = Math.max(0, Math.min(LEAGUE_MAX_MATCH_SCORE, avgScore));
  if (clamped <= LEAGUE_BENCHMARK_20_ROUND_SCORE) {
    return Math.round((clamped / LEAGUE_BENCHMARK_20_ROUND_SCORE) * 800) / 10;
  }
  const topSpan = LEAGUE_MAX_MATCH_SCORE - LEAGUE_BENCHMARK_20_ROUND_SCORE;
  const topFraction = (clamped - LEAGUE_BENCHMARK_20_ROUND_SCORE) / topSpan;
  return Math.round((80 + topFraction * 20) * 10) / 10;
}

/**
 * Valorant-inspired placement-relative RR delta calculation.
 * In-game points are NOT converted directly into RR; instead they establish
 * placement (#1..#N). Top 50% gain +RR, bottom 50% lose -RR, modified by
 * active performance, current tier difficulty, and real-human multiplier.
 */
export function computeMatchRRDelta(
  entry: UserGameHistoryEntry,
  currentRating: number,
): LeagueMatchDelta {
  const totalPlayers = Math.max(1, Math.round(entry.totalPlayers || 1));
  const botCount = Math.max(0, Math.min(totalPlayers - 1, Math.round(entry.botCount || 0)));
  const humanCount = Math.max(1, totalPlayers - botCount);
  const humanMultiplier = getHumanPlayerMultiplier(humanCount);
  const rank = Math.max(1, Math.min(totalPlayers, Math.round(entry.rank || (entry.won ? 1 : totalPlayers))));
  const { tier } = getTierForRating(currentRating);

  // 1) Placement-relative base RR (top 50% +, bottom 50% -)
  let baseRR = 0;
  if (totalPlayers === 1) {
    // Solo practice never grants a big climb; awards modest positive RR for surviving/playing well
    const roundsFactor = Math.min(1, Math.max(0, entry.rounds) / 12);
    baseRR = entry.wordsPlayed >= 5 ? Math.round(6 + roundsFactor * 10) : 2;
  } else {
    const p = (rank - 1) / (totalPlayers - 1); // 0 = 1st, 1 = last
    const maxGain = 26;
    const maxLoss = 22;
    if (p <= 0.5) {
      // Top half (including exact midpoint -> 0 or small +)
      baseRR = Math.round(((0.5 - p) / 0.5) * maxGain);
    } else {
      baseRR = -Math.round(((p - 0.5) / 0.5) * maxLoss);
    }
    // Slight nudge for exact top-half cutoff on even/odd lobbies
    if (baseRR === 0) {
      baseRR = rank <= Math.ceil(totalPlayers / 2) ? 2 : -2;
    }
  }

  // 2) Valorant-style personal performance bonus (-4 .. +6)
  const wordsBonus = Math.min(3, Math.floor(Math.max(0, entry.wordsPlayed) / 7));
  const survivalBonus = entry.rounds >= 10 ? 2 : entry.rounds >= 5 ? 1 : -1;
  const bestWordBonus = (entry.bestWordPts ?? 0) >= 320 ? 1 : 0;
  const rawPerf = wordsBonus + survivalBonus + bestWordBonus;
  const performanceBonus = Math.max(-4, Math.min(6, rawPerf - (baseRR < 0 ? 1 : 0)));

  // 3) Apply tier difficulty (higher ranks compress gains slightly & amplify losses)
  let adjusted = baseRR + performanceBonus;
  if (adjusted > 0) {
    adjusted = adjusted / Math.pow(tier.difficulty, 0.55);
    // Apply real-human multiplier strictly to gains
    adjusted = Math.round(adjusted * humanMultiplier);
    if (adjusted === 0 && baseRR > 0) adjusted = 1;
  } else if (adjusted < 0) {
    // Losses scale slightly with tier difficulty; bot losses still penalize (min 0.55x)
    const lossScale = Math.max(0.55, humanMultiplier);
    adjusted = Math.round(adjusted * Math.pow(tier.difficulty, 0.35) * lossScale);
    if (adjusted === 0 && baseRR < 0) adjusted = -1;
  }

  // Clamp single-match swings for stability
  const deltaRR = Math.max(-30, Math.min(32, adjusted));
  const ratingAfter = Math.max(0, currentRating + deltaRR);

  return {
    matchId: entry.id,
    playedAt: entry.playedAt,
    rank,
    totalPlayers,
    humanCount,
    humanMultiplier,
    deltaRR,
    ratingAfter,
    performanceBonus,
  };
}

/**
 * Replays qualifying matches chronologically (oldest -> newest) using
 * placement-relative RR deltas and real-human lobby multipliers.
 * New players with 0 qualifying matches are Unranked.
 */
export function computeLeagueFromHistory(
  history: readonly UserGameHistoryEntry[],
): LeagueStanding {
  const qualifying = history.filter(isMatchEligibleForLeague);
  if (qualifying.length === 0) {
    return {
      ranked: false,
      tier: UNRANKED_TIER,
      tierIndex: -1,
      nextTier: LEAGUE_TIERS[0],
      rating: 0,
      tierRR: 0,
      rawTierPoints: 0,
      rawTierSpan: LEAGUE_TIERS[0].rrSpan,
      progressPct: 0,
      lastDeltaRR: null,
      recentDeltas: [],
      deltasByMatchId: {},
      humanMatchPct: 0,
      matchesToNextEstimate: LEAGUE_TIERS[0].targetMatches,
      avgScore: 0,
      relativeScore: 0,
      winRatePct: 0,
      qualifyingMatches: 0,
      totalRecordedMatches: history.length,
      neededForFullCalibration: LEAGUE_FULL_CALIBRATION_MATCHES,
    };
  }

  // Replay chronologically (oldest first)
  const chronological = [...qualifying].sort((a, b) => (a.playedAt || 0) - (b.playedAt || 0));

  let rating = 0;
  let multSum = 0;
  const deltas: LeagueMatchDelta[] = [];
  const deltasByMatchId: Record<string, LeagueMatchDelta> = {};
  for (const entry of chronological) {
    const delta = computeMatchRRDelta(entry, rating);
    rating = delta.ratingAfter;
    multSum += delta.humanMultiplier;
    deltas.push(delta);
    deltasByMatchId[entry.id] = delta;
  }

  const totalScore = qualifying.reduce(
    (sum, item) => sum + Math.max(0, Math.min(LEAGUE_MAX_MATCH_SCORE, item.score)),
    0,
  );
  const avgScore = Math.round(totalScore / qualifying.length);
  const wins = qualifying.filter((m) => m.won || m.rank === 1).length;
  const winRatePct = Math.round((wins / qualifying.length) * 100);
  const relativeScore = computeRelativeScore(avgScore);
  const humanMatchPct = Math.round((multSum / qualifying.length) * 100);

  const { tier, tierIndex, nextTier, progressPct, tierRR, rawTierPoints, rawTierSpan } =
    getTierForRating(rating);

  const recentDeltas = [...deltas].reverse().slice(0, 8);
  const lastDeltaRR = recentDeltas[0]?.deltaRR ?? null;

  let matchesToNextEstimate: number | null = null;
  if (nextTier) {
    const remaining = Math.max(1, nextTier.minRating - rating);
    // Estimate pace from player's recent positive RR avg or fallback baseline ~11 RR/match
    const positiveRecent = recentDeltas.filter((d) => d.deltaRR > 0);
    const avgGain =
      positiveRecent.length > 0
        ? positiveRecent.reduce((acc, d) => acc + d.deltaRR, 0) / positiveRecent.length
        : 11 * Math.max(0.25, humanMatchPct / 100);
    const netPace = Math.max(3, avgGain * 0.85);
    matchesToNextEstimate = Math.max(1, Math.ceil(remaining / netPace));
  }

  return {
    ranked: true,
    tier,
    tierIndex,
    nextTier,
    rating,
    tierRR,
    rawTierPoints,
    rawTierSpan,
    progressPct,
    lastDeltaRR,
    recentDeltas,
    deltasByMatchId,
    humanMatchPct,
    matchesToNextEstimate,
    avgScore,
    relativeScore,
    winRatePct,
    qualifyingMatches: qualifying.length,
    totalRecordedMatches: history.length,
    neededForFullCalibration: Math.max(0, LEAGUE_FULL_CALIBRATION_MATCHES - qualifying.length),
  };
}

export function getLeagueTierByLabel(label?: string | null): LeagueTierDef {
  if (!label) return UNRANKED_TIER;
  const normalized = label.trim().toLowerCase();
  return (
    LEAGUE_TIERS.find(
      (t) => t.id === normalized || t.label.toLowerCase() === normalized,
    ) ?? UNRANKED_TIER
  );
}

/**
 * Fallback label derivation from aggregate public stats (used only when
 * full match history isn't loaded). Uses conservative win/match scaling.
 */
export function deriveLeagueLabelFromAggregate(
  wins: number,
  bestScore: number,
  matchesPlayed = 0,
  _totalScore = 0,
): string {
  void _totalScore;
  if (matchesPlayed <= 0) return 'Unranked';
  const winRate = Math.min(1, wins / Math.max(1, matchesPlayed));
  // Conservative estimate: average ~10 RR per match weighted by win rate
  const estRating = Math.round(matchesPlayed * (4 + winRate * 14) + (bestScore >= 8000 ? 60 : 0));
  return getTierForRating(estRating).tier.label;
}
