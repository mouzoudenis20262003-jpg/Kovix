import React from 'react';
import { Activity, BarChart2, Layers } from 'lucide-react';
import { LiveMatchAiAnalysis } from '../context/FootballDataContext';
import { ColoredProse } from './ColoredProse';

interface MultiModelBreakdownCardProps {
  homeShortName: string;
  awayShortName: string;
  analysis: LiveMatchAiAnalysis;
}

export const MultiModelBreakdownCard: React.FC<MultiModelBreakdownCardProps> = ({
  homeShortName,
  awayShortName,
  analysis,
}) => {
  const models = analysis.modelsBreakdown || [];
  const mc = analysis.monteCarloSummary;

  if (models.length === 0) {
    return null;
  }

  return (
    <div className="bg-white dark:bg-gradient-to-b dark:from-[#0A1426] dark:to-[#070C17] border border-slate-200 dark:border-sky-300/25 rounded-xl p-4 sm:p-6 space-y-6 card-3d shadow-sm dark:shadow-none">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-emerald-200/12">
        <div>
          <div className="typo-badge inline-flex items-center gap-2 rounded-md bg-emerald-100 text-[#007A40] dark:bg-[#00FF85]/15 dark:text-[#00FF85]">
            <Layers className="w-4 h-4" />
            <span>{models.length} moteurs actifs</span>
          </div>
          <h3 className="typo-h3 text-[var(--text-primary)] mt-2">
            Décomposition des {models.length} modèles &amp; Consensus
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[15px]">
          <div>
            <span className="text-secondary-ink">Consensus : </span>
            <strong
              className={`typo-table-num font-bold ${
                analysis.consensusScore >= 82
                  ? 'text-neon-green'
                  : analysis.consensusScore >= 70
                  ? 'text-accent-gold'
                  : 'text-rose-700 dark:text-rose-300'
              }`}
            >
              {analysis.consensusScore.toFixed(1)}%
            </strong>
          </div>
          <div>
            <span className="text-secondary-ink">Volatilité : </span>
            <strong className="typo-table-num font-bold text-[var(--text-primary)]">
              {analysis.volatilityIndex.toFixed(1)}%
            </strong>
          </div>
          {analysis.kellyEdgePercent !== null && (
            <div>
              <span className="text-secondary-ink">Edge max : </span>
              <strong
                className={`typo-table-num font-bold ${
                  analysis.kellyEdgePercent > 0 ? 'text-neon-green' : 'text-[var(--text-primary)]'
                }`}
              >
                {analysis.kellyEdgePercent > 0 ? '+' : ''}
                {analysis.kellyEdgePercent.toFixed(1)}%
              </strong>
            </div>
          )}
        </div>
      </div>

      {/* Pro Syndicate Signal Strip (v3.0) */}
      {mc && (mc.verdict || mc.disagreementStd !== undefined || mc.marketMarginPct !== undefined) && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 text-sm">
          <div
            className={`rounded-xl border px-3.5 py-2.5 ${
              mc.verdict === 'VALUE BET'
                ? 'bg-emerald-50 border-emerald-300 dark:bg-[#00FF85]/12 dark:border-[#00FF85]/45'
                : mc.verdict === 'NO BET'
                ? 'bg-rose-50 border-rose-300 dark:bg-rose-500/12 dark:border-rose-400/40'
                : 'bg-amber-50 border-amber-300 dark:bg-[#D4AF37]/12 dark:border-[#D4AF37]/40'
            }`}
          >
            <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-muted-ink font-bold">Verdict Pro</div>
            <div
              className={`font-mono font-extrabold text-[15px] mt-0.5 ${
                mc.verdict === 'VALUE BET'
                  ? 'text-neon-green'
                  : mc.verdict === 'NO BET'
                  ? 'text-rose-700 dark:text-rose-300'
                  : 'text-accent-gold'
              }`}
            >
              {mc.verdict ?? 'PRUDENT'}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-emerald-200/15 bg-slate-50 dark:bg-[#0B1220] px-3.5 py-2.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-muted-ink font-bold">Quarter-Kelly</div>
            <div className="font-mono font-extrabold text-[15px] text-[var(--text-primary)] mt-0.5">
              {mc.kellyFractionPct !== null && mc.kellyFractionPct !== undefined
                ? `${mc.kellyFractionPct.toFixed(2)}% BR`
                : 'Cote requise'}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-emerald-200/15 bg-slate-50 dark:bg-[#0B1220] px-3.5 py-2.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-muted-ink font-bold">Désaccord</div>
            <div className="font-mono font-extrabold text-[15px] text-[var(--text-primary)] mt-0.5">
              ±{mc.disagreementStd !== undefined ? mc.disagreementStd.toFixed(1) : '—'} pts
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-emerald-200/15 bg-slate-50 dark:bg-[#0B1220] px-3.5 py-2.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-muted-ink font-bold">Repos (D/E)</div>
            <div className="font-mono font-extrabold text-[15px] text-[var(--text-primary)] mt-0.5">
              {mc.restDaysHome ?? '—'}j / {mc.restDaysAway ?? '—'}j
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-emerald-200/15 bg-slate-50 dark:bg-[#0B1220] px-3.5 py-2.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-muted-ink font-bold">Marge Book</div>
            <div className="font-mono font-extrabold text-[15px] text-[var(--text-primary)] mt-0.5">
              {mc.marketMarginPct !== null && mc.marketMarginPct !== undefined
                ? `${mc.marketMarginPct.toFixed(1)}%`
                : 'Skellam'}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-emerald-200/15 bg-slate-50 dark:bg-[#0B1220] px-3.5 py-2.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-muted-ink font-bold">
              {mc.fplXgApplied ? 'xG FPL Actif' : 'Calibration ρ'}
            </div>
            <div className="font-mono font-extrabold text-[15px] text-neon-green mt-0.5">
              ρ {mc.leagueRho !== undefined ? mc.leagueRho.toFixed(3) : '-0.085'}
            </div>
          </div>
        </div>
      )}

      {/* Models Comparison Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-100 dark:bg-[#0B1220] border-b border-slate-200 dark:border-emerald-200/12 text-[13px] font-mono uppercase tracking-[0.06em] text-secondary-ink font-bold">
              <th className="py-3.5 px-3">Modèle mathématique</th>
              <th className="py-3.5 px-2 text-right">Poids</th>
              <th className="py-3.5 px-2 text-right">λ Dom/Ext</th>
              <th className="py-3.5 px-2 text-right">{homeShortName} (1)</th>
              <th className="py-3.5 px-2 text-right">Nul (X)</th>
              <th className="py-3.5 px-2 text-right">{awayShortName} (2)</th>
              <th className="py-3.5 px-2 text-right">+2,5</th>
              <th className="py-3.5 px-2 text-right">BTTS</th>
              <th className="py-3.5 px-3 text-center">Signal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-emerald-200/10">
            {models.map((m) => (
              <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors">
                <td className="py-3.5 px-3 min-w-[210px]">
                  <div className="text-[16px] font-bold text-[var(--text-primary)]">{m.name}</div>
                  <div className="text-[14px] text-muted-ink mt-0.5">{m.dataNote}</div>
                </td>
                <td className="py-3.5 px-2 text-right typo-table-num text-[var(--text-primary)]">
                  {m.weight}%
                </td>
                <td className="py-3.5 px-2 text-right typo-table-num text-secondary-ink">
                  {m.lambdaHome.toFixed(2)} – {m.lambdaAway.toFixed(2)}
                </td>
                <td
                  className={`py-3.5 px-2 text-right font-mono tabular-nums ${
                    m.favoredOutcome === '1' ? 'text-emerald-700 dark:text-[#4ADE80] font-bold' : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {m.probHome.toFixed(1)}%
                </td>
                <td
                  className={`py-3.5 px-2 text-right font-mono tabular-nums ${
                    m.favoredOutcome === 'X' ? 'text-amber-700 dark:text-[#FACC15] font-bold' : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {m.probDraw.toFixed(1)}%
                </td>
                <td
                  className={`py-3.5 px-2 text-right font-mono tabular-nums ${
                    m.favoredOutcome === '2' ? 'text-emerald-700 dark:text-[#4ADE80] font-bold' : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {m.probAway.toFixed(1)}%
                </td>
                <td className="py-3.5 px-2 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                  {m.probOver25.toFixed(1)}%
                </td>
                <td className="py-3.5 px-2 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                  {m.probBtts.toFixed(1)}%
                </td>
                <td className="py-3.5 px-3 text-center font-mono font-bold text-slate-900 dark:text-white">
                  {m.favoredOutcome}
                </td>
              </tr>
            ))}

            {/* Meta-Ensemble Summary Row */}
            <tr className="bg-emerald-50 dark:bg-[#16A34A]/15 border-t border-emerald-300 dark:border-[#22C55E]/40">
              <td className="py-3.5 px-3">
                <div className="font-bold text-emerald-700 dark:text-[#4ADE80]">Méta-Ensemble KOVIX07 v3.0</div>
                <div className="text-xs sm:text-[13px] text-slate-700 dark:text-white mt-0.5">
                  Agrégation adaptative des {models.length} modèles
                </div>
              </td>
              <td className="py-3.5 px-2 text-right font-mono tabular-nums text-emerald-700 dark:text-[#4ADE80] font-bold">
                100%
              </td>
              <td className="py-3.5 px-2 text-right font-mono tabular-nums text-slate-900 dark:text-white font-bold">
                {analysis.lambdaHome.toFixed(2)} – {analysis.lambdaAway.toFixed(2)}
              </td>
              <td className="py-3.5 px-2 text-right font-mono tabular-nums text-slate-900 dark:text-white font-bold">
                {analysis.probabilities.homeWin.toFixed(1)}%
              </td>
              <td className="py-3.5 px-2 text-right font-mono tabular-nums text-slate-900 dark:text-white font-bold">
                {analysis.probabilities.draw.toFixed(1)}%
              </td>
              <td className="py-3.5 px-2 text-right font-mono tabular-nums text-slate-900 dark:text-white font-bold">
                {analysis.probabilities.awayWin.toFixed(1)}%
              </td>
              <td className="py-3.5 px-2 text-right font-mono tabular-nums text-emerald-700 dark:text-[#4ADE80] font-bold">
                {analysis.probabilities.over25.toFixed(1)}%
              </td>
              <td className="py-3.5 px-2 text-right font-mono tabular-nums text-emerald-700 dark:text-[#4ADE80] font-bold">
                {analysis.probabilities.btts.toFixed(1)}%
              </td>
              <td className="py-3.5 px-3 text-center font-mono font-bold text-emerald-700 dark:text-[#4ADE80]">
                {analysis.probabilities.homeWin >= analysis.probabilities.draw &&
                analysis.probabilities.homeWin >= analysis.probabilities.awayWin
                  ? '1'
                  : analysis.probabilities.draw >= analysis.probabilities.homeWin &&
                    analysis.probabilities.draw >= analysis.probabilities.awayWin
                  ? 'X'
                  : '2'}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Monte Carlo 10,000 Simulation Telemetry Strip */}
      {mc && (
        <div className="pt-4 border-t border-slate-200 dark:border-sky-200/10 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Activity className="w-4 h-4 text-amber-600 dark:text-[#FACC15]" />
            <span>
              Projections Monte Carlo ({mc.iterations.toLocaleString('fr-FR')} simulations stochastiques)
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <div className="bg-gradient-to-br from-amber-50 to-white dark:from-amber-950/50 dark:to-[#0B1220] border border-amber-300 dark:border-amber-400/30 rounded-lg p-3.5">
              <div className="text-amber-800 dark:text-amber-200 text-xs sm:text-sm font-bold">Buts totaux (IC 90%)</div>
              <div className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-slate-900 dark:text-white mt-1">
                {mc.avgTotalGoals.toFixed(2)} ({mc.ci90GoalsLow}–{mc.ci90GoalsHigh})
              </div>
            </div>
            <div className="bg-gradient-to-br from-sky-50 to-white dark:from-sky-950/55 dark:to-[#0B1220] border border-sky-300 dark:border-sky-400/30 rounded-lg p-3.5">
              <div className="text-sky-800 dark:text-sky-200 text-xs sm:text-sm font-bold">Clean sheet {homeShortName}</div>
              <div className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-slate-900 dark:text-white mt-1">
                {mc.cleanSheetHomeProb.toFixed(1)}%
              </div>
            </div>
            <div className="bg-gradient-to-br from-violet-50 to-white dark:from-violet-950/55 dark:to-[#0B1220] border border-violet-300 dark:border-violet-400/30 rounded-lg p-3.5">
              <div className="text-violet-800 dark:text-violet-200 text-xs sm:text-sm font-bold">Clean sheet {awayShortName}</div>
              <div className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-slate-900 dark:text-white mt-1">
                {mc.cleanSheetAwayProb.toFixed(1)}%
              </div>
            </div>
            <div className="bg-gradient-to-br from-emerald-50 to-white dark:from-emerald-950/55 dark:to-[#0B1220] border border-emerald-300 dark:border-emerald-400/35 rounded-lg p-3.5">
              <div className="text-emerald-800 dark:text-[#4ADE80] text-xs sm:text-sm font-bold">Victoire +2 buts ({homeShortName} / {awayShortName})</div>
              <div className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-emerald-700 dark:text-[#4ADE80] mt-1">
                {mc.winBy2PlusHomeProb.toFixed(0)}% / {mc.winBy2PlusAwayProb.toFixed(0)}%
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Brief Methodology Cards */}
      <div className="pt-2 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {models.map((m) => (
          <div key={m.id} className="bg-slate-50 dark:bg-gradient-to-br dark:from-[#0D182D] dark:to-[#08101E] border border-slate-200 dark:border-emerald-200/15 rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display font-bold text-[var(--text-primary)] text-[17px]">{m.shortName}</span>
              <span className="text-[13px] font-mono uppercase tracking-[0.06em] font-bold text-neon-green flex items-center gap-1">
                <BarChart2 className="w-4 h-4" />
                {m.category}
              </span>
            </div>
            <p className="typo-body">
              <ColoredProse text={m.description} compact />
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};
