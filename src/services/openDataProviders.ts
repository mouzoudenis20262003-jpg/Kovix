export type DataCategoryId =
  | 'fixtures'
  | 'events'
  | 'match_stats'
  | 'advanced_xg'
  | 'tracking'
  | 'teams'
  | 'players'
  | 'competitions'
  | 'odds'
  | 'predictions'
  | 'context'
  | 'historical';

export interface DataCategoryMeta {
  id: DataCategoryId;
  label: string;
  shortLabel: string;
}

export const DATA_CATEGORIES: DataCategoryMeta[] = [
  { id: 'fixtures', label: 'Fixtures & Résultats', shortLabel: 'Matchs' },
  { id: 'events', label: 'Événements de match', shortLabel: 'Événements' },
  { id: 'match_stats', label: 'Statistiques de match', shortLabel: 'Stats match' },
  { id: 'advanced_xg', label: 'Statistiques avancées & xG', shortLabel: 'xG & Avancé' },
  { id: 'tracking', label: 'Tracking & Coordonnées X/Y', shortLabel: 'Tracking X/Y' },
  { id: 'teams', label: 'Équipes & Classements', shortLabel: 'Équipes' },
  { id: 'players', label: 'Joueurs, Carrière & Blessures', shortLabel: 'Joueurs' },
  { id: 'competitions', label: 'Compétitions & Saisons', shortLabel: 'Compétitions' },
  { id: 'odds', label: 'Cotes (Betting Odds)', shortLabel: 'Cotes' },
  { id: 'predictions', label: 'Prédictions & Probabilités', shortLabel: 'Probabilités' },
  { id: 'context', label: 'Métadonnées, Stades & Météo', shortLabel: 'Contexte' },
  { id: 'historical', label: 'Données historiques', shortLabel: 'Historique' },
];

export interface OpenDataProviderDefinition {
  id: string;
  name: string;
  shortName: string;
  cost: string;
  requiresKey: false;
  quota: string;
  coverage: string;
  dataAvailable: string;
  limitations: string;
  categories: DataCategoryId[];
  endpointUrl: string;
  docsUrl: string;
  active: true;
}

/**
 * 10 real, verified, zero-API-key (0 € / mois) public sports data providers
 * complementing the primary ESPN Public Soccer Feed (11 total active zero-key providers).
 */
