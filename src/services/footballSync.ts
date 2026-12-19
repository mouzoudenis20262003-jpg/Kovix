import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  competitions,
  matchStatistics,
  matches,
  standings,
  syncRuns,
  teamForm,
  teams,
} from '../db/schema.ts';
import {
  FINISHED_MATCH_RETENTION_DAYS,
  getFinishedMatchCutoffYMD,
  purgeExpiredFinishedMatches,
} from '../db/football.ts';
import { runKovixAiEngine } from './kovixAiEngine.ts';
import {
  getOddsApiTelemetry,
  isTheOddsApiConfigured,
  syncSpecializedOddsFromTheOddsApi,
} from './oddsApiService.ts';
import { generatePredictionsAndCoupons, settleFinishedPredictions } from './predictionsService.ts';
import { OPEN_DATA_PROVIDERS } from './openDataProviders.ts';

export interface PriorityLeagueConfig {
  externalCode: string;
  espnSlug: string;
  name: string;
  country: string;
  category: 'championnat' | 'competition';
  priority: number;
  season: string;
}

export const PRIORITY_LEAGUES: PriorityLeagueConfig[] = [
  // Top 5 Championnats Européens
  { externalCode: 'eng.1', espnSlug: 'eng.1', name: 'Premier League', country: 'Angleterre', category: 'championnat', priority: 1, season: '2026/27' },
  { externalCode: 'esp.1', espnSlug: 'esp.1', name: 'LaLiga', country: 'Espagne', category: 'championnat', priority: 2, season: '2026/27' },
  { externalCode: 'ita.1', espnSlug: 'ita.1', name: 'Serie A', country: 'Italie', category: 'championnat', priority: 3, season: '2026/27' },
  { externalCode: 'ger.1', espnSlug: 'ger.1', name: 'Bundesliga', country: 'Allemagne', category: 'championnat', priority: 4, season: '2026/27' },
  { externalCode: 'fra.1', espnSlug: 'fra.1', name: 'Ligue 1', country: 'France', category: 'championnat', priority: 5, season: '2026/27' },

  // Compétitions Européennes Majeures
  { externalCode: 'uefa.champions', espnSlug: 'uefa.champions', name: 'Ligue des Champions', country: 'Europe', category: 'competition', priority: 6, season: '2026/27' },
  { externalCode: 'uefa.europa', espnSlug: 'uefa.europa', name: 'Europa League', country: 'Europe', category: 'competition', priority: 7, season: '2026/27' },
  { externalCode: 'uefa.europa.conf', espnSlug: 'uefa.europa.conf', name: 'Conference League', country: 'Europe', category: 'competition', priority: 8, season: '2026/27' },

  // 11 Championnats Internationaux & Européens Majeurs
  { externalCode: 'ned.1', espnSlug: 'ned.1', name: 'Eredivisie', country: 'Pays-Bas', category: 'championnat', priority: 9, season: '2026/27' },
  { externalCode: 'por.1', espnSlug: 'por.1', name: 'Liga Portugal', country: 'Portugal', category: 'championnat', priority: 10, season: '2026/27' },
  { externalCode: 'bel.1', espnSlug: 'bel.1', name: 'Jupiler Pro League', country: 'Belgique', category: 'championnat', priority: 11, season: '2026/27' },
  { externalCode: 'tur.1', espnSlug: 'tur.1', name: 'Süper Lig', country: 'Turquie', category: 'championnat', priority: 12, season: '2026/27' },
  { externalCode: 'eng.2', espnSlug: 'eng.2', name: 'EFL Championship', country: 'Angleterre', category: 'championnat', priority: 13, season: '2026/27' },
  { externalCode: 'sco.1', espnSlug: 'sco.1', name: 'Scottish Premiership', country: 'Écosse', category: 'championnat', priority: 14, season: '2026/27' },
  { externalCode: 'bra.1', espnSlug: 'bra.1', name: 'Brasileirão Série A', country: 'Brésil', category: 'championnat', priority: 15, season: '2026' },
  { externalCode: 'arg.1', espnSlug: 'arg.1', name: 'Liga Profesional', country: 'Argentine', category: 'championnat', priority: 16, season: '2026' },
  { externalCode: 'usa.1', espnSlug: 'usa.1', name: 'MLS', country: 'États-Unis / Canada', category: 'championnat', priority: 17, season: '2026' },
  { externalCode: 'ksa.1', espnSlug: 'ksa.1', name: 'Saudi Pro League', country: 'Arabie Saoudite', category: 'championnat', priority: 18, season: '2026/27' },
  { externalCode: 'mex.1', espnSlug: 'mex.1', name: 'Liga MX', country: 'Mexique', category: 'championnat', priority: 19, season: '2026/27' },

  // Coupes Nationales & Compétitions Internationales Majeures
  { externalCode: 'eng.fa', espnSlug: 'eng.fa', name: 'FA Cup', country: 'Angleterre', category: 'competition', priority: 20, season: '2026/27' },
  { externalCode: 'esp.copa_del_rey', espnSlug: 'esp.copa_del_rey', name: 'Copa del Rey', country: 'Espagne', category: 'competition', priority: 21, season: '2026/27' },
  { externalCode: 'ger.dfb_pokal', espnSlug: 'ger.dfb_pokal', name: 'DFB-Pokal', country: 'Allemagne', category: 'competition', priority: 22, season: '2026/27' },
  { externalCode: 'ita.coppa_italia', espnSlug: 'ita.coppa_italia', name: 'Coppa Italia', country: 'Italie', category: 'competition', priority: 23, season: '2026/27' },
  { externalCode: 'fra.coupe_de_france', espnSlug: 'fra.coupe_de_france', name: 'Coupe de France', country: 'France', category: 'competition', priority: 24, season: '2026/27' },
  { externalCode: 'conmebol.libertadores', espnSlug: 'conmebol.libertadores', name: 'Copa Libertadores', country: 'Amérique du Sud', category: 'competition', priority: 25, season: '2026' },
  { externalCode: 'caf.nations', espnSlug: 'caf.nations', name: 'Coupe d’Afrique des Nations', country: 'Afrique', category: 'competition', priority: 26, season: '2025/26' },
  { externalCode: 'uefa.nations', espnSlug: 'uefa.nations', name: 'UEFA Nations League', country: 'Europe', category: 'competition', priority: 27, season: '2026/27' },
];

export const PROVIDER_COMPARISON = [
  {
    id: 'espn_public',
    name: 'ESPN Public Soccer Feed (Actif — Budget 0 €)',
    cost: '0 € / mois (Sans clé requise)',
    quota: 'Sync complète 10 min + live 60 s',
    coverage: '27 compétitions majeures (16 championnats nationaux + 11 coupes & compétitions continentales)',
    dataAvailable: 'Calendriers, scores live, classements, derniers matchs détaillés (5 derniers), tirs, tirs cadrés, possession, corners, fautes, cartons, passes, arrêts, cotes 1X2 & Over/Under 2.5',
    limitations: 'xG Opta natifs et infirmerie officielle non inclus (compensés par nos 6 modèles mathématiques & proxy xG basé sur tirs/efficacité)',
    active: true,
  },
  ...OPEN_DATA_PROVIDERS.map((p) => ({
    id: p.id,
    name: `${p.name} (Actif — Sans clé API)`,
    cost: p.cost,
    quota: p.quota,
    coverage: p.coverage,
    dataAvailable: p.dataAvailable,
    limitations: p.limitations,
    active: p.active,
  })),
  {
    id: 'the_odds_api',
    name: 'The Odds API v4 (Spécialisé Cotes Multi-Bookmakers — Pinnacle, Bet365, Betclic, Winamax)',
    cost: 'Gratuit 500 crédits/mois (variable env serveur THE_ODDS_API_KEY)',
    quota: 'Cotes réelles 1X2, Over/Under 2.5 strict & Handicaps par match',
    coverage: '21 compétitions KOVIX07 (Premier League, LaLiga, Serie A, Bundesliga, Ligue 1, UCL, etc.)',
    dataAvailable: 'Cotes décimales multi-bookmakers vérifiées par nom de club',
    limitations: 'Requiert THE_ODDS_API_KEY côté serveur (fallback automatique ESPN/DraftKings si absente)',
    active: isTheOddsApiConfigured(),
  },
  {
    id: 'football_data',
    name: 'football-data.org (v4 Free Tier)',
    cost: '0 € / mois (Offre payante dès 12 €/mois pour livescores, 29 €/mois pour données avancées)',
    quota: '10 requêtes / minute',
    coverage: 'Limité aux ligues majeures européennes',
    dataAvailable: 'Calendriers, résultats (délai en gratuit), classements saison en cours',
    limitations: 'Pas de statistiques détaillées, pas de compositions ni de cotes en version gratuite',
    active: Boolean(process.env['FOOTBALL_DATA_API_KEY']),
  },
  {
    id: 'api_football',
    name: 'API-Football (API-Sports Free Tier)',
    cost: '0 $ / mois (Plans Pro à partir de ~19 $/mois)',
    quota: '100 requêtes / jour (réinitialisation à 00:00 UTC)',
    coverage: 'Toutes compétitions majeures + coupes',
    dataAvailable: 'Calendriers, scores, stats, compositions, blessures, cotes',
    limitations: 'Quota gratuit strict de 100 appels/jour insuffisant sans mise en cache stricte',
    active: Boolean(process.env['API_FOOTBALL_KEY']),
  },
  {
    id: 'sportmonks',
    name: 'Sportmonks Football API',
    cost: 'Gratuit limité à 2 ligues (Starter dès 29 €/mois pour 5 ligues)',
    quota: '2 000 appels / entité / heure en offre payante',
    coverage: 'Plan gratuit limité à Superliga danoise et Premiership écossaise',
    dataAvailable: 'xG, cotes et prédictions uniquement en options payantes',
    limitations: 'Inadapté au budget initial 0 € pour les 27 compétitions',
    active: false,
  },
];

let isSyncRunning = false;
let isLiveSyncRunning = false;
let lastLiveSyncAt: string | null = null;
let lastLiveUpdatedMatches = 0;
let lastLiveCheckedCompetitions = 0;

