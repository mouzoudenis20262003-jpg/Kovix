import React, { useMemo, useState } from 'react';
import { Check, Crown, Flame, Search, Zap } from 'lucide-react';
import { LiveMatchAiAnalysis } from '../context/FootballDataContext';
import { AutoScrollText } from './AutoScrollText';
import { Tilt3D } from './Tilt3D';

type MarketRow = LiveMatchAiAnalysis['markets'][number];
type ExplorerTab = 'top_prono' | 'top_pro' | 'all_prob' | 'results' | 'goals' | 'asian';

interface TopMarketsPanelProps {
  markets: MarketRow[];
  matchLabel?: string;
  hasVipAccess?: boolean;
  onUnlockVip?: () => void;
  selectedKey?: string | null;
  onTogglePick?: (mkt: MarketRow) => void;
  title?: string;
}

function getEffectiveOdd(mkt: MarketRow): number {
  if (mkt.bookmakerOdd && mkt.bookmakerOdd > 1) return mkt.bookmakerOdd;
  if (mkt.fairOdd && mkt.fairOdd > 1) return mkt.fairOdd;
  return Number((100 / Math.max(4, mkt.modelProbability)).toFixed(2));
}

function scoreMarketSweetSpot(mkt: MarketRow, isPro: boolean): number {
  const p = mkt.modelProbability;
  const odd = getEffectiveOdd(mkt);
  const edge = mkt.theoreticalEdge ?? 0;

  let score = 0;
  if (p >= 50 && p <= 80) {
    score += 100 - Math.abs(p - (isPro ? 62 : 66)) * 0.8;
  } else if (p > 80) {
    score += 20 - (p - 80) * 2.5;
  } else {
    score += 18 - (50 - p) * 2.0;
  }

  if (odd >= 1.25 && odd <= 2.2) {
    score += 26 - Math.abs(odd - (isPro ? 1.6 : 1.48)) * 14;
  } else if (odd < 1.25) {
    score -= (1.25 - odd) * 160;
  } else {
    score -= (odd - 2.2) * 22;
  }

  if (mkt.bookmakerOdd !== null && p >= 50 && p <= 80 && odd >= 1.25) {
    score += 15;
  }
  if (edge > 0) {
    score += edge * (isPro ? 2.8 : 1.6);
  }
  if (mkt.selectionName === 'Match nul (X)') score -= 60;
  if (mkt.category === 'half') score -= 8;
  return score;
}

