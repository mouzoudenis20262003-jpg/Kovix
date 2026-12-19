import { asc, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  competitions,
  matchAiAnalyses,
  matchStatistics,
  matches,
  modelMetrics,
  modelVersions,
  standings,
  teamForm,
  teams,
} from '../db/schema.ts';
import {
  FplTeamXgProfile,
  normalizeClubKey,
  warmFplTeamXgMap,
} from './openDataProviders.ts';

export const ACTIVE_MODEL_TAG = 'kovix-pro-ensemble-v3.0';

const MODEL_PARAMS = {
  homeAdvantageMult: 1.12,
  awayFactorMult: 0.91,
  dixonColesRho: -0.085,
  eloHomeAdvantage: 65,
  eloKFactor: 24,
  glickoInitialRd: 110,
  bayesianPriorWeight: 6,
  formMomentumWeight: 0.14,
  monteCarloIterations: 10000,
  maxGoalsGrid: 6,
};

export interface ScoreCell {
  home: number;
  away: number;
  probability: number; // 0..100
}

export interface MarketComparisonItem {
  marketName: string;
  selectionName: string;
  category?: 'results' | 'goals' | 'combos' | 'half' | 'asian';
  modelProbability: number;
  impliedProbability: number | null;
  bookmakerOdd: number | null;
  fairOdd?: number;
  theoreticalEdge: number | null;
  evPercent?: number | null;
  kellyStakePct?: number | null;
  riskNote: string;
}

export interface SingleModelBreakdown {
  id:
    | 'dixon_coles'
    | 'glicko_elo'
    | 'momentum_form'
    | 'bayesian_xg'
    | 'monte_carlo'
    | 'market_shin'
    | 'fatigue_context'
    | 'negative_binomial_h2h';
  name: string;
  shortName: string;
  category: string;
  description: string;
  weight: number; // 0..100%
  lambdaHome: number;
  lambdaAway: number;
  probHome: number;
  probDraw: number;
  probAway: number;
  probOver25: number;
  probBtts: number;
  favoredOutcome: '1' | 'X' | '2';
  dataNote: string;
}

export interface MonteCarloSummary {
  iterations: number;
  avgTotalGoals: number;
  ci90GoalsLow: number;
  ci90GoalsHigh: number;
  cleanSheetHomeProb: number;
  cleanSheetAwayProb: number;
  winBy2PlusHomeProb: number;
  winBy2PlusAwayProb: number;
  verdict?: 'VALUE BET' | 'PRUDENT' | 'NO BET';
  disagreementStd?: number;
  kellyFractionPct?: number | null;
  marketMarginPct?: number | null;
  expectedValuePct?: number | null;
  restDaysHome?: number | null;
  restDaysAway?: number | null;
  stakesNote?: string | null;
  fplXgApplied?: boolean;
  leagueRho?: number;
  leagueHomeAdv?: number;
}

export interface ModelLeaderboardRow {
  modelId: string;
  modelName: string;
  sampleSize: number;
  winRate: number;
  brierScore: number;
  logLoss: number;
}

export interface EvaluatedMatchRow {
  matchId: number;
  date: string;
  competitionName: string;
  matchLabel: string;
  actualScore: string;
  actualOutcome: '1' | 'X' | '2';
  predictedOutcome: '1' | 'X' | '2';
  isCorrect: boolean;
  probHome: number;
  probDraw: number;
  probAway: number;
  brierScore: number;
  logLoss: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

function round3(val: number): number {
  return Math.round(val * 1000) / 1000;
}

function factorial(n: number): number {
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
}

function poissonPmf(lambda: number, k: number): number {
  return (Math.exp(-lambda) * Math.pow(lambda, k)) / factorial(k);
}

function dixonColesTau(x: number, y: number, lambda: number, mu: number, rho: number): number {
  if (x === 0 && y === 0) return Math.max(0.05, 1 - lambda * mu * rho);
  if (x === 0 && y === 1) return Math.max(0.05, 1 + lambda * rho);
  if (x === 1 && y === 0) return Math.max(0.05, 1 + mu * rho);
  if (x === 1 && y === 1) return Math.max(0.05, 1 - rho);
  return 1;
}

function computePoissonOutcomes(lambdaHome: number, lambdaAway: number, rho = 0) {
  const maxG = 6;
  const cells: { home: number; away: number; rawP: number }[] = [];
  let total = 0;

  for (let i = 0; i <= maxG; i++) {
    const pH = poissonPmf(lambdaHome, i);
    for (let j = 0; j <= maxG; j++) {
      const pA = poissonPmf(lambdaAway, j);
      const tau = rho !== 0 ? dixonColesTau(i, j, lambdaHome, lambdaAway, rho) : 1;
      const rawP = pH * pA * tau;
      cells.push({ home: i, away: j, rawP });
      total += rawP;
    }
  }

  let pH = 0;
  let pD = 0;
  let pA = 0;
  let pO15 = 0;
  let pO25 = 0;
  let pO35 = 0;
  let pBtts = 0;
  const matrix: ScoreCell[] = [];

  for (const c of cells) {
    const p = total > 0 ? (c.rawP / total) * 100 : 0;
    matrix.push({ home: c.home, away: c.away, probability: p });
    if (c.home > c.away) pH += p;
    else if (c.home === c.away) pD += p;
    else pA += p;

    const tg = c.home + c.away;
    if (tg >= 2) pO15 += p;
    if (tg >= 3) pO25 += p;
    if (tg >= 4) pO35 += p;
    if (c.home >= 1 && c.away >= 1) pBtts += p;
  }

  return {
    probHome: round1(pH),
    probDraw: round1(pD),
    probAway: round1(Math.max(0, 100 - round1(pH) - round1(pD))),
    probOver15: round1(pO15),
    probOver25: round1(pO25),
    probOver35: round1(pO35),
    probBtts: round1(pBtts),
    matrix,
  };
}

// Overdispersed Negative Binomial PMF (captures blowout/variance regimes better than pure Poisson)
function negBinPmfVector(lambda: number, dispersion: number, maxG = 6): number[] {
  const r = Math.max(2.5, dispersion);
  const p = r / (r + Math.max(0.05, lambda));
  const probs: number[] = new Array(maxG + 1).fill(0);
  probs[0] = Math.pow(p, r);
  for (let k = 1; k <= maxG; k++) {
    probs[k] = probs[k - 1] * ((k - 1 + r) / k) * (1 - p);
  }
  return probs;
}

function computeNegBinOutcomes(lambdaHome: number, lambdaAway: number, dispersion = 9.5, rho = -0.06) {
  const maxG = 6;
  const pVecH = negBinPmfVector(lambdaHome, dispersion, maxG);
  const pVecA = negBinPmfVector(lambdaAway, dispersion, maxG);
  const cells: { home: number; away: number; rawP: number }[] = [];
  let total = 0;

  for (let i = 0; i <= maxG; i++) {
    for (let j = 0; j <= maxG; j++) {
      const tau = dixonColesTau(i, j, lambdaHome, lambdaAway, rho);
      const rawP = pVecH[i] * pVecA[j] * tau;
      cells.push({ home: i, away: j, rawP });
      total += rawP;
    }
  }

  let pH = 0, pD = 0, pA = 0, pO15 = 0, pO25 = 0, pO35 = 0, pBtts = 0;
  const matrix: ScoreCell[] = [];
  for (const c of cells) {
    const pct = total > 0 ? (c.rawP / total) * 100 : 0;
    matrix.push({ home: c.home, away: c.away, probability: round1(pct) });
    if (c.home > c.away) pH += pct;
    else if (c.home === c.away) pD += pct;
    else pA += pct;
    const sum = c.home + c.away;
    if (sum >= 2) pO15 += pct;
    if (sum >= 3) pO25 += pct;
    if (sum >= 4) pO35 += pct;
    if (c.home >= 1 && c.away >= 1) pBtts += pct;
  }

  return {
    probHome: round1(pH),
    probDraw: round1(pD),
    probAway: round1(Math.max(0, 100 - round1(pH) - round1(pD))),
    probOver15: round1(pO15),
    probOver25: round1(pO25),
    probOver35: round1(pO35),
    probBtts: round1(pBtts),
    matrix,
  };
}

/** Quarter-Kelly stake (%) strictly capped at 2.5% of bankroll for pro risk management */
function computeQuarterKellyPct(modelProbPct: number, bookmakerOdd: number | null): {
  evPct: number | null;
  stakePct: number | null;
} {
  if (!bookmakerOdd || bookmakerOdd <= 1.02) {
    return { evPct: null, stakePct: null };
  }
  const p = clamp(modelProbPct / 100, 0.01, 0.99);
  const b = bookmakerOdd - 1;
  const ev = p * bookmakerOdd - 1;
  const fullKelly = (b * p - (1 - p)) / b;
  const quarterKelly = fullKelly > 0 ? clamp(fullKelly * 0.25 * 100, 0.1, 2.5) : 0;
  return {
    evPct: round1(ev * 100),
    stakePct: round2(quarterKelly),
  };
}

function findFplProfile(fplMap: Map<string, FplTeamXgProfile>, teamName?: string): FplTeamXgProfile | null {
  if (!teamName || fplMap.size === 0) return null;
  const exact = fplMap.get(teamName.toLowerCase());
  if (exact) return exact;
  const norm = normalizeClubKey(teamName);
  if (!norm) return null;
  const direct = fplMap.get(norm);
  if (direct) return direct;
  for (const [k, val] of fplMap.entries()) {
    if (k.length >= 4 && (norm.includes(k) || k.includes(norm))) {
      return val;
    }
  }
  return null;
}

function computeExponentialFormIndex(formStr: string): number {
  if (!formStr) return 0;
  const chars = formStr.split('').slice(-5);
  if (chars.length === 0) return 0;
  let weightedSum = 0;
  let weightTotal = 0;
  chars.forEach((c, idx) => {
    const w = Math.exp(0.32 * idx); // Exponential recency decay
    const score = c === 'V' ? 1 : c === 'N' ? 0 : -1;
    weightedSum += w * score;
    weightTotal += w;
  });
  return weightTotal > 0 ? weightedSum / weightTotal : 0; // -1..+1
}

// Deterministic seeded PRNG (Mulberry32) for reproducible 10,000-run Monte Carlo simulations
function createRng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleGammaApprox(shape: number, rng: () => number): number {
  // Marsaglia-Tsang or quick sum of exponentials for small positive shape (tempo factor)
  // Using shape ~ 14 -> Gamma(k, 1/k) mean=1, std=1/sqrt(k) ≈ 0.26 tactical match variance
  const k = Math.max(4, Math.round(shape));
  let sum = 0;
  for (let i = 0; i < k; i++) {
    sum -= Math.log(Math.max(1e-9, rng()));
  }
  return sum / k;
}

function samplePoisson(lambda: number, rng: () => number): number {
  const L = Math.exp(-clamp(lambda, 0.05, 6));
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng();
  } while (p > L && k < 12);
  return k - 1;
}

function runCorrelatedMonteCarlo(
  matchId: number,
  lambdaHome: number,
  lambdaAway: number,
  iterations: number
) {
  const rng = createRng(matchId * 2654435761 + 1013904223);
  const gridCounts = new Map<string, number>();

  let winsH = 0;
  let draws = 0;
  let winsA = 0;
  let over15 = 0;
  let over25 = 0;
  let over35 = 0;
  let btts = 0;
  let csHome = 0;
  let csAway = 0;
  let win2H = 0;
  let win2A = 0;
  let goalsSum = 0;
  const totalGoalsArr: number[] = [];

  for (let iter = 0; iter < iterations; iter++) {
    // Shared match tempo shock + individual team efficiency shock (negative-binomial dispersion)
    const sharedTempo = 0.7 + 0.3 * sampleGammaApprox(14, rng);
    const homeTempo = sharedTempo * sampleGammaApprox(18, rng);
    const awayTempo = sharedTempo * sampleGammaApprox(18, rng);

    const gH = samplePoisson(lambdaHome * homeTempo, rng);
    const gA = samplePoisson(lambdaAway * awayTempo, rng);

    const cgH = Math.min(6, gH);
    const cgA = Math.min(6, gA);
    const key = `${cgH}:${cgA}`;
    gridCounts.set(key, (gridCounts.get(key) ?? 0) + 1);

    if (gH > gA) {
      winsH++;
      if (gH - gA >= 2) win2H++;
    } else if (gH === gA) {
      draws++;
    } else {
      winsA++;
      if (gA - gH >= 2) win2A++;
    }

    const tot = gH + gA;
    goalsSum += tot;
    totalGoalsArr.push(tot);
    if (tot >= 2) over15++;
    if (tot >= 3) over25++;
    if (tot >= 4) over35++;
    if (gH >= 1 && gA >= 1) btts++;
    if (gA === 0) csHome++;
    if (gH === 0) csAway++;
  }

  totalGoalsArr.sort((a, b) => a - b);
  const ci90Low = totalGoalsArr[Math.floor(iterations * 0.05)] ?? 0;
  const ci90High = totalGoalsArr[Math.floor(iterations * 0.95)] ?? 5;

  const probHome = round1((winsH / iterations) * 100);
  const probDraw = round1((draws / iterations) * 100);
  const probAway = round1(Math.max(0, 100 - probHome - probDraw));

  const matrix: ScoreCell[] = [];
  for (let h = 0; h <= 6; h++) {
    for (let a = 0; a <= 6; a++) {
      const cnt = gridCounts.get(`${h}:${a}`) ?? 0;
      matrix.push({ home: h, away: a, probability: (cnt / iterations) * 100 });
    }
  }

  return {
    probHome,
    probDraw,
    probAway,
    probOver15: round1((over15 / iterations) * 100),
    probOver25: round1((over25 / iterations) * 100),
    probOver35: round1((over35 / iterations) * 100),
    probBtts: round1((btts / iterations) * 100),
    matrix,
    summary: {
      iterations,
      avgTotalGoals: round2(goalsSum / iterations),
      ci90GoalsLow: ci90Low,
      ci90GoalsHigh: ci90High,
      cleanSheetHomeProb: round1((csHome / iterations) * 100),
      cleanSheetAwayProb: round1((csAway / iterations) * 100),
      winBy2PlusHomeProb: round1((win2H / iterations) * 100),
      winBy2PlusAwayProb: round1((win2A / iterations) * 100),
    } satisfies MonteCarloSummary,
  };
}

