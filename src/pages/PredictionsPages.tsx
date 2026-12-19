import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Crown, Flame, Plus, Search, Trash2 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ClubBadge } from '../components/ClubBadge';
import { AutoScrollText } from '../components/AutoScrollText';
import { ColoredProse } from '../components/ColoredProse';
import { VipLockGate } from '../components/VipLockGate';
import { LiveMatchItem, useFootballData } from '../context/FootballDataContext';
import { useTheme } from '../context/ThemeContext';
import { authFetch } from '../lib/firebase';
import { PageId } from '../types/kovix';

interface VipPicksProps {
  onSelectMatch: (matchId: string) => void;
  onNavigate: (page: PageId) => void;
  hasVipAccess: boolean;
}

interface CouponsProps {
  onNavigate: (page: PageId) => void;
  hasVipAccess: boolean;
}

interface ServerPredictionItem {
  id: number;
  matchId: string;
  tier: 'free' | 'vip';
  competitionName: string;
  matchLabel: string;
  homeTeamName?: string;
  awayTeamName?: string;
  homeCode?: string;
  awayCode?: string;
  homeLogoUrl?: string | null;
  awayLogoUrl?: string | null;
  kickoff: string;
  finalScore: string | null;
  market: string;
  selection: string;
  probability: number;
  referenceOdd: number | null;
  confidence: string;
  explanation: string;
  status: string;
  rawStatus: string;
  modelName: string;
  brierScore: number | null;
  markets?: {
    marketName: string;
    selectionName: string;
    modelProbability: number;
    impliedProbability: number | null;
    bookmakerOdd: number | null;
    theoreticalEdge: number | null;
  }[];
}

interface ServerCouponItem {
  id: number;
  title: string;
  tier: 'free' | 'vip';
  combinedProbability: number;
  combinedOdd: number | null;
  riskProfile: string;
  warningNote: string;
  createdAt: string;
  selections: {
    id: number;
    matchId: string;
    matchLabel: string;
    homeCode?: string;
    awayCode?: string;
    homeLogoUrl?: string | null;
    awayLogoUrl?: string | null;
    competition: string;
    market: string;
    selection: string;
    probability: number;
    odd: number | null;
  }[];
}

interface RadarPickRow {
  match: LiveMatchItem;
  marketName: string;
  selectionName: string;
  category?: string;
  probability: number;
  odd: number;
  isRealOdd: boolean;
  edge: number | null;
  score: number;
}

