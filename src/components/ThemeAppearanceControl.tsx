import React from 'react';
import { Check, Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface ThemeAppearanceControlProps {
  compact?: boolean;
}

export const ThemeAppearanceControl: React.FC<ThemeAppearanceControlProps> = ({ compact = false }) => {
  const { theme, setTheme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  if (compact) {
    return (
      <div className="space-y-2">
        <div className="text-xs font-mono font-bold uppercase tracking-[0.08em] text-muted-ink">Apparence</div>
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-200/80 dark:bg-[#0D1628] border border-slate-300 dark:border-emerald-200/15">
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-[14px] font-bold transition-all cursor-pointer whitespace-nowrap ${
              isDark
                ? 'bg-[#00A859] dark:bg-[#00FF85] text-white dark:text-[#07120D] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Moon className="w-4 h-4 shrink-0" />
            <span>Sombre</span>
          </button>
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-[14px] font-bold transition-all cursor-pointer whitespace-nowrap ${
              !isDark
                ? 'bg-white text-[#07120D] shadow-sm border border-slate-300'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Sun className="w-4 h-4 shrink-0 text-amber-500" />
            <span>Clair</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/15 rounded-xl p-5 sm:p-6 space-y-5 card-3d">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-[14px] font-mono uppercase tracking-[0.06em] font-bold text-neon-green">
            {isDark ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-amber-500" />}
            <span>Thème d’affichage</span>
          </div>
          <h2 className="typo-h2 text-heading-gradient">
            Mode sombre &amp; Mode clair
          </h2>
          <p className="typo-body max-w-xl">
            Basculez entre le thème nuit et le thème jour à tout moment avec un contraste optimal.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={!isDark}
          onClick={toggleTheme}
          className={`btn-3d btn-3d-sm typo-btn inline-flex items-center gap-2.5 px-5 py-3 rounded-xl whitespace-nowrap shrink-0 cursor-pointer ${
            isDark ? 'btn-3d-gold' : 'btn-3d-sky'
          }`}
        >
          {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          <span>{isDark ? 'Activer le mode clair' : 'Revenir au mode sombre'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => setTheme('dark')}
          className={`text-left rounded-xl p-4 border-2 transition-all cursor-pointer space-y-3 ${
            isDark
              ? 'border-[#22C55E] bg-[#060A13] text-white shadow-md'
              : 'border-slate-300 bg-[#080E1B] text-white opacity-90 hover:opacity-100'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-display text-base font-extrabold text-white">
              <Moon className="w-4 h-4 text-[#4ADE80]" />
              <span>Mode sombre (Nuit)</span>
            </div>
            {isDark && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#16A34A] text-white text-xs font-extrabold">
                <Check className="w-3.5 h-3.5" />
                Actif
              </span>
            )}
          </div>
          <div className="rounded-lg bg-[#0B1220] border border-sky-200/15 p-3 space-y-1 text-xs sm:text-sm">
            <div className="text-sky-300 font-bold">Premier League · Analyse IA</div>
            <div className="text-white font-semibold">
              Cible <span className="text-[#4ADE80] font-extrabold">68%</span> · Cote{' '}
              <span className="text-[#FACC15] font-extrabold">1.55</span>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTheme('light')}
          className={`text-left rounded-xl p-4 border-2 transition-all cursor-pointer space-y-3 ${
            !isDark
              ? 'border-[#16A34A] bg-[#F4F7FB] text-slate-900 shadow-md'
              : 'border-slate-300/60 bg-[#F8FAFC] text-slate-900 opacity-90 hover:opacity-100'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-display text-base font-extrabold text-slate-900">
              <Sun className="w-4 h-4 text-amber-600" />
              <span>Mode clair (Jour)</span>
            </div>
            {!isDark && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#16A34A] text-white text-xs font-extrabold">
                <Check className="w-3.5 h-3.5" />
                Actif
              </span>
            )}
          </div>
          <div className="rounded-lg bg-white border border-slate-200 p-3 space-y-1 text-xs sm:text-sm">
            <div className="text-sky-700 font-bold">Premier League · Analyse IA</div>
            <div className="text-slate-900 font-semibold">
              Cible <span className="text-emerald-700 font-extrabold">68%</span> · Cote{' '}
              <span className="text-amber-700 font-extrabold">1.55</span>
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};