export const OPEN_DATA_PROVIDERS: OpenDataProviderDefinition[] = [
  {
    id: 'espn_core_open',
    name: 'ESPN Core Odds, Leaders & News API',
    shortName: 'ESPN Core',
    cost: '0 € / mois (Sans clé API)',
    requiresKey: false,
    quota: 'Illimité raisonnable (cache 15 min)',
    coverage: '27 compétitions majeures (Top 5 Europe, UCL, UEL, MLS, Amérique du Sud, Afrique)',
    dataAvailable: 'Meilleurs buteurs & passeurs par ligue, cotes multi-bookmakers Core, actualités & métadonnées de compétition',
    limitations: 'Formats JSON variables selon la compétition; ne fournit pas de coordonnées X/Y',
    categories: ['odds', 'players', 'competitions', 'predictions', 'context'],
    endpointUrl: 'https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/statistics',
    docsUrl: 'https://site.api.espn.com',
    active: true,
  },
  {
    id: 'fpl_advanced_metrics',
    name: 'Fantasy Premier League Open xG & Players API',
    shortName: 'FPL xG API',
    cost: '0 € / mois (Sans clé API)',
    requiresKey: false,
    quota: 'Public officiel (cache 15 min)',
    coverage: 'Premier League (tous clubs et 600+ joueurs actifs)',
    dataAvailable: 'xG, xA, xGI, xGC officiels par joueur, buts, passes D, arrêts, clean sheets, cartons, blessures/suspensions, nouvelles médicales & force d’équipe',
    limitations: 'Couverture exclusive Premier League (Angleterre)',
    categories: ['advanced_xg', 'players', 'teams', 'match_stats', 'predictions'],
    endpointUrl: 'https://fantasy.premierleague.com/api/bootstrap-static/',
    docsUrl: 'https://fantasy.premierleague.com',
    active: true,
  },
  {
    id: 'openligadb',
    name: 'OpenLigaDB Public JSON API',
    shortName: 'OpenLigaDB',
    cost: '0 € / mois (Sans clé API)',
    requiresKey: false,
    quota: 'Open data communautaire (cache 10 min)',
    coverage: 'Bundesliga 1/2/3, DFB-Pokal & compétitions internationales sélectionnées',
    dataAvailable: 'Calendrier par journée, scores mi-temps & finaux, événements buts minute par minute (buteur, penalty, CSC), stades, spectateurs & classements',
    limitations: 'Centré sur le football allemand et grandes coupes; pas de xG natif',
    categories: ['fixtures', 'events', 'teams', 'competitions', 'context'],
    endpointUrl: 'https://api.openligadb.de/getmatchdata/bl1',
    docsUrl: 'https://www.openligadb.de',
    active: true,
  },
  {
    id: 'thesportsdb_open',
    name: 'TheSportsDB Open API (Profils Clubs & Stades)',
    shortName: 'TheSportsDB',
    cost: '0 € / mois (Clé publique de test 123)',
    requiresKey: false,
    quota: 'Public limité (cache 30 min par club)',
    coverage: 'Clubs et ligues mondiaux (Europe, Afrique, Amériques, Asie)',
    dataAvailable: 'Profils détaillés d’équipes (stade, capacité, ville, couleurs officielles, année de fondation, logo HD, description, liens officiels)',
    limitations: 'La clé publique 123 limite le nombre de résultats par requête (suffisant pour les fiches club)',
    categories: ['teams', 'context', 'competitions', 'historical'],
    endpointUrl: 'https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t=Arsenal',
    docsUrl: 'https://www.thesportsdb.com',
    active: true,
  },
  {
    id: 'fd_co_uk_history',
    name: 'football-data.co.uk Open Historical CSV Archive',
    shortName: 'football-data.co.uk',
    cost: '0 € / mois (Sans clé API)',
    requiresKey: false,
    quota: 'CSV statiques ouverts (cache 30 min)',
    coverage: '30+ saisons historiques (Premier League, LaLiga, Serie A, Bundesliga, Ligue 1, Pays-Bas, Portugal, Turquie, Écosse…)',
    dataAvailable: 'Résultats HT/FT historiques, arbitre, tirs, tirs cadrés, fautes, corners, cartons jaunes/rouges, cotes clôture Bet365, Pinnacle & Moyenne marché',
    limitations: 'Mise à jour post-match (non temps réel live)',
    categories: ['historical', 'match_stats', 'odds', 'fixtures', 'context'],
    endpointUrl: 'https://www.football-data.co.uk/mmz4281/2425/E0.csv',
    docsUrl: 'https://www.football-data.co.uk',
    active: true,
  },
  {
    id: 'openfootball_json',
    name: 'OpenFootball Open JSON (GitHub)',
    shortName: 'OpenFootball',
    cost: '0 € / mois (Sans clé API)',
    requiresKey: false,
    quota: 'Dépôt public GitHub (cache 30 min)',
    coverage: 'Championnats européens et coupes mondiales (multi-saisons)',
    dataAvailable: 'Calendriers propres, journées (matchdays), scores mi-temps et scores finaux en JSON ouvert sans limitation commerciale',
    limitations: 'Pas de scores live minute par minute ni de cotes bookmakers',
    categories: ['fixtures', 'competitions', 'historical'],
    endpointUrl: 'https://raw.githubusercontent.com/openfootball/football.json/master/2024-25/en.1.json',
    docsUrl: 'https://github.com/openfootball/football.json',
    active: true,
  },
  {
    id: 'statsbomb_open',
    name: 'StatsBomb Open Data (Événements Spatialisés X/Y)',
    shortName: 'StatsBomb Open',
    cost: '0 € / mois (Sans clé API)',
    requiresKey: false,
    quota: 'Dépôt open data GitHub (cache 60 min)',
    coverage: 'Grandes compétitions historiques (Coupe du Monde, Euro, Ligue des Champions, LaLiga, WSL…)',
    dataAvailable: 'Événements détaillés avec coordonnées spatiales X/Y (tirs, passes, pressings, duels), xG par tir, réseaux de passes & compositions',
    limitations: 'Archives historiques & matchs sélectionnés (non temps réel)',
    categories: ['tracking', 'events', 'advanced_xg', 'historical', 'competitions'],
    endpointUrl: 'https://raw.githubusercontent.com/statsbomb/open-data/master/data/competitions.json',
    docsUrl: 'https://github.com/statsbomb/open-data',
    active: true,
  },
  {
    id: 'understat_xg',
    name: 'Understat Public xG Feed (Top 5 Europe)',
    shortName: 'Understat xG',
    cost: '0 € / mois (Sans clé API)',
    requiresKey: false,
    quota: 'Accès web public (cache 30 min)',
    coverage: 'Top 5 européen : EPL, LaLiga, Serie A, Bundesliga, Ligue 1',
    dataAvailable: 'xG, xGA, xPTS, PPDA, npxG et qualité des occasions par équipe/joueur sur plusieurs saisons',
    limitations: 'Structure HTML/JSON susceptible d’évoluer; pas de flux live secondes',
    categories: ['advanced_xg', 'match_stats', 'historical', 'predictions'],
    endpointUrl: 'https://understat.com/league/EPL',
    docsUrl: 'https://understat.com',
    active: true,
  },
  {
    id: 'open_meteo_context',
    name: 'Open-Meteo Public Stadium Weather API',
    shortName: 'Open-Meteo',
    cost: '0 € / mois (Sans clé API)',
    requiresKey: false,
    quota: 'Open data (10 000 req/jour gratuites)',
    coverage: 'Mondial (coordonnées GPS de tous les stades)',
    dataAvailable: 'Température actuelle & prévue, précipitations (pluie), vitesse du vent, humidité & couverture nuageuse au moment du match',
    limitations: 'Données météo uniquement (associées aux stades de nos compétitions)',
    categories: ['context'],
    endpointUrl: 'https://api.open-meteo.com/v1/forecast?latitude=51.5549&longitude=-0.1084&current=temperature_2m,precipitation,wind_speed_10m',
    docsUrl: 'https://open-meteo.com',
    active: true,
  },
  {
    id: 'wikidata_open',
    name: 'Wikidata Open Sports Knowledge Graph',
    shortName: 'Wikidata',
    cost: '0 € / mois (Sans clé API)',
    requiresKey: false,
    quota: 'API Wikimedia ouverte (cache 60 min)',
    coverage: 'Entités mondiales (clubs, stades, entraîneurs, arbitres, compétitions)',
    dataAvailable: 'Identifiants structurés QID, descriptions officielles, métadonnées multilingues, liens encyclopédiques & relations clubs/stades',
    limitations: 'Métadonnées de contexte & référence (pas de scores live)',
    categories: ['context', 'teams', 'players', 'competitions'],
    endpointUrl: 'https://www.wikidata.org/w/api.php?action=wbsearchentities&search=Arsenal%20F.C.&language=fr&format=json',
    docsUrl: 'https://www.wikidata.org',
    active: true,
  },
];

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const memCache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const hit = memCache.get(key);
  if (!hit || hit.expiresAt <= Date.now()) {
    memCache.delete(key);
    return null;
  }
  return hit.data as T;
}

