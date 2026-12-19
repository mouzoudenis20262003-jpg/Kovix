import React, { useState } from 'react';
import {
  BarChart3,
  Brain,
  CalendarDays,
  CheckCircle2,
  Crown,
  History,
  Home,
  KeyRound,
  Layers,
  LogIn,
  LogOut,
  Menu,
  Radio,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Table2,
  Target,
  Ticket,
  Trophy,
  User,
  UserPlus,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFootballData } from '../context/FootballDataContext';
import { PageId } from '../types/kovix';
import { ThemeAppearanceControl } from './ThemeAppearanceControl';
import { AutoScrollText } from './AutoScrollText';

interface LayoutShellProps {
  currentPage: PageId;
  onNavigate: (page: PageId) => void;
  children: React.ReactNode;
}

interface NavGroup {
  label: string;
  items: { id: PageId; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Matchs & Données',
    items: [
      { id: 'home', label: 'Accueil', icon: Home },
      { id: 'match-center', label: 'Match Center', icon: CalendarDays },
      { id: 'football', label: 'Football', icon: Trophy },
      { id: 'live', label: 'Matchs en direct', icon: Radio },
      { id: 'results', label: 'Résultats', icon: CheckCircle2 },
      { id: 'match-detail', label: 'Fiche & Stats match', icon: Target },
      { id: 'stats', label: 'Statistiques avancées', icon: BarChart3 },
      { id: 'standings', label: 'Classements', icon: Table2 },
    ],
  },
  {
    label: 'KOVIX07 AI & Pronostics (VIP)',
    items: [
      { id: 'ai', label: 'KOVIX07 AI', icon: Brain },
      { id: 'free-picks', label: 'Top Pronostics', icon: Layers },
      { id: 'vip-picks', label: 'Top Pro', icon: Crown },
      { id: 'coupons', label: 'Coupons IA', icon: Ticket },
      { id: 'history', label: 'Historique', icon: History },
    ],
  },
  {
    label: 'Compte & Gestion',
    items: [
      { id: 'vip-subscription', label: 'Abonnement VIP', icon: Crown },
      { id: 'profile', label: 'Profil', icon: User },
      { id: 'login', label: 'Connexion', icon: LogIn },
      { id: 'register', label: 'Inscription', icon: UserPlus },
      { id: 'forgot-password', label: 'Mot de passe oublié', icon: KeyRound },
      { id: 'admin', label: 'Administration', icon: ShieldCheck },
      { id: 'settings', label: 'Paramètres', icon: SlidersHorizontal },
    ],
  },
];

