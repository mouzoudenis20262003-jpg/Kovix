import React from 'react';
import { ArrowRight, Brain, Crown, Lock, RefreshCw } from 'lucide-react';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { MatchCard } from '../components/MatchCard';
import { AutoScrollText } from '../components/AutoScrollText';
import { Tilt3D } from '../components/Tilt3D';
import { useFootballData } from '../context/FootballDataContext';
import { ASSETS } from '../data/demoData';
import { PageId } from '../types/kovix';

interface HomePageProps {
  onNavigate: (page: PageId) => void;
  onSelectMatch: (matchId: string) => void;
  hasVipAccess: boolean;
}

export const HomePage: React.FC<HomePageProps> = ({
  onNavigate,
  onSelectMatch,
  hasVipAccess,
}) => {
  const {
    competitions,
    matches,
    aiOverview,
    livePulse,
    lastUpdatedAt,
    isRefreshing,
    loading,
    refreshFootballData,
  } = useFootballData();

  const liveMatches = matches.filter((m) => m.status === 'live');
  const upcomingMatches = matches.filter((m) => m.status === 'upcoming');
  const recentResults = matches.filter((m) => m.status === 'finished');
  const highlightedMatches = [
    ...liveMatches,
    ...upcomingMatches.slice(0, Math.max(0, 6 - liveMatches.length)),
  ].slice(0, 6);
  const latestSyncDisplay = livePulse?.lastLiveSyncAt || lastUpdatedAt;

  return (
    <div className="space-y-6 md:space-y-10">
      {/* Hero Section */}
      <Tilt3D
        maxTilt={2.2}
        className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-emerald-300/25 bg-gradient-to-br from-white/95 via-emerald-50/60 to-teal-50/50 dark:from-[#071813]/95 dark:via-[#08131E]/95 dark:to-[#07151A]/95 backdrop-blur-xl card-3d shadow-sm dark:shadow-none"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="typo-badge inline-flex items-center gap-2 rounded-md bg-emerald-100 border border-emerald-300 text-[#007A40] dark:bg-[#00FF85]/15 dark:border-[#00FF85]/40 dark:text-[#00FF85]">
                Afrique &amp; Bénin · Live Data
              </div>
              <h1 className="typo-hero text-[var(--text-primary)]">
                Probabilités réelles &amp; <span className="text-neon-green">Top Pronostics</span>
              </h1>
              <p className="typo-body max-w-xl">
                <strong className="font-mono font-bold text-neon-green">{competitions.length || 27} championnats</strong> en direct chaque minute ·{' '}
                <strong className="font-bold text-[var(--text-primary)]">6 modèles IA</strong> ·{' '}
                <strong className="font-mono font-bold text-accent-gold">Cibles 50%–80%</strong>.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('free-picks')}
                className="btn-3d btn-3d-emerald btn-3d-sheen typo-btn inline-flex items-center gap-2.5 px-7 py-4 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Voir Top Pronostics</span>
                <ArrowRight className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('ai')}
                className="btn-3d btn-3d-sky typo-btn inline-flex items-center gap-2.5 px-7 py-4 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Brain className="w-5 h-5 text-white dark:text-[#00FF85]" />
                <span>Analyser avec l’IA</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[240px] lg:min-h-full">
            <ImageWithFallback
              src={ASSETS.heroStadium}
              alt="Stade de football illuminé de nuit avec pelouse verte"
              className="w-full h-full object-cover"
              fallbackTitle="KOVIX07 Stadium"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-white via-white/45 to-transparent dark:from-[#0B1220] dark:via-[#0B1220]/40 dark:to-transparent hidden lg:block" />
            <div className="absolute inset-0 bg-gradient-to-t from-white via-transparent to-transparent dark:from-[#0B1220] dark:via-transparent dark:to-transparent lg:hidden" />
          </div>
        </div>
      </Tilt3D>

      {/* Real Database Metrics Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Compétitions actives',
            value: String(competitions.length),
            detail: 'Flux live · Mise à jour 60 s',
            color: 'text-sky-700 dark:text-sky-300',
            surface: 'bg-gradient-to-br from-sky-50 to-white border-sky-300 dark:from-sky-950/60 dark:to-[#091120] dark:border-sky-400/30',
          },
          {
            label: 'Matchs suivis',
            value: String(matches.length),
            detail: 'En direct, à venir & terminés',
            color: 'text-indigo-700 dark:text-white',
            surface: 'bg-gradient-to-br from-indigo-50 to-white border-indigo-300 dark:from-indigo-950/55 dark:to-[#091120] dark:border-indigo-400/30',
          },
          {
            label: 'Matchs analysés IA',
            value: hasVipAccess ? String(aiOverview?.summaryStats.readyCount ?? 0) : 'VIP',
            detail: hasVipAccess ? '6 moteurs mathématiques' : 'Abonnement VIP requis',
            color: 'text-violet-700 dark:text-violet-300',
            surface: 'bg-gradient-to-br from-violet-50 to-white border-violet-300 dark:from-violet-950/60 dark:to-[#091120] dark:border-violet-400/30',
          },
          {
            label: 'Précision vérifiée',
            value: hasVipAccess
              ? aiOverview?.metrics?.winRate !== null && aiOverview?.metrics?.winRate !== undefined
                ? `${aiOverview.metrics.winRate.toFixed(1)}%`
                : 'Actif'
              : 'VIP',
            detail: hasVipAccess
              ? aiOverview?.metrics
                ? `Brier ${aiOverview.metrics.brierScore?.toFixed(3)}`
                : 'KOVIX07 v2.0'
              : 'Analyses réservées VIP',
            color: 'text-emerald-700 dark:text-[#4ADE80]',
            surface: 'bg-gradient-to-br from-emerald-50 to-white border-emerald-300 dark:from-emerald-950/60 dark:to-[#091120] dark:border-emerald-400/35',
          },
        ].map((stat, idx) => (
          <Tilt3D
            key={stat.label}
            maxTilt={3.5}
            style={{ animationDelay: `${idx * 55}ms` }}
            className={`${stat.surface} animate-kovix-row border rounded-2xl p-5 space-y-2 card-3d shadow-sm dark:shadow-none backdrop-blur-md`}
          >
            <div className="text-[14px] lg:text-[15px] font-semibold text-secondary-ink">{stat.label}</div>
            <div className={`typo-stat ${stat.color}`}>{stat.value}</div>
            <div className="text-[13px] lg:text-[14px] font-medium text-muted-ink">{stat.detail}</div>
          </Tilt3D>
        ))}
      </section>

      {/* Priority Competitions */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="typo-h2 text-heading-gradient">Compétitions actives</h2>
            <p className="typo-body mt-1.5">
              <strong className="font-mono font-bold text-neon-green">16</strong> championnats et{' '}
              <strong className="font-mono font-bold text-neon-green">11</strong> tournois suivis en direct.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('football')}
            className="btn-3d btn-3d-navy btn-3d-sm typo-btn px-5 py-2.5 rounded-xl text-neon-green inline-flex items-center gap-2 cursor-pointer shrink-0"
          >
            <span>Voir les {competitions.length}</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
        {loading ? (
          <div className="typo-body">Chargement des compétitions...</div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {competitions.slice(0, 12).map((comp) => (
              <button
                key={comp.id}
                type="button"
                onClick={() => onNavigate('football')}
                className="bg-white dark:bg-gradient-to-br dark:from-[#0D172B] dark:to-[#08101D] border border-slate-200 hover:border-emerald-400 dark:border-emerald-300/20 dark:hover:border-[#00FF85]/50 rounded-xl p-4 text-left cursor-pointer card-3d shadow-sm dark:shadow-none"
              >
                <AutoScrollText
                  className="text-[17px] lg:text-[18px] font-bold text-[var(--text-primary)]"
                  title={comp.name}
                >
                  {comp.name}
                </AutoScrollText>
                <div className="text-[14px] text-secondary-ink mt-1 flex items-center gap-1.5 min-w-0">
                  <AutoScrollText className="flex-1 font-medium" title={comp.country}>
                    {comp.country}
                  </AutoScrollText>
                  <span aria-hidden="true">·</span>
                  <span className="typo-table-num font-bold shrink-0 text-neon-green">{comp.matchesCount} matchs</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Live & Upcoming Matches */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="typo-h2 text-heading-gradient">
              Matchs réels {liveMatches.length > 0 ? `(${liveMatches.length} live)` : ''}
            </h2>
            <p className="typo-body mt-1.5">
              Actualisation toutes les <strong className="font-mono font-bold text-[var(--text-primary)]">60 s</strong>
              {latestSyncDisplay
                ? ` · Dernière synchro : ${new Date(latestSyncDisplay).toLocaleTimeString('fr-FR')}`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshFootballData(true)}
            className="btn-3d btn-3d-navy btn-3d-sm typo-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl cursor-pointer"
          >
            <RefreshCw className={`w-5 h-5 text-neon-green ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Actualisation...' : 'Actualiser'}</span>
          </button>
        </div>

        {loading ? (
          <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-8 text-center text-base font-semibold text-slate-800 dark:text-white">
            Synchronisation des matchs réels en cours...
          </div>
        ) : highlightedMatches.length === 0 ? (
          <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-8 text-center space-y-2">
            <p className="text-base font-semibold text-slate-800 dark:text-white">Aucun match en cours ou à venir sur la fenêtre actuelle.</p>
            <button
              type="button"
              onClick={() => onNavigate('results')}
              className="btn-3d btn-3d-emerald btn-3d-sm px-4 py-2 rounded-lg text-sm font-extrabold cursor-pointer"
            >
              Consulter les résultats récents
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {highlightedMatches.map((match) => (
              <MatchCard key={match.id} match={match} onSelectMatch={onSelectMatch} />
            ))}
          </div>
        )}
      </section>

      {/* Predictive Engine, Top Pronostics & Top Pro Preview */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 border border-emerald-300 dark:from-[#062216] dark:via-[#0B1726] dark:to-[#081220] dark:border-[#00FF85]/35 rounded-xl p-6 space-y-4 card-3d shadow-sm dark:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="typo-h2 text-neon-green">
              Top Pronostics
            </h2>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate(hasVipAccess ? 'free-picks' : 'vip-subscription')}
                className="btn-3d btn-3d-emerald btn-3d-sm typo-btn px-5 py-2.5 rounded-xl cursor-pointer"
              >
                {hasVipAccess ? 'Ouvrir' : 'Débloquer'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate(hasVipAccess ? 'history' : 'stats')}
                className="btn-3d btn-3d-navy btn-3d-sm typo-btn px-4 py-2.5 rounded-xl cursor-pointer"
              >
                {hasVipAccess ? 'Historique' : 'Stats'}
              </button>
            </div>
          </div>
          {!hasVipAccess ? (
            <div className="flex items-start gap-3 typo-body">
              <Lock className="w-5 h-5 text-neon-green shrink-0 mt-1" />
              <span>
                Analyses IA réservées aux membres <strong className="text-accent-gold">VIP</strong>. Statistiques en accès libre.
              </span>
            </div>
          ) : (
            <p className="typo-body">
              Cibles <strong className="text-neon-green font-mono">50%–80%</strong> · Cotes{' '}
              <strong className="text-accent-gold font-mono">1.25–2.20</strong>. Aucune petite cote forcée.
            </p>
          )}
        </div>

        <div className="bg-gradient-to-br from-amber-50 via-white to-orange-50/60 border border-amber-300 dark:from-[#1F1809] dark:via-[#151324] dark:to-[#0B111E] dark:border-[#D4AF37]/45 rounded-xl p-6 space-y-4 card-3d shadow-sm dark:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Crown className="w-7 h-7 text-accent-gold shrink-0" />
              <h2 className="typo-h2 text-accent-gold">Top Pro</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(hasVipAccess ? 'vip-picks' : 'vip-subscription')}
              className="btn-3d btn-3d-gold btn-3d-sm typo-btn px-5 py-2.5 rounded-xl cursor-pointer"
            >
              {hasVipAccess ? 'Ouvrir' : 'Débloquer'}
            </button>
          </div>
          {!hasVipAccess ? (
            <div className="flex items-start gap-3 typo-body">
              <Lock className="w-5 h-5 text-accent-gold shrink-0 mt-1" />
              <span>
                Sélections <strong className="text-accent-gold font-mono">1.30–2.20</strong> + <strong className="text-[var(--text-primary)]">DNB &amp; Combos</strong> via MTN MoMo.
              </span>
            </div>
          ) : (
            <p className="typo-body text-neon-green font-semibold">
              Accès Top Pro actif : sélections multi-marchés débloquées.
            </p>
          )}
        </div>
      </section>

      {/* Recent Results */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="typo-h2 text-heading-gradient">Résultats récents</h2>
          <button
            type="button"
            onClick={() => onNavigate('results')}
            className="btn-3d btn-3d-navy btn-3d-sm typo-btn px-5 py-2.5 rounded-xl text-neon-green cursor-pointer"
          >
            Tous ({recentResults.length})
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {recentResults.slice(0, 4).map((match) => (
            <MatchCard key={match.id} match={match} onSelectMatch={onSelectMatch} compact />
          ))}
        </div>
      </section>
    </div>
  );
};
