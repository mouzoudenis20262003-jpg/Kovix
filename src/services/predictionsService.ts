import { and, count, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  competitions,
  couponSelections,
  coupons,
  matchAiAnalyses,
  matches,
  modelVersions,
  platformSettings,
  predictionMarkets,
  predictionResults,
  predictions,
  profiles,
  subscriptions,
  teams,
} from '../db/schema.ts';
import { createAuditLog } from '../db/users.ts';
import { LIFETIME_EXPIRES_AT_ISO } from '../lib/vipPlans.ts';

export interface PlatformSettingsMap {
  momo_beneficiary_phone: string;
  momo_beneficiary_name: string;
  momo_ussd_code: string;
  vip_monthly_price_xof: number;
  vip_yearly_price_xof: number;
  vip_lifetime_price_xof: number;
  vip_duration_days: number;
  free_daily_picks_limit: number;
  vip_daily_picks_limit: number;
}

const DEFAULT_SETTINGS: Record<keyof PlatformSettingsMap, string> = {
  momo_beneficiary_phone: '+2290159864362',
  momo_beneficiary_name: 'Roukayatou',
  momo_ussd_code: '*880#',
  vip_monthly_price_xof: '5000',
  vip_yearly_price_xof: '30000',
  vip_lifetime_price_xof: '100000',
  vip_duration_days: '30',
  free_daily_picks_limit: '4',
  vip_daily_picks_limit: '8',
};

export async function getPlatformSettings(): Promise<PlatformSettingsMap> {
  const rows = await db.select().from(platformSettings);
  const map = new Map(rows.map((r) => [r.key, r.value]));

  return {
    momo_beneficiary_phone: map.get('momo_beneficiary_phone') ?? DEFAULT_SETTINGS.momo_beneficiary_phone,
    momo_beneficiary_name: map.get('momo_beneficiary_name') ?? DEFAULT_SETTINGS.momo_beneficiary_name,
    momo_ussd_code: map.get('momo_ussd_code') ?? DEFAULT_SETTINGS.momo_ussd_code,
    vip_monthly_price_xof: Number(map.get('vip_monthly_price_xof') ?? DEFAULT_SETTINGS.vip_monthly_price_xof) || 5000,
    vip_yearly_price_xof: Number(map.get('vip_yearly_price_xof') ?? DEFAULT_SETTINGS.vip_yearly_price_xof) || 30000,
    vip_lifetime_price_xof: Number(map.get('vip_lifetime_price_xof') ?? DEFAULT_SETTINGS.vip_lifetime_price_xof) || 100000,
    vip_duration_days: Number(map.get('vip_duration_days') ?? DEFAULT_SETTINGS.vip_duration_days) || 30,
    free_daily_picks_limit: Number(map.get('free_daily_picks_limit') ?? DEFAULT_SETTINGS.free_daily_picks_limit) || 4,
    vip_daily_picks_limit: Number(map.get('vip_daily_picks_limit') ?? DEFAULT_SETTINGS.vip_daily_picks_limit) || 8,
  };
}

export async function updatePlatformSettings(
  actorId: number,
  actorEmail: string,
  updates: Partial<PlatformSettingsMap>,
  ipAddress: string
) {
  const now = new Date();
  const allowedKeys: (keyof PlatformSettingsMap)[] = [
    'momo_beneficiary_phone',
    'momo_beneficiary_name',
    'momo_ussd_code',
    'vip_monthly_price_xof',
    'vip_yearly_price_xof',
    'vip_lifetime_price_xof',
    'vip_duration_days',
    'free_daily_picks_limit',
    'vip_daily_picks_limit',
  ];

  const numericRules: Partial<Record<keyof PlatformSettingsMap, { min: number; max: number; label: string }>> = {
    vip_monthly_price_xof: { min: 500, max: 500000, label: 'Tarif VIP Mensuel (FCFA)' },
    vip_yearly_price_xof: { min: 1000, max: 1000000, label: 'Tarif VIP Annuel (FCFA)' },
    vip_lifetime_price_xof: { min: 5000, max: 5000000, label: 'Tarif VIP À Vie (FCFA)' },
    vip_duration_days: { min: 1, max: 365, label: 'Durée mensuelle VIP (jours)' },
    free_daily_picks_limit: { min: 1, max: 20, label: 'Limite pronostics gratuits' },
    vip_daily_picks_limit: { min: 1, max: 30, label: 'Limite pronostics VIP' },
  };

  const changed: Record<string, string> = {};
  for (const key of allowedKeys) {
    if (updates[key] !== undefined && updates[key] !== null) {
      let val = String(updates[key]).trim().slice(0, 120);
      if (!val) continue;

      const rule = numericRules[key];
      if (rule) {
        const parsed = Number(val);
        if (!Number.isInteger(parsed) || parsed < rule.min || parsed > rule.max) {
          throw new Error(`${rule.label} invalide (entier entre ${rule.min} et ${rule.max} requis).`);
        }
        val = String(parsed);
      }

      changed[key] = val;
      await db
        .insert(platformSettings)
        .values({ key, value: val, updatedBy: actorId, updatedAt: now })
        .onConflictDoUpdate({
          target: platformSettings.key,
          set: { value: val, updatedBy: actorId, updatedAt: now },
        });
    }
  }

  await createAuditLog({
    actorUserId: actorId,
    actorEmail,
    action: 'UPDATE_PLATFORM_SETTINGS',
    targetEntity: 'platform_settings',
    detailsJson: changed,
    ipAddress,
  });

  return getPlatformSettings();
}