export const TopMarketsPanel: React.FC<TopMarketsPanelProps> = ({
  markets,
  matchLabel,
  hasVipAccess = true,
  onUnlockVip,
  selectedKey,
  onTogglePick,
  title = 'Top Pronostics & Explorateur des probabilités',
}) => {
  const [activeTab, setActiveTab] = useState<ExplorerTab>('top_prono');
  const [searchQuery, setSearchQuery] = useState('');
  const [minOddFilter, setMinOddFilter] = useState<number>(1.25);

  const enriched = useMemo(() => {
    return markets.map((mkt) => {
      const effOdd = getEffectiveOdd(mkt);
      const isReal = mkt.bookmakerOdd !== null && mkt.bookmakerOdd > 1;
      const inSweetSpot = mkt.modelProbability >= 50 && mkt.modelProbability <= 80 && effOdd >= 1.25 && effOdd <= 2.25;
      const pronoScore = scoreMarketSweetSpot(mkt, false);
      const proScore = scoreMarketSweetSpot(mkt, true);
      return { mkt, effOdd, isReal, inSweetSpot, pronoScore, proScore };
    });
  }, [markets]);

  const sweetSpotCount = useMemo(
    () => enriched.filter((x) => x.inSweetSpot).length,
    [enriched]
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = [...enriched];

    if (q) {
      list = list.filter((x) =>
        `${x.mkt.marketName} ${x.mkt.selectionName} ${x.mkt.riskNote}`.toLowerCase().includes(q)
      );
    }

    if (activeTab === 'top_prono') {
      list = list.filter(
        (x) =>
          x.mkt.modelProbability >= 50 &&
          x.mkt.modelProbability <= 80 &&
          x.effOdd >= Math.max(1.25, minOddFilter)
      );
      list.sort((a, b) => b.pronoScore - a.pronoScore);
    } else if (activeTab === 'top_pro') {
      list = list.filter(
        (x) =>
          x.mkt.modelProbability >= 50 &&
          x.mkt.modelProbability <= 78 &&
          x.effOdd >= Math.max(1.28, minOddFilter) &&
          x.effOdd <= 2.35
      );
      list.sort((a, b) => b.proScore - a.proScore);
    } else if (activeTab === 'all_prob') {
      if (minOddFilter > 1) {
        list = list.filter((x) => x.effOdd >= minOddFilter);
      }
      list.sort((a, b) => b.mkt.modelProbability - a.mkt.modelProbability);
    } else if (activeTab === 'results') {
      list = list.filter(
        (x) =>
          (x.mkt.category === 'results' ||
            x.mkt.category === 'half' ||
            x.mkt.marketName.includes('1X2') ||
            x.mkt.marketName.includes('Double') ||
            x.mkt.marketName.includes('Remboursé')) &&
          x.effOdd >= minOddFilter
      );
      list.sort((a, b) => b.mkt.modelProbability - a.mkt.modelProbability);
    } else if (activeTab === 'goals') {
      list = list.filter(
        (x) =>
          (x.mkt.category === 'goals' ||
            x.mkt.category === 'combos' ||
            x.mkt.marketName.includes('Buts') ||
            x.mkt.marketName.includes('marquent') ||
            x.mkt.marketName.includes('Combo')) &&
          x.effOdd >= minOddFilter
      );
      list.sort((a, b) => b.mkt.modelProbability - a.mkt.modelProbability);
    } else if (activeTab === 'asian') {
      list = list.filter(
        (x) =>
          (x.mkt.category === 'asian' || x.mkt.marketName.includes('Asiatique')) &&
          x.effOdd >= minOddFilter
      );
      list.sort((a, b) => b.mkt.modelProbability - a.mkt.modelProbability);
    }

    return list;
  }, [enriched, activeTab, searchQuery, minOddFilter]);

  const tabs: { id: ExplorerTab; label: string }[] = [
    { id: 'top_prono', label: `Sélections Top (${sweetSpotCount})` },
    { id: 'top_pro', label: 'Top Pro' },
    { id: 'all_prob', label: 'Top probabilités' },
    { id: 'results', label: 'Résultats & DNB' },
    { id: 'goals', label: 'Buts & Combos' },
    { id: 'asian', label: 'Asiatiques' },
  ];

  const isProLocked = activeTab === 'top_pro' && !hasVipAccess;

  return (
    <Tilt3D
      maxTilt={2}
      className="bg-white/95 dark:bg-gradient-to-b dark:from-[#0A1527]/95 dark:to-[#070D19]/95 backdrop-blur-xl border border-slate-200 dark:border-emerald-300/20 rounded-2xl p-4 sm:p-6 space-y-5 card-3d shadow-sm dark:shadow-none"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <Flame className="w-6 h-6 text-neon-green" />
            <h3 className="typo-h3 text-[var(--text-primary)]">{title}</h3>
          </div>
          <p className="typo-body mt-1.5">
            {matchLabel ? <span className="text-[var(--text-primary)] font-bold">{matchLabel} · </span> : null}
            <strong className="text-neon-green font-mono font-bold">50%–80%</strong>
            <span className="text-muted-ink mx-1.5">·</span>
            <strong className="text-accent-gold font-mono font-bold">Cotes 1.25–2.20</strong>
            <span className="text-muted-ink mx-1.5">·</span>
            <span>Valeur prioritaire</span>
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs sm:text-sm font-mono">
          {[
            { label: 'Toutes', val: 1.0 },
            { label: '≥ 1.25', val: 1.25 },
            { label: '≥ 1.40', val: 1.4 },
            { label: '≥ 1.55', val: 1.55 },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => setMinOddFilter(opt.val)}
              className={`btn-3d btn-3d-sm px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0 cursor-pointer font-bold ${
                minOddFilter === opt.val
                  ? 'btn-3d-emerald'
                  : 'btn-3d-navy'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Segmented Tabs + Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1.5 lg:pb-1">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            const isProTab = tab.id === 'top_pro';
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`btn-3d btn-3d-sm inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-extrabold whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? isProTab
                      ? 'btn-3d-gold'
                      : 'btn-3d-emerald'
                    : 'btn-3d-navy'
                }`}
              >
                {isProTab && <Crown className="w-4 h-4" />}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-68 shrink-0">
          <Search className="w-4 h-4 text-sky-600 dark:text-sky-300 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher un marché..."
            className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-300/25 text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-300 focus:outline-none focus:border-[#22C55E]"
          />
        </div>
      </div>

      {/* Rows List */}
      {isProLocked ? (
        <div className="bg-gradient-to-br from-amber-50 via-white to-orange-50/70 dark:from-amber-950/60 dark:via-[#12162A] dark:to-[#0B111E] border border-amber-300 dark:border-[#D4AF37]/50 rounded-xl p-6 text-center space-y-3.5 animate-kovix-pop card-3d">
          <Crown className="w-9 h-9 text-accent-gold mx-auto" />
          <h3 className="typo-h3 text-[var(--text-primary)]">Sélections Top Pro réservées aux abonnés VIP</h3>
          <p className="typo-body max-w-md mx-auto">
            Cibles exclusives <strong className="text-neon-green font-mono">50%–78%</strong> · Cotes{' '}
            <strong className="text-accent-gold font-mono">1.28–2.20</strong> à valeur positive.
          </p>
          {onUnlockVip && (
            <button
              type="button"
              onClick={onUnlockVip}
              className="btn-3d btn-3d-gold btn-3d-sheen typo-btn px-7 py-3.5 rounded-xl cursor-pointer"
            >
              Débloquer l’accès Top Pro
            </button>
          )}
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="bg-slate-50 dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/15 rounded-xl p-6 text-center text-[15px] font-semibold text-slate-700 dark:text-white">
          Aucun marché ne correspond à ces filtres. Baissez le seuil de cote ou ouvrez « Top probabilités ».
        </div>
      ) : (
        <div key={activeTab} className="bg-white dark:bg-[#09101E] border border-slate-200 dark:border-sky-300/20 rounded-xl divide-y divide-slate-200 dark:divide-sky-200/12 animate-kovix-reveal">
          {filteredRows.map(({ mkt, effOdd, isReal, inSweetSpot }, idx) => {
            const p = mkt.modelProbability;
            const pickKey = `${mkt.marketName}:${mkt.selectionName}`;
            const isSelected = selectedKey === pickKey;
            const probColor =
              p >= 60
                ? 'text-emerald-700 dark:text-[#4ADE80]'
                : p >= 50
                ? 'text-amber-700 dark:text-[#FACC15]'
                : 'text-rose-700 dark:text-rose-300';
            const catColor =
              mkt.category === 'combos'
                ? 'text-violet-700 dark:text-violet-300'
                : mkt.category === 'goals'
                ? 'text-emerald-700 dark:text-[#4ADE80]'
                : mkt.category === 'half'
                ? 'text-amber-700 dark:text-amber-300'
                : 'text-sky-700 dark:text-sky-300';

            return (
              <div
                key={`${pickKey}-${idx}`}
                style={{ animationDelay: `${Math.min(idx, 10) * 35}ms` }}
                className={`market-row-3d animate-kovix-row px-3.5 sm:px-4 py-4 flex items-center justify-between gap-2.5 sm:gap-3 ${
                  inSweetSpot && idx < 3
                    ? 'bg-gradient-to-r from-emerald-50 via-transparent to-transparent hover:bg-emerald-50/80 dark:from-emerald-950/35 dark:via-transparent dark:to-transparent dark:hover:bg-emerald-950/50'
                    : 'hover:bg-slate-50 dark:hover:bg-white/[0.05]'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <AutoScrollText
                    className="text-xs sm:text-sm"
                    innerClassName="gap-2"
                    title={mkt.marketName}
                  >
                    <span className={`font-extrabold ${catColor}`}>{mkt.marketName}</span>
                    {inSweetSpot && idx < 3 && (activeTab === 'top_prono' || activeTab === 'top_pro') && (
                      <>
                        <span className="text-slate-400 dark:text-slate-300" aria-hidden="true">·</span>
                        <span
                          className={`px-2 py-0.5 rounded font-extrabold ${
                            activeTab === 'top_pro'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-[#FACC15]'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-[#4ADE80]'
                          }`}
                        >
                          {activeTab === 'top_pro' ? 'Top Pro' : 'Top Prono'}
                        </span>
                      </>
                    )}
                    {mkt.theoreticalEdge !== null && mkt.theoreticalEdge > 0 && (
                      <>
                        <span className="text-slate-400 dark:text-slate-300" aria-hidden="true">·</span>
                        <span className="text-emerald-700 dark:text-[#4ADE80] font-mono font-extrabold">+{mkt.theoreticalEdge.toFixed(1)}% val.</span>
                      </>
                    )}
                    {mkt.kellyStakePct !== null && mkt.kellyStakePct !== undefined && mkt.kellyStakePct > 0 && (
                      <>
                        <span className="text-slate-400 dark:text-slate-300" aria-hidden="true">·</span>
                        <span className="text-amber-700 dark:text-[#FDE68A] font-mono font-extrabold">Kelly {mkt.kellyStakePct.toFixed(2)}%</span>
                      </>
                    )}
                  </AutoScrollText>
                  <AutoScrollText
                    className="font-body text-[17px] sm:text-[20px] font-bold text-[var(--text-primary)]"
                    speedPxPerSec={38}
                    title={mkt.selectionName}
                  >
                    {mkt.selectionName}
                  </AutoScrollText>
                </div>

                <div className="flex items-center gap-3 sm:gap-5 shrink-0">
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-[11px] sm:text-[12px] uppercase tracking-[0.06em] text-muted-ink font-semibold">Proba</div>
                    <div className={`text-[21px] sm:text-[26px] leading-tight font-extrabold ${probColor}`}>{`${p.toFixed(0)}%`}</div>
                  </div>

                  <div className="text-right font-mono tabular-nums">
                    <div className="text-[12px] uppercase tracking-[0.06em] text-muted-ink font-semibold">
                      {isReal ? 'Cote' : 'Fair IA'}
                    </div>
                    <div
                      title={isReal ? 'Cote bookmaker réelle' : 'Cote mathématique juste calculée par le modèle (marché non coté par le bookmaker)'}
                      className={`px-3 py-1.5 rounded-lg typo-table-num font-bold min-w-[68px] text-center ${
                        isReal
                          ? 'bg-gradient-to-b from-[#FACC15] to-[#D4AF37] text-[#07120D] shadow-sm'
                          : 'bg-amber-100 border border-amber-400 text-amber-900 dark:bg-[#D4AF37]/20 dark:border-[#D4AF37]/50 dark:text-[#FDE68A]'
                      }`}
                    >
                      {effOdd.toFixed(2)}
                    </div>
                  </div>

                  {onTogglePick && (
                    <button
                      type="button"
                      onClick={() => onTogglePick(mkt)}
                      title={isSelected ? 'Retirer de ma sélection' : 'Ajouter à ma sélection'}
                      className={`btn-3d btn-3d-sm w-10 h-10 rounded-lg flex items-center justify-center cursor-pointer ${
                        isSelected
                          ? 'btn-3d-emerald'
                          : 'btn-3d-navy'
                      }`}
                    >
                      {isSelected ? <Check className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Tilt3D>
  );
};
