import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CloudSun,
  Database,
  Globe2,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Trophy,
  Users,
} from 'lucide-react';
import { AutoScrollText } from './AutoScrollText';

interface ProviderHealthStatus {
  id: string;
  status: 'online' | 'degraded';
  httpStatus: number | null;
  latencyMs: number;
  recordsCount: number;
  checkedAt: string;
  error?: string;
}

interface DataCategoryMeta {
  id: string;
  label: string;
  shortLabel: string;
}

interface OpenProviderItem {
  id: string;
  name: string;
  shortName: string;
  cost: string;
  quota: string;
  coverage: string;
  dataAvailable: string;
  limitations: string;
  categories: string[];
  docsUrl: string;
  health: ProviderHealthStatus | null;
}

interface FplPlayerXgRow {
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

interface OpenLigaMatchRow {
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

interface HistoricalCsvMatchRow {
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

interface OpenFootballFixtureRow {
  round: string;
  date: string;
  homeTeam: string;
  awayTeam: string;
  scoreFt: string;
  scoreHt: string;
}

interface StatsBombCompetitionRow {
  competitionId: number;
  name: string;
  country: string;
  seasonName: string;
  gender: string;
  matchUpdated: string;
}

interface LeagueLeaderRow {
  category: string;
  rank: number;
  player: string;
  team: string;
  value: string;
}

interface WeatherContextPayload {
  venue: string;
  temperatureC: number | null;
  precipitationMm: number | null;
  windSpeedKmh: number | null;
  observedAt: string;
}

interface OpenClubProfileResult {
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
  wikidata: { id: string; label: string; description: string; url: string }[];
  weather: WeatherContextPayload | null;
}

interface OpenDataSnapshot {
  generatedAt: string;
  totalProviders: number;
  onlineCount: number;
  categories: DataCategoryMeta[];
  providers: OpenProviderItem[];
  samples: {
    fpl: { topPlayers: FplPlayerXgRow[]; injuredPlayers: FplPlayerXgRow[] };
    openLiga: { matches: OpenLigaMatchRow[] };
    fdCoUk: { rows: HistoricalCsvMatchRow[] };
    openFootball: { leagueName: string; fixtures: OpenFootballFixtureRow[] };
    statsBomb: { competitions: StatsBombCompetitionRow[] };
    espnLeaders: { leagueSlug: string; seasonName: string; leaders: LeagueLeaderRow[] };
    weather: WeatherContextPayload | null;
  };
}

type ExplorerTab = 'xg' | 'events' | 'history' | 'club' | 'tracking' | 'leaders';

const LEADER_LEAGUES = [
  { slug: 'eng.1', label: 'Premier League' },
  { slug: 'esp.1', label: 'LaLiga' },
  { slug: 'ita.1', label: 'Serie A' },
  { slug: 'ger.1', label: 'Bundesliga' },
  { slug: 'fra.1', label: 'Ligue 1' },
  { slug: 'uefa.champions', label: 'Champions League' },
];

const QUICK_CLUBS = ['Arsenal', 'Real Madrid', 'Paris SG', 'Barcelona', 'Liverpool', 'Bayern Munich'];

export const OpenDataProvidersPanel: React.FC = () => {
  const [snapshot, setSnapshot] = useState<OpenDataSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [explorerTab, setExplorerTab] = useState<ExplorerTab>('xg');

  // Club search state (TheSportsDB + Wikidata + Open-Meteo)
  const [clubQuery, setClubQuery] = useState('Arsenal');
  const [clubResult, setClubResult] = useState<OpenClubProfileResult | null>(null);
  const [clubLoading, setClubLoading] = useState(false);

  // League leaders state (ESPN Core)
  const [leaderLeague, setLeaderLeague] = useState('eng.1');
  const [leadersData, setLeadersData] = useState<{
    seasonName: string;
    leaders: LeagueLeaderRow[];
  } | null>(null);
  const [leadersLoading, setLeadersLoading] = useState(false);

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/data-providers/open');
      if (!res.ok) throw new Error('Impossible de charger les fournisseurs ouverts.');
      const data = (await res.json()) as OpenDataSnapshot;
      setSnapshot(data);
      setLeadersData({
        seasonName: data.samples.espnLeaders.seasonName,
        leaders: data.samples.espnLeaders.leaders,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur réseau.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot]);

  const loadClubProfile = useCallback(async (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setClubLoading(true);
    try {
      const res = await fetch(`/api/data-providers/club?name=${encodeURIComponent(clean)}`);
      if (res.ok) {
        setClubResult((await res.json()) as OpenClubProfileResult);
      }
    } finally {
      setClubLoading(false);
    }
  }, []);

  useEffect(() => {
    if (explorerTab === 'club' && !clubResult) {
      loadClubProfile('Arsenal');
    }
  }, [explorerTab, clubResult, loadClubProfile]);

  const handleSelectLeaderLeague = async (slug: string) => {
    setLeaderLeague(slug);
    setLeadersLoading(true);
    try {
      const res = await fetch(`/api/data-providers/leaders?league=${encodeURIComponent(slug)}`);
      if (res.ok) {
        const data = await res.json();
        setLeadersData({ seasonName: data.seasonName, leaders: data.leaders || [] });
      }
    } finally {
      setLeadersLoading(false);
    }
  };

  const filteredProviders = useMemo(() => {
    if (!snapshot) return [];
    if (activeCategory === 'all') return snapshot.providers;
    return snapshot.providers.filter((p) => p.categories.includes(activeCategory));
  }, [snapshot, activeCategory]);

  const categoryLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of snapshot?.categories ?? []) {
      map.set(c.id, c.shortLabel);
    }
    return map;
  }, [snapshot]);