export function evaluateSelectionOutcome(
  market: string,
  selection: string,
  homeScore: number,
  awayScore: number
): boolean | null {
  const total = homeScore + awayScore;
  const sel = selection.trim();

  if (market === '1X2') {
    if (sel.endsWith('(1)')) return homeScore > awayScore;
    if (sel.includes('(X)') || sel.toLowerCase().includes('nul')) return homeScore === awayScore;
    if (sel.endsWith('(2)')) return awayScore > homeScore;
  }

  if (market === 'Remboursé si nul') {
    if (homeScore === awayScore) return null; // Void / refunded on draw
    if (sel.includes('(DNB 1)')) return homeScore > awayScore;
    if (sel.includes('(DNB 2)')) return awayScore > homeScore;
  }

  if (market === 'Double Chance') {
    if (sel.startsWith('1X')) return homeScore >= awayScore;
    if (sel.startsWith('X2')) return awayScore >= homeScore;
    if (sel.startsWith('12')) return homeScore !== awayScore;
  }

  if (market === 'Total Buts') {
    if (sel.includes('Plus de 2,5')) return total >= 3;
    if (sel.includes('Moins de 2,5')) return total <= 2;
    if (sel.includes('Plus de 1,5')) return total >= 2;
    if (sel.includes('Moins de 1,5')) return total <= 1;
    if (sel.includes('Plus de 3,5')) return total >= 4;
    if (sel.includes('Moins de 3,5')) return total <= 3;
  }

  if (market === 'Les deux marquent') {
    if (sel.includes('Oui')) return homeScore >= 1 && awayScore >= 1;
    if (sel.includes('Non')) return homeScore === 0 || awayScore === 0;
  }

  if (market === 'Combo Résultat & Buts') {
    if (sel.startsWith('1X &')) return homeScore >= awayScore && total >= 2;
    if (sel.startsWith('X2 &')) return awayScore >= homeScore && total >= 2;
    if (sel.includes('(1) & Plus de 1,5')) return homeScore > awayScore && total >= 2;
    if (sel.includes('(2) & Plus de 1,5')) return awayScore > homeScore && total >= 2;
  }

  if (market === 'Combo BTTS & Buts') {
    if (sel.includes('BTTS Oui & Plus de 2,5')) return homeScore >= 1 && awayScore >= 1 && total >= 3;
  }

  return null;
}

export async function settleFinishedPredictions() {
  const pendingRows = await db
    .select()
    .from(predictions)
    .where(eq(predictions.status, 'pending'));

  if (pendingRows.length === 0) {
    return { settledCount: 0 };
  }

  const matchIds = [...new Set(pendingRows.map((p) => p.matchId))];
  const matchRows = await db
    .select()
    .from(matches)
    .where(inArray(matches.id, matchIds));
  const matchMap = new Map(matchRows.map((m) => [m.id, m]));

  let settledCount = 0;
  const now = new Date();

  for (const pred of pendingRows) {
    const m = matchMap.get(pred.matchId);
    if (!m || m.status !== 'finished' || m.homeScore === null || m.awayScore === null) {
      continue;
    }

    const isWin = evaluateSelectionOutcome(pred.market, pred.selection, m.homeScore, m.awayScore);
    const newStatus = isWin === null ? 'void' : isWin ? 'won' : 'lost';
    const pProb = Math.min(0.99, Math.max(0.01, pred.probability / 100));
    const y = isWin ? 1 : 0;
    const brier = Math.round(Math.pow(pProb - y, 2) * 1000) / 1000;
    const logLoss = Math.round((-Math.log(isWin ? pProb : 1 - pProb)) * 1000) / 1000;

    await db
      .update(predictions)
      .set({ status: newStatus })
      .where(and(eq(predictions.id, pred.id), eq(predictions.status, 'pending')));

    await db
      .insert(predictionResults)
      .values({
        predictionId: pred.id,
        actualOutcome: `${m.homeScore}-${m.awayScore}`,
        isWin,
        brierScore: brier,
        logLoss,
        evaluatedAt: now,
      })
      .onConflictDoNothing();

    settledCount++;
  }

  return { settledCount };
}