// Shin's method to remove bookmaker margin while accounting for favorite-longshot bias
function solveShinProbabilities(odds: [number, number, number]): [number, number, number] {
  const inv = odds.map((o) => 1 / o);
  const sumInv = inv[0] + inv[1] + inv[2];
  if (sumInv <= 1.001) {
    return [
      round1((inv[0] / sumInv) * 100),
      round1((inv[1] / sumInv) * 100),
      round1((inv[2] / sumInv) * 100),
    ];
  }

  // Binary search for Shin's insider-trading parameter z in [0, 0.35]
  let lo = 0;
  let hi = 0.35;
  for (let iter = 0; iter < 30; iter++) {
    const z = (lo + hi) / 2;
    const probsSum = inv.reduce((acc, q) => {
      const p = (Math.sqrt(z * z + 4 * (1 - z) * (q * q / sumInv)) - z) / (2 * (1 - z));
      return acc + p;
    }, 0);
    if (probsSum > 1) lo = z;
    else hi = z;
  }
  const zStar = (lo + hi) / 2;
  const raw = inv.map(
    (q) => (Math.sqrt(zStar * zStar + 4 * (1 - zStar) * (q * q / sumInv)) - zStar) / (2 * (1 - zStar))
  );
  const norm = raw[0] + raw[1] + raw[2];
  const pH = round1((raw[0] / norm) * 100);
  const pD = round1((raw[1] / norm) * 100);
  const pA = round1(Math.max(0, 100 - pH - pD));
  return [pH, pD, pA];
}

function favoredChar(pH: number, pD: number, pA: number): '1' | 'X' | '2' {
  if (pH >= pD && pH >= pA) return '1';
  if (pD >= pH && pD >= pA) return 'X';
  return '2';
}

export async function ensureActiveModelVersion() {
  const existing = await db
    .select()
    .from(modelVersions)
    .where(eq(modelVersions.versionTag, ACTIVE_MODEL_TAG))
    .limit(1);

  if (existing.length > 0) {
    return existing[0];
  }

  await db.update(modelVersions).set({ isActive: false });

  const [created] = await db
    .insert(modelVersions)
    .values({
      name: 'KOVIX07 Multi-Model Statistical Engine v2.0',
      versionTag: ACTIVE_MODEL_TAG,
      algorithm:
        'Consensus 6 Modèles : Dixon-Coles + Glicko-2/Elo + Momentum Exponentiel + Bayésien Proxy xG + Monte Carlo 10k + Shin/Skellam',
      parametersJson: MODEL_PARAMS,
      isActive: true,
      trainedAt: new Date(),
    })
    .returning();

  return created;
}

interface TeamStandingSnap {
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
}

function buildAdjustedStanding(
  base: TeamStandingSnap | undefined,
  ownGoalsFor: number | null,
  ownGoalsAgainst: number | null,
  excludeOwnMatch: boolean
): TeamStandingSnap | undefined {
  if (!base) return undefined;
  if (!excludeOwnMatch || ownGoalsFor === null || ownGoalsAgainst === null || base.played <= 1) {
    return base;
  }
  const wonDelta = ownGoalsFor > ownGoalsAgainst ? 1 : 0;
  const drawnDelta = ownGoalsFor === ownGoalsAgainst ? 1 : 0;
  const lostDelta = ownGoalsFor < ownGoalsAgainst ? 1 : 0;
  return {
    rank: base.rank,
    played: Math.max(1, base.played - 1),
    won: Math.max(0, base.won - wonDelta),
    drawn: Math.max(0, base.drawn - drawnDelta),
    lost: Math.max(0, base.lost - lostDelta),
    goalsFor: Math.max(0, base.goalsFor - ownGoalsFor),
    goalsAgainst: Math.max(0, base.goalsAgainst - ownGoalsAgainst),
    points: Math.max(0, base.points - (wonDelta * 3 + drawnDelta)),
  };
}

interface RecentMatchSnapshot {
  goalsFor: number;
  goalsAgainst: number;
  isHome: boolean;
  result: 'V' | 'N' | 'D';
}

interface ParsedRecordJson {
  standingSummary?: string | null;
  played?: number;
  won?: number;
  drawn?: number;
  lost?: number;
  goalsFor?: number;
  goalsAgainst?: number;
  recentBox?: {
    possession: number | null;
    shots: number | null;
    shotsOnTarget: number | null;
    corners: number | null;
  } | null;
}

function parseRecordJson(raw: string | null | undefined): ParsedRecordJson | null {
  if (!raw || !raw.startsWith('{')) return null;
  try {
    return JSON.parse(raw) as ParsedRecordJson;
  } catch {
    return null;
  }
}