export function getLivePulseStatus() {
  return {
    isSyncRunning,
    isLiveSyncRunning,
    lastLiveSyncAt,
    lastLiveUpdatedMatches,
    lastLiveCheckedCompetitions,
    intervalSeconds: 60,
    oddsApi: getOddsApiTelemetry(),
  };
}

export interface RecentMatchSnapshot {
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

function formatDateYMD(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

function americanToDecimalOdd(raw: unknown): number | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const cleaned = String(raw).replace('+', '').trim().toUpperCase();
  if (!cleaned) return null;
  if (cleaned === 'EVEN' || cleaned === 'EV' || cleaned === 'PK') return 2.0;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed === 0) return null;
  // Already decimal (e.g. "1.85" or "2.40")
  if (typeof raw === 'string' && raw.includes('.') && parsed > 1.0 && parsed < 90) {
    return Number(parsed.toFixed(2));
  }
  if (parsed > 0) {
    return Number((1 + parsed / 100).toFixed(2));
  }
  return Number((1 + 100 / Math.abs(parsed)).toFixed(2));
}

interface VerifiedOddsExtract {
  oddsHome: number | null;
  oddsDraw: number | null;
  oddsAway: number | null;
  oddsOver25: number | null;
  oddsUnder25: number | null;
  spreadLine: number | null;
  oddsProvider: string | null;
  hasNon25OuLine: boolean;
}

function extractVerifiedOddsFromBlock(
  block: any,
  homeEspnId?: string,
  awayEspnId?: string
): VerifiedOddsExtract {
  if (!block || typeof block !== 'object') {
    return {
      oddsHome: null,
      oddsDraw: null,
      oddsAway: null,
      oddsOver25: null,
      oddsUnder25: null,
      spreadLine: null,
      oddsProvider: null,
      hasNon25OuLine: false,
    };
  }

  let rawHome = block.moneyline?.home?.close?.odds ?? block.homeTeamOdds?.moneyLine;
  let rawAway = block.moneyline?.away?.close?.odds ?? block.awayTeamOdds?.moneyLine;
  const hTeamId = block.homeTeamOdds?.team?.id ? String(block.homeTeamOdds.team.id) : null;
  const aTeamId = block.awayTeamOdds?.team?.id ? String(block.awayTeamOdds.team.id) : null;

  // Verify Home/Away alignment against ESPN team IDs so quotes never swap
  if (homeEspnId && awayEspnId && hTeamId && aTeamId) {
    if (hTeamId === awayEspnId && aTeamId === homeEspnId) {
      const tmp = rawHome;
      rawHome = rawAway;
      rawAway = tmp;
    }
  }

  const oddsHome = americanToDecimalOdd(rawHome);
  const oddsDraw = americanToDecimalOdd(
    block.moneyline?.draw?.close?.odds ?? block.drawOdds?.moneyLine
  );
  const oddsAway = americanToDecimalOdd(rawAway);

  const ouLine = Number(block.overUnder);
  const closeLineStr = String(block.total?.over?.close?.line || '').toLowerCase().trim();
  const isStrict25 = ouLine === 2.5 || closeLineStr === 'o2.5' || closeLineStr === '2.5';
  const hasNon25OuLine = Number.isFinite(ouLine) && ouLine > 0 && !isStrict25;

  const oddsOver25 = isStrict25
    ? americanToDecimalOdd(block.total?.over?.close?.odds ?? block.overOdds)
    : null;
  const oddsUnder25 = isStrict25
    ? americanToDecimalOdd(block.total?.under?.close?.odds ?? block.underOdds)
    : null;

  const spreadLine = Number.isFinite(Number(block.spread)) ? Number(block.spread) : null;
  const oddsProvider =
    (oddsHome || oddsOver25) && block.provider?.name ? String(block.provider.name) : null;

  return {
    oddsHome,
    oddsDraw,
    oddsAway,
    oddsOver25,
    oddsUnder25,
    spreadLine,
    oddsProvider,
    hasNon25OuLine,
  };
}

function mapFormChars(rawForm: string | undefined): string {
  if (!rawForm) return '';
  return rawForm
    .toUpperCase()
    .split('')
    .map((ch) => (ch === 'W' ? 'V' : ch === 'D' ? 'N' : ch === 'L' ? 'D' : ch))
    .filter((ch) => ch === 'V' || ch === 'N' || ch === 'D')
    .slice(-5)
    .join('');
}

async function fetchJsonWithRetry(url: string, retries = 1): Promise<any> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      const res = await fetch(url, {
        cache: 'no-store',
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'Cache-Control': 'no-cache',
          'User-Agent': 'KOVIX07/2.0',
        },
      });
      clearTimeout(timer);

      if (res.ok) {
        return await res.json();
      }
      if (res.status === 429 || res.status >= 500) {
        lastError = new Error(`HTTP ${res.status} on ${url}`);
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
          continue;
        }
        throw lastError;
      }
      throw new Error(`HTTP ${res.status} on ${url}`);
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('HTTP 4') && !msg.startsWith('HTTP 429')) {
        throw err;
      }
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

function extractTeamLogoUrl(teamObj: any): string | null {
  const raw =
    (typeof teamObj?.logos?.[0]?.href === 'string' && teamObj.logos[0].href.trim()) ||
    (typeof teamObj?.logo === 'string' && teamObj.logo.trim()) ||
    null;
  if (raw && raw.startsWith('https://')) {
    return raw;
  }
  const numericId = String(teamObj?.id || '').trim();
  if (/^\d+$/.test(numericId)) {
    return `https://a.espncdn.com/i/teamlogos/soccer/500/${numericId}.png`;
  }
  return null;
}

async function upsertTeam(
  externalCode: string,
  competitionId: number,
  name: string,
  shortName: string,
  code: string,
  logoUrl: string | null,
  teamCache: Map<string, number>
): Promise<number> {
  const cached = teamCache.get(externalCode);
  if (cached) {
    if (logoUrl) {
      await db.update(teams).set({ logoUrl }).where(eq(teams.id, cached));
    }
    return cached;
  }

  const existing = await db
    .select({ id: teams.id, logoUrl: teams.logoUrl })
    .from(teams)
    .where(eq(teams.externalCode, externalCode))
    .limit(1);

  if (existing.length > 0) {
    await db
      .update(teams)
      .set({
        name,
        shortName,
        code,
        competitionId,
        ...(logoUrl ? { logoUrl } : {}),
      })
      .where(eq(teams.id, existing[0].id));
    teamCache.set(externalCode, existing[0].id);
    return existing[0].id;
  }

  const inserted = await db
    .insert(teams)
    .values({ externalCode, competitionId, name, shortName, code, logoUrl })
    .onConflictDoNothing()
    .returning({ id: teams.id });

  if (inserted.length > 0) {
    teamCache.set(externalCode, inserted[0].id);
    return inserted[0].id;
  }

  const retry = await db
    .select({ id: teams.id })
    .from(teams)
    .where(eq(teams.externalCode, externalCode))
    .limit(1);
  if (retry.length > 0) {
    teamCache.set(externalCode, retry[0].id);
    return retry[0].id;
  }
  throw new Error(`Unable to upsert team ${externalCode}`);
}

function parseMinute(clockStr: string | undefined, state: string): number | null {
  if (state !== 'in' || !clockStr) return null;
  const num = parseInt(clockStr.replace(/[^0-9]/g, ''), 10);
  return Number.isFinite(num) ? num : null;
}

function resolveEspnMatchStatus(statusType: any): 'live' | 'finished' | 'upcoming' {
  const rawState = String(statusType?.state || 'pre').toLowerCase();
  if (rawState === 'in') return 'live';
  if (rawState === 'post' || statusType?.completed === true) return 'finished';
  const statusName = String(statusType?.name || '').toUpperCase();
  if (
    statusName.includes('FULL_TIME') ||
    statusName.includes('FINAL') ||
    statusName.includes('ENDED')
  ) {
    return 'finished';
  }
  return 'upcoming';
}