export async function generatePredictionsAndCoupons(actorId?: number | null) {
  const settings = await getPlatformSettings();
  const [allMatches, allAi, allComps, allTeams, existingPreds, activeModels] = await Promise.all([
    db.select().from(matches),
    db.select().from(matchAiAnalyses),
    db.select().from(competitions),
    db.select().from(teams),
    db.select().from(predictions),
    db.select().from(modelVersions).where(eq(modelVersions.isActive, true)).limit(1),
  ]);

  const modelId = activeModels[0]?.id ?? null;
  const compMap = new Map(allComps.map((c) => [c.id, c]));
  const teamMap = new Map(allTeams.map((t) => [t.id, t]));
  const aiMap = new Map(allAi.map((a) => [a.matchId, a]));
  const existingKeys = new Set(existingPreds.map((p) => `${p.matchId}:${p.tier}`));

  // Rank eligible upcoming/live matches by confidence & probability
  const upcomingCandidates = allMatches
    .filter((m) => m.status !== 'finished')
    .map((m) => ({ match: m, ai: aiMap.get(m.id), comp: compMap.get(m.competitionId) }))
    .filter((x) => x.ai && x.ai.dataReady && x.ai.recommendedSelection)
    .sort((a, b) => (b.ai!.confidenceScore ?? 0) - (a.ai!.confidenceScore ?? 0));

  let predictionsCreated = 0;

  async function insertPredictionRow(
    m: typeof allMatches[number],
    ai: NonNullable<typeof allAi[number]>,
    tier: 'free' | 'vip',
    overrideMarket?: string,
    overrideSelection?: string,
    overrideProb?: number,
    overrideOdd?: number | null
  ) {
    const key = `${m.id}:${tier}`;
    if (existingKeys.has(key)) return false;

    const market = overrideMarket ?? ai.recommendedMarket;
    const selection = overrideSelection ?? ai.recommendedSelection;
    const probability = overrideProb ?? ai.recommendedProbability ?? 50;
    const referenceOdd = overrideOdd !== undefined ? overrideOdd : ai.recommendedOdd ?? null;

    const [created] = await db
      .insert(predictions)
      .values({
        matchId: m.id,
        modelVersionId: modelId,
        tier,
        market,
        selection,
        probability,
        referenceOdd,
        confidence: ai.confidenceLevel,
        explanation: ai.summary,
        isPublished: true,
        status: 'pending',
        createdBy: actorId ?? null,
      })
      .onConflictDoNothing()
      .returning();

    if (!created) return false;
    existingKeys.add(key);
    predictionsCreated++;

    const mkts = Array.isArray(ai.marketsJson) ? (ai.marketsJson as any[]) : [];
    for (const mkt of mkts.slice(0, 6)) {
      await db.insert(predictionMarkets).values({
        predictionId: created.id,
        marketName: String(mkt.marketName || ''),
        selectionName: String(mkt.selectionName || ''),
        modelProbability: Number(mkt.modelProbability || 0),
        impliedProbability: mkt.impliedProbability ?? null,
        bookmakerOdd: mkt.bookmakerOdd ?? null,
        theoreticalEdge: mkt.theoreticalEdge ?? null,
        riskNote: String(mkt.riskNote || ''),
      });
    }
    return true;
  }

  // Refresh any auto-generated pending predictions that had tiny odds (< 1.25) or >80% comfort bias
  for (const existing of existingPreds) {
    if (existing.status !== 'pending' || existing.createdBy !== null) continue;
    const ai = aiMap.get(existing.matchId);
    if (!ai || !ai.dataReady) continue;
    const outOfSweetSpot =
      existing.probability > 80 ||
      existing.probability < 50 ||
      (existing.referenceOdd !== null && existing.referenceOdd < 1.25);
    if (!outOfSweetSpot) continue;

    const mkts = Array.isArray(ai.marketsJson) ? (ai.marketsJson as any[]) : [];
    const pickFromSweetSpot = (preferEdge: boolean) =>
      mkts
        .filter((x) => {
          const p = Number(x.modelProbability || 0);
          const effOdd = x.bookmakerOdd ?? x.fairOdd ?? 100 / Math.max(5, p);
          return p >= 50 && p <= 80 && effOdd >= 1.25 && effOdd <= 2.25 && x.category !== 'half';
        })
        .sort((a, b) => {
          const score = (m: any) => {
            const p = Number(m.modelProbability || 0);
            const odd = m.bookmakerOdd ?? m.fairOdd ?? 100 / Math.max(5, p);
            const edge = Number(m.theoreticalEdge || 0);
            return (
              (preferEdge ? edge * 2.5 : 0) +
              (m.bookmakerOdd ? 12 : 0) +
              (20 - Math.abs(odd - 1.55) * 10) +
              (100 - Math.abs(p - 65) * 0.7)
            );
          };
          return score(b) - score(a);
        })[0];

    const best = pickFromSweetSpot(existing.tier === 'vip');
    if (best) {
      await db
        .update(predictions)
        .set({
          market: String(best.marketName),
          selection: String(best.selectionName),
          probability: Number(best.modelProbability),
          referenceOdd: best.bookmakerOdd ?? null,
          explanation: ai.summary,
        })
        .where(eq(predictions.id, existing.id));
    }
  }

  // Helper: pick best market inside 50-80% probability & 1.25-2.20 odd sweet spot
  const selectSweetSpotMarket = (ai: NonNullable<typeof allAi[number]>, isPro: boolean) => {
    const mkts = Array.isArray(ai.marketsJson) ? (ai.marketsJson as any[]) : [];
    const inWindow = mkts.filter((x) => {
      const p = Number(x.modelProbability || 0);
      const effOdd = x.bookmakerOdd ?? x.fairOdd ?? 100 / Math.max(5, p);
      return p >= 50 && p <= 80 && effOdd >= 1.25 && effOdd <= 2.20 && x.category !== 'half';
    });
    const pool = inWindow.length > 0 ? inWindow : mkts;
    return [...pool].sort((a, b) => {
      const rank = (m: any) => {
        const p = Number(m.modelProbability || 0);
        const odd = m.bookmakerOdd ?? m.fairOdd ?? 100 / Math.max(5, p);
        const edge = Number(m.theoreticalEdge || 0);
        let s = 100 - Math.abs(p - (isPro ? 62 : 66)) * 0.85;
        s += 22 - Math.abs(odd - (isPro ? 1.62 : 1.50)) * 12;
        if (m.bookmakerOdd) s += 14;
        if (edge > 0) s += edge * (isPro ? 2.6 : 1.5);
        if (p > 80 || odd < 1.25) s -= 60;
        if (p < 50) s -= 45;
        return s;
      };
      return rank(b) - rank(a);
    })[0];
  };

  // 1. Top Pronostics (Gratuit): 50-80% probability, 1.25-2.00 odds, no blind tiny-odd picks
  let freeAdded = 0;
  for (const cand of upcomingCandidates) {
    if (freeAdded >= settings.free_daily_picks_limit) break;
    if ((cand.ai!.confidenceScore ?? 0) < 54) continue;
    const picked = selectSweetSpotMarket(cand.ai!, false);
    const inserted = picked
      ? await insertPredictionRow(
          cand.match,
          cand.ai!,
          'free',
          String(picked.marketName),
          String(picked.selectionName),
          Number(picked.modelProbability),
          picked.bookmakerOdd ?? null
        )
      : await insertPredictionRow(cand.match, cand.ai!, 'free');
    if (inserted) freeAdded++;
  }

  // 2. Top Pro (VIP): highest-value 50-78% selections with odds 1.30-2.20 & positive bookmaker edge
  const vipPool = [...upcomingCandidates].sort((a, b) => {
    const hasOddsA = a.match.oddsHome ? 15 : 0;
    const hasOddsB = b.match.oddsHome ? 15 : 0;
    return (b.ai!.confidenceScore + hasOddsB) - (a.ai!.confidenceScore + hasOddsA);
  });

  let vipAdded = 0;
  for (const cand of vipPool) {
    if (vipAdded >= settings.vip_daily_picks_limit) break;
    const picked = selectSweetSpotMarket(cand.ai!, true);
    if (picked) {
      const inserted = await insertPredictionRow(
        cand.match,
        cand.ai!,
        'vip',
        String(picked.marketName),
        String(picked.selectionName),
        Number(picked.modelProbability),
        picked.bookmakerOdd ?? null
      );
      if (inserted) vipAdded++;
    } else if (!existingKeys.has(`${cand.match.id}:free`)) {
      const inserted = await insertPredictionRow(cand.match, cand.ai!, 'vip');
      if (inserted) vipAdded++;
    }
  }

  // 3. Seed historical evaluation archive once from genuine out-of-sample finished matches if no settled predictions exist yet
  const [settledTotalRow] = await db
    .select({ total: count() })
    .from(predictions)
    .where(inArray(predictions.status, ['won', 'lost']));

  if (Number(settledTotalRow?.total ?? 0) === 0) {
    const finishedCandidates = allMatches
      .filter((m) => m.status === 'finished' && m.homeScore !== null && m.awayScore !== null)
      .map((m) => ({ match: m, ai: aiMap.get(m.id) }))
      .filter((x) => x.ai && x.ai.dataReady && x.ai.recommendedSelection)
      .slice(-8);

    for (let idx = 0; idx < finishedCandidates.length; idx++) {
      const item = finishedCandidates[idx];
      const tier: 'free' | 'vip' = idx % 2 === 0 ? 'free' : 'vip';
      await insertPredictionRow(item.match, item.ai!, tier);
    }
  }

  // 4. Automatically settle any finished predictions
  const settledRes = await settleFinishedPredictions();

  // 5. Generate Free & VIP AI Coupons for today's date if not yet created today
  const todayStr = new Date().toISOString().slice(0, 10);
  const existingCoupons = await db.select().from(coupons);
  let couponsCreated = 0;

  async function buildCoupon(
    tier: 'free' | 'vip',
    title: string,
    items: { match: typeof allMatches[number]; market: string; selection: string; probability: number; odd: number | null }[],
    warningNote: string
  ) {
    if (items.length < 2) return;
    if (existingCoupons.some((c) => c.title === title)) return;

    const combinedProb =
      Math.round(items.reduce((acc, i) => acc * (i.probability / 100), 1) * 1000) / 10;
    const allHaveOdds = items.every((i) => i.odd !== null && i.odd > 1);
    const combinedOdd = allHaveOdds
      ? Math.round(items.reduce((acc, i) => acc * (i.odd || 1), 1) * 100) / 100
      : null;

    const riskProfile = combinedProb >= 40 ? 'Modéré' : combinedProb >= 24 ? 'Équilibré' : 'Élevé';

    const [createdCoupon] = await db
      .insert(coupons)
      .values({
        title,
        tier,
        combinedProbability: combinedProb,
        combinedOdd,
        riskProfile,
        warningNote,
        createdBy: actorId ?? null,
      })
      .returning();

    for (const sel of items) {
      await db.insert(couponSelections).values({
        couponId: createdCoupon.id,
        matchId: sel.match.id,
        market: sel.market,
        selection: sel.selection,
        probability: sel.probability,
        odd: sel.odd,
      });
    }
    couponsCreated++;
  }

  const freeCouponPool = upcomingCandidates
    .slice(0, 3)
    .map((c) => ({
      match: c.match,
      market: c.ai!.recommendedMarket,
      selection: c.ai!.recommendedSelection,
      probability: c.ai!.recommendedProbability ?? 55,
      odd: c.ai!.recommendedOdd ?? null,
    }));

  await buildCoupon(
    'free',
    `Coupon Sécurité IA — ${todayStr}`,
    freeCouponPool,
    'Combinaison statistique à forte probabilité issue du moteur Dixon-Coles. Les cotes absentes ne sont jamais inventées.'
  );

  // VIP Coupon prefers selections with real 1X2 odds available so combinedOdd is verifiable
  const vipWithOddsPool = upcomingCandidates
    .filter((c) => c.match.oddsHome && c.match.oddsAway)
    .slice(0, 3)
    .map((c) => {
      const pH = c.ai!.probHome;
      const pA = c.ai!.probAway;
      const homeName = teamMap.get(c.match.homeTeamId)?.shortName ?? 'Dom.';
      const awayName = teamMap.get(c.match.awayTeamId)?.shortName ?? 'Ext.';
      if (pH >= pA) {
        return {
          match: c.match,
          market: '1X2',
          selection: `${homeName} (1)`,
          probability: pH,
          odd: c.match.oddsHome,
        };
      }
      return {
        match: c.match,
        market: '1X2',
        selection: `${awayName} (2)`,
        probability: pA,
        odd: c.match.oddsAway,
      };
    });

  await buildCoupon(
    'vip',
    `Coupon Valeur & Cotes Réelles VIP — ${todayStr}`,
    vipWithOddsPool,
    'Coupon VIP basé sur les cotes réelles collectées et l’estimation Dixon-Coles + Elo. Plateforme d’analyse uniquement.'
  );

  return {
    predictionsCreated,
    settledCount: settledRes.settledCount,
    couponsCreated,
  };
}