export const LayoutShell: React.FC<LayoutShellProps> = ({
  currentPage,
  onNavigate,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { firebaseUser, session, logout } = useAuth();
  const hasVipAccess = Boolean(session?.isVip || session?.isAdmin);
  const VIP_ONLY_NAV_IDS = new Set<PageId>(['ai', 'free-picks', 'vip-picks', 'coupons', 'history']);
  const { isOnline, error: footballError, loading: footballLoading, isRefreshing, refreshFootballData } =
    useFootballData();

  const handleNav = (page: PageId) => {
    onNavigate(page);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    await logout();
    handleNav('home');
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#F4F7F5] text-[var(--text-primary)] dark:bg-[#050811] dark:text-[var(--text-primary)] flex flex-col transition-colors duration-200">
      {/* Full-HD 3D Volumetric Spatial Backdrop */}
      <div className="kovix-stage-backdrop" aria-hidden="true">
        <div className="kovix-aura-emerald" />
        <div className="kovix-aura-gold" />
        <div className="kovix-stage-grid" />
      </div>

      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 h-[72px] bg-white/85 dark:bg-[#060A13]/85 backdrop-blur-xl border-b border-slate-200/80 dark:border-emerald-200/12 px-4 sm:px-6 flex items-center justify-between gap-6 shadow-[0_6px_24px_-16px_rgba(15,23,42,0.18)] dark:shadow-[0_10px_30px_-14px_rgba(0,0,0,0.8)]">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            className="lg:hidden p-2 -ml-2 rounded-lg text-[var(--text-primary)] hover:bg-slate-200/70 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>

          <button
            type="button"
            onClick={() => handleNav('home')}
            className="font-display text-2xl font-extrabold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            KOVIX<span className="text-neon-green">07</span>
          </button>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-[16px] lg:text-[17px] font-semibold text-[var(--text-secondary)]">
          <button
            type="button"
            onClick={() => handleNav('home')}
            className={`hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentPage === 'home' ? 'text-neon-green font-bold' : ''
            }`}
          >
            Accueil
          </button>
          <button
            type="button"
            onClick={() => handleNav('match-center')}
            className={`hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentPage === 'match-center' ? 'text-neon-green font-bold' : ''
            }`}
          >
            Match Center
          </button>
          <button
            type="button"
            onClick={() => handleNav('ai')}
            className={`hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentPage === 'ai' ? 'text-neon-green font-bold' : ''
            }`}
          >
            KOVIX07 AI
          </button>
          <button
            type="button"
            onClick={() => handleNav('free-picks')}
            className={`hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentPage === 'free-picks' || currentPage === 'vip-picks'
                ? 'text-neon-green font-bold'
                : ''
            }`}
          >
            Pronostics
          </button>
          <button
            type="button"
            onClick={() => handleNav('standings')}
            className={`hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentPage === 'standings' ? 'text-neon-green font-bold' : ''
            }`}
          >
            Classements
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          {firebaseUser ? (
            <button
              type="button"
              onClick={() => handleNav('profile')}
              className="btn-3d btn-3d-emerald btn-3d-sm typo-btn px-5 py-2.5 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              Mon compte
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('login')}
              className="btn-3d btn-3d-gold btn-3d-sm typo-btn px-5 py-2.5 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              Connexion
            </button>
          )}
        </div>
      </header>

      <div className="flex-1 flex relative z-10">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex flex-col w-80 shrink-0 border-r border-slate-200/80 dark:border-emerald-200/12 bg-white/88 dark:bg-[#080E1B]/88 backdrop-blur-xl justify-between">
          <div className="p-4 space-y-6 overflow-y-auto">
            {NAV_GROUPS.map((group) => (
              <div key={group.label} className="space-y-2">
                <div className="px-3 text-xs font-mono font-bold uppercase tracking-[0.08em] text-muted-ink">
                  {group.label}
                </div>
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = currentPage === item.id;
                    const isVipItem = item.id === 'vip-picks' || item.id === 'vip-subscription';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNav(item.id)}
                        className={`w-full flex items-center gap-3 px-3.5 py-3.5 rounded-xl text-[17px] font-semibold transition-colors text-left cursor-pointer ${
                          active
                            ? isVipItem
                              ? 'bg-amber-100 text-amber-900 dark:bg-[#D4AF37]/20 dark:text-[#FDE68A]'
                              : 'bg-emerald-100 text-[#00A859] dark:bg-[#00FF85]/15 dark:text-[#00FF85]'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <Icon
                          className={`w-[22px] h-[22px] shrink-0 ${
                            active
                              ? isVipItem
                                ? 'text-amber-700 dark:text-[#D4AF37]'
                                : 'text-[#00A859] dark:text-[#00FF85]'
                              : isVipItem
                              ? 'text-amber-600 dark:text-[#D4AF37]'
                              : 'text-muted-ink'
                          }`}
                        />
                        <AutoScrollText className="flex-1" title={item.label}>
                          {item.label}
                        </AutoScrollText>
                        {VIP_ONLY_NAV_IDS.has(item.id) && !hasVipAccess && (
                          <span className="typo-badge rounded-md bg-amber-100 text-amber-800 dark:bg-[#D4AF37]/20 dark:text-[#D4AF37] shrink-0 !py-1 !px-2 !text-[12px]">
                            VIP
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Authenticated Account Status + Quick Theme Toggle */}
          <div className="p-4 border-t border-slate-200 dark:border-emerald-200/10 bg-slate-50 dark:bg-[#060A13] space-y-3.5">
            <ThemeAppearanceControl compact />

            {firebaseUser && session ? (
              <div className="space-y-2.5 pt-2.5 border-t border-slate-200 dark:border-emerald-200/10">
                <AutoScrollText
                  className="text-[17px] font-bold text-[var(--text-primary)]"
                  title={session.profile.fullName || session.profile.email}
                >
                  {session.profile.fullName || session.profile.email}
                </AutoScrollText>
                <div className="text-[15px] font-medium text-secondary-ink">
                  {session.isAdmin
                    ? 'Administrateur'
                    : session.isVip
                    ? 'Abonné VIP actif'
                    : 'Compte Gratuit'}
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn-3d btn-3d-navy btn-3d-sm typo-btn w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl cursor-pointer"
                >
                  <LogOut className="w-5 h-5" />
                  <span>Se déconnecter</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 pt-2.5 border-t border-slate-200 dark:border-emerald-200/10">
                <div className="text-[15px] font-semibold text-secondary-ink">
                  Visiteur non connecté
                </div>
                <button
                  type="button"
                  onClick={() => handleNav('login')}
                  className="btn-3d btn-3d-emerald btn-3d-sm typo-btn w-full py-3 px-4 rounded-xl cursor-pointer"
                >
                  Se connecter
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/60 dark:bg-black/75 backdrop-blur-sm"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative w-[320px] max-w-[90vw] bg-white dark:bg-[#080E1B] border-r border-slate-200 dark:border-emerald-200/10 h-full flex flex-col justify-between overflow-y-auto">
              <div className="p-4 space-y-6">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-emerald-200/10">
                  <span className="font-display text-2xl font-extrabold text-[var(--text-primary)]">
                    KOVIX<span className="text-neon-green">07</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-2 rounded-lg text-[var(--text-primary)] hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                  >
                    <X className="w-6 h-6" />
                  </button>
                </div>

                {NAV_GROUPS.map((group) => (
                  <div key={group.label} className="space-y-2">
                    <div className="px-2 text-xs font-mono font-bold uppercase tracking-[0.08em] text-muted-ink">
                      {group.label}
                    </div>
                    <div className="space-y-1">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const active = currentPage === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleNav(item.id)}
                            className={`w-full flex items-center gap-3 px-3.5 py-3.5 rounded-xl text-[18px] font-semibold transition-colors text-left cursor-pointer ${
                              active
                                ? 'bg-emerald-100 text-[#00A859] dark:bg-[#00FF85]/15 dark:text-[#00FF85]'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <Icon className="w-6 h-6 shrink-0" />
                            <AutoScrollText className="flex-1" title={item.label}>
                              {item.label}
                            </AutoScrollText>
                            {VIP_ONLY_NAV_IDS.has(item.id) && !hasVipAccess && (
                              <span className="typo-badge rounded-md bg-amber-100 text-amber-800 dark:bg-[#D4AF37]/20 dark:text-[#D4AF37] shrink-0 !py-1 !px-2 !text-[12px]">
                                VIP
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-4 border-t border-slate-200 dark:border-emerald-200/10 space-y-3">
                <ThemeAppearanceControl compact />

                {firebaseUser ? (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="btn-3d btn-3d-navy btn-3d-sm typo-btn w-full py-3 px-4 rounded-xl cursor-pointer"
                  >
                    Se déconnecter
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleNav('login')}
                    className="btn-3d btn-3d-emerald btn-3d-sm typo-btn w-full py-3 px-4 rounded-xl cursor-pointer"
                  >
                    Se connecter
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Main Content Viewport */}
        <div className="flex-1 min-w-0 flex flex-col">
          <div className="bg-white dark:bg-[#09101E] border-b border-slate-200 dark:border-emerald-200/10 px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-2 text-[15px] text-[var(--text-primary)]">
            <div>
              <span className="text-neon-green font-bold">
                KOVIX07 · Analyse Statistique &amp; IA
              </span>
              <span className="mx-2 text-muted-ink" aria-hidden="true">
                ·
              </span>
              <span className="text-secondary-ink">
                <strong className="font-mono font-bold text-[var(--text-primary)]">27</strong> compétitions ·{' '}
                <strong className="font-mono font-bold text-[var(--text-primary)]">6</strong> moteurs mathématiques actifs
              </span>
            </div>
            <div className="font-mono text-[13px] uppercase tracking-[0.08em] font-bold">
              {session ? (
                <span
                  className={
                    session.isAdmin
                      ? 'text-neon-green'
                      : session.isVip
                      ? 'text-accent-gold'
                      : 'text-[var(--text-primary)]'
                  }
                >
                  {session.isAdmin ? 'Admin vérifié' : session.isVip ? 'VIP actif' : 'Compte gratuit'}
                </span>
              ) : (
                <span className="text-secondary-ink">Session visiteur</span>
              )}
            </div>
          </div>

          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
            {(!isOnline || (footballError && !footballLoading)) && (
              <div className="mb-6 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-400/35 px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-[16px] text-rose-900 dark:text-white">
                <div className="flex items-center gap-3">
                  <WifiOff className="w-5 h-5 text-rose-600 dark:text-rose-300 shrink-0" />
                  <span>
                    {!isOnline
                      ? 'Vous êtes hors ligne. Les scores et cotes reprendront automatiquement dès le retour de la connexion.'
                      : footballError}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={isRefreshing}
                  onClick={() => void refreshFootballData(false)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white dark:bg-[#0F1829] border border-rose-300 dark:border-emerald-200/20 text-[15px] font-bold text-[var(--text-primary)] hover:bg-slate-100 dark:hover:bg-[#16223B] cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                  <span>Réessayer</span>
                </button>
              </div>
            )}
            <div key={currentPage} className="animate-kovix-route">
              {children}
            </div>
          </main>

          <footer className="border-t border-slate-200/80 dark:border-emerald-200/12 bg-white/85 dark:bg-[#070B15]/85 backdrop-blur-xl px-4 sm:px-8 py-6 mt-12">
            <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[16px] text-secondary-ink">
              <div className="space-y-1">
                <p className="text-[var(--text-primary)] font-bold">
                  KOVIX07 — Analyse statistique et pronostics sportifs (Afrique &amp; Bénin).
                </p>
                <p className="text-muted-ink text-[15px]">
                  Plateforme d’information : aucune mise financière n’est reçue.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-5 shrink-0 text-[var(--text-primary)] font-semibold">
                <button
                  type="button"
                  onClick={() => handleNav('ai')}
                  className="hover:text-neon-green cursor-pointer"
                >
                  KOVIX07 AI
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('vip-subscription')}
                  className="hover:text-accent-gold cursor-pointer"
                >
                  Abonnement VIP
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('settings')}
                  className="hover:text-neon-green cursor-pointer"
                >
                  Paramètres
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('admin')}
                  className="hover:text-neon-green cursor-pointer"
                >
                  Administration
                </button>
              </div>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
};