function parseMatchKickoffMs(matchDate: string, kickoffTime: string | null): number {
  const cleanDate = String(matchDate || '').slice(0, 10);
  const cleanTime = /^\d{2}:\d{2}/.test(String(kickoffTime || ''))
    ? String(kickoffTime).slice(0, 5)
    : '23:59';
  const parsed = Date.parse(`${cleanDate}T${cleanTime}:00Z`);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function extractHalfTimeScore(
  homeComp: any,
  awayComp: any,
  status: 'live' | 'finished' | 'upcoming',
  period?: number
): string | null {
  const hHt = homeComp?.linescores?.[0]?.value ?? homeComp?.linescores?.[0]?.displayValue;
  const aHt = awayComp?.linescores?.[0]?.value ?? awayComp?.linescores?.[0]?.displayValue;
  if (
    (status === 'finished' || (status === 'live' && (period ?? 0) >= 2)) &&
    hHt !== undefined &&
    hHt !== null &&
    hHt !== '' &&
    aHt !== undefined &&
    aHt !== null &&
    aHt !== '' &&
    Number.isFinite(Number(hHt)) &&
    Number.isFinite(Number(aHt))
  ) {
    return `${Number(hHt)}-${Number(aHt)}`;
  }
  return null;
}

function parseLastFiveEvents(block: any): RecentMatchSnapshot[] {
  const teamId = String(block?.team?.id || '');
  const evs = Array.isArray(block?.events) ? block.events : [];
  const parsed: RecentMatchSnapshot[] = [];

  for (const e of evs.slice(0, 5)) {
    const hScore = Number(e.homeTeamScore);
    const aScore = Number(e.awayTeamScore);
    if (!Number.isFinite(hScore) || !Number.isFinite(aScore)) continue;
    const isHome = teamId ? String(e.homeTeamId) === teamId : e.atVs === 'vs';
    const goalsFor = isHome ? hScore : aScore;
    const goalsAgainst = isHome ? aScore : hScore;
    const result: 'V' | 'N' | 'D' = goalsFor > goalsAgainst ? 'V' : goalsFor === goalsAgainst ? 'N' : 'D';

    parsed.push({
      id: String(e.id || ''),
      date: String(e.gameDate || '').slice(0, 10),
      opponent: String(e.opponent?.displayName || 'Adversaire'),
      opponentLogo: typeof e.opponentLogo === 'string' ? e.opponentLogo : null,
      isHome,
      goalsFor,
      goalsAgainst,
      score: `${goalsFor}-${goalsAgainst}`,
      result,
      competition: String(e.leagueAbbreviation || e.leagueName || ''),
    });
  }
  return parsed;
}

function summarizeRecentMatches(list: RecentMatchSnapshot[]) {
  let wins = 0;
  let draws = 0;
  let losses = 0;
  let goalsFor = 0;
  let goalsAgainst = 0;
  // ESPN returns newest first; formString stores oldest -> newest so slice(-1) is latest
  const ordered = [...list].reverse();
  const formChars: string[] = [];
  for (const g of ordered) {
    if (g.result === 'V') wins++;
    else if (g.result === 'N') draws++;
    else losses++;
    goalsFor += g.goalsFor;
    goalsAgainst += g.goalsAgainst;
    formChars.push(g.result);
  }
  return {
    windowSize: ordered.length,
    wins,
    draws,
    losses,
    goalsFor,
    goalsAgainst,
    formString: formChars.join(''),
  };
}

interface SummaryQueueItem {
  slug: string;
  eventId: string;
  matchDbId: number;
  competitionId: number;
  homeTeamId: number;
  awayTeamId: number;
  homeEspnId: string;
  awayEspnId: string;
  status?: string;
  matchDate?: string;
}

interface TeamBoxSample {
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
}

interface EspnTeamBundle {
  standingSummary: string | null;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  squad: string[];
  injuries: { team: string; player: string; reason: string }[];
}

function getBoxStatVal(arr: any[], names: string[], asPercentRatio = false): number | null {
  const found = arr.find((s: any) => names.includes(String(s.name || '').toLowerCase()));
  if (!found) return null;
  const n = parseFloat(String(found.displayValue ?? found.value ?? '').replace('%', ''));
  if (!Number.isFinite(n)) return null;
  if (asPercentRatio && n > 0 && n <= 1) return Math.round(n * 100);
  return Math.round(n);
}

function parseBoxTeamStats(statsArr: any[]): TeamBoxSample {
  return {
    possession: getBoxStatVal(statsArr, ['possessionpct', 'possession']),
    shots: getBoxStatVal(statsArr, ['totalshots', 'shots']),
    shotsOnTarget: getBoxStatVal(statsArr, ['shotsontarget', 'ontarget']),
    corners: getBoxStatVal(statsArr, ['woncorners', 'corners']),
    fouls: getBoxStatVal(statsArr, ['foulscommitted', 'fouls']),
    yellowCards: getBoxStatVal(statsArr, ['yellowcards']),
    redCards: getBoxStatVal(statsArr, ['redcards']),
    saves: getBoxStatVal(statsArr, ['saves']),
    passes: getBoxStatVal(statsArr, ['totalpasses']),
    passAccuracy: getBoxStatVal(statsArr, ['passpct'], true),
  };
}

async function fetchEspnTeamBundle(
  espnId: string,
  teamNameFallback: string,
  cache: Map<string, Promise<EspnTeamBundle | null>>
): Promise<EspnTeamBundle | null> {
  if (!espnId) return null;
  const existing = cache.get(espnId);
  if (existing) return existing;

  const promise = (async (): Promise<EspnTeamBundle | null> => {
    try {
      const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/${espnId}?enable=roster,stats`;
      const data = await fetchJsonWithRetry(url, 0);
      const t = data?.team;
      if (!t) return null;

      const statArr = Array.isArray(t.record?.items?.[0]?.stats) ? t.record.items[0].stats : [];
      const statVal = (name: string) => {
        const s = statArr.find((x: any) => x.name === name);
        return s && Number.isFinite(Number(s.value)) ? Number(s.value) : 0;
      };

      const athletes = Array.isArray(t.athletes) ? t.athletes : [];
      const activeAthletes = athletes.filter((a: any) => a?.active !== false);
      const squad = activeAthletes.slice(0, 14).map((a: any) => {
        const jersey = a.jersey ? `#${a.jersey} ` : '';
        const pos = a.position?.abbreviation ? ` (${a.position.abbreviation})` : '';
        return `${jersey}${a.displayName || a.shortName || 'Joueur'}${pos}`.trim();
      });

      const injuries: { team: string; player: string; reason: string }[] = [];
      for (const a of athletes) {
        if (Array.isArray(a?.injuries) && a.injuries.length > 0) {
          const inj = a.injuries[0];
          const reason =
            inj?.details?.detail ||
            inj?.shortComment ||
            inj?.status ||
            'Blessure / Indisponible';
          injuries.push({
            team: t.displayName || teamNameFallback,
            player: a.displayName || a.shortName || 'Joueur',
            reason: String(reason),
          });
        }
      }

      return {
        standingSummary: typeof t.standingSummary === 'string' && t.standingSummary.trim() ? t.standingSummary.trim() : null,
        played: statVal('gamesPlayed'),
        won: statVal('wins'),
        drawn: statVal('ties'),
        lost: statVal('losses'),
        goalsFor: statVal('pointsFor'),
        goalsAgainst: statVal('pointsAgainst'),
        squad,
        injuries,
      };
    } catch {
      return null;
    }
  })();

  cache.set(espnId, promise);
  return promise;
}