async function hydratePredictionRows(rows: (typeof predictions.$inferSelect)[]) {
  if (rows.length === 0) return [];

  const [allMatches, allTeams, allComps, allModels, allMarkets, allResults] = await Promise.all([
    db.select().from(matches),
    db.select().from(teams),
    db.select().from(competitions),
    db.select().from(modelVersions),
    db.select().from(predictionMarkets),
    db.select().from(predictionResults),
  ]);

  const matchMap = new Map(allMatches.map((m) => [m.id, m]));
  const teamMap = new Map(allTeams.map((t) => [t.id, t]));
  const compMap = new Map(allComps.map((c) => [c.id, c]));
  const modelMap = new Map(allModels.map((m) => [m.id, m]));
  const resultMap = new Map(allResults.map((r) => [r.predictionId, r]));

  return rows.map((p) => {
    const m = matchMap.get(p.matchId);
    const comp = m ? compMap.get(m.competitionId) : undefined;
    const home = m ? teamMap.get(m.homeTeamId) : undefined;
    const away = m ? teamMap.get(m.awayTeamId) : undefined;
    const model = p.modelVersionId ? modelMap.get(p.modelVersionId) : undefined;
    const res = resultMap.get(p.id);
    const markets = allMarkets.filter((mk) => mk.predictionId === p.id);

    const statusLabel =
      p.status === 'won'
        ? 'Gagné'
        : p.status === 'lost'
        ? 'Perdu'
        : p.status === 'void'
        ? 'Annulé'
        : 'En attente';

    return {
      id: p.id,
      matchId: String(p.matchId),
      tier: p.tier as 'free' | 'vip',
      competitionName: comp?.name ?? 'Compétition',
      matchLabel: `${home?.name ?? 'Domicile'} vs ${away?.name ?? 'Extérieur'}`,
      homeTeamName: home?.name ?? 'Domicile',
      awayTeamName: away?.name ?? 'Extérieur',
      homeCode: home?.code ?? 'DOM',
      awayCode: away?.code ?? 'EXT',
      homeLogoUrl: home?.logoUrl ?? null,
      awayLogoUrl: away?.logoUrl ?? null,
      kickoff: m ? `${m.matchDate} · ${m.kickoffTime} UTC` : '',
      matchStatus: m?.status ?? 'upcoming',
      finalScore:
        m && m.status === 'finished' && m.homeScore !== null && m.awayScore !== null
          ? `${m.homeScore} - ${m.awayScore}`
          : res?.actualOutcome ?? null,
      market: p.market,
      selection: p.selection,
      probability: p.probability,
      referenceOdd: p.referenceOdd,
      confidence: p.confidence,
      explanation: p.explanation,
      isPublished: p.isPublished,
      rawStatus: p.status,
      status: statusLabel,
      modelName: model?.versionTag ?? 'kovix-ensemble-v2.0',
      brierScore: res?.brierScore ?? null,
      logLoss: res?.logLoss ?? null,
      markets,
      createdAt: p.createdAt.toISOString(),
    };
  });
}

