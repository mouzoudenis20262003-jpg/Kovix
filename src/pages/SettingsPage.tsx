import React from 'react';
import { Crown, ShieldCheck, SlidersHorizontal, User } from 'lucide-react';
import { ThemeAppearanceControl } from '../components/ThemeAppearanceControl';
import { useAuth } from '../context/AuthContext';
import { PageId } from '../types/kovix';

interface SettingsPageProps {
  onNavigate: (page: PageId) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ onNavigate }) => {
  const { session } = useAuth();

  return (
    <div className="space-y-6 md:space-y-10 max-w-4xl">
      <div className="space-y-2">
        <div className="typo-badge inline-flex items-center gap-2 rounded-md bg-emerald-100 text-[#007A40] dark:bg-[#00FF85]/15 dark:text-[#00FF85]">
          <SlidersHorizontal className="w-4 h-4" />
          <span>Préférences</span>
        </div>
        <h1 className="typo-h2 text-heading-gradient">
          Paramètres d’affichage
        </h1>
        <p className="typo-body">
          Choisissez entre le mode sombre et le mode clair selon votre confort de lecture.
        </p>
      </div>

      <ThemeAppearanceControl />

      <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-emerald-200/15 rounded-xl p-5 sm:p-6 space-y-4">
        <h2 className="typo-h3 text-[var(--text-primary)]">
          Raccourcis du compte
        </h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="btn-3d btn-3d-navy btn-3d-sm typo-btn inline-flex items-center gap-2 px-5 py-3 rounded-xl cursor-pointer"
          >
            <User className="w-5 h-5 text-neon-green" />
            <span>Mon profil</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('vip-subscription')}
            className="btn-3d btn-3d-gold btn-3d-sm typo-btn inline-flex items-center gap-2 px-5 py-3 rounded-xl cursor-pointer"
          >
            <Crown className="w-5 h-5" />
            <span>Abonnement VIP</span>
          </button>
          {session?.isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="btn-3d btn-3d-emerald btn-3d-sm typo-btn inline-flex items-center gap-2 px-5 py-3 rounded-xl cursor-pointer"
            >
              <ShieldCheck className="w-5 h-5" />
              <span>Administration</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