function setCached<T>(key: string, data: T, ttlMs: number): T {
  memCache.set(key, { expiresAt: Date.now() + ttlMs, data });
  return data;
}

async function timedFetch(url: string, timeoutMs = 8000): Promise<{
  ok: boolean;
  status: number;
  latencyMs: number;
  text: string;
}> {
  const started = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'KOVIX07/2.0 (OpenSportsDataHub)',
        Accept: 'application/json, text/csv, text/html, */*',
      },
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, latencyMs: Date.now() - started, text };
  } finally {
    clearTimeout(timer);
  }
}

export interface ProviderHealthStatus {
  id: string;
  status: 'online' | 'degraded';
  httpStatus: number | null;
  latencyMs: number;
  recordsCount: number;
  checkedAt: string;
  error?: string;
}

export interface FplPlayerXgRow {
  id: number;
  name: string;
  team: string;
  position: string;
  minutes: number;
  goals: number;
  assists: number;
  xg: number;
  xa: number;
  xgi: number;
  saves: number;
  cleanSheets: number;
  yellowCards: number;
  redCards: number;
  status: string;
  news: string;
}

export interface OpenLigaMatchRow {
  matchId: number;
  dateTime: string;
  matchday: string;
  homeTeam: string;
  awayTeam: string;
  scoreFull: string;
  scoreHalf: string;
  finished: boolean;
  venue: string;
  goals: { minute: number | null; scorer: string; score: string; isPenalty: boolean; isOwnGoal: boolean }[];
}

export interface HistoricalCsvMatchRow {
  date: string;
  time: string;
  homeTeam: string;
  awayTeam: string;
  scoreFt: string;
  scoreHt: string;
  referee: string;
  shots: string;
  shotsOnTarget: string;
  corners: string;
  cards: string;
  oddHome: number | null;
  oddDraw: number | null;
  oddAway: number | null;
}

export interface OpenFootballFixtureRow {
  round: string;
  date: string;
  homeTeam: string;
  awayTeam: string;
  scoreFt: string;
  scoreHt: string;
}

export interface StatsBombCompetitionRow {
  competitionId: number;
  name: string;
  country: string;
  seasonName: string;
  gender: string;
  hasSpatialXy: true;
  matchUpdated: string;
}

export interface LeagueLeaderRow {
  category: string;
  rank: number;
  player: string;
  team: string;
  value: string;
}

export interface WeatherContextPayload {
  venue: string;
  latitude: number;
  longitude: number;
  temperatureC: number | null;
  precipitationMm: number | null;
  windSpeedKmh: number | null;
  observedAt: string;
}

export interface OpenClubProfileResult {
  query: string;
  theSportsDb: {
    name: string;
    shortName: string;
    league: string;
    country: string;
    formedYear: string;
    stadium: string;
    stadiumCapacity: string;
    stadiumLocation: string;
    colors: string;
    badgeUrl: string | null;
    website: string;
    description: string;
  } | null;
  wikidata: {
    id: string;
    label: string;
    description: string;
    url: string;
  }[];
  weather: WeatherContextPayload | null;
  fetchedAt: string;
}

export interface FplTeamXgProfile {
  name: string;
  normalizedName: string;
  xgForTotal: number;
  xgiTotal: number;
  keyInjuredXgiLost: number;
  keyInjuredCount: number;
  strengthAttackHome: number;
  strengthAttackAway: number;
  strengthDefenceHome: number;
  strengthDefenceAway: number;
  updatedAt: string;
}

export function normalizeClubKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(fc|afc|sc|cf|united|city|town|athletic|hotspur|wanderers|albion|rovers)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function getCachedFplTeamXgMap(): Map<string, FplTeamXgProfile> {
  return getCached<Map<string, FplTeamXgProfile>>('fpl_team_xg_map') ?? new Map();
}

export async function warmFplTeamXgMap(): Promise<Map<string, FplTeamXgProfile>> {
  const existing = getCached<Map<string, FplTeamXgProfile>>('fpl_team_xg_map');
  if (existing && existing.size > 0) return existing;
  try {
    await fetchFplPlayersAndTeams();
  } catch {
    // Non-fatal: AI engine continues cleanly without FPL enrichment
  }
  return getCached<Map<string, FplTeamXgProfile>>('fpl_team_xg_map') ?? new Map();
}