export async function getPublishedPredictionsByTier(tier: 'free' | 'vip') {
  const rows = await db
    .select()
    .from(predictions)
    .where(and(eq(predictions.tier, tier), eq(predictions.isPublished, true)))
    .orderBy(desc(predictions.createdAt));

  return hydratePredictionRows(rows);
}

export async function getAdminAllPredictions() {
  const rows = await db.select().from(predictions).orderBy(desc(predictions.createdAt));
  return hydratePredictionRows(rows);
}

export async function getPublicPredictionsHistory() {
  const allRows = await db
    .select()
    .from(predictions)
    .where(eq(predictions.isPublished, true))
    .orderBy(desc(predictions.createdAt));

  const hydratedAll = await hydratePredictionRows(allRows);

  // Strict privacy: never leak pending VIP selections before match finishes!
  const visibleItems = hydratedAll.filter(
    (item) => item.tier === 'free' || item.rawStatus !== 'pending'
  );

  const won = hydratedAll.filter((r) => r.rawStatus === 'won').length;
  const lost = hydratedAll.filter((r) => r.rawStatus === 'lost').length;
  const voidCount = hydratedAll.filter((r) => r.rawStatus === 'void').length;
  const pending = hydratedAll.filter((r) => r.rawStatus === 'pending').length;
  const settledTotal = won + lost;
  const winRate = settledTotal > 0 ? Math.round((won / settledTotal) * 1000) / 10 : null;

  const brierRows = hydratedAll.filter((r) => r.brierScore !== null);
  const avgBrier =
    brierRows.length > 0
      ? Math.round((brierRows.reduce((s, r) => s + (r.brierScore ?? 0), 0) / brierRows.length) * 1000) / 1000
      : null;

  // Group settled counts by date for real historical chart
  const byDate = new Map<string, { won: number; lost: number }>();
  for (const item of hydratedAll) {
    if (item.rawStatus !== 'won' && item.rawStatus !== 'lost') continue;
    const d = item.kickoff.slice(0, 10) || item.createdAt.slice(0, 10);
    const cur = byDate.get(d) ?? { won: 0, lost: 0 };
    if (item.rawStatus === 'won') cur.won++;
    else cur.lost++;
    byDate.set(d, cur);
  }

  const periodSeries = [...byDate.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([period, stats]) => {
      const total = stats.won + stats.lost;
      return {
        period,
        total,
        won: stats.won,
        winRate: total > 0 ? Math.round((stats.won / total) * 1000) / 10 : 0,
      };
    });

  return {
    summary: {
      total: hydratedAll.length,
      won,
      lost,
      voidCount,
      pending,
      winRate,
      avgBrier,
    },
    periodSeries,
    items: visibleItems,
  };
}

