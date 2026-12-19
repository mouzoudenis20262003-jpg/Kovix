import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Eye,
  EyeOff,
  ImagePlus,
  Infinity as InfinityIcon,
  Loader2,
  Lock,
  LogOut,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { authFetch } from '../lib/firebase';
import { PageId } from '../types/kovix';
import { ThemeAppearanceControl } from '../components/ThemeAppearanceControl';
import { PaymentProofGallery } from '../components/PaymentProofGallery';
import {
  formatSubscriptionExpiry,
  formatXof,
  getPlanPriceFromSettings,
  getVipPlanDefinition,
  VIP_PLANS,
  type VipPlanCode,
} from '../lib/vipPlans';

interface AccountProps {
  onNavigate: (page: PageId) => void;
}

interface UserPaymentRecord {
  id: number;
  planCode?: string;
  planName?: string | null;
  amountXof: number;
  senderPhone: string;
  reference: string;
  proofNote?: string;
  proofImagesCount?: number;
  rejectionReason?: string;
  isLifetime?: boolean | null;
  status: string;
  createdAt: string;
}

interface DraftProofImage {
  id: string;
  name: string;
  dataUrl: string;
  sizeBytes: number;
}

interface PublicVipSettings {
  momo_beneficiary_phone: string;
  momo_beneficiary_name: string;
  momo_ussd_code: string;
  vip_monthly_price_xof: number;
  vip_yearly_price_xof: number;
  vip_lifetime_price_xof: number;
  vip_duration_days: number;
}

const DEFAULT_PUBLIC_SETTINGS: PublicVipSettings = {
  momo_beneficiary_phone: '+2290159864362',
  momo_beneficiary_name: 'Roukayatou',
  momo_ussd_code: '*880#',
  vip_monthly_price_xof: 5000,
  vip_yearly_price_xof: 30000,
  vip_lifetime_price_xof: 100000,
  vip_duration_days: 30,
};

const MAX_UPLOAD_IMAGES = 3;
const MAX_PROOF_BYTES = 480 * 1024;

