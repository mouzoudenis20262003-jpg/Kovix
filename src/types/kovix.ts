export type PageId =
  | 'home'
  | 'match-center'
  | 'football'
  | 'live'
  | 'results'
  | 'match-detail'
  | 'stats'
  | 'ai'
  | 'free-picks'
  | 'vip-picks'
  | 'coupons'
  | 'history'
  | 'standings'
  | 'profile'
  | 'settings'
  | 'register'
  | 'login'
  | 'forgot-password'
  | 'vip-subscription'
  | 'admin';

export type PreviewRole = 'free' | 'vip' | 'admin';

export type MatchStatus = 'live' | 'upcoming' | 'finished';

export type ConfidenceLevel =
  | 'Données insuffisantes'
  | 'Confiance faible'
  | 'Confiance modérée'
  | 'Confiance élevée';

export interface Competition {
  id: string;
  name: string;
  country: string;
  priority: number;
  season: string;
  matchesCount: number;
}

export interface TeamInfo {
  id: string;
  name: string;
  shortName: string;
  code: string;
  leagueRank: number | null;
  form5: ('V' | 'N' | 'D')[];
}

export interface MatchMarketComparison {
  market: string;
  selection: string;
  modelProbability: number;
  impliedProbability: number | null;
  bookmakerOdd: number | null;
  theoreticalEdge: number | null;
  riskNote: string;
}

export interface ScoreMatrixCell {
  homeGoals: number;
  awayGoals: number;
  probability: number;
}

export interface MatchDetailedStats {
  possessionHome: number | null;
  possessionAway: number | null;
  shotsHome: number | null;
  shotsAway: number | null;
  shotsOnTargetHome: number | null;
  shotsOnTargetAway: number | null;
  xgHome: number | null;
  xgAway: number | null;
  xgaHome: number | null;
  xgaAway: number | null;
  goalsAvgHomeScored: number;
  goalsAvgHomeConceded: number;
  goalsAvgAwayScored: number;
  goalsAvgAwayConceded: number;
  homeSplitRecord: string;
  awaySplitRecord: string;
  h2hSummary: string | null;
  h2hRecent: { date: string; home: string; away: string; score: string }[];
  lineupsAvailable: boolean;
  homeLineup: string[] | null;
  awayLineup: string[] | null;
  absencesAvailable: boolean;
  absences: { team: string; player: string; reason: string }[] | null;
  probabilities: {
    homeWin: number;
    draw: number;
    awayWin: number;
    over25: number;
    btts: number;
  } | null;
  scoreMatrix: ScoreMatrixCell[] | null;
  markets: MatchMarketComparison[];
  aiAnalysis: {
    available: boolean;
    modelVersion: string;
    confidence: ConfidenceLevel;
    recommendedMarket: string | null;
    summary: string;
    favorablePoints: string[];
    unfavorablePoints: string[];
    risks: string[];
    dataMissingReason?: string;
  };
}

export interface MatchItem {
  id: string;
  competitionId: string;
  competitionName: string;
  round: string;
  date: string; // YYYY-MM-DD
  kickoffTime: string; // HH:mm WAT/GMT+1
  venue: string | null;
  status: MatchStatus;
  minute?: number;
  isFeatured?: boolean;
  homeTeam: TeamInfo;
  awayTeam: TeamInfo;
  homeScore: number | null;
  awayScore: number | null;
  halfTimeScore?: string | null;
  odds: {
    home: number | null;
    draw: number | null;
    away: number | null;
  };
  dataSourceLabel: string;
  details: MatchDetailedStats;
}

export interface PredictionPick {
  id: string;
  matchId: string;
  matchLabel: string;
  competitionName: string;
  kickoff: string;
  tier: 'free' | 'vip';
  market: string;
  selection: string;
  probability: number;
  referenceOdd: number | null;
  confidence: ConfidenceLevel;
  modelName: string;
  explanation: string;
  status: 'En attente' | 'Gagné' | 'Perdu' | 'Annulé';
  finalScore?: string;
}

export interface AiCoupon {
  id: string;
  title: string;
  tier: 'free' | 'vip';
  createdAt: string;
  combinedProbability: number;
  combinedOdd: number | null;
  riskProfile: 'Modéré' | 'Équilibré' | 'Élevé';
  selections: {
    matchId: string;
    matchLabel: string;
    competition: string;
    market: string;
    selection: string;
    probability: number;
    odd: number | null;
  }[];
  warningNote: string;
}

export interface StandingRow {
  rank: number;
  team: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  form: ('V' | 'N' | 'D')[];
  zone?: 'champions' | 'europa' | 'relegation';
}

export interface DemoUserRecord {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  country: string;
  role: 'Utilisateur' | 'Administrateur';
  subscriptionStatus: 'Aucun' | 'VIP Actif' | 'Expiré' | 'En attente';
  joinedAt: string;
}

export interface DemoPaymentRequest {
  id: string;
  userName: string;
  phone: string;
  amountXof: number;
  reference: string;
  submittedAt: string;
  status: 'En attente' | 'Validé' | 'Refusé';
  note: string;
}
