import { and, asc, count, desc, eq, inArray, lte } from 'drizzle-orm';
import { db } from './index.ts';
import {
  competitions,
  couponSelections,
  coupons,
  matchAiAnalyses,
  matchStatistics,
  matches,
  modelVersions,
  standings,
  syncRuns,
  teamForm,
  teams,
} from './schema.ts';
import { PROVIDER_COMPARISON } from '../services/footballSync.ts';

export const FINISHED_MATCH_RETENTION_DAYS = 7;

export function getFinishedMatchCutoffYMD(retentionDays = FINISHED_MATCH_RETENTION_DAYS): string {
  return new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export async function purgeExpiredFinishedMatches(
  retentionDays = FINISHED_MATCH_RETENTION_DAYS
): Promise<{
  deletedMatchesCount: number;
  deletedEmptyCouponsCount: number;
  cutoffDate: string;
}> {
  try {
    const cutoffDate = getFinishedMatchCutoffYMD(retentionDays);
    const deletedRows = await db
      .delete(matches)
      .where(and(eq(matches.status, 'finished'), lte(matches.matchDate, cutoffDate)))
      .returning({ id: matches.id });

    let deletedEmptyCouponsCount = 0;
    const remainingCoupons = await db.select({ id: coupons.id }).from(coupons);
    if (remainingCoupons.length > 0) {
      const selectionCounts = await db
        .select({ couponId: couponSelections.couponId })
        .from(couponSelections);
      const nonEmptyCouponIds = new Set(selectionCounts.map((s) => s.couponId));
      const emptyIds = remainingCoupons.filter((c) => !nonEmptyCouponIds.has(c.id)).map((c) => c.id);
      if (emptyIds.length > 0) {
        const deletedCoupons = await db
          .delete(coupons)
          .where(inArray(coupons.id, emptyIds))
          .returning({ id: coupons.id });
        deletedEmptyCouponsCount = deletedCoupons.length;
      }
    }

    return {
      deletedMatchesCount: deletedRows.length,
      deletedEmptyCouponsCount,
      cutoffDate,
    };
  } catch (error) {
    console.error('Failed to purge expired finished matches:', error);
    throw new Error('Impossible de nettoyer les anciens matchs terminés.', { cause: error });
  }
}

export async function getCompetitionsList() {
  try {
    const compRows = await db
      .select()
      .from(competitions)
      .where(eq(competitions.isActive, true))
      .orderBy(asc(competitions.priority));

    const matchCounts = await db
      .select({ competitionId: matches.competitionId, total: count() })
      .from(matches)
      .groupBy(matches.competitionId);

    const countMap = new Map(matchCounts.map((r) => [r.competitionId, Number(r.total)]));

    return compRows.map((c) => ({
      ...c,
      matchesCount: countMap.get(c.id) ?? 0,
    }));
  } catch (error) {
    console.error('Failed to query competitions:', error);
    throw new Error('Impossible de charger les compétitions.', { cause: error });
  }
}

export async function getMatchesList(filters?: {
  competitionCode?: string;
  status?: string;
  date?: string;
  search?: string;
  includeAiAnalysis?: boolean;
}) {
  try {
    const includeAi = Boolean(filters?.includeAiAnalysis);
    const cutoffDate = getFinishedMatchCutoffYMD(FINISHED_MATCH_RETENTION_DAYS);

    const [allMatchesRaw, allTeams, allComps, allStats, allForms, allAi, allVersions, allStandings] =
      await Promise.all([
        db.select().from(matches).orderBy(asc(matches.matchDate), asc(matches.kickoffTime)),
        db.select().from(teams),
        db.select().from(competitions),
        db.select().from(matchStatistics),
        db.select().from(teamForm),
        includeAi ? db.select().from(matchAiAnalyses) : Promise.resolve([]),
        includeAi ? db.select().from(modelVersions) : Promise.resolve([]),
        db.select().from(standings),
      ]);

    const allMatches = allMatchesRaw.filter(
      (m) => !(m.status === 'finished' && m.matchDate <= cutoffDate)
    );

    const teamMap = new Map(allTeams.map((t) => [t.id, t]));
    const compMap = new Map(allComps.map((c) => [c.id, c]));
    const statMap = new Map(allStats.map((s) => [s.matchId, s]));
    const formMap = new Map(allForms.map((f) => [`${f.teamId}:${f.competitionId}`, f.formString]));
    const aiMap = new Map(allAi.map((a) => [a.matchId, a]));
    const versionMap = new Map(allVersions.map((v) => [v.id, v]));

    // Build domestic standing fallback map by teamId (best played row)
    const domesticStandingByTeam = new Map<
      number,
      {
        competitionName: string;
        rank: number;
        played: number;
        won: number;
        drawn: number;
        lost: number;
        goalsFor: number;
        goalsAgainst: number;
        goalDiff: number;
        points: number;
      }
    >();
    for (const row of allStandings) {
      const prev = domesticStandingByTeam.get(row.teamId);
      if (!prev || row.played > prev.played) {
        domesticStandingByTeam.set(row.teamId, {
          competitionName: compMap.get(row.competitionId)?.name ?? 'Championnat',
          rank: row.rank,
          played: row.played,
          won: row.won,
          drawn: row.drawn,
          lost: row.lost,
          goalsFor: row.goalsFor,
          goalsAgainst: row.goalsAgainst,
          goalDiff: row.goalDiff,
          points: row.points,
        });
      }
    }

    // Build per-team rolling average telemetry across finished matches in PostgreSQL
    interface BoxAgg {
      n: number;
      poss: number;
      shots: number;
      sot: number;
      corners: number;
      fouls: number;
      yc: number;
      rc: number;
      saves: number;
      passes: number;
      passAcc: number;
      passAccN: number;
    }
    const aggMap = new Map<number, BoxAgg>();
    const addTeamBox = (
      teamId: number,
      poss: number | null,
      shots: number | null,
      sot: number | null,
      corners: number | null,
      fouls: number | null,
      yc: number | null,
      rc: number | null,
      saves: number | null,
      passes: number | null,
      passAcc: number | null
    ) => {
      if (poss === null && shots === null) return;
      const cur = aggMap.get(teamId) ?? {
        n: 0,
        poss: 0,
        shots: 0,
        sot: 0,
        corners: 0,
        fouls: 0,
        yc: 0,
        rc: 0,
        saves: 0,
        passes: 0,
        passAcc: 0,
        passAccN: 0,
      };
      cur.n += 1;
      cur.poss += poss ?? 50;
      cur.shots += shots ?? 0;
      cur.sot += sot ?? 0;
      cur.corners += corners ?? 0;
      cur.fouls += fouls ?? 0;
      cur.yc += yc ?? 0;
      cur.rc += rc ?? 0;
      cur.saves += saves ?? 0;
      cur.passes += passes ?? 0;
      if (passAcc !== null) {
        cur.passAcc += passAcc;
        cur.passAccN += 1;
      }
      aggMap.set(teamId, cur);
    };

    for (const m of allMatches) {
      if (m.status !== 'finished') continue;
      const st = statMap.get(m.id);
      if (!st) continue;
      addTeamBox(
        m.homeTeamId,
        st.possessionHome,
        st.shotsHome,
        st.shotsOnTargetHome,
        st.cornersHome,
        st.foulsHome,
        st.yellowCardsHome,
        st.redCardsHome,
        st.savesHome,
        st.passesHome,
        st.passAccuracyHome
      );
      addTeamBox(
        m.awayTeamId,
        st.possessionAway,
        st.shotsAway,
        st.shotsOnTargetAway,
        st.cornersAway,
        st.foulsAway,
        st.yellowCardsAway,
        st.redCardsAway,
        st.savesAway,
        st.passesAway,
        st.passAccuracyAway
      );
    }

    const parseRec = (raw: string | null | undefined) => {
      if (!raw || !raw.startsWith('{')) return null;
      try {
        return JSON.parse(raw) as {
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
            fouls: number | null;
            yellowCards: number | null;
            redCards: number | null;
            saves: number | null;
            passes: number | null;
            passAccuracy: number | null;
          } | null;
        };
      } catch {
        return null;
      }
    };

    const getTeamAvg = (teamId: number, rec: ReturnType<typeof parseRec>) => {
      const a = aggMap.get(teamId);
      if (a && a.n > 0) {
        return {
          matchesSampled: a.n,
          possession: Math.round(a.poss / a.n),
          shots: Number((a.shots / a.n).toFixed(1)),
          shotsOnTarget: Number((a.sot / a.n).toFixed(1)),
          corners: Number((a.corners / a.n).toFixed(1)),
          fouls: Number((a.fouls / a.n).toFixed(1)),
          yellowCards: Number((a.yc / a.n).toFixed(1)),
          saves: Number((a.saves / a.n).toFixed(1)),
          passes: Math.round(a.passes / a.n),
          passAccuracy: a.passAccN > 0 ? Math.round(a.passAcc / a.passAccN) : null,
        };
      }
      if (rec?.recentBox && (rec.recentBox.possession !== null || rec.recentBox.shots !== null)) {
        return {
          matchesSampled: 1,
          possession: rec.recentBox.possession ?? 50,
          shots: rec.recentBox.shots ?? 0,
          shotsOnTarget: rec.recentBox.shotsOnTarget ?? 0,
          corners: rec.recentBox.corners ?? 0,
          fouls: rec.recentBox.fouls ?? 0,
          yellowCards: rec.recentBox.yellowCards ?? 0,
          saves: rec.recentBox.saves ?? 0,
          passes: rec.recentBox.passes ?? 0,
          passAccuracy: rec.recentBox.passAccuracy ?? null,
        };
      }
      return null;
    };

    let hydrated = allMatches.map((m) => {
      const comp = compMap.get(m.competitionId);
      const home = teamMap.get(m.homeTeamId);
      const away = teamMap.get(m.awayTeamId);
      const stat = statMap.get(m.id) ?? null;
      const ai = includeAi ? (aiMap.get(m.id) ?? null) : null;
      const aiVersion = ai ? versionMap.get(ai.modelVersionId) : null;
      const homeFormStr = formMap.get(`${m.homeTeamId}:${m.competitionId}`) ?? '';
      const awayFormStr = formMap.get(`${m.awayTeamId}:${m.competitionId}`) ?? '';
      const hRec = parseRec(stat?.homeRecord);
      const aRec = parseRec(stat?.awayRecord);
      const homeAvg = getTeamAvg(m.homeTeamId, hRec);
      const awayAvg = getTeamAvg(m.awayTeamId, aRec);

      const hDom = domesticStandingByTeam.get(m.homeTeamId) ?? (hRec && (hRec.played ?? 0) > 0
        ? {
            competitionName: hRec.standingSummary || 'Saison en cours',
            rank: 0,
            played: hRec.played ?? 0,
            won: hRec.won ?? 0,
            drawn: hRec.drawn ?? 0,
            lost: hRec.lost ?? 0,
            goalsFor: hRec.goalsFor ?? 0,
            goalsAgainst: hRec.goalsAgainst ?? 0,
            goalDiff: (hRec.goalsFor ?? 0) - (hRec.goalsAgainst ?? 0),
            points: (hRec.won ?? 0) * 3 + (hRec.drawn ?? 0),
          }
        : null);

      const aDom = domesticStandingByTeam.get(m.awayTeamId) ?? (aRec && (aRec.played ?? 0) > 0
        ? {
            competitionName: aRec.standingSummary || 'Saison en cours',
            rank: 0,
            played: aRec.played ?? 0,
            won: aRec.won ?? 0,
            drawn: aRec.drawn ?? 0,
            lost: aRec.lost ?? 0,
            goalsFor: aRec.goalsFor ?? 0,
            goalsAgainst: aRec.goalsAgainst ?? 0,
            goalDiff: (aRec.goalsFor ?? 0) - (aRec.goalsAgainst ?? 0),
            points: (aRec.won ?? 0) * 3 + (aRec.drawn ?? 0),
          }
        : null);

      return {
        id: String(m.id),
        externalRef: m.externalRef,
        competitionId: comp?.externalCode ?? String(m.competitionId),
        competitionName: comp?.name ?? 'Compétition',
        competitionCategory: comp?.category ?? 'championnat',
        round: m.round,
        date: m.matchDate,
        kickoffTime: m.kickoffTime,
        venue: m.venue,
        status: m.status as 'live' | 'upcoming' | 'finished',
        minute: m.minute ?? undefined,
        homeTeam: {
          id: String(m.homeTeamId),
          name: home?.name ?? 'Équipe Domicile',
          shortName: home?.shortName ?? 'DOM',
          code: home?.code ?? 'DOM',
          logoUrl: home?.logoUrl ?? null,
          form5: homeFormStr ? homeFormStr.split('') : [],
        },
        awayTeam: {
          id: String(m.awayTeamId),
          name: away?.name ?? 'Équipe Extérieur',
          shortName: away?.shortName ?? 'EXT',
          code: away?.code ?? 'EXT',
          logoUrl: away?.logoUrl ?? null,
          form5: awayFormStr ? awayFormStr.split('') : [],
        },
        homeScore: m.homeScore,
        awayScore: m.awayScore,
        halfTimeScore: m.halfTimeScore,
        odds: {
          home: m.oddsHome,
          draw: m.oddsDraw,
          away: m.oddsAway,
          over25: m.oddsOver25,
          under25: m.oddsUnder25,
          spread: m.spreadLine,
          provider: m.oddsProvider,
        },
        dataSource: m.dataSource,
        lastSyncedAt: m.lastSyncedAt ? m.lastSyncedAt.toISOString() : null,
        domesticStandings: hDom || aDom ? { home: hDom, away: aDom } : null,
        stats: stat || homeAvg || awayAvg
          ? {
              possessionHome: stat?.possessionHome ?? null,
              possessionAway: stat?.possessionAway ?? null,
              shotsHome: stat?.shotsHome ?? null,
              shotsAway: stat?.shotsAway ?? null,
              shotsOnTargetHome: stat?.shotsOnTargetHome ?? null,
              shotsOnTargetAway: stat?.shotsOnTargetAway ?? null,
              cornersHome: stat?.cornersHome ?? null,
              cornersAway: stat?.cornersAway ?? null,
              foulsHome: stat?.foulsHome ?? null,
              foulsAway: stat?.foulsAway ?? null,
              yellowCardsHome: stat?.yellowCardsHome ?? null,
              yellowCardsAway: stat?.yellowCardsAway ?? null,
              redCardsHome: stat?.redCardsHome ?? null,
              redCardsAway: stat?.redCardsAway ?? null,
              savesHome: stat?.savesHome ?? null,
              savesAway: stat?.savesAway ?? null,
              passesHome: stat?.passesHome ?? null,
              passesAway: stat?.passesAway ?? null,
              passAccuracyHome: stat?.passAccuracyHome ?? null,
              passAccuracyAway: stat?.passAccuracyAway ?? null,
              homeRecentMatches: (stat?.homeRecentMatchesJson as any[]) ?? null,
              awayRecentMatches: (stat?.awayRecentMatchesJson as any[]) ?? null,
              teamAverages: homeAvg || awayAvg ? { home: homeAvg, away: awayAvg } : null,
              xgHome: stat?.xgHome ?? null,
              xgAway: stat?.xgAway ?? null,
              xgaHome: stat?.xgaHome ?? null,
              xgaAway: stat?.xgaAway ?? null,
              lineups: (stat?.lineupsJson as { home: string[]; away: string[]; isOfficial?: boolean } | null) ?? null,
              absences: (stat?.absencesJson as { team: string; player: string; reason: string }[] | null) ?? null,
              h2h: (stat?.h2hJson as { date: string; home: string; away: string; score: string }[] | null) ?? null,
            }
          : null,
        aiAnalysis: ai
          ? {
              modelVersion: aiVersion?.versionTag ?? 'kovix-ensemble-v2.0',
              dataReady: ai.dataReady,
              missingReason: ai.missingReason,
              eloHome: ai.eloHome,
              eloAway: ai.eloAway,
              lambdaHome: ai.lambdaHome,
              lambdaAway: ai.lambdaAway,
              consensusScore: ai.consensusScore ?? 0,
              volatilityIndex: ai.volatilityIndex ?? 0,
              kellyEdgePercent: ai.kellyEdgePercent ?? null,
              monteCarloSummary: (ai.monteCarloSummaryJson as any) ?? null,
              modelsBreakdown: (ai.modelsBreakdownJson as any[]) ?? [],
              probabilities: {
                homeWin: ai.probHome,
                draw: ai.probDraw,
                awayWin: ai.probAway,
                over15: ai.probOver15,
                over25: ai.probOver25,
                over35: ai.probOver35,
                btts: ai.probBtts,
              },
              scoreMatrix: (ai.scoreMatrixJson as { home: number; away: number; probability: number }[]) ?? [],
              topScores: (ai.topScoresJson as { score: string; probability: number }[]) ?? [],
              markets: (ai.marketsJson as any[]) ?? [],
              recommendedMarket: ai.recommendedMarket,
              recommendedSelection: ai.recommendedSelection,
              recommendedProbability: ai.recommendedProbability,
              recommendedOdd: ai.recommendedOdd,
              confidenceLevel: ai.confidenceLevel,
              confidenceScore: ai.confidenceScore,
              summary: ai.summary,
              favorablePoints: (ai.favorableJson as string[]) ?? [],
              unfavorablePoints: (ai.unfavorableJson as string[]) ?? [],
              risks: (ai.risksJson as string[]) ?? [],
              computedAt: ai.computedAt.toISOString(),
            }
          : null,
      };
    });

    if (filters?.competitionCode && filters.competitionCode !== 'all') {
      hydrated = hydrated.filter((m) => m.competitionId === filters.competitionCode);
    }
    if (filters?.status && filters.status !== 'all') {
      hydrated = hydrated.filter((m) => m.status === filters.status);
    }
    if (filters?.date && filters.date !== 'all') {
      hydrated = hydrated.filter((m) => m.date === filters.date);
    }
    if (filters?.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      hydrated = hydrated.filter((m) =>
        `${m.homeTeam.name} ${m.awayTeam.name} ${m.competitionName}`.toLowerCase().includes(q)
      );
    }

    return hydrated;
  } catch (error) {
    console.error('Failed to query matches:', error);
    throw new Error('Impossible de charger les matchs.', { cause: error });
  }
}