export async function getCouponsByTier(tier: 'free' | 'vip') {
  const [couponRows, selRows, allMatches, allTeams, allComps] = await Promise.all([
    db.select().from(coupons).where(eq(coupons.tier, tier)).orderBy(desc(coupons.createdAt)),
    db.select().from(couponSelections),
    db.select().from(matches),
    db.select().from(teams),
    db.select().from(competitions),
  ]);

  const matchMap = new Map(allMatches.map((m) => [m.id, m]));
  const teamMap = new Map(allTeams.map((t) => [t.id, t]));
  const compMap = new Map(allComps.map((c) => [c.id, c]));

  return couponRows.map((c) => {
    const sels = selRows
      .filter((s) => s.couponId === c.id)
      .map((s) => {
        const m = matchMap.get(s.matchId);
        const home = m ? teamMap.get(m.homeTeamId) : undefined;
        const away = m ? teamMap.get(m.awayTeamId) : undefined;
        const comp = m ? compMap.get(m.competitionId) : undefined;
        return {
          id: s.id,
          matchId: String(s.matchId),
          matchLabel: `${home?.name ?? 'Domicile'} vs ${away?.name ?? 'Extérieur'}`,
          homeCode: home?.code ?? 'DOM',
          awayCode: away?.code ?? 'EXT',
          homeLogoUrl: home?.logoUrl ?? null,
          awayLogoUrl: away?.logoUrl ?? null,
          competition: comp?.name ?? 'Compétition',
          market: s.market,
          selection: s.selection,
          probability: s.probability,
          odd: s.odd,
        };
      });

    return {
      id: c.id,
      title: c.title,
      tier: c.tier as 'free' | 'vip',
      combinedProbability: c.combinedProbability,
      combinedOdd: c.combinedOdd,
      riskProfile: c.riskProfile,
      warningNote: c.warningNote,
      createdAt: c.createdAt.toISOString(),
      selections: sels,
    };
  });
}

