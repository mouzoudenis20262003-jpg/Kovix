import React, { useState } from 'react';
import { ArrowLeft, Brain, Info, RefreshCw } from 'lucide-react';
import { ClubBadge } from '../components/ClubBadge';
import { AutoScrollText } from '../components/AutoScrollText';
import { AiScanTriggerBar, ColoredProse } from '../components/ColoredProse';
import { MultiModelBreakdownCard } from '../components/MultiModelBreakdownCard';
import { ScoreMatrixCard } from '../components/ScoreMatrixCard';
import { TopMarketsPanel } from '../components/TopMarketsPanel';
import { VipLockGate } from '../components/VipLockGate';
import { useAuth } from '../context/AuthContext';
import { useFootballData } from '../context/FootballDataContext';
import { PageId } from '../types/kovix';

interface MatchDetailPageProps {
  matchId: string;
  onSelectMatch: (matchId: string) => void;
  onNavigate: (page: PageId) => void;
}

const UnavailableNotice: React.FC<{ label: string }> = ({ label }) => (
  <div className="flex items-center gap-2 text-sm text-amber-800 bg-amber-50 border border-amber-300 dark:text-amber-200 dark:bg-amber-500/15 dark:border-amber-400/30 rounded-lg px-4 py-3">
    <Info className="w-4 h-4 shrink-0" />
    <span>{label}</span>
  </div>
);

