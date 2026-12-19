import React from 'react';
import { ArrowRight, Brain } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { LiveMatchItem } from '../context/FootballDataContext';
import { ClubBadge } from './ClubBadge';
import { AutoScrollText } from './AutoScrollText';
import { Tilt3D } from './Tilt3D';

interface MatchCardProps {
  match: LiveMatchItem;
  onSelectMatch: (matchId: string) => void;
  compact?: boolean;
}

export const MatchCard: React.FC<MatchCardProps> = ({ match, onSelectMatch, compact = false }) => {
  const { session } = useAuth();
  const hasVipAccess = Boolean(session?.isVip || session?.isAdmin);
  const isLive = match.status === 'live';
  const isFinished = match.status === 'finished';
  const aiReady = Boolean(hasVipAccess && match.aiAnalysis?.dataReady && match.aiAnalysis.recommendedSelection);
  const recProb = match.aiAnalysis?.recommendedProbability ?? null;

  return (
    <Tilt3D
      maxTilt={3.2}
      className={`card-3d rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 border backdrop-blur-md ${
        isLive
          ? 'bg-gradient-to-br from-emerald-50/95 via-white/95 to-teal-50/80 border-emerald-400 hover:border-emerald-500 dark:from-[#082218]/95 dark:via-[#0B1628]/95 dark:to-[#081220]/95 dark:border-[#00FF85]/55 dark:hover:border-[#00FF85]'
          : 'bg-gradient-to-br from-white/95 via-white/95 to-sky-50/80 border-slate-200 hover:border-emerald-400 dark:from-[#0D172B]/95 dark:via-[#0A1324]/95 dark:to-[#08101D]/95 dark:border-emerald-200/18 dark:hover:border-[#00FF85]/45'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <AutoScrollText
          className="text-[15px] flex-1"
          innerClassName="gap-2"
          title={`${match.competitionName} · ${match.round || match.date}`}
        >
          <span className="text-neon-green font-bold">{match.competitionName}</span>
          <span className="text-muted-ink" aria-hidden="true">·</span>
          <span className="text-secondary-ink font-medium">{match.round || match.date}</span>
        </AutoScrollText>
        <div className="shrink-0">
          {isLive ? (
            <span className="typo-badge inline-flex items-center gap-1.5 text-[#00A859] dark:text-[#00FF85] bg-emerald-100 dark:bg-[#00FF85]/15 rounded-md border border-emerald-300 dark:border-[#00FF85]/40">
              <span className="w-2 h-2 rounded-full bg-[#00A859] dark:bg-[#00FF85] animate-pulse" aria-hidden="true" />
              <span>LIVE {match.minute !== undefined ? `${match.minute}'` : ''}</span>
            </span>
          ) : isFinished ? (
            <span className="typo-table-num text-secondary-ink">Terminé · {match.date.slice(5)}</span>
          ) : (
            <span className="typo-table-num text-accent-gold font-bold">{match.date.slice(5)} · {match.kickoffTime} UTC</span>
          )}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ClubBadge
              logoUrl={match.homeTeam.logoUrl}
              name={match.homeTeam.name}
              code={match.homeTeam.code}
              size="md"
            />
            <h3 className="typo-h3 text-[var(--text-primary)] min-w-0 flex-1">
              <AutoScrollText as="span" title={match.homeTeam.name}>
                {match.homeTeam.name}
              </AutoScrollText>
            </h3>
          </div>
          <span className="font-mono tabular-nums text-[32px] sm:text-[38px] leading-none font-extrabold text-[var(--text-primary)] tracking-[-0.02em] shrink-0">
            {match.homeScore !== null ? match.homeScore : '—'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ClubBadge
              logoUrl={match.awayTeam.logoUrl}
              name={match.awayTeam.name}
              code={match.awayTeam.code}
              size="md"
            />
            <h3 className="typo-h3 text-[var(--text-primary)] min-w-0 flex-1">
              <AutoScrollText as="span" title={match.awayTeam.name}>
                {match.awayTeam.name}
              </AutoScrollText>
            </h3>
          </div>
          <span className="font-mono tabular-nums text-[32px] sm:text-[38px] leading-none font-extrabold text-secondary-ink tracking-[-0.02em] shrink-0">
            {match.awayScore !== null ? match.awayScore : '—'}
          </span>
        </div>
      </div>

      {!compact && aiReady && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-gradient-to-r from-emerald-100/80 via-slate-50 to-amber-50 border border-emerald-300 dark:from-[#062418] dark:via-[#0D1A2B] dark:to-[#181B22] dark:border-[#00FF85]/35">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <Brain className="w-5 h-5 text-neon-green shrink-0" />
            <AutoScrollText
              className="text-[16px] lg:text-[17px] text-[var(--text-primary)] font-bold"
              title={match.aiAnalysis!.recommendedSelection}
            >
              {match.aiAnalysis!.recommendedSelection}
            </AutoScrollText>
          </div>
          {recProb !== null && (
            <span
              className={`typo-badge rounded-md shrink-0 ${
                recProb >= 60
                  ? 'bg-emerald-200 text-[#007A40] dark:bg-[#00FF85]/20 dark:text-[#00FF85]'
                  : 'bg-amber-200 text-amber-900 dark:bg-[#D4AF37]/25 dark:text-[#D4AF37]'
              }`}
            >
              {recProb.toFixed(0)}%
            </span>
          )}
        </div>
      )}

      {!compact && (
        <div className="pt-3.5 border-t border-slate-200 dark:border-emerald-200/12 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 typo-table-num">
            <span className="text-neon-green font-bold">
              1: {match.odds.home ? match.odds.home.toFixed(2) : 'N/D'}
            </span>
            <span className="text-muted-ink" aria-hidden="true">·</span>
            <span className="text-[var(--text-primary)] font-bold">
              X: {match.odds.draw ? match.odds.draw.toFixed(2) : 'N/D'}
            </span>
            <span className="text-muted-ink" aria-hidden="true">·</span>
            <span className="text-accent-gold font-bold">
              2: {match.odds.away ? match.odds.away.toFixed(2) : 'N/D'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onSelectMatch(match.id)}
            className="btn-3d btn-3d-emerald btn-3d-sm typo-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{hasVipAccess ? 'Analyser IA' : 'Stats & Fiche'}</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      )}

      {compact && (
        <div className="pt-3.5 border-t border-slate-200 dark:border-emerald-200/12 flex items-center justify-between gap-3 text-[15px]">
          <AutoScrollText
            className="text-secondary-ink font-medium flex-1"
            title={match.odds.provider ? `Cotes : ${match.odds.provider}` : `Flux : ${match.dataSource}`}
          >
            {match.odds.provider ? `Cotes : ${match.odds.provider}` : `Flux : ${match.dataSource}`}
          </AutoScrollText>
          <button
            type="button"
            onClick={() => onSelectMatch(match.id)}
            className="btn-3d btn-3d-navy btn-3d-sm typo-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-neon-green whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{hasVipAccess ? 'Voir l’analyse' : 'Voir les stats'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </Tilt3D>
  );
};
