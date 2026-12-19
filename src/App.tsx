import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LayoutShell } from './components/LayoutShell';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FootballDataProvider, useFootballData } from './context/FootballDataContext';
import { ThemeProvider } from './context/ThemeContext';
import { HomePage } from './pages/HomePage';
import { PageId } from './types/kovix';

const MatchCenterPage = lazy(() =>
  import('./pages/MatchCenterPage').then((m) => ({ default: m.MatchCenterPage }))
);
const FootballPage = lazy(() =>
  import('./pages/FootballPages').then((m) => ({ default: m.FootballPage }))
);
const LiveMatchesPage = lazy(() =>
  import('./pages/FootballPages').then((m) => ({ default: m.LiveMatchesPage }))
);
const ResultsPage = lazy(() =>
  import('./pages/FootballPages').then((m) => ({ default: m.ResultsPage }))
);
const StandingsPage = lazy(() =>
  import('./pages/FootballPages').then((m) => ({ default: m.StandingsPage }))
);
const MatchDetailPage = lazy(() =>
  import('./pages/MatchDetailPage').then((m) => ({ default: m.MatchDetailPage }))
);
const AdvancedStatsPage = lazy(() =>
  import('./pages/AdvancedStatsPage').then((m) => ({ default: m.AdvancedStatsPage }))
);
const KovixAiPage = lazy(() =>
  import('./pages/KovixAiPage').then((m) => ({ default: m.KovixAiPage }))
);
const FreePicksPage = lazy(() =>
  import('./pages/PredictionsPages').then((m) => ({ default: m.FreePicksPage }))
);
const VipPicksPage = lazy(() =>
  import('./pages/PredictionsPages').then((m) => ({ default: m.VipPicksPage }))
);
const CouponsPage = lazy(() =>
  import('./pages/PredictionsPages').then((m) => ({ default: m.CouponsPage }))
);
const HistoryPage = lazy(() =>
  import('./pages/PredictionsPages').then((m) => ({ default: m.HistoryPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/AccountPages').then((m) => ({ default: m.ProfilePage }))
);
const RegisterPage = lazy(() =>
  import('./pages/AccountPages').then((m) => ({ default: m.RegisterPage }))
);
const LoginPage = lazy(() =>
  import('./pages/AccountPages').then((m) => ({ default: m.LoginPage }))
);
const ForgotPasswordPage = lazy(() =>
  import('./pages/AccountPages').then((m) => ({ default: m.ForgotPasswordPage }))
);
const VipSubscriptionPage = lazy(() =>
  import('./pages/AccountPages').then((m) => ({ default: m.VipSubscriptionPage }))
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

const VALID_PAGES = new Set<PageId>([
  'home',
  'match-center',
  'football',
  'live',
  'results',
  'match-detail',
  'stats',
  'ai',
  'free-picks',
  'vip-picks',
  'coupons',
  'history',
  'standings',
  'profile',
  'settings',
  'register',
  'login',
  'forgot-password',
  'vip-subscription',
  'admin',
]);

function parseHashRoute(): { page: PageId; matchId?: string } {
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw) return { page: 'home' };
  const [pagePart, matchPart] = raw.split('/');
  if (VALID_PAGES.has(pagePart as PageId)) {
    return {
      page: pagePart as PageId,
      matchId: matchPart ? decodeURIComponent(matchPart) : undefined,
    };
  }
  return { page: 'home' };
}

function writeHashRoute(page: PageId, matchId?: string) {
  const nextHash =
    page === 'match-detail' && matchId
      ? `#match-detail/${encodeURIComponent(matchId)}`
      : `#${page}`;
  if (window.location.hash !== nextHash) {
    window.history.pushState(null, '', nextHash);
  }
}

const PageLoaderFallback = () => (
  <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-xl p-10 text-center space-y-2">
    <div className="w-7 h-7 border-2 border-[#16A34A] dark:border-[#4ADE80] border-t-transparent rounded-full animate-spin mx-auto" />
    <p className="text-sm font-medium text-slate-900 dark:text-white">Chargement de la section...</p>
  </div>
);

function AppContent() {
  const initialRoute = parseHashRoute();
  const [currentPage, setCurrentPage] = useState<PageId>(initialRoute.page);
  const [selectedMatchId, setSelectedMatchId] = useState<string>(initialRoute.matchId || '');
  const { session } = useAuth();
  const { matches } = useFootballData();

  useEffect(() => {
    if (!selectedMatchId && matches.length > 0) {
      setSelectedMatchId(matches[0].id);
    }
  }, [matches, selectedMatchId]);

  useEffect(() => {
    const syncFromHash = () => {
      const parsed = parseHashRoute();
      setCurrentPage(parsed.page);
      if (parsed.matchId) {
        setSelectedMatchId(parsed.matchId);
      }
    };
    window.addEventListener('hashchange', syncFromHash);
    window.addEventListener('popstate', syncFromHash);
    return () => {
      window.removeEventListener('hashchange', syncFromHash);
      window.removeEventListener('popstate', syncFromHash);
    };
  }, []);

  const hasVipAccess = Boolean(session?.isVip || session?.isAdmin);

  const handleNavigate = useCallback(
    (page: PageId) => {
      setCurrentPage(page);
      writeHashRoute(page, page === 'match-detail' ? selectedMatchId : undefined);
    },
    [selectedMatchId]
  );

  const handleSelectMatch = useCallback((matchId: string) => {
    setSelectedMatchId(matchId);
    setCurrentPage('match-detail');
    writeHashRoute('match-detail', matchId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const renderPage = () => {
    switch (currentPage) {
      case 'home':
        return (
          <HomePage
            onNavigate={handleNavigate}
            onSelectMatch={handleSelectMatch}
            hasVipAccess={hasVipAccess}
          />
        );
      case 'match-center':
        return <MatchCenterPage onSelectMatch={handleSelectMatch} />;
      case 'football':
        return <FootballPage onSelectMatch={handleSelectMatch} onNavigate={handleNavigate} />;
      case 'live':
        return <LiveMatchesPage onSelectMatch={handleSelectMatch} />;
      case 'results':
        return <ResultsPage onSelectMatch={handleSelectMatch} />;
      case 'match-detail':
        return (
          <MatchDetailPage
            matchId={selectedMatchId}
            onSelectMatch={handleSelectMatch}
            onNavigate={handleNavigate}
          />
        );
      case 'stats':
        return <AdvancedStatsPage />;
      case 'ai':
        return (
          <KovixAiPage
            onSelectMatch={handleSelectMatch}
            onNavigate={handleNavigate}
          />
        );
      case 'free-picks':
        return (
          <FreePicksPage
            onSelectMatch={handleSelectMatch}
            onNavigate={handleNavigate}
            hasVipAccess={hasVipAccess}
          />
        );
      case 'vip-picks':
        return (
          <VipPicksPage
            onSelectMatch={handleSelectMatch}
            onNavigate={handleNavigate}
            hasVipAccess={hasVipAccess}
          />
        );
      case 'coupons':
        return (
          <CouponsPage
            onNavigate={handleNavigate}
            hasVipAccess={hasVipAccess}
          />
        );
      case 'history':
        return (
          <HistoryPage
            onSelectMatch={handleSelectMatch}
            onNavigate={handleNavigate}
            hasVipAccess={hasVipAccess}
          />
        );
      case 'standings':
        return <StandingsPage />;
      case 'profile':
        return <ProfilePage onNavigate={handleNavigate} />;
      case 'settings':
        return <SettingsPage onNavigate={handleNavigate} />;
      case 'register':
        return <RegisterPage onNavigate={handleNavigate} />;
      case 'login':
        return <LoginPage onNavigate={handleNavigate} />;
      case 'forgot-password':
        return <ForgotPasswordPage onNavigate={handleNavigate} />;
      case 'vip-subscription':
        return <VipSubscriptionPage onNavigate={handleNavigate} />;
      case 'admin':
        return <AdminPage onNavigate={handleNavigate} />;
      default:
        return (
          <HomePage
            onNavigate={handleNavigate}
            onSelectMatch={handleSelectMatch}
            hasVipAccess={hasVipAccess}
          />
        );
    }
  };

  return (
    <LayoutShell currentPage={currentPage} onNavigate={handleNavigate}>
      <ErrorBoundary key={`${currentPage}:${selectedMatchId}`}>
        <Suspense fallback={<PageLoaderFallback />}>{renderPage()}</Suspense>
      </ErrorBoundary>
    </LayoutShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <FootballDataProvider>
          <AppContent />
        </FootballDataProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
