import React, { useEffect, useState } from 'react';
import { AlertTriangle, Brain, CheckCircle2, ShieldAlert } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ClubBadge } from '../components/ClubBadge';
import { AutoScrollText } from '../components/AutoScrollText';
import { AiScanTriggerBar, ColoredProse } from '../components/ColoredProse';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { MultiModelBreakdownCard } from '../components/MultiModelBreakdownCard';
import { ScoreMatrixCard } from '../components/ScoreMatrixCard';
import { TopMarketsPanel } from '../components/TopMarketsPanel';
import { VipLockGate } from '../components/VipLockGate';
import { useAuth } from '../context/AuthContext';
import { useFootballData } from '../context/FootballDataContext';
import { useTheme } from '../context/ThemeContext';
import { ASSETS } from '../data/demoData';
import { PageId } from '../types/kovix';

interface KovixAiPageProps {
  onSelectMatch: (matchId: string) => void;
  onNavigate: (page: PageId) => void;
}

export const KovixAiPage: React.FC<KovixAiPageProps> = ({ onSelectMatch, onNavigate }) => {
  const { session } = useAuth();
  const { matches, aiOverview, loading } = useFootballData();
  const { isDark } = useTheme();
  const hasVipAccess = Boolean(session?.isVip || session?.isAdmin);
  const [selectedMatchId, setSelectedMatchId] = useState<string>('');
  const [aiAnimKey, setAiAnimKey] = useState(0);

  useEffect(() => {
    if (!selectedMatchId && matches.length > 0) {
      const preferred =
        matches.find((m) => m.status !== 'finished' && m.aiAnalysis?.dataReady) ||
        matches.find((m) => m.aiAnalysis?.dataReady) ||
        matches[0];
      setSelectedMatchId(preferred.id);
    }
  }, [matches, selectedMatchId]);

  const match = matches.find((m) => m.id === selectedMatchId) || matches[0];
  const ai = match?.aiAnalysis ?? null;
  const probs = ai?.probabilities;
  const metrics = aiOverview?.metrics;

  return (
    <div className="space-y-6 md:space-y-10">
      {/* Header Banner */}
      <section className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-emerald-200/15 rounded-2xl overflow-hidden shadow-sm dark:shadow-none">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-8 p-6 sm:p-8 space-y-4">
            <div className="typo-badge inline-flex items-center gap-2 rounded-md bg-emerald-100 text-[#007A40] dark:bg-[#00FF85]/15 dark:text-[#00FF85]">
              <Brain className="w-4 h-4" />
              <span>
                {aiOverview?.activeModel?.algorithm || 'Dixon-Coles + Dynamic Elo'}
              </span>
            </div>
            <h1 className="typo-h2 text-heading-gradient">
              KOVIX07 AI · <span className="text-neon-green">Analyse 6 modèles</span>
            </h1>
            <p className="typo-body max-w-2xl">
              <strong className="text-neon-green">Dixon-Coles</strong> ·{' '}
              <strong className="text-[var(--text-primary)]">Glicko-2</strong> ·{' '}
              <strong className="text-[var(--text-primary)]">Momentum</strong> ·{' '}
              <strong className="text-[var(--text-primary)]">Proxy xG</strong> ·{' '}
              <strong className="text-accent-gold">Monte Carlo 10k</strong> ·{' '}
              <strong className="text-neon-green">Shin Marché</strong>.
            </p>
            {hasVipAccess && aiOverview?.activeModel && (
              <div className="flex flex-wrap items-center gap-4 text-sm text-slate-800 dark:text-white pt-1">
                <span>
                  Modèle : <strong className="font-mono text-violet-700 dark:text-violet-300">{aiOverview.activeModel.versionTag}</strong>
                </span>
                <span>
                  Matchs prêts : <strong className="font-mono text-emerald-700 dark:text-[#4ADE80]">{aiOverview.summaryStats.readyCount}</strong>
                </span>
                <span>
                  En attente : <strong className="font-mono text-amber-700 dark:text-amber-300">{aiOverview.summaryStats.blockedCount}</strong>
                </span>
              </div>
            )}
          </div>
          <div className="lg:col-span-4 relative min-h-[160px] lg:min-h-full">
            <ImageWithFallback
              src={ASSETS.tacticalPitch}
              alt="Schéma tactique de terrain football sombre"
              className="w-full h-full object-cover opacity-90 dark:opacity-85"
              fallbackTitle="KOVIX07 AI"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-white via-white/45 to-transparent dark:from-[#0B1220] dark:via-[#0B1220]/40 dark:to-transparent hidden lg:block" />
          </div>
        </div>
      </section>

      {!hasVipAccess ? (
        <VipLockGate
          title="Toutes les analyses KOVIX07 AI sont réservées aux abonnés VIP"
          description="Sans abonnement VIP actif, aucune analyse prédictive, probabilité ou matrice de scores n’est accessible. Vous pouvez toutefois consulter gratuitement toutes les statistiques et classements dans Match Center et Statistiques avancées."
          onNavigate={onNavigate}
        />
      ) : (
        <>
      {/* Real Match Analysis Workspace */}
      <section className="min-w-0 bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-4 sm:p-6 space-y-6 shadow-sm dark:shadow-none">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-sky-200/10">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Analyseur IA par match
            </h2>
            <p className="text-sm text-slate-700 dark:text-white mt-0.5">
              Choisissez une affiche et lancez le scan <span className="text-emerald-700 dark:text-[#4ADE80] font-bold">6 modèles</span> pour révéler les meilleures cotes.
            </p>
          </div>

          {matches.length > 0 && (
            <select
              value={match?.id || ''}
              onChange={(e) => setSelectedMatchId(e.target.value)}
              className="px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/20 text-sm text-slate-900 dark:text-white max-w-md focus:outline-none focus:border-[#22C55E]"
            >
              {matches.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.homeTeam.name} vs {m.awayTeam.name} — {m.competitionName} ({m.date})
                </option>
              ))}
            </select>
          )}
        </div>

        {loading ? (
          <div className="py-6 text-base text-slate-800 dark:text-white">Chargement des analyses KOVIX07 AI...</div>
        ) : !match || !ai ? (
          <div className="py-6 text-base text-slate-800 dark:text-white">
            Analyses IA en attente de calcul sur les matchs synchronisés.
          </div>
        ) : (
          <>
            {/* Selected Match Clubs Banner */}
            <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-sky-200/12 rounded-xl p-4">
              <div className="flex items-center gap-3 min-w-0">
                <ClubBadge logoUrl={match.homeTeam.logoUrl} name={match.homeTeam.name} code={match.homeTeam.code} size="md" />
                <div className="min-w-0 max-w-[180px] sm:max-w-[260px]">
                  <AutoScrollText className="text-base sm:text-lg font-bold text-slate-900 dark:text-white" title={match.homeTeam.name}>
                    {match.homeTeam.name}
                  </AutoScrollText>
                </div>
                <span className="text-sm font-mono text-sky-700 dark:text-sky-300 font-bold shrink-0">vs</span>
                <div className="min-w-0 max-w-[180px] sm:max-w-[260px]">
                  <AutoScrollText className="text-base sm:text-lg font-bold text-slate-900 dark:text-white" title={match.awayTeam.name}>
                    {match.awayTeam.name}
                  </AutoScrollText>
                </div>
                <ClubBadge logoUrl={match.awayTeam.logoUrl} name={match.awayTeam.name} code={match.awayTeam.code} size="md" />
              </div>
              <span className="text-sm text-slate-600 dark:text-slate-100 font-mono">
                {match.competitionName} · {match.date}
              </span>
            </div>

            {/* Interactive Animated AI Scan Trigger */}
            <AiScanTriggerBar
              matchLabel={`${match.homeTeam.name} vs ${match.awayTeam.name}`}
              recommendedSelection={ai.dataReady ? ai.recommendedSelection : undefined}
              recommendedProbability={ai.dataReady ? ai.recommendedProbability : undefined}
              onScanComplete={() => setAiAnimKey((k) => k + 1)}
            />

            {/* Data Gate, Confidence & Recommendation */}
            <div key={`${match.id}-${aiAnimKey}`} className="space-y-6 animate-kovix-reveal">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-gradient-to-br from-emerald-50 to-white dark:from-emerald-950/60 dark:to-[#08131D] border border-emerald-300 dark:border-emerald-400/35 rounded-xl p-4 space-y-1 card-3d">
                  <div className="text-xs sm:text-sm font-bold text-emerald-800 dark:text-emerald-200">Contrôle des données</div>
                  <div className="flex items-center gap-2 text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                    {ai.dataReady ? (
                      <>
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-[#4ADE80]" />
                        <span className="text-emerald-700 dark:text-[#4ADE80]">Données validées</span>
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                        <span className="text-rose-700 dark:text-rose-300">Données insuffisantes</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="bg-gradient-to-br from-sky-50 to-white dark:from-sky-950/60 dark:to-[#08111E] border border-sky-300 dark:border-sky-400/35 rounded-xl p-4 space-y-1 card-3d">
                  <div className="text-xs sm:text-sm font-bold text-sky-800 dark:text-sky-200">Confiance du consensus</div>
                  <div
                    className={`text-base sm:text-lg font-extrabold ${
                      ai.confidenceLevel === 'Confiance élevée'
                        ? 'text-emerald-700 dark:text-[#4ADE80]'
                        : ai.confidenceLevel === 'Confiance modérée'
                        ? 'text-amber-700 dark:text-[#FACC15]'
                        : 'text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {ai.confidenceLevel} {ai.dataReady ? `(${ai.confidenceScore}/100)` : ''}
                  </div>
                </div>

                <div className="bg-gradient-to-br from-violet-50 to-white dark:from-violet-950/70 dark:to-[#0C1022] border border-violet-300 dark:border-violet-400/45 rounded-xl p-4 space-y-1 card-3d">
                  <div className="text-xs sm:text-sm text-violet-700 dark:text-violet-300 font-extrabold">Top Prono IA (50–80%)</div>
                  <AutoScrollText
                    className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white"
                    title={ai.dataReady && ai.recommendedSelection ? ai.recommendedSelection : undefined}
                  >
                    {ai.dataReady && ai.recommendedSelection
                      ? (
                        <>
                          <span className="text-violet-900 dark:text-violet-100">{ai.recommendedSelection}</span>{' '}
                          <span className="font-mono text-emerald-700 dark:text-[#4ADE80] ml-1">({ai.recommendedProbability?.toFixed(1)}%)</span>
                        </>
                      )
                      : 'Aucune recommandation émise'}
                  </AutoScrollText>
                </div>
              </div>

            {!ai.dataReady ? (
              <div className="bg-rose-50 border border-rose-300 dark:bg-rose-500/10 dark:border-rose-500/25 rounded-xl p-5 space-y-2">
                <div className="flex items-center gap-2 text-base font-bold text-rose-700 dark:text-rose-300">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Analyse bloquée par le contrôle de qualité</span>
                </div>
                <p className="text-sm sm:text-[15px] text-slate-800 dark:text-white leading-relaxed">
                  <ColoredProse text={ai.summary} homeName={match.homeTeam.name} awayName={match.awayTeam.name} />
                </p>
                {ai.missingReason && (
                  <p className="text-sm text-rose-800 dark:text-rose-200">Détail : {ai.missingReason}</p>
                )}
              </div>
            ) : (
              <div className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Explanation & Pros/Cons */}
                  <div className="lg:col-span-7 space-y-4">
                    <div className="bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 dark:from-[#062216] dark:via-[#0B1528] dark:to-[#081A22] border border-emerald-300 dark:border-[#00FF85]/35 rounded-xl p-6 space-y-3 card-3d">
                      <div className="flex flex-wrap items-center gap-3">
                        {ai.recommendedProbability !== null && (
                          <span className="typo-stat text-neon-green">
                            {ai.recommendedProbability.toFixed(0)}%
                          </span>
                        )}
                        <div className="space-y-1">
                          <div className="typo-badge inline-block rounded-md bg-emerald-100 text-[#007A40] dark:bg-[#00FF85]/15 dark:text-[#00FF85]">
                            Synthèse IA
                          </div>
                          <h3 className="typo-h3 text-[var(--text-primary)]">
                            {ai.recommendedSelection || 'Verdict mathématique'}
                          </h3>
                        </div>
                      </div>
                      <p className="typo-body">
                        <ColoredProse
                          text={ai.summary}
                          homeName={match.homeTeam.name}
                          awayName={match.awayTeam.name}
                          compact
                        />
                      </p>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                      <div className="bg-gradient-to-br from-sky-50 to-white dark:from-sky-950/60 dark:to-[#08101E] border border-sky-300 dark:border-sky-400/30 rounded-lg p-3.5">
                        <div className="text-sky-700 dark:text-sky-300 font-bold">Elo Domicile</div>
                        <div className="font-mono text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                          {Math.round(ai.eloHome)}
                        </div>
                      </div>
                      <div className="bg-gradient-to-br from-amber-50 to-white dark:from-amber-950/55 dark:to-[#10121D] border border-amber-300 dark:border-amber-400/30 rounded-lg p-3.5">
                        <div className="text-amber-700 dark:text-amber-300 font-bold">Elo Extérieur</div>
                        <div className="font-mono text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                          {Math.round(ai.eloAway)}
                        </div>
                      </div>
                      <div className="bg-gradient-to-br from-emerald-50 to-white dark:from-emerald-950/60 dark:to-[#071516] border border-emerald-300 dark:border-emerald-400/35 rounded-lg p-3.5">
                        <div className="text-emerald-700 dark:text-[#4ADE80] font-bold">xG λ Dom.</div>
                        <div className="font-mono text-xl font-extrabold text-emerald-700 dark:text-[#4ADE80] mt-0.5">
                          {ai.lambdaHome.toFixed(2)}
                        </div>
                      </div>
                      <div className="bg-gradient-to-br from-violet-50 to-white dark:from-violet-950/60 dark:to-[#0B0F1F] border border-violet-300 dark:border-violet-400/35 rounded-lg p-3.5">
                        <div className="text-violet-700 dark:text-violet-300 font-bold">xG λ Ext.</div>
                        <div className="font-mono text-xl font-extrabold text-violet-800 dark:text-violet-200 mt-0.5">
                          {ai.lambdaAway.toFixed(2)}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[15px] pt-1">
                      <div className="bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 dark:from-emerald-950/75 dark:via-[#091A1C] dark:to-[#071118] border border-emerald-300 dark:border-emerald-400/40 rounded-xl p-4 sm:p-5 space-y-2.5 card-3d">
                        <div className="font-extrabold text-emerald-700 dark:text-[#4ADE80] text-base sm:text-lg">Points forts détectés</div>
                        <ul className="space-y-2.5 list-disc list-inside text-slate-800 dark:text-white">
                          {ai.favorablePoints.map((p, idx) => (
                            <li key={idx}>
                              <ColoredProse
                                text={p}
                                homeName={match.homeTeam.name}
                                awayName={match.awayTeam.name}
                                tone="emerald"
                              />
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="bg-gradient-to-br from-amber-50 via-white to-orange-50/60 dark:from-amber-950/70 dark:via-[#171419] dark:to-[#0C0F18] border border-amber-300 dark:border-amber-400/40 rounded-xl p-4 sm:p-5 space-y-2.5 card-3d">
                        <div className="font-extrabold text-amber-700 dark:text-[#FACC15] text-base sm:text-lg">Points de vigilance</div>
                        <ul className="space-y-2.5 list-disc list-inside text-slate-800 dark:text-white">
                          {[...ai.unfavorablePoints, ...ai.risks].map((p, idx) => (
                            <li key={idx}>
                              <ColoredProse
                                text={p}
                                homeName={match.homeTeam.name}
                                awayName={match.awayTeam.name}
                                tone="amber"
                              />
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => onSelectMatch(match.id)}
                        className="btn-3d btn-3d-emerald btn-3d-sheen inline-flex items-center gap-2 px-5 py-3 rounded-xl text-[15px] font-extrabold cursor-pointer"
                      >
                        Ouvrir la fiche complète du match →
                      </button>
                    </div>
                  </div>

                  {/* Probabilities & Top Exact Scores */}
                  <div className="lg:col-span-5 bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-sky-200/12 rounded-xl p-5 space-y-5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">Probabilités calculées</h3>
                      <span className="text-xs sm:text-sm font-mono text-sky-700 dark:text-sky-200">{ai.modelVersion}</span>
                    </div>

                    {probs && (
                      <div className="space-y-2.5 text-sm">
                        <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-sky-200/10">
                          <span className="text-slate-700 dark:text-white">{match.homeTeam.shortName} (1)</span>
                          <span className="font-mono tabular-nums font-bold text-sky-700 dark:text-sky-300">{probs.homeWin.toFixed(1)}%</span>
                        </div>
                        <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-sky-200/10">
                          <span className="text-slate-700 dark:text-white">Nul (X)</span>
                          <span className="font-mono tabular-nums font-bold text-amber-700 dark:text-[#FACC15]">{probs.draw.toFixed(1)}%</span>
                        </div>
                        <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-sky-200/10">
                          <span className="text-slate-700 dark:text-white">{match.awayTeam.shortName} (2)</span>
                          <span className="font-mono tabular-nums font-bold text-amber-700 dark:text-amber-300">{probs.awayWin.toFixed(1)}%</span>
                        </div>
                        <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-sky-200/10">
                          <span className="text-slate-700 dark:text-white">Plus de 1,5 buts</span>
                          <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">{probs.over15.toFixed(1)}%</span>
                        </div>
                        <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-sky-200/10">
                          <span className="text-slate-700 dark:text-white">Plus de 2,5 buts</span>
                          <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-[#4ADE80]">{probs.over25.toFixed(1)}%</span>
                        </div>
                        <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-sky-200/10">
                          <span className="text-slate-700 dark:text-white">Plus de 3,5 buts</span>
                          <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">{probs.over35.toFixed(1)}%</span>
                        </div>
                        <div className="flex justify-between py-1.5">
                          <span className="text-slate-700 dark:text-white">Les deux marquent (BTTS)</span>
                          <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-[#4ADE80]">{probs.btts.toFixed(1)}%</span>
                        </div>
                      </div>
                    )}

                    <div className="pt-3 border-t border-slate-200 dark:border-sky-200/10 space-y-2">
                      <div className="text-sm font-bold text-slate-900 dark:text-white">Top 5 scores exacts probables</div>
                      <div className="grid grid-cols-5 gap-2 text-center font-mono text-sm">
                        {ai.topScores.map((s) => (
                          <div key={s.score} className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/15 rounded-md py-2.5 px-1">
                            <div className="font-bold text-slate-900 dark:text-white">{s.score}</div>
                            <div className="text-xs font-bold text-emerald-700 dark:text-[#4ADE80] mt-0.5">{s.probability.toFixed(1)}%</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 6 Calculation Models Breakdown + Monte Carlo 10k */}
                <MultiModelBreakdownCard
                  homeShortName={match.homeTeam.shortName}
                  awayShortName={match.awayTeam.shortName}
                  analysis={ai}
                />

                {/* Score Matrix & Market Comparison */}
                <ScoreMatrixCard
                  homeTeam={match.homeTeam}
                  awayTeam={match.awayTeam}
                  scoreMatrix={ai.scoreMatrix}
                  topScores={ai.topScores}
                  subtitle="Matrice consensuelle (Dixon-Coles + Momentum + Bayésien + Monte Carlo 10k)"
                />

                <TopMarketsPanel
                  markets={ai.markets}
                  matchLabel={`${match.homeTeam.name} vs ${match.awayTeam.name}`}
                  hasVipAccess={hasVipAccess}
                  title="Top Pronostics, Top Pro & Comparaison des marchés"
                />
              </div>
            )}
            </div>
          </>
        )}
      </section>

      {/* Empirical Out-of-Sample Evaluation & Calibration */}
      <section className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-6 space-y-6 shadow-sm dark:shadow-none">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Évaluation empirique & calibration du moteur (Matchs terminés réels)
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-100 mt-0.5">
            {metrics?.periodLabel || 'Validation hors échantillon par exclusion du match évalué (leave-one-out).'}
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-emerald-200/15 rounded-xl p-5 space-y-1.5">
            <div className="text-[14px] text-secondary-ink font-semibold">Exactitude 1X2</div>
            <div className="typo-stat text-neon-green">
              {metrics?.winRate !== null && metrics?.winRate !== undefined ? `${metrics.winRate.toFixed(1)}%` : 'N/D'}
            </div>
            <div className="text-[13px] text-muted-ink">Échantillon : {metrics?.sampleSize ?? 0} matchs</div>
          </div>
          <div className="bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-emerald-200/15 rounded-xl p-5 space-y-1.5">
            <div className="text-[14px] text-secondary-ink font-semibold">Brier Score</div>
            <div className="typo-stat text-[var(--text-primary)]">
              {metrics?.brierScore !== null && metrics?.brierScore !== undefined ? metrics.brierScore.toFixed(3) : 'N/D'}
            </div>
            <div className="text-[13px] text-muted-ink">Réf. aléatoire : 0.667</div>
          </div>
          <div className="bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-emerald-200/15 rounded-xl p-5 space-y-1.5">
            <div className="text-[14px] text-secondary-ink font-semibold">Log Loss</div>
            <div className="typo-stat text-[var(--text-primary)]">
              {metrics?.logLoss !== null && metrics?.logLoss !== undefined ? metrics.logLoss.toFixed(3) : 'N/D'}
            </div>
            <div className="text-[13px] text-muted-ink">Réf. uniforme : 1.099</div>
          </div>
          <div className="bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-emerald-200/15 rounded-xl p-5 space-y-1.5">
            <div className="text-[14px] text-secondary-ink font-semibold">Calibration (ECE)</div>
            <div className="typo-stat text-accent-gold">
              {metrics?.calibrationError !== null && metrics?.calibrationError !== undefined
                ? metrics.calibrationError.toFixed(3)
                : 'N/D'}
            </div>
            <div className="text-[13px] text-muted-ink">Écart prob. vs réel</div>
          </div>
        </div>

        {aiOverview && aiOverview.calibrationBins.length > 0 && (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={aiOverview.calibrationBins} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.09)'} />
                <XAxis dataKey="bucket" stroke={isDark ? '#E2E8F0' : '#334155'} fontSize={13} />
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
                <Legend wrapperStyle={{ fontSize: '13px', color: isDark ? '#FFFFFF' : '#0F172A' }} />
                <Bar dataKey="expectedWinRate" name="Probabilité prédite moy. (%)" fill="#64748B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="observedWinRate" name="Réussite réelle observée (%)" fill="#16A34A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {metrics?.leaderboard && metrics.leaderboard.length > 0 && (
          <div className="space-y-3 pt-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Performance comparative des 6 modèles & Méta-Ensemble (sur matchs terminés)
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-100">
                Classés par Brier Score croissant (plus le Brier Score et le Log Loss sont bas, plus le modèle est précis).
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-100 dark:bg-[#070C17] border-b border-slate-200 dark:border-sky-200/12 text-xs sm:text-sm text-sky-800 dark:text-sky-200 font-semibold">
                    <th className="py-3 px-3">Modèle</th>
                    <th className="py-3 px-3 text-right">Matchs</th>
                    <th className="py-3 px-3 text-right">Exactitude 1X2</th>
                    <th className="py-3 px-3 text-right">Brier Score</th>
                    <th className="py-3 px-3 text-right">Log Loss</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-sky-200/10">
                  {metrics.leaderboard.map((row) => (
                    <tr
                      key={row.modelId}
                      className={row.modelId === 'ensemble' ? 'bg-emerald-50 dark:bg-[#16A34A]/15' : ''}
                    >
                      <td className="py-3 px-3 font-bold text-slate-900 dark:text-white">{row.modelName}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                        {row.sampleSize}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-[#4ADE80] font-bold">
                        {row.winRate.toFixed(1)}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                        {row.brierScore.toFixed(3)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                        {row.logLoss.toFixed(3)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {aiOverview && aiOverview.recentEvaluations.length > 0 && (
          <div className="overflow-x-auto pt-2">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="bg-slate-100 dark:bg-[#070C17] border-b border-slate-200 dark:border-sky-200/12 text-xs sm:text-sm text-sky-800 dark:text-sky-200 font-semibold">
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Rencontre</th>
                  <th className="py-3 px-3 text-center">Score réel</th>
                  <th className="py-3 px-3 text-right">Modèle (1 / X / 2)</th>
                  <th className="py-3 px-3 text-center">Prédit / Réel</th>
                  <th className="py-3 px-3 text-right">Brier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-sky-200/10">
                {aiOverview.recentEvaluations.map((ev) => (
                  <tr key={ev.matchId}>
                    <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-100">{ev.date}</td>
                    <td className="py-2.5 px-3 text-slate-900 dark:text-white font-semibold">{ev.matchLabel}</td>
                    <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-900 dark:text-white">{ev.actualScore}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-800 dark:text-white">
                      {ev.probHome.toFixed(0)}% / {ev.probDraw.toFixed(0)}% / {ev.probAway.toFixed(0)}%
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono">
                      <span className={ev.isCorrect ? 'text-emerald-700 dark:text-[#4ADE80] font-bold' : 'text-rose-700 dark:text-rose-300 font-bold'}>
                        {ev.predictedOutcome} / {ev.actualOutcome}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-900 dark:text-white">{ev.brierScore.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
        </>
      )}
    </div>
  );
};