async function fetchTeamSampleFromRecentEvent(
  eventId: string,
  teamEspnId: string,
  recentBoxCache: Map<string, Promise<any>>
): Promise<TeamBoxSample | null> {
  if (!eventId || !teamEspnId) return null;
  try {
    let p = recentBoxCache.get(eventId);
    if (!p) {
      const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary?event=${eventId}`;
      p = fetchJsonWithRetry(url, 0).catch(() => null);
      recentBoxCache.set(eventId, p);
    }
    const sum = await p;
    const boxTeams = sum?.boxscore?.teams;
    if (!Array.isArray(boxTeams) || boxTeams.length === 0) return null;
    const matching = boxTeams.find((b: any) => String(b?.team?.id || '') === teamEspnId);
    if (!matching || !Array.isArray(matching.statistics) || matching.statistics.length === 0) return null;
    const parsed = parseBoxTeamStats(matching.statistics);
    if (parsed.possession === null && parsed.shots === null) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function enrichMatchSummary(
  item: SummaryQueueItem,
  now: Date,
  teamBundleCache?: Map<string, Promise<EspnTeamBundle | null>>,
  recentBoxCache?: Map<string, Promise<any>>,
  teamsWithDbStats?: Set<number>
) {
  try {
    const summaryUrl = `https://site.api.espn.com/apis/site/v2/sports/soccer/${item.slug}/summary?event=${item.eventId}`;
    const summary = await fetchJsonWithRetry(summaryUrl, 0);

    const boxTeams = summary?.boxscore?.teams;
    let possessionHome: number | null = null;
    let possessionAway: number | null = null;
    let shotsHome: number | null = null;
    let shotsAway: number | null = null;
    let shotsOnTargetHome: number | null = null;
    let shotsOnTargetAway: number | null = null;
    let cornersHome: number | null = null;
    let cornersAway: number | null = null;
    let foulsHome: number | null = null;
    let foulsAway: number | null = null;
    let yellowCardsHome: number | null = null;
    let yellowCardsAway: number | null = null;
    let redCardsHome: number | null = null;
    let redCardsAway: number | null = null;
    let savesHome: number | null = null;
    let savesAway: number | null = null;
    let passesHome: number | null = null;
    let passesAway: number | null = null;
    let passAccuracyHome: number | null = null;
    let passAccuracyAway: number | null = null;

    if (Array.isArray(boxTeams) && boxTeams.length >= 2) {
      const homeStats = boxTeams.find((t: any) => t.homeAway === 'home')?.statistics || boxTeams[0]?.statistics || [];
      const awayStats = boxTeams.find((t: any) => t.homeAway === 'away')?.statistics || boxTeams[1]?.statistics || [];

      const getStatVal = (arr: any[], names: string[], asPercentRatio = false) => {
        const found = arr.find((s: any) => names.includes(String(s.name || '').toLowerCase()));
        if (!found) return null;
        const n = parseFloat(String(found.displayValue ?? found.value ?? '').replace('%', ''));
        if (!Number.isFinite(n)) return null;
        if (asPercentRatio && n > 0 && n <= 1) return Math.round(n * 100);
        return Math.round(n);
      };

      possessionHome = getStatVal(homeStats, ['possessionpct', 'possession']);
      possessionAway = getStatVal(awayStats, ['possessionpct', 'possession']);
      shotsHome = getStatVal(homeStats, ['totalshots', 'shots']);
      shotsAway = getStatVal(awayStats, ['totalshots', 'shots']);
      shotsOnTargetHome = getStatVal(homeStats, ['shotsontarget', 'ontarget']);
      shotsOnTargetAway = getStatVal(awayStats, ['shotsontarget', 'ontarget']);
      cornersHome = getStatVal(homeStats, ['woncorners', 'corners']);
      cornersAway = getStatVal(awayStats, ['woncorners', 'corners']);
      foulsHome = getStatVal(homeStats, ['foulscommitted', 'fouls']);
      foulsAway = getStatVal(awayStats, ['foulscommitted', 'fouls']);
      yellowCardsHome = getStatVal(homeStats, ['yellowcards']);
      yellowCardsAway = getStatVal(awayStats, ['yellowcards']);
      redCardsHome = getStatVal(homeStats, ['redcards']);
      redCardsAway = getStatVal(awayStats, ['redcards']);
      savesHome = getStatVal(homeStats, ['saves']);
      savesAway = getStatVal(awayStats, ['saves']);
      passesHome = getStatVal(homeStats, ['totalpasses']);
      passesAway = getStatVal(awayStats, ['totalpasses']);
      passAccuracyHome = getStatVal(homeStats, ['passpct'], true);
      passAccuracyAway = getStatVal(awayStats, ['passpct'], true);
    }

    // Parse lastFiveGames for both teams (huge upgrade for goal/form telemetry!)
    let homeRecentMatchesJson: RecentMatchSnapshot[] | null = null;
    let awayRecentMatchesJson: RecentMatchSnapshot[] | null = null;
    if (Array.isArray(summary?.lastFiveGames) && summary.lastFiveGames.length > 0) {
      const homeBlock = summary.lastFiveGames.find(
        (b: any) => String(b?.team?.id) === item.homeEspnId
      ) || summary.lastFiveGames[0];
      const awayBlock = summary.lastFiveGames.find(
        (b: any) => String(b?.team?.id) === item.awayEspnId
      ) || summary.lastFiveGames[1];

      if (homeBlock) {
        const parsedHome = parseLastFiveEvents(homeBlock);
        if (parsedHome.length > 0) {
          homeRecentMatchesJson = parsedHome;
          const sumHome = summarizeRecentMatches(parsedHome);
          await db
            .insert(teamForm)
            .values({
              teamId: item.homeTeamId,
              competitionId: item.competitionId,
              windowSize: sumHome.windowSize,
              wins: sumHome.wins,
              draws: sumHome.draws,
              losses: sumHome.losses,
              goalsFor: sumHome.goalsFor,
              goalsAgainst: sumHome.goalsAgainst,
              formString: sumHome.formString,
              updatedAt: now,
            })
            .onConflictDoUpdate({
              target: [teamForm.teamId, teamForm.competitionId],
              set: {
                windowSize: sumHome.windowSize,
                wins: sumHome.wins,
                draws: sumHome.draws,
                losses: sumHome.losses,
                goalsFor: sumHome.goalsFor,
                goalsAgainst: sumHome.goalsAgainst,
                formString: sumHome.formString,
                updatedAt: now,
              },
            });
        }
      }

      if (awayBlock && awayBlock !== homeBlock) {
        const parsedAway = parseLastFiveEvents(awayBlock);
        if (parsedAway.length > 0) {
          awayRecentMatchesJson = parsedAway;
          const sumAway = summarizeRecentMatches(parsedAway);
          await db
            .insert(teamForm)
            .values({
              teamId: item.awayTeamId,
              competitionId: item.competitionId,
              windowSize: sumAway.windowSize,
              wins: sumAway.wins,
              draws: sumAway.draws,
              losses: sumAway.losses,
              goalsFor: sumAway.goalsFor,
              goalsAgainst: sumAway.goalsAgainst,
              formString: sumAway.formString,
              updatedAt: now,
            })
            .onConflictDoUpdate({
              target: [teamForm.teamId, teamForm.competitionId],
              set: {
                windowSize: sumAway.windowSize,
                wins: sumAway.wins,
                draws: sumAway.draws,
                losses: sumAway.losses,
                goalsFor: sumAway.goalsFor,
                goalsAgainst: sumAway.goalsAgainst,
                formString: sumAway.formString,
                updatedAt: now,
              },
            });
        }
      }
    }

    // Parse verified Over/Under 2.5, Spread & 1X2 odds from pickcenter / odds + ESPN Core fallback
    const picks: any[] = [
      ...(Array.isArray(summary?.pickcenter) ? summary.pickcenter : []),
      ...(Array.isArray(summary?.odds) ? summary.odds : []),
    ];

    let oddsOver25: number | null = null;
    let oddsUnder25: number | null = null;
    let spreadLine: number | null = null;
    let pOddsHome: number | null = null;
    let pOddsDraw: number | null = null;
    let pOddsAway: number | null = null;
    let provName: string | null = null;
    let sawNon25OuLine = false;

    const absorbPick = (pick: any) => {
      const ext = extractVerifiedOddsFromBlock(pick, item.homeEspnId, item.awayEspnId);
      if (!oddsOver25 && ext.oddsOver25) oddsOver25 = ext.oddsOver25;
      if (!oddsUnder25 && ext.oddsUnder25) oddsUnder25 = ext.oddsUnder25;
      if (ext.hasNon25OuLine) sawNon25OuLine = true;
      if (spreadLine === null && ext.spreadLine !== null) spreadLine = ext.spreadLine;
      if (!pOddsHome && ext.oddsHome) pOddsHome = ext.oddsHome;
      if (!pOddsDraw && ext.oddsDraw) pOddsDraw = ext.oddsDraw;
      if (!pOddsAway && ext.oddsAway) pOddsAway = ext.oddsAway;
      if (!provName && ext.oddsProvider) provName = ext.oddsProvider;
    };

    for (const pick of picks) {
      absorbPick(pick);
    }

    // Multi-bookmaker ESPN Core Odds fallback when 1X2 or strict 2.5 O/U wasn't found in summary
    if ((!pOddsHome || !oddsOver25) && item.status !== 'finished') {
      try {
        const coreOddsUrl = `https://sports.core.api.espn.com/v2/sports/soccer/leagues/${item.slug}/events/${item.eventId}/competitions/${item.eventId}/odds`;
        const coreOdds = await fetchJsonWithRetry(coreOddsUrl, 0);
        if (Array.isArray(coreOdds?.items)) {
          for (const coreItem of coreOdds.items) {
            absorbPick(coreItem);
          }
        }
      } catch {
        // Core odds optional per event
      }
    }

    const shouldClearNon25Ou = sawNon25OuLine && !oddsOver25 && !oddsUnder25;
    if (oddsOver25 || oddsUnder25 || spreadLine !== null || pOddsHome || shouldClearNon25Ou) {
      const [currentRow] = await db
        .select({
          oddsProvider: matches.oddsProvider,
          oddsHome: matches.oddsHome,
          oddsOver25: matches.oddsOver25,
        })
        .from(matches)
        .where(eq(matches.id, item.matchDbId))
        .limit(1);
      const hasSpecializedOdds = Boolean(currentRow?.oddsProvider?.includes('(The Odds API)'));

      if (!hasSpecializedOdds) {
        await db
          .update(matches)
          .set({
            ...(oddsOver25 ? { oddsOver25 } : shouldClearNon25Ou ? { oddsOver25: null } : {}),
            ...(oddsUnder25 ? { oddsUnder25 } : shouldClearNon25Ou ? { oddsUnder25: null } : {}),
            ...(spreadLine !== null ? { spreadLine } : {}),
            ...(pOddsHome ? { oddsHome: pOddsHome } : {}),
            ...(pOddsDraw ? { oddsDraw: pOddsDraw } : {}),
            ...(pOddsAway ? { oddsAway: pOddsAway } : {}),
            ...(provName ? { oddsProvider: provName } : {}),
          })
          .where(eq(matches.id, item.matchDbId));
      } else {
        // Preserve sharp bookmaker quotes from The Odds API; only fill missing fields
        const fill: Partial<typeof matches.$inferInsert> = {};
        if (!currentRow?.oddsHome && pOddsHome) {
          fill.oddsHome = pOddsHome;
          if (pOddsDraw) fill.oddsDraw = pOddsDraw;
          if (pOddsAway) fill.oddsAway = pOddsAway;
        }
        if (!currentRow?.oddsOver25 && oddsOver25) {
          fill.oddsOver25 = oddsOver25;
          if (oddsUnder25) fill.oddsUnder25 = oddsUnder25;
        }
        if (Object.keys(fill).length > 0) {
          await db.update(matches).set(fill).where(eq(matches.id, item.matchDbId));
        }
      }
    }

    let lineupsJson: { home: string[]; away: string[]; isOfficial?: boolean } | null = null;
    if (Array.isArray(summary?.rosters) && summary.rosters.length >= 2) {
      const homeRoster = summary.rosters.find((r: any) => r.homeAway === 'home')?.roster || [];
      const awayRoster = summary.rosters.find((r: any) => r.homeAway === 'away')?.roster || [];
      const homeStarters = homeRoster
        .filter((p: any) => p.starter)
        .map((p: any) => p.athlete?.displayName)
        .filter(Boolean);
      const awayStarters = awayRoster
        .filter((p: any) => p.starter)
        .map((p: any) => p.athlete?.displayName)
        .filter(Boolean);
      if (homeStarters.length > 0 && awayStarters.length > 0) {
        lineupsJson = { home: homeStarters, away: awayStarters, isOfficial: true };
      }
    }

    let absencesJson: { team: string; player: string; reason: string }[] | null = null;
    if (Array.isArray(summary?.injuries) && summary.injuries.length > 0) {
      const parsedInj: { team: string; player: string; reason: string }[] = [];
      for (const teamBlock of summary.injuries) {
        const teamName = String(teamBlock?.team?.displayName || 'Équipe');
        const list = Array.isArray(teamBlock?.injuries) ? teamBlock.injuries : [];
        for (const inj of list) {
          const player = inj?.athlete?.displayName || inj?.athlete?.shortName;
          if (!player) continue;
          const reason = inj?.details?.detail || inj?.shortComment || inj?.status || 'Blessure / Absent';
          parsedInj.push({ team: teamName, player: String(player), reason: String(reason) });
        }
      }
      if (parsedInj.length > 0) absencesJson = parsedInj;
    }

    // Fetch real club squads, standing summaries, and recent boxscores for upcoming matches when needed
    let homeRecordStr: string | null = null;
    let awayRecordStr: string | null = null;
    if (teamBundleCache && (item.status === 'upcoming' || !lineupsJson)) {
      const [hBundle, aBundle] = await Promise.all([
        fetchEspnTeamBundle(item.homeEspnId, 'Domicile', teamBundleCache),
        fetchEspnTeamBundle(item.awayEspnId, 'Extérieur', teamBundleCache),
      ]);

      if (!lineupsJson && (hBundle?.squad.length || aBundle?.squad.length)) {
        lineupsJson = {
          home: hBundle?.squad ?? [],
          away: aBundle?.squad ?? [],
          isOfficial: false,
        };
      }
      if (!absencesJson) {
        const combinedInj = [...(hBundle?.injuries ?? []), ...(aBundle?.injuries ?? [])];
        if (combinedInj.length > 0) absencesJson = combinedInj;
      }

      // Seed real rolling sample telemetry from last finished match when team has no finished boxscore in DB yet
      let hRecentBox: TeamBoxSample | null = null;
      let aRecentBox: TeamBoxSample | null = null;
      if (recentBoxCache && possessionHome === null) {
        const needHomeBox = !teamsWithDbStats || !teamsWithDbStats.has(item.homeTeamId);
        const needAwayBox = !teamsWithDbStats || !teamsWithDbStats.has(item.awayTeamId);
        const hRecentId = homeRecentMatchesJson?.[0]?.id;
        const aRecentId = awayRecentMatchesJson?.[0]?.id;
        [hRecentBox, aRecentBox] = await Promise.all([
          needHomeBox && hRecentId
            ? fetchTeamSampleFromRecentEvent(hRecentId, item.homeEspnId, recentBoxCache)
            : Promise.resolve(null),
          needAwayBox && aRecentId
            ? fetchTeamSampleFromRecentEvent(aRecentId, item.awayEspnId, recentBoxCache)
            : Promise.resolve(null),
        ]);
      }

      if (hBundle || hRecentBox) {
        homeRecordStr = JSON.stringify({
          standingSummary: hBundle?.standingSummary ?? null,
          played: hBundle?.played ?? 0,
          won: hBundle?.won ?? 0,
          drawn: hBundle?.drawn ?? 0,
          lost: hBundle?.lost ?? 0,
          goalsFor: hBundle?.goalsFor ?? 0,
          goalsAgainst: hBundle?.goalsAgainst ?? 0,
          recentBox: hRecentBox,
        });
      }
      if (aBundle || aRecentBox) {
        awayRecordStr = JSON.stringify({
          standingSummary: aBundle?.standingSummary ?? null,
          played: aBundle?.played ?? 0,
          won: aBundle?.won ?? 0,
          drawn: aBundle?.drawn ?? 0,
          lost: aBundle?.lost ?? 0,
          goalsFor: aBundle?.goalsFor ?? 0,
          goalsAgainst: aBundle?.goalsAgainst ?? 0,
          recentBox: aRecentBox,
        });
      }
    }

    let h2hJson: { date: string; home: string; away: string; score: string }[] | null = null;
    if (Array.isArray(summary?.headToHeadGames) && summary.headToHeadGames.length > 0) {
      h2hJson = summary.headToHeadGames.slice(0, 5).map((g: any) => ({
        date: String(g.gameDate || '').slice(0, 10),
        home: String(g.homeTeam?.displayName || ''),
        away: String(g.awayTeam?.displayName || ''),
        score: `${g.homeScore ?? '?'} - ${g.awayScore ?? '?'}`,
      }));
    } else if (Array.isArray(summary?.seasonseries?.[0]?.events) && summary.seasonseries[0].events.length > 0) {
      const evList = summary.seasonseries[0].events.filter((e: any) => e?.status === 'post' || e?.statusType?.completed);
      if (evList.length > 0) {
        h2hJson = evList.slice(0, 5).map((e: any) => {
          const comps = Array.isArray(e.competitors) ? e.competitors : [];
          const hc = comps.find((c: any) => c.homeAway === 'home') || comps[0];
          const ac = comps.find((c: any) => c.homeAway === 'away') || comps[1];
          return {
            date: String(e.date || '').slice(0, 10),
            home: String(hc?.team?.displayName || hc?.team?.shortDisplayName || 'Domicile'),
            away: String(ac?.team?.displayName || ac?.team?.shortDisplayName || 'Extérieur'),
            score: `${hc?.score ?? '?'} - ${ac?.score ?? '?'}`,
          };
        });
      }
    }

    await db
      .insert(matchStatistics)
      .values({
        matchId: item.matchDbId,
        possessionHome,
        possessionAway,
        shotsHome,
        shotsAway,
        shotsOnTargetHome,
        shotsOnTargetAway,
        cornersHome,
        cornersAway,
        foulsHome,
        foulsAway,
        yellowCardsHome,
        yellowCardsAway,
        redCardsHome,
        redCardsAway,
        savesHome,
        savesAway,
        passesHome,
        passesAway,
        passAccuracyHome,
        passAccuracyAway,
        homeRecord: homeRecordStr,
        awayRecord: awayRecordStr,
        homeRecentMatchesJson,
        awayRecentMatchesJson,
        xgHome: null,
        xgAway: null,
        xgaHome: null,
        xgaAway: null,
        lineupsJson,
        absencesJson,
        h2hJson,
        dataSource: 'espn_public',
        lastSyncedAt: now,
      })
      .onConflictDoUpdate({
        target: matchStatistics.matchId,
        set: {
          ...(possessionHome !== null ? { possessionHome, possessionAway } : {}),
          ...(shotsHome !== null ? { shotsHome, shotsAway } : {}),
          ...(shotsOnTargetHome !== null ? { shotsOnTargetHome, shotsOnTargetAway } : {}),
          ...(cornersHome !== null ? { cornersHome, cornersAway } : {}),
          ...(foulsHome !== null ? { foulsHome, foulsAway } : {}),
          ...(yellowCardsHome !== null ? { yellowCardsHome, yellowCardsAway } : {}),
          ...(redCardsHome !== null ? { redCardsHome, redCardsAway } : {}),
          ...(savesHome !== null ? { savesHome, savesAway } : {}),
          ...(passesHome !== null ? { passesHome, passesAway } : {}),
          ...(passAccuracyHome !== null ? { passAccuracyHome, passAccuracyAway } : {}),
          ...(homeRecordStr ? { homeRecord: homeRecordStr } : {}),
          ...(awayRecordStr ? { awayRecord: awayRecordStr } : {}),
          ...(homeRecentMatchesJson ? { homeRecentMatchesJson } : {}),
          ...(awayRecentMatchesJson ? { awayRecentMatchesJson } : {}),
          ...(lineupsJson ? { lineupsJson } : {}),
          ...(absencesJson ? { absencesJson } : {}),
          ...(h2hJson ? { h2hJson } : {}),
          dataSource: 'espn_public',
          lastSyncedAt: now,
        },
      });
  } catch {
    // Non-fatal: summary enrichment is optional per match
  }
}

async function runInBatches<T>(items: T[], batchSize: number, fn: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += batchSize) {
    const slice = items.slice(i, i + batchSize);
    await Promise.allSettled(slice.map(fn));
  }
}

