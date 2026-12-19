import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { ClubBadge } from '../components/ClubBadge';
import { AutoScrollText } from '../components/AutoScrollText';
import { MatchCard } from '../components/MatchCard';
import { useFootballData } from '../context/FootballDataContext';
import { PageId } from '../types/kovix';

interface FootballSubProps {
  onSelectMatch: (matchId: string) => void;
  onNavigate?: (page: PageId) => void;
}

export const FootballPage: React.FC<FootballSubProps> = ({ onSelectMatch, onNavigate }) => {
  const { competitions, matches, loading } = useFootballData();
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'championnat' | 'competition'>('all');
  const [selectedComp, setSelectedComp] = useState<string>('all');

  const visibleComps =
    selectedCategory === 'all'
      ? competitions
      : competitions.filter((c) => c.category === selectedCategory);

  const visibleCompCodes = new Set(visibleComps.map((c) => c.externalCode));

  const filtered =
    selectedComp !== 'all'
      ? matches.filter((m) => m.competitionId === selectedComp)
      : selectedCategory === 'all'
      ? matches
      : matches.filter((m) => visibleCompCodes.has(m.competitionId));

  return (
    <div className="space-y-6 md:space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="typo-h2 text-heading-gradient">Football</h1>
          <p className="typo-body mt-2">
            <strong className="font-mono font-bold text-neon-green">{competitions.length}</strong> championnats et compétitions suivis en direct.
          </p>
        </div>
        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('standings')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-slate-900 dark:text-[#4ADE80] dark:hover:text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Consulter les classements</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Category Filter + Competition Filter */}
      <div className="space-y-3">
        <div className="inline-flex flex-wrap items-center gap-1.5 p-1.5 bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl shadow-sm dark:shadow-none">
          {(
            [
              { id: 'all', label: `Tout (${competitions.length})` },
              {
                id: 'championnat',
                label: `Championnats (${competitions.filter((c) => c.category === 'championnat').length})`,
              },
              {
                id: 'competition',
                label: `Coupes & Compétitions (${competitions.filter((c) => c.category === 'competition').length})`,
              },
            ] as const
          ).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setSelectedCategory(cat.id);
                setSelectedComp('all');
              }}
              className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-[#16A34A] text-white'
                  : 'text-slate-700 hover:text-slate-900 dark:text-slate-100 dark:hover:text-white'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 p-2 bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl shadow-sm dark:shadow-none">
          <button
            type="button"
            onClick={() => setSelectedComp('all')}
            className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedComp === 'all' ? 'bg-[#16A34A] text-white' : 'text-slate-700 hover:text-slate-900 dark:text-slate-100 dark:hover:text-white'
            }`}
          >
            Toutes ({selectedCategory === 'all' ? matches.length : filtered.length})
          </button>
          {visibleComps.map((comp) => (
            <button
              key={comp.id}
              type="button"
              onClick={() => setSelectedComp(comp.externalCode)}
              className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedComp === comp.externalCode
                  ? 'bg-[#16A34A] text-white'
                  : 'text-slate-700 hover:text-slate-900 dark:text-slate-100 dark:hover:text-white'
              }`}
            >
              {comp.name} ({comp.matchesCount})
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-8 text-center text-base text-slate-800 dark:text-white">
          Chargement des rencontres...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-8 text-center text-base text-slate-800 dark:text-white">
          Aucun match programmé sur la fenêtre de synchronisation actuelle pour cette compétition.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((match) => (
            <MatchCard key={match.id} match={match} onSelectMatch={onSelectMatch} />
          ))}
        </div>
      )}

      <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm dark:shadow-none">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Couverture étendue & Multi-sports</h2>
          <p className="text-sm text-slate-600 dark:text-slate-100">
            16 championnats nationaux et 11 coupes/tournois internationaux synchronisés en temps réel.
          </p>
        </div>
        <span className="text-sm font-mono font-semibold text-sky-700 dark:text-sky-200 shrink-0">27 compétitions actives</span>
      </div>
    </div>
  );
};

export const LiveMatchesPage: React.FC<FootballSubProps> = ({ onSelectMatch }) => {
  const { competitions, matches, loading } = useFootballData();
  const liveMatches = matches.filter((m) => m.status === 'live');

  return (
    <div className="space-y-6 md:space-y-10">
      <div>
        <h1 className="typo-h2 text-heading-gradient">
          Matchs en direct
        </h1>
        <p className="typo-body mt-2">
          Rencontres en cours actualisées toutes les <strong className="font-mono text-neon-green">60 s</strong>.
        </p>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-10 text-center text-base text-slate-800 dark:text-white">
          Vérification des matchs en cours...
        </div>
      ) : liveMatches.length === 0 ? (
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-10 text-center text-base text-slate-800 dark:text-white">
          Aucun match en direct en ce moment sur les {competitions.length || 27} compétitions suivies.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {liveMatches.map((match) => (
            <MatchCard key={match.id} match={match} onSelectMatch={onSelectMatch} />
          ))}
        </div>
      )}
    </div>
  );
};