export async function getStandingsGrouped() {
  try {
    const [allComps, allTeams, allRows] = await Promise.all([
      db.select().from(competitions).orderBy(asc(competitions.priority)),
      db.select().from(teams),
      db.select().from(standings).orderBy(asc(standings.rank)),
    ]);

    const teamMap = new Map(allTeams.map((t) => [t.id, t]));
    const grouped: Record<
      string,
      {
        competitionName: string;
        lastSyncedAt: string | null;
        rows: {
          rank: number;
          team: string;
          teamCode: string;
          logoUrl: string | null;
          played: number;
          won: number;
          drawn: number;
          lost: number;
          goalsFor: number;
          goalsAgainst: number;
          goalDiff: number;
          points: number;
        }[];
      }
    > = {};

    for (const c of allComps) {
      const rows = allRows
        .filter((r) => r.competitionId === c.id)
        .map((r) => {
          const t = teamMap.get(r.teamId);
          return {
            rank: r.rank,
            team: t?.name ?? 'Équipe',
            teamCode: t?.code ?? 'EQP',
            logoUrl: t?.logoUrl ?? null,
            played: r.played,
            won: r.won,
            drawn: r.drawn,
            lost: r.lost,
            goalsFor: r.goalsFor,
            goalsAgainst: r.goalsAgainst,
            goalDiff: r.goalDiff,
            points: r.points,
          };
        });
      if (rows.length > 0) {
        const latest = allRows.find((r) => r.competitionId === c.id)?.lastSyncedAt ?? null;
        grouped[c.externalCode] = {
          competitionName: c.name,
          lastSyncedAt: latest ? latest.toISOString() : null,
          rows,
        };
      }
    }

    return grouped;
  } catch (error) {
    console.error('Failed to query standings:', error);
    throw new Error('Impossible de charger les classements.', { cause: error });
  }
}

