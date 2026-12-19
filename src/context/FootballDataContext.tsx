import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { auth } from '../lib/firebase';
import { useAuth } from './AuthContext';

export interface LiveCompetition {
  id: number;
  externalCode: string;
  name: string;
  country: string;
  category: 'championnat' | 'competition';
  priority: number;
  season: string;
  matchesCount: number;
}

export interface LiveSingleModelBreakdown {
  id: string;
  name: string;
  shortName: string;
  category: string;
  description: string;
  weight: number;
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

export interface LiveMonteCarloSummary {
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

export interface LiveRecentMatchSnapshot {
  id: string;
  date: string;
  opponent: string;
  opponentLogo: string | null;
  isHome: boolean;
  goalsFor: number;
  goalsAgainst: number;
  score: string;
  result: 'V' | 'N' | 'D';
  competition: string;
}

export interface LiveMatchAiAnalysis {
  modelVersion: string;
  dataReady: boolean;
  missingReason: string;
  eloHome: number;
  eloAway: number;
  lambdaHome: number;
  lambdaAway: number;
  consensusScore: number;
  volatilityIndex: number;
  kellyEdgePercent: number | null;
  monteCarloSummary: LiveMonteCarloSummary | null;
  modelsBreakdown: LiveSingleModelBreakdown[];
  probabilities: {
    homeWin: number;
    draw: number;
    awayWin: number;
    over15: number;
    over25: number;
    over35: number;
    btts: number;
  };
  scoreMatrix: { home: number; away: number; probability: number }[];
  topScores: { score: string; probability: number }[];
  markets: {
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
  }[];
  recommendedMarket: string;
  recommendedSelection: string;
  recommendedProbability: number | null;
  recommendedOdd: number | null;
  confidenceLevel: string;
  confidenceScore: number;
  summary: string;
  favorablePoints: string[];
  unfavorablePoints: string[];
  risks: string[];
  computedAt: string;
}

export interface TeamAvgTelemetry {
  matchesSampled: number;
  possession: number;
  shots: number;
  shotsOnTarget: number;
  corners: number;
  fouls: number;
  yellowCards: number;
  saves: number;
  passes: number;
  passAccuracy: number | null;
}

export interface DomesticStandingSnap {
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

export interface LiveMatchItem {
  id: string;
  externalRef: string;
  competitionId: string;
  competitionName: string;
  competitionCategory?: string;
  round: string;
  date: string;
  kickoffTime: string;
  venue: string | null;
  status: 'live' | 'upcoming' | 'finished';
  minute?: number;
  homeTeam: {
    id: string;
    name: string;
    shortName: string;
    code: string;
    logoUrl: string | null;
    form5: string[];
  };
  awayTeam: {
    id: string;
    name: string;
    shortName: string;
    code: string;
    logoUrl: string | null;
    form5: string[];
  };
  homeScore: number | null;
  awayScore: number | null;
  halfTimeScore: string | null;
  odds: {
    home: number | null;
    draw: number | null;
    away: number | null;
    over25?: number | null;
    under25?: number | null;
    spread?: number | null;
    provider: string | null;
  };
  dataSource: string;
  lastSyncedAt: string | null;
  domesticStandings?: {
    home: DomesticStandingSnap | null;
    away: DomesticStandingSnap | null;
  } | null;
  stats: {
    possessionHome: number | null;
    possessionAway: number | null;
    shotsHome: number | null;
    shotsAway: number | null;
    shotsOnTargetHome: number | null;
    shotsOnTargetAway: number | null;
    cornersHome?: number | null;
    cornersAway?: number | null;
    foulsHome?: number | null;
    foulsAway?: number | null;
    yellowCardsHome?: number | null;
    yellowCardsAway?: number | null;
    redCardsHome?: number | null;
    redCardsAway?: number | null;
    savesHome?: number | null;
    savesAway?: number | null;
    passesHome?: number | null;
    passesAway?: number | null;
    passAccuracyHome?: number | null;
    passAccuracyAway?: number | null;
    homeRecentMatches?: LiveRecentMatchSnapshot[] | null;
    awayRecentMatches?: LiveRecentMatchSnapshot[] | null;
    teamAverages?: {
      home: TeamAvgTelemetry | null;
      away: TeamAvgTelemetry | null;
    } | null;
    xgHome: number | null;
    xgAway: number | null;
    xgaHome: number | null;
    xgaAway: number | null;
    lineups: { home: string[]; away: string[]; isOfficial?: boolean } | null;
    absences: { team: string; player: string; reason: string }[] | null;
    h2h: { date: string; home: string; away: string; score: string }[] | null;
  } | null;
  aiAnalysis: LiveMatchAiAnalysis | null;
}

export interface LiveStandingGroup {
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

export interface AiOverviewPayload {
  activeModel: {
    name: string;
    versionTag: string;
    algorithm: string;
    parameters: Record<string, number>;
    trainedAt: string | null;
  } | null;
  metrics: {
    periodLabel: string;
    sampleSize: number;
    winRate: number | null;
    brierScore: number | null;
    logLoss: number | null;
    calibrationError: number | null;
    leaderboard?: {
      modelId: string;
      modelName: string;
      sampleSize: number;
      winRate: number;
      brierScore: number;
      logLoss: number;
    }[];
    computedAt: string;
  } | null;
  summaryStats: {
    totalAnalyzed: number;
    readyCount: number;
    blockedCount: number;
  };
  calibrationBins: {
    bucket: string;
    sampleSize: number;
    expectedWinRate: number;
    observedWinRate: number;
  }[];
  recentEvaluations: {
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
  }[];
}

export interface LivePulseInfo {
  isSyncRunning: boolean;
  isLiveSyncRunning: boolean;
  lastLiveSyncAt: string | null;
  lastLiveUpdatedMatches: number;
  lastLiveCheckedCompetitions: number;
  intervalSeconds: number;
}

interface FootballDataContextValue {
  competitions: LiveCompetition[];
  matches: LiveMatchItem[];
  standings: Record<string, LiveStandingGroup>;
  aiOverview: AiOverviewPayload | null;
  livePulse: LivePulseInfo | null;
  lastUpdatedAt: string | null;
  isOnline: boolean;
  isRefreshing: boolean;
  loading: boolean;
  error: string | null;
  refreshFootballData: (silent?: boolean) => Promise<void>;
}

const FootballDataContext = createContext<FootballDataContextValue | null>(null);

export const FootballDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { firebaseUser, session, loading: authLoading } = useAuth();
  const hasVipAccess = Boolean(session?.isVip || session?.isAdmin);

