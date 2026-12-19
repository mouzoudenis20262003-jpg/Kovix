import React, { useEffect, useState } from 'react';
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
import { OpenDataProvidersPanel } from '../components/OpenDataProvidersPanel';
import { useFootballData } from '../context/FootballDataContext';
import { useTheme } from '../context/ThemeContext';

export const AdvancedStatsPage: React.FC = () => {
  const { standings, loading } = useFootballData();
  const { isDark } = useTheme();
  const leagueKeys = Object.keys(standings);
  const [leagueKey, setLeagueKey] = useState<string>('');

  useEffect(() => {
    if (!leagueKey && leagueKeys.length > 0) {
      setLeagueKey(leagueKeys[0]);
    }
  }, [leagueKeys, leagueKey]);

  const activeGroup = standings[leagueKey];
  const chartData = (activeGroup?.rows || []).slice(0, 10).map((r) => ({
    equipe: r.team.length > 14 ? r.team.slice(0, 13) + '…' : r.team,
    butsPour: r.goalsFor,
    butsContre: r.goalsAgainst,
    moyButs: r.played > 0 ? Number((r.goalsFor / r.played).toFixed(2)) : 0,
  }));

  return (
    <div className="space-y-6 md:space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="typo-h2 text-heading-gradient">
            Statistiques avancées
          </h1>
          <p className="typo-body mt-2">
            Rendements offensifs et défensifs issus des classements officiels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl shadow-sm dark:shadow-none">
          {leagueKeys.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setLeagueKey(key)}
              className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                leagueKey === key ? 'bg-[#16A34A] text-white' : 'text-slate-700 hover:text-slate-900 dark:text-slate-100 dark:hover:text-white'
              }`}
            >
              {standings[key].competitionName}
            </button>
          ))}
        </div>
      </div>

      {loading || !activeGroup ? (
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-8 text-center text-base text-slate-800 dark:text-white">
          Chargement des statistiques réelles...
        </div>
      ) : (
        <>
          <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-5 sm:p-6 space-y-4 shadow-sm dark:shadow-none">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Top 10 — Buts marqués vs Buts encaissés ({activeGroup.competitionName})
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-100 mt-1">
                Données réelles issues de PostgreSQL. Les métriques xG/xGA restent désactivées tant qu’un flux xG n’est pas connecté.
              </p>
            </div>

            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 16, left: -10, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={isDark ? 'rgba(186,230,253,0.1)' : 'rgba(15,23,42,0.09)'} />
                  <XAxis dataKey="equipe" stroke={isDark ? '#F1F5F9' : '#334155'} fontSize={13} angle={-15} textAnchor="end" height={56} />
                  <YAxis stroke={isDark ? '#F1F5F9' : '#334155'} fontSize={13} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#070C17' : '#FFFFFF',
                      borderColor: isDark ? 'rgba(186,230,253,0.2)' : '#CBD5E1',
                      borderRadius: '10px',
                      fontSize: '14px',
                      color: isDark ? '#FFFFFF' : '#0F172A',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '14px', color: isDark ? '#FFFFFF' : '#0F172A' }} />
                  <Bar dataKey="butsPour" name="Buts marqués" fill={isDark ? '#22C55E' : '#16A34A'} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="butsContre" name="Buts encaissés" fill={isDark ? '#FACC15' : '#D97706'} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-emerald-200/12 rounded-xl overflow-hidden shadow-sm dark:shadow-none">
            <div className="p-5 border-b border-slate-200 dark:border-emerald-200/12">
              <h2 className="typo-h3 text-[var(--text-primary)]">
                Efficacité par match — {activeGroup.competitionName}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100 dark:bg-[#070C17] border-b border-slate-200 dark:border-emerald-200/12 text-[13px] font-mono uppercase tracking-[0.06em] font-bold text-secondary-ink">
                    <th className="py-3.5 px-4">#</th>
                    <th className="py-3.5 px-4">Équipe</th>
                    <th className="py-3.5 px-3 text-right">MJ</th>
                    <th className="py-3.5 px-3 text-right">Buts/Match</th>
                    <th className="py-3.5 px-3 text-right">Encaissés/Match</th>
                    <th className="py-3.5 px-4 text-right">Diff / Match</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-emerald-200/10">
                  {activeGroup.rows.map((r) => {
                    const avgFor = r.played > 0 ? (r.goalsFor / r.played).toFixed(2) : '0.00';
                    const avgAg = r.played > 0 ? (r.goalsAgainst / r.played).toFixed(2) : '0.00';
                    const avgDiff = r.played > 0 ? (r.goalDiff / r.played).toFixed(2) : '0.00';
                    return (
                      <tr key={r.rank} className="hover:bg-slate-50 dark:hover:bg-emerald-200/[0.04]">
                        <td className="py-3.5 px-4 typo-table-num font-bold text-[var(--text-primary)]">{r.rank}</td>
                        <td className="py-3.5 px-4 text-[16px] font-bold text-[var(--text-primary)]">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <ClubBadge logoUrl={r.logoUrl} name={r.team} code={r.teamCode} size="sm" />
                            <div className="min-w-0 max-w-[180px] sm:max-w-[260px]">
                              <AutoScrollText title={r.team}>{r.team}</AutoScrollText>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right typo-table-num text-secondary-ink">{r.played}</td>
                        <td className="py-3.5 px-3 text-right typo-table-num font-bold text-neon-green">
                          {avgFor}
                        </td>
                        <td className="py-3.5 px-3 text-right typo-table-num font-bold text-accent-gold">
                          {avgAg}
                        </td>
                        <td className="py-3.5 px-4 text-right typo-table-num font-bold text-[var(--text-primary)]">
                          {avgDiff}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <OpenDataProvidersPanel />
    </div>
  );
};