export async function fetchFplPlayersAndTeams(): Promise<{
  health: ProviderHealthStatus;
  topPlayers: FplPlayerXgRow[];
  injuredPlayers: FplPlayerXgRow[];
}> {
  const key = 'fpl_bootstrap';
  const cached = getCached<{
    health: ProviderHealthStatus;
    topPlayers: FplPlayerXgRow[];
    injuredPlayers: FplPlayerXgRow[];
  }>(key);
  if (cached) return cached;

  const checkedAt = new Date().toISOString();
  try {
    const res = await timedFetch('https://fantasy.premierleague.com/api/bootstrap-static/', 9000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = JSON.parse(res.text);
    const teamsArr = Array.isArray(json.teams) ? json.teams : [];
    const teamMap = new Map<number, string>(
      teamsArr.map((t: { id: number; name: string }) => [t.id, t.name])
    );
    const posMap = new Map<number, string>([
      [1, 'GK'],
      [2, 'DEF'],
      [3, 'MID'],
      [4, 'FWD'],
    ]);

    const rawElements = Array.isArray(json.elements) ? json.elements : [];
    const mapped: FplPlayerXgRow[] = rawElements.map((p: any) => ({
      id: Number(p.id),
      name: String(p.web_name || `${p.first_name ?? ''} ${p.second_name ?? ''}`.trim()),
      team: teamMap.get(Number(p.team)) ?? 'PL',
      position: posMap.get(Number(p.element_type)) ?? '—',
      minutes: Number(p.minutes ?? 0),
      goals: Number(p.goals_scored ?? 0),
      assists: Number(p.assists ?? 0),
      xg: Number.parseFloat(String(p.expected_goals ?? '0')) || 0,
      xa: Number.parseFloat(String(p.expected_assists ?? '0')) || 0,
      xgi: Number.parseFloat(String(p.expected_goal_involvements ?? '0')) || 0,
      saves: Number(p.saves ?? 0),
      cleanSheets: Number(p.clean_sheets ?? 0),
      yellowCards: Number(p.yellow_cards ?? 0),
      redCards: Number(p.red_cards ?? 0),
      status: String(p.status ?? 'a'),
      news: String(p.news ?? ''),
    }));

    const topPlayers = [...mapped]
      .sort((a, b) => b.xgi - a.xgi)
      .slice(0, 15);

    const injuredPlayers = mapped
      .filter((p) => p.status !== 'a' && p.news.trim().length > 0)
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 12);

    // Build team-level xG & key injury impact map for AI engine enrichment
    const teamXgMap = new Map<string, FplTeamXgProfile>();
    const rawTeamAgg = new Map<
      number,
      { xg: number; xgi: number; injXgi: number; injCount: number }
    >();
    for (const p of rawElements) {
      const tid = Number(p.team);
      const cur = rawTeamAgg.get(tid) ?? { xg: 0, xgi: 0, injXgi: 0, injCount: 0 };
      const xg = Number.parseFloat(String(p.expected_goals ?? '0')) || 0;
      const xgi = Number.parseFloat(String(p.expected_goal_involvements ?? '0')) || 0;
      const mins = Number(p.minutes ?? 0);
      cur.xg += xg;
      cur.xgi += xgi;
      if (String(p.status ?? 'a') !== 'a' && mins >= 360) {
        const xgiPer90 = xgi / Math.max(1, mins / 90);
        cur.injXgi += xgiPer90;
        cur.injCount += 1;
      }
      rawTeamAgg.set(tid, cur);
    }

    for (const t of teamsArr as any[]) {
      const agg = rawTeamAgg.get(Number(t.id)) ?? { xg: 0, xgi: 0, injXgi: 0, injCount: 0 };
      const fullName = String(t.name ?? '');
      const normKey = normalizeClubKey(fullName);
      const profile: FplTeamXgProfile = {
        name: fullName,
        normalizedName: normKey,
        xgForTotal: Number(agg.xg.toFixed(2)),
        xgiTotal: Number(agg.xgi.toFixed(2)),
        keyInjuredXgiLost: Number(agg.injXgi.toFixed(2)),
        keyInjuredCount: agg.injCount,
        strengthAttackHome: Number(t.strength_attack_home ?? 1200),
        strengthAttackAway: Number(t.strength_attack_away ?? 1200),
        strengthDefenceHome: Number(t.strength_defence_home ?? 1200),
        strengthDefenceAway: Number(t.strength_defence_away ?? 1200),
        updatedAt: checkedAt,
      };
      if (normKey) teamXgMap.set(normKey, profile);
      teamXgMap.set(fullName.toLowerCase(), profile);
    }
    setCached('fpl_team_xg_map', teamXgMap, 15 * 60 * 1000);

    return setCached(
      key,
      {
        health: {
          id: 'fpl_advanced_metrics',
          status: 'online',
          httpStatus: res.status,
          latencyMs: res.latencyMs,
          recordsCount: mapped.length,
          checkedAt,
        },
        topPlayers,
        injuredPlayers,
      },
      15 * 60 * 1000
    );
  } catch (err) {
    return {
      health: {
        id: 'fpl_advanced_metrics',
        status: 'degraded',
        httpStatus: null,
        latencyMs: 0,
        recordsCount: 0,
        checkedAt,
        error: err instanceof Error ? err.message : 'Erreur FPL',
      },
      topPlayers: [],
      injuredPlayers: [],
    };
  }
}