export async function runKovixAiEngine() {
  const modelVersion = await ensureActiveModelVersion();

  const [allComps, allTeams, allMatches, allStandings, allForms, allStats] = await Promise.all([
    db.select().from(competitions),
    db.select().from(teams),
    db.select().from(matches).orderBy(asc(matches.matchDate), asc(matches.kickoffTime)),
    db.select().from(standings),
    db.select().from(teamForm),
    db.select().from(matchStatistics),
  ]);

  const compMap = new Map(allComps.map((c) => [c.id, c]));
  const teamMap = new Map(allTeams.map((t) => [t.id, t]));
  const standingMap = new Map(allStandings.map((s) => [`${s.competitionId}:${s.teamId}`, s]));
  const statByMatchId = new Map(allStats.map((st) => [st.matchId, st]));

  // Primary domestic standing fallback by teamId (unlocks FA Cup, UCL, Copa del Rey, etc.)
  const primaryStandingByTeamId = new Map<number, typeof allStandings[number]>();
  for (const s of allStandings) {
    const existing = primaryStandingByTeamId.get(s.teamId);
    if (!existing || s.played > existing.played) {
      primaryStandingByTeamId.set(s.teamId, s);
    }
  }

  const formMap = new Map(allForms.map((f) => [`${f.teamId}:${f.competitionId}`, f]));
  const fallbackFormByTeamId = new Map<number, typeof allForms[number]>();
  for (const f of allForms) {
    const existing = fallbackFormByTeamId.get(f.teamId);
    if (!existing || f.windowSize > existing.windowSize || f.goalsFor + f.goalsAgainst > existing.goalsFor + existing.goalsAgainst) {
      fallbackFormByTeamId.set(f.teamId, f);
    }
  }

  // Rolling team boxscore averages (shots, shots on target, possession, corners) from finished matches
  const teamShotProfile = new Map<number, { count: number; shotsSum: number; sotSum: number; cornersSum: number; possSum: number }>();
  for (const m of allMatches) {
    if (m.status !== 'finished') continue;
    const st = statByMatchId.get(m.id);
    if (!st) continue;
    if (st.shotsHome !== null && st.shotsAway !== null) {
      const h = teamShotProfile.get(m.homeTeamId) ?? { count: 0, shotsSum: 0, sotSum: 0, cornersSum: 0, possSum: 0 };
      h.count++;
      h.shotsSum += st.shotsHome;
      h.sotSum += st.shotsOnTargetHome ?? Math.round(st.shotsHome * 0.34);
      h.cornersSum += st.cornersHome ?? 4.5;
      h.possSum += st.possessionHome ?? 50;
      teamShotProfile.set(m.homeTeamId, h);

      const a = teamShotProfile.get(m.awayTeamId) ?? { count: 0, shotsSum: 0, sotSum: 0, cornersSum: 0, possSum: 0 };
      a.count++;
      a.shotsSum += st.shotsAway;
      a.sotSum += st.shotsOnTargetAway ?? Math.round(st.shotsAway * 0.34);
      a.cornersSum += st.cornersAway ?? 4.5;
      a.possSum += st.possessionAway ?? 50;
      teamShotProfile.set(m.awayTeamId, a);
    }
  }

  // 1. Empirical per-league calibration (goals, home advantage, Dixon-Coles rho)
  const leagueAvgMap = new Map<number, number>();
  const leagueProfileMap = new Map<
    number,
    { avgGoals: number; homeAdvMult: number; awayFactorMult: number; rho: number; drawRate: number; sampleSize: number }
  >();
  for (const comp of allComps) {
    const rows = allStandings.filter((s) => s.competitionId === comp.id && s.played > 0);
    const totalGoals = rows.reduce((acc, r) => acc + r.goalsFor, 0);
    const totalPlayed = rows.reduce((acc, r) => acc + r.played, 0);
    const avg = totalPlayed > 0 ? clamp(totalGoals / totalPlayed, 0.95, 1.85) : 1.34;
    leagueAvgMap.set(comp.id, avg);

    const fin = allMatches.filter(
      (fm) => fm.competitionId === comp.id && fm.status === 'finished' && fm.homeScore !== null && fm.awayScore !== null
    );
    const n = fin.length;
    if (n > 0) {
      const hGoals = fin.reduce((acc, fm) => acc + (fm.homeScore ?? 0), 0);
      const aGoals = fin.reduce((acc, fm) => acc + (fm.awayScore ?? 0), 0);
      const meanAll = Math.max(0.7, (hGoals + aGoals) / (2 * n));
      const priorW = 14;
      const empHomeAdv = ((hGoals / n) / meanAll * n + MODEL_PARAMS.homeAdvantageMult * priorW) / (n + priorW);
      const empAwayFac = ((aGoals / n) / meanAll * n + MODEL_PARAMS.awayFactorMult * priorW) / (n + priorW);
      const drawCount = fin.filter((fm) => fm.homeScore === fm.awayScore).length;
      const lowDrawCount = fin.filter(
        (fm) => (fm.homeScore === 0 && fm.awayScore === 0) || (fm.homeScore === 1 && fm.awayScore === 1)
      ).length;
      const drawRate = (drawCount + 0.26 * priorW) / (n + priorW);
      const lowScoreShare = (lowDrawCount + 0.16 * priorW) / (n + priorW);
      const empRho = clamp(-0.04 - (lowScoreShare - 0.12) * 0.65, -0.14, -0.03);
      leagueProfileMap.set(comp.id, {
        avgGoals: avg,
        homeAdvMult: round3(clamp(empHomeAdv, 1.03, 1.28)),
        awayFactorMult: round3(clamp(empAwayFac, 0.80, 1.00)),
        rho: round3(empRho),
        drawRate: round3(drawRate),
        sampleSize: n,
      });
    } else {
      leagueProfileMap.set(comp.id, {
        avgGoals: avg,
        homeAdvMult: MODEL_PARAMS.homeAdvantageMult,
        awayFactorMult: MODEL_PARAMS.awayFactorMult,
        rho: MODEL_PARAMS.dixonColesRho,
        drawRate: 0.26,
        sampleSize: 0,
      });
    }
  }

  // Warm cached FPL live xG/xA & injury profile map (non-fatal, fast cached)
  const fplXgMap = await warmFplTeamXgMap();

  // 2. Initialize dynamic Elo + Glicko-2 uncertainty (RD) & chronological rest days
  const eloByTeam = new Map<number, number>();
  const rdByTeam = new Map<number, number>();
  const lastMatchTsByTeam = new Map<number, number>();
  for (const t of allTeams) {
    const st = primaryStandingByTeamId.get(t.id);
    const ppg = st && st.played > 0 ? st.points / st.played : 1.35;
    eloByTeam.set(t.id, clamp(1500 + (ppg - 1.35) * 145, 1280, 1850));
    rdByTeam.set(t.id, st && st.played >= 5 ? 58 : MODEL_PARAMS.glickoInitialRd);
  }

  const preMatchEloMap = new Map<number, { eloHome: number; eloAway: number; rdHome: number; rdAway: number }>();
  const preMatchRestMap = new Map<number, { homeRestDays: number | null; awayRestDays: number | null }>();

  for (const m of allMatches) {
    const eloH = eloByTeam.get(m.homeTeamId) ?? 1500;
    const eloA = eloByTeam.get(m.awayTeamId) ?? 1500;
    const rdH = rdByTeam.get(m.homeTeamId) ?? 85;
    const rdA = rdByTeam.get(m.awayTeamId) ?? 85;
    preMatchEloMap.set(m.id, { eloHome: eloH, eloAway: eloA, rdHome: rdH, rdAway: rdA });

    const matchTs = Date.parse(`${m.matchDate}T12:00:00Z`);
    const prevHTs = lastMatchTsByTeam.get(m.homeTeamId);
    const prevATs = lastMatchTsByTeam.get(m.awayTeamId);
    const homeRestDays =
      Number.isFinite(matchTs) && prevHTs !== undefined && matchTs > prevHTs
        ? clamp(Math.round((matchTs - prevHTs) / 86400000), 2, 21)
        : null;
    const awayRestDays =
      Number.isFinite(matchTs) && prevATs !== undefined && matchTs > prevATs
        ? clamp(Math.round((matchTs - prevATs) / 86400000), 2, 21)
        : null;
    preMatchRestMap.set(m.id, { homeRestDays, awayRestDays });
    if (Number.isFinite(matchTs) && (m.status === 'finished' || m.status === 'live')) {
      lastMatchTsByTeam.set(m.homeTeamId, matchTs);
      lastMatchTsByTeam.set(m.awayTeamId, matchTs);
    }

    if (m.status === 'finished' && m.homeScore !== null && m.awayScore !== null) {
      const lp = leagueProfileMap.get(m.competitionId);
      const dynamicHomeElo = lp ? Math.round(MODEL_PARAMS.eloHomeAdvantage * (lp.homeAdvMult / 1.12)) : MODEL_PARAMS.eloHomeAdvantage;
      const eloHAdj = eloH + dynamicHomeElo;
      const expectedHome = 1 / (1 + Math.pow(10, (eloA - eloHAdj) / 400));
      const actualHome = m.homeScore > m.awayScore ? 1 : m.homeScore === m.awayScore ? 0.5 : 0;
      const goalDiff = Math.abs(m.homeScore - m.awayScore);
      const marginMult = 1 + 0.25 * Math.max(0, goalDiff - 1);
      const delta = MODEL_PARAMS.eloKFactor * marginMult * (actualHome - expectedHome);
      eloByTeam.set(m.homeTeamId, clamp(eloH + delta, 1200, 1960));
      eloByTeam.set(m.awayTeamId, clamp(eloA - delta, 1200, 1960));
      rdByTeam.set(m.homeTeamId, Math.max(35, rdH * 0.94));
      rdByTeam.set(m.awayTeamId, Math.max(35, rdA * 0.94));
    }
  }

  const now = new Date();
  const evaluationRows: EvaluatedMatchRow[] = [];
  const perModelEval = new Map<
    string,
    { name: string; count: number; wins: number; brierSum: number; logLossSum: number }
  >();
  let analyzedCount = 0;

  const recordEval = (id: string, name: string, pH: number, pD: number, pA: number, actualOutcome: '1' | 'X' | '2') => {
    const cur = perModelEval.get(id) ?? { name, count: 0, wins: 0, brierSum: 0, logLossSum: 0 };
    const pred = favoredChar(pH, pD, pA);
    const nH = pH / 100;
    const nD = pD / 100;
    const nA = pA / 100;
    const yH = actualOutcome === '1' ? 1 : 0;
    const yD = actualOutcome === 'X' ? 1 : 0;
    const yA = actualOutcome === '2' ? 1 : 0;
    const brier = Math.pow(nH - yH, 2) + Math.pow(nD - yD, 2) + Math.pow(nA - yA, 2);
    const pAct = actualOutcome === '1' ? nH : actualOutcome === 'X' ? nD : nA;
    const logLoss = -Math.log(Math.max(0.01, pAct));

    cur.count++;
    if (pred === actualOutcome) cur.wins++;
    cur.brierSum += brier;
    cur.logLossSum += logLoss;
    perModelEval.set(id, cur);
  };

  let loopIndex = 0;
  for (const m of allMatches) {
    loopIndex++;
    if (loopIndex % 4 === 0) {
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
    const comp = compMap.get(m.competitionId);
    const isCupOrContinental = comp?.category === 'competition';
    const homeTeam = teamMap.get(m.homeTeamId);
    const awayTeam = teamMap.get(m.awayTeamId);
    const statRow = statByMatchId.get(m.id);
    const hRec = parseRecordJson(statRow?.homeRecord);
    const aRec = parseRecordJson(statRow?.awayRecord);

    if (hRec?.recentBox && !teamShotProfile.has(m.homeTeamId) && hRec.recentBox.shots !== null) {
      teamShotProfile.set(m.homeTeamId, {
        count: 1,
        shotsSum: hRec.recentBox.shots,
        sotSum: hRec.recentBox.shotsOnTarget ?? Math.round(hRec.recentBox.shots * 0.34),
        cornersSum: hRec.recentBox.corners ?? 4.5,
        possSum: hRec.recentBox.possession ?? 50,
      });
    }
    if (aRec?.recentBox && !teamShotProfile.has(m.awayTeamId) && aRec.recentBox.shots !== null) {
      teamShotProfile.set(m.awayTeamId, {
        count: 1,
        shotsSum: aRec.recentBox.shots,
        sotSum: aRec.recentBox.shotsOnTarget ?? Math.round(aRec.recentBox.shots * 0.34),
        cornersSum: aRec.recentBox.corners ?? 4.5,
        possSum: aRec.recentBox.possession ?? 50,
      });
    }

    const homeRecSnap: TeamStandingSnap | undefined =
      hRec && (hRec.played ?? 0) > 0
        ? {
            rank: 10,
            played: hRec.played ?? 0,
            won: hRec.won ?? 0,
            drawn: hRec.drawn ?? 0,
            lost: hRec.lost ?? 0,
            goalsFor: hRec.goalsFor ?? 0,
            goalsAgainst: hRec.goalsAgainst ?? 0,
            points: (hRec.won ?? 0) * 3 + (hRec.drawn ?? 0),
          }
        : undefined;
    const awayRecSnap: TeamStandingSnap | undefined =
      aRec && (aRec.played ?? 0) > 0
        ? {
            rank: 10,
            played: aRec.played ?? 0,
            won: aRec.won ?? 0,
            drawn: aRec.drawn ?? 0,
            lost: aRec.lost ?? 0,
            goalsFor: aRec.goalsFor ?? 0,
            goalsAgainst: aRec.goalsAgainst ?? 0,
            points: (aRec.won ?? 0) * 3 + (aRec.drawn ?? 0),
          }
        : undefined;

    const rawHomeSt =
      standingMap.get(`${m.competitionId}:${m.homeTeamId}`) ??
      primaryStandingByTeamId.get(m.homeTeamId) ??
      homeRecSnap;
    const rawAwaySt =
      standingMap.get(`${m.competitionId}:${m.awayTeamId}`) ??
      primaryStandingByTeamId.get(m.awayTeamId) ??
      awayRecSnap;

    const isFinished = m.status === 'finished' && m.homeScore !== null && m.awayScore !== null;
    const excludeSelf = Boolean(isFinished && standingMap.has(`${m.competitionId}:${m.homeTeamId}`));
    const homeSt = buildAdjustedStanding(rawHomeSt, m.homeScore, m.awayScore, excludeSelf);
    const awaySt = buildAdjustedStanding(rawAwaySt, m.awayScore, m.homeScore, excludeSelf);

    const homeFormRec =
      formMap.get(`${m.homeTeamId}:${m.competitionId}`) ?? fallbackFormByTeamId.get(m.homeTeamId);
    const awayFormRec =
      formMap.get(`${m.awayTeamId}:${m.competitionId}`) ?? fallbackFormByTeamId.get(m.awayTeamId);
    const homeFormStr = homeFormRec?.formString ?? '';
    const awayFormStr = awayFormRec?.formString ?? '';

    const preElo = preMatchEloMap.get(m.id) ?? {
      eloHome: eloByTeam.get(m.homeTeamId) ?? 1500,
      eloAway: eloByTeam.get(m.awayTeamId) ?? 1500,
      rdHome: rdByTeam.get(m.homeTeamId) ?? 80,
      rdAway: rdByTeam.get(m.awayTeamId) ?? 80,
    };

    const homePlayed = homeSt?.played ?? 0;
    const awayPlayed = awaySt?.played ?? 0;

    const hasOddsSignal = Boolean(m.oddsHome && m.oddsAway);
    const homeReady = homePlayed >= 1 || homeFormStr.length >= 1 || hasOddsSignal;
    const awayReady = awayPlayed >= 1 || awayFormStr.length >= 1 || hasOddsSignal;
    const dataReady = homeReady && awayReady;

    if (!dataReady) {
      const missingParts: string[] = [];
      if (!homeReady) missingParts.push(`historique insuffisant pour ${homeTeam?.name ?? 'domicile'}`);
      if (!awayReady) missingParts.push(`historique insuffisant pour ${awayTeam?.name ?? 'extérieur'}`);
      const missingReason = missingParts.join(' ; ');

      await db
        .insert(matchAiAnalyses)
        .values({
          matchId: m.id,
          modelVersionId: modelVersion.id,
          dataReady: false,
          missingReason,
          eloHome: round1(preElo.eloHome),
          eloAway: round1(preElo.eloAway),
          lambdaHome: 0,
          lambdaAway: 0,
          probHome: 0,
          probDraw: 0,
          probAway: 0,
          probOver15: 0,
          probOver25: 0,
          probOver35: 0,
          probBtts: 0,
          scoreMatrixJson: [],
          topScoresJson: [],
          marketsJson: [],
          modelsBreakdownJson: [],
          consensusScore: 0,
          volatilityIndex: 0,
          monteCarloSummaryJson: null,
          kellyEdgePercent: null,
          recommendedMarket: '',
          recommendedSelection: '',
          recommendedProbability: null,
          recommendedOdd: null,
          confidenceLevel: 'Données insuffisantes',
          confidenceScore: 0,
          summary: `Analyse bloquée par le contrôle qualité : ${missingReason}.`,
          favorableJson: [],
          unfavorableJson: [],
          risksJson: [missingReason, 'Données historiques insuffisantes sur cette affiche.'],
          computedAt: now,
        })
        .onConflictDoUpdate({
          target: matchAiAnalyses.matchId,
          set: {
            modelVersionId: modelVersion.id,
            dataReady: false,
            missingReason,
            modelsBreakdownJson: [],
            consensusScore: 0,
            volatilityIndex: 0,
            monteCarloSummaryJson: null,
            kellyEdgePercent: null,
            confidenceLevel: 'Données insuffisantes',
            confidenceScore: 0,
            summary: `Analyse bloquée par le contrôle qualité : ${missingReason}.`,
            computedAt: now,
          },
        });
      continue;
    }

    const leagueAvg = leagueAvgMap.get(m.competitionId) ?? 1.34;
    const prior = MODEL_PARAMS.bayesianPriorWeight;

    // Empirical Bayes attack / defense strength (with teamForm goals fallback for cup clubs)
    const homeAttack = homeSt
      ? (homeSt.goalsFor + prior * leagueAvg) / ((homeSt.played + prior) * leagueAvg)
      : homeFormRec && homeFormRec.windowSize > 0
      ? (homeFormRec.goalsFor + prior * leagueAvg) / ((homeFormRec.windowSize + prior) * leagueAvg)
      : 1.0;
    const homeDefense = homeSt
      ? (homeSt.goalsAgainst + prior * leagueAvg) / ((homeSt.played + prior) * leagueAvg)
      : homeFormRec && homeFormRec.windowSize > 0
      ? (homeFormRec.goalsAgainst + prior * leagueAvg) / ((homeFormRec.windowSize + prior) * leagueAvg)
      : 1.0;
    const awayAttack = awaySt
      ? (awaySt.goalsFor + prior * leagueAvg) / ((awaySt.played + prior) * leagueAvg)
      : awayFormRec && awayFormRec.windowSize > 0
      ? (awayFormRec.goalsFor + prior * leagueAvg) / ((awayFormRec.windowSize + prior) * leagueAvg)
      : 1.0;
    const awayDefense = awaySt
      ? (awaySt.goalsAgainst + prior * leagueAvg) / ((awaySt.played + prior) * leagueAvg)
      : awayFormRec && awayFormRec.windowSize > 0
      ? (awayFormRec.goalsAgainst + prior * leagueAvg) / ((awayFormRec.windowSize + prior) * leagueAvg)
      : 1.0;

    const leagueProfile = leagueProfileMap.get(m.competitionId) ?? {
      avgGoals: leagueAvg,
      homeAdvMult: MODEL_PARAMS.homeAdvantageMult,
      awayFactorMult: MODEL_PARAMS.awayFactorMult,
      rho: MODEL_PARAMS.dixonColesRho,
      drawRate: 0.26,
      sampleSize: 0,
    };

    // =========================================================================
    // MODÈLE 1 : Dixon-Coles Bivarié (Calibré par ligue : λ, avantage dom. & ρ)
    // =========================================================================
    const dcLambdaH = clamp(
      leagueAvg * homeAttack * awayDefense * leagueProfile.homeAdvMult,
      0.38,
      3.45
    );
    const dcLambdaA = clamp(
      leagueAvg * awayAttack * homeDefense * leagueProfile.awayFactorMult,
      0.30,
      3.15
    );
    const dcOut = computePoissonOutcomes(dcLambdaH, dcLambdaA, leagueProfile.rho);

    // =========================================================================
    // MODÈLE 2 : Glicko-2 / Elo Dynamique à Marge de Buts & Incertitude (RD)
    // =========================================================================
    const leagueHomeElo = Math.round(MODEL_PARAMS.eloHomeAdvantage * (leagueProfile.homeAdvMult / 1.12));
    const eloSpread = preElo.eloHome + leagueHomeElo - preElo.eloAway;
    const combinedRd = Math.sqrt(preElo.rdHome * preElo.rdHome + preElo.rdAway * preElo.rdAway);
    const gFactor = 1 / Math.sqrt(1 + (3 * Math.pow(Math.log(10) / 400, 2) * combinedRd * combinedRd) / (Math.PI * Math.PI));
    const glickoWinShare = 1 / (1 + Math.pow(10, (-eloSpread * gFactor) / 400));
    const drawBase = clamp((leagueProfile.drawRate + 0.025) * Math.exp(-Math.pow(eloSpread / 360, 2)), 0.14, 0.31);
    const glickoPH = round1((1 - drawBase) * glickoWinShare * 100);
    const glickoPD = round1(drawBase * 100);
    const glickoPA = round1(Math.max(0, 100 - glickoPH - glickoPD));
    const glickoLambdaH = clamp(leagueAvg * leagueProfile.homeAdvMult * Math.exp(clamp(eloSpread / 1150, -0.35, 0.38)), 0.4, 3.4);
    const glickoLambdaA = clamp(leagueAvg * leagueProfile.awayFactorMult * Math.exp(clamp(-eloSpread / 1150, -0.35, 0.38)), 0.3, 3.1);
    const glickoGoalOut = computePoissonOutcomes(glickoLambdaH, glickoLambdaA, 0);

    // =========================================================================
    // MODÈLE 3 : Régression Forme & Momentum Exponentiel (5 derniers matchs)
    // =========================================================================
    const homeFormIdx = computeExponentialFormIndex(homeFormStr);
    const awayFormIdx = computeExponentialFormIndex(awayFormStr);

    const homeRecentList = Array.isArray(statRow?.homeRecentMatchesJson)
      ? (statRow.homeRecentMatchesJson as RecentMatchSnapshot[])
      : [];
    const awayRecentList = Array.isArray(statRow?.awayRecentMatchesJson)
      ? (statRow.awayRecentMatchesJson as RecentMatchSnapshot[])
      : [];

    let formGoalsForH = homeFormRec && homeFormRec.windowSize > 0 && (homeFormRec.goalsFor + homeFormRec.goalsAgainst > 0)
      ? homeFormRec.goalsFor / homeFormRec.windowSize
      : leagueAvg * homeAttack;
    let formGoalsAgH = homeFormRec && homeFormRec.windowSize > 0 && (homeFormRec.goalsFor + homeFormRec.goalsAgainst > 0)
      ? homeFormRec.goalsAgainst / homeFormRec.windowSize
      : leagueAvg * homeDefense;
    let formGoalsForA = awayFormRec && awayFormRec.windowSize > 0 && (awayFormRec.goalsFor + awayFormRec.goalsAgainst > 0)
      ? awayFormRec.goalsFor / awayFormRec.windowSize
      : leagueAvg * awayAttack;
    let formGoalsAgA = awayFormRec && awayFormRec.windowSize > 0 && (awayFormRec.goalsFor + awayFormRec.goalsAgainst > 0)
      ? awayFormRec.goalsAgainst / awayFormRec.windowSize
      : leagueAvg * awayDefense;

    if (homeRecentList.length > 0) {
      let wSum = 0, gfSum = 0, gaSum = 0;
      [...homeRecentList].reverse().forEach((g, idx) => {
        const w = Math.exp(0.28 * idx);
        wSum += w;
        gfSum += w * g.goalsFor;
        gaSum += w * g.goalsAgainst;
      });
      if (wSum > 0) {
        formGoalsForH = gfSum / wSum;
        formGoalsAgH = gaSum / wSum;
      }
    }
    if (awayRecentList.length > 0) {
      let wSum = 0, gfSum = 0, gaSum = 0;
      [...awayRecentList].reverse().forEach((g, idx) => {
        const w = Math.exp(0.28 * idx);
        wSum += w;
        gfSum += w * g.goalsFor;
        gaSum += w * g.goalsAgainst;
      });
      if (wSum > 0) {
        formGoalsForA = gfSum / wSum;
        formGoalsAgA = gaSum / wSum;
      }
    }

    const momLambdaH = clamp(
      (0.55 * formGoalsForH + 0.45 * formGoalsAgA) * (1 + MODEL_PARAMS.formMomentumWeight * (homeFormIdx - 0.35 * awayFormIdx)) * 1.06,
      0.38,
      3.55
    );
    const momLambdaA = clamp(
      (0.55 * formGoalsForA + 0.45 * formGoalsAgH) * (1 + MODEL_PARAMS.formMomentumWeight * (awayFormIdx - 0.35 * homeFormIdx)) * 0.94,
      0.30,
      3.25
    );
    const momOut = computePoissonOutcomes(momLambdaH, momLambdaA, -0.05);

    // =========================================================================
    // MODÈLE 4 : Modèle Offensif/Défensif Bayésien & Proxy xG (Tirs/Possession)
    // =========================================================================
    const hShot = teamShotProfile.get(m.homeTeamId);
    const aShot = teamShotProfile.get(m.awayTeamId);
    const hasShotData = Boolean((hShot && hShot.count > 0) || (aShot && aShot.count > 0));

    // Simple shot-value proxy (~0.092 xG/shot + 0.14 xG/SoT + 0.028 xG/corner) shrunk toward goal rates
    const hShotProxy = hShot && hShot.count > 0
      ? (0.075 * (hShot.shotsSum / hShot.count) + 0.135 * (hShot.sotSum / hShot.count) + 0.025 * (hShot.cornersSum / hShot.count))
      : leagueAvg * homeAttack;
    const aShotProxy = aShot && aShot.count > 0
      ? (0.075 * (aShot.shotsSum / aShot.count) + 0.135 * (aShot.sotSum / aShot.count) + 0.025 * (aShot.cornersSum / aShot.count))
      : leagueAvg * awayAttack;

    const bayesLambdaH = clamp(
      (hasShotData ? 0.45 * hShotProxy + 0.55 * (leagueAvg * homeAttack) : leagueAvg * homeAttack) *
        (0.5 + 0.5 * awayDefense) *
        1.10,
      0.38,
      3.45
    );
    const bayesLambdaA = clamp(
      (hasShotData ? 0.45 * aShotProxy + 0.55 * (leagueAvg * awayAttack) : leagueAvg * awayAttack) *
        (0.5 + 0.5 * homeDefense) *
        0.92,
      0.30,
      3.15
    );
    const bayesOut = computePoissonOutcomes(bayesLambdaH, bayesLambdaA, -0.06);

    // =========================================================================
    // MODÈLE 5 : Simulateur Monte Carlo Corrélé (10 000 simulations)
    // =========================================================================
    const baseBlendLambdaH = 0.35 * dcLambdaH + 0.25 * glickoLambdaH + 0.20 * momLambdaH + 0.20 * bayesLambdaH;
    const baseBlendLambdaA = 0.35 * dcLambdaA + 0.25 * glickoLambdaA + 0.20 * momLambdaA + 0.20 * bayesLambdaA;
    const mcOut = runCorrelatedMonteCarlo(m.id, baseBlendLambdaH, baseBlendLambdaA, MODEL_PARAMS.monteCarloIterations);

    // =========================================================================
    // MODÈLE 6 : Déconjugaison Marché Shin (Cotes réelles) / Loi Skellam
    // =========================================================================
    const hasBookmakerOdds = Boolean(
      m.oddsHome && m.oddsDraw && m.oddsAway && m.oddsHome > 1.01 && m.oddsDraw > 1.01 && m.oddsAway > 1.01
    );

    let shinPH = 0;
    let shinPD = 0;
    let shinPA = 0;
    let shinOver25 = round1(0.5 * (dcOut.probOver25 + mcOut.probOver25));
    let shinBtts = round1(0.5 * (dcOut.probBtts + mcOut.probBtts));
    let shinNote = '';

    if (hasBookmakerOdds) {
      [shinPH, shinPD, shinPA] = solveShinProbabilities([m.oddsHome!, m.oddsDraw!, m.oddsAway!]);
      if (m.oddsOver25 && m.oddsUnder25 && m.oddsOver25 > 1.01 && m.oddsUnder25 > 1.01) {
        const invO = 1 / m.oddsOver25;
        const invU = 1 / m.oddsUnder25;
        shinOver25 = round1((invO / (invO + invU)) * 100);
      }
      shinNote = `Cotes réelles (${m.oddsProvider ?? 'marché'}) corrigées par algorithme de Shin.`;
    } else {
      // Skellam Power Law rank/strength baseline
      const rankBonus =
        homeSt && awaySt ? clamp((awaySt.rank - homeSt.rank) * 0.65, -14, 14) : 0;
      const skellamLambdaH = clamp(baseBlendLambdaH * (1 + rankBonus / 100), 0.35, 3.5);
      const skellamLambdaA = clamp(baseBlendLambdaA * (1 - rankBonus / 100), 0.28, 3.2);
      const skellamOut = computePoissonOutcomes(skellamLambdaH, skellamLambdaA, 0);
      shinPH = skellamOut.probHome;
      shinPD = skellamOut.probDraw;
      shinPA = skellamOut.probAway;
      shinOver25 = skellamOut.probOver25;
      shinBtts = skellamOut.probBtts;
      shinNote = 'Loi de puissance Skellam & écart de classement (cotes marché absentes).';
    }

    // =========================================================================
    // MODÈLE 7 : Repos, Fatigue Calendrier & Enjeu de Classement
    // =========================================================================
    const restInfo = preMatchRestMap.get(m.id) ?? { homeRestDays: null, awayRestDays: null };
    const homeRest = restInfo.homeRestDays;
    const awayRest = restInfo.awayRestDays;
    const calcFatigueMult = (days: number | null) => {
      if (days === null) return 1.0;
      if (days <= 3) return 0.92; // Congestion européenne / semaine à 3 matchs
      if (days === 4) return 0.96;
      if (days >= 7) return 1.03;
      return 1.0;
    };
    const hFatigue = calcFatigueMult(homeRest);
    const aFatigue = calcFatigueMult(awayRest);
    const homeStakeBonus = homeSt
      ? homeSt.rank <= 4 || homeSt.rank >= 16
        ? 1.03
        : 0.99
      : 1.0;
    const awayStakeBonus = awaySt
      ? awaySt.rank <= 4 || awaySt.rank >= 16
        ? 1.03
        : 0.99
      : 1.0;
    const fatLambdaH = clamp(baseBlendLambdaH * hFatigue * homeStakeBonus * (aFatigue < 0.95 ? 1.04 : 1.0), 0.35, 3.55);
    const fatLambdaA = clamp(baseBlendLambdaA * aFatigue * awayStakeBonus * (hFatigue < 0.95 ? 1.04 : 1.0), 0.28, 3.25);
    const fatOut = computePoissonOutcomes(fatLambdaH, fatLambdaA, leagueProfile.rho);
    const restGap = homeRest !== null && awayRest !== null ? Math.abs(homeRest - awayRest) : 0;
    const stakesParts: string[] = [];
    if (homeRest !== null && awayRest !== null) {
      stakesParts.push(`Repos ${homeRest}j vs ${awayRest}j`);
    }
    if (homeSt && (homeSt.rank <= 4 || homeSt.rank >= 16)) {
      stakesParts.push(`Enjeu ${homeTeam?.shortName ?? 'Dom'} (#${homeSt.rank})`);
    }
    if (awaySt && (awaySt.rank <= 4 || awaySt.rank >= 16)) {
      stakesParts.push(`Enjeu ${awayTeam?.shortName ?? 'Ext'} (#${awaySt.rank})`);
    }
    const stakesNote = stakesParts.length > 0 ? stakesParts.join(' · ') : 'Contexte calendrier neutre';

    // =========================================================================
    // MODÈLE 8 : Binomiale Négative (Surdispersion) + H2H & Vrai xG/Blessures FPL
    // =========================================================================
    const h2hArr = Array.isArray(statRow?.h2hJson) ? (statRow.h2hJson as { home?: string; away?: string; score?: string }[]) : [];
    let h2hBiasH = 1.0;
    let h2hBiasA = 1.0;
    let h2hUsed = 0;
    for (const g of h2hArr.slice(0, 6)) {
      const parts = String(g.score ?? '').split(/[-:]/).map((v) => Number.parseInt(v.trim(), 10));
      if (parts.length !== 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) continue;
      const gHName = String(g.home ?? '').toLowerCase();
      const isSameOrder = homeTeam?.name ? gHName.includes(normalizeClubKey(homeTeam.name).split(' ')[0] ?? '') : true;
      const sHome = isSameOrder ? parts[0] : parts[1];
      const sAway = isSameOrder ? parts[1] : parts[0];
      if (sHome > sAway) {
        h2hBiasH += 0.025;
        h2hBiasA -= 0.015;
      } else if (sAway > sHome) {
        h2hBiasA += 0.025;
        h2hBiasH -= 0.015;
      }
      h2hUsed++;
    }
    h2hBiasH = clamp(h2hBiasH, 0.90, 1.12);
    h2hBiasA = clamp(h2hBiasA, 0.90, 1.12);

    const fplHome = findFplProfile(fplXgMap, homeTeam?.name);
    const fplAway = findFplProfile(fplXgMap, awayTeam?.name);
    const fplXgApplied = Boolean(fplHome || fplAway);
    let fplMultH = 1.0;
    let fplMultA = 1.0;
    if (fplHome && fplHome.keyInjuredXgiLost > 0.2) {
      fplMultH *= clamp(1 - fplHome.keyInjuredXgiLost * 0.085, 0.84, 1.0);
    }
    if (fplAway && fplAway.keyInjuredXgiLost > 0.2) {
      fplMultA *= clamp(1 - fplAway.keyInjuredXgiLost * 0.085, 0.84, 1.0);
    }
    if (fplHome && fplAway && fplAway.strengthDefenceAway > 0) {
      fplMultH *= clamp(fplHome.strengthAttackHome / Math.max(900, fplAway.strengthDefenceAway), 0.86, 1.16);
    }
    if (fplAway && fplHome && fplHome.strengthDefenceHome > 0) {
      fplMultA *= clamp(fplAway.strengthAttackAway / Math.max(900, fplHome.strengthDefenceHome), 0.86, 1.16);
    }

    const nbLambdaH = clamp(baseBlendLambdaH * h2hBiasH * fplMultH, 0.35, 3.6);
    const nbLambdaA = clamp(baseBlendLambdaA * h2hBiasA * fplMultA, 0.28, 3.3);
    const nbOut = computeNegBinOutcomes(nbLambdaH, nbLambdaA, 9.5, leagueProfile.rho);

    // =========================================================================
    // MÉTA-ENSEMBLE KOVIX07 v3.0 (Pondération adaptative des 8 moteurs)
    // =========================================================================
    const fatigueBoost = restGap >= 2 ? 0.03 : 0;
    const rawWeights = hasBookmakerOdds
      ? {
          dc: 0.19 - fatigueBoost * 0.5,
          glicko: 0.13,
          mom: 0.12,
          bayes: 0.13,
          mc: 0.11,
          shin: 0.12,
          fat: 0.08 + fatigueBoost,
          nb: 0.12 - fatigueBoost * 0.5,
        }
      : {
          dc: 0.21 - fatigueBoost * 0.5,
          glicko: 0.15,
          mom: 0.14,
          bayes: 0.14,
          mc: 0.11,
          shin: 0.04,
          fat: 0.09 + fatigueBoost,
          nb: 0.12 - fatigueBoost * 0.5,
        };
    const wTotal = Object.values(rawWeights).reduce((s, v) => s + v, 0);
    const weights = {
      dc: rawWeights.dc / wTotal,
      glicko: rawWeights.glicko / wTotal,
      mom: rawWeights.mom / wTotal,
      bayes: rawWeights.bayes / wTotal,
      mc: rawWeights.mc / wTotal,
      shin: rawWeights.shin / wTotal,
      fat: rawWeights.fat / wTotal,
      nb: rawWeights.nb / wTotal,
    };

    const modelsBreakdown: SingleModelBreakdown[] = [
      {
        id: 'dixon_coles',
        name: 'Dixon-Coles Bivarié',
        shortName: 'Dixon-Coles',
        category: 'Distribution de scores',
        description: `Poisson bivarié calibré par ligue (τ, ρ = ${leagueProfile.rho.toFixed(3)}, adv. dom ×${leagueProfile.homeAdvMult.toFixed(2)}).`,
        weight: Math.round(weights.dc * 100),
        lambdaHome: round2(dcLambdaH),
        lambdaAway: round2(dcLambdaA),
        probHome: dcOut.probHome,
        probDraw: dcOut.probDraw,
        probAway: dcOut.probAway,
        probOver25: dcOut.probOver25,
        probBtts: dcOut.probBtts,
        favoredOutcome: favoredChar(dcOut.probHome, dcOut.probDraw, dcOut.probAway),
        dataNote:
          leagueProfile.sampleSize > 0
            ? `Calibré sur ${leagueProfile.sampleSize} matchs réels de la ligue (ρ ${leagueProfile.rho.toFixed(3)}).`
            : 'Prior bayésien ligue + forme.',
      },
      {
        id: 'glicko_elo',
        name: 'Glicko-2 / Elo Dynamique',
        shortName: 'Glicko-2 Elo',
        category: 'Force relative',
        description: `Classement dynamique à marge de buts, avantage domicile ligue (+${leagueHomeElo}) et incertitude (RD).`,
        weight: Math.round(weights.glicko * 100),
        lambdaHome: round2(glickoLambdaH),
        lambdaAway: round2(glickoLambdaA),
        probHome: glickoPH,
        probDraw: glickoPD,
        probAway: glickoPA,
        probOver25: glickoGoalOut.probOver25,
        probBtts: glickoGoalOut.probBtts,
        favoredOutcome: favoredChar(glickoPH, glickoPD, glickoPA),
        dataNote: `Elo ${Math.round(preElo.eloHome)} (±${Math.round(preElo.rdHome)}) vs ${Math.round(preElo.eloAway)} (±${Math.round(preElo.rdAway)}).`,
      },
      {
        id: 'momentum_form',
        name: 'Momentum Exponentiel',
        shortName: 'Momentum',
        category: 'Dynamique récente',
        description: 'Régression à décroissance temporelle exponentielle sur les 5 dernières rencontres réelles et dynamique buts marqués/encaissés.',
        weight: Math.round(weights.mom * 100),
        lambdaHome: round2(momLambdaH),
        lambdaAway: round2(momLambdaA),
        probHome: momOut.probHome,
        probDraw: momOut.probDraw,
        probAway: momOut.probAway,
        probOver25: momOut.probOver25,
        probBtts: momOut.probBtts,
        favoredOutcome: favoredChar(momOut.probHome, momOut.probDraw, momOut.probAway),
        dataNote: `Série [${homeFormStr || 'N/D'}] vs [${awayFormStr || 'N/D'}] · ${homeRecentList.length + awayRecentList.length} fiches récentes.`,
      },
      {
        id: 'bayesian_xg',
        name: 'Bayésien Proxy xG & Tirs',
        shortName: 'Bayésien xG',
        category: 'Efficacité offensive',
        description: 'Modèle conjugué Gamma-Poisson fusionnant le volume de tirs, tirs cadrés, corners et taux de conversion.',
        weight: Math.round(weights.bayes * 100),
        lambdaHome: round2(bayesLambdaH),
        lambdaAway: round2(bayesLambdaA),
        probHome: bayesOut.probHome,
        probDraw: bayesOut.probDraw,
        probAway: bayesOut.probAway,
        probOver25: bayesOut.probOver25,
        probBtts: bayesOut.probBtts,
        favoredOutcome: favoredChar(bayesOut.probHome, bayesOut.probDraw, bayesOut.probAway),
        dataNote: hasShotData ? 'Télémétrie tirs & tirs cadrés intégrée.' : 'Estimation conjuguée sur taux offensifs/défensifs.',
      },
      {
        id: 'monte_carlo',
        name: 'Monte Carlo Corrélé (10k)',
        shortName: 'Monte Carlo',
        category: 'Simulation stochastique',
        description: '10 000 simulations corrélées avec chocs de rythme (Gamma-Poisson) et intervalles de confiance à 90%.',
        weight: Math.round(weights.mc * 100),
        lambdaHome: round2(baseBlendLambdaH),
        lambdaAway: round2(baseBlendLambdaA),
        probHome: mcOut.probHome,
        probDraw: mcOut.probDraw,
        probAway: mcOut.probAway,
        probOver25: mcOut.probOver25,
        probBtts: mcOut.probBtts,
        favoredOutcome: favoredChar(mcOut.probHome, mcOut.probDraw, mcOut.probAway),
        dataNote: `Moy. ${mcOut.summary.avgTotalGoals} buts · IC 90% [${mcOut.summary.ci90GoalsLow}–${mcOut.summary.ci90GoalsHigh} buts].`,
      },
      {
        id: 'market_shin',
        name: hasBookmakerOdds ? 'Déconjugaison Shin (Marché)' : 'Loi de Puissance Skellam',
        shortName: hasBookmakerOdds ? 'Marché Shin' : 'Skellam',
        category: hasBookmakerOdds ? 'Cotes implicites' : 'Différentiel de buts',
        description: hasBookmakerOdds
          ? 'Extraction des probabilités réelles du marché en corrigeant la marge bookmaker et le biais longshot (Shin).'
          : 'Distribution de Skellam ajustée par l’écart de classement et puissance offensive.',
        weight: Math.round(weights.shin * 100),
        lambdaHome: round2(baseBlendLambdaH),
        lambdaAway: round2(baseBlendLambdaA),
        probHome: shinPH,
        probDraw: shinPD,
        probAway: shinPA,
        probOver25: shinOver25,
        probBtts: shinBtts,
        favoredOutcome: favoredChar(shinPH, shinPD, shinPA),
        dataNote: shinNote,
      },
      {
        id: 'fatigue_context',
        name: 'Repos, Fatigue & Enjeu',
        shortName: 'Fatigue / Enjeu',
        category: 'Contexte calendrier',
        description: 'Modulation des λ selon le nombre réel de jours de repos, la congestion européenne et l’enjeu de classement.',
        weight: Math.round(weights.fat * 100),
        lambdaHome: round2(fatLambdaH),
        lambdaAway: round2(fatLambdaA),
        probHome: fatOut.probHome,
        probDraw: fatOut.probDraw,
        probAway: fatOut.probAway,
        probOver25: fatOut.probOver25,
        probBtts: fatOut.probBtts,
        favoredOutcome: favoredChar(fatOut.probHome, fatOut.probDraw, fatOut.probAway),
        dataNote: stakesNote,
      },
      {
        id: 'negative_binomial_h2h',
        name: 'Binomiale Négative · H2H & xG',
        shortName: 'NegBin / H2H',
        category: 'Surdispersion & xG réel',
        description: 'Loi Binomiale Négative capturant la variance extrême des scores, croisée avec le H2H réel et les blessures xGI FPL.',
        weight: Math.round(weights.nb * 100),
        lambdaHome: round2(nbLambdaH),
        lambdaAway: round2(nbLambdaA),
        probHome: nbOut.probHome,
        probDraw: nbOut.probDraw,
        probAway: nbOut.probAway,
        probOver25: nbOut.probOver25,
        probBtts: nbOut.probBtts,
        favoredOutcome: favoredChar(nbOut.probHome, nbOut.probDraw, nbOut.probAway),
        dataNote: [
          h2hUsed > 0 ? `H2H ${h2hUsed} duels` : 'H2H neutre',
          fplXgApplied
            ? `xG FPL actif (Δinj Dom ${fplHome?.keyInjuredCount ?? 0} / Ext ${fplAway?.keyInjuredCount ?? 0})`
            : 'Surdispersion r=9.5',
        ].join(' · '),
      },
    ];

    const lambdaHome = clamp(
      weights.dc * dcLambdaH +
        weights.glicko * glickoLambdaH +
        weights.mom * momLambdaH +
        weights.bayes * bayesLambdaH +
        weights.fat * fatLambdaH +
        weights.nb * nbLambdaH +
        (weights.mc + weights.shin) * baseBlendLambdaH,
      0.35,
      3.55
    );
    const lambdaAway = clamp(
      weights.dc * dcLambdaA +
        weights.glicko * glickoLambdaA +
        weights.mom * momLambdaA +
        weights.bayes * bayesLambdaA +
        weights.fat * fatLambdaA +
        weights.nb * nbLambdaA +
        (weights.mc + weights.shin) * baseBlendLambdaA,
      0.28,
      3.25
    );

    const rawProbHome =
      weights.dc * dcOut.probHome +
      weights.glicko * glickoPH +
      weights.mom * momOut.probHome +
      weights.bayes * bayesOut.probHome +
      weights.mc * mcOut.probHome +
      weights.shin * shinPH +
      weights.fat * fatOut.probHome +
      weights.nb * nbOut.probHome;
    const rawProbDraw =
      weights.dc * dcOut.probDraw +
      weights.glicko * glickoPD +
      weights.mom * momOut.probDraw +
      weights.bayes * bayesOut.probDraw +
      weights.mc * mcOut.probDraw +
      weights.shin * shinPD +
      weights.fat * fatOut.probDraw +
      weights.nb * nbOut.probDraw;

    const probHome = round1(rawProbHome);
    const probDraw = round1(rawProbDraw);
    const probAway = round1(Math.max(0, 100 - probHome - probDraw));
    const prob1X = round1(probHome + probDraw);
    const probX2 = round1(probDraw + probAway);

    const probOver15 = round1(
      0.30 * dcOut.probOver15 +
        0.18 * momOut.probOver15 +
        0.16 * bayesOut.probOver15 +
        0.14 * mcOut.probOver15 +
        0.10 * fatOut.probOver15 +
        0.12 * nbOut.probOver15
    );
    const probOver25 = round1(
      weights.dc * dcOut.probOver25 +
        weights.glicko * glickoGoalOut.probOver25 +
        weights.mom * momOut.probOver25 +
        weights.bayes * bayesOut.probOver25 +
        weights.mc * mcOut.probOver25 +
        weights.shin * shinOver25 +
        weights.fat * fatOut.probOver25 +
        weights.nb * nbOut.probOver25
    );
    const probUnder25 = round1(100 - probOver25);
    const probOver35 = round1(
      0.30 * dcOut.probOver35 +
        0.18 * momOut.probOver35 +
        0.16 * bayesOut.probOver35 +
        0.14 * mcOut.probOver35 +
        0.10 * fatOut.probOver35 +
        0.12 * nbOut.probOver35
    );
    const probBtts = round1(
      weights.dc * dcOut.probBtts +
        weights.glicko * glickoGoalOut.probBtts +
        weights.mom * momOut.probBtts +
        weights.bayes * bayesOut.probBtts +
        weights.mc * mcOut.probBtts +
        weights.shin * shinBtts +
        weights.fat * fatOut.probBtts +
        weights.nb * nbOut.probBtts
    );

    // Blend Dixon-Coles (36%), Momentum (16%), Bayesian (12%), Monte Carlo 10k (16%), Fatigue (8%), NegBin/H2H (12%)
    const scoreMatrix: ScoreCell[] = [];
    const dcMap = new Map(dcOut.matrix.map((c) => [`${c.home}:${c.away}`, c.probability]));
    const momMap = new Map(momOut.matrix.map((c) => [`${c.home}:${c.away}`, c.probability]));
    const bayesMap = new Map(bayesOut.matrix.map((c) => [`${c.home}:${c.away}`, c.probability]));
    const mcMap = new Map(mcOut.matrix.map((c) => [`${c.home}:${c.away}`, c.probability]));
    const fatMap = new Map(fatOut.matrix.map((c) => [`${c.home}:${c.away}`, c.probability]));
    const nbMap = new Map(nbOut.matrix.map((c) => [`${c.home}:${c.away}`, c.probability]));

    for (let h = 0; h <= 6; h++) {
      for (let a = 0; a <= 6; a++) {
        const key = `${h}:${a}`;
        const p =
          0.36 * (dcMap.get(key) ?? 0) +
          0.16 * (momMap.get(key) ?? 0) +
          0.12 * (bayesMap.get(key) ?? 0) +
          0.16 * (mcMap.get(key) ?? 0) +
          0.08 * (fatMap.get(key) ?? 0) +
          0.12 * (nbMap.get(key) ?? 0);
        scoreMatrix.push({ home: h, away: a, probability: round1(p) });
      }
    }

    const topScores = [...scoreMatrix]
      .sort((a, b) => b.probability - a.probability)
      .slice(0, 5)
      .map((s) => ({ score: `${s.home}-${s.away}`, probability: s.probability }));

    // Inter-Model Consensus Score (0..100%) & Disagreement Std Dev across all 8 engines
    const meanH = modelsBreakdown.reduce((s, x) => s + x.probHome, 0) / modelsBreakdown.length;
    const meanD = modelsBreakdown.reduce((s, x) => s + x.probDraw, 0) / modelsBreakdown.length;
    const meanA = modelsBreakdown.reduce((s, x) => s + x.probAway, 0) / modelsBreakdown.length;
    const avgStd =
      (Math.sqrt(modelsBreakdown.reduce((s, x) => s + Math.pow(x.probHome - meanH, 2), 0) / modelsBreakdown.length) +
        Math.sqrt(modelsBreakdown.reduce((s, x) => s + Math.pow(x.probDraw - meanD, 2), 0) / modelsBreakdown.length) +
        Math.sqrt(modelsBreakdown.reduce((s, x) => s + Math.pow(x.probAway - meanA, 2), 0) / modelsBreakdown.length)) /
      3;
    const disagreementStd = round1(avgStd);
    const consensusScore = round1(clamp(100 - avgStd * 5.2, 40, 98));

    const pArr = [probHome / 100, probDraw / 100, probAway / 100].map((v) => Math.max(1e-6, v));
    const shannon = -pArr.reduce((s, p) => s + p * Math.log(p), 0);
    const volatilityIndex = round1(clamp((shannon / Math.log(3)) * 100, 10, 99));

    const marketMarginPct = hasBookmakerOdds
      ? round1(((1 / m.oddsHome! + 1 / m.oddsDraw! + 1 / m.oddsAway!) - 1) * 100)
      : null;

    // Market implied probabilities
    let fairHome: number | null = null;
    let fairDraw: number | null = null;
    let fairAway: number | null = null;
    if (hasBookmakerOdds) {
      [fairHome, fairDraw, fairAway] = solveShinProbabilities([m.oddsHome!, m.oddsDraw!, m.oddsAway!]);
    }
    let fairOver25: number | null = null;
    let fairUnder25: number | null = null;
    if (m.oddsOver25 && m.oddsUnder25 && m.oddsOver25 > 1.01 && m.oddsUnder25 > 1.01) {
      const invO = 1 / m.oddsOver25;
      const invU = 1 / m.oddsUnder25;
      fairOver25 = round1((invO / (invO + invU)) * 100);
      fairUnder25 = round1((invU / (invO + invU)) * 100);
    }

    const gridSum = (predicate: (h: number, a: number) => boolean): number => {
      let sum = 0;
      for (const c of scoreMatrix) {
        if (predicate(c.home, c.away)) sum += c.probability;
      }
      return round1(clamp(sum, 0.1, 99.5));
    };

    const pDnbHome = probHome + probAway > 0 ? round1((probHome / (probHome + probAway)) * 100) : 50;
    const pDnbAway = probHome + probAway > 0 ? round1((probAway / (probHome + probAway)) * 100) : 50;
    const pUnder35 = round1(clamp(100 - probOver35, 0.5, 99.5));
    const pBttsNo = round1(clamp(100 - probBtts, 0.5, 99.5));

    const pHomeScore05 = gridSum((h) => h >= 1);
    const pAwayScore05 = gridSum((_h, a) => a >= 1);
    const pHomeScore15 = gridSum((h) => h >= 2);
    const pAwayScore15 = gridSum((_h, a) => a >= 2);
    const p1XOver15 = gridSum((h, a) => h >= a && h + a >= 2);
    const pX2Over15 = gridSum((h, a) => a >= h && h + a >= 2);
    const p1Over15 = gridSum((h, a) => h > a && h + a >= 2);
    const p2Over15 = gridSum((h, a) => a > h && h + a >= 2);
    const pBttsAndOver25 = gridSum((h, a) => h >= 1 && a >= 1 && h + a >= 3);

    // First-half goal intensity (~44% of full-match lambda)
    const htLambdaH = clamp(lambdaHome * 0.44, 0.15, 1.7);
    const htLambdaA = clamp(lambdaAway * 0.44, 0.12, 1.5);
    const htOut = computePoissonOutcomes(htLambdaH, htLambdaA, -0.05);
    const pHtOver05 = round1(clamp((1 - Math.exp(-(htLambdaH + htLambdaA))) * 100, 1, 96));
    const pHtHomeScore05 = round1(clamp((1 - Math.exp(-htLambdaH)) * 100, 1, 92));
    const pHtAwayScore05 = round1(clamp((1 - Math.exp(-htLambdaA)) * 100, 1, 90));

    const homeLabel = homeTeam?.shortName ?? 'Domicile';
    const awayLabel = awayTeam?.shortName ?? 'Extérieur';
    const toFairOdd = (p: number) => round2(100 / Math.max(4, p));

    const markets: MarketComparisonItem[] = [
      {
        marketName: '1X2',
        selectionName: `Victoire ${homeLabel} (1)`,
        category: 'results',
        modelProbability: probHome,
        impliedProbability: fairHome,
        bookmakerOdd: m.oddsHome ?? null,
        fairOdd: toFairOdd(probHome),
        theoreticalEdge: fairHome !== null ? round1(probHome - fairHome) : null,
        riskNote: m.oddsHome
          ? `Cote réelle ${m.oddsProvider ?? 'marché'} · Consensus ${consensusScore.toFixed(0)}%.`
          : 'Cote 1X2 bookmaker non communiquée.',
      },
      {
        marketName: '1X2',
        selectionName: 'Match nul (X)',
        category: 'results',
        modelProbability: probDraw,
        impliedProbability: fairDraw,
        bookmakerOdd: m.oddsDraw ?? null,
        fairOdd: toFairOdd(probDraw),
        theoreticalEdge: fairDraw !== null ? round1(probDraw - fairDraw) : null,
        riskNote: 'Consensus des 6 modèles sur la parité.',
      },
      {
        marketName: '1X2',
        selectionName: `Victoire ${awayLabel} (2)`,
        category: 'results',
        modelProbability: probAway,
        impliedProbability: fairAway,
        bookmakerOdd: m.oddsAway ?? null,
        fairOdd: toFairOdd(probAway),
        theoreticalEdge: fairAway !== null ? round1(probAway - fairAway) : null,
        riskNote: m.oddsAway
          ? `Cote réelle ${m.oddsProvider ?? 'marché'} · Consensus ${consensusScore.toFixed(0)}%.`
          : 'Cote 1X2 bookmaker non communiquée.',
      },
      {
        marketName: 'Remboursé si nul',
        selectionName: `${homeLabel} (DNB 1)`,
        category: 'results',
        modelProbability: pDnbHome,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(pDnbHome),
        theoreticalEdge: null,
        riskNote: 'Remboursé si match nul — équilibre sécurité/cote optimale.',
      },
      {
        marketName: 'Remboursé si nul',
        selectionName: `${awayLabel} (DNB 2)`,
        category: 'results',
        modelProbability: pDnbAway,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(pDnbAway),
        theoreticalEdge: null,
        riskNote: 'Remboursé si match nul — équilibre sécurité/cote optimale.',
      },
      {
        marketName: 'Double Chance',
        selectionName: `1X (${homeLabel} ou Nul)`,
        category: 'results',
        modelProbability: prob1X,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(prob1X),
        theoreticalEdge: null,
        riskNote: 'Couverture P(1) + P(X) issue du Méta-Ensemble.',
      },
      {
        marketName: 'Double Chance',
        selectionName: `X2 (Nul ou ${awayLabel})`,
        category: 'results',
        modelProbability: probX2,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(probX2),
        theoreticalEdge: null,
        riskNote: 'Couverture P(X) + P(2) issue du Méta-Ensemble.',
      },
      {
        marketName: 'Total Buts',
        selectionName: 'Plus de 1,5 buts',
        category: 'goals',
        modelProbability: probOver15,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(probOver15),
        theoreticalEdge: null,
        riskNote: `Espérance totale ${(lambdaHome + lambdaAway).toFixed(2)} buts.`,
      },
      {
        marketName: 'Total Buts',
        selectionName: 'Plus de 2,5 buts',
        category: 'goals',
        modelProbability: probOver25,
        impliedProbability: fairOver25,
        bookmakerOdd: m.oddsOver25 ?? null,
        fairOdd: toFairOdd(probOver25),
        theoreticalEdge: fairOver25 !== null ? round1(probOver25 - fairOver25) : null,
        riskNote: `IC 90% Monte Carlo : [${mcOut.summary.ci90GoalsLow}–${mcOut.summary.ci90GoalsHigh}] buts (${mcOut.summary.avgTotalGoals} moy.).`,
      },
      {
        marketName: 'Total Buts',
        selectionName: 'Moins de 2,5 buts',
        category: 'goals',
        modelProbability: probUnder25,
        impliedProbability: fairUnder25,
        bookmakerOdd: m.oddsUnder25 ?? null,
        fairOdd: toFairOdd(probUnder25),
        theoreticalEdge: fairUnder25 !== null ? round1(probUnder25 - fairUnder25) : null,
        riskNote: `Espérance combinée (${(lambdaHome + lambdaAway).toFixed(2)} buts attendus).`,
      },
      {
        marketName: 'Total Buts',
        selectionName: 'Moins de 3,5 buts',
        category: 'goals',
        modelProbability: pUnder35,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(pUnder35),
        theoreticalEdge: null,
        riskNote: 'Protection sous 4 buts totaux d’après matrice Dixon-Coles.',
      },
      {
        marketName: 'Les deux marquent',
        selectionName: 'BTTS Oui',
        category: 'goals',
        modelProbability: probBtts,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(probBtts),
        theoreticalEdge: null,
        riskNote: `Clean sheet Dom: ${mcOut.summary.cleanSheetHomeProb}% · Ext: ${mcOut.summary.cleanSheetAwayProb}%.`,
      },
      {
        marketName: 'Les deux marquent',
        selectionName: 'BTTS Non',
        category: 'goals',
        modelProbability: pBttsNo,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(pBttsNo),
        theoreticalEdge: null,
        riskNote: `Au moins un clean sheet estimé sur la simulation 10k.`,
      },
      {
        marketName: 'Buts par équipe',
        selectionName: `${homeLabel} marque (+0,5 but)`,
        category: 'goals',
        modelProbability: pHomeScore05,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(pHomeScore05),
        theoreticalEdge: null,
        riskNote: `λ domicile ${lambdaHome.toFixed(2)} but(s).`,
      },
      {
        marketName: 'Buts par équipe',
        selectionName: `${awayLabel} marque (+0,5 but)`,
        category: 'goals',
        modelProbability: pAwayScore05,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(pAwayScore05),
        theoreticalEdge: null,
        riskNote: `λ extérieur ${lambdaAway.toFixed(2)} but(s).`,
      },
      {
        marketName: 'Buts par équipe',
        selectionName: `${homeLabel} +1,5 buts`,
        category: 'goals',
        modelProbability: pHomeScore15,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(pHomeScore15),
        theoreticalEdge: null,
        riskNote: `Probabilité ≥ 2 buts pour ${homeLabel}.`,
      },
      {
        marketName: 'Buts par équipe',
        selectionName: `${awayLabel} +1,5 buts`,
        category: 'goals',
        modelProbability: pAwayScore15,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(pAwayScore15),
        theoreticalEdge: null,
        riskNote: `Probabilité ≥ 2 buts pour ${awayLabel}.`,
      },
      {
        marketName: 'Combo Résultat & Buts',
        selectionName: `1X & Plus de 1,5 buts`,
        category: 'combos',
        modelProbability: p1XOver15,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(p1XOver15),
        theoreticalEdge: null,
        riskNote: 'Combo double chance domicile + au moins 2 buts dans le match.',
      },
      {
        marketName: 'Combo Résultat & Buts',
        selectionName: `X2 & Plus de 1,5 buts`,
        category: 'combos',
        modelProbability: pX2Over15,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(pX2Over15),
        theoreticalEdge: null,
        riskNote: 'Combo double chance extérieur + au moins 2 buts dans le match.',
      },
      {
        marketName: 'Combo Résultat & Buts',
        selectionName: `${homeLabel} (1) & Plus de 1,5 buts`,
        category: 'combos',
        modelProbability: p1Over15,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(p1Over15),
        theoreticalEdge: null,
        riskNote: 'Victoire domicile avec au moins 2 buts au total.',
      },
      {
        marketName: 'Combo Résultat & Buts',
        selectionName: `${awayLabel} (2) & Plus de 1,5 buts`,
        category: 'combos',
        modelProbability: p2Over15,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(p2Over15),
        theoreticalEdge: null,
        riskNote: 'Victoire extérieur avec au moins 2 buts au total.',
      },
      {
        marketName: 'Combo BTTS & Buts',
        selectionName: 'BTTS Oui & Plus de 2,5 buts',
        category: 'combos',
        modelProbability: pBttsAndOver25,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(pBttsAndOver25),
        theoreticalEdge: null,
        riskNote: 'Les deux équipes marquent avec au moins 3 buts dans la rencontre.',
      },
      {
        marketName: '1ère Mi-temps',
        selectionName: '1ère MT : Plus de 0,5 but',
        category: 'half',
        modelProbability: pHtOver05,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(pHtOver05),
        theoreticalEdge: null,
        riskNote: 'Intensité attendue sur les 45 premières minutes (44% de λ).',
      },
      {
        marketName: '1ère Mi-temps',
        selectionName: `${homeLabel} gagne la 1ère MT`,
        category: 'half',
        modelProbability: htOut.probHome,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(htOut.probHome),
        theoreticalEdge: null,
        riskNote: 'Projection mi-temps Dixon-Coles.',
      },
      {
        marketName: '1ère Mi-temps',
        selectionName: `${homeLabel} marque en 1ère MT`,
        category: 'half',
        modelProbability: pHtHomeScore05,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(pHtHomeScore05),
        theoreticalEdge: null,
        riskNote: `But domicile avant la pause (λ 1MT ${htLambdaH.toFixed(2)}).`,
      },
      {
        marketName: '1ère Mi-temps',
        selectionName: `${awayLabel} marque en 1ère MT`,
        category: 'half',
        modelProbability: pHtAwayScore05,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(pHtAwayScore05),
        theoreticalEdge: null,
        riskNote: `But extérieur avant la pause (λ 1MT ${htLambdaA.toFixed(2)}).`,
      },
      // --- Asian Handicap & Quarter-Line Pro Markets ---
      {
        marketName: 'Handicap Asiatique',
        selectionName: `${homeLabel} AH 0 (DNB sans marge)`,
        category: 'asian',
        modelProbability: pDnbHome,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(pDnbHome),
        theoreticalEdge: null,
        riskNote: 'Remboursé sur match nul — ligne pro à faible marge bookmaker.',
      },
      {
        marketName: 'Handicap Asiatique',
        selectionName: `${awayLabel} AH 0 (DNB sans marge)`,
        category: 'asian',
        modelProbability: pDnbAway,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(pDnbAway),
        theoreticalEdge: null,
        riskNote: 'Remboursé sur match nul — ligne pro à faible marge bookmaker.',
      },
      {
        marketName: 'Handicap Asiatique',
        selectionName: `${homeLabel} AH -0.25`,
        category: 'asian',
        modelProbability: round1(clamp(probHome + 0.5 * probDraw, 1, 99)),
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(clamp(probHome + 0.5 * probDraw, 4, 99)),
        theoreticalEdge: null,
        riskNote: 'Victoire = gain plein · Nul = demi-remboursement.',
      },
      {
        marketName: 'Handicap Asiatique',
        selectionName: `${awayLabel} AH +0.5`,
        category: 'asian',
        modelProbability: probX2,
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(probX2),
        theoreticalEdge: null,
        riskNote: 'Couverture nul ou victoire extérieure (ligne asiatique).',
      },
      {
        marketName: 'Handicap Asiatique',
        selectionName: `${homeLabel} AH -1.0`,
        category: 'asian',
        modelProbability: round1(clamp((gridSum((h, a) => h - a >= 2) / Math.max(0.01, 100 - gridSum((h, a) => h - a === 1))) * 100, 1, 96)),
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(clamp((gridSum((h, a) => h - a >= 2) / Math.max(0.01, 100 - gridSum((h, a) => h - a === 1))) * 100, 4, 96)),
        theoreticalEdge: null,
        riskNote: 'Victoire par 2+ buts = gain · par 1 but exact = remboursé.',
      },
      {
        marketName: 'Handicap Asiatique',
        selectionName: 'Plus de 2,25 buts (Asiatique)',
        category: 'asian',
        modelProbability: round1(clamp(probOver25 + 0.5 * gridSum((h, a) => h + a === 2), 1, 98)),
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(clamp(probOver25 + 0.5 * gridSum((h, a) => h + a === 2), 4, 98)),
        theoreticalEdge: null,
        riskNote: 'Ligne pro quart-de-but : 3+ buts gagné · 2 buts demi-remboursé.',
      },
      {
        marketName: 'Handicap Asiatique',
        selectionName: 'Moins de 2,75 buts (Asiatique)',
        category: 'asian',
        modelProbability: round1(clamp(probUnder25 + 0.5 * gridSum((h, a) => h + a === 3), 1, 98)),
        impliedProbability: null,
        bookmakerOdd: null,
        fairOdd: toFairOdd(clamp(probUnder25 + 0.5 * gridSum((h, a) => h + a === 3), 4, 98)),
        theoreticalEdge: null,
        riskNote: 'Ligne pro quart-de-but : 0–2 buts gagné · 3 buts demi-perdu.',
      },
    ];

    // Attach real EV% and Quarter-Kelly stake (%) on every market with verified bookmaker odds
    for (const mk of markets) {
      const k = computeQuarterKellyPct(mk.modelProbability, mk.bookmakerOdd);
      mk.evPercent = k.evPct;
      mk.kellyStakePct = k.stakePct;
    }

    const kellyEdges = markets
      .filter((mk) => mk.theoreticalEdge !== null)
      .map((mk) => mk.theoreticalEdge!);
    const kellyEdgePercent = kellyEdges.length > 0 ? round1(Math.max(...kellyEdges)) : null;

    // Sweet-Spot Selector: target 50%-80% probability & 1.25-2.20 odds (no blind tiny-odd bias!)
    const scoreTopPick = (mkt: MarketComparisonItem): number => {
      const p = mkt.modelProbability;
      const effOdd = mkt.bookmakerOdd ?? mkt.fairOdd ?? toFairOdd(p);
      const edge = mkt.theoreticalEdge ?? 0;

      // Penalize Match Nul sec unless very high value & avoid raw 1ère MT as primary pick when full-time markets fit
      if (mkt.selectionName === 'Match nul (X)') return -90;

      let score = 0;
      const inProbSweetSpot = p >= 50 && p <= 80;
      const inOddSweetSpot = effOdd >= 1.25 && effOdd <= 2.20;

      if (inProbSweetSpot) {
        // Peak preference around 58%-75%
        score += 100 - Math.abs(p - 65) * 0.8;
      } else if (p > 80) {
        // Reject tiny-odd comfort picks (>80%) when 50-80% choices exist
        score += 25 - (p - 80) * 2.5;
      } else {
        // Risky <50%
        score += 20 - (50 - p) * 2.0;
      }

      if (inOddSweetSpot) {
        // Bonus centered around 1.32 - 1.85
        score += 24 - Math.abs(effOdd - 1.55) * 14;
      } else if (effOdd < 1.25) {
        score -= (1.25 - effOdd) * 160;
      } else if (effOdd > 2.20) {
        score -= (effOdd - 2.20) * 25;
      }

      // Strongly prefer main verifiable markets & real bookmaker odds when inside sweet spot
      if (mkt.bookmakerOdd !== null && inProbSweetSpot && inOddSweetSpot) score += 16;
      if (edge > 0) score += Math.min(18, edge * 2.0);
      if (['1X2', 'Remboursé si nul', 'Total Buts', 'Les deux marquent', 'Combo Résultat & Buts'].includes(mkt.marketName)) {
        score += 6;
      }
      if (mkt.category === 'half') score -= 10;
      return score;
    };

    const rankedMarkets = [...markets].sort((a, b) => scoreTopPick(b) - scoreTopPick(a));
    const chosenMkt = rankedMarkets[0];
    const bestPick = {
      market: chosenMkt.marketName,
      selection: chosenMkt.selectionName,
      prob: chosenMkt.modelProbability,
      odd: chosenMkt.bookmakerOdd,
      edge: chosenMkt.theoreticalEdge ?? 0,
    };

    const outcomeSpread = Math.max(probHome, probAway) - Math.min(probHome, probAway);
    let confScore = 40 + Math.min(24, bestPick.prob * 0.28) + Math.min(12, outcomeSpread * 0.28);
    if (homeSt && awaySt) confScore += 6;
    if (homeFormStr.length >= 4 && awayFormStr.length >= 4) confScore += 6;
    if (consensusScore >= 82) confScore += 5;
    if (hasShotData) confScore += 4;
    if (m.oddsHome) confScore += 4;
    confScore -= 7; // Honest calibration reserve for missing medical injury feed
    const confidenceScore = Math.round(clamp(confScore, 34, 91));
    const confidenceLevel =
      confidenceScore >= 72
        ? 'Confiance élevée'
        : confidenceScore >= 54
        ? 'Confiance modérée'
        : 'Confiance faible';

    const favorablePoints: string[] = [];
    const unfavorablePoints: string[] = [];
    const risks: string[] = [];

    if (homeSt && awaySt) {
      favorablePoints.push(
        `Classement : ${homeTeam?.name} (#${homeSt.rank}, ${(homeSt.goalsFor / homeSt.played).toFixed(2)} buts/m) vs ${awayTeam?.name} (#${awaySt.rank}, ${(awaySt.goalsFor / awaySt.played).toFixed(2)} buts/m).`
      );
    }
    favorablePoints.push(
      `Consensus inter-modèles à ${consensusScore.toFixed(1)}% sur 6 modèles (Elo ${Math.round(preElo.eloHome)} vs ${Math.round(preElo.eloAway)} · λ ${lambdaHome.toFixed(2)}–${lambdaAway.toFixed(2)}).`
    );
    favorablePoints.push(
      `Monte Carlo (10 000 tirages) : moyenne ${mcOut.summary.avgTotalGoals} buts, intervalle 90% [${mcOut.summary.ci90GoalsLow}–${mcOut.summary.ci90GoalsHigh}], clean sheet Dom. ${mcOut.summary.cleanSheetHomeProb}%.`
    );
    if (homeFormStr || awayFormStr) {
      favorablePoints.push(
        `Forme récente : ${homeLabel} [${homeFormStr || 'N/D'}] · ${awayLabel} [${awayFormStr || 'N/D'}].`
      );
    }

    if (Math.abs(probHome - probAway) < 10) {
      unfavorablePoints.push('Écart réduit entre les deux forces en présence : volatilité élevée sur le 1X2 sec.');
    }
    if (consensusScore < 75) {
      unfavorablePoints.push(`Divergence notable entre les 6 modèles (consensus ${consensusScore.toFixed(1)}%), incitant à la prudence.`);
    }
    if (probDraw >= 27) {
      unfavorablePoints.push(`Probabilité de match nul significative (${probDraw.toFixed(1)}%), renforçant l’intérêt des couvertures Double Chance.`);
    }
    if (kellyEdgePercent !== null && kellyEdgePercent >= 2.0) {
      favorablePoints.push(`Avantage théorique positif face aux cotes réelles détecté (+${kellyEdgePercent.toFixed(1)} pts).`);
    } else if (!hasBookmakerOdds) {
      risks.push('Cotes bookmaker absentes sur ce flux : le modèle 6 bascule sur la loi de puissance Skellam.');
    }
    if (isCupOrContinental) {
      risks.push('Compétition à élimination directe ou internationale : prise en compte du classement domestique des clubs.');
    }
    // Syndicate Pro Verdict (No Bet discipline + Quarter-Kelly stake cap at 2.5%)
    const bestKellyInfo = computeQuarterKellyPct(chosenMkt.modelProbability, chosenMkt.bookmakerOdd);
    const hasHighDisagreement = disagreementStd > 8.5 || consensusScore < 66;
    const hasHighRd = combinedRd > 120;
    const verdict: 'VALUE BET' | 'PRUDENT' | 'NO BET' =
      hasHighDisagreement || hasHighRd
        ? 'NO BET'
        : bestKellyInfo.evPct !== null
        ? bestKellyInfo.evPct >= 2.5 && consensusScore >= 72
          ? 'VALUE BET'
          : bestKellyInfo.evPct < -1.5
          ? 'NO BET'
          : 'PRUDENT'
        : consensusScore >= 76
        ? 'PRUDENT'
        : 'NO BET';

    const proSummaryPayload: MonteCarloSummary = {
      ...mcOut.summary,
      verdict,
      disagreementStd,
      kellyFractionPct: verdict === 'NO BET' ? 0 : bestKellyInfo.stakePct,
      marketMarginPct,
      expectedValuePct: bestKellyInfo.evPct,
      restDaysHome: homeRest,
      restDaysAway: awayRest,
      stakesNote,
      fplXgApplied,
      leagueRho: leagueProfile.rho,
      leagueHomeAdv: leagueProfile.homeAdvMult,
    };

    favorablePoints.push(
      `Calibration ligue : ρ = ${leagueProfile.rho.toFixed(3)} · avantage dom. ×${leagueProfile.homeAdvMult.toFixed(2)} · verdict pro : ${verdict}.`
    );
    if (fplXgApplied) {
      favorablePoints.push('Vrais xG/xA & blessures clés FPL injectés dans le moteur Binomiale Négative.');
    }
    if (restGap >= 2 && homeRest !== null && awayRest !== null) {
      favorablePoints.push(`Différentiel de repos détecté : ${homeLabel} ${homeRest}j vs ${awayLabel} ${awayRest}j.`);
    }
    if (marketMarginPct !== null) {
      risks.push(`Marge bookmaker 1X2 mesurée à ${marketMarginPct.toFixed(1)}% (déconjugaison Shin appliquée).`);
    }
    if (verdict === 'NO BET') {
      risks.push(`Filtre pro NO BET activé : désaccord inter-modèles (${disagreementStd.toFixed(1)} pts) ou EV insuffisante.`);
    }
    if (!fplXgApplied) {
      risks.push('Liste officielle des blessures/suspensions non incluse pour cette ligue dans le flux public gratuit.');
    }

    const summary = `Consensus KOVIX07 v3.0 (8 moteurs · accord ${consensusScore.toFixed(0)}% · ${verdict}) : ${lambdaHome.toFixed(2)} but(s) projeté(s) pour ${homeTeam?.name ?? 'Domicile'} et ${lambdaAway.toFixed(2)} pour ${awayTeam?.name ?? 'Extérieur'}. Issues 1X2 : ${probHome.toFixed(1)}% / ${probDraw.toFixed(1)}% / ${probAway.toFixed(1)}%. Sélection : ${bestPick.selection} (${bestPick.prob.toFixed(1)}%).`;

    await db
      .insert(matchAiAnalyses)
      .values({
        matchId: m.id,
        modelVersionId: modelVersion.id,
        dataReady: true,
        missingReason: '',
        eloHome: round1(preElo.eloHome),
        eloAway: round1(preElo.eloAway),
        lambdaHome: round3(lambdaHome),
        lambdaAway: round3(lambdaAway),
        probHome,
        probDraw,
        probAway,
        probOver15,
        probOver25,
        probOver35,
        probBtts,
        scoreMatrixJson: scoreMatrix,
        topScoresJson: topScores,
        marketsJson: markets,
        modelsBreakdownJson: modelsBreakdown,
        consensusScore,
        volatilityIndex,
        monteCarloSummaryJson: proSummaryPayload,
        kellyEdgePercent,
        recommendedMarket: bestPick.market,
        recommendedSelection: bestPick.selection,
        recommendedProbability: bestPick.prob,
        recommendedOdd: bestPick.odd,
        confidenceLevel,
        confidenceScore,
        summary,
        favorableJson: favorablePoints,
        unfavorableJson: unfavorablePoints,
        risksJson: risks,
        computedAt: now,
      })
      .onConflictDoUpdate({
        target: matchAiAnalyses.matchId,
        set: {
          modelVersionId: modelVersion.id,
          dataReady: true,
          missingReason: '',
          eloHome: round1(preElo.eloHome),
          eloAway: round1(preElo.eloAway),
          lambdaHome: round3(lambdaHome),
          lambdaAway: round3(lambdaAway),
          probHome,
          probDraw,
          probAway,
          probOver15,
          probOver25,
          probOver35,
          probBtts,
          scoreMatrixJson: scoreMatrix,
          topScoresJson: topScores,
          marketsJson: markets,
          modelsBreakdownJson: modelsBreakdown,
          consensusScore,
          volatilityIndex,
          monteCarloSummaryJson: proSummaryPayload,
          kellyEdgePercent,
          recommendedMarket: bestPick.market,
          recommendedSelection: bestPick.selection,
          recommendedProbability: bestPick.prob,
          recommendedOdd: bestPick.odd,
          confidenceLevel,
          confidenceScore,
          summary,
          favorableJson: favorablePoints,
          unfavorableJson: unfavorablePoints,
          risksJson: risks,
          computedAt: now,
        },
      });

    analyzedCount++;

    if (isFinished && m.homeScore !== null && m.awayScore !== null) {
      const actualOutcome: '1' | 'X' | '2' =
        m.homeScore > m.awayScore ? '1' : m.homeScore === m.awayScore ? 'X' : '2';
      const predictedOutcome = favoredChar(probHome, probDraw, probAway);

      recordEval('ensemble', 'Méta-Ensemble KOVIX07 v3.0 (8 moteurs)', probHome, probDraw, probAway, actualOutcome);
      for (const mb of modelsBreakdown) {
        recordEval(mb.id, mb.name, mb.probHome, mb.probDraw, mb.probAway, actualOutcome);
      }

      const pH = probHome / 100;
      const pD = probDraw / 100;
      const pA = probAway / 100;
      const yH = actualOutcome === '1' ? 1 : 0;
      const yD = actualOutcome === 'X' ? 1 : 0;
      const yA = actualOutcome === '2' ? 1 : 0;
      const brier = Math.pow(pH - yH, 2) + Math.pow(pD - yD, 2) + Math.pow(pA - yA, 2);
      const pActual = actualOutcome === '1' ? pH : actualOutcome === 'X' ? pD : pA;
      const logLoss = -Math.log(Math.max(0.01, pActual));

      evaluationRows.push({
        matchId: m.id,
        date: m.matchDate,
        competitionName: comp?.name ?? '',
        matchLabel: `${homeTeam?.shortName ?? 'DOM'} vs ${awayTeam?.shortName ?? 'EXT'}`,
        actualScore: `${m.homeScore}-${m.awayScore}`,
        actualOutcome,
        predictedOutcome,
        isCorrect: predictedOutcome === actualOutcome,
        probHome,
        probDraw,
        probAway,
        brierScore: round3(brier),
        logLoss: round3(logLoss),
      });
    }
  }

  // 4. Compute & persist empirical evaluation metrics + 6-model leaderboard
  const sampleSize = evaluationRows.length;
  let winRate: number | null = null;
  let avgBrier: number | null = null;
  let avgLogLoss: number | null = null;
  let ece: number | null = null;

  const leaderboard: ModelLeaderboardRow[] = Array.from(perModelEval.entries())
    .map(([modelId, item]) => ({
      modelId,
      modelName: item.name,
      sampleSize: item.count,
      winRate: item.count > 0 ? round1((item.wins / item.count) * 100) : 0,
      brierScore: item.count > 0 ? round3(item.brierSum / item.count) : 0,
      logLoss: item.count > 0 ? round3(item.logLossSum / item.count) : 0,
    }))
    .sort((a, b) => a.brierScore - b.brierScore);

  if (sampleSize > 0) {
    const wins = evaluationRows.filter((r) => r.isCorrect).length;
    winRate = round1((wins / sampleSize) * 100);
    avgBrier = round3(evaluationRows.reduce((s, r) => s + r.brierScore, 0) / sampleSize);
    avgLogLoss = round3(evaluationRows.reduce((s, r) => s + r.logLoss, 0) / sampleSize);

    const bins = [
      { min: 0, max: 40, count: 0, confSum: 0, accSum: 0 },
      { min: 40, max: 52, count: 0, confSum: 0, accSum: 0 },
      { min: 52, max: 65, count: 0, confSum: 0, accSum: 0 },
      { min: 65, max: 101, count: 0, confSum: 0, accSum: 0 },
    ];
    for (const r of evaluationRows) {
      const topP = Math.max(r.probHome, r.probDraw, r.probAway);
      const bin = bins.find((b) => topP >= b.min && topP < b.max) ?? bins[bins.length - 1];
      bin.count++;
      bin.confSum += topP / 100;
      bin.accSum += r.isCorrect ? 1 : 0;
    }
    let eceSum = 0;
    for (const b of bins) {
      if (b.count > 0) {
        eceSum += (b.count / sampleSize) * Math.abs(b.accSum / b.count - b.confSum / b.count);
      }
    }
    ece = round3(eceSum);

    const existingMetrics = await db
      .select()
      .from(modelMetrics)
      .where(eq(modelMetrics.modelVersionId, modelVersion.id));

    if (existingMetrics.length > 0) {
      await db
        .update(modelMetrics)
        .set({
          periodLabel: `Validation hors-échantillon (${sampleSize} matchs terminés · 8 moteurs)`,
          sampleSize,
          winRate,
          brierScore: avgBrier,
          logLoss: avgLogLoss,
          calibrationError: ece,
          leaderboardJson: leaderboard,
          computedAt: now,
        })
        .where(eq(modelMetrics.id, existingMetrics[0].id));
    } else {
      await db.insert(modelMetrics).values({
        modelVersionId: modelVersion.id,
        periodLabel: `Validation hors-échantillon (${sampleSize} matchs terminés · 8 moteurs)`,
        sampleSize,
        winRate,
        brierScore: avgBrier,
        logLoss: avgLogLoss,
        calibrationError: ece,
        leaderboardJson: leaderboard,
        computedAt: now,
      });
    }
  }

  return {
    modelVersion: modelVersion.versionTag,
    totalMatchesScanned: allMatches.length,
    analyzedCount,
    evaluatedFinishedMatches: sampleSize,
    winRate,
    brierScore: avgBrier,
    logLoss: avgLogLoss,
    calibrationError: ece,
    leaderboard,
  };
}

export async function getAiOverviewData() {
  const [versions, metrics, analyses, allMatches, allTeams, allComps] = await Promise.all([
    db.select().from(modelVersions).orderBy(desc(modelVersions.isActive), desc(modelVersions.id)),
    db.select().from(modelMetrics).orderBy(desc(modelMetrics.computedAt)),
    db.select().from(matchAiAnalyses),
    db.select().from(matches).orderBy(asc(matches.matchDate), asc(matches.kickoffTime)),
    db.select().from(teams),
    db.select().from(competitions),
  ]);

  const activeModel = versions.find((v) => v.isActive) ?? versions[0] ?? null;
  const latestMetric = metrics[0] ?? null;
  const teamMap = new Map(allTeams.map((t) => [t.id, t]));
  const compMap = new Map(allComps.map((c) => [c.id, c]));
  const matchMap = new Map(allMatches.map((m) => [m.id, m]));

  const finishedEvaluations: EvaluatedMatchRow[] = [];
  const buckets = [
    { label: '30–42%', min: 0, max: 42, count: 0, predictedSum: 0, actualWins: 0 },
    { label: '42–52%', min: 42, max: 52, count: 0, predictedSum: 0, actualWins: 0 },
    { label: '52–62%', min: 52, max: 62, count: 0, predictedSum: 0, actualWins: 0 },
    { label: '62%+', min: 62, max: 101, count: 0, predictedSum: 0, actualWins: 0 },
  ];

  for (const a of analyses) {
    if (!a.dataReady) continue;
    const m = matchMap.get(a.matchId);
    if (!m || m.status !== 'finished' || m.homeScore === null || m.awayScore === null) continue;

    const actualOutcome: '1' | 'X' | '2' =
      m.homeScore > m.awayScore ? '1' : m.homeScore === m.awayScore ? 'X' : '2';
    const predictedOutcome = favoredChar(a.probHome, a.probDraw, a.probAway);

    const topP = Math.max(a.probHome, a.probDraw, a.probAway);
    const isCorrect = predictedOutcome === actualOutcome;
    const b = buckets.find((x) => topP >= x.min && topP < x.max) ?? buckets[buckets.length - 1];
    b.count++;
    b.predictedSum += topP;
    if (isCorrect) b.actualWins++;

    const pH = a.probHome / 100;
    const pD = a.probDraw / 100;
    const pA = a.probAway / 100;
    const yH = actualOutcome === '1' ? 1 : 0;
    const yD = actualOutcome === 'X' ? 1 : 0;
    const yA = actualOutcome === '2' ? 1 : 0;
    const brier = Math.pow(pH - yH, 2) + Math.pow(pD - yD, 2) + Math.pow(pA - yA, 2);
    const pActual = actualOutcome === '1' ? pH : actualOutcome === 'X' ? pD : pA;
    const logLoss = -Math.log(Math.max(0.01, pActual));

    const home = teamMap.get(m.homeTeamId);
    const away = teamMap.get(m.awayTeamId);
    const comp = compMap.get(m.competitionId);

    finishedEvaluations.push({
      matchId: m.id,
      date: m.matchDate,
      competitionName: comp?.name ?? '',
      matchLabel: `${home?.shortName ?? 'DOM'} vs ${away?.shortName ?? 'EXT'}`,
      actualScore: `${m.homeScore}-${m.awayScore}`,
      actualOutcome,
      predictedOutcome,
      isCorrect,
      probHome: a.probHome,
      probDraw: a.probDraw,
      probAway: a.probAway,
      brierScore: round3(brier),
      logLoss: round3(logLoss),
    });
  }

  const calibrationBins = buckets
    .filter((b) => b.count > 0)
    .map((b) => ({
      bucket: b.label,
      sampleSize: b.count,
      expectedWinRate: round1(b.predictedSum / b.count),
      observedWinRate: round1((b.actualWins / b.count) * 100),
    }));

  const readyAnalysesCount = analyses.filter((a) => a.dataReady).length;
  const blockedAnalysesCount = analyses.filter((a) => !a.dataReady).length;

  return {
    activeModel: activeModel
      ? {
          name: activeModel.name,
          versionTag: activeModel.versionTag,
          algorithm: activeModel.algorithm,
          parameters: activeModel.parametersJson,
          trainedAt: activeModel.trainedAt ? activeModel.trainedAt.toISOString() : null,
        }
      : null,
    metrics: latestMetric
      ? {
          periodLabel: latestMetric.periodLabel,
          sampleSize: latestMetric.sampleSize,
          winRate: latestMetric.winRate,
          brierScore: latestMetric.brierScore,
          logLoss: latestMetric.logLoss,
          calibrationError: latestMetric.calibrationError,
          leaderboard: (latestMetric.leaderboardJson as ModelLeaderboardRow[]) ?? [],
          computedAt: latestMetric.computedAt.toISOString(),
        }
      : null,
    summaryStats: {
      totalAnalyzed: analyses.length,
      readyCount: readyAnalysesCount,
      blockedCount: blockedAnalysesCount,
    },
    calibrationBins,
    recentEvaluations: finishedEvaluations.slice(-15).reverse(),
  };
}
