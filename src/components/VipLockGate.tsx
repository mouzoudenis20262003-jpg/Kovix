import React from 'react';
import { Crown, Lock, LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ASSETS } from '../data/demoData';
import { PageId } from '../types/kovix';
import { ImageWithFallback } from './ImageWithFallback';

interface VipLockGateProps {
  title: string;
  description: string;
  onNavigate: (page: PageId) => void;
}

export const VipLockGate: React.FC<VipLockGateProps> = ({
  title,
  description,
  onNavigate,
}) => {
  const { firebaseUser } = useAuth();

  return (
    <div className="bg-gradient-to-br from-amber-50 via-white to-orange-50/70 dark:from-amber-950/60 dark:via-[#12162A] dark:to-[#0B111E] border border-amber-300 dark:border-[#D4AF37]/50 rounded-xl overflow-hidden card-3d shadow-sm dark:shadow-none">
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center space-y-5">
          <div className="typo-badge inline-flex items-center gap-2 self-start rounded-md bg-amber-100 text-amber-800 dark:bg-[#D4AF37]/20 dark:text-[#D4AF37]">
            <Lock className="w-4 h-4" />
            <span>Accès réservé VIP</span>
          </div>

          <div className="space-y-3">
            <h2 className="typo-h2 text-heading-gradient">
              {title}
            </h2>
            <p className="typo-body max-w-xl">
              {description}
            </p>
          </div>

          <div className="text-[16px] text-amber-800 dark:text-[#D4AF37] font-semibold">
            <p>
              Vérification VIP active <strong className="font-bold">côté serveur</strong> en temps réel.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('vip-subscription')}
              className="btn-3d btn-3d-gold btn-3d-sheen typo-btn inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Crown className="w-5 h-5" />
              <span>Voir l’abonnement VIP</span>
            </button>

            {!firebaseUser && (
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="btn-3d btn-3d-sky btn-3d-sm typo-btn inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-5 h-5" />
                <span>Se connecter</span>
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[200px] lg:min-h-full bg-slate-100 dark:bg-[#070C17]">
          <ImageWithFallback
            src={ASSETS.vipEmblem}
            alt="Emblème métallique or et obsidienne KOVIX07 VIP"
            className="w-full h-full object-cover opacity-90 dark:opacity-80"
            fallbackTitle="KOVIX07 VIP"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-white via-white/45 to-transparent dark:from-[#0B1220] dark:via-[#0B1220]/40 dark:to-transparent lg:block hidden" />
          <div className="absolute inset-0 bg-gradient-to-t from-white via-transparent to-transparent dark:from-[#0B1220] dark:via-transparent dark:to-transparent lg:hidden" />
        </div>
      </div>
    </div>
  );
};