const CrossMatchTopRadar: React.FC<{
  mode: 'prono' | 'pro';
  onSelectMatch: (matchId: string) => void;
}> = ({ mode, onSelectMatch }) => {
  const { matches } = useFootballData();
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | 'results' | 'goals'>('all');
  const [oddBand, setOddBand] = useState<'sweet' | 'mid' | 'high'>('sweet');

  const rankedRows = useMemo(() => {
    const minProb = 50;
    const maxProb = mode === 'pro' ? 78 : 80;
    const minOdd = mode === 'pro' ? 1.3 : 1.25;
    const maxOdd = mode === 'pro' ? 2.35 : 2.2;

    const list: RadarPickRow[] = [];
    for (const m of matches) {
      if (m.status === 'finished' || !m.aiAnalysis?.dataReady) continue;
      const mkts = m.aiAnalysis.markets || [];

      for (const mk of mkts) {
        if (mk.category === 'half' || mk.selectionName === 'Match nul (X)') continue;
        const p = mk.modelProbability;
        const isRealOdd = mk.bookmakerOdd !== null && mk.bookmakerOdd > 1;
        const odd = isRealOdd
          ? mk.bookmakerOdd!
          : mk.fairOdd && mk.fairOdd > 1
          ? mk.fairOdd
          : Number((100 / Math.max(4, p)).toFixed(2));

        if (p < minProb || p > maxProb) continue;
        if (odd < minOdd || odd > maxOdd) continue;

        if (catFilter === 'results' && !(mk.category === 'results' || mk.marketName.includes('1X2') || mk.marketName.includes('Remboursé') || mk.marketName.includes('Double'))) {
          continue;
        }
        if (catFilter === 'goals' && !(mk.category === 'goals' || mk.category === 'combos' || mk.marketName.includes('Buts') || mk.marketName.includes('marquent') || mk.marketName.includes('Combo'))) {
          continue;
        }
        if (oddBand === 'mid' && (odd < 1.25 || odd > 1.55)) continue;
        if (oddBand === 'high' && odd < 1.5) continue;

        const q = search.trim().toLowerCase();
        if (q) {
          const hay = `${m.homeTeam.name} ${m.awayTeam.name} ${m.competitionName} ${mk.marketName} ${mk.selectionName}`.toLowerCase();
          if (!hay.includes(q)) continue;
        }

        const edge = mk.theoreticalEdge;
        let score = 100 - Math.abs(p - (mode === 'pro' ? 62 : 66)) * 0.85;
        score += 24 - Math.abs(odd - (mode === 'pro' ? 1.62 : 1.5)) * 12;
        if (isRealOdd) score += 16;
        if (edge !== null && edge > 0) score += edge * (mode === 'pro' ? 3.0 : 1.8);
        score += Math.min(12, (m.aiAnalysis.confidenceScore - 50) * 0.35);

        list.push({
          match: m,
          marketName: mk.marketName,
          selectionName: mk.selectionName,
          category: mk.category,
          probability: p,
          odd,
          isRealOdd,
          edge,
          score,
        });
      }
    }

    // Keep best 1-2 distinct picks per match so top list stays diverse across matches
    list.sort((a, b) => b.score - a.score);
    const perMatch = new Map<string, number>();
    const filtered: RadarPickRow[] = [];
    for (const row of list) {
      const count = perMatch.get(row.match.id) ?? 0;
      if (count >= 2) continue;
      perMatch.set(row.match.id, count + 1);
      filtered.push(row);
      if (filtered.length >= 24) break;
    }
    return filtered;
  }, [matches, mode, search, catFilter, oddBand]);

  return (
    <section
      className={`rounded-xl p-5 sm:p-6 space-y-5 border card-3d shadow-sm dark:shadow-none ${
        mode === 'pro'
          ? 'bg-gradient-to-br from-amber-50 via-white to-orange-50/70 border-amber-300 dark:from-amber-950/45 dark:via-[#0E1428] dark:to-[#080F1E] dark:border-[#D4AF37]/45'
          : 'bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 border-emerald-300 dark:from-emerald-950/45 dark:via-[#0B1528] dark:to-[#08101E] dark:border-emerald-400/35'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            {mode === 'pro' ? (
              <Crown className="w-5 h-5 text-amber-600 dark:text-[#FACC15]" />
            ) : (
              <Flame className="w-5 h-5 text-emerald-600 dark:text-[#4ADE80]" />
            )}
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              {mode === 'pro' ? (
                <>
                  Radar <span className="text-amber-700 dark:text-[#FACC15]">Top Pro</span> · Valeurs 1.30–2.35
                </>
              ) : (
                <>
                  Radar <span className="text-emerald-700 dark:text-[#4ADE80]">Top Pronostics</span> · Cibles 1.25–2.20
                </>
              )}
            </h2>
          </div>
          <p className="text-sm sm:text-[15px] text-slate-700 dark:text-white font-semibold mt-1">
            Probabilités <span className="text-emerald-700 dark:text-[#4ADE80] font-extrabold">50%–{mode === 'pro' ? '78%' : '80%'}</span> · Cotes{' '}
            <span className="text-amber-700 dark:text-[#FACC15] font-extrabold">≥ {mode === 'pro' ? '1.30' : '1.25'}</span> · Filtrage anti-petites cotes actif.
          </p>
        </div>

        <div className="relative w-full sm:w-68 shrink-0">
          <Search className="w-4 h-4 text-sky-600 dark:text-sky-300 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Club, ligue, marché..."
            className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-300/25 text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-300 focus:outline-none focus:border-[#22C55E]"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: 'Tous les marchés' },
            { id: 'results', label: 'Résultats & DNB' },
            { id: 'goals', label: 'Buts & Combos' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCatFilter(tab.id as any)}
              className={`btn-3d btn-3d-sm px-4 py-2 rounded-lg text-sm font-extrabold whitespace-nowrap shrink-0 cursor-pointer ${
                catFilter === tab.id
                  ? mode === 'pro'
                    ? 'btn-3d-gold'
                    : 'btn-3d-emerald'
                  : 'btn-3d-navy'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 font-mono text-xs sm:text-sm">
          {[
            { id: 'sweet', label: 'Cibles 1.25–2.20' },
            { id: 'mid', label: '1.25–1.55' },
            { id: 'high', label: '≥ 1.50' },
          ].map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setOddBand(b.id as any)}
              className={`btn-3d btn-3d-sm px-3 py-1.5 rounded-lg font-extrabold whitespace-nowrap shrink-0 cursor-pointer ${
                oddBand === b.id
                  ? 'btn-3d-sky'
                  : 'btn-3d-navy'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      {rankedRows.length === 0 ? (
        <div className="bg-white dark:bg-[#070C17] border border-slate-200 dark:border-sky-200/10 rounded-xl p-6 text-center text-sm text-slate-700 dark:text-white">
          Aucune sélection ne correspond à cette plage sur les matchs à venir actuels.
        </div>
      ) : (
        <div className="bg-white dark:bg-[#070C17] border border-slate-200 dark:border-sky-200/12 rounded-xl divide-y divide-slate-200 dark:divide-sky-200/10">
          {rankedRows.map((row, idx) => (
            <button
              key={`${row.match.id}-${row.selectionName}-${idx}`}
              type="button"
              onClick={() => onSelectMatch(row.match.id)}
              className="market-row-3d w-full px-4 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="flex items-center -space-x-1.5 shrink-0">
                  <ClubBadge logoUrl={row.match.homeTeam.logoUrl} name={row.match.homeTeam.name} code={row.match.homeTeam.code} size="xs" />
                  <ClubBadge logoUrl={row.match.awayTeam.logoUrl} name={row.match.awayTeam.name} code={row.match.awayTeam.code} size="xs" />
                </div>
                <div className="min-w-0 flex-1">
                  <AutoScrollText
                    className="text-xs sm:text-sm"
                    title={`${row.match.homeTeam.name} vs ${row.match.awayTeam.name} · ${row.match.competitionName}`}
                  >
                    <span className="text-sky-700 dark:text-sky-300 font-bold">{row.match.homeTeam.name}</span>
                    <span className="text-slate-400 dark:text-slate-300 mx-1">vs</span>
                    <span className="text-amber-700 dark:text-amber-300 font-bold">{row.match.awayTeam.name}</span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="text-slate-600 dark:text-slate-100">{row.match.competitionName}</span>
                  </AutoScrollText>
                  <AutoScrollText
                    className="font-display text-base font-bold text-slate-900 dark:text-white mt-0.5"
                    title={`${row.marketName} : ${row.selectionName}`}
                  >
                    <span className="text-violet-700 dark:text-violet-300 font-bold mr-1.5">{row.marketName} :</span>
                    {row.selectionName}
                  </AutoScrollText>
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0 font-mono tabular-nums">
                <div className="text-right">
                  <div className="text-xs text-slate-600 dark:text-slate-200">Proba</div>
                  <div className={`text-base font-bold ${row.probability >= 60 ? 'text-emerald-700 dark:text-[#4ADE80]' : 'text-amber-700 dark:text-[#FACC15]'}`}>
                    {row.probability.toFixed(0)}%
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-600 dark:text-slate-200">{row.isRealOdd ? 'Cote' : 'Fair IA'}</div>
                  <div
                    className={`px-3 py-1 rounded-md text-sm font-bold min-w-[60px] text-center ${
                      row.isRealOdd
                        ? 'bg-[#D4AF37] text-[#07090C]'
                        : 'bg-amber-100 border border-amber-400 text-amber-900 dark:bg-[#D4AF37]/20 dark:border-[#D4AF37]/45 dark:text-[#FDE68A]'
                    }`}
                  >
                    {row.odd.toFixed(2)}
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
};

const PickRowCard: React.FC<{
  pick: ServerPredictionItem;
  onSelectMatch: (matchId: string) => void;
  showMarkets?: boolean;
}> = ({ pick, onSelectMatch, showMarkets = false }) => {
  const fairFallback = Number((100 / Math.max(5, pick.probability)).toFixed(2));
  const hasRealOdd = pick.referenceOdd !== null && pick.referenceOdd > 1;
  return (
    <div className="bg-white dark:bg-gradient-to-br dark:from-[#0C162A] dark:to-[#08101E] border border-slate-200 dark:border-sky-300/25 rounded-xl p-5 sm:p-6 space-y-4 card-3d shadow-sm dark:shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-800 dark:text-white">
        <div>
          <span className="text-sky-700 dark:text-sky-300 font-extrabold">{pick.competitionName}</span>
          <span className="mx-1.5 text-slate-400" aria-hidden="true">·</span>
          <span className="text-slate-800 dark:text-white font-semibold">{pick.kickoff}</span>
          <span className="mx-1.5 text-slate-400" aria-hidden="true">·</span>
          <span className="font-mono text-violet-700 dark:text-violet-300 font-bold">{pick.modelName}</span>
        </div>
        <span
          className={`font-extrabold px-2.5 py-0.5 rounded-md text-xs sm:text-sm ${
            pick.status === 'Gagné'
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-[#4ADE80]'
              : pick.status === 'Perdu'
              ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
              : pick.status === 'Annulé'
              ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
              : 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300'
          }`}
        >
          {pick.status} {pick.finalScore ? `(${pick.finalScore})` : ''}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center -space-x-1.5 shrink-0">
            <ClubBadge logoUrl={pick.homeLogoUrl} name={pick.homeTeamName || 'Domicile'} code={pick.homeCode} size="sm" />
            <ClubBadge logoUrl={pick.awayLogoUrl} name={pick.awayTeamName || 'Extérieur'} code={pick.awayCode} size="sm" />
          </div>
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onSelectMatch(pick.matchId)}
              className="w-full text-lg sm:text-xl font-display font-extrabold text-slate-900 dark:text-white hover:text-emerald-600 dark:hover:text-[#4ADE80] transition-colors text-left cursor-pointer block"
            >
              <AutoScrollText title={pick.matchLabel}>{pick.matchLabel}</AutoScrollText>
            </button>
            <div className="text-sm sm:text-[15px] mt-0.5">
              <span className="text-violet-700 dark:text-violet-300 font-extrabold">{pick.market}</span>
              <span className="text-slate-400 mx-1.5">·</span>
              <span className="text-slate-900 dark:text-white font-extrabold">{pick.selection}</span>
              <span className="text-slate-400 mx-1.5">·</span>
              <span className="text-amber-700 dark:text-[#FACC15] font-extrabold">{pick.confidence}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 font-mono tabular-nums text-sm sm:text-[15px] shrink-0">
          <div>
            <span className="text-slate-600 dark:text-slate-200 font-semibold">Proba </span>
            <span className="text-emerald-700 dark:text-[#4ADE80] font-extrabold text-base sm:text-lg">{`${pick.probability.toFixed(0)}%`}</span>
          </div>
          <div
            className={`px-3 py-1.5 rounded-lg text-sm font-extrabold ${
              hasRealOdd
                ? 'bg-gradient-to-b from-[#FACC15] to-[#D4AF37] text-[#07090C]'
                : 'bg-amber-100 border border-amber-400 text-amber-900 dark:bg-[#D4AF37]/20 dark:border-[#D4AF37]/50 dark:text-[#FDE68A]'
            }`}
            title={hasRealOdd ? 'Cote bookmaker réelle' : 'Cote mathématique juste (Fair IA)'}
          >
            {hasRealOdd ? `Cote ${pick.referenceOdd!.toFixed(2)}` : `Fair ${fairFallback.toFixed(2)}`}
          </div>
        </div>
      </div>

      <p className="text-[15px] sm:text-base leading-relaxed bg-gradient-to-r from-sky-50 via-white to-teal-50/60 dark:from-[#09172B] dark:via-[#0B1628] dark:to-[#081A22] border border-sky-200 dark:border-sky-400/25 rounded-lg p-4">
        <ColoredProse
          text={pick.explanation}
          homeName={pick.homeTeamName}
          awayName={pick.awayTeamName}
          compact
        />
      </p>

      {showMarkets && pick.markets && pick.markets.length > 0 && (
        <div className="pt-2.5 border-t border-slate-200 dark:border-sky-200/12 overflow-x-auto">
          <div className="text-xs sm:text-sm font-extrabold text-violet-700 dark:text-violet-300 mb-2">Alternatives Top Pro</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
            {pick.markets
              .filter((m) => m.modelProbability >= 50 && m.modelProbability <= 80)
              .slice(0, 3)
              .map((m, idx) => (
                <div key={idx} className="bg-slate-50 dark:bg-[#070C17] border border-violet-200 dark:border-violet-400/25 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                  <AutoScrollText className="text-slate-900 dark:text-white font-bold flex-1" title={m.selectionName}>
                    {m.selectionName}
                  </AutoScrollText>
                  <span className="font-mono font-extrabold text-emerald-700 dark:text-[#4ADE80] shrink-0">{m.modelProbability.toFixed(0)}%</span>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
};

export const FreePicksPage: React.FC<VipPicksProps> = ({
  onSelectMatch,
  onNavigate,
  hasVipAccess,
}) => {
  const [picks, setPicks] = useState<ServerPredictionItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!hasVipAccess) {
      setPicks([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    authFetch('/api/predictions/free')
      .then((r) => (r.ok ? r.json() : { predictions: [] }))
      .then((d) => setPicks(d.predictions || []))
      .catch(() => setPicks([]))
      .finally(() => setLoading(false));
  }, [hasVipAccess]);

  return (
    <div className="space-y-6 md:space-y-10">
      <div className="space-y-2">
        <div className="typo-badge inline-flex items-center gap-2 rounded-md bg-amber-100 text-amber-800 dark:bg-[#D4AF37]/20 dark:text-[#D4AF37]">
          <Crown className="w-4 h-4" />
          <span>Accès VIP</span>
        </div>
        <h1 className="typo-h2 text-heading-gradient">
          Top <span className="text-neon-green">Pronostics</span>
        </h1>
        <p className="typo-body">
          Sélections <strong className="font-mono text-neon-green">50%–80%</strong> · Cotes cibles{' '}
          <strong className="font-mono text-accent-gold">1.25–2.20</strong>.
        </p>
      </div>

      {!hasVipAccess ? (
        <VipLockGate
          title="Meilleurs pronostics réservés aux abonnés VIP"
          description="Conformément aux règles d’accès VIP, tous les meilleurs pronostics et analyses IA nécessitent un abonnement VIP actif. Les statistiques et classements restent accessibles librement."
          onNavigate={onNavigate}
        />
      ) : (
        <>
          <CrossMatchTopRadar mode="prono" onSelectMatch={onSelectMatch} />

          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Sélections publiées</h2>
            {loading ? (
              <div className="text-base text-slate-700 dark:text-white py-6">Chargement des sélections...</div>
            ) : picks.length === 0 ? (
              <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-8 text-center text-base text-slate-800 dark:text-white">
                Aucun pronostic publié pour le moment.
              </div>
            ) : (
              <div className="space-y-4">
                {picks.map((pick) => (
                  <PickRowCard key={pick.id} pick={pick} onSelectMatch={onSelectMatch} />
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export const VipPicksPage: React.FC<VipPicksProps> = ({
  onSelectMatch,
  onNavigate,
  hasVipAccess,
}) => {
  const [picks, setPicks] = useState<ServerPredictionItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!hasVipAccess) {
      setPicks([]);
      return;
    }
    setLoading(true);
    authFetch('/api/predictions/vip')
      .then((r) => (r.ok ? r.json() : { predictions: [] }))
      .then((d) => setPicks(d.predictions || []))
      .catch(() => setPicks([]))
      .finally(() => setLoading(false));
  }, [hasVipAccess]);

  return (
    <div className="space-y-6 md:space-y-10">
      <div className="space-y-2">
        <div className="typo-badge inline-flex items-center gap-2 rounded-md bg-amber-100 text-amber-800 dark:bg-[#D4AF37]/20 dark:text-[#D4AF37]">
          <Crown className="w-4 h-4" />
          <span>Espace Top Pro · VIP</span>
        </div>
        <h1 className="typo-h2 text-heading-gradient">
          Top <span className="text-accent-gold">Pro</span> des pronostics
        </h1>
        <p className="typo-body">
          Probabilités <strong className="font-mono text-neon-green">50%–78%</strong> · Cotes{' '}
          <strong className="font-mono text-accent-gold">1.30–2.35</strong> à valeur positive.
        </p>
      </div>

      {!hasVipAccess ? (
        <VipLockGate
          title="Débloquez le module Top Pro et les valeurs multi-marchés"
          description="Cet espace est protégé côté serveur par votre statut d’abonnement PostgreSQL. Souscrivez à l’abonnement mensuel VIP via MTN Mobile Money pour accéder au Radar Top Pro et aux sélections experts."
          onNavigate={onNavigate}
        />
      ) : (
        <>
          <CrossMatchTopRadar mode="pro" onSelectMatch={onSelectMatch} />

          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Sélections Top Pro publiées</h2>
            {loading ? (
              <div className="text-base text-slate-700 dark:text-white py-6">Chargement des sélections Top Pro...</div>
            ) : picks.length === 0 ? (
              <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-8 text-center text-base text-slate-800 dark:text-white">
                Aucune sélection Top Pro disponible pour la fenêtre en cours.
              </div>
            ) : (
              <div className="space-y-4">
                {picks.map((pick) => (
                  <PickRowCard key={pick.id} pick={pick} onSelectMatch={onSelectMatch} showMarkets />
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export const CouponsPage: React.FC<CouponsProps> = ({
  onNavigate,
  hasVipAccess,
}) => {
  const { matches } = useFootballData();
  const [freeCoupons, setFreeCoupons] = useState<ServerCouponItem[]>([]);
  const [vipCoupons, setVipCoupons] = useState<ServerCouponItem[]>([]);
  const [selectedOutcomes, setSelectedOutcomes] = useState<Record<string, 'home' | 'draw' | 'away' | 'over25' | 'btts'>>({});

  useEffect(() => {
    if (!hasVipAccess) {
      setFreeCoupons([]);
      setVipCoupons([]);
      return;
    }
    authFetch('/api/coupons/free')
      .then((r) => (r.ok ? r.json() : { coupons: [] }))
      .then((d) => setFreeCoupons(d.coupons || []))
      .catch(() => setFreeCoupons([]));

    authFetch('/api/coupons/vip')
      .then((r) => (r.ok ? r.json() : { coupons: [] }))
      .then((d) => setVipCoupons(d.coupons || []))
      .catch(() => setVipCoupons([]));
  }, [hasVipAccess]);

  const eligibleMatches = useMemo(
    () => matches.filter((m) => m.status !== 'finished' && m.aiAnalysis?.dataReady),
    [matches]
  );

  const selectedItems = useMemo(
    () =>
      eligibleMatches
        .filter((m) => selectedOutcomes[m.id])
        .map((m) => {
          const pick = selectedOutcomes[m.id];
          const p = m.aiAnalysis!.probabilities;
          const prob =
            pick === 'home'
              ? p.homeWin
              : pick === 'draw'
              ? p.draw
              : pick === 'away'
              ? p.awayWin
              : pick === 'over25'
              ? p.over25
              : p.btts;
          const odd =
            pick === 'home'
              ? m.odds.home
              : pick === 'draw'
              ? m.odds.draw
              : pick === 'away'
              ? m.odds.away
              : null;
          const label =
            pick === 'home'
              ? `1 (${m.homeTeam.shortName})`
              : pick === 'draw'
              ? 'Nul (X)'
              : pick === 'away'
              ? `2 (${m.awayTeam.shortName})`
              : pick === 'over25'
              ? 'Plus 2,5 buts'
              : 'BTTS Oui';
          return { match: m, pick, prob, odd, label };
        }),
    [eligibleMatches, selectedOutcomes]
  );

  const combinedProb =
    selectedItems.length > 0
      ? selectedItems.reduce((acc, item) => acc * (item.prob / 100), 1) * 100
      : 0;
  const allHaveValidOdds = selectedItems.length > 0 && selectedItems.every((item) => item.odd && item.odd > 1);
  const combinedOdd = allHaveValidOdds
    ? selectedItems.reduce((acc, item) => acc * (item.odd || 1), 1)
    : null;

  const toggleOutcome = (matchId: string, outcome: 'home' | 'draw' | 'away' | 'over25' | 'btts') => {
    setSelectedOutcomes((prev) => {
      if (prev[matchId] === outcome) {
        const copy = { ...prev };
        delete copy[matchId];
        return copy;
      }
      return { ...prev, [matchId]: outcome };
    });
  };

  const renderCouponCard = (coupon: ServerCouponItem) => (
    <div
      key={coupon.id}
      className={`bg-white dark:bg-[#0B1220] border rounded-xl p-6 space-y-4 shadow-sm dark:shadow-none ${
        coupon.tier === 'vip' ? 'border-amber-400 dark:border-[#D4AF37]/40' : 'border-slate-200 dark:border-sky-200/12'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs sm:text-sm text-sky-700 dark:text-sky-200 font-semibold">
            {coupon.tier === 'vip' ? 'Coupon VIP' : 'Coupon Gratuit'} ·{' '}
            {new Date(coupon.createdAt).toLocaleDateString('fr-FR')}
          </div>
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-0.5">{coupon.title}</h3>
        </div>
        <div className="flex items-center gap-4 font-mono tabular-nums text-sm">
          <span className="text-slate-700 dark:text-white">
            Prob. <strong className="text-emerald-700 dark:text-[#4ADE80]">{coupon.combinedProbability.toFixed(1)}%</strong>
          </span>
          <span className="text-slate-700 dark:text-white">
            Cote <strong className="text-amber-700 dark:text-[#FACC15]">{coupon.combinedOdd ? coupon.combinedOdd.toFixed(2) : 'N/D'}</strong>
          </span>
          <span className="text-slate-800 dark:text-white">Risque : {coupon.riskProfile}</span>
        </div>
      </div>

      <div className="divide-y divide-slate-200 dark:divide-sky-200/10 text-sm sm:text-[15px]">
        {coupon.selections.map((sel) => (
          <div key={sel.id} className="py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex items-center -space-x-1.5 shrink-0">
                <ClubBadge logoUrl={sel.homeLogoUrl} name={sel.matchLabel} code={sel.homeCode} size="xs" />
                <ClubBadge logoUrl={sel.awayLogoUrl} name={sel.matchLabel} code={sel.awayCode} size="xs" />
              </div>
              <div className="min-w-0 flex-1">
                <AutoScrollText className="font-bold text-slate-900 dark:text-white" title={sel.matchLabel}>
                  {sel.matchLabel}
                </AutoScrollText>
                <AutoScrollText
                  className="text-xs sm:text-sm text-slate-600 dark:text-slate-100"
                  title={`${sel.competition} · ${sel.market} : ${sel.selection}`}
                >
                  <span className="text-sky-700 dark:text-sky-300">{sel.competition}</span> · <span className="text-violet-700 dark:text-violet-300">{sel.market}</span> :{' '}
                  <span className="text-slate-900 dark:text-white font-semibold">{sel.selection}</span>
                </AutoScrollText>
              </div>
            </div>
            <div className="font-mono tabular-nums text-sm text-right shrink-0">
              <div className="text-emerald-700 dark:text-[#4ADE80] font-bold">{sel.probability.toFixed(1)}%</div>
              <div className="text-amber-700 dark:text-[#FACC15] font-semibold">{sel.odd ? sel.odd.toFixed(2) : 'N/D'}</div>
            </div>
          </div>
        ))}
      </div>

      <p className="text-sm text-slate-600 dark:text-slate-100 pt-2 border-t border-slate-200 dark:border-sky-200/10">{coupon.warningNote}</p>
    </div>
  );

  return (
    <div className="space-y-6 md:space-y-10">
      <div className="space-y-2">
        <h1 className="typo-h2 text-heading-gradient">Coupons IA</h1>
        <p className="typo-body">
          Combinaisons analytiques basées sur les probabilités Dixon-Coles et les cotes réelles.
        </p>
      </div>

      <div className="bg-amber-50 border border-amber-300 text-amber-900 dark:bg-amber-500/15 dark:border-amber-400/30 dark:text-amber-100 rounded-xl p-4 flex items-start gap-3 text-sm">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-300" />
        <p className="leading-relaxed">
          Avertissement : les cotes ne sont jamais inventées lorsqu’elles sont absentes. KOVIX07 est une plateforme d’analyse et ne permet pas de placer de mise.
        </p>
      </div>

      {!hasVipAccess ? (
        <VipLockGate
          title="Coupons IA & Simulateur analytique réservés aux abonnés VIP"
          description="Activez votre abonnement VIP pour accéder au simulateur de probabilités IA et à l’ensemble des coupons générés par les modèles KOVIX07."
          onNavigate={onNavigate}
        />
      ) : (
        <>
      {/* Interactive Simulator on Real AI Probabilities */}
      <section className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-6 space-y-5 shadow-sm dark:shadow-none">
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Simulateur de coupon analytique (Probabilités IA & Cotes réelles)
        </h2>

        {eligibleMatches.length === 0 ? (
          <p className="text-sm text-slate-700 dark:text-white">Aucune rencontre à venir éligible pour le moment.</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-2.5">
              {eligibleMatches.slice(0, 8).map((m) => {
                const chosen = selectedOutcomes[m.id];
                const p = m.aiAnalysis!.probabilities;
                const opts: { key: 'home' | 'draw' | 'away' | 'over25' | 'btts'; text: string }[] = [
                  { key: 'home', text: `1 (${p.homeWin.toFixed(0)}%)` },
                  { key: 'draw', text: `X (${p.draw.toFixed(0)}%)` },
                  { key: 'away', text: `2 (${p.awayWin.toFixed(0)}%)` },
                  { key: 'over25', text: `O2.5 (${p.over25.toFixed(0)}%)` },
                ];
                return (
                  <div
                    key={m.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-sky-200/12"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex items-center -space-x-1.5 shrink-0">
                        <ClubBadge logoUrl={m.homeTeam.logoUrl} name={m.homeTeam.name} code={m.homeTeam.code} size="xs" />
                        <ClubBadge logoUrl={m.awayTeam.logoUrl} name={m.awayTeam.name} code={m.awayTeam.code} size="xs" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <AutoScrollText
                          className="text-base font-bold text-slate-900 dark:text-white"
                          title={`${m.homeTeam.name} vs ${m.awayTeam.name}`}
                        >
                          {m.homeTeam.name} vs {m.awayTeam.name}
                        </AutoScrollText>
                        <AutoScrollText
                          className="text-xs sm:text-sm text-slate-600 dark:text-slate-100"
                          title={`${m.competitionName} · ${m.date}`}
                        >
                          <span className="text-sky-700 dark:text-sky-300">{m.competitionName}</span> · {m.date}{' '}
                          {m.odds.home ? `· Cotes ${m.odds.home.toFixed(2)}/${m.odds.draw?.toFixed(2) ?? 'N/D'}/${m.odds.away?.toFixed(2)}` : ''}
                        </AutoScrollText>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 font-mono text-xs sm:text-sm shrink-0">
                      {opts.map((opt) => {
                        const active = chosen === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => toggleOutcome(m.id, opt.key)}
                            className={`btn-3d btn-3d-sm inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-extrabold cursor-pointer ${
                              active
                                ? 'btn-3d-emerald'
                                : 'btn-3d-navy'
                            }`}
                          >
                            {active ? <Trash2 className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                            <span>{opt.text}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="lg:col-span-5 bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-sky-200/12 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-4">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Synthèse du coupon simulé</h3>
                {selectedItems.length === 0 ? (
                  <p className="text-sm text-slate-600 dark:text-slate-100">
                    Sélectionnez une issue sur au moins un match pour calculer la probabilité combinée et l’indice de risque.
                  </p>
                ) : (
                  <div className="space-y-2.5 text-sm">
                    {selectedItems.map((item) => (
                      <div key={item.match.id} className="flex justify-between py-1.5 border-b border-slate-200 dark:border-sky-200/10">
                        <AutoScrollText
                          className="text-slate-900 dark:text-white font-medium flex-1 pr-2"
                          title={`${item.match.homeTeam.shortName}-${item.match.awayTeam.shortName} · ${item.label}`}
                        >
                          {item.match.homeTeam.shortName}-{item.match.awayTeam.shortName} · {item.label}
                        </AutoScrollText>
                        <span className="font-mono text-emerald-700 dark:text-[#4ADE80] font-bold shrink-0">
                          {item.prob.toFixed(1)}% {item.odd ? `(${item.odd.toFixed(2)})` : ''}
                        </span>
                      </div>
                    ))}
                    <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-sky-200/10">
                      <span className="text-slate-600 dark:text-slate-100">Probabilité combinée IA</span>
                      <span className="font-mono text-emerald-700 dark:text-[#4ADE80] font-bold">
                        {combinedProb.toFixed(1)}%
                      </span>
                    </div>
                    <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-sky-200/10">
                      <span className="text-slate-600 dark:text-slate-100">Cote combinée réelle</span>
                      <span className="font-mono text-amber-700 dark:text-[#FACC15] font-bold">
                        {combinedOdd ? combinedOdd.toFixed(2) : 'Indisponible (cote manquante)'}
                      </span>
                    </div>
                    <div className="flex justify-between py-1.5">
                      <span className="text-slate-600 dark:text-slate-100">Risque cumulé</span>
                      <span
                        className={`font-bold ${
                          combinedProb >= 40
                            ? 'text-emerald-700 dark:text-[#4ADE80]'
                            : combinedProb >= 24
                            ? 'text-amber-700 dark:text-[#FACC15]'
                            : 'text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {combinedProb >= 40 ? 'Modéré' : combinedProb >= 24 ? 'Équilibré' : 'Élevé'}
                      </span>
                    </div>
                  </div>
                )}
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-200">
                Plateforme d’analyse uniquement : KOVIX07 ne permet pas de placer de mise.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Published Coupons */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Coupons IA publiés</h2>
        <div className="space-y-4">
          {freeCoupons.map(renderCouponCard)}
          {vipCoupons.map(renderCouponCard)}
        </div>
      </section>
        </>
      )}
    </div>
  );
};

export const HistoryPage: React.FC<VipPicksProps> = ({
  onSelectMatch,
  onNavigate,
  hasVipAccess,
}) => {
  const { isDark } = useTheme();
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [summary, setSummary] = useState({
    total: 0,
    won: 0,
    lost: 0,
    voidCount: 0,
    pending: 0,
    winRate: null as number | null,
    avgBrier: null as number | null,
  });
  const [periodSeries, setPeriodSeries] = useState<{ period: string; total: number; won: number; winRate: number }[]>([]);
  const [items, setItems] = useState<ServerPredictionItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!hasVipAccess) {
      setItems([]);
      setPeriodSeries([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    authFetch('/api/predictions/history')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setSummary(d.summary);
          setPeriodSeries(d.periodSeries || []);
          setItems(d.items || []);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [hasVipAccess]);

  const filteredItems = items.filter((p) => {
    if (filterStatus === 'all') return true;
    return p.status === filterStatus;
  });

  return (
    <div className="space-y-6 md:space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="typo-h2 text-heading-gradient">Historique &amp; traçabilité</h1>
          <p className="typo-body">
            Suivi transparent et immuable des pronostics publiés.
          </p>
        </div>

        {hasVipAccess && (
          <div className="flex flex-wrap items-center gap-2">
            {['all', 'Gagné', 'Perdu', 'En attente', 'Annulé'].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setFilterStatus(s)}
                className={`btn-3d btn-3d-sm px-4 py-2 rounded-xl text-[15px] font-bold cursor-pointer ${
                  filterStatus === s ? 'btn-3d-emerald' : 'btn-3d-navy'
                }`}
              >
                {s === 'all' ? 'Tous' : s}
              </button>
            ))}
          </div>
        )}
      </div>

      {!hasVipAccess ? (
        <VipLockGate
          title="Historique des analyses réservé aux abonnés VIP"
          description="L’historique complet des pronostics et scores d’évaluation IA est accessible uniquement avec un abonnement VIP actif."
          onNavigate={onNavigate}
        />
      ) : (
        <>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-emerald-200/15 rounded-xl p-5 shadow-sm dark:shadow-none">
          <div className="text-[14px] font-semibold text-secondary-ink">Total archivé</div>
          <div className="typo-stat text-[var(--text-primary)] mt-1.5">{summary.total}</div>
        </div>
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-emerald-200/15 rounded-xl p-5 shadow-sm dark:shadow-none">
          <div className="text-[14px] font-semibold text-secondary-ink">Gagnés / Perdus</div>
          <div className="typo-stat text-neon-green mt-1.5">
            {summary.won} <span className="text-[22px] text-rose-700 dark:text-rose-300">/ {summary.lost}</span>
          </div>
        </div>
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-emerald-200/15 rounded-xl p-5 shadow-sm dark:shadow-none">
          <div className="text-[14px] font-semibold text-secondary-ink">Taux de réussite</div>
          <div className="typo-stat text-neon-green mt-1.5">
            {summary.winRate !== null ? `${summary.winRate.toFixed(1)}%` : 'N/D'}
          </div>
        </div>
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-emerald-200/15 rounded-xl p-5 shadow-sm dark:shadow-none">
          <div className="text-[14px] font-semibold text-secondary-ink">En attente</div>
          <div className="typo-stat text-[var(--text-primary)] mt-1.5">
            {summary.pending}
            {summary.avgBrier !== null && (
              <span className="text-[15px] text-muted-ink ml-2 font-semibold">
                ({summary.avgBrier.toFixed(3)})
              </span>
            )}
          </div>
        </div>
      </div>

      {periodSeries.length > 0 && (
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-6 space-y-3 shadow-sm dark:shadow-none">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Taux de réussite réel par journée évaluée
          </h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={periodSeries} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.09)'} />
                <XAxis dataKey="period" stroke={isDark ? '#E2E8F0' : '#334155'} fontSize={13} />
                <YAxis stroke={isDark ? '#E2E8F0' : '#334155'} fontSize={13} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#070C17' : '#FFFFFF',
                    borderColor: isDark ? 'rgba(186,230,253,0.2)' : '#CBD5E1',
                    borderRadius: '8px',
                    fontSize: '13px',
                    color: isDark ? '#FFFFFF' : '#0F172A',
                  }}
                />
                <Bar dataKey="winRate" name="Réussite (%)" fill="#16A34A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {loading ? (
        <div className="text-base text-slate-700 dark:text-white">Chargement de l’historique...</div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-8 text-center text-base text-slate-800 dark:text-white">
          Aucun pronostic pour ce statut.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((pick) => (
            <PickRowCard key={pick.id} pick={pick} onSelectMatch={onSelectMatch} />
          ))}
        </div>
      )}
        </>
      )}
    </div>
  );
};