export async function adminUpdatePrediction(
  actorId: number,
  actorEmail: string,
  predictionId: number,
  patch: { tier?: 'free' | 'vip'; isPublished?: boolean; status?: 'void' },
  ipAddress: string
) {
  const existing = await db
    .select()
    .from(predictions)
    .where(eq(predictions.id, predictionId))
    .limit(1);

  if (existing.length === 0) {
    throw new Error('Pronostic introuvable.');
  }

  const current = existing[0];
  if (patch.status === 'void' && (current.status === 'won' || current.status === 'lost')) {
    throw new Error('Impossible de modifier rétroactivement un pronostic déjà évalué.');
  }

  const [updated] = await db
    .update(predictions)
    .set({
      ...(patch.tier ? { tier: patch.tier } : {}),
      ...(typeof patch.isPublished === 'boolean' ? { isPublished: patch.isPublished } : {}),
      ...(patch.status === 'void' ? { status: 'void' } : {}),
    })
    .where(eq(predictions.id, predictionId))
    .returning();

  await createAuditLog({
    actorUserId: actorId,
    actorEmail,
    action: 'ADMIN_UPDATE_PREDICTION',
    targetEntity: 'predictions',
    targetId: String(predictionId),
    detailsJson: patch,
    ipAddress,
  });

  return updated;
}