export async function fetchOpenLigaDbMatches(): Promise<{
  health: ProviderHealthStatus;
  matches: OpenLigaMatchRow[];
}> {
  const key = 'openligadb_bl1';
  const cached = getCached<{ health: ProviderHealthStatus; matches: OpenLigaMatchRow[] }>(key);
  if (cached) return cached;

  const checkedAt = new Date().toISOString();
  try {
    const res = await timedFetch('https://api.openligadb.de/getmatchdata/bl1', 8000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const list = JSON.parse(res.text);
    const arr = Array.isArray(list) ? list : [];

    const matches: OpenLigaMatchRow[] = arr.slice(0, 12).map((m: any) => {
      const results = Array.isArray(m.matchResults) ? m.matchResults : [];
      const ht = results.find((r: any) => r.resultOrderID === 1);
      const ft = results.find((r: any) => r.resultOrderID === 2) || results[results.length - 1];
      const goalsRaw = Array.isArray(m.goals) ? m.goals : [];
      return {
        matchId: Number(m.matchID),
        dateTime: String(m.matchDateTimeUTC || m.matchDateTime || ''),
        matchday: String(m.group?.groupName || ''),
        homeTeam: String(m.team1?.teamName || ''),
        awayTeam: String(m.team2?.teamName || ''),
        scoreFull: ft ? `${ft.pointsTeam1} - ${ft.pointsTeam2}` : '—',
        scoreHalf: ht ? `${ht.pointsTeam1} - ${ht.pointsTeam2}` : '—',
        finished: Boolean(m.matchIsFinished),
        venue: String(m.location?.locationStadium || m.location?.locationCity || 'Bundesliga'),
        goals: goalsRaw.map((g: any) => ({
          minute: Number.isFinite(Number(g.matchMinute)) ? Number(g.matchMinute) : null,
          scorer: String(g.goalGetterName || 'Buteur'),
          score: `${g.scoreTeam1 ?? '?'}-${g.scoreTeam2 ?? '?'}`,
          isPenalty: Boolean(g.isPenalty),
          isOwnGoal: Boolean(g.isOwnGoal),
        })),
      };
    });

    return setCached(
      key,
      {
        health: {
          id: 'openligadb',
          status: 'online',
          httpStatus: res.status,
          latencyMs: res.latencyMs,
          recordsCount: arr.length,
          checkedAt,
        },
        matches,
      },
      10 * 60 * 1000
    );
  } catch (err) {
    return {
      health: {
        id: 'openligadb',
        status: 'degraded',
        httpStatus: null,
        latencyMs: 0,
        recordsCount: 0,
        checkedAt,
        error: err instanceof Error ? err.message : 'Erreur OpenLigaDB',
      },
      matches: [],
    };
  }
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export async function fetchFootballDataCoUkSample(): Promise<{
  health: ProviderHealthStatus;
  rows: HistoricalCsvMatchRow[];
}> {
  const key = 'fd_co_uk_e0_2425';
  const cached = getCached<{ health: ProviderHealthStatus; rows: HistoricalCsvMatchRow[] }>(key);
  if (cached) return cached;

  const checkedAt = new Date().toISOString();
  try {
    const res = await timedFetch('https://www.football-data.co.uk/mmz4281/2425/E0.csv', 9000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const lines = res.text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) throw new Error('CSV vide');

    const headers = parseCsvLine(lines[0]);
    const idx = (name: string) => headers.indexOf(name);
    const dataLines = lines.slice(1);
    const latest = dataLines.slice(-15).reverse();

    const toOdd = (v: string | undefined) => {
      const n = Number.parseFloat(v ?? '');
      return Number.isFinite(n) && n > 1 ? Number(n.toFixed(2)) : null;
    };

    const rows: HistoricalCsvMatchRow[] = latest.map((line) => {
      const c = parseCsvLine(line);
      const get = (h: string) => {
        const i = idx(h);
        return i >= 0 ? c[i] ?? '' : '';
      };
      return {
        date: get('Date'),
        time: get('Time'),
        homeTeam: get('HomeTeam'),
        awayTeam: get('AwayTeam'),
        scoreFt: `${get('FTHG') || '—'} - ${get('FTAG') || '—'}`,
        scoreHt: `${get('HTHG') || '—'} - ${get('HTAG') || '—'}`,
        referee: get('Referee') || '—',
        shots: `${get('HS') || '0'} / ${get('AS') || '0'}`,
        shotsOnTarget: `${get('HST') || '0'} / ${get('AST') || '0'}`,
        corners: `${get('HC') || '0'} / ${get('AC') || '0'}`,
        cards: `${get('HY') || '0'}J-${get('HR') || '0'}R / ${get('AY') || '0'}J-${get('AR') || '0'}R`,
        oddHome: toOdd(get('B365H') || get('AvgH')),
        oddDraw: toOdd(get('B365D') || get('AvgD')),
        oddAway: toOdd(get('B365A') || get('AvgA')),
      };
    });

    return setCached(
      key,
      {
        health: {
          id: 'fd_co_uk_history',
          status: 'online',
          httpStatus: res.status,
          latencyMs: res.latencyMs,
          recordsCount: dataLines.length,
          checkedAt,
        },
        rows,
      },
      30 * 60 * 1000
    );
  } catch (err) {
    return {
      health: {
        id: 'fd_co_uk_history',
        status: 'degraded',
        httpStatus: null,
        latencyMs: 0,
        recordsCount: 0,
        checkedAt,
        error: err instanceof Error ? err.message : 'Erreur football-data.co.uk',
      },
      rows: [],
    };
  }
}

export async function fetchOpenFootballSample(): Promise<{
  health: ProviderHealthStatus;
  fixtures: OpenFootballFixtureRow[];
  leagueName: string;
}> {
  const key = 'openfootball_en1';
  const cached = getCached<{
    health: ProviderHealthStatus;
    fixtures: OpenFootballFixtureRow[];
    leagueName: string;
  }>(key);
  if (cached) return cached;

  const checkedAt = new Date().toISOString();
  try {
    const res = await timedFetch(
      'https://raw.githubusercontent.com/openfootball/football.json/master/2024-25/en.1.json',
      8000
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = JSON.parse(res.text);
    const list = Array.isArray(json.matches) ? json.matches : [];
    const fixtures: OpenFootballFixtureRow[] = list.slice(-12).reverse().map((m: any) => ({
      round: String(m.round || ''),
      date: String(m.date || ''),
      homeTeam: String(m.team1 || ''),
      awayTeam: String(m.team2 || ''),
      scoreFt: Array.isArray(m.score?.ft) ? `${m.score.ft[0]} - ${m.score.ft[1]}` : '—',
      scoreHt: Array.isArray(m.score?.ht) ? `${m.score.ht[0]} - ${m.score.ht[1]}` : '—',
    }));

    return setCached(
      key,
      {
        health: {
          id: 'openfootball_json',
          status: 'online',
          httpStatus: res.status,
          latencyMs: res.latencyMs,
          recordsCount: list.length,
          checkedAt,
        },
        fixtures,
        leagueName: String(json.name || 'Premier League 2024/25'),
      },
      30 * 60 * 1000
    );
  } catch (err) {
    return {
      health: {
        id: 'openfootball_json',
        status: 'degraded',
        httpStatus: null,
        latencyMs: 0,
        recordsCount: 0,
        checkedAt,
        error: err instanceof Error ? err.message : 'Erreur OpenFootball',
      },
      fixtures: [],
      leagueName: 'OpenFootball',
    };
  }
}

export async function fetchStatsBombCompetitions(): Promise<{
  health: ProviderHealthStatus;
  competitions: StatsBombCompetitionRow[];
}> {
  const key = 'statsbomb_comps';
  const cached = getCached<{
    health: ProviderHealthStatus;
    competitions: StatsBombCompetitionRow[];
  }>(key);
  if (cached) return cached;

  const checkedAt = new Date().toISOString();
  try {
    const res = await timedFetch(
      'https://raw.githubusercontent.com/statsbomb/open-data/master/data/competitions.json',
      8000
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const list = JSON.parse(res.text);
    const arr = Array.isArray(list) ? list : [];

    const seen = new Set<string>();
    const unique: StatsBombCompetitionRow[] = [];
    for (const c of arr) {
      const k = `${c.competition_id}:${c.season_id}`;
      if (seen.has(k)) continue;
      seen.add(k);
      unique.push({
        competitionId: Number(c.competition_id),
        name: String(c.competition_name || ''),
        country: String(c.country_name || 'International'),
        seasonName: String(c.season_name || ''),
        gender: String(c.competition_gender || 'male'),
        hasSpatialXy: true,
        matchUpdated: String(c.match_updated || '').slice(0, 10),
      });
      if (unique.length >= 20) break;
    }

    return setCached(
      key,
      {
        health: {
          id: 'statsbomb_open',
          status: 'online',
          httpStatus: res.status,
          latencyMs: res.latencyMs,
          recordsCount: arr.length,
          checkedAt,
        },
        competitions: unique,
      },
      60 * 60 * 1000
    );
  } catch (err) {
    return {
      health: {
        id: 'statsbomb_open',
        status: 'degraded',
        httpStatus: null,
        latencyMs: 0,
        recordsCount: 0,
        checkedAt,
        error: err instanceof Error ? err.message : 'Erreur StatsBomb Open Data',
      },
      competitions: [],
    };
  }
}

export async function fetchEspnLeagueLeaders(leagueSlug = 'eng.1'): Promise<{
  health: ProviderHealthStatus;
  leagueSlug: string;
  seasonName: string;
  leaders: LeagueLeaderRow[];
}> {
  const allowed = new Set([
    'eng.1',
    'esp.1',
    'ita.1',
    'ger.1',
    'fra.1',
    'uefa.champions',
  ]);
  const safeSlug = allowed.has(leagueSlug) ? leagueSlug : 'eng.1';
  const key = `espn_leaders_${safeSlug}`;
  const cached = getCached<{
    health: ProviderHealthStatus;
    leagueSlug: string;
    seasonName: string;
    leaders: LeagueLeaderRow[];
  }>(key);
  if (cached) return cached;

  const checkedAt = new Date().toISOString();
  try {
    const res = await timedFetch(
      `https://site.api.espn.com/apis/site/v2/sports/soccer/${safeSlug}/statistics`,
      8000
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = JSON.parse(res.text);
    const stats = Array.isArray(json.stats) ? json.stats : [];
    const leaders: LeagueLeaderRow[] = [];

    for (const block of stats.slice(0, 2)) {
      const catName = String(block.displayName || block.name || 'Classement');
      const items = Array.isArray(block.leaders) ? block.leaders : [];
      items.slice(0, 8).forEach((entry: any, i: number) => {
        leaders.push({
          category: catName,
          rank: i + 1,
          player: String(entry.athlete?.displayName || entry.athlete?.shortName || 'Joueur'),
          team: String(entry.team?.displayName || entry.athlete?.team?.displayName || ''),
          value: String(entry.displayValue ?? entry.value ?? '—'),
        });
      });
    }

    return setCached(
      key,
      {
        health: {
          id: 'espn_core_open',
          status: 'online',
          httpStatus: res.status,
          latencyMs: res.latencyMs,
          recordsCount: leaders.length,
          checkedAt,
        },
        leagueSlug: safeSlug,
        seasonName: String(json.season?.displayName || safeSlug),
        leaders,
      },
      15 * 60 * 1000
    );
  } catch (err) {
    return {
      health: {
        id: 'espn_core_open',
        status: 'degraded',
        httpStatus: null,
        latencyMs: 0,
        recordsCount: 0,
        checkedAt,
        error: err instanceof Error ? err.message : 'Erreur ESPN Core Leaders',
      },
      leagueSlug: safeSlug,
      seasonName: safeSlug,
      leaders: [],
    };
  }
}

export async function fetchOpenMeteoVenueWeather(
  latitude = 51.5549,
  longitude = -0.1084,
  venue = 'Emirates Stadium, Londres'
): Promise<{
  health: ProviderHealthStatus;
  weather: WeatherContextPayload | null;
}> {
  const lat = Number.isFinite(latitude) ? Number(latitude.toFixed(4)) : 51.5549;
  const lon = Number.isFinite(longitude) ? Number(longitude.toFixed(4)) : -0.1084;
  const key = `meteo_${lat}_${lon}`;
  const cached = getCached<{ health: ProviderHealthStatus; weather: WeatherContextPayload | null }>(key);
  if (cached) return cached;

  const checkedAt = new Date().toISOString();
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,precipitation,wind_speed_10m`;
    const res = await timedFetch(url, 7000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = JSON.parse(res.text);
    const cur = json.current || {};
    const weather: WeatherContextPayload = {
      venue,
      latitude: lat,
      longitude: lon,
      temperatureC: Number.isFinite(Number(cur.temperature_2m)) ? Number(cur.temperature_2m) : null,
      precipitationMm: Number.isFinite(Number(cur.precipitation)) ? Number(cur.precipitation) : null,
      windSpeedKmh: Number.isFinite(Number(cur.wind_speed_10m)) ? Number(cur.wind_speed_10m) : null,
      observedAt: String(cur.time || checkedAt),
    };

    return setCached(
      key,
      {
        health: {
          id: 'open_meteo_context',
          status: 'online',
          httpStatus: res.status,
          latencyMs: res.latencyMs,
          recordsCount: 1,
          checkedAt,
        },
        weather,
      },
      10 * 60 * 1000
    );
  } catch (err) {
    return {
      health: {
        id: 'open_meteo_context',
        status: 'degraded',
        httpStatus: null,
        latencyMs: 0,
        recordsCount: 0,
        checkedAt,
        error: err instanceof Error ? err.message : 'Erreur Open-Meteo',
      },
      weather: null,
    };
  }
}

export async function fetchUnderstatHealth(): Promise<ProviderHealthStatus> {
  const key = 'understat_health';
  const cached = getCached<ProviderHealthStatus>(key);
  if (cached) return cached;

  const checkedAt = new Date().toISOString();
  try {
    const res = await timedFetch('https://understat.com/league/EPL', 8000);
    const hasData = res.ok && (res.text.includes('datesData') || res.text.includes('teamsData') || res.text.includes('Understat'));
    const status: ProviderHealthStatus = {
      id: 'understat_xg',
      status: hasData ? 'online' : 'degraded',
      httpStatus: res.status,
      latencyMs: res.latencyMs,
      recordsCount: hasData ? 1 : 0,
      checkedAt,
      ...(hasData ? {} : { error: `HTTP ${res.status}` }),
    };
    return setCached(key, status, 30 * 60 * 1000);
  } catch (err) {
    return {
      id: 'understat_xg',
      status: 'degraded',
      httpStatus: null,
      latencyMs: 0,
      recordsCount: 0,
      checkedAt,
      error: err instanceof Error ? err.message : 'Erreur Understat',
    };
  }
}

export async function searchOpenClubProfile(rawQuery: string): Promise<OpenClubProfileResult> {
  const query = rawQuery.trim().slice(0, 60) || 'Arsenal';
  const key = `club_profile_${query.toLowerCase()}`;
  const cached = getCached<OpenClubProfileResult>(key);
  if (cached) return cached;

  const encoded = encodeURIComponent(query);
  const [sdbRes, wikiRes] = await Promise.allSettled([
    timedFetch(`https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t=${encoded}`, 8000),
    timedFetch(
      `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encoded}&language=fr&limit=4&format=json`,
      7000
    ),
  ]);

  let theSportsDb: OpenClubProfileResult['theSportsDb'] = null;
  if (sdbRes.status === 'fulfilled' && sdbRes.value.ok) {
    try {
      const json = JSON.parse(sdbRes.value.text);
      const t = Array.isArray(json.teams) ? json.teams[0] : null;
      if (t) {
        theSportsDb = {
          name: String(t.strTeam || query),
          shortName: String(t.strTeamShort || ''),
          league: String(t.strLeague || ''),
          country: String(t.strCountry || ''),
          formedYear: String(t.intFormedYear || '—'),
          stadium: String(t.strStadium || '—'),
          stadiumCapacity: String(t.intStadiumCapacity || '—'),
          stadiumLocation: String(t.strLocation || t.strStadiumLocation || '—'),
          colors: [t.strColour1, t.strColour2].filter(Boolean).join(' / ') || '—',
          badgeUrl: typeof t.strBadge === 'string' && t.strBadge.startsWith('https://') ? t.strBadge : null,
          website: String(t.strWebsite || ''),
          description: String(t.strDescriptionFR || t.strDescriptionEN || '').slice(0, 320),
        };
      }
    } catch {
      theSportsDb = null;
    }
  }

  let wikidata: OpenClubProfileResult['wikidata'] = [];
  if (wikiRes.status === 'fulfilled' && wikiRes.value.ok) {
    try {
      const json = JSON.parse(wikiRes.value.text);
      const list = Array.isArray(json.search) ? json.search : [];
      wikidata = list.map((item: any) => ({
        id: String(item.id || ''),
        label: String(item.label || ''),
        description: String(item.description || ''),
        url: String(item.concepturi || `https://www.wikidata.org/wiki/${item.id}`),
      }));
    } catch {
      wikidata = [];
    }
  }

  const weatherPack = await fetchOpenMeteoVenueWeather(
    51.5549,
    -0.1084,
    theSportsDb?.stadium && theSportsDb.stadium !== '—' ? theSportsDb.stadium : 'Londres (Référence)'
  );

  return setCached(
    key,
    {
      query,
      theSportsDb,
      wikidata,
      weather: weatherPack.weather,
      fetchedAt: new Date().toISOString(),
    },
    20 * 60 * 1000
  );
}