async function compressProofImage(file: File): Promise<DraftProofImage> {
  if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
    throw new Error('Format non pris en charge. Utilisez une capture JPG, PNG ou WEBP.');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Image trop lourde (maximum 12 Mo avant optimisation).');
  }

  const dataUrlRaw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Impossible de lire le fichier sélectionné.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Le fichier image semble corrompu.'));
    el.src = dataUrlRaw;
  });

  const maxDim = 1280;
  let targetW = img.naturalWidth || img.width;
  let targetH = img.naturalHeight || img.height;
  if (targetW > maxDim || targetH > maxDim) {
    const ratio = Math.min(maxDim / targetW, maxDim / targetH);
    targetW = Math.max(1, Math.round(targetW * ratio));
    targetH = Math.max(1, Math.round(targetH * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Optimisation d’image indisponible sur ce navigateur.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  let quality = 0.8;
  let compressed = canvas.toDataURL('image/jpeg', quality);
  let byteLen = Math.round(((compressed.split(',')[1] || '').length * 3) / 4);

  while (byteLen > MAX_PROOF_BYTES && quality > 0.45) {
    quality -= 0.1;
    compressed = canvas.toDataURL('image/jpeg', quality);
    byteLen = Math.round(((compressed.split(',')[1] || '').length * 3) / 4);
  }

  if (byteLen > MAX_PROOF_BYTES) {
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = Math.max(1, Math.round(targetW * 0.72));
    smallCanvas.height = Math.max(1, Math.round(targetH * 0.72));
    const sCtx = smallCanvas.getContext('2d');
    if (sCtx) {
      sCtx.fillStyle = '#FFFFFF';
      sCtx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
      sCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
      compressed = smallCanvas.toDataURL('image/jpeg', 0.7);
      byteLen = Math.round(((compressed.split(',')[1] || '').length * 3) / 4);
    }
  }

  if (byteLen > 500 * 1024) {
    throw new Error('Cette capture reste trop volumineuse. Essayez de la recadrer.');
  }

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: file.name || 'capture-momo.jpg',
    dataUrl: compressed,
    sizeBytes: byteLen,
  };
}

export const ProfilePage: React.FC<AccountProps> = ({ onNavigate }) => {
  const { firebaseUser, session, loading, error: sessionError, refreshSession, logout } = useAuth();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [country, setCountry] = useState('Bénin');
  const [saving, setSaving] = useState(false);
  const [retryingSync, setRetryingSync] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [bootstrapSecret, setBootstrapSecret] = useState('');
  const [bootstrapStatus, setBootstrapStatus] = useState<string | null>(null);
  const [myPayments, setMyPayments] = useState<UserPaymentRecord[]>([]);

  useEffect(() => {
    if (session?.profile) {
      setFullName(session.profile.fullName || '');
      setPhone(session.profile.phone || '');
      setCountry(session.profile.country || 'Bénin');
    }
  }, [session]);

  useEffect(() => {
    if (!firebaseUser || !session) {
      setMyPayments([]);
      return;
    }
    authFetch('/api/profile/payments')
      .then((r) => (r.ok ? r.json() : { payments: [] }))
      .then((d) => setMyPayments(d.payments || []))
      .catch(() => setMyPayments([]));
  }, [firebaseUser, session]);

  if (loading) {
    return (
      <div className="max-w-4xl py-10 text-base text-slate-900 dark:text-white">
        Chargement de votre session sécurisée...
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="max-w-xl mx-auto py-8">
        <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-xl p-6 sm:p-8 space-y-4">
          <div className="inline-flex items-center gap-2 rounded-lg bg-amber-100 dark:bg-amber-400/15 text-amber-800 dark:text-[#D4AF37] typo-badge">
            <Lock className="w-4 h-4" />
            <span>Route privée protégée</span>
          </div>
          <h1 className="typo-h2 text-heading-gradient">Connexion requise</h1>
          <p className="typo-body">
            Connectez-vous pour consulter et modifier votre profil enregistré dans PostgreSQL.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="btn-3d btn-3d-emerald px-6 py-3 rounded-xl typo-btn cursor-pointer whitespace-nowrap shrink-0"
            >
              Se connecter
            </button>
            <button
              type="button"
              onClick={() => onNavigate('register')}
              className="btn-3d btn-3d-navy px-6 py-3 rounded-xl typo-btn cursor-pointer whitespace-nowrap shrink-0"
            >
              Créer un compte
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="max-w-xl mx-auto py-8">
        <div className="bg-white dark:bg-[#0B1220] border border-amber-300 dark:border-amber-400/25 shadow-sm dark:shadow-none rounded-xl p-6 sm:p-8 space-y-4">
          <div className="inline-flex items-center gap-2 rounded-lg bg-amber-100 dark:bg-amber-400/15 text-amber-800 dark:text-[#D4AF37] typo-badge">
            <AlertCircle className="w-4 h-4" />
            <span>Synchronisation du profil</span>
          </div>
          <h1 className="typo-h2 text-heading-gradient">
            Finalisation de votre session
          </h1>
          <p className="typo-body">
            {sessionError ||
              'Votre compte est bien authentifié, mais le chargement de votre profil serveur a pris trop de temps.'}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              disabled={retryingSync}
              onClick={async () => {
                setRetryingSync(true);
                await refreshSession();
                setRetryingSync(false);
              }}
              className="btn-3d btn-3d-emerald px-6 py-3 rounded-xl typo-btn cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {retryingSync ? 'Synchronisation...' : 'Réessayer la synchronisation'}
            </button>
            <button
              type="button"
              onClick={async () => {
                await logout();
                onNavigate('login');
              }}
              className="btn-3d btn-3d-navy px-6 py-3 rounded-xl typo-btn cursor-pointer whitespace-nowrap shrink-0"
            >
              Se déconnecter
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    try {
      const res = await authFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName, phone, country }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.error || 'Échec de mise à jour.');
      }
      await refreshSession();
      setSaveMessage('Profil enregistré dans PostgreSQL.');
    } catch (err: unknown) {
      setSaveMessage(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBootstrapStatus(null);
    try {
      const res = await authFetch('/api/auth/bootstrap-admin', {
        method: 'POST',
        body: JSON.stringify({ secret: bootstrapSecret }),
      });
      const body = await res.json();
      setBootstrapStatus(body.message || body.error);
      if (res.ok) {
        await refreshSession();
      }
    } catch (err: unknown) {
      setBootstrapStatus(err instanceof Error ? err.message : 'Erreur serveur.');
    }
  };

  return (
    <div className="space-y-6 md:space-y-10 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="typo-h2 text-heading-gradient">
            Profil utilisateur
          </h1>
          <p className="typo-body mt-2">
            Compte vérifié et persisté dans PostgreSQL.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start">
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="btn-3d btn-3d-navy inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-[15px] font-bold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Settings className="w-[18px] h-[18px] text-neon-green" />
            <span>Paramètres</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              await logout();
              onNavigate('home');
            }}
            className="btn-3d btn-3d-navy inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-[15px] font-bold cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-[18px] h-[18px]" />
            <span>Se déconnecter</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <form
          onSubmit={handleSaveProfile}
          className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-xl p-6 space-y-4"
        >
          <h2 className="typo-h3 text-[var(--text-primary)]">Informations du compte</h2>

          <div className="space-y-1 text-[15px]">
            <div className="text-secondary-ink font-semibold">Adresse e-mail (vérifiée)</div>
            <div className="typo-table-num text-[var(--text-primary)] py-1">{session.profile.email}</div>
          </div>

          <div className="space-y-1 text-[15px]">
            <div className="text-secondary-ink font-semibold">Rôles attribués (lecture seule)</div>
            <div className="typo-table-num font-bold text-neon-green py-1">{session.roles.join(', ')}</div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-name" className="text-[15px] font-bold text-[var(--text-primary)]">
              Nom complet
            </label>
            <input
              id="prof-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[16px] font-medium text-[var(--text-primary)] focus:outline-none focus:border-[#00A859] dark:focus:border-[#00FF85]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-phone" className="text-[15px] font-bold text-[var(--text-primary)]">
              Téléphone
            </label>
            <input
              id="prof-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+229 97 XX XX XX"
              className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[16px] font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#00A859] dark:focus:border-[#00FF85]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-country" className="text-[15px] font-bold text-[var(--text-primary)]">
              Pays
            </label>
            <input
              id="prof-country"
              type="text"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[16px] font-medium text-[var(--text-primary)] focus:outline-none focus:border-[#00A859] dark:focus:border-[#00FF85]"
            />
          </div>

          {saveMessage && (
            <div className="text-[15px] font-bold text-neon-green">{saveMessage}</div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="btn-3d btn-3d-emerald w-full py-3.5 px-5 rounded-xl typo-btn disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Enregistrement...' : 'Mettre à jour mon profil'}
          </button>
        </form>

        <div className="space-y-6">
          <div className="bg-white dark:bg-[#0B1220] border border-amber-300 dark:border-[#D4AF37]/40 shadow-sm dark:shadow-none rounded-xl p-6 space-y-4">
            <div className="inline-flex items-center gap-2 rounded-lg bg-amber-100 dark:bg-[#D4AF37]/15 text-accent-gold typo-badge">
              <Crown className="w-4 h-4" />
              <span>État de l’abonnement VIP</span>
            </div>
            <div className="typo-h3 text-[var(--text-primary)]">
              {session.isVip
                ? session.activeSubscription?.planName || 'Abonnement VIP Actif'
                : 'Accès Gratuit'}
            </div>
            <p className="typo-body">
              {session.isVip
                ? formatSubscriptionExpiry(
                    session.activeSubscription?.expiresAt,
                    session.activeSubscription?.isLifetime
                  )
                : 'La création d’un compte ne donne pas accès aux analyses VIP. Choisissez une formule (Mensuel, Annuel ou À vie) et soumettez votre dépôt MTN MoMo avec capture d’écran.'}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('vip-subscription')}
              className="btn-3d btn-3d-gold w-full py-3.5 px-5 rounded-xl typo-btn cursor-pointer"
            >
              Gérer ou demander l’abonnement VIP
            </button>
          </div>

          {/* Secure One-Time Initial Admin Setup (only visible when 0 admins exist in PostgreSQL) */}
          {session.canClaimFirstAdmin && (
            <form
              onSubmit={handleBootstrapAdmin}
              className="bg-white dark:bg-[#0B1220] border border-emerald-400 dark:border-[#22C55E]/40 shadow-sm dark:shadow-none rounded-xl p-5 space-y-3"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-700 dark:text-[#4ADE80]">
                <ShieldCheck className="w-4 h-4" />
                <span>Initialisation du premier administrateur</span>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-100 leading-relaxed">
                Aucun administrateur n’est encore enregistré dans la base PostgreSQL. Cette opération unique vous permet d’attribuer le rôle initial (verrouillée automatiquement dès qu’un administrateur existe).
              </p>
              <input
                type="password"
                value={bootstrapSecret}
                onChange={(e) => setBootstrapSecret(e.target.value)}
                placeholder="Secret serveur (si configuré dans ADMIN_BOOTSTRAP_SECRET)"
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-300"
              />
              {bootstrapStatus && <div className="text-sm text-slate-900 dark:text-white">{bootstrapStatus}</div>}
              <button
                type="submit"
                className="w-full py-2.5 px-3 rounded-lg bg-[#16A34A] text-white text-sm font-semibold hover:bg-[#15803D] cursor-pointer"
              >
                Attribuer le rôle Administrateur initial
              </button>
            </form>
          )}
        </div>
      </div>

      {/* User's Own Payment History */}
      <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-xl p-6 space-y-4">
        <h2 className="typo-h3 text-[var(--text-primary)]">Mes demandes de paiement MTN MoMo</h2>
        {myPayments.length === 0 ? (
          <p className="typo-body">Aucune demande de paiement enregistrée sur votre compte.</p>
        ) : (
          <div className="space-y-4">
            {myPayments.map((p) => {
              const planLabel = p.planName || getVipPlanDefinition(p.planCode).name;
              return (
                <div
                  key={p.id}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-sky-200/12 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="typo-badge rounded-md bg-amber-100 dark:bg-[#D4AF37]/15 text-accent-gold">
                          {planLabel}
                        </span>
                        <span className="typo-table-num text-[var(--text-primary)] font-bold">
                          {p.reference}
                        </span>
                      </div>
                      <div className="text-[14px] text-secondary-ink font-mono">
                        {p.senderPhone} · {new Date(p.createdAt).toLocaleString('fr-FR')}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="typo-table-num font-bold text-[var(--text-primary)]">
                        {formatXof(p.amountXof)}
                      </span>
                      <span
                        className={`typo-badge rounded-md ${
                          p.status === 'approved'
                            ? 'bg-emerald-100 dark:bg-[#00FF85]/15 text-neon-green'
                            : p.status === 'rejected'
                            ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                            : 'bg-amber-100 dark:bg-[#D4AF37]/15 text-accent-gold'
                        }`}
                      >
                        {p.status === 'approved'
                          ? 'Validé'
                          : p.status === 'rejected'
                          ? 'Refusé'
                          : 'En attente'}
                      </span>
                    </div>
                  </div>
                  {p.status === 'rejected' && p.rejectionReason && (
                    <div className="text-[14px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-400/25 rounded-lg px-3 py-2">
                      Motif : {p.rejectionReason}
                    </div>
                  )}
                  {(p.proofImagesCount ?? 0) > 0 && (
                    <PaymentProofGallery
                      paymentId={p.id}
                      count={p.proofImagesCount ?? 0}
                      reference={p.reference}
                      compact
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Appearance & Dark/Light Mode as the last option */}
      <ThemeAppearanceControl />
    </div>
  );
};

const GoogleMark: React.FC = () => (
  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

function getFriendlyAuthError(err: unknown, mode: 'login' | 'register' | 'reset' | 'google'): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';
  const msg = err instanceof Error ? err.message : '';
  const combined = `${code} ${msg}`.toLowerCase();

  if (
    combined.includes('operation-not-allowed') ||
    combined.includes('password_login_disabled') ||
    combined.includes('password-login-disabled')
  ) {
    if (mode === 'register') {
      return 'L’inscription par e-mail/mot de passe n’est pas encore activée dans Firebase Console (Authentication → Sign-in method → E-mail/Mot de passe). Utilisez le bouton Google ci-dessus, déjà opérationnel.';
    }
    return 'La connexion par e-mail/mot de passe n’est pas encore activée dans Firebase Console (Authentication → Sign-in method → E-mail/Mot de passe). Utilisez le bouton Google ci-dessus, déjà opérationnel.';
  }

  if (combined.includes('popup-closed-by-user') || combined.includes('cancelled-popup-request')) {
    return 'La fenêtre de connexion Google a été fermée avant la fin. Cliquez à nouveau sur « Continuer avec Google » pour réessayer.';
  }
  if (combined.includes('popup-blocked')) {
    return 'Votre navigateur a bloqué la fenêtre Google. Autorisez les pop-ups pour ce site puis réessayez.';
  }
  if (combined.includes('unauthorized-domain')) {
    return 'Ce domaine n’est pas encore autorisé pour la connexion Google dans Firebase Console (Authentication → Settings → Authorized domains).';
  }
  if (combined.includes('account-exists-with-different-credential')) {
    return 'Un compte existe déjà avec cette adresse e-mail via une autre méthode de connexion.';
  }
  if (combined.includes('email-already-in-use')) {
    return 'Un compte existe déjà avec cette adresse e-mail. Essayez de vous connecter.';
  }
  if (combined.includes('weak-password')) {
    return 'Le mot de passe est trop faible. Utilisez au moins 8 caractères.';
  }
  if (combined.includes('invalid-email')) {
    return 'L’adresse e-mail saisie est invalide.';
  }
  if (
    combined.includes('invalid-credential') ||
    combined.includes('user-not-found') ||
    combined.includes('wrong-password')
  ) {
    return 'Adresse e-mail ou mot de passe incorrect.';
  }
  if (combined.includes('user-disabled')) {
    return 'Ce compte a été désactivé. Contactez l’administrateur.';
  }
  if (combined.includes('too-many-requests')) {
    return 'Trop de tentatives récentes. Patientez quelques minutes avant de réessayer.';
  }
  if (combined.includes('network-request-failed')) {
    return 'Erreur réseau. Vérifiez votre connexion internet et réessayez.';
  }

  if (mode === 'google') return 'Échec de la connexion Google. Veuillez réessayer.';
  if (mode === 'register') return 'Impossible de créer le compte pour le moment. Vérifiez vos informations.';
  if (mode === 'reset') return 'Impossible d’envoyer l’e-mail de réinitialisation pour le moment.';
  return 'Identifiants invalides ou connexion impossible.';
}

export const LoginPage: React.FC<AccountProps> = ({ onNavigate }) => {
  const { firebaseUser, session, loginWithGoogle, loginWithEmail, logout } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyMode, setBusyMode] = useState<'google' | 'email' | null>(null);

  if (firebaseUser) {
    return (
      <div className="max-w-md mx-auto py-6">
        <div className="bg-white dark:bg-[#0B1220] border border-emerald-300 dark:border-[#00FF85]/30 shadow-sm dark:shadow-none rounded-xl p-6 sm:p-8 space-y-5">
          <div className="inline-flex items-center gap-2 rounded-lg bg-emerald-100 dark:bg-[#00FF85]/15 text-neon-green typo-badge">
            <CheckCircle2 className="w-4 h-4" />
            <span>Session active</span>
          </div>
          <h1 className="typo-h2 text-heading-gradient">Déjà connecté</h1>
          <p className="typo-body">
            Vous êtes connecté en tant que{' '}
            <strong className="text-[var(--text-primary)]">{session?.profile.email || firebaseUser.email}</strong>.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="btn-3d btn-3d-emerald flex-1 py-3.5 px-5 rounded-xl typo-btn cursor-pointer"
            >
              Mon compte
            </button>
            <button
              type="button"
              onClick={async () => {
                await logout();
              }}
              className="btn-3d btn-3d-navy py-3.5 px-5 rounded-xl typo-btn cursor-pointer"
            >
              Se déconnecter
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleGoogle = async () => {
    setBusyMode('google');
    setErrorMsg(null);
    try {
      await loginWithGoogle();
      onNavigate('profile');
    } catch (err: unknown) {
      setErrorMsg(getFriendlyAuthError(err, 'google'));
    } finally {
      setBusyMode(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyMode('email');
    setErrorMsg(null);
    try {
      await loginWithEmail(email.trim(), password);
      onNavigate('profile');
    } catch (err: unknown) {
      setErrorMsg(getFriendlyAuthError(err, 'login'));
    } finally {
      setBusyMode(null);
    }
  };

  const isBusy = busyMode !== null;

  return (
    <div className="max-w-md mx-auto py-6">
      <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-xl p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="typo-h2 text-heading-gradient">Connexion</h1>
          <p className="typo-body">Authentification sécurisée KOVIX07</p>
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={handleGoogle}
          className="btn-3d btn-3d-navy w-full py-3.5 px-5 rounded-xl typo-btn inline-flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60"
        >
          {busyMode === 'google' ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Ouverture de Google...</span>
            </>
          ) : (
            <>
              <GoogleMark />
              <span>Continuer avec Google</span>
            </>
          )}
        </button>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-slate-200 dark:border-sky-200/12" />
          <span className="shrink mx-3 text-[13px] font-semibold uppercase tracking-[0.06em] text-secondary-ink">ou par e-mail</span>
          <div className="flex-grow border-t border-slate-200 dark:border-sky-200/12" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="text-[15px] font-bold text-[var(--text-primary)]">
              Adresse e-mail
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vous@exemple.bj"
              className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#00A859] dark:focus:border-[#00FF85]"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="login-password" className="text-[15px] font-bold text-[var(--text-primary)]">
                Mot de passe
              </label>
              <button
                type="button"
                onClick={() => onNavigate('forgot-password')}
                className="text-[14px] font-bold text-neon-green hover:underline cursor-pointer"
              >
                Mot de passe oublié ?
              </button>
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-4 pr-12 py-3 rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#00A859] dark:focus:border-[#00FF85]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-secondary-ink hover:text-[var(--text-primary)] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-400/35 text-[15px] text-rose-800 dark:text-rose-100 flex items-start gap-2.5 leading-snug">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-300" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isBusy}
            className="btn-3d btn-3d-emerald w-full py-3.5 px-5 rounded-xl typo-btn inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {busyMode === 'email' ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Connexion en cours...</span>
              </>
            ) : (
              <span>Se connecter</span>
            )}
          </button>
        </form>

        <div className="pt-4 border-t border-slate-200 dark:border-sky-200/10 text-[15px] text-secondary-ink text-center">
          Pas encore de compte ?{' '}
          <button
            type="button"
            onClick={() => onNavigate('register')}
            className="text-neon-green font-bold hover:underline cursor-pointer"
          >
            Créer un compte
          </button>
        </div>
      </div>
    </div>
  );
};

export const RegisterPage: React.FC<AccountProps> = ({ onNavigate }) => {
  const { firebaseUser, session, loginWithGoogle, registerAccount, logout } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyMode, setBusyMode] = useState<'google' | 'email' | null>(null);

  if (firebaseUser) {
    return (
      <div className="max-w-md mx-auto py-6">
        <div className="bg-white dark:bg-[#0B1220] border border-emerald-300 dark:border-[#00FF85]/30 shadow-sm dark:shadow-none rounded-xl p-6 sm:p-8 space-y-5">
          <div className="inline-flex items-center gap-2 rounded-lg bg-emerald-100 dark:bg-[#00FF85]/15 text-neon-green typo-badge">
            <CheckCircle2 className="w-4 h-4" />
            <span>Session active</span>
          </div>
          <h1 className="typo-h2 text-heading-gradient">Compte déjà connecté</h1>
          <p className="typo-body">
            Vous êtes connecté avec{' '}
            <strong className="text-[var(--text-primary)]">{session?.profile.email || firebaseUser.email}</strong>.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="btn-3d btn-3d-emerald flex-1 py-3.5 px-5 rounded-xl typo-btn cursor-pointer"
            >
              Mon compte
            </button>
            <button
              type="button"
              onClick={async () => {
                await logout();
              }}
              className="btn-3d btn-3d-navy py-3.5 px-5 rounded-xl typo-btn cursor-pointer"
            >
              Se déconnecter
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleGoogle = async () => {
    setBusyMode('google');
    setErrorMsg(null);
    try {
      await loginWithGoogle();
      onNavigate('profile');
    } catch (err: unknown) {
      setErrorMsg(getFriendlyAuthError(err, 'google'));
    } finally {
      setBusyMode(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyMode('email');
    setErrorMsg(null);
    try {
      await registerAccount(email.trim(), password, name.trim(), phone.trim());
      onNavigate('profile');
    } catch (err: unknown) {
      setErrorMsg(getFriendlyAuthError(err, 'register'));
    } finally {
      setBusyMode(null);
    }
  };

  const isBusy = busyMode !== null;

  return (
    <div className="max-w-md mx-auto py-6">
      <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-xl p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="typo-h2 text-heading-gradient">Inscription</h1>
          <p className="typo-body">
            Créez votre compte KOVIX07 enregistré dans PostgreSQL.
          </p>
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={handleGoogle}
          className="btn-3d btn-3d-navy w-full py-3.5 px-5 rounded-xl typo-btn inline-flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60"
        >
          {busyMode === 'google' ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Ouverture de Google...</span>
            </>
          ) : (
            <>
              <GoogleMark />
              <span>S’inscrire avec Google</span>
            </>
          )}
        </button>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-slate-200 dark:border-sky-200/12" />
          <span className="shrink mx-3 text-[13px] font-semibold uppercase tracking-[0.06em] text-secondary-ink">ou par e-mail</span>
          <div className="flex-grow border-t border-slate-200 dark:border-sky-200/12" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="reg-name" className="text-[15px] font-bold text-[var(--text-primary)]">Nom complet</label>
            <input
              id="reg-name"
              type="text"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex. Koffi Mensah"
              className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#00A859] dark:focus:border-[#00FF85]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-email" className="text-[15px] font-bold text-[var(--text-primary)]">Adresse e-mail</label>
            <input
              id="reg-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vous@exemple.bj"
              className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#00A859] dark:focus:border-[#00FF85]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-phone" className="text-[15px] font-bold text-[var(--text-primary)]">Téléphone (Bénin / Afrique)</label>
            <input
              id="reg-phone"
              type="tel"
              autoComplete="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+229 97 00 00 00"
              className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#00A859] dark:focus:border-[#00FF85]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-pass" className="text-[15px] font-bold text-[var(--text-primary)]">Mot de passe</label>
            <div className="relative">
              <input
                id="reg-pass"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 caractères"
                className="w-full pl-4 pr-12 py-3 rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#00A859] dark:focus:border-[#00FF85]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-secondary-ink hover:text-[var(--text-primary)] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-400/35 text-[15px] text-rose-800 dark:text-rose-100 flex items-start gap-2.5 leading-snug">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-300" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isBusy}
            className="btn-3d btn-3d-emerald w-full py-3.5 px-5 rounded-xl typo-btn inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {busyMode === 'email' ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Création en cours...</span>
              </>
            ) : (
              <span>Créer mon compte</span>
            )}
          </button>
        </form>

        <div className="pt-4 border-t border-slate-200 dark:border-sky-200/10 text-[15px] text-secondary-ink text-center">
          Déjà inscrit ?{' '}
          <button
            type="button"
            onClick={() => onNavigate('login')}
            className="text-neon-green font-bold hover:underline cursor-pointer"
          >
            Se connecter
          </button>
        </div>
      </div>
    </div>
  );
};

export const ForgotPasswordPage: React.FC<AccountProps> = ({ onNavigate }) => {
  const { sendResetEmail } = useAuth();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setSent(false);
    try {
      await sendResetEmail(email.trim());
      setSent(true);
    } catch (err: unknown) {
      setErrorMsg(getFriendlyAuthError(err, 'reset'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-6">
      <div className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-xl p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="typo-h2 text-heading-gradient">Mot de passe oublié</h1>
          <p className="typo-body">
            Recevez un lien de réinitialisation sécurisé sur votre adresse e-mail.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="reset-email" className="text-[15px] font-bold text-[var(--text-primary)]">
              Adresse e-mail associée
            </label>
            <input
              id="reset-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vous@exemple.bj"
              className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#00A859] dark:focus:border-[#00FF85]"
            />
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-400/35 text-[15px] text-rose-800 dark:text-rose-100 flex items-start gap-2.5 leading-snug">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-300" />
              <span>{errorMsg}</span>
            </div>
          )}

          {sent && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-[#00FF85]/12 border border-emerald-300 dark:border-[#00FF85]/35 text-[15px] text-[var(--text-primary)] flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-neon-green shrink-0 mt-0.5" />
              <span>Si un compte correspond à cette adresse, un e-mail de réinitialisation a été envoyé.</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="btn-3d btn-3d-emerald w-full py-3.5 px-5 rounded-xl typo-btn inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {busy ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Envoi en cours...</span>
              </>
            ) : (
              <span>Envoyer les instructions</span>
            )}
          </button>
        </form>

        <div className="pt-4 border-t border-slate-200 dark:border-sky-200/10 text-[15px] text-center">
          <button
            type="button"
            onClick={() => onNavigate('login')}
            className="text-secondary-ink font-semibold hover:text-[var(--text-primary)] cursor-pointer"
          >
            Retour à la connexion
          </button>
        </div>
      </div>
    </div>
  );
};

export const VipSubscriptionPage: React.FC<AccountProps> = ({ onNavigate }) => {
  const { firebaseUser, session } = useAuth();
  const [selectedPlan, setSelectedPlan] = useState<VipPlanCode>('yearly');
  const [txRef, setTxRef] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [proofImages, setProofImages] = useState<DraftProofImage[]>([]);
  const [processingImages, setProcessingImages] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [myPayments, setMyPayments] = useState<UserPaymentRecord[]>([]);
  const [publicSettings, setPublicSettings] = useState<PublicVipSettings>(DEFAULT_PUBLIC_SETTINGS);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const formSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    fetch('/api/settings/public')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.settings) {
          setPublicSettings((prev) => ({ ...prev, ...d.settings }));
        }
      })
      .catch(() => {});
  }, []);

  const loadMyPayments = useCallback(async () => {
    if (!firebaseUser) {
      setMyPayments([]);
      return;
    }
    try {
      const res = await authFetch('/api/profile/payments');
      if (res.ok) {
        const d = await res.json();
        setMyPayments(d.payments || []);
      }
    } catch {
      // Ignore silent refresh error
    }
  }, [firebaseUser]);

  useEffect(() => {
    void loadMyPayments();
  }, [loadMyPayments]);

  const activePlanDef = getVipPlanDefinition(selectedPlan);
  const activePlanPrice = getPlanPriceFromSettings(selectedPlan, publicSettings);

  const handleSelectPlan = (code: VipPlanCode) => {
    setSelectedPlan(code);
    setFeedback(null);
    if (formSectionRef.current) {
      formSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText(publicSettings.momo_beneficiary_phone);
      setCopiedPhone(true);
      window.setTimeout(() => setCopiedPhone(false), 2000);
    } catch {
      setCopiedPhone(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remainingSlots = MAX_UPLOAD_IMAGES - proofImages.length;
    if (remainingSlots <= 0) {
      setFeedback({
        ok: false,
        text: `Maximum ${MAX_UPLOAD_IMAGES} captures d’écran autorisées par dépôt.`,
      });
      return;
    }

    setProcessingImages(true);
    setFeedback(null);
    try {
      const batch = files.slice(0, remainingSlots);
      const compressedList: DraftProofImage[] = [];
      for (const file of batch) {
        compressedList.push(await compressProofImage(file));
      }
      setProofImages((prev) => [...prev, ...compressedList].slice(0, MAX_UPLOAD_IMAGES));
      if (files.length > remainingSlots) {
        setFeedback({
          ok: false,
          text: `Seules les ${remainingSlots} première(s) capture(s) ont été ajoutées (max ${MAX_UPLOAD_IMAGES}).`,
        });
      }
    } catch (err: unknown) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Erreur lors du traitement de la capture.',
      });
    } finally {
      setProcessingImages(false);
    }
  };

  const handleRemoveImage = (id: string) => {
    setProofImages((prev) => prev.filter((item) => item.id !== id));
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      onNavigate('login');
      return;
    }
    if (proofImages.length === 0) {
      setFeedback({
        ok: false,
        text: 'Veuillez ajouter au moins une capture d’écran du dépôt MTN MoMo avant d’envoyer.',
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/subscriptions/payment-request', {
        method: 'POST',
        body: JSON.stringify({
          planCode: selectedPlan,
          senderPhone,
          reference: txRef,
          proofNote,
          proofImages: proofImages.map((img) => ({ dataUrl: img.dataUrl, name: img.name })),
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Échec de l’envoi.');
      }
      setFeedback({
        ok: true,
        text: `Demande envoyée pour ${activePlanDef.name} (${formatXof(activePlanPrice)}) avec ${proofImages.length} capture(s) ! L’administrateur va vérifier votre dépôt MTN MoMo et activer votre accès VIP.`,
      });
      setTxRef('');
      setProofNote('');
      setProofImages([]);
      await loadMyPayments();
    } catch (err: unknown) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Erreur lors de l’envoi.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 md:space-y-10 max-w-6xl">
      {/* Header */}
      <div className="space-y-3">
        <div className="inline-flex items-center gap-2 rounded-lg bg-amber-100 dark:bg-[#D4AF37]/15 text-accent-gold typo-badge">
          <Crown className="w-4 h-4" />
          <span>Abonnements VIP · Paiement MTN Mobile Money Bénin (FCFA)</span>
        </div>
        <h1 className="typo-h2 text-heading-gradient">
          Choisissez votre formule VIP KOVIX07
        </h1>
        <p className="typo-body max-w-3xl">
          Débloquez toutes les analyses IA, meilleurs pronostics, coupons VIP et marchés avancés. Effectuez votre dépôt MTN MoMo puis envoyez vos informations et <strong className="text-[var(--text-primary)]">captures d’écran de confirmation</strong> pour validation par l’administrateur.
        </p>
      </div>

      {/* Current Account VIP Status Banner */}
      {session?.isVip && (
        <div className="rounded-2xl border border-emerald-400/50 dark:border-[#00FF85]/40 bg-emerald-50/90 dark:bg-[#062418]/75 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-500/20 dark:bg-[#00FF85]/20 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6 text-neon-green" />
            </div>
            <div>
              <div className="text-[17px] font-bold text-[var(--text-primary)]">
                Votre accès {session.activeSubscription?.planName || 'VIP'} est actif
              </div>
              <div className="text-[15px] text-secondary-ink">
                {formatSubscriptionExpiry(
                  session.activeSubscription?.expiresAt,
                  session.activeSubscription?.isLifetime
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('vip-picks')}
            className="btn-3d btn-3d-emerald px-5 py-2.5 rounded-xl typo-btn cursor-pointer"
          >
            Voir les pronostics VIP
          </button>
        </div>
      )}

      {/* 3 VIP Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
        {VIP_PLANS.map((plan) => {
          const price = getPlanPriceFromSettings(plan.code, publicSettings);
          const isSelected = selectedPlan === plan.code;
          const isGold = plan.accent === 'gold';
          const isHighlight = plan.highlight;

          const borderClass = isSelected
            ? isGold
              ? 'border-2 border-[#D4AF37] ring-2 ring-[#D4AF37]/30'
              : 'border-2 border-[#00A859] dark:border-[#00FF85] ring-2 ring-[#00A859]/25 dark:ring-[#00FF85]/25'
            : isGold
            ? 'border border-amber-300 dark:border-[#D4AF37]/40'
            : isHighlight
            ? 'border border-emerald-400 dark:border-[#00FF85]/45'
            : 'border border-slate-200 dark:border-sky-200/15';

          return (
            <div
              key={plan.code}
              onClick={() => handleSelectPlan(plan.code)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleSelectPlan(plan.code);
                }
              }}
              className={`relative rounded-2xl p-6 flex flex-col justify-between gap-5 bg-white dark:bg-[#0B1220] shadow-sm dark:shadow-none transition-all cursor-pointer hover:-translate-y-0.5 ${borderClass}`}
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2 min-h-[28px]">
                  <span className="inline-flex items-center gap-1.5 text-[14px] font-bold uppercase tracking-[0.06em] text-secondary-ink">
                    {isGold ? (
                      <InfinityIcon className="w-4 h-4 text-accent-gold" />
                    ) : isHighlight ? (
                      <Sparkles className="w-4 h-4 text-neon-green" />
                    ) : (
                      <Crown className="w-4 h-4 text-neon-green" />
                    )}
                    <span>{plan.shortLabel}</span>
                  </span>
                  {plan.badge && (
                    <span
                      className={`typo-badge rounded-md whitespace-nowrap ${
                        isGold
                          ? 'bg-amber-100 dark:bg-[#D4AF37]/20 text-accent-gold border border-amber-300/70 dark:border-[#D4AF37]/40'
                          : 'bg-emerald-100 dark:bg-[#00FF85]/15 text-neon-green border border-emerald-300/70 dark:border-[#00FF85]/40'
                      }`}
                    >
                      {plan.badge}
                    </span>
                  )}
                </div>

                <div>
                  <h2 className="typo-h3 text-[var(--text-primary)]">{plan.name}</h2>
                  <div
                    className={`font-mono text-[32px] sm:text-[36px] font-extrabold mt-2 leading-none tabular-nums ${
                      isGold ? 'text-accent-gold' : 'text-neon-green'
                    }`}
                  >
                    {price.toLocaleString('fr-FR')}{' '}
                    <span className="text-[18px] font-bold">FCFA</span>
                  </div>
                  <div className="text-[15px] text-secondary-ink mt-1.5 font-medium">
                    {plan.code === 'monthly'
                      ? `/ ${publicSettings.vip_duration_days} jours`
                      : plan.periodLabel}
                  </div>
                </div>

                <p className="text-[15px] leading-relaxed text-secondary-ink">{plan.summary}</p>

                <ul className="space-y-2.5 text-[15px] text-[var(--text-primary)] border-t border-slate-200 dark:border-sky-200/10 pt-4">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 mt-1 ${
                          isGold ? 'text-accent-gold' : 'text-neon-green'
                        }`}
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelectPlan(plan.code);
                }}
                className={`w-full py-3 px-4 rounded-xl typo-btn cursor-pointer ${
                  isSelected
                    ? isGold
                      ? 'btn-3d btn-3d-gold'
                      : 'btn-3d btn-3d-emerald'
                    : 'btn-3d btn-3d-navy'
                }`}
              >
                {isSelected ? `Sélectionné : ${plan.shortLabel}` : `Choisir ${plan.shortLabel}`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Free Access Comparison Note */}
      <div className="rounded-xl border border-slate-200 dark:border-sky-200/12 bg-slate-50/80 dark:bg-[#070C17]/70 px-5 py-4 text-[15px] text-secondary-ink flex flex-wrap items-center justify-between gap-3">
        <span>
          <strong className="text-[var(--text-primary)]">Rappel :</strong> Les scores en direct, résultats (conservés 7 jours), classements et statistiques restent toujours accessibles gratuitement sans abonnement.
        </span>
      </div>

      {/* MTN Mobile Money Deposit & Proof Submission Section */}
      <section
        ref={formSectionRef}
        className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/15 shadow-sm dark:shadow-none rounded-2xl p-6 sm:p-8 space-y-6 scroll-mt-24"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-sky-200/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-100 dark:bg-[#D4AF37]/20 border border-amber-300 dark:border-[#D4AF37]/40 flex items-center justify-center shrink-0">
              <Smartphone className="w-6 h-6 text-accent-gold" />
            </div>
            <div>
              <h2 className="typo-h3 text-[var(--text-primary)]">
                Dépôt MTN Mobile Money — Bénin
              </h2>
              <p className="text-[15px] text-secondary-ink">
                Formule sélectionnée :{' '}
                <strong className="text-[var(--text-primary)]">{activePlanDef.name}</strong> —{' '}
                <strong className="font-mono text-accent-gold">{formatXof(activePlanPrice)}</strong>
              </p>
            </div>
          </div>
          <span className="typo-badge rounded-lg bg-[#FFCC00]/20 text-amber-800 dark:text-[#FFCC00] border border-amber-400/50">
            MTN MoMo BJ · {publicSettings.momo_ussd_code}
          </span>
        </div>

        {!firebaseUser ? (
          <div className="p-5 rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-sky-200/12 flex flex-wrap items-center justify-between gap-4">
            <p className="typo-body text-[var(--text-primary)]">
              Connectez-vous à votre compte KOVIX07 pour soumettre votre dépôt MTN MoMo et vos captures d’écran.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="btn-3d btn-3d-emerald px-6 py-3 rounded-xl typo-btn cursor-pointer whitespace-nowrap shrink-0"
            >
              Se connecter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Instructions Column */}
            <div className="lg:col-span-5 bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-sky-200/12 rounded-2xl p-5 space-y-5">
              <h3 className="text-[18px] font-bold text-[var(--text-primary)]">
                Étapes pour effectuer le dépôt
              </h3>

              <div className="space-y-3 text-[15px]">
                <div className="flex items-center justify-between gap-2 py-2.5 border-b border-slate-200 dark:border-sky-200/10">
                  <span className="text-secondary-ink">Formule choisie</span>
                  <span className="font-bold text-[var(--text-primary)]">{activePlanDef.name}</span>
                </div>

                <div className="flex items-center justify-between gap-2 py-2.5 border-b border-slate-200 dark:border-sky-200/10">
                  <span className="text-secondary-ink">Montant exact</span>
                  <span className="font-mono text-[18px] font-extrabold text-accent-gold tabular-nums">
                    {formatXof(activePlanPrice)}
                  </span>
                </div>

                <div className="py-2.5 border-b border-slate-200 dark:border-sky-200/10 space-y-2">
                  <div className="text-secondary-ink">Numéro MTN MoMo bénéficiaire</div>
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-white dark:bg-[#0B1220] border border-amber-300/70 dark:border-[#D4AF37]/40 px-3.5 py-2.5">
                    <span className="font-mono text-[18px] font-extrabold text-[var(--text-primary)] tracking-wide">
                      {publicSettings.momo_beneficiary_phone}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyPhone}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-100 dark:bg-[#D4AF37]/20 text-amber-900 dark:text-[#FACC15] text-[13px] font-bold cursor-pointer shrink-0"
                    >
                      {copiedPhone ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedPhone ? 'Copié' : 'Copier'}</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 py-2">
                  <span className="text-secondary-ink">Nom du titulaire</span>
                  <span className="font-bold text-[var(--text-primary)]">
                    {publicSettings.momo_beneficiary_name}
                  </span>
                </div>
              </div>

              <ol className="space-y-2.5 text-[14px] text-secondary-ink border-t border-slate-200 dark:border-sky-200/10 pt-4">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-[#00FF85]/15 text-neon-green font-mono text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Composez <strong className="font-mono text-[var(--text-primary)]">{publicSettings.momo_ussd_code}</strong> ou ouvrez l’appli <strong className="text-[var(--text-primary)]">MTN MoMo</strong> et envoyez exactement <strong className="text-[var(--text-primary)]">{formatXof(activePlanPrice)}</strong> au numéro ci-dessus.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-[#00FF85]/15 text-neon-green font-mono text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Faites une <strong className="text-[var(--text-primary)]">capture d’écran</strong> du SMS ou du reçu de confirmation MTN MoMo (avec l’ID de transaction visible).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-[#00FF85]/15 text-neon-green font-mono text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span>
                    Soumettez vos informations et votre capture ci-contre. L’administrateur reçoit votre demande et active votre VIP après vérification.
                  </span>
                </li>
              </ol>
            </div>

            {/* Proof Submission Form Column */}
            <form onSubmit={handlePaymentSubmit} className="lg:col-span-7 space-y-5">
              {/* Quick Plan Switcher inside Form */}
              <div className="space-y-2">
                <label className="text-[15px] font-bold text-[var(--text-primary)]">
                  Catégorie d’abonnement
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {VIP_PLANS.map((p) => {
                    const price = getPlanPriceFromSettings(p.code, publicSettings);
                    const active = selectedPlan === p.code;
                    return (
                      <button
                        key={p.code}
                        type="button"
                        onClick={() => setSelectedPlan(p.code)}
                        className={`px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-50 dark:bg-[#00FF85]/15 border-[#00A859] dark:border-[#00FF85]'
                            : 'bg-slate-50 dark:bg-[#070C17] border-slate-200 dark:border-sky-200/15 hover:border-slate-400'
                        }`}
                      >
                        <div className="text-[14px] font-bold text-[var(--text-primary)]">{p.shortLabel}</div>
                        <div className="font-mono text-[13px] font-bold text-accent-gold tabular-nums">
                          {price.toLocaleString('fr-FR')} F
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="momo-phone" className="text-[15px] font-bold text-[var(--text-primary)]">
                    Votre numéro MTN MoMo émetteur *
                  </label>
                  <input
                    id="momo-phone"
                    type="tel"
                    required
                    value={senderPhone}
                    onChange={(e) => setSenderPhone(e.target.value)}
                    placeholder="+229 01 97 XX XX XX"
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="momo-ref" className="text-[15px] font-bold text-[var(--text-primary)]">
                    ID / Référence de la transaction *
                  </label>
                  <input
                    id="momo-ref"
                    type="text"
                    required
                    value={txRef}
                    onChange={(e) => setTxRef(e.target.value)}
                    placeholder="Ex. MP261219.1420.A12345"
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[16px] text-[var(--text-primary)] font-mono placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              {/* Screenshot Proof Upload */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[15px] font-bold text-[var(--text-primary)]">
                    Captures d’écran du dépôt MTN MoMo * ({proofImages.length}/{MAX_UPLOAD_IMAGES})
                  </label>
                  <span className="text-[13px] text-secondary-ink">JPG, PNG ou WEBP</span>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handleFileChange}
                  className="hidden"
                />

                <div className="flex flex-wrap gap-3">
                  {proofImages.map((img) => (
                    <div
                      key={img.id}
                      className="relative w-28 h-28 rounded-xl overflow-hidden border border-slate-300 dark:border-sky-200/20 bg-slate-100 dark:bg-[#070C17]"
                    >
                      <img
                        src={img.dataUrl}
                        alt={img.name}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(img.id)}
                        aria-label="Retirer cette capture"
                        className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/75 text-white hover:bg-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <div className="absolute bottom-0 inset-x-0 bg-black/70 text-white font-mono text-[10px] px-1.5 py-0.5 text-center">
                        {Math.max(1, Math.round(img.sizeBytes / 1024))} Ko
                      </div>
                    </div>
                  ))}

                  {proofImages.length < MAX_UPLOAD_IMAGES && (
                    <button
                      type="button"
                      disabled={processingImages}
                      onClick={() => fileInputRef.current?.click()}
                      className="flex flex-col items-center justify-center gap-1.5 w-full sm:w-44 h-28 rounded-xl border-2 border-dashed border-amber-400/70 dark:border-[#D4AF37]/50 bg-amber-50/50 dark:bg-[#D4AF37]/5 hover:bg-amber-50 dark:hover:bg-[#D4AF37]/10 text-[var(--text-primary)] px-3 text-center transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {processingImages ? (
                        <Loader2 className="w-6 h-6 animate-spin text-accent-gold" />
                      ) : (
                        <ImagePlus className="w-6 h-6 text-accent-gold" />
                      )}
                      <span className="text-[13px] font-bold">
                        {processingImages ? 'Optimisation...' : 'Ajouter une capture'}
                      </span>
                      <span className="text-[11px] text-secondary-ink">
                        Reçu ou SMS MTN MoMo
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="momo-note" className="text-[15px] font-bold text-[var(--text-primary)]">
                  Message ou heure du dépôt (facultatif)
                </label>
                <input
                  id="momo-note"
                  type="text"
                  value={proofNote}
                  onChange={(e) => setProofNote(e.target.value)}
                  placeholder="Ex. Nom sur le compte MoMo ou heure exacte du transfert"
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-300 dark:border-sky-200/18 text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              {feedback && (
                <div
                  className={`p-4 rounded-xl border text-[15px] flex items-start gap-2.5 ${
                    feedback.ok
                      ? 'bg-emerald-50 dark:bg-[#00FF85]/12 border-emerald-300 dark:border-[#00FF85]/35 text-[var(--text-primary)]'
                      : 'bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-400/35 text-rose-800 dark:text-rose-100'
                  }`}
                >
                  {feedback.ok ? (
                    <CheckCircle2 className="w-5 h-5 text-neon-green shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-300 shrink-0 mt-0.5" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || processingImages}
                className="btn-3d btn-3d-gold w-full sm:w-auto px-7 py-3.5 rounded-xl typo-btn inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Envoi de la demande...</span>
                  </>
                ) : (
                  <span>
                    Soumettre mon dépôt · {activePlanDef.shortLabel} ({formatXof(activePlanPrice)})
                  </span>
                )}
              </button>
            </form>
          </div>
        )}
      </section>

      {/* User's Own Submitted Payment Requests */}
      {firebaseUser && myPayments.length > 0 && (
        <section className="bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/12 shadow-sm dark:shadow-none rounded-2xl p-6 space-y-4">
          <h2 className="typo-h3 text-[var(--text-primary)]">
            Suivi de mes demandes d’abonnement VIP
          </h2>
          <div className="space-y-4">
            {myPayments.map((p) => {
              const planLabel = p.planName || getVipPlanDefinition(p.planCode).name;
              return (
                <div
                  key={p.id}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-[#070C17] border border-slate-200 dark:border-sky-200/12 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="typo-badge rounded-md bg-amber-100 dark:bg-[#D4AF37]/15 text-accent-gold">
                        {planLabel}
                      </span>
                      <span className="typo-table-num font-bold text-[var(--text-primary)]">
                        {p.reference}
                      </span>
                      <span className="text-[14px] text-secondary-ink font-mono">
                        ({p.senderPhone})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="typo-table-num font-bold text-[var(--text-primary)]">
                        {formatXof(p.amountXof)}
                      </span>
                      <span
                        className={`typo-badge rounded-md ${
                          p.status === 'approved'
                            ? 'bg-emerald-100 dark:bg-[#00FF85]/15 text-neon-green'
                            : p.status === 'rejected'
                            ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                            : 'bg-amber-100 dark:bg-[#D4AF37]/15 text-accent-gold'
                        }`}
                      >
                        {p.status === 'approved'
                          ? 'Validé · VIP actif'
                          : p.status === 'rejected'
                          ? 'Refusé'
                          : 'En attente'}
                      </span>
                    </div>
                  </div>
                  {p.status === 'rejected' && p.rejectionReason && (
                    <div className="text-[14px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-400/25 rounded-lg px-3 py-2">
                      Motif : {p.rejectionReason}
                    </div>
                  )}
                  {(p.proofImagesCount ?? 0) > 0 && (
                    <PaymentProofGallery
                      paymentId={p.id}
                      count={p.proofImagesCount ?? 0}
                      reference={p.reference}
                      compact
                    />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};