  const [competitions, setCompetitions] = useState<LiveCompetition[]>([]);
  const [matches, setMatches] = useState<LiveMatchItem[]>([]);
  const [standings, setStandings] = useState<Record<string, LiveStandingGroup>>({});
  const [aiOverview, setAiOverview] = useState<AiOverviewPayload | null>(null);
  const [livePulse, setLivePulse] = useState<LivePulseInfo | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const lastFetchMsRef = useRef<number>(0);
  const hasLoadedOnceRef = useRef<boolean>(false);

  const refreshFootballData = useCallback(
    async (silent = false) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOnline(false);
        if (!silent) {
          setError('Connexion Internet interrompue.');
          setLoading(false);
        }
        return;
      }

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 15_000);

      try {
        if (!silent) {
          setLoading(true);
        }
        setIsRefreshing(true);

        const baseHeaders: Record<string, string> = { 'Cache-Control': 'no-cache' };
        const authHeaders: Record<string, string> = { ...baseHeaders };

        if (auth.currentUser) {
          try {
            const token = await auth.currentUser.getIdToken();
            if (token) {
              authHeaders['Authorization'] = `Bearer ${token}`;
            }
          } catch {
            // Public stats requests remain functional even if token fetch fails
          }
        }

        const publicOpts: RequestInit = {
          cache: 'no-store',
          headers: baseHeaders,
          signal: controller.signal,
        };
        const matchOpts: RequestInit = {
          cache: 'no-store',
          headers: authHeaders,
          signal: controller.signal,
        };

        const [cRes, mRes, sRes, aiRes] = await Promise.all([
          fetch('/api/football/competitions', publicOpts),
          fetch('/api/football/matches', matchOpts),
          fetch('/api/football/standings', publicOpts),
          hasVipAccess
            ? fetch('/api/ai/overview', matchOpts)
            : Promise.resolve(null as Response | null),
        ]);

        if (!cRes.ok || !mRes.ok || !sRes.ok) {
          throw new Error('Impossible de récupérer les données football depuis le serveur.');
        }

        const [cJson, mJson, sJson, aiJson] = await Promise.all([
          cRes.json(),
          mRes.json(),
          sRes.json(),
          aiRes && aiRes.ok ? aiRes.json() : Promise.resolve(null),
        ]);
        setCompetitions(cJson.competitions || []);
        setMatches(mJson.matches || []);
        setStandings(sJson.standings || {});
        if (mJson.livePulse) {
          setLivePulse(mJson.livePulse);
        }
        setAiOverview(hasVipAccess ? aiJson : null);
        hasLoadedOnceRef.current = true;
        const nowIso = new Date().toISOString();
        lastFetchMsRef.current = Date.now();
        setLastUpdatedAt(nowIso);
        setIsOnline(true);
        setError(null);
      } catch (err: unknown) {
        const msg =
          err instanceof DOMException && err.name === 'AbortError'
            ? 'Délai réseau dépassé lors de la récupération des matchs.'
            : err instanceof Error
            ? err.message
            : 'Erreur de chargement des données.';
        if (!silent) {
          setError(msg);
        }
      } finally {
        window.clearTimeout(timeoutId);
        setIsRefreshing(false);
        setLoading(false);
      }
    },
    [hasVipAccess]
  );

  useEffect(() => {
    if (authLoading) return;
    void refreshFootballData(hasLoadedOnceRef.current);

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshFootballData(true);
      }
    }, 60 * 1000);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastFetchMsRef.current > 25_000) {
        void refreshFootballData(true);
      }
    };
    const onOnline = () => {
      setIsOnline(true);
      void refreshFootballData(true);
    };
    const onOffline = () => {
      setIsOnline(false);
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [authLoading, firebaseUser?.uid, hasVipAccess, refreshFootballData]);

  return (
    <FootballDataContext.Provider
      value={{
        competitions,
        matches,
        standings,
        aiOverview,
        livePulse,
        lastUpdatedAt,
        isOnline,
        isRefreshing,
        loading,
        error,
        refreshFootballData,
      }}
    >
      {children}
    </FootballDataContext.Provider>
  );
};

export function useFootballData() {
  const ctx = useContext(FootballDataContext);
  if (!ctx) {
    throw new Error('useFootballData must be used inside FootballDataProvider');
  }
  return ctx;
}