  return (
    <section className="space-y-6 md:space-y-8 pt-4 border-t border-slate-200 dark:border-emerald-200/12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2.5">
          <div className="inline-flex items-center gap-2 rounded-lg bg-emerald-100 dark:bg-[#00FF85]/12 text-neon-green typo-badge">
            <Globe2 className="w-4 h-4" />
            <span>10 nouveaux fournisseurs · 0 € · sans clé API</span>
          </div>
          <h2 className="typo-h2 text-heading-gradient">
            Hub de données sportives ouvertes
          </h2>
          <p className="typo-body max-w-3xl">
            Agrégation en direct de <strong className="text-[var(--text-primary)]">10 sources publiques</strong> (en plus du flux ESPN principal) :
            matchs, événements, <strong className="text-neon-green">xG/xA joueurs</strong>, tracking spatial X/Y, profils clubs,
            météo de stade, cotes historiques et classements.
          </p>
        </div>

        <button
          type="button"
          onClick={loadSnapshot}
          disabled={loading}
          className="btn-3d btn-3d-navy inline-flex items-center gap-2 px-5 py-3 rounded-xl typo-btn self-start shrink-0 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-5 h-5 text-neon-green ${loading ? 'animate-spin' : ''}`} />
          <span>Actualiser</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-emerald-200/12 rounded-xl p-5 space-y-1.5">
          <div className="text-[13px] font-mono uppercase tracking-[0.08em] font-bold text-secondary-ink">
            Sources en ligne
          </div>
          <div className="typo-stat text-neon-green">
            {snapshot ? `${snapshot.onlineCount}/${snapshot.totalProviders}` : '—'}
          </div>
        </div>
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-emerald-200/12 rounded-xl p-5 space-y-1.5">
          <div className="text-[13px] font-mono uppercase tracking-[0.08em] font-bold text-secondary-ink">
            Catégories couvertes
          </div>
          <div className="typo-stat text-[var(--text-primary)]">12/12</div>
        </div>
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-emerald-200/12 rounded-xl p-5 space-y-1.5">
          <div className="text-[13px] font-mono uppercase tracking-[0.08em] font-bold text-secondary-ink">
            Budget API requis
          </div>
          <div className="typo-stat text-accent-gold">0 €</div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-400/35 text-[15px] text-rose-800 dark:text-rose-100">
          {error}
        </div>
      )}

      {loading && !snapshot ? (
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-emerald-200/12 rounded-xl p-10 text-center space-y-3">
          <Loader2 className="w-7 h-7 animate-spin text-neon-green mx-auto" />
          <p className="typo-body">Interrogation des 10 fournisseurs sportifs ouverts en cours...</p>
        </div>
      ) : snapshot ? (
        <>
          {/* Category Filter Chips */}
          <div className="space-y-3">
            <div className="text-[14px] font-bold uppercase tracking-[0.06em] text-secondary-ink">
              Filtrer par type de données
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className={`px-3.5 py-2 rounded-lg text-[14px] font-bold cursor-pointer transition-colors ${
                  activeCategory === 'all'
                    ? 'bg-[#00A859] dark:bg-[#00FF85] text-white dark:text-[#07120D]'
                    : 'bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-emerald-200/15 text-secondary-ink hover:text-[var(--text-primary)]'
                }`}
              >
                Tous ({snapshot.providers.length})
              </button>
              {snapshot.categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`px-3.5 py-2 rounded-lg text-[14px] font-bold cursor-pointer transition-colors ${
                    activeCategory === cat.id
                      ? 'bg-[#00A859] dark:bg-[#00FF85] text-white dark:text-[#07120D]'
                      : 'bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-emerald-200/15 text-secondary-ink hover:text-[var(--text-primary)]'
                  }`}
                >
                  {cat.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* 10 Open Providers Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredProviders.map((prov) => {
              const isOnline = prov.health?.status === 'online';
              return (
                <div
                  key={prov.id}
                  className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-emerald-200/12 rounded-xl p-5 space-y-3 card-3d"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-[19px] font-bold text-[var(--text-primary)] leading-snug">
                        {prov.name}
                      </h3>
                      <div className="text-[14px] font-semibold text-accent-gold mt-0.5">
                        {prov.cost}
                      </div>
                    </div>
                    <span
                      className={`typo-badge rounded-lg shrink-0 ${
                        isOnline
                          ? 'bg-emerald-100 dark:bg-[#00FF85]/15 text-neon-green'
                          : 'bg-amber-100 dark:bg-amber-400/15 text-amber-800 dark:text-[#D4AF37]'
                      }`}
                    >
                      {isOnline ? `EN LIGNE · ${prov.health?.latencyMs ?? 0} ms` : 'DÉGRADÉ'}
                    </span>
                  </div>

                  <p className="text-[15px] text-secondary-ink leading-relaxed">
                    {prov.dataAvailable}
                  </p>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {prov.categories.map((cid) => (
                      <span
                        key={cid}
                        className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-white/[0.06] text-[12px] font-mono font-bold uppercase tracking-[0.06em] text-secondary-ink"
                      >
                        {categoryLabelMap.get(cid) ?? cid}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Interactive Live Explorer */}
          <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-emerald-200/12 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Database className="w-6 h-6 text-neon-green shrink-0" />
                <h3 className="typo-h3 text-[var(--text-primary)]">
                  Explorateur en direct des flux ouverts
                </h3>
              </div>
              {snapshot.samples.weather && (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-[14px] font-mono font-bold text-[var(--text-primary)]">
                  <CloudSun className="w-4 h-4 text-accent-gold" />
                  <span>
                    Londres {snapshot.samples.weather.temperatureC ?? '—'}°C · Vent{' '}
                    {snapshot.samples.weather.windSpeedKmh ?? '—'} km/h
                  </span>
                </div>
              )}
            </div>

            {/* Explorer Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-emerald-200/10 pb-3">
              {(
                [
                  { id: 'xg', label: 'xG & Joueurs (FPL)', icon: Activity },
                  { id: 'events', label: 'Événements (OpenLigaDB)', icon: Trophy },
                  { id: 'history', label: 'Historique & Cotes', icon: Database },
                  { id: 'club', label: 'Profil Club & Météo', icon: MapPin },
                  { id: 'tracking', label: 'Tracking X/Y & Archives', icon: Globe2 },
                  { id: 'leaders', label: 'Buteurs & Passeurs', icon: Users },
                ] as { id: ExplorerTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
              ).map((t) => {
                const Icon = t.icon;
                const active = explorerTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setExplorerTab(t.id)}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-[15px] font-bold cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#00A859] dark:bg-[#00FF85] text-white dark:text-[#07120D]'
                        : 'bg-slate-100 dark:bg-white/[0.05] text-secondary-ink hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Tab 1: FPL xG, xA, Injuries */}
            {explorerTab === 'xg' && (
              <div className="space-y-5">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-emerald-200/12 text-[13px] font-mono uppercase tracking-[0.06em] font-bold text-secondary-ink">
                        <th className="py-3 pr-4">Joueur</th>
                        <th className="py-3 px-3">Club</th>
                        <th className="py-3 px-3 text-right">Buts / PD</th>
                        <th className="py-3 px-3 text-right">xG</th>
                        <th className="py-3 px-3 text-right">xA</th>
                        <th className="py-3 pl-3 text-right">xGI</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-emerald-200/10 text-[15px]">
                      {snapshot.samples.fpl.topPlayers.map((p) => (
                        <tr key={p.id}>
                          <td className="py-3 pr-4 font-bold text-[var(--text-primary)]">
                            {p.name}{' '}
                            <span className="text-[12px] font-mono text-secondary-ink">{p.position}</span>
                          </td>
                          <td className="py-3 px-3 text-secondary-ink">{p.team}</td>
                          <td className="py-3 px-3 text-right typo-table-num text-[var(--text-primary)]">
                            {p.goals} / {p.assists}
                          </td>
                          <td className="py-3 px-3 text-right typo-table-num text-neon-green font-bold">
                            {p.xg.toFixed(2)}
                          </td>
                          <td className="py-3 px-3 text-right typo-table-num text-secondary-ink">
                            {p.xa.toFixed(2)}
                          </td>
                          <td className="py-3 pl-3 text-right typo-table-num text-accent-gold font-bold">
                            {p.xgi.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {snapshot.samples.fpl.injuredPlayers.length > 0 && (
                  <div className="space-y-2.5 pt-2">
                    <div className="text-[14px] font-bold uppercase tracking-[0.06em] text-accent-gold">
                      Infirmerie & suspensions actives (FPL)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {snapshot.samples.fpl.injuredPlayers.slice(0, 6).map((p) => (
                        <div
                          key={p.id}
                          className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-amber-400/20"
                        >
                          <div className="font-bold text-[15px] text-[var(--text-primary)]">
                            {p.name} <span className="text-secondary-ink font-medium">· {p.team}</span>
                          </div>
                          <div className="text-[14px] text-secondary-ink mt-1 leading-snug">{p.news}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Tab 2: OpenLigaDB Events */}
            {explorerTab === 'events' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {snapshot.samples.openLiga.matches.map((m) => (
                  <div
                    key={m.matchId}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-emerald-200/12 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[13px] font-mono text-secondary-ink">
                      <span>{m.matchday}</span>
                      <span>{m.venue}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <AutoScrollText
                        className="font-bold text-[17px] text-[var(--text-primary)] flex-1"
                        title={`${m.homeTeam} vs ${m.awayTeam}`}
                      >
                        {m.homeTeam} vs {m.awayTeam}
                      </AutoScrollText>
                      <span className="typo-table-num font-bold text-neon-green shrink-0">
                        {m.scoreFull} <span className="text-secondary-ink text-[13px]">(MT {m.scoreHalf})</span>
                      </span>
                    </div>
                    {m.goals.length > 0 && (
                      <div className="pt-2 border-t border-slate-200 dark:border-emerald-200/10 flex flex-wrap gap-1.5">
                        {m.goals.slice(0, 6).map((g, i) => (
                          <span
                            key={i}
                            className="px-2 py-1 rounded bg-white dark:bg-white/[0.06] text-[13px] text-secondary-ink"
                          >
                            <strong className="font-mono text-neon-green">{g.minute ?? '?'}'</strong>{' '}
                            {g.scorer}
                            {g.isPenalty ? ' (P)' : g.isOwnGoal ? ' (CSC)' : ''}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Tab 3: Historical CSV & Closing Odds (football-data.co.uk) */}
            {explorerTab === 'history' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-emerald-200/12 text-[13px] font-mono uppercase tracking-[0.06em] font-bold text-secondary-ink">
                      <th className="py-3 pr-3">Date</th>
                      <th className="py-3 px-3">Match</th>
                      <th className="py-3 px-3 text-center">FT (MT)</th>
                      <th className="py-3 px-3">Arbitre</th>
                      <th className="py-3 px-3 text-center">Tirs / Cadrés</th>
                      <th className="py-3 px-3 text-center">Corners</th>
                      <th className="py-3 pl-3 text-right">Cotes 1X2 (B365)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-emerald-200/10 text-[15px]">
                    {snapshot.samples.fdCoUk.rows.map((r, idx) => (
                      <tr key={idx}>
                        <td className="py-3 pr-3 typo-table-num text-secondary-ink whitespace-nowrap">{r.date}</td>
                        <td className="py-3 px-3 font-bold text-[var(--text-primary)] whitespace-nowrap">
                          {r.homeTeam} – {r.awayTeam}
                        </td>
                        <td className="py-3 px-3 text-center typo-table-num text-neon-green font-bold whitespace-nowrap">
                          {r.scoreFt} <span className="text-secondary-ink text-[13px]">({r.scoreHt})</span>
                        </td>
                        <td className="py-3 px-3 text-secondary-ink whitespace-nowrap">{r.referee}</td>
                        <td className="py-3 px-3 text-center typo-table-num text-[var(--text-primary)] whitespace-nowrap">
                          {r.shots} ({r.shotsOnTarget})
                        </td>
                        <td className="py-3 px-3 text-center typo-table-num text-secondary-ink whitespace-nowrap">
                          {r.corners}
                        </td>
                        <td className="py-3 pl-3 text-right typo-table-num text-accent-gold font-bold whitespace-nowrap">
                          {r.oddHome ?? '—'} / {r.oddDraw ?? '—'} / {r.oddAway ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Tab 4: Club Profile Search (TheSportsDB + Wikidata + Open-Meteo) */}
            {explorerTab === 'club' && (
              <div className="space-y-5">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadClubProfile(clubQuery);
                  }}
                  className="flex flex-col sm:flex-row gap-3"
                >
                  <div className="relative flex-1">
                    <Search className="w-5 h-5 text-secondary-ink absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={clubQuery}
                      onChange={(e) => setClubQuery(e.target.value)}
                      placeholder="Rechercher un club (ex. Real Madrid, Arsenal, PSG...)"
                      className="w-full pl-11 pr-4 py-3 rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-emerald-200/20 text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#00A859] dark:focus:border-[#00FF85]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={clubLoading}
                    className="btn-3d btn-3d-emerald px-6 py-3 rounded-xl typo-btn cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    {clubLoading ? 'Recherche...' : 'Rechercher'}
                  </button>
                </form>

                <div className="flex flex-wrap gap-2">
                  {QUICK_CLUBS.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => {
                        setClubQuery(name);
                        loadClubProfile(name);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-[14px] font-semibold text-secondary-ink hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {name}
                    </button>
                  ))}
                </div>

                {clubLoading ? (
                  <div className="py-6 text-center typo-body">Chargement du profil club...</div>
                ) : clubResult?.theSportsDb ? (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-8 p-5 rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-emerald-200/12 space-y-4">
                      <div className="flex items-center gap-4">
                        {clubResult.theSportsDb.badgeUrl && (
                          <img
                            src={clubResult.theSportsDb.badgeUrl}
                            alt={clubResult.theSportsDb.name}
                            className="w-16 h-16 object-contain shrink-0"
                          />
                        )}
                        <div>
                          <h4 className="typo-h3 text-[var(--text-primary)]">{clubResult.theSportsDb.name}</h4>
                          <div className="text-[15px] font-semibold text-neon-green">
                            {clubResult.theSportsDb.league} · {clubResult.theSportsDb.country}
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[14px]">
                        <div>
                          <div className="text-secondary-ink">Stade</div>
                          <div className="font-bold text-[var(--text-primary)]">{clubResult.theSportsDb.stadium}</div>
                        </div>
                        <div>
                          <div className="text-secondary-ink">Capacité</div>
                          <div className="typo-table-num font-bold text-[var(--text-primary)]">
                            {clubResult.theSportsDb.stadiumCapacity}
                          </div>
                        </div>
                        <div>
                          <div className="text-secondary-ink">Fondé en</div>
                          <div className="typo-table-num font-bold text-accent-gold">
                            {clubResult.theSportsDb.formedYear}
                          </div>
                        </div>
                        <div>
                          <div className="text-secondary-ink">Couleurs</div>
                          <div className="font-bold text-[var(--text-primary)]">{clubResult.theSportsDb.colors}</div>
                        </div>
                      </div>
                      {clubResult.theSportsDb.description && (
                        <p className="typo-body">{clubResult.theSportsDb.description}…</p>
                      )}
                    </div>

                    <div className="lg:col-span-4 space-y-3">
                      <div className="text-[14px] font-bold uppercase tracking-[0.06em] text-secondary-ink">
                        Entités Wikidata
                      </div>
                      {clubResult.wikidata.length === 0 ? (
                        <p className="text-[15px] text-secondary-ink">Aucune entrée associée.</p>
                      ) : (
                        clubResult.wikidata.map((w) => (
                          <a
                            key={w.id}
                            href={w.url}
                            target="_blank"
                            rel="noreferrer"
                            className="block p-3.5 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-emerald-200/12 hover:border-[#00FF85]/50 transition-colors"
                          >
                            <div className="font-bold text-[15px] text-[var(--text-primary)]">
                              {w.label} <span className="font-mono text-[12px] text-neon-green">{w.id}</span>
                            </div>
                            <div className="text-[14px] text-secondary-ink mt-0.5">{w.description || 'Entité sportive'}</div>
                          </a>
                        ))
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="typo-body">Aucun club trouvé pour « {clubQuery} ».</p>
                )}
              </div>
            )}

            {/* Tab 5: StatsBomb Spatial X/Y & OpenFootball */}
            {explorerTab === 'tracking' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <div className="text-[14px] font-bold uppercase tracking-[0.06em] text-neon-green">
                    StatsBomb Open Data — Compétitions spatialisées (X/Y)
                  </div>
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {snapshot.samples.statsBomb.competitions.map((c, i) => (
                      <div
                        key={`${c.competitionId}-${c.seasonName}-${i}`}
                        className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-emerald-200/10 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="font-bold text-[15px] text-[var(--text-primary)]">{c.name}</div>
                          <div className="text-[13px] text-secondary-ink">
                            {c.country} · Saison {c.seasonName}
                          </div>
                        </div>
                        <span className="typo-badge rounded bg-emerald-100 dark:bg-[#00FF85]/15 text-neon-green shrink-0">
                          X/Y + xG
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="text-[14px] font-bold uppercase tracking-[0.06em] text-accent-gold">
                    OpenFootball — {snapshot.samples.openFootball.leagueName}
                  </div>
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {snapshot.samples.openFootball.fixtures.map((f, i) => (
                      <div
                        key={i}
                        className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-emerald-200/10 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="font-bold text-[15px] text-[var(--text-primary)]">
                            {f.homeTeam} vs {f.awayTeam}
                          </div>
                          <div className="text-[13px] text-secondary-ink">
                            {f.round} · {f.date}
                          </div>
                        </div>
                        <div className="typo-table-num font-bold text-[var(--text-primary)] shrink-0">
                          {f.scoreFt}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 6: ESPN League Leaders */}
            {explorerTab === 'leaders' && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {LEADER_LEAGUES.map((lg) => (
                    <button
                      key={lg.slug}
                      type="button"
                      onClick={() => handleSelectLeaderLeague(lg.slug)}
                      className={`px-3.5 py-2 rounded-lg text-[14px] font-bold cursor-pointer ${
                        leaderLeague === lg.slug
                          ? 'bg-[#00A859] dark:bg-[#00FF85] text-white dark:text-[#07120D]'
                          : 'bg-slate-100 dark:bg-white/[0.06] text-secondary-ink hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {lg.label}
                    </button>
                  ))}
                </div>

                {leadersLoading ? (
                  <div className="py-6 text-center typo-body">Chargement des leaders...</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-emerald-200/12 text-[13px] font-mono uppercase tracking-[0.06em] font-bold text-secondary-ink">
                          <th className="py-3 pr-3">#</th>
                          <th className="py-3 px-3">Catégorie</th>
                          <th className="py-3 px-3">Joueur</th>
                          <th className="py-3 px-3">Équipe</th>
                          <th className="py-3 pl-3 text-right">Valeur</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-emerald-200/10 text-[15px]">
                        {(leadersData?.leaders ?? []).map((row, i) => (
                          <tr key={i}>
                            <td className="py-3 pr-3 typo-table-num text-secondary-ink">{row.rank}</td>
                            <td className="py-3 px-3 text-secondary-ink">{row.category}</td>
                            <td className="py-3 px-3 font-bold text-[var(--text-primary)]">{row.player}</td>
                            <td className="py-3 px-3 text-secondary-ink">{row.team}</td>
                            <td className="py-3 pl-3 text-right typo-table-num font-bold text-neon-green">
                              {row.value}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      ) : null}
    </section>
  );
};
