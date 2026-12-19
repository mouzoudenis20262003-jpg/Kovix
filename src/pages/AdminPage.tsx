import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Database,
  Infinity as InfinityIcon,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFootballData } from '../context/FootballDataContext';
import { authFetch } from '../lib/firebase';
import { PageId } from '../types/kovix';
import { ThemeAppearanceControl } from '../components/ThemeAppearanceControl';
import { PaymentProofGallery } from '../components/PaymentProofGallery';
import {
  formatSubscriptionExpiry,
  formatXof,
  getVipPlanDefinition,
} from '../lib/vipPlans';

interface AdminPageProps {
  onNavigate: (page: PageId) => void;
}

type AdminTab =
  | 'dashboard'
  | 'data'
  | 'predictions'
  | 'users'
  | 'payments'
  | 'subscriptions'
  | 'audit'
  | 'settings';

interface AdminUserItem {
  id: number;
  email: string;
  fullName: string;
  phone: string;
  roles: string[];
  latestSubscription: { status: string; expiresAt: string | null } | null;
}

interface AdminPaymentItem {
  id: number;
  planCode?: string;
  planName?: string;
  userEmail: string;
  userName: string;
  senderPhone: string;
  amountXof: number;
  reference: string;
  proofNote?: string;
  proofImagesCount?: number;
  rejectionReason?: string;
  isLifetime?: boolean | null;
  status: string;
  reviewedAt?: string | null;
  createdAt: string;
}

interface AuditLogItem {
  id: number;
  actorEmail: string;
  action: string;
  targetEntity: string;
  targetId: string;
  createdAt: string;
}

interface AdminPredictionItem {
  id: number;
  matchLabel: string;
  competitionName: string;
  kickoff: string;
  tier: 'free' | 'vip';
  market: string;
  selection: string;
  probability: number;
  referenceOdd: number | null;
  status: string;
  rawStatus: string;
  isPublished: boolean;
}

interface AdminSubscriptionItem {
  id: number;
  planCode?: string;
  userEmail: string;
  userName: string;
  planName: string;
  priceXof: number;
  isLifetime?: boolean;
  status: string;
  expiresAt: string | null;
  createdAt: string;
}

interface PlatformSettingsState {
  momo_beneficiary_phone: string;
  momo_beneficiary_name: string;
  momo_ussd_code: string;
  vip_monthly_price_xof: number;
  vip_yearly_price_xof: number;
  vip_lifetime_price_xof: number;
  vip_duration_days: number;
  free_daily_picks_limit: number;
  vip_daily_picks_limit: number;
}

interface DataStatusPayload {
  connectedProvider: string;
  connectionStatus: string;
  lastSyncAt: string | null;
  totalMatchesStored: number;
  totalStandingsStored: number;
  isStale: boolean;
  providers: {
    id: string;
    name: string;
    cost: string;
    quota: string;
    coverage: string;
    dataAvailable: string;
    limitations: string;
    active: boolean;
  }[];
  history: {
    id: number;
    providerName: string;
    triggerType: string;
    status: string;
    competitionsCount: number;
    matchesUpserted: number;
    standingsUpserted: number;
    errorCount: number;
    errors: string[];
    quotaNote: string;
    startedAt: string;
    finishedAt: string | null;
  }[];
}