async function probeTheSportsDbAndWikidata(): Promise<[ProviderHealthStatus, ProviderHealthStatus]> {
  const key = 'sdb_wiki_health';
  const cached = getCached<[ProviderHealthStatus, ProviderHealthStatus]>(key);
  if (cached) return cached;

  const checkedAt = new Date().toISOString();
  const [sdb, wiki] = await Promise.allSettled([
    timedFetch('https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t=Arsenal', 8000),
    timedFetch(
      'https://www.wikidata.org/w/api.php?action=wbsearchentities&search=Arsenal%20F.C.&language=fr&limit=2&format=json',
      7000
    ),
  ]);

  const sdbHealth: ProviderHealthStatus =
    sdb.status === 'fulfilled' && sdb.value.ok
      ? {
          id: 'thesportsdb_open',
          status: 'online',
          httpStatus: sdb.value.status,
          latencyMs: sdb.value.latencyMs,
          recordsCount: 1,
          checkedAt,
        }
      : {
          id: 'thesportsdb_open',
          status: 'degraded',
          httpStatus: sdb.status === 'fulfilled' ? sdb.value.status : null,
          latencyMs: 0,
          recordsCount: 0,
          checkedAt,
          error: sdb.status === 'rejected' ? 'Erreur réseau' : `HTTP ${sdb.value.status}`,
        };

  const wikiHealth: ProviderHealthStatus =
    wiki.status === 'fulfilled' && wiki.value.ok
      ? {
          id: 'wikidata_open',
          status: 'online',
          httpStatus: wiki.value.status,
          latencyMs: wiki.value.latencyMs,
          recordsCount: 2,
          checkedAt,
        }
      : {
          id: 'wikidata_open',
          status: 'degraded',
          httpStatus: wiki.status === 'fulfilled' ? wiki.value.status : null,
          latencyMs: 0,
          recordsCount: 0,
          checkedAt,
          error: wiki.status === 'rejected' ? 'Erreur réseau' : `HTTP ${wiki.value.status}`,
        };

  return setCached(key, [sdbHealth, wikiHealth], 30 * 60 * 1000);
}