export async function getDataSyncStatus() {
  try {
    const [runs, matchCountRow, standingCountRow] = await Promise.all([
      db.select().from(syncRuns).orderBy(desc(syncRuns.startedAt)).limit(15),
      db.select({ total: count() }).from(matches),
      db.select({ total: count() }).from(standings),
    ]);

    const lastRun = runs[0] ?? null;
    const staleThreshold = new Date(Date.now() - 20 * 60 * 1000);
    const isStale = lastRun?.finishedAt ? lastRun.finishedAt < staleThreshold : true;

    return {
      connectedProvider: 'ESPN Public Soccer Feed (espn_public)',
      connectionStatus: lastRun?.status === 'failed' ? 'Erreur' : lastRun ? 'Connecté' : 'En attente',
      lastSyncAt: lastRun?.finishedAt ? lastRun.finishedAt.toISOString() : null,
      totalMatchesStored: Number(matchCountRow[0]?.total ?? 0),
      totalStandingsStored: Number(standingCountRow[0]?.total ?? 0),
      isStale,
      providers: PROVIDER_COMPARISON,
      history: runs.map((r) => ({
        id: r.id,
        providerName: r.providerName,
        triggerType: r.triggerType,
        status: r.status,
        competitionsCount: r.competitionsCount,
        matchesUpserted: r.matchesUpserted,
        standingsUpserted: r.standingsUpserted,
        errorCount: r.errorCount,
        errors: (r.errorsJson as string[] | null) ?? [],
        quotaNote: r.quotaNote,
        startedAt: r.startedAt.toISOString(),
        finishedAt: r.finishedAt ? r.finishedAt.toISOString() : null,
      })),
    };
  } catch (error) {
    console.error('Failed to query data sync status:', error);
    throw new Error('Impossible de charger l’état des synchronisations.', { cause: error });
  }
}