export const MatchDetailPage: React.FC<MatchDetailPageProps> = ({
  matchId,
  onSelectMatch,
  onNavigate,
}) => {
  const { session } = useAuth();
  const { matches, standings, isRefreshing, loading, refreshFootballData } = useFootballData();
  const hasVipAccess = Boolean(session?.isVip || session?.isAdmin);
  const [aiAnimKey, setAiAnimKey] = useState(0);

  if (loading) {
    return (
      <div className="py-10 text-sm text-slate-600 dark:text-slate-300">
        Chargement de l’analyse du match depuis PostgreSQL...
      </div>
    );
  }

  const match = matches.find((m) => m.id === matchId) || matches[0];
  if (!match) {
    return (
      <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-8 text-center space-y-3 shadow-sm dark:shadow-none">
        <p className="text-base font-medium text-slate-900 dark:text-white">Aucun match disponible pour l’instant.</p>
        <button
          type="button"
          onClick={() => onNavigate('match-center')}
          className="text-sm font-semibold text-emerald-700 dark:text-[#4ADE80] hover:underline cursor-pointer"
        >
          Retour au Match Center
        </button>
      </div>
    );
  }

  const compStandings = standings[match.competitionId]?.rows || [];
  const homeStanding =
    compStandings.find((r) => r.team === match.homeTeam.name) ||
    match.domesticStandings?.home ||
    null;
  const awayStanding =
    compStandings.find((r) => r.team === match.awayTeam.name) ||
    match.domesticStandings?.away ||
    null;
  const s = match.stats;

  const calcRecentAvg = (list: typeof s extends null ? never : NonNullable<typeof s>['homeRecentMatches']) => {
    if (!Array.isArray(list) || list.length === 0) return { gf: null, ga: null };
    const gf = list.reduce((acc, g) => acc + g.goalsFor, 0) / list.length;
    const ga = list.reduce((acc, g) => acc + g.goalsAgainst, 0) / list.length;
    return { gf: gf.toFixed(2), ga: ga.toFixed(2) };
  };
  const hRecentAvg = calcRecentAvg(s?.homeRecentMatches);
  const aRecentAvg = calcRecentAvg(s?.awayRecentMatches);

  const homeAvgScored =
    homeStanding && homeStanding.played > 0
      ? (homeStanding.goalsFor / homeStanding.played).toFixed(2)
      : hRecentAvg.gf;
  const homeAvgConceded =
    homeStanding && homeStanding.played > 0
      ? (homeStanding.goalsAgainst / homeStanding.played).toFixed(2)
      : hRecentAvg.ga;
  const awayAvgScored =
    awayStanding && awayStanding.played > 0
      ? (awayStanding.goalsFor / awayStanding.played).toFixed(2)
      : aRecentAvg.gf;
  const awayAvgConceded =
    awayStanding && awayStanding.played > 0
      ? (awayStanding.goalsAgainst / awayStanding.played).toFixed(2)
      : aRecentAvg.ga;

  const getTeamRecentMatches = (teamId: string, enriched?: typeof s extends null ? never : NonNullable<typeof s>['homeRecentMatches']) => {
    if (Array.isArray(enriched) && enriched.length > 0) {
      return enriched.slice(0, 5).map((g, idx) => ({
        id: g.id || `${teamId}-${idx}`,
        clickable: false,
        opponent: {
          name: g.opponent,
          shortName: g.opponent.slice(0, 10),
          code: g.opponent.slice(0, 3).toUpperCase(),
          logoUrl: g.opponentLogo,
        },
        score: g.score,
        resChar: g.result,
      }));
    }
    return matches
      .filter(
        (m) =>
          m.status === 'finished' &&
          m.homeScore !== null &&
          m.awayScore !== null &&
          (m.homeTeam.id === teamId || m.awayTeam.id === teamId)
      )
      .slice(-5)
      .reverse()
      .map((m) => {
        const isHome = m.homeTeam.id === teamId;
        const gf = isHome ? m.homeScore! : m.awayScore!;
        const ga = isHome ? m.awayScore! : m.homeScore!;
        const opponent = isHome ? m.awayTeam : m.homeTeam;
        const resChar = gf > ga ? 'V' : gf === ga ? 'N' : 'D';
        return {
          id: m.id,
          clickable: true,
          opponent,
          score: `${m.homeScore}-${m.awayScore}`,
          resChar,
        };
      });
  };

  const homeRecent = getTeamRecentMatches(match.homeTeam.id, s?.homeRecentMatches);
  const awayRecent = getTeamRecentMatches(match.awayTeam.id, s?.awayRecentMatches);

  const renderDualBar = (label: string, leftVal: number, rightVal: number, suffix = '') => {
    const total = leftVal + rightVal;
    const leftPct = total > 0 ? (leftVal / total) * 100 : 50;
    const rightPct = 100 - leftPct;
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-sm">
          <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
            {leftVal}
            {suffix}
          </span>
          <span className="text-slate-600 dark:text-slate-100 text-xs sm:text-sm font-medium">{label}</span>
          <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
            {rightVal}
            {suffix}
          </span>
        </div>
        <div className="h-2 rounded-full bg-slate-200 dark:bg-white/[0.06] overflow-hidden flex gap-0.5">
          <div
            className="h-full bg-[#16A34A] rounded-l-full transition-all"
            style={{ width: `${leftPct}%` }}
          />
          <div
            className="h-full bg-[#D4AF37] rounded-r-full transition-all"
            style={{ width: `${rightPct}%` }}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onNavigate('match-center')}
          className="btn-3d btn-3d-navy btn-3d-sm inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-extrabold cursor-pointer w-fit"
        >
          <ArrowLeft className="w-4 h-4 text-emerald-600 dark:text-[#4ADE80]" />
          <span>Retour au Match Center</span>
        </button>

        <div className="flex items-center gap-2">
          <label htmlFor="detail-match-select" className="text-sm text-slate-700 dark:text-white font-medium whitespace-nowrap">
            Changer de match :
          </label>
          <select
            id="detail-match-select"
            value={match.id}
            onChange={(e) => onSelectMatch(e.target.value)}
            className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#0B1220] border border-slate-300 dark:border-sky-200/15 text-sm text-slate-900 dark:text-white max-w-xs focus:outline-none focus:border-[#22C55E]"
          >
            {matches.map((m) => (
              <option key={m.id} value={m.id}>
                {m.homeTeam.name} vs {m.awayTeam.name} ({m.competitionName})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 1. Match Info */}
      <section className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-6 space-y-5 shadow-sm dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-800 dark:text-white">
          <div>
            <span className="text-sky-700 dark:text-sky-300 font-bold">{match.competitionName}</span>
            <span className="mx-1.5 text-slate-400 dark:text-slate-300" aria-hidden="true">·</span>
            <span className="text-slate-600 dark:text-slate-100">{match.venue || 'Stade non communiqué'}</span>
          </div>
          <div className="flex items-center gap-3 font-mono tabular-nums">
            {match.status === 'live' ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-[#4ADE80] font-bold">
                <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-[#22C55E] animate-pulse" aria-hidden="true" />
                <span>En direct {match.minute !== undefined ? `· ${match.minute}'` : ''} · Auto 1 min</span>
              </span>
            ) : match.status === 'finished' ? (
              <span className="text-slate-700 dark:text-white">Terminé · {match.date}</span>
            ) : (
              <span className="text-amber-700 dark:text-amber-200 font-semibold">{match.date} · {match.kickoffTime} UTC · Auto 1 min</span>
            )}
            <button
              type="button"
              onClick={() => void refreshFootballData(true)}
              className="btn-3d btn-3d-navy btn-3d-sm inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer"
              title="Actualiser ce match"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-emerald-600 dark:text-[#4ADE80]' : 'text-emerald-600 dark:text-[#4ADE80]'}`} />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 items-center gap-4 py-2">
          <div className="flex flex-col sm:flex-row items-center sm:items-center gap-3 text-center sm:text-left">
            <ClubBadge
              logoUrl={match.homeTeam.logoUrl}
              name={match.homeTeam.name}
              code={match.homeTeam.code}
              size="lg"
            />
            <div className="space-y-1 min-w-0">
              <h2 className="typo-h3 text-[var(--text-primary)]">{match.homeTeam.name}</h2>
              <div className="text-[14px] text-neon-green font-semibold">
                Domicile · {homeStanding && homeStanding.rank > 0 ? `Rang #${homeStanding.rank}` : match.domesticStandings?.home?.competitionName || 'Rang N/D'}
              </div>
            </div>
          </div>

          <div className="text-center font-mono tabular-nums">
            <div className="typo-stat text-[var(--text-primary)]">
              {match.homeScore !== null && match.awayScore !== null
                ? `${match.homeScore} : ${match.awayScore}`
                : 'VS'}
            </div>
            <div className="text-[13px] text-muted-ink mt-1.5">
              Source : {match.dataSource}
              {match.lastSyncedAt ? ` · ${new Date(match.lastSyncedAt).toLocaleTimeString('fr-FR')}` : ''}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row-reverse items-center sm:items-center gap-3 text-center sm:text-right">
            <ClubBadge
              logoUrl={match.awayTeam.logoUrl}
              name={match.awayTeam.name}
              code={match.awayTeam.code}
              size="lg"
            />
            <div className="space-y-1 min-w-0">
              <h2 className="typo-h3 text-[var(--text-primary)]">{match.awayTeam.name}</h2>
              <div className="text-[14px] text-accent-gold font-semibold">
                Extérieur · {awayStanding && awayStanding.rank > 0 ? `Rang #${awayStanding.rank}` : match.domesticStandings?.away?.competitionName || 'Rang N/D'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Form & 3. Offensive/Defensive Comparison */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-5 space-y-5 shadow-sm dark:shadow-none">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Forme récente (Matchs & série)</h2>
          <div className="space-y-4">
            {[
              { team: match.homeTeam, recent: homeRecent },
              { team: match.awayTeam, recent: awayRecent },
            ].map(({ team, recent }) => (
              <div key={team.id} className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <ClubBadge logoUrl={team.logoUrl} name={team.name} code={team.code} size="xs" />
                    <AutoScrollText className="text-base text-slate-900 dark:text-white font-semibold flex-1" title={team.name}>
                      {team.name}
                    </AutoScrollText>
                  </div>
                  {team.form5.length > 0 && (
                    <div className="flex items-center gap-1.5 font-mono text-sm shrink-0">
                      {team.form5.map((r, i) => (
                        <span
                          key={i}
                          className={`w-6 h-6 rounded flex items-center justify-center font-bold ${
                            r === 'V'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-[#16A34A]/25 dark:text-[#4ADE80]'
                              : r === 'N'
                              ? 'bg-slate-200 text-slate-800 dark:bg-slate-600/50 dark:text-white'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-500/25 dark:text-rose-300'
                          }`}
                        >
                          {r}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {recent.length > 0 ? (
                  <div className="grid grid-cols-5 gap-2">
                    {recent.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (item.clickable) onSelectMatch(item.id);
                        }}
                        className={`rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-sky-200/12 overflow-hidden text-center transition-colors ${
                          item.clickable ? 'hover:border-sky-500 dark:hover:border-sky-300/40 cursor-pointer' : 'cursor-default'
                        }`}
                        title={`vs ${item.opponent.name} (${item.score})`}
                      >
                        <div
                          className={`text-xs font-mono font-bold py-0.5 ${
                            item.resChar === 'V'
                              ? 'bg-[#16A34A] text-white'
                              : item.resChar === 'N'
                              ? 'bg-slate-600 text-white'
                              : 'bg-rose-600 text-white'
                          }`}
                        >
                          {item.resChar}
                        </div>
                        <div className="py-2 px-1 flex flex-col items-center gap-1">
                          <ClubBadge
                            logoUrl={item.opponent.logoUrl}
                            name={item.opponent.name}
                            code={item.opponent.code}
                            size="xs"
                          />
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">{item.score}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : team.form5.length === 0 ? (
                  <span className="text-sm text-slate-600 dark:text-slate-200">Série récente indisponible</span>
                ) : null}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-5 space-y-4 shadow-sm dark:shadow-none">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ClubBadge logoUrl={match.homeTeam.logoUrl} name={match.homeTeam.name} code={match.homeTeam.code} size="xs" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white min-w-0 flex-1">
                <AutoScrollText as="span" title="Statistiques comparées">Statistiques comparées</AutoScrollText>
              </h2>
            </div>
            <ClubBadge logoUrl={match.awayTeam.logoUrl} name={match.awayTeam.name} code={match.awayTeam.code} size="xs" />
          </div>

          {homeAvgScored && awayAvgScored ? (
            <div className="space-y-4 pt-1">
              {renderDualBar('Buts marqués / match', Number(homeAvgScored), Number(awayAvgScored))}
              {renderDualBar('Buts encaissés / match', Number(homeAvgConceded), Number(awayAvgConceded))}
              {s?.possessionHome !== null && s?.possessionHome !== undefined && s?.possessionAway !== null && s?.possessionAway !== undefined
                ? renderDualBar('Possession du match', s.possessionHome, s.possessionAway, '%')
                : s?.teamAverages?.home && s?.teamAverages?.away
                ? renderDualBar('Possession moy. récente', s.teamAverages.home.possession, s.teamAverages.away.possession, '%')
                : null}
              {s?.shotsHome !== null && s?.shotsHome !== undefined && s?.shotsAway !== null && s?.shotsAway !== undefined
                ? renderDualBar('Tirs totaux', s.shotsHome, s.shotsAway)
                : s?.teamAverages?.home && s?.teamAverages?.away
                ? renderDualBar('Tirs / match (moy. récente)', s.teamAverages.home.shots, s.teamAverages.away.shots)
                : null}
              {s?.shotsOnTargetHome !== null && s?.shotsOnTargetHome !== undefined && s?.shotsOnTargetAway !== null && s?.shotsOnTargetAway !== undefined
                ? renderDualBar('Tirs cadrés', s.shotsOnTargetHome, s.shotsOnTargetAway)
                : s?.teamAverages?.home && s?.teamAverages?.away
                ? renderDualBar('Tirs cadrés / match', s.teamAverages.home.shotsOnTarget, s.teamAverages.away.shotsOnTarget)
                : null}
              {s?.cornersHome !== null && s?.cornersHome !== undefined && s?.cornersAway !== null && s?.cornersAway !== undefined
                ? renderDualBar('Corners obtenus', s.cornersHome, s.cornersAway)
                : s?.teamAverages?.home && s?.teamAverages?.away
                ? renderDualBar('Corners / match', s.teamAverages.home.corners, s.teamAverages.away.corners)
                : null}
              {s?.passAccuracyHome !== null && s?.passAccuracyHome !== undefined && s?.passAccuracyAway !== null && s?.passAccuracyAway !== undefined &&
                renderDualBar('Précision des passes', s.passAccuracyHome, s.passAccuracyAway, '%')}
            </div>
          ) : (
            <UnavailableNotice label="Statistiques comparatives en cours de collecte pour ces équipes." />
          )}
        </div>
      </section>

      {/* 4. Live/Match Stats & Market Odds */}
      {(() => {
        const hasMatchBox = s?.possessionHome !== null && s?.possessionHome !== undefined;
        const avgH = s?.teamAverages?.home ?? null;
        const avgA = s?.teamAverages?.away ?? null;
        const hasAvgBox = Boolean(avgH || avgA);
        return (
          <section className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-6 space-y-4 shadow-sm dark:shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Télémétrie du match & cotes du marché
              </h2>
              <span className="text-xs sm:text-sm font-mono text-sky-700 dark:text-sky-200">
                {hasMatchBox
                  ? match.status === 'live'
                    ? 'Flux match en direct'
                    : 'Boxscore officiel du match'
                  : hasAvgBox
                  ? 'Pré-match · Moyennes réelles des derniers matchs'
                  : 'Pré-match · En attente du coup d’envoi'}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-[15px]">
              <div className="space-y-2.5">
                <div className="flex justify-between py-2 border-b border-slate-200 dark:border-sky-200/10">
                  <span className="text-slate-600 dark:text-slate-100">{hasMatchBox ? 'Possession' : 'Possession moy.'}</span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-white font-semibold">
                    {hasMatchBox
                      ? `${s!.possessionHome}% vs ${s!.possessionAway}%`
                      : hasAvgBox
                      ? `${avgH ? `${avgH.possession}%` : 'N/D'} vs ${avgA ? `${avgA.possession}%` : 'N/D'}`
                      : 'Au coup d’envoi'}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-200 dark:border-sky-200/10">
                  <span className="text-slate-600 dark:text-slate-100">{hasMatchBox ? 'Tirs (Cadrés)' : 'Tirs / match (Cadrés)'}</span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-white font-semibold">
                    {s?.shotsHome !== null && s?.shotsHome !== undefined
                      ? `${s.shotsHome} (${s.shotsOnTargetHome ?? 0}) vs ${s.shotsAway} (${s.shotsOnTargetAway ?? 0})`
                      : hasAvgBox
                      ? `${avgH ? `${avgH.shots} (${avgH.shotsOnTarget})` : 'N/D'} vs ${avgA ? `${avgA.shots} (${avgA.shotsOnTarget})` : 'N/D'}`
                      : 'Au coup d’envoi'}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-200 dark:border-sky-200/10">
                  <span className="text-slate-600 dark:text-slate-100">{hasMatchBox ? 'Corners / Fautes' : 'Corners / Fautes (moy.)'}</span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-white font-semibold">
                    {s?.cornersHome !== null && s?.cornersHome !== undefined
                      ? `${s.cornersHome} cor. (${s.foulsHome ?? 0} f.) vs ${s.cornersAway} cor. (${s.foulsAway ?? 0} f.)`
                      : hasAvgBox
                      ? `${avgH ? `${avgH.corners} cor. (${avgH.fouls} f.)` : 'N/D'} vs ${avgA ? `${avgA.corners} cor. (${avgA.fouls} f.)` : 'N/D'}`
                      : 'Au coup d’envoi'}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-200 dark:border-sky-200/10">
                  <span className="text-slate-600 dark:text-slate-100">{hasMatchBox ? 'Passes (Précision) / Arrêts' : 'Passes (Précision) moy.'}</span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-white font-semibold">
                    {s?.passesHome !== null && s?.passesHome !== undefined
                      ? `${s.passesHome} (${s.passAccuracyHome ?? 0}%) vs ${s.passesAway} (${s.passAccuracyAway ?? 0}%) · Arrêts ${s.savesHome ?? 0}/${s.savesAway ?? 0}`
                      : hasAvgBox
                      ? `${avgH ? `${avgH.passes}${avgH.passAccuracy ? ` (${avgH.passAccuracy}%)` : ''}` : 'N/D'} vs ${avgA ? `${avgA.passes}${avgA.passAccuracy ? ` (${avgA.passAccuracy}%)` : ''}` : 'N/D'}`
                      : 'Au coup d’envoi'}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex justify-between py-2 border-b border-slate-200 dark:border-sky-200/10">
                  <span className="text-slate-600 dark:text-slate-100">{hasMatchBox ? 'Cartons (Jaunes / Rouges)' : 'Cartons jaunes / match'}</span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-white font-semibold">
                    {s?.yellowCardsHome !== null && s?.yellowCardsHome !== undefined
                      ? `${s.yellowCardsHome}J ${s.redCardsHome ?? 0}R vs ${s.yellowCardsAway ?? 0}J ${s.redCardsAway ?? 0}R`
                      : hasAvgBox
                      ? `${avgH ? `${avgH.yellowCards}J` : 'N/D'} vs ${avgA ? `${avgA.yellowCards}J` : 'N/D'}`
                      : 'Au coup d’envoi'}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-200 dark:border-sky-200/10">
                  <span className="text-slate-600 dark:text-slate-100">Proxy xG Modèle (λ Dom / Ext)</span>
                  <span className="font-mono tabular-nums text-emerald-700 dark:text-[#4ADE80] font-bold">
                    {!hasVipAccess ? (
                      <span className="text-amber-700 dark:text-[#FACC15]">Réservé VIP</span>
                    ) : match.aiAnalysis?.dataReady ? (
                      `${match.aiAnalysis.lambdaHome.toFixed(2)} vs ${match.aiAnalysis.lambdaAway.toFixed(2)}`
                    ) : (
                      'Non calculé'
                    )}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-200 dark:border-sky-200/10">
                  <span className="text-slate-600 dark:text-slate-100">Cotes 1X2 ({match.odds.provider || 'Marché'})</span>
                  <span className="font-mono tabular-nums text-amber-700 dark:text-[#FACC15] font-bold">
                    {match.odds.home
                      ? `1: ${match.odds.home.toFixed(2)} · X: ${match.odds.draw?.toFixed(2) ?? 'N/D'} · 2: ${match.odds.away?.toFixed(2) ?? 'N/D'}`
                      : 'Non cotées'}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-200 dark:border-sky-200/10">
                  <span className="text-slate-600 dark:text-slate-100">Cotes Over/Under 2,5 & Handicap</span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-white font-semibold">
                    {match.odds.over25 || match.odds.under25
                      ? `+2.5: ${match.odds.over25?.toFixed(2) ?? 'N/D'} · -2.5: ${match.odds.under25?.toFixed(2) ?? 'N/D'}${match.odds.spread !== null && match.odds.spread !== undefined ? ` · HDP ${match.odds.spread}` : ''}`
                      : match.odds.spread !== null && match.odds.spread !== undefined
                      ? `O/U 2,5 non coté · HDP ${match.odds.spread}`
                      : 'Non cotées (bookmaker)'}
                  </span>
                </div>
              </div>
            </div>

            {Array.isArray(s?.h2h) && s.h2h.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-sky-200/10 space-y-2">
                <div className="text-sm font-bold text-slate-900 dark:text-white">Dernières confrontations directes (H2H)</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {s.h2h.slice(0, 6).map((g, i) => (
                    <div key={i} className="bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-sky-200/10 rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-2 text-sm">
                      <AutoScrollText
                        className="text-slate-700 dark:text-slate-100 flex-1"
                        title={`${g.date ? `${g.date.slice(5)} · ` : ''}${g.home} - ${g.away}`}
                      >
                        {g.date ? `${g.date.slice(5)} · ` : ''}{g.home} - {g.away}
                      </AutoScrollText>
                      <span className="font-mono font-bold text-slate-900 dark:text-white shrink-0">{g.score}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        );
      })()}

      {/* 5. Lineups & Absences */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-5 space-y-4 shadow-sm dark:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Compositions & effectifs</h2>
            {s?.lineups && (
              <span className={`text-xs sm:text-sm font-mono font-semibold ${s.lineups.isOfficial ? 'text-emerald-700 dark:text-[#4ADE80]' : 'text-sky-700 dark:text-sky-200'}`}>
                {s.lineups.isOfficial ? 'XI officiel' : 'Effectif actif ESPN (XI ~1h avant match)'}
              </span>
            )}
          </div>
          {s?.lineups && (s.lineups.home.length > 0 || s.lineups.away.length > 0) ? (
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <div className="font-bold text-sky-700 dark:text-sky-300 mb-2">{match.homeTeam.name}</div>
                <ul className="space-y-1.5 text-slate-800 dark:text-white">
                  {s.lineups.home.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="font-bold text-amber-700 dark:text-amber-300 mb-2">{match.awayTeam.name}</div>
                <ul className="space-y-1.5 text-slate-800 dark:text-white">
                  {s.lineups.away.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <UnavailableNotice label="Compositions officielles en attente de publication (~1h avant le coup d’envoi)." />
          )}
        </div>

        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-5 space-y-4 shadow-sm dark:shadow-none">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Absences & Blessures</h2>
          {Array.isArray(s?.absences) && s.absences.length > 0 ? (
            <div className="space-y-2 text-sm">
              {s.absences.map((ab, idx) => (
                <div key={idx} className="flex items-center justify-between gap-3 py-2 border-b border-slate-200 dark:border-sky-200/10 last:border-b-0">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white">{ab.player}</span>
                    <span className="text-slate-600 dark:text-slate-200 ml-1.5">({ab.team})</span>
                  </div>
                  <span className="text-amber-700 dark:text-amber-300 font-semibold">{ab.reason}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-sm text-slate-700 dark:text-white bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-sky-200/10 rounded-lg px-4 py-3">
              <Info className="w-4 h-4 text-emerald-600 dark:text-[#4ADE80] shrink-0" />
              <span>Aucune absence ou blessure majeure signalée dans le flux public ESPN pour cette affiche.</span>
            </div>
          )}
        </div>
      </section>

      {/* 6. Standings Context */}
      <section className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-5 space-y-4 shadow-sm dark:shadow-none">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {compStandings.length > 0
              ? `Classement — ${match.competitionName}`
              : `Contexte championnats — ${match.competitionName}`}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('standings')}
            className="text-sm font-bold text-emerald-700 hover:text-slate-900 dark:text-[#4ADE80] dark:hover:text-white cursor-pointer"
          >
            Classement complet
          </button>
        </div>
        {compStandings.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="text-sky-800 dark:text-sky-200 font-semibold border-b border-slate-200 dark:border-sky-200/12">
                  <th className="py-2.5">#</th>
                  <th className="py-2.5">Équipe</th>
                  <th className="py-2.5 text-right">MJ</th>
                  <th className="py-2.5 text-right">Diff</th>
                  <th className="py-2.5 text-right">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-sky-200/10">
                {compStandings.slice(0, 6).map((r) => (
                  <tr
                    key={r.rank}
                    className={
                      r.team === match.homeTeam.name || r.team === match.awayTeam.name
                        ? 'bg-emerald-50 dark:bg-[#16A34A]/15'
                        : ''
                    }
                  >
                    <td className="py-2.5 font-mono text-slate-900 dark:text-white">{r.rank}</td>
                    <td className="py-2.5 text-slate-900 dark:text-white font-semibold">
                      <div className="flex items-center gap-2 min-w-0">
                        <ClubBadge logoUrl={r.logoUrl} name={r.team} code={r.teamCode} size="xs" />
                        <div className="min-w-0 max-w-[180px] sm:max-w-[260px]">
                          <AutoScrollText title={r.team}>{r.team}</AutoScrollText>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 text-right font-mono text-slate-800 dark:text-white">{r.played}</td>
                    <td className="py-2.5 text-right font-mono text-slate-800 dark:text-white">
                      {r.goalDiff > 0 ? `+${r.goalDiff}` : r.goalDiff}
                    </td>
                    <td className="py-2.5 text-right font-mono font-bold text-emerald-700 dark:text-[#4ADE80]">{r.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : match.domesticStandings?.home || match.domesticStandings?.away ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="text-sky-800 dark:text-sky-200 font-semibold border-b border-slate-200 dark:border-sky-200/12">
                  <th className="py-2.5">Équipe</th>
                  <th className="py-2.5">Championnat / Bilan</th>
                  <th className="py-2.5 text-right">MJ</th>
                  <th className="py-2.5 text-right">Diff</th>
                  <th className="py-2.5 text-right">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-sky-200/10">
                {[
                  { team: match.homeTeam, st: match.domesticStandings?.home },
                  { team: match.awayTeam, st: match.domesticStandings?.away },
                ]
                  .filter((x) => Boolean(x.st))
                  .map(({ team, st }) => (
                    <tr key={team.id} className="bg-emerald-50/70 dark:bg-[#16A34A]/10">
                      <td className="py-3 text-slate-900 dark:text-white font-semibold">
                        <div className="flex items-center gap-2 min-w-0">
                          <ClubBadge logoUrl={team.logoUrl} name={team.name} code={team.code} size="xs" />
                          <div className="min-w-0 max-w-[180px] sm:max-w-[260px]">
                            <AutoScrollText title={team.name}>{team.name}</AutoScrollText>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 text-slate-700 dark:text-slate-100">
                        {st!.rank > 0 ? `#${st!.rank} · ` : ''}{st!.competitionName}
                      </td>
                      <td className="py-3 text-right font-mono text-slate-900 dark:text-white">{st!.played}</td>
                      <td className="py-3 text-right font-mono text-slate-900 dark:text-white">
                        {st!.goalDiff > 0 ? `+${st!.goalDiff}` : st!.goalDiff}
                      </td>
                      <td className="py-3 text-right font-mono font-bold text-emerald-700 dark:text-[#4ADE80]">{st!.points}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ) : (
          <UnavailableNotice label="Format à élimination directe — contexte basé sur les séries récentes des deux clubs." />
        )}
      </section>

      {/* 7. KOVIX07 AI Probabilities, Score Matrix & Market Comparison */}
      <section className="min-w-0 bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-4 sm:p-6 space-y-6 shadow-sm dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Brain className="w-5 h-5 text-emerald-600 dark:text-[#4ADE80]" />
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Analyse IA · <span className="text-emerald-600 dark:text-[#4ADE80]">Probabilités & Top Pronostics</span>
            </h2>
          </div>
          {hasVipAccess && match.aiAnalysis && (
            <span className="text-sm font-mono text-slate-700 dark:text-white">
              <span className="text-violet-700 dark:text-violet-300 font-semibold">{match.aiAnalysis.modelVersion}</span>
              <span className="text-slate-400 mx-1.5">·</span>
              <span>Confiance : </span>
              <strong className="text-amber-700 dark:text-[#FACC15]">{match.aiAnalysis.confidenceLevel}</strong>
            </span>
          )}
        </div>

        {!hasVipAccess ? (
          <VipLockGate
            title="Analyses IA & Meilleurs pronostics réservés aux abonnés VIP"
            description="Toutes les statistiques du match (forme, tirs, possession, H2H, compositions et classements) restent en accès libre ci-dessus. Activez votre abonnement VIP pour débloquer les analyses IA, probabilités et sélections."
            onNavigate={onNavigate}
          />
        ) : !match.aiAnalysis ? (
          <UnavailableNotice label="Analyse mathématique en attente de calcul pour cette rencontre." />
        ) : !match.aiAnalysis.dataReady ? (
          <UnavailableNotice label={match.aiAnalysis.summary} />
        ) : (
          <div className="space-y-6">
            <AiScanTriggerBar
              matchLabel={`${match.homeTeam.name} vs ${match.awayTeam.name}`}
              recommendedSelection={match.aiAnalysis.recommendedSelection}
              recommendedProbability={match.aiAnalysis.recommendedProbability}
              onScanComplete={() => setAiAnimKey((k) => k + 1)}
            />

            <div key={aiAnimKey} className="space-y-6 animate-kovix-reveal">
              <div className="bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 dark:from-[#062216] dark:via-[#0B1528] dark:to-[#081A20] border border-emerald-300 dark:border-[#00FF85]/35 rounded-xl p-6 space-y-3 card-3d">
                <div className="flex flex-wrap items-center gap-3">
                  {match.aiAnalysis.recommendedProbability !== null && (
                    <span className="typo-stat text-neon-green">
                      {match.aiAnalysis.recommendedProbability.toFixed(0)}%
                    </span>
                  )}
                  <div className="space-y-1">
                    <div className="typo-badge inline-block rounded-md bg-emerald-100 text-[#007A40] dark:bg-[#00FF85]/15 dark:text-[#00FF85]">
                      Verdict KOVIX07 AI
                    </div>
                    <h3 className="typo-h3 text-[var(--text-primary)]">
                      {match.aiAnalysis.recommendedSelection || 'Analyse consolidée'}
                    </h3>
                  </div>
                </div>
                <p className="typo-body max-w-3xl">
                  <ColoredProse
                    text={match.aiAnalysis.summary}
                    homeName={match.homeTeam.name}
                    awayName={match.awayTeam.name}
                    compact
                  />
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-gradient-to-br from-sky-50 to-white dark:from-sky-950/65 dark:to-[#08101E] border border-sky-300 dark:border-sky-400/35 rounded-xl p-4 sm:p-5 card-3d">
                  <div className="text-[14px] text-secondary-ink font-semibold">{match.homeTeam.shortName} (1)</div>
                  <div translate="no" className="notranslate typo-stat text-[var(--text-primary)] mt-1.5">
                    {`${match.aiAnalysis.probabilities.homeWin.toFixed(0)}%`}
                  </div>
                </div>
                <div className="bg-gradient-to-br from-amber-50 to-white dark:from-amber-950/60 dark:to-[#0E111B] border border-amber-300 dark:border-amber-400/35 rounded-xl p-4 sm:p-5 card-3d">
                  <div className="text-[14px] text-secondary-ink font-semibold">Match nul (X)</div>
                  <div translate="no" className="notranslate typo-stat text-accent-gold mt-1.5">
                    {`${match.aiAnalysis.probabilities.draw.toFixed(0)}%`}
                  </div>
                </div>
                <div className="bg-gradient-to-br from-violet-50 to-white dark:from-violet-950/65 dark:to-[#0B0F1F] border border-violet-300 dark:border-violet-400/35 rounded-xl p-4 sm:p-5 card-3d">
                  <div className="text-[14px] text-secondary-ink font-semibold">{match.awayTeam.shortName} (2)</div>
                  <div translate="no" className="notranslate typo-stat text-[var(--text-primary)] mt-1.5">
                    {`${match.aiAnalysis.probabilities.awayWin.toFixed(0)}%`}
                  </div>
                </div>
                <div className="bg-gradient-to-br from-emerald-50 to-white dark:from-[#062216] dark:to-[#071516] border border-emerald-300 dark:border-[#00FF85]/35 rounded-xl p-4 sm:p-5 card-3d">
                  <div className="text-[14px] text-neon-green font-bold">Over 2,5 / BTTS</div>
                  <div translate="no" className="notranslate font-mono text-[28px] sm:text-[36px] leading-none font-extrabold text-neon-green mt-2">
                    {`${match.aiAnalysis.probabilities.over25.toFixed(0)}/${match.aiAnalysis.probabilities.btts.toFixed(0)}%`}
                  </div>
                </div>
              </div>

              {/* 6 Calculation Models Breakdown + Monte Carlo 10k */}
              <MultiModelBreakdownCard
                homeShortName={match.homeTeam.shortName}
                awayShortName={match.awayTeam.shortName}
                analysis={match.aiAnalysis}
              />

              {/* Interactive 6x6 Score Matrix + Favorite Scores Strip */}
              <ScoreMatrixCard
                homeTeam={match.homeTeam}
                awayTeam={match.awayTeam}
                scoreMatrix={match.aiAnalysis.scoreMatrix}
                topScores={match.aiAnalysis.topScores}
                subtitle="Matrice consensuelle (Dixon-Coles + Momentum + Bayésien + Monte Carlo 10k)"
              />

              {/* Top Pronostics, Top Pro & Multi-Market Explorer */}
              <TopMarketsPanel
                markets={match.aiAnalysis.markets}
                matchLabel={`${match.homeTeam.name} vs ${match.awayTeam.name} · Elo ${Math.round(match.aiAnalysis.eloHome)} vs ${Math.round(match.aiAnalysis.eloAway)}`}
                hasVipAccess={hasVipAccess}
                onUnlockVip={() => onNavigate('vip-subscription')}
                title="Top des probabilités, Sélections & Top Pro"
              />
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