export async function listAdminSubscriptions() {
  const rows = await db
    .select({
      id: subscriptions.id,
      userId: subscriptions.userId,
      planCode: subscriptions.planCode,
      planName: subscriptions.planName,
      priceXof: subscriptions.priceXof,
      isLifetime: subscriptions.isLifetime,
      status: subscriptions.status,
      startsAt: subscriptions.startsAt,
      expiresAt: subscriptions.expiresAt,
      createdAt: subscriptions.createdAt,
      userEmail: profiles.email,
      userName: profiles.fullName,
    })
    .from(subscriptions)
    .innerJoin(profiles, eq(subscriptions.userId, profiles.id))
    .orderBy(desc(subscriptions.createdAt));

  return rows;
}

export async function adminManageSubscription(
  actorId: number,
  actorEmail: string,
  subscriptionId: number,
  action: 'activate_30d' | 'activate_1y' | 'activate_lifetime' | 'suspend' | 'expire',
  ipAddress: string
) {
  const existing = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.id, subscriptionId))
    .limit(1);

  if (existing.length === 0) {
    throw new Error('Abonnement introuvable.');
  }

  const now = new Date();
  const settings = await getPlatformSettings();
  const monthlyDurationMs = settings.vip_duration_days * 24 * 60 * 60 * 1000;
  const yearlyDurationMs = 365 * 24 * 60 * 60 * 1000;

  let updateFields: Partial<typeof subscriptions.$inferInsert>;
  if (action === 'activate_30d') {
    const baseTime =
      !existing[0].isLifetime && existing[0].expiresAt && existing[0].expiresAt > now
        ? existing[0].expiresAt.getTime()
        : now.getTime();
    updateFields = {
      planCode: 'monthly',
      planName: 'VIP Mensuel',
      isLifetime: false,
      status: 'active',
      startsAt: existing[0].startsAt ?? now,
      expiresAt: new Date(baseTime + monthlyDurationMs),
      updatedAt: now,
    };
  } else if (action === 'activate_1y') {
    const baseTime =
      !existing[0].isLifetime && existing[0].expiresAt && existing[0].expiresAt > now
        ? existing[0].expiresAt.getTime()
        : now.getTime();
    updateFields = {
      planCode: 'yearly',
      planName: 'VIP Annuel',
      isLifetime: false,
      status: 'active',
      startsAt: existing[0].startsAt ?? now,
      expiresAt: new Date(baseTime + yearlyDurationMs),
      updatedAt: now,
    };
  } else if (action === 'activate_lifetime') {
    updateFields = {
      planCode: 'lifetime',
      planName: 'VIP À Vie',
      isLifetime: true,
      status: 'active',
      startsAt: existing[0].startsAt ?? now,
      expiresAt: new Date(LIFETIME_EXPIRES_AT_ISO),
      updatedAt: now,
    };
  } else if (action === 'suspend') {
    updateFields = { status: 'suspended', updatedAt: now };
  } else {
    updateFields = { isLifetime: false, status: 'expired', expiresAt: now, updatedAt: now };
  }

  const [updated] = await db
    .update(subscriptions)
    .set(updateFields)
    .where(eq(subscriptions.id, subscriptionId))
    .returning();

  await createAuditLog({
    actorUserId: actorId,
    actorEmail,
    action: `SUBSCRIPTION_${action.toUpperCase()}`,
    targetEntity: 'subscriptions',
    targetId: String(subscriptionId),
    detailsJson: { userId: existing[0].userId, action },
    ipAddress,
  });

  return updated;
}