export const ResultsPage: React.FC<FootballSubProps> = ({ onSelectMatch }) => {
  const { matches, loading } = useFootballData();
  const finished = matches.filter((m) => m.status === 'finished');

  return (
    <div className="space-y-6 md:space-y-10">
      <div>
        <h1 className="typo-h2 text-heading-gradient">Résultats</h1>
        <p className="typo-body mt-2">
          Scores finaux récents (suppression automatique après <strong className="font-mono text-neon-green">7 jours</strong>).
        </p>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-8 text-center text-base text-slate-800 dark:text-white">
          Chargement des résultats...
        </div>
      ) : finished.length === 0 ? (
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-8 text-center text-base text-slate-800 dark:text-white">
          Aucun résultat récent disponible dans la fenêtre actuelle.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {finished.map((match) => (
            <MatchCard key={match.id} match={match} onSelectMatch={onSelectMatch} />
          ))}
        </div>
      )}
    </div>
  );
};

export const StandingsPage: React.FC = () => {
  const { standings, loading } = useFootballData();
  const leagueKeys = Object.keys(standings);
  const [leagueKey, setLeagueKey] = useState<string>('');

  useEffect(() => {
    if (!leagueKey && leagueKeys.length > 0) {
      setLeagueKey(leagueKeys[0]);
    }
  }, [leagueKeys, leagueKey]);

  const activeGroup = standings[leagueKey];

  return (
    <div className="space-y-6 md:space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="typo-h2 text-heading-gradient">Classements</h1>
          <p className="typo-body mt-2">
            Classements réels ({activeGroup?.lastSyncedAt ? `Mis à jour : ${new Date(activeGroup.lastSyncedAt).toLocaleString('fr-FR')}` : 'en cours'}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-emerald-200/12 rounded-xl shadow-sm dark:shadow-none">
          {leagueKeys.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setLeagueKey(key)}
              className={`px-4 py-2 rounded-lg text-[15px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                leagueKey === key
                  ? 'bg-[#00A859] dark:bg-[#00FF85] text-white dark:text-[#07120D]'
                  : 'text-secondary-ink hover:text-[var(--text-primary)]'
              }`}
            >
              {standings[key].competitionName}
            </button>
          ))}
        </div>
      </div>

      {loading || !activeGroup ? (
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-emerald-200/12 rounded-xl p-8 text-center typo-body">
          Chargement des classements...
        </div>
      ) : (
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-emerald-200/12 rounded-xl overflow-hidden shadow-sm dark:shadow-none">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-emerald-200/12 text-[13px] font-mono uppercase tracking-[0.06em] font-bold text-secondary-ink bg-slate-100 dark:bg-[#070C17]">
                  <th className="py-3.5 px-4 w-12">#</th>
                  <th className="py-3.5 px-4">Équipe</th>
                  <th className="py-3.5 px-3 text-right">MJ</th>
                  <th className="py-3.5 px-3 text-right">V</th>
                  <th className="py-3.5 px-3 text-right">N</th>
                  <th className="py-3.5 px-3 text-right">D</th>
                  <th className="py-3.5 px-3 text-right">BP:BC</th>
                  <th className="py-3.5 px-3 text-right">Diff</th>
                  <th className="py-3.5 px-4 text-right">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-emerald-200/10">
                {activeGroup.rows.map((row) => (
                  <tr key={row.rank} className="hover:bg-slate-50 dark:hover:bg-emerald-200/[0.04] transition-colors">
                    <td className="py-3.5 px-4 typo-table-num font-bold text-[var(--text-primary)]">{row.rank}</td>
                    <td className="py-3.5 px-4 text-[16px] font-bold text-[var(--text-primary)]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ClubBadge logoUrl={row.logoUrl} name={row.team} code={row.teamCode} size="sm" />
                        <div className="min-w-0 max-w-[180px] sm:max-w-[260px]">
                          <AutoScrollText title={row.team}>{row.team}</AutoScrollText>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-right typo-table-num text-secondary-ink">{row.played}</td>
                    <td className="py-3.5 px-3 text-right typo-table-num text-neon-green font-bold">{row.won}</td>
                    <td className="py-3.5 px-3 text-right typo-table-num text-secondary-ink">{row.drawn}</td>
                    <td className="py-3.5 px-3 text-right typo-table-num text-rose-700 dark:text-rose-300">{row.lost}</td>
                    <td className="py-3.5 px-3 text-right typo-table-num text-secondary-ink">
                      {row.goalsFor}:{row.goalsAgainst}
                    </td>
                    <td className="py-3.5 px-3 text-right typo-table-num text-[var(--text-primary)]">
                      {row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}
                    </td>
                    <td className="py-3.5 px-4 text-right typo-table-num font-bold text-accent-gold">
                      {row.points}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