export async function getOpenDataHubSnapshot() {
  const [fpl, openLiga, fdCoUk, openFootball, statsBomb, espnLeaders, meteo, understat, sdbWiki] =
    await Promise.all([
      fetchFplPlayersAndTeams(),
      fetchOpenLigaDbMatches(),
      fetchFootballDataCoUkSample(),
      fetchOpenFootballSample(),
      fetchStatsBombCompetitions(),
      fetchEspnLeagueLeaders('eng.1'),
      fetchOpenMeteoVenueWeather(51.5549, -0.1084, 'Emirates Stadium, Londres'),
      fetchUnderstatHealth(),
      probeTheSportsDbAndWikidata(),
    ]);

  const healthMap: Record<string, ProviderHealthStatus> = {
    [fpl.health.id]: fpl.health,
    [openLiga.health.id]: openLiga.health,
    [fdCoUk.health.id]: fdCoUk.health,
    [openFootball.health.id]: openFootball.health,
    [statsBomb.health.id]: statsBomb.health,
    [espnLeaders.health.id]: espnLeaders.health,
    [meteo.health.id]: meteo.health,
    [understat.id]: understat,
    [sdbWiki[0].id]: sdbWiki[0],
    [sdbWiki[1].id]: sdbWiki[1],
  };

  return {
    generatedAt: new Date().toISOString(),
    totalProviders: OPEN_DATA_PROVIDERS.length,
    onlineCount: Object.values(healthMap).filter((h) => h.status === 'online').length,
    categories: DATA_CATEGORIES,
    providers: OPEN_DATA_PROVIDERS.map((p) => ({
      ...p,
      health: healthMap[p.id] ?? null,
    })),
    samples: {
      fpl,
      openLiga,
      fdCoUk,
      openFootball,
      statsBomb,
      espnLeaders,
      weather: meteo.weather,
    },
  };
}