export async function runFootballSync(triggerType: 'auto' | 'manual' = 'auto') {
  if (isSyncRunning) {
    return { skipped: true, reason: 'Une synchronisation est déjà en cours.' };
  }
  isSyncRunning = true;

  const startedAt = new Date();
  const errors: string[] = [];
  let matchesUpserted = 0;
  let standingsUpserted = 0;
  let competitionsProcessed = 0;
  const teamCache = new Map<string, number>();

  const [runRow] = await db
    .insert(syncRuns)
    .values({
      providerName: 'espn_public',
      triggerType,
      status: 'running',
      quotaNote: '27 compétitions majeures — flux public 0 €/mois enrichi',
      startedAt,
    })
    .returning({ id: syncRuns.id });

  try {
    const now = new Date();
    const cutoff7dYMD = getFinishedMatchCutoffYMD(FINISHED_MATCH_RETENTION_DAYS);
    const minus3d = formatDateYMD(new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000));
    const minus2d = formatDateYMD(new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000));
    const minus1d = formatDateYMD(new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000));
    const todayCompact = formatDateYMD(now);
    const plus3d = formatDateYMD(new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000));

    const existingProviders = await db
      .select({ externalRef: matches.externalRef, oddsProvider: matches.oddsProvider })
      .from(matches);
    const specializedOddsRefs = new Set(
      existingProviders
        .filter((r) => Boolean(r.oddsProvider?.includes('(The Odds API)')))
        .map((r) => r.externalRef)
    );

    const summaryQueue: SummaryQueueItem[] = [];

    const syncLeague = async (league: PriorityLeagueConfig) => {
      try {
        // 1. Upsert Competition
        const compExisting = await db
          .select({ id: competitions.id })
          .from(competitions)
          .where(eq(competitions.externalCode, league.externalCode))
          .limit(1);

        let competitionId: number;
        if (compExisting.length > 0) {
          competitionId = compExisting[0].id;
          await db
            .update(competitions)
            .set({
              name: league.name,
              country: league.country,
              category: league.category,
              priority: league.priority,
              season: league.season,
              isActive: true,
            })
            .where(eq(competitions.id, competitionId));
        } else {
          const [insertedComp] = await db
            .insert(competitions)
            .values({
              externalCode: league.externalCode,
              name: league.name,
              country: league.country,
              category: league.category,
              priority: league.priority,
              season: league.season,
              isActive: true,
            })
            .returning({ id: competitions.id });
          competitionId = insertedComp.id;
        }
        competitionsProcessed++;

        // 2. Fetch Scoreboards (active slate + last 3 days with zero blind spot + +3 days)
        try {
          const sbUrls = [
            `https://site.api.espn.com/apis/site/v2/sports/soccer/${league.espnSlug}/scoreboard`,
            `https://site.api.espn.com/apis/site/v2/sports/soccer/${league.espnSlug}/scoreboard?dates=${todayCompact}`,
            `https://site.api.espn.com/apis/site/v2/sports/soccer/${league.espnSlug}/scoreboard?dates=${minus1d}`,
            `https://site.api.espn.com/apis/site/v2/sports/soccer/${league.espnSlug}/scoreboard?dates=${minus2d}`,
            `https://site.api.espn.com/apis/site/v2/sports/soccer/${league.espnSlug}/scoreboard?dates=${minus3d}`,
            `https://site.api.espn.com/apis/site/v2/sports/soccer/${league.espnSlug}/scoreboard?dates=${plus3d}`,
          ];

          const sbSettled = await Promise.allSettled(sbUrls.map((u) => fetchJsonWithRetry(u, 1)));
          const eventById = new Map<string, any>();
          let anyScoreboardSucceeded = false;

          for (const res of sbSettled) {
            if (res.status === 'fulfilled') {
              anyScoreboardSucceeded = true;
              const list = Array.isArray(res.value?.events) ? res.value.events : [];
              for (const ev of list) {
                if (ev?.id) {
                  eventById.set(String(ev.id), ev);
                }
              }
            }
          }

          if (!anyScoreboardSucceeded) {
            throw new Error('Aucun endpoint scoreboard disponible');
          }

          for (const ev of eventById.values()) {
            const comp = ev.competitions?.[0];
            if (!comp || !Array.isArray(comp.competitors) || comp.competitors.length < 2) continue;

            const homeComp = comp.competitors.find((c: any) => c.homeAway === 'home') || comp.competitors[0];
            const awayComp = comp.competitors.find((c: any) => c.homeAway === 'away') || comp.competitors[1];
            if (!homeComp?.team || !awayComp?.team) continue;

            const homeEspnId = String(homeComp.team.id);
            const awayEspnId = String(awayComp.team.id);

            const homeTeamId = await upsertTeam(
              `espn:${homeEspnId}`,
              competitionId,
              homeComp.team.displayName || homeComp.team.name,
              homeComp.team.shortDisplayName || homeComp.team.abbreviation || 'HOM',
              (homeComp.team.abbreviation || 'HOM').slice(0, 4).toUpperCase(),
              extractTeamLogoUrl(homeComp.team),
              teamCache
            );

            const awayTeamId = await upsertTeam(
              `espn:${awayEspnId}`,
              competitionId,
              awayComp.team.displayName || awayComp.team.name,
              awayComp.team.shortDisplayName || awayComp.team.abbreviation || 'AWY',
              (awayComp.team.abbreviation || 'AWY').slice(0, 4).toUpperCase(),
              extractTeamLogoUrl(awayComp.team),
              teamCache
            );

            const homeForm = mapFormChars(homeComp.form);
            if (homeForm) {
              await db
                .insert(teamForm)
                .values({
                  teamId: homeTeamId,
                  competitionId,
                  windowSize: homeForm.length,
                  formString: homeForm,
                  updatedAt: now,
                })
                .onConflictDoUpdate({
                  target: [teamForm.teamId, teamForm.competitionId],
                  set: { windowSize: homeForm.length, formString: homeForm, updatedAt: now },
                });
            }

            const awayForm = mapFormChars(awayComp.form);
            if (awayForm) {
              await db
                .insert(teamForm)
                .values({
                  teamId: awayTeamId,
                  competitionId,
                  windowSize: awayForm.length,
                  formString: awayForm,
                  updatedAt: now,
                })
                .onConflictDoUpdate({
                  target: [teamForm.teamId, teamForm.competitionId],
                  set: { windowSize: awayForm.length, formString: awayForm, updatedAt: now },
                });
            }

            const rawState = ev.status?.type?.state || 'pre';
            const status = resolveEspnMatchStatus(ev.status?.type);
            const minute = parseMinute(ev.status?.displayClock, status === 'live' ? 'in' : rawState);
            const homeScore =
              status === 'upcoming' ? null : Number.isFinite(Number(homeComp.score)) ? Number(homeComp.score) : null;
            const awayScore =
              status === 'upcoming' ? null : Number.isFinite(Number(awayComp.score)) ? Number(awayComp.score) : null;
            const halfTimeScore = extractHalfTimeScore(homeComp, awayComp, status, ev.status?.period);

            const dt = new Date(ev.date);
            const matchDate = Number.isNaN(dt.getTime()) ? String(ev.date).slice(0, 10) : dt.toISOString().slice(0, 10);
            if (status === 'finished' && matchDate <= cutoff7dYMD) {
              continue;
            }
            const kickoffTime = Number.isNaN(dt.getTime())
              ? '00:00'
              : `${String(dt.getUTCHours()).padStart(2, '0')}:${String(dt.getUTCMinutes()).padStart(2, '0')}`;

            const firstOdd = Array.isArray(comp.odds) && comp.odds.length > 0 ? comp.odds[0] : null;
            const extOdds = extractVerifiedOddsFromBlock(firstOdd, homeEspnId, awayEspnId);
            const {
              oddsHome,
              oddsDraw,
              oddsAway,
              oddsOver25,
              oddsUnder25,
              spreadLine,
              oddsProvider,
              hasNon25OuLine,
            } = extOdds;
            const clearNon25 = hasNon25OuLine && !oddsOver25 && !oddsUnder25;

            const externalRef = `espn:${ev.id}`;
            const round = ev.season?.slug ? `${ev.season.slug}` : league.season;
            const venue = comp.venue?.fullName || null;

            const preserveSpec = specializedOddsRefs.has(externalRef);
            const [upsertedMatch] = await db
              .insert(matches)
              .values({
                externalRef,
                competitionId,
                homeTeamId,
                awayTeamId,
                round,
                matchDate,
                kickoffTime,
                venue,
                status,
                minute,
                homeScore,
                awayScore,
                halfTimeScore,
                oddsHome,
                oddsDraw,
                oddsAway,
                oddsOver25,
                oddsUnder25,
                spreadLine,
                oddsProvider,
                dataSource: 'espn_public',
                lastSyncedAt: now,
              })
              .onConflictDoUpdate({
                target: matches.externalRef,
                set: {
                  matchDate,
                  kickoffTime,
                  status,
                  minute,
                  homeScore,
                  awayScore,
                  ...(halfTimeScore ? { halfTimeScore } : {}),
                  venue,
                  ...(!preserveSpec && oddsHome ? { oddsHome } : {}),
                  ...(!preserveSpec && oddsDraw ? { oddsDraw } : {}),
                  ...(!preserveSpec && oddsAway ? { oddsAway } : {}),
                  ...(!preserveSpec && oddsOver25 ? { oddsOver25 } : !preserveSpec && clearNon25 ? { oddsOver25: null } : {}),
                  ...(!preserveSpec && oddsUnder25 ? { oddsUnder25 } : !preserveSpec && clearNon25 ? { oddsUnder25: null } : {}),
                  ...(!preserveSpec && spreadLine !== null ? { spreadLine } : {}),
                  ...(!preserveSpec && oddsProvider ? { oddsProvider } : {}),
                  dataSource: 'espn_public',
                  lastSyncedAt: now,
                },
              })
              .returning({ id: matches.id });

            matchesUpserted++;

            if (summaryQueue.length < 220) {
              summaryQueue.push({
                slug: league.espnSlug,
                eventId: String(ev.id),
                matchDbId: upsertedMatch.id,
                competitionId,
                homeTeamId,
                awayTeamId,
                homeEspnId,
                awayEspnId,
                status,
                matchDate,
              });
            }
          }
        } catch (sbErr: unknown) {
          errors.push(`${league.name} (matchs): ${sbErr instanceof Error ? sbErr.message : 'Erreur'}`);
        }

        // 3. Fetch Standings (for championships and group-stage competitions)
        try {
          const stUrl = `https://site.api.espn.com/apis/v2/sports/soccer/${league.espnSlug}/standings`;
          const stData = await fetchJsonWithRetry(stUrl, 0);
          const entries = stData?.children?.[0]?.standings?.entries;
          if (Array.isArray(entries) && entries.length > 0) {
            for (let idx = 0; idx < entries.length; idx++) {
              const entry = entries[idx];
              if (!entry?.team) continue;
              const tId = await upsertTeam(
                `espn:${entry.team.id}`,
                competitionId,
                entry.team.displayName || entry.team.name,
                entry.team.shortDisplayName || entry.team.abbreviation || 'EQP',
                (entry.team.abbreviation || 'EQP').slice(0, 4).toUpperCase(),
                extractTeamLogoUrl(entry.team),
                teamCache
              );

              const statVal = (name: string) => {
                const s = (entry.stats || []).find((x: any) => x.name === name);
                return s && Number.isFinite(Number(s.value)) ? Number(s.value) : 0;
              };

              const rank = statVal('rank') || idx + 1;
              const played = statVal('gamesPlayed');
              const won = statVal('wins');
              const drawn = statVal('ties');
              const lost = statVal('losses');
              const goalsFor = statVal('pointsFor');
              const goalsAgainst = statVal('pointsAgainst');
              const goalDiff = statVal('pointDifferential');
              const points = statVal('points');

              await db
                .insert(standings)
                .values({
                  competitionId,
                  teamId: tId,
                  rank,
                  played,
                  won,
                  drawn,
                  lost,
                  goalsFor,
                  goalsAgainst,
                  goalDiff,
                  points,
                  dataSource: 'espn_public',
                  lastSyncedAt: now,
                })
                .onConflictDoUpdate({
                  target: [standings.competitionId, standings.teamId],
                  set: {
                    rank,
                    played,
                    won,
                    drawn,
                    lost,
                    goalsFor,
                    goalsAgainst,
                    goalDiff,
                    points,
                    dataSource: 'espn_public',
                    lastSyncedAt: now,
                  },
                });
              standingsUpserted++;
            }
          }
        } catch {
          // Knockout competitions (FA Cup, Copa del Rey, etc.) do not have standings tables
        }

        // 3b. Fetch full club roster & official logos (capped for huge 100+ team cup rosters unless championship)
        try {
          const teamsUrl = `https://site.api.espn.com/apis/site/v2/sports/soccer/${league.espnSlug}/teams`;
          const teamsData = await fetchJsonWithRetry(teamsUrl, 0);
          const teamEntries = teamsData?.sports?.[0]?.leagues?.[0]?.teams;
          if (Array.isArray(teamEntries)) {
            const cap = league.category === 'championnat' ? 40 : 48;
            for (const entry of teamEntries.slice(0, cap)) {
              const t = entry?.team;
              if (!t?.id) continue;
              await upsertTeam(
                `espn:${t.id}`,
                competitionId,
                t.displayName || t.name || 'Club',
                t.shortDisplayName || t.abbreviation || 'CLB',
                (t.abbreviation || 'CLB').slice(0, 4).toUpperCase(),
                extractTeamLogoUrl(t),
                teamCache
              );
            }
          }
        } catch {
          // Non-fatal
        }
      } catch (leagueErr: unknown) {
        errors.push(`${league.name}: ${leagueErr instanceof Error ? leagueErr.message : 'Erreur'}`);
      }
    };

    // Process 4 competitions concurrently for fast full-sync across all 27 competitions
    await runInBatches(PRIORITY_LEAGUES, 4, syncLeague);

    // 4. Prioritize live & upcoming matches first, then finished matches, and enrich ALL up to 220 matches
    const statusWeight: Record<string, number> = { live: 0, upcoming: 1, finished: 2 };
    summaryQueue.sort((a, b) => {
      const wa = statusWeight[a.status || 'upcoming'] ?? 1;
      const wb = statusWeight[b.status || 'upcoming'] ?? 1;
      if (wa !== wb) return wa - wb;
      return (a.matchDate || '').localeCompare(b.matchDate || '');
    });

    const existingFinishedBox = await db
      .select({
        homeTeamId: matches.homeTeamId,
        awayTeamId: matches.awayTeamId,
        poss: matchStatistics.possessionHome,
      })
      .from(matches)
      .innerJoin(matchStatistics, eq(matchStatistics.matchId, matches.id))
      .where(eq(matches.status, 'finished'));

    const teamsWithDbStats = new Set<number>();
    for (const row of existingFinishedBox) {
      if (row.poss !== null) {
        teamsWithDbStats.add(row.homeTeamId);
        teamsWithDbStats.add(row.awayTeamId);
      }
    }

    const teamBundleCache = new Map<string, Promise<EspnTeamBundle | null>>();
    const recentBoxCache = new Map<string, Promise<any>>();
    await runInBatches(summaryQueue, 10, (item) =>
      enrichMatchSummary(item, now, teamBundleCache, recentBoxCache, teamsWithDbStats)
    );

    // 5. Specialized Odds API v4 enrichment (Pinnacle, Bet365, Betclic, Winamax) if configured
    try {
      await syncSpecializedOddsFromTheOddsApi();
    } catch (oddsErr: unknown) {
      console.error('Specialized Odds API sync warning:', oddsErr);
    }

    const finishedAt = new Date();
    lastLiveSyncAt = finishedAt.toISOString();
    lastLiveUpdatedMatches = matchesUpserted;
    lastLiveCheckedCompetitions = competitionsProcessed;

    const finalStatus =
      errors.length === 0 ? 'success' : matchesUpserted > 0 ? 'partial' : 'failed';

    await db
      .update(syncRuns)
      .set({
        status: finalStatus,
        competitionsCount: competitionsProcessed,
        matchesUpserted,
        standingsUpserted,
        errorCount: errors.length,
        errorsJson: errors,
        finishedAt,
      })
      .where(eq(syncRuns.id, runRow.id));

    // 6. Automatically delete finished matches older than 7 days (and prune empty coupons)
    let purgeSummary: unknown = null;
    try {
      purgeSummary = await purgeExpiredFinishedMatches(FINISHED_MATCH_RETENTION_DAYS);
    } catch (purgeErr: unknown) {
      console.error('Auto-purge of 7-day finished matches failed:', purgeErr);
    }

    let aiSummary: unknown = null;
    let predictionsSummary: unknown = null;
    try {
      aiSummary = await runKovixAiEngine();
      predictionsSummary = await generatePredictionsAndCoupons(null);
    } catch (aiErr: unknown) {
      console.error('Post-sync AI/predictions engine run failed:', aiErr);
    }

    return {
      skipped: false,
      status: finalStatus,
      competitionsProcessed,
      matchesUpserted,
      standingsUpserted,
      errorCount: errors.length,
      errors,
      purgeSummary,
      aiSummary,
      predictionsSummary,
    };
  } catch (err: unknown) {
    await db
      .update(syncRuns)
      .set({
        status: 'failed',
        errorCount: errors.length + 1,
        errorsJson: [...errors, err instanceof Error ? err.message : 'Erreur fatale'],
        finishedAt: new Date(),
      })
      .where(eq(syncRuns.id, runRow.id));
    throw err;
  } finally {
    isSyncRunning = false;
  }
}

