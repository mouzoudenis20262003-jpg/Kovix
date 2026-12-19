import React, { useMemo, useState } from 'react';
import { CalendarDays, RefreshCw, Search } from 'lucide-react';
import { MatchCard } from '../components/MatchCard';
import { useFootballData } from '../context/FootballDataContext';
import { MatchStatus } from '../types/kovix';

interface MatchCenterPageProps {
  onSelectMatch: (matchId: string) => void;
}

export const MatchCenterPage: React.FC<MatchCenterPageProps> = ({ onSelectMatch }) => {
  const { competitions, matches, livePulse, lastUpdatedAt, isRefreshing, loading, refreshFootballData } =
    useFootballData();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedComp, setSelectedComp] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<'all' | MatchStatus>('all');
  const [selectedDate, setSelectedDate] = useState<string>('all');

  const dates = useMemo(() => {
    return Array.from(new Set(matches.map((m) => m.date))).sort();
  }, [matches]);

  const filteredMatches = useMemo(() => {
    const filtered = matches.filter((m) => {
      if (selectedComp !== 'all' && m.competitionId !== selectedComp) return false;
      if (selectedStatus !== 'all' && m.status !== selectedStatus) return false;
      if (selectedDate !== 'all' && m.date !== selectedDate) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${m.homeTeam.name} ${m.awayTeam.name} ${m.competitionName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const rankOrder: Record<MatchStatus, number> = { live: 0, upcoming: 1, finished: 2 };
    return filtered.sort((a, b) => rankOrder[a.status] - rankOrder[b.status]);
  }, [matches, searchQuery, selectedComp, selectedStatus, selectedDate]);

  const liveCount = useMemo(() => matches.filter((m) => m.status === 'live').length, [matches]);
  const latestSyncDisplay = livePulse?.lastLiveSyncAt || lastUpdatedAt;

  return (
    <div className="space-y-6 md:space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="typo-h2 text-heading-gradient">
            Match Center
          </h1>
          <p className="typo-body mt-2">
            Matchs réels actualisés toutes les <strong className="font-mono text-neon-green">60 s</strong>
            {latestSyncDisplay
              ? ` · Dernière synchro : ${new Date(latestSyncDisplay).toLocaleTimeString('fr-FR')}`
              : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {liveCount > 0 && (
            <span className="typo-badge inline-flex items-center gap-2 rounded-md bg-emerald-100 text-[#007A40] dark:bg-[#00FF85]/15 dark:text-[#00FF85]">
              <span className="w-2 h-2 rounded-full bg-[#00A859] dark:bg-[#00FF85] animate-pulse" aria-hidden="true" />
              <span>{liveCount} LIVE</span>
            </span>
          )}
          <span className="typo-table-num font-bold text-[var(--text-primary)]">
            {filteredMatches.length} match{filteredMatches.length > 1 ? 's' : ''}
          </span>
          <button
            type="button"
            onClick={() => void refreshFootballData(true)}
            className="btn-3d btn-3d-navy btn-3d-sm typo-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-5 h-5 text-neon-green ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Synchro...' : 'Actualiser'}</span>
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-4 sm:p-5 space-y-4 shadow-sm dark:shadow-none">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-sky-700 dark:text-sky-200 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher une équipe ou une compétition..."
              className="w-full pl-10 pr-4 py-3 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/15 text-[15px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-300 focus:outline-none focus:border-[#4ADE80]"
            />
          </div>

          <div className="md:col-span-4">
            <select
              value={selectedComp}
              onChange={(e) => setSelectedComp(e.target.value)}
              className="w-full px-3.5 py-3 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/15 text-[15px] text-slate-900 dark:text-white focus:outline-none focus:border-[#4ADE80]"
            >
              <option value="all">Toutes les compétitions</option>
              {competitions.map((c) => (
                <option key={c.id} value={c.externalCode}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 relative">
            <CalendarDays className="w-4 h-4 text-sky-700 dark:text-sky-200 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full pl-10 pr-3.5 py-3 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/15 text-[15px] text-slate-900 dark:text-white focus:outline-none focus:border-[#4ADE80]"
            >
              <option value="all">Toutes les dates</option>
              {dates.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-sky-200/12">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: 'Tous' },
                { id: 'live', label: 'En direct' },
                { id: 'upcoming', label: 'À venir' },
                { id: 'finished', label: 'Terminés' },
              ] as { id: 'all' | MatchStatus; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedStatus(tab.id)}
                className={`btn-3d btn-3d-sm px-4 py-2 rounded-lg text-sm font-extrabold whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedStatus === tab.id
                    ? 'btn-3d-emerald'
                    : 'btn-3d-navy'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {(searchQuery || selectedComp !== 'all' || selectedStatus !== 'all' || selectedDate !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedComp('all');
                setSelectedStatus('all');
                setSelectedDate('all');
              }}
              className="btn-3d btn-3d-navy btn-3d-sm px-3.5 py-2 rounded-lg text-sm font-bold text-sky-700 dark:text-sky-200 cursor-pointer whitespace-nowrap shrink-0"
            >
              Réinitialiser les filtres
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-10 text-center text-base text-slate-800 dark:text-white">
          Chargement des rencontres réelles...
        </div>
      ) : filteredMatches.length === 0 ? (
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-10 text-center space-y-3">
          <p className="text-base font-semibold text-slate-900 dark:text-white">Aucun match ne correspond aux filtres sélectionnés.</p>
          <p className="text-sm text-slate-600 dark:text-slate-100">Modifiez votre recherche ou réinitialisez les filtres du Match Center.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredMatches.map((match) => (
            <MatchCard key={match.id} match={match} onSelectMatch={onSelectMatch} />
          ))}
        </div>
      )}
    </div>
  );
};
