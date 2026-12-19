import React, { useMemo, useState } from 'react';
import { ArrowRight, ArrowUp } from 'lucide-react';
import { ClubBadge } from './ClubBadge';

interface ScoreCell {
  home: number;
  away: number;
  probability: number;
}

interface TopScore {
  score: string;
  probability: number;
}

interface TeamSummary {
  name: string;
  shortName: string;
  code: string;
  logoUrl?: string | null;
}

interface ScoreMatrixCardProps {
  homeTeam: TeamSummary;
  awayTeam: TeamSummary;
  scoreMatrix: ScoreCell[];
  topScores: TopScore[];
  subtitle?: string;
}

export const ScoreMatrixCard: React.FC<ScoreMatrixCardProps> = ({
  homeTeam,
  awayTeam,
  scoreMatrix,
  topScores,
  subtitle = 'Modélisation Dixon-Coles & Elo basée sur les performances réelles',
}) => {
  const [hoveredCell, setHoveredCell] = useState<{ home: number; away: number; probability: number } | null>(null);

  const cellMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of scoreMatrix) {
      map.set(`${c.home}:${c.away}`, c.probability);
    }
    return map;
  }, [scoreMatrix]);

  const top3Set = useMemo(() => {
    return new Set(topScores.slice(0, 3).map((t) => t.score));
  }, [topScores]);

  const maxProb = useMemo(() => {
    let m = 0;
    for (const c of scoreMatrix) {
      if (c.home <= 5 && c.away <= 5 && c.probability > m) m = c.probability;
    }
    return Math.max(m, 1);
  }, [scoreMatrix]);

  const yRows = [5, 4, 3, 2, 1, 0];
  const xCols = [0, 1, 2, 3, 4, 5];

  const getCellStyle = (h: number, a: number, prob: number) => {
    const key = `${h}-${a}`;
    const isTop3 = top3Set.has(key);
    const ratio = prob / maxProb;

    if (isTop3 || ratio >= 0.72) {
      return 'bg-[#16A34A] text-white font-bold border-[#22C55E] shadow-[0_0_14px_rgba(22,163,74,0.35)]';
    }
    if (ratio >= 0.45 || prob >= 4.5) {
      return 'bg-emerald-100 text-emerald-900 border-emerald-400 dark:bg-[#16A34A]/35 dark:text-[#86EFAC] dark:border-[#22C55E]/45 font-bold';
    }
    if (prob >= 2.2) {
      return 'bg-slate-100 text-slate-900 border-slate-300 dark:bg-[#141B23] dark:text-slate-100 dark:border-white/[0.1] font-semibold';
    }
    return 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-[#0C1117] dark:text-slate-300 dark:border-white/[0.07] font-medium';
  };

  const getOrdinalLabel = (idx: number) => {
    if (idx === 0) return '1er score favori du modèle';
    return `${idx + 1}e score favori du modèle`;
  };

  return (
    <div className="w-full min-w-0 bg-white dark:bg-gradient-to-b dark:from-[#0A1426] dark:to-[#070C17] border border-slate-200 dark:border-sky-300/25 rounded-2xl p-4 sm:p-6 space-y-5 card-3d shadow-sm dark:shadow-none">
      {/* Header matching visual reference */}
      <div className="flex items-center justify-between gap-2.5">
        <ClubBadge
          logoUrl={homeTeam.logoUrl}
          name={homeTeam.name}
          code={homeTeam.code}
          size="md"
        />
        <div className="text-center min-w-0 flex-1 px-1">
          <h3 className="typo-h3 text-[var(--text-primary)]">
            Probabilité du score
          </h3>
          <p className="text-[15px] text-secondary-ink font-medium mt-1 leading-snug">{subtitle}</p>
        </div>
        <ClubBadge
          logoUrl={awayTeam.logoUrl}
          name={awayTeam.name}
          code={awayTeam.code}
          size="md"
        />
      </div>

      {/* 6x6 Score Matrix Grid (5..0 vertical Home Goals, 0..5 horizontal Away Goals) */}
      <div className="space-y-3 w-full min-w-0">
        <div className="w-full space-y-1.5 sm:space-y-2 notranslate" translate="no">
          {yRows.map((h) => (
            <div key={h} className="grid grid-cols-[18px_repeat(6,minmax(0,1fr))] sm:grid-cols-[24px_repeat(6,minmax(0,1fr))] items-center gap-1 sm:gap-2">
              <span className="text-xs sm:text-sm font-mono font-bold text-slate-700 dark:text-white text-center select-none">
                {h}
              </span>
              {xCols.map((a) => {
                const prob = cellMap.get(`${h}:${a}`) ?? 0;
                const isHovered = hoveredCell?.home === h && hoveredCell?.away === a;
                const pctText = `${prob.toFixed(1)}%`;
                return (
                  <button
                    key={`${h}-${a}`}
                    type="button"
                    translate="no"
                    onMouseEnter={() => setHoveredCell({ home: h, away: a, probability: prob })}
                    onMouseLeave={() => setHoveredCell(null)}
                    onFocus={() => setHoveredCell({ home: h, away: a, probability: prob })}
                    onClick={() => setHoveredCell({ home: h, away: a, probability: prob })}
                    className={`min-w-0 h-11 sm:h-12 px-0.5 rounded-lg border text-xs sm:text-sm font-mono tabular-nums whitespace-nowrap overflow-hidden flex items-center justify-center transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0.5 cursor-pointer notranslate ${getCellStyle(
                      h,
                      a,
                      prob
                    )} ${isHovered ? 'ring-2 ring-emerald-500 dark:ring-white/90 scale-[1.03]' : ''}`}
                    title={`${homeTeam.shortName} ${h} - ${a} ${awayTeam.shortName} : ${pctText}`}
                  >
                    {pctText}
                  </button>
                );
              })}
            </div>
          ))}

          {/* X-axis Goal Labels (0..5) */}
          <div className="grid grid-cols-[18px_repeat(6,minmax(0,1fr))] sm:grid-cols-[24px_repeat(6,minmax(0,1fr))] items-center gap-1 sm:gap-2 pt-0.5">
            <span />
            {xCols.map((a) => (
              <span key={a} className="text-xs sm:text-sm font-mono font-bold text-slate-700 dark:text-white text-center select-none">
                {a}
              </span>
            ))}
          </div>
        </div>

        {/* Axis Legend with Official Club Badges (protected from browser auto-translation) */}
        <div
          translate="no"
          className="notranslate flex flex-wrap items-center justify-center gap-4 sm:gap-8 pt-2.5 border-t border-slate-200 dark:border-sky-200/10 text-sm text-slate-800 dark:text-white"
        >
          <div className="flex items-center gap-1.5 sm:gap-2">
            <span className="inline-flex items-center gap-1 font-mono text-xs sm:text-sm text-slate-800 dark:text-white">
              <ArrowUp className="w-4 h-4 text-emerald-600 dark:text-[#4ADE80]" />
              <span>0–5</span>
            </span>
            <span>Buts</span>
            <ClubBadge logoUrl={homeTeam.logoUrl} name={homeTeam.name} code={homeTeam.code} size="xs" />
            <span className="font-semibold text-slate-900 dark:text-white hidden sm:inline">{homeTeam.shortName}</span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <span className="inline-flex items-center gap-1 font-mono text-xs sm:text-sm text-slate-800 dark:text-white">
              <ArrowRight className="w-4 h-4 text-amber-600 dark:text-[#FACC15]" />
              <span>0–5</span>
            </span>
            <span>Buts</span>
            <ClubBadge logoUrl={awayTeam.logoUrl} name={awayTeam.name} code={awayTeam.code} size="xs" />
            <span className="font-semibold text-slate-900 dark:text-white hidden sm:inline">{awayTeam.shortName}</span>
          </div>
        </div>

        {hoveredCell && (
          <div
            translate="no"
            className="notranslate text-center text-sm font-mono text-slate-900 dark:text-white bg-slate-100 dark:bg-[#0B1220] border border-slate-300 dark:border-sky-200/15 rounded-lg py-2 px-3"
          >
            {homeTeam.shortName} <strong className="text-slate-900 dark:text-white">{hoveredCell.home}</strong> –{' '}
            <strong className="text-slate-900 dark:text-white">{hoveredCell.away}</strong> {awayTeam.shortName} ·{' '}
            <span className="text-emerald-700 dark:text-[#4ADE80] font-bold">{`${hoveredCell.probability.toFixed(1)}%`}</span>
          </div>
        )}
      </div>

      {/* Favorite Scores Cards Strip */}
      {topScores.length > 0 && (
        <div className="w-full min-w-0 flex gap-3 overflow-x-auto pb-1 snap-x">
          {topScores.slice(0, 5).map((ts, idx) => {
            const [hStr, aStr] = ts.score.split('-');
            const isPrimary = idx < 2;
            return (
              <div
                key={ts.score}
                className={`min-w-[175px] sm:min-w-[195px] flex-1 snap-start rounded-xl p-4 border flex flex-col justify-between gap-2.5 card-3d ${
                  isPrimary
                    ? 'bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 border-emerald-400 dark:from-emerald-950/75 dark:via-[#0B1626] dark:to-[#08121E] dark:border-[#22C55E]/75'
                    : 'bg-slate-50 dark:bg-gradient-to-br dark:from-[#0E182E] dark:to-[#08101D] border-slate-200 dark:border-sky-300/20'
                }`}
              >
                <div className="text-[14px] text-secondary-ink text-center font-semibold">
                  {getOrdinalLabel(idx)}
                </div>

                <div
                  translate="no"
                  className="notranslate font-mono tabular-nums text-[30px] sm:text-[36px] leading-none font-extrabold text-[var(--text-primary)] text-center tracking-wide"
                >
                  {`${hStr} - ${aStr}`}
                </div>

                <div className="flex items-center justify-center gap-2 pt-0.5">
                  <span className="typo-badge rounded-md bg-[#00A859] dark:bg-[#00FF85] text-white dark:text-[#07120D] !py-1 !px-2.5 !text-[12px]">
                    Probabilité
                  </span>
                  <span
                    translate="no"
                    className="notranslate px-2.5 py-1 rounded-md bg-white dark:bg-[#101A2E] border border-slate-300 dark:border-emerald-300/25 typo-table-num font-bold text-[var(--text-primary)]"
                  >
                    {`${ts.probability.toFixed(1)}%`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