export async function runLiveScoreboardSync() {
  if (isLiveSyncRunning) {
    return { skipped: true, reason: 'Synchronisation live déjà active.' };
  }
  isLiveSyncRunning = true;

  try {
    const now = new Date();
    const nowMs = now.getTime();
    const todayYMD = now.toISOString().slice(0, 10);
    const todayCompact = formatDateYMD(now);
    const yesterdayCompact = formatDateYMD(new Date(nowMs - 24 * 60 * 60 * 1000));
    const cutoff7dYMD = getFinishedMatchCutoffYMD(FINISHED_MATCH_RETENTION_DAYS);

    const [allMatches, allComps] = await Promise.all([
      db.select().from(matches),
      db.select().from(competitions),
    ]);

    const compByCode = new Map(allComps.map((c) => [c.externalCode, c]));
    const compById = new Map(allComps.map((c) => [c.id, c]));
    const leagueByCode = new Map(PRIORITY_LEAGUES.map((l) => [l.externalCode, l]));
    const existingMatchByRef = new Map<string, typeof allMatches[number]>();
    const priorityCompIds = new Set<number>();
    const staleDatesByCompId = new Map<number, Set<string>>();
    const staleCandidates: typeof allMatches = [];

    for (const m of allMatches) {
      existingMatchByRef.set(m.externalRef, m);
      const kickoffMs = parseMatchKickoffMs(m.matchDate, m.kickoffTime);
      const isOverdueUpcoming =
        m.status === 'upcoming' &&
        (m.matchDate < todayYMD || (Number.isFinite(kickoffMs) && kickoffMs <= nowMs));
      const isLiveOrOverdue = m.status === 'live' || isOverdueUpcoming;

      if (isLiveOrOverdue || m.matchDate === todayYMD) {
        priorityCompIds.add(m.competitionId);
      }
      if (isLiveOrOverdue) {
        staleCandidates.push(m);
        if (m.matchDate > cutoff7dYMD && m.matchDate <= todayYMD) {
          const compactDate = m.matchDate.replace(/-/g, '');
          if (/^\d{8}$/.test(compactDate)) {
            const set = staleDatesByCompId.get(m.competitionId) || new Set<string>();
            set.add(compactDate);
            staleDatesByCompId.set(m.competitionId, set);
          }
        }
      }
    }

    // Order priority leagues first (live, overdue, or today fixtures), then sweep all 27 competitions
    const orderedLeagues = [
      ...PRIORITY_LEAGUES.filter((l) => {
        const comp = compByCode.get(l.externalCode);
        return comp ? priorityCompIds.has(comp.id) : false;
      }),
      ...PRIORITY_LEAGUES.filter((l) => {
        const comp = compByCode.get(l.externalCode);
        return !(comp ? priorityCompIds.has(comp.id) : false);
      }),
    ];

    let updatedMatches = 0;
    let newlyFinished = false;
    let liveScoreChanged = false;
    let checkedCompetitions = 0;
    let reconciledEvents = 0;
    const summaryQueue: SummaryQueueItem[] = [];
    const teamCache = new Map<string, number>();
    const updatedRefs = new Set<string>();

    const syncLeagueScoreboard = async (league: PriorityLeagueConfig) => {
      try {
        const comp = compByCode.get(league.externalCode);
        if (!comp) return;

        // Always fetch default active slate; add today + overdue/yesterday dates when stale or live games exist
        const urlSet = new Set<string>([
          `https://site.api.espn.com/apis/site/v2/sports/soccer/${league.espnSlug}/scoreboard`,
        ]);
        if (priorityCompIds.has(comp.id)) {
          urlSet.add(
            `https://site.api.espn.com/apis/site/v2/sports/soccer/${league.espnSlug}/scoreboard?dates=${todayCompact}`
          );
          const staleDates = staleDatesByCompId.get(comp.id);
          if (staleDates && staleDates.size > 0) {
            urlSet.add(
              `https://site.api.espn.com/apis/site/v2/sports/soccer/${league.espnSlug}/scoreboard?dates=${yesterdayCompact}`
            );
            let added = 0;
            for (const d of staleDates) {
              if (added >= 3) break;
              urlSet.add(
                `https://site.api.espn.com/apis/site/v2/sports/soccer/${league.espnSlug}/scoreboard?dates=${d}`
              );
              added++;
            }
          }
        }

        const sbSettled = await Promise.allSettled(
          Array.from(urlSet).map((u) => fetchJsonWithRetry(u, 0))
        );
        checkedCompetitions++;

        const eventById = new Map<string, any>();
        for (const res of sbSettled) {
          if (res.status !== 'fulfilled') continue;
          const evs = Array.isArray(res.value?.events) ? res.value.events : [];
          for (const ev of evs) {
            if (ev?.id) eventById.set(String(ev.id), ev);
          }
        }

        for (const ev of eventById.values()) {
          if (!ev?.id) continue;
          const evComp = ev.competitions?.[0];
          if (!evComp || !Array.isArray(evComp.competitors) || evComp.competitors.length < 2) continue;

          const homeComp = evComp.competitors.find((c: any) => c.homeAway === 'home') || evComp.competitors[0];
          const awayComp = evComp.competitors.find((c: any) => c.homeAway === 'away') || evComp.competitors[1];
          if (!homeComp?.team || !awayComp?.team) continue;

          const rawState = ev.status?.type?.state || 'pre';
          const status = resolveEspnMatchStatus(ev.status?.type);
          const minute = parseMinute(ev.status?.displayClock, status === 'live' ? 'in' : rawState);
          const homeScore =
            status === 'upcoming' ? null : Number.isFinite(Number(homeComp?.score)) ? Number(homeComp.score) : null;
          const awayScore =
            status === 'upcoming' ? null : Number.isFinite(Number(awayComp?.score)) ? Number(awayComp.score) : null;
          const halfTimeScore = extractHalfTimeScore(homeComp, awayComp, status, ev.status?.period);

          const dt = new Date(ev.date);
          const matchDate = Number.isNaN(dt.getTime()) ? String(ev.date).slice(0, 10) : dt.toISOString().slice(0, 10);
          if (status === 'finished' && matchDate <= cutoff7dYMD) {
            continue;
          }
          const kickoffTime = Number.isNaN(dt.getTime())
            ? '00:00'
            : `${String(dt.getUTCHours()).padStart(2, '0')}:${String(dt.getUTCMinutes()).padStart(2, '0')}`;

          const externalRef = `espn:${ev.id}`;
          updatedRefs.add(externalRef);
          const existing = existingMatchByRef.get(externalRef);
          const homeEspnId = String(homeComp.team.id);
          const awayEspnId = String(awayComp.team.id);

          const firstOdd = Array.isArray(evComp.odds) && evComp.odds.length > 0 ? evComp.odds[0] : null;
          const extOdds = extractVerifiedOddsFromBlock(firstOdd, homeEspnId, awayEspnId);
          const {
            oddsHome,
            oddsDraw,
            oddsAway,
            oddsOver25,
            oddsUnder25,
            spreadLine,
            oddsProvider,
            hasNon25OuLine,
          } = extOdds;
          const clearNon25 = hasNon25OuLine && !oddsOver25 && !oddsUnder25;

          let matchDbId: number;
          let homeTeamId: number;
          let awayTeamId: number;

          if (!existing) {
            homeTeamId = await upsertTeam(
              `espn:${homeEspnId}`,
              comp.id,
              homeComp.team.displayName || homeComp.team.name || 'Équipe Domicile',
              homeComp.team.shortDisplayName || homeComp.team.abbreviation || 'HOM',
              (homeComp.team.abbreviation || 'HOM').slice(0, 4).toUpperCase(),
              extractTeamLogoUrl(homeComp.team),
              teamCache
            );
            awayTeamId = await upsertTeam(
              `espn:${awayEspnId}`,
              comp.id,
              awayComp.team.displayName || awayComp.team.name || 'Équipe Extérieur',
              awayComp.team.shortDisplayName || awayComp.team.abbreviation || 'AWY',
              (awayComp.team.abbreviation || 'AWY').slice(0, 4).toUpperCase(),
              extractTeamLogoUrl(awayComp.team),
              teamCache
            );

            const [inserted] = await db
              .insert(matches)
              .values({
                externalRef,
                competitionId: comp.id,
                homeTeamId,
                awayTeamId,
                round: ev.season?.slug ? `${ev.season.slug}` : league.season,
                matchDate,
                kickoffTime,
                venue: evComp.venue?.fullName || null,
                status,
                minute,
                homeScore,
                awayScore,
                halfTimeScore,
                oddsHome,
                oddsDraw,
                oddsAway,
                oddsOver25,
                oddsUnder25,
                spreadLine,
                oddsProvider,
                dataSource: 'espn_public',
                lastSyncedAt: now,
              })
              .onConflictDoUpdate({
                target: matches.externalRef,
                set: {
                  matchDate,
                  kickoffTime,
                  status,
                  minute,
                  homeScore,
                  awayScore,
                  ...(halfTimeScore ? { halfTimeScore } : {}),
                  ...(oddsHome ? { oddsHome } : {}),
                  ...(oddsDraw ? { oddsDraw } : {}),
                  ...(oddsAway ? { oddsAway } : {}),
                  ...(oddsOver25 ? { oddsOver25 } : clearNon25 ? { oddsOver25: null } : {}),
                  ...(oddsUnder25 ? { oddsUnder25 } : clearNon25 ? { oddsUnder25: null } : {}),
                  ...(spreadLine !== null ? { spreadLine } : {}),
                  ...(oddsProvider ? { oddsProvider } : {}),
                  lastSyncedAt: now,
                },
              })
              .returning({ id: matches.id });

            matchDbId = inserted.id;
            updatedMatches++;
            if (status === 'live') liveScoreChanged = true;
          } else {
            homeTeamId = existing.homeTeamId;
            awayTeamId = existing.awayTeamId;
            matchDbId = existing.id;

            if (existing.status !== 'finished' && status === 'finished') {
              newlyFinished = true;
            }
            if (
              status === 'live' &&
              (existing.status !== 'live' ||
                existing.homeScore !== homeScore ||
                existing.awayScore !== awayScore)
            ) {
              liveScoreChanged = true;
            }

            const preserveSpec = Boolean(existing.oddsProvider?.includes('(The Odds API)'));
            await db
              .update(matches)
              .set({
                matchDate,
                kickoffTime,
                status,
                minute,
                homeScore,
                awayScore,
                ...(halfTimeScore ? { halfTimeScore } : {}),
                ...(!preserveSpec && oddsHome ? { oddsHome } : {}),
                ...(!preserveSpec && oddsDraw ? { oddsDraw } : {}),
                ...(!preserveSpec && oddsAway ? { oddsAway } : {}),
                ...(!preserveSpec && oddsOver25 ? { oddsOver25 } : !preserveSpec && clearNon25 ? { oddsOver25: null } : {}),
                ...(!preserveSpec && oddsUnder25 ? { oddsUnder25 } : !preserveSpec && clearNon25 ? { oddsUnder25: null } : {}),
                ...(!preserveSpec && spreadLine !== null ? { spreadLine } : {}),
                ...(!preserveSpec && oddsProvider ? { oddsProvider } : {}),
                lastSyncedAt: now,
              })
              .where(eq(matches.id, existing.id));

            updatedMatches++;
          }

          if (
            (status === 'live' || (existing && existing.status !== status)) &&
            summaryQueue.length < 18
          ) {
            summaryQueue.push({
              slug: league.espnSlug,
              eventId: String(ev.id),
              matchDbId,
              competitionId: comp.id,
              homeTeamId,
              awayTeamId,
              homeEspnId,
              awayEspnId,
            });
          }
        }
      } catch {
        // Non-fatal per competition in 60s live pass
      }
    };

    await runInBatches(orderedLeagues, 8, syncLeagueScoreboard);

    // Direct per-event reconciliation for ANY live or overdue upcoming match missed by the scoreboard sweep
    const missedStale = staleCandidates.filter(
      (m) => m.externalRef.startsWith('espn:') && !updatedRefs.has(m.externalRef)
    );

    if (missedStale.length > 0) {
      await runInBatches(missedStale.slice(0, 40), 6, async (m) => {
        try {
          const comp = compById.get(m.competitionId);
          const league = comp ? leagueByCode.get(comp.externalCode) : undefined;
          if (!league) return;
          const eventId = m.externalRef.replace(/^espn:/, '');
          if (!eventId) return;

          const summaryUrl = `https://site.api.espn.com/apis/site/v2/sports/soccer/${league.espnSlug}/summary?event=${eventId}`;
          const summary = await fetchJsonWithRetry(summaryUrl, 0);
          const evComp = summary?.header?.competitions?.[0];
          if (!evComp || !Array.isArray(evComp.competitors) || evComp.competitors.length < 2) return;

          const homeComp = evComp.competitors.find((c: any) => c.homeAway === 'home') || evComp.competitors[0];
          const awayComp = evComp.competitors.find((c: any) => c.homeAway === 'away') || evComp.competitors[1];
          const rawState = evComp.status?.type?.state || 'pre';
          const status = resolveEspnMatchStatus(evComp.status?.type);
          const minute = parseMinute(evComp.status?.displayClock, status === 'live' ? 'in' : rawState);
          const homeScore =
            status === 'upcoming' ? null : Number.isFinite(Number(homeComp?.score)) ? Number(homeComp.score) : null;
          const awayScore =
            status === 'upcoming' ? null : Number.isFinite(Number(awayComp?.score)) ? Number(awayComp.score) : null;
          const halfTimeScore = extractHalfTimeScore(homeComp, awayComp, status, evComp.status?.period);

          const rawDate = evComp.date || summary?.header?.timeValid;
          const dt = rawDate ? new Date(rawDate) : null;
          const hasValidDt = dt !== null && !Number.isNaN(dt.getTime());
          const matchDate = hasValidDt ? dt.toISOString().slice(0, 10) : m.matchDate;
          const kickoffTime = hasValidDt
            ? `${String(dt.getUTCHours()).padStart(2, '0')}:${String(dt.getUTCMinutes()).padStart(2, '0')}`
            : m.kickoffTime;

          if (m.status !== 'finished' && status === 'finished') {
            newlyFinished = true;
          }
          if (
            status === 'live' &&
            (m.status !== 'live' || m.homeScore !== homeScore || m.awayScore !== awayScore)
          ) {
            liveScoreChanged = true;
          }

          await db
            .update(matches)
            .set({
              matchDate,
              kickoffTime,
              status,
              minute,
              homeScore,
              awayScore,
              ...(halfTimeScore ? { halfTimeScore } : {}),
              lastSyncedAt: now,
            })
            .where(eq(matches.id, m.id));

          updatedRefs.add(m.externalRef);
          updatedMatches++;
          reconciledEvents++;

          if (
            (status === 'live' || m.status !== status) &&
            summaryQueue.length < 24 &&
            homeComp?.team?.id &&
            awayComp?.team?.id
          ) {
            summaryQueue.push({
              slug: league.espnSlug,
              eventId,
              matchDbId: m.id,
              competitionId: m.competitionId,
              homeTeamId: m.homeTeamId,
              awayTeamId: m.awayTeamId,
              homeEspnId: String(homeComp.team.id),
              awayEspnId: String(awayComp.team.id),
            });
          }
        } catch {
          // Non-fatal per individual event reconciliation
        }
      });
    }

    await runInBatches(summaryQueue, 4, (item) => enrichMatchSummary(item, now));

    if ((newlyFinished || liveScoreChanged) && !isSyncRunning) {
      try {
        if (newlyFinished) {
          await settleFinishedPredictions();
        }
        await runKovixAiEngine();
      } catch (err) {
        console.error('Post-live settlement/AI refresh failed:', err);
      }
    }

    lastLiveSyncAt = now.toISOString();
    lastLiveUpdatedMatches = updatedMatches;
    lastLiveCheckedCompetitions = checkedCompetitions;

    return {
      skipped: false,
      checkedCompetitions,
      updatedMatches,
      reconciledEvents,
      newlyFinished,
      liveScoreChanged,
      lastLiveSyncAt,
    };
  } finally {
    isLiveSyncRunning = false;
  }
}