export const AdminPage: React.FC<AdminPageProps> = ({ onNavigate }) => {
  const { firebaseUser, session, loading } = useAuth();
  const { refreshFootballData } = useFootballData();
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [overview, setOverview] = useState<{
    totalUsers: number;
    pendingPayments: number;
    activeSubscriptions: number;
    auditLogEntries: number;
  } | null>(null);
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [payments, setPayments] = useState<AdminPaymentItem[]>([]);
  const [subscriptions, setSubscriptions] = useState<AdminSubscriptionItem[]>([]);
  const [predictions, setPredictions] = useState<AdminPredictionItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [dataStatus, setDataStatus] = useState<DataStatusPayload | null>(null);
  const [settings, setSettings] = useState<PlatformSettingsState>({
    momo_beneficiary_phone: '+2290159864362',
    momo_beneficiary_name: 'Roukayatou',
    momo_ussd_code: '*880#',
    vip_monthly_price_xof: 5000,
    vip_yearly_price_xof: 30000,
    vip_lifetime_price_xof: 100000,
    vip_duration_days: 30,
    free_daily_picks_limit: 4,
    vip_daily_picks_limit: 8,
  });
  const [paymentFilter, setPaymentFilter] = useState<'pending' | 'all' | 'approved' | 'rejected'>('pending');
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [rejectReasonDraft, setRejectReasonDraft] = useState('');
  const [copiedRefId, setCopiedRefId] = useState<number | null>(null);
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [recomputingAi, setRecomputingAi] = useState(false);
  const [generatingPicks, setGeneratingPicks] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    if (!session?.isAdmin) return;
    try {
      const [ovRes, uRes, pRes, lRes, dRes, prRes, subRes, setRes] = await Promise.all([
        authFetch('/api/admin/overview'),
        authFetch('/api/admin/users'),
        authFetch('/api/admin/payments'),
        authFetch('/api/admin/audit-logs'),
        authFetch('/api/admin/data/status'),
        authFetch('/api/admin/predictions'),
        authFetch('/api/admin/subscriptions'),
        authFetch('/api/admin/settings'),
      ]);
      if (ovRes.ok) {
        const d = await ovRes.json();
        setOverview(d.overview);
      }
      if (uRes.ok) {
        const d = await uRes.json();
        setUsers(d.users || []);
      }
      if (pRes.ok) {
        const d = await pRes.json();
        setPayments(d.payments || []);
      }
      if (lRes.ok) {
        const d = await lRes.json();
        setAuditLogs(d.logs || []);
      }
      if (dRes.ok) {
        const d = await dRes.json();
        setDataStatus(d);
      }
      if (prRes.ok) {
        const d = await prRes.json();
        setPredictions(d.predictions || []);
      }
      if (subRes.ok) {
        const d = await subRes.json();
        setSubscriptions(d.subscriptions || []);
      }
      if (setRes.ok) {
        const d = await setRes.json();
        if (d.settings) setSettings(d.settings);
      }
      setErrorMsg(null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors du chargement des données admin.');
    }
  }, [session?.isAdmin]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  if (loading) {
    return <div className="py-10 text-base text-slate-900 dark:text-white">Vérification des droits administrateur...</div>;
  }

  if (!firebaseUser || !session?.isAdmin) {
    return (
      <div className="max-w-2xl mx-auto py-8">
        <div className="bg-white dark:bg-[#0B1220] border border-rose-300 dark:border-rose-400/35 shadow-sm dark:shadow-none rounded-xl p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2.5 text-rose-700 dark:text-rose-300">
            <ShieldAlert className="w-6 h-6" />
            <h1 className="typo-h3 text-[var(--text-primary)]">
              Accès Administration refusé (403)
            </h1>
          </div>
          <p className="typo-body">
            Cette section est protégée côté serveur. Seuls les comptes disposant du rôle Administrateur dans PostgreSQL peuvent y accéder.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            {!firebaseUser ? (
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="btn-3d btn-3d-emerald px-6 py-3 rounded-xl typo-btn cursor-pointer"
              >
                Se connecter
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="btn-3d btn-3d-navy px-6 py-3 rounded-xl typo-btn cursor-pointer"
              >
                Consulter mon profil
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const handleToggleAdminRole = async (userId: number, hasAdmin: boolean) => {
    const res = await authFetch(`/api/admin/users/${userId}/role`, {
      method: 'POST',
      body: JSON.stringify({
        role: 'admin',
        action: hasAdmin ? 'revoke' : 'grant',
      }),
    });
    if (!res.ok) {
      const b = await res.json().catch(() => ({}));
      setErrorMsg(b.error || 'Action impossible.');
      return;
    }
    await loadAdminData();
  };

  const handleReviewPayment = async (
    paymentId: number,
    decision: 'approved' | 'rejected',
    rejectionReason = ''
  ) => {
    setReviewingId(paymentId);
    setErrorMsg(null);
    setStatusBanner(null);
    try {
      const res = await authFetch(`/api/admin/payments/${paymentId}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, rejectionReason }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        setErrorMsg(b.error || 'Action impossible.');
        return;
      }
      setRejectingId(null);
      setRejectReasonDraft('');
      setStatusBanner(
        decision === 'approved'
          ? 'Paiement validé : l’abonnement VIP de l’utilisateur a été activé immédiatement.'
          : 'Demande de paiement refusée et notifiée à l’utilisateur.'
      );
      await loadAdminData();
    } finally {
      setReviewingId(null);
    }
  };

  const handleCopyReference = async (payId: number, reference: string) => {
    try {
      await navigator.clipboard.writeText(reference);
      setCopiedRefId(payId);
      window.setTimeout(() => setCopiedRefId((prev) => (prev === payId ? null : prev)), 1800);
    } catch {
      setCopiedRefId(null);
    }
  };

  const handleManualSync = async () => {
    setSyncing(true);
    setErrorMsg(null);
    setStatusBanner(null);
    try {
      const res = await authFetch('/api/admin/data/sync', { method: 'POST' });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.error || 'Synchronisation échouée.');
      }
      await Promise.all([loadAdminData(), refreshFootballData()]);
      setStatusBanner('Synchronisation football, recalcul IA et mise à jour des pronostics terminés.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur de synchronisation.');
    } finally {
      setSyncing(false);
    }
  };

  const handleRecomputeAi = async () => {
    setRecomputingAi(true);
    setErrorMsg(null);
    setStatusBanner(null);
    try {
      const res = await authFetch('/api/admin/ai/recompute', { method: 'POST' });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.error || 'Recalcul IA échoué.');
      }
      await Promise.all([loadAdminData(), refreshFootballData()]);
      setStatusBanner('Moteur statistique KOVIX07 AI recalculé sur PostgreSQL.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors du recalcul IA.');
    } finally {
      setRecomputingAi(false);
    }
  };

  const handleGeneratePredictions = async () => {
    setGeneratingPicks(true);
    setErrorMsg(null);
    setStatusBanner(null);
    try {
      const res = await authFetch('/api/admin/predictions/generate', { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Génération impossible.');
      }
      await loadAdminData();
      setStatusBanner(
        `Génération terminée : ${body.predictionsCreated ?? 0} pronostics créés, ${body.couponsCreated ?? 0} coupons générés, ${body.settledCount ?? 0} évalués.`
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la génération.');
    } finally {
      setGeneratingPicks(false);
    }
  };

  const handleUpdatePrediction = async (
    id: number,
    patch: { tier?: 'free' | 'vip'; isPublished?: boolean; status?: 'void' }
  ) => {
    const res = await authFetch(`/api/admin/predictions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const b = await res.json().catch(() => ({}));
      setErrorMsg(b.error || 'Modification impossible.');
      return;
    }
    await loadAdminData();
  };

  const handleManageSubscription = async (
    id: number,
    action: 'activate_30d' | 'activate_1y' | 'activate_lifetime' | 'suspend' | 'expire'
  ) => {
    setErrorMsg(null);
    setStatusBanner(null);
    const res = await authFetch(`/api/admin/subscriptions/${id}/manage`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    if (!res.ok) {
      const b = await res.json().catch(() => ({}));
      setErrorMsg(b.error || 'Action impossible.');
      return;
    }
    setStatusBanner(
      action === 'activate_lifetime'
        ? 'Abonnement VIP À Vie activé avec succès.'
        : action === 'activate_1y'
        ? 'Abonnement VIP prolongé de 1 an (365 jours).'
        : action === 'activate_30d'
        ? 'Abonnement VIP prolongé de 30 jours.'
        : 'Abonnement mis à jour.'
    );
    await loadAdminData();
  };

  const pendingPaymentsCount = payments.filter((p) => p.status === 'pending').length;
  const filteredPayments =
    paymentFilter === 'all' ? payments : payments.filter((p) => p.status === paymentFilter);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setErrorMsg(null);
    setStatusBanner(null);
    try {
      const res = await authFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(settings),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.error || 'Sauvegarde impossible.');
      }
      await loadAdminData();
      setStatusBanner('Paramètres de la plateforme enregistrés dans PostgreSQL.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur de sauvegarde.');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-6 md:space-y-10">
      <div className="space-y-2.5">
        <div className="inline-flex items-center gap-2 rounded-lg bg-emerald-100 dark:bg-[#00FF85]/12 text-neon-green typo-badge">
          <ShieldCheck className="w-4 h-4" />
          <span>Console d’administration protégée — PostgreSQL</span>
        </div>
        <h1 className="typo-h2 text-heading-gradient">
          Administration KOVIX07
        </h1>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-400/35 text-sm text-rose-800 dark:text-rose-100">
          {errorMsg}
        </div>
      )}
      {statusBanner && (
        <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-[#16A34A]/20 border border-emerald-300 dark:border-[#4ADE80]/35 text-sm text-emerald-900 dark:text-white">
          {statusBanner}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-xl">
        {(
          [
            { id: 'dashboard', label: 'Tableau de bord' },
            { id: 'data', label: 'Gestion des données' },
            { id: 'predictions', label: 'Pronostics & Coupons' },
            { id: 'payments', label: 'Paiements MoMo' },
            { id: 'subscriptions', label: 'Abonnements VIP' },
            { id: 'users', label: 'Utilisateurs' },
            { id: 'audit', label: 'Journaux d’audit' },
            { id: 'settings', label: 'Paramètres' },
          ] as { id: AdminTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 rounded-lg text-[15px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-2 ${
              activeTab === tab.id
                ? 'bg-[#00A859] dark:bg-[#00FF85] text-white dark:text-[#07120D]'
                : 'text-secondary-ink hover:bg-slate-100 dark:hover:bg-[#0F1829] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>{tab.label}</span>
            {tab.id === 'payments' && pendingPaymentsCount > 0 && (
              <span
                className={`inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full font-mono text-[12px] font-extrabold ${
                  activeTab === tab.id
                    ? 'bg-[#07120D] text-[#00FF85] dark:bg-[#07120D] dark:text-[#00FF85]'
                    : 'bg-[#D4AF37] text-[#07120D]'
                }`}
              >
                {pendingPaymentsCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {activeTab === 'dashboard' && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-xl p-5 space-y-2">
            <div className="text-[14px] font-semibold uppercase tracking-[0.06em] text-secondary-ink">Comptes PostgreSQL</div>
            <div className="typo-stat text-[var(--text-primary)]">
              {overview?.totalUsers ?? '—'}
            </div>
          </div>
          <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-xl p-5 space-y-2">
            <div className="text-[14px] font-semibold uppercase tracking-[0.06em] text-secondary-ink">Pronostics publiés</div>
            <div className="typo-stat text-neon-green">
              {predictions.filter((p) => p.isPublished).length}
            </div>
          </div>
          <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-xl p-5 space-y-2">
            <div className="text-[14px] font-semibold uppercase tracking-[0.06em] text-secondary-ink">Paiements en attente</div>
            <div className="typo-stat text-accent-gold">
              {overview?.pendingPayments ?? '—'}
            </div>
          </div>
          <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-xl p-5 space-y-2">
            <div className="text-[14px] font-semibold uppercase tracking-[0.06em] text-secondary-ink">Abonnements VIP actifs</div>
            <div className="typo-stat text-[var(--text-primary)]">
              {overview?.activeSubscriptions ?? '—'}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'data' && dataStatus && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-[#4ADE80]">
                <Database className="w-4 h-4" />
                <span>{dataStatus.connectedProvider}</span>
              </div>
              <div className="text-[15px] text-slate-900 dark:text-white">
                Statut : <strong>{dataStatus.connectionStatus}</strong> · Matchs :{' '}
                <span className="font-mono">{dataStatus.totalMatchesStored}</span> · Classements :{' '}
                <span className="font-mono">{dataStatus.totalStandingsStored}</span>
              </div>
              <div className="text-sm text-slate-700 dark:text-slate-100">
                Dernière synchronisation :{' '}
                {dataStatus.lastSyncAt
                  ? new Date(dataStatus.lastSyncAt).toLocaleString('fr-FR')
                  : 'Jamais'}{' '}
                {dataStatus.isStale ? '(Obsolète > 20 min)' : '(Données fraîches)'}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={recomputingAi}
                onClick={handleRecomputeAi}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-100 dark:bg-[#0F1829] border border-slate-300 dark:border-sky-200/15 text-slate-900 dark:text-white text-sm font-semibold hover:bg-slate-200 dark:hover:bg-[#162238] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-4 h-4 ${recomputingAi ? 'animate-spin' : ''}`} />
                <span>{recomputingAi ? 'Calcul IA...' : 'Recalculer KOVIX07 AI'}</span>
              </button>
              <button
                type="button"
                disabled={syncing}
                onClick={handleManualSync}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#16A34A] text-white text-sm font-semibold hover:bg-[#15803D] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? 'Synchronisation...' : 'Synchroniser maintenant'}</span>
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-sky-200/12 flex flex-wrap items-center justify-between gap-3">
              <h2 className="typo-h3 text-[var(--text-primary)]">
                Comparatif des fournisseurs & limites budgétaires
              </h2>
              <span className="typo-badge rounded-lg bg-emerald-100 dark:bg-[#00FF85]/15 text-neon-green">
                {dataStatus.providers.filter((p) => p.active).length} actifs / {dataStatus.providers.length} au total
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[15px] border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#070C17] border-b border-slate-200 dark:border-sky-200/12 text-[13px] font-mono uppercase tracking-[0.06em] font-bold text-secondary-ink">
                    <th className="py-3.5 px-4">Fournisseur</th>
                    <th className="py-3.5 px-4">Coût</th>
                    <th className="py-3.5 px-4">Quota</th>
                    <th className="py-3.5 px-4">Couverture & Limites</th>
                    <th className="py-3.5 px-4">État</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-sky-200/10">
                  {dataStatus.providers.map((prov) => (
                    <tr key={prov.id}>
                      <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white">{prov.name}</td>
                      <td className="py-3.5 px-4 text-slate-700 dark:text-slate-100">{prov.cost}</td>
                      <td className="py-3.5 px-4 font-mono text-slate-700 dark:text-slate-100">{prov.quota}</td>
                      <td className="py-3.5 px-4 text-slate-900 dark:text-white">
                        <div>{prov.coverage}</div>
                        <div className="text-xs text-slate-600 dark:text-slate-200 mt-0.5">{prov.limitations}</div>
                      </td>
                      <td className="py-3.5 px-4 font-semibold">
                        <span className={prov.active ? 'text-emerald-700 dark:text-[#4ADE80]' : 'text-slate-500 dark:text-slate-300'}>
                          {prov.active ? 'Actif' : 'Non configuré'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-sky-200/12">
              <h2 className="typo-h3 text-[var(--text-primary)]">
                Historique des synchronisations
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[15px] border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#070C17] border-b border-slate-200 dark:border-sky-200/12 text-[13px] font-mono uppercase tracking-[0.06em] font-bold text-secondary-ink">
                    <th className="py-3.5 px-4">Début</th>
                    <th className="py-3.5 px-4">Déclencheur</th>
                    <th className="py-3.5 px-4">Statut</th>
                    <th className="py-3.5 px-3 text-right">Ligues</th>
                    <th className="py-3.5 px-3 text-right">Matchs</th>
                    <th className="py-3.5 px-3 text-right">Classements</th>
                    <th className="py-3.5 px-4 text-right">Erreurs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-sky-200/10">
                  {dataStatus.history.map((run) => (
                    <tr key={run.id}>
                      <td className="py-3 px-4 font-mono text-slate-900 dark:text-white">
                        {new Date(run.startedAt).toLocaleString('fr-FR')}
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-100">{run.triggerType}</td>
                      <td className="py-3 px-4">
                        <span
                          className={
                            run.status === 'success'
                              ? 'text-emerald-700 dark:text-[#4ADE80] font-semibold'
                              : run.status === 'partial'
                              ? 'text-amber-700 dark:text-[#FACC15] font-semibold'
                              : 'text-rose-700 dark:text-rose-300 font-semibold'
                          }
                        >
                          {run.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-700 dark:text-slate-100">{run.competitionsCount}</td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900 dark:text-white">{run.matchesUpserted}</td>
                      <td className="py-3 px-3 text-right font-mono text-slate-700 dark:text-slate-100">{run.standingsUpserted}</td>
                      <td className="py-3 px-4 text-right font-mono text-rose-700 dark:text-rose-300">{run.errorCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'predictions' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="typo-h3 text-[var(--text-primary)]">
                Pipeline de publication des pronostics & coupons IA
              </h2>
              <p className="typo-body mt-0.5">
                Les sélections terminées (Gagné/Perdu) sont immuables et ne peuvent jamais être modifiées rétroactivement.
              </p>
            </div>
            <button
              type="button"
              disabled={generatingPicks}
              onClick={handleGeneratePredictions}
              className="btn-3d btn-3d-emerald px-5 py-3 rounded-xl typo-btn disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              {generatingPicks ? 'Génération...' : 'Générer & évaluer les pronostics'}
            </button>
          </div>

          <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[15px] border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#070C17] border-b border-slate-200 dark:border-sky-200/12 text-[13px] font-mono uppercase tracking-[0.06em] font-bold text-secondary-ink">
                    <th className="py-3.5 px-4">Rencontre</th>
                    <th className="py-3.5 px-3">Niveau</th>
                    <th className="py-3.5 px-3">Sélection</th>
                    <th className="py-3.5 px-3 text-right">Prob.</th>
                    <th className="py-3.5 px-3">Statut</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-sky-200/10">
                  {predictions.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{p.matchLabel}</div>
                        <div className="text-xs text-sky-700 dark:text-sky-200">{p.competitionName}</div>
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold">
                        <span className={p.tier === 'vip' ? 'text-amber-700 dark:text-[#FACC15]' : 'text-emerald-700 dark:text-[#4ADE80]'}>
                          {p.tier.toUpperCase()}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-800 dark:text-white">
                        {p.market} : {p.selection}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-emerald-700 dark:text-[#4ADE80]">
                        {p.probability.toFixed(1)}%
                      </td>
                      <td className="py-3 px-3 font-medium">
                        <span
                          className={
                            p.rawStatus === 'won'
                              ? 'text-emerald-700 dark:text-[#4ADE80]'
                              : p.rawStatus === 'lost'
                              ? 'text-rose-700 dark:text-rose-300'
                              : 'text-slate-900 dark:text-white'
                          }
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleUpdatePrediction(p.id, { isPublished: !p.isPublished })}
                          className="px-2.5 py-1.5 rounded bg-slate-100 dark:bg-[#0F1829] border border-slate-300 dark:border-sky-200/15 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-[#162238] cursor-pointer"
                        >
                          {p.isPublished ? 'Masquer' : 'Publier'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdatePrediction(p.id, { tier: p.tier === 'vip' ? 'free' : 'vip' })
                          }
                          className="px-2.5 py-1.5 rounded bg-slate-100 dark:bg-[#0F1829] border border-slate-300 dark:border-sky-200/15 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-[#162238] cursor-pointer"
                        >
                          {p.tier === 'vip' ? 'Passer Gratuit' : 'Passer VIP'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'subscriptions' && (
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-xl overflow-hidden">
          {subscriptions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-700 dark:text-white">
              Aucun abonnement enregistré pour le moment.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[15px] border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#070C17] border-b border-slate-200 dark:border-sky-200/12 text-[13px] font-mono uppercase tracking-[0.06em] font-bold text-secondary-ink">
                    <th className="py-3.5 px-4">Utilisateur</th>
                    <th className="py-3.5 px-3">Offre</th>
                    <th className="py-3.5 px-3">Statut</th>
                    <th className="py-3.5 px-3">Expiration</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-sky-200/10">
                  {subscriptions.map((sub) => (
                    <tr key={sub.id}>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{sub.userName || sub.userEmail}</div>
                        <div className="font-mono text-xs text-sky-700 dark:text-sky-200">{sub.userEmail}</div>
                      </td>
                      <td className="py-3 px-3 text-slate-800 dark:text-white">
                        <div className="font-semibold flex items-center gap-1.5">
                          {sub.isLifetime && <InfinityIcon className="w-4 h-4 text-accent-gold" />}
                          <span>{sub.planName}</span>
                        </div>
                        <div className="font-mono text-xs text-secondary-ink">
                          {formatXof(sub.priceXof)}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-sm">
                        <span
                          className={
                            sub.status === 'active'
                              ? 'text-emerald-700 dark:text-[#4ADE80]'
                              : sub.status === 'pending'
                              ? 'text-amber-700 dark:text-[#FACC15]'
                              : 'text-rose-700 dark:text-rose-300'
                          }
                        >
                          {sub.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-700 dark:text-slate-100">
                        {formatSubscriptionExpiry(sub.expiresAt, sub.isLifetime)}
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleManageSubscription(sub.id, 'activate_30d')}
                          className="px-2.5 py-1.5 rounded bg-[#16A34A] text-white text-xs font-semibold cursor-pointer"
                        >
                          +30j
                        </button>
                        <button
                          type="button"
                          onClick={() => handleManageSubscription(sub.id, 'activate_1y')}
                          className="px-2.5 py-1.5 rounded bg-sky-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          +1 an
                        </button>
                        <button
                          type="button"
                          onClick={() => handleManageSubscription(sub.id, 'activate_lifetime')}
                          className="px-2.5 py-1.5 rounded bg-[#D4AF37] text-[#07120D] text-xs font-bold cursor-pointer"
                        >
                          À vie
                        </button>
                        <button
                          type="button"
                          onClick={() => handleManageSubscription(sub.id, 'suspend')}
                          className="px-2.5 py-1.5 rounded bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-400/30 text-xs font-semibold cursor-pointer"
                        >
                          Suspendre
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'users' && (
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[15px] border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#070C17] border-b border-slate-200 dark:border-sky-200/12 text-[13px] font-mono uppercase tracking-[0.06em] font-bold text-secondary-ink">
                  <th className="py-3.5 px-4">Utilisateur</th>
                  <th className="py-3.5 px-4">Téléphone</th>
                  <th className="py-3.5 px-4">Rôles</th>
                  <th className="py-3.5 px-4">Abonnement</th>
                  <th className="py-3.5 px-4 text-right">Action rôle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-sky-200/10">
                {users.map((u) => {
                  const hasAdmin = u.roles.includes('admin');
                  return (
                    <tr key={u.id}>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{u.fullName || 'Sans nom'}</div>
                        <div className="font-mono text-xs text-sky-700 dark:text-sky-200">{u.email}</div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-sm text-slate-800 dark:text-white">{u.phone || '—'}</td>
                      <td className="py-3.5 px-4 font-mono text-sm font-semibold text-emerald-700 dark:text-[#4ADE80]">{u.roles.join(', ')}</td>
                      <td className="py-3.5 px-4 text-sm text-slate-800 dark:text-white">
                        {u.latestSubscription?.status || 'Aucun'}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleAdminRole(u.id, hasAdmin)}
                          className="px-3 py-1.5 rounded bg-slate-100 dark:bg-[#0F1829] border border-slate-300 dark:border-sky-200/15 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-[#162238] cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {hasAdmin ? 'Retirer Admin' : 'Promouvoir Admin'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'payments' && (
        <div className="space-y-5">
          {/* Filter bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'pending', label: `En attente (${pendingPaymentsCount})` },
                  { id: 'all', label: `Tous (${payments.length})` },
                  {
                    id: 'approved',
                    label: `Validés (${payments.filter((p) => p.status === 'approved').length})`,
                  },
                  {
                    id: 'rejected',
                    label: `Refusés (${payments.filter((p) => p.status === 'rejected').length})`,
                  },
                ] as { id: 'pending' | 'all' | 'approved' | 'rejected'; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPaymentFilter(f.id)}
                  className={`px-4 py-2 rounded-xl text-[14px] font-bold border transition-colors cursor-pointer ${
                    paymentFilter === f.id
                      ? 'bg-amber-100 dark:bg-[#D4AF37]/20 border-[#D4AF37] text-[var(--text-primary)]'
                      : 'bg-white dark:bg-[#0B1220] border-slate-200 dark:border-sky-200/15 text-secondary-ink hover:text-[var(--text-primary)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={loadAdminData}
              className="btn-3d btn-3d-navy px-4 py-2 rounded-xl text-[14px] font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Actualiser</span>
            </button>
          </div>

          {filteredPayments.length === 0 ? (
            <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 rounded-2xl p-10 text-center space-y-2">
              <Smartphone className="w-8 h-8 mx-auto text-secondary-ink opacity-70" />
              <div className="text-[16px] font-bold text-[var(--text-primary)]">
                {paymentFilter === 'pending'
                  ? 'Aucun dépôt MTN MoMo en attente de validation.'
                  : 'Aucune demande de paiement dans cette catégorie.'}
              </div>
              <p className="text-[14px] text-secondary-ink">
                Dès qu’un utilisateur soumet son dépôt et ses captures d’écran, sa carte apparaît ici.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              {filteredPayments.map((pay) => {
                const planDef = getVipPlanDefinition(pay.planCode);
                const planLabel = pay.planName || planDef.name;
                const isPending = pay.status === 'pending';
                const isApproved = pay.status === 'approved';
                const isBusy = reviewingId === pay.id;

                return (
                  <article
                    key={pay.id}
                    className={`bg-white dark:bg-[#0B1220] rounded-2xl p-5 sm:p-6 border shadow-sm dark:shadow-none flex flex-col gap-5 ${
                      isPending
                        ? 'border-amber-400 dark:border-[#D4AF37]/60'
                        : isApproved
                        ? 'border-emerald-300 dark:border-[#00FF85]/35'
                        : 'border-rose-300 dark:border-rose-400/35'
                    }`}
                  >
                    {/* Card Header */}
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-sky-200/10 pb-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`typo-badge rounded-md inline-flex items-center gap-1 ${
                              planDef.isLifetime
                                ? 'bg-amber-100 dark:bg-[#D4AF37]/20 text-accent-gold border border-amber-300 dark:border-[#D4AF37]/40'
                                : 'bg-emerald-100 dark:bg-[#00FF85]/15 text-neon-green border border-emerald-300 dark:border-[#00FF85]/35'
                            }`}
                          >
                            {planDef.isLifetime ? (
                              <InfinityIcon className="w-3.5 h-3.5" />
                            ) : (
                              <Crown className="w-3.5 h-3.5" />
                            )}
                            <span>{planLabel}</span>
                          </span>
                          <span
                            className={`typo-badge rounded-md ${
                              isApproved
                                ? 'bg-emerald-100 dark:bg-[#00FF85]/15 text-neon-green'
                                : pay.status === 'rejected'
                                ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                : 'bg-amber-100 dark:bg-[#D4AF37]/20 text-accent-gold'
                            }`}
                          >
                            {isApproved ? 'Validé' : pay.status === 'rejected' ? 'Refusé' : 'En attente'}
                          </span>
                        </div>
                        <h3 className="text-[19px] font-bold text-[var(--text-primary)]">
                          {pay.userName || 'Utilisateur KOVIX07'}
                        </h3>
                        <div className="font-mono text-[13px] text-secondary-ink">{pay.userEmail}</div>
                      </div>

                      <div className="text-right">
                        <div className="font-mono text-[24px] font-extrabold text-accent-gold tabular-nums leading-none">
                          {formatXof(pay.amountXof)}
                        </div>
                        <div className="text-[13px] text-secondary-ink mt-1">
                          {new Date(pay.createdAt).toLocaleString('fr-FR')}
                        </div>
                      </div>
                    </div>

                    {/* Deposit Metadata */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[14px]">
                      <div className="rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-sky-200/10 p-3 space-y-1">
                        <div className="text-[12px] uppercase tracking-[0.06em] font-bold text-secondary-ink">
                          Numéro MTN MoMo émetteur
                        </div>
                        <div className="font-mono text-[16px] font-bold text-[var(--text-primary)]">
                          {pay.senderPhone}
                        </div>
                      </div>

                      <div className="rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-sky-200/10 p-3 space-y-1">
                        <div className="text-[12px] uppercase tracking-[0.06em] font-bold text-secondary-ink">
                          Référence / ID de transaction
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[15px] font-bold text-[var(--text-primary)] break-all">
                            {pay.reference}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyReference(pay.id, pay.reference)}
                            className="p-1.5 rounded-lg bg-slate-200 dark:bg-sky-200/10 text-[var(--text-primary)] cursor-pointer shrink-0"
                            title="Copier la référence"
                          >
                            {copiedRefId === pay.id ? (
                              <Check className="w-4 h-4 text-neon-green" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    {pay.proofNote && (
                      <div className="rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-sky-200/10 px-4 py-3 text-[14px] text-[var(--text-primary)]">
                        <span className="font-bold text-secondary-ink mr-1.5">Note :</span>
                        {pay.proofNote}
                      </div>
                    )}

                    {/* Proof Screenshots */}
                    <div className="space-y-2">
                      <div className="text-[13px] font-bold uppercase tracking-[0.06em] text-secondary-ink">
                        Captures d’écran du dépôt ({pay.proofImagesCount ?? 0})
                      </div>
                      <PaymentProofGallery
                        paymentId={pay.id}
                        count={pay.proofImagesCount ?? 0}
                        reference={pay.reference}
                      />
                    </div>

                    {pay.status === 'rejected' && pay.rejectionReason && (
                      <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-400/25 px-4 py-2.5 text-[14px] text-rose-800 dark:text-rose-200">
                        <strong>Motif du refus :</strong> {pay.rejectionReason}
                      </div>
                    )}

                    {/* Admin Decision Buttons */}
                    {isPending ? (
                      <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-sky-200/10">
                        {rejectingId === pay.id ? (
                          <div className="space-y-2.5">
                            <input
                              type="text"
                              value={rejectReasonDraft}
                              onChange={(e) => setRejectReasonDraft(e.target.value)}
                              placeholder="Motif du refus (ex. Capture illisible ou dépôt introuvable)"
                              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#070C17] border border-rose-300 dark:border-rose-400/40 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                            />
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleReviewPayment(pay.id, 'rejected', rejectReasonDraft)
                                }
                                className="px-4 py-2.5 rounded-xl bg-rose-600 text-white text-[14px] font-bold cursor-pointer disabled:opacity-50"
                              >
                                Confirmer le refus
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectingId(null);
                                  setRejectReasonDraft('');
                                }}
                                className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-[#0F1829] text-[var(--text-primary)] text-[14px] font-semibold cursor-pointer"
                              >
                                Annuler
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleReviewPayment(pay.id, 'approved')}
                              className="btn-3d btn-3d-emerald flex-1 min-w-[180px] px-5 py-3 rounded-xl typo-btn inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-5 h-5" />
                              <span>
                                Valider & Activer{' '}
                                {planDef.isLifetime
                                  ? 'À vie'
                                  : planDef.code === 'yearly'
                                  ? '1 an'
                                  : '30 jours'}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setRejectingId(pay.id);
                                setRejectReasonDraft('');
                              }}
                              className="px-5 py-3 rounded-xl bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-400/35 text-[15px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="w-5 h-5" />
                              <span>Refuser</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="pt-2 border-t border-slate-200 dark:border-sky-200/10 text-[13px] text-secondary-ink flex flex-wrap items-center justify-between gap-2">
                        <span>
                          Demande #{pay.id} traitée
                          {pay.reviewedAt
                            ? ` le ${new Date(pay.reviewedAt).toLocaleString('fr-FR')}`
                            : ''}
                        </span>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-xl overflow-hidden">
          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-700 dark:text-white">Aucune entrée dans le journal d’audit.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[15px] border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#070C17] border-b border-slate-200 dark:border-sky-200/12 text-[13px] font-mono uppercase tracking-[0.06em] font-bold text-secondary-ink">
                    <th className="py-3.5 px-4">Date</th>
                    <th className="py-3.5 px-4">Acteur</th>
                    <th className="py-3.5 px-4">Action</th>
                    <th className="py-3.5 px-4">Cible</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-sky-200/10">
                  {auditLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-100">
                        {new Date(l.createdAt).toLocaleString('fr-FR')}
                      </td>
                      <td className="py-3 px-4 text-slate-900 dark:text-white">{l.actorEmail}</td>
                      <td className="py-3 px-4 font-mono font-semibold text-emerald-700 dark:text-[#4ADE80]">{l.action}</td>
                      <td className="py-3 px-4 font-mono text-sky-700 dark:text-sky-200">
                        {l.targetEntity} #{l.targetId}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="space-y-6 max-w-3xl">
          <form
            onSubmit={handleSaveSettings}
            className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-xl p-6 space-y-5"
          >
            <h2 className="typo-h3 text-[var(--text-primary)]">
              Paramètres commerciaux & publication (PostgreSQL)
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-900 dark:text-white">
                  Numéro bénéficiaire MTN MoMo Bénin
                </label>
                <input
                  type="text"
                  value={settings.momo_beneficiary_phone}
                  onChange={(e) => setSettings({ ...settings, momo_beneficiary_phone: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[15px] text-slate-900 dark:text-white font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-900 dark:text-white">
                  Nom du bénéficiaire
                </label>
                <input
                  type="text"
                  value={settings.momo_beneficiary_name}
                  onChange={(e) => setSettings({ ...settings, momo_beneficiary_name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[15px] text-slate-900 dark:text-white"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-900 dark:text-white">
                  Code USSD MTN MoMo Bénin
                </label>
                <input
                  type="text"
                  value={settings.momo_ussd_code}
                  onChange={(e) => setSettings({ ...settings, momo_ussd_code: e.target.value })}
                  placeholder="*880#"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[15px] text-slate-900 dark:text-white font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-900 dark:text-white">
                  Durée VIP Mensuel (jours)
                </label>
                <input
                  type="number"
                  value={settings.vip_duration_days}
                  onChange={(e) =>
                    setSettings({ ...settings, vip_duration_days: Number(e.target.value) || 30 })
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[15px] text-slate-900 dark:text-white font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-900 dark:text-white">
                  Tarif VIP Mensuel (FCFA)
                </label>
                <input
                  type="number"
                  value={settings.vip_monthly_price_xof}
                  onChange={(e) =>
                    setSettings({ ...settings, vip_monthly_price_xof: Number(e.target.value) || 5000 })
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[15px] text-slate-900 dark:text-white font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-900 dark:text-white">
                  Tarif VIP Annuel (FCFA)
                </label>
                <input
                  type="number"
                  value={settings.vip_yearly_price_xof}
                  onChange={(e) =>
                    setSettings({ ...settings, vip_yearly_price_xof: Number(e.target.value) || 30000 })
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[15px] text-slate-900 dark:text-white font-mono"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-sm font-semibold text-slate-900 dark:text-white">
                  Tarif VIP À Vie (FCFA)
                </label>
                <input
                  type="number"
                  value={settings.vip_lifetime_price_xof}
                  onChange={(e) =>
                    setSettings({ ...settings, vip_lifetime_price_xof: Number(e.target.value) || 100000 })
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[15px] text-slate-900 dark:text-white font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-900 dark:text-white">
                  Quota pronostics gratuits / cycle
                </label>
                <input
                  type="number"
                  value={settings.free_daily_picks_limit}
                  onChange={(e) =>
                    setSettings({ ...settings, free_daily_picks_limit: Number(e.target.value) || 4 })
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[15px] text-slate-900 dark:text-white font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-900 dark:text-white">
                  Quota pronostics VIP / cycle
                </label>
                <input
                  type="number"
                  value={settings.vip_daily_picks_limit}
                  onChange={(e) =>
                    setSettings({ ...settings, vip_daily_picks_limit: Number(e.target.value) || 8 })
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[15px] text-slate-900 dark:text-white font-mono"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="btn-3d btn-3d-emerald px-6 py-3.5 rounded-xl typo-btn disabled:opacity-50 cursor-pointer"
            >
              {savingSettings ? 'Enregistrement...' : 'Enregistrer les paramètres'}
            </button>
          </form>

          {/* Last option in Admin Paramètres: Appearance (Mode sombre / Mode clair) */}
          <ThemeAppearanceControl />
        </div>
      )}
    </div>
  );
};
