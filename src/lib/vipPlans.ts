export type VipPlanCode = 'monthly' | 'yearly' | 'lifetime';

export interface VipPlanDefinition {
  code: VipPlanCode;
  name: string;
  shortLabel: string;
  periodLabel: string;
  durationDays: number | null; // null = lifetime
  isLifetime: boolean;
  defaultPriceXof: number;
  badge?: string;
  highlight?: boolean;
  accent: 'green' | 'gold' | 'emerald';
  summary: string;
  features: string[];
}

export const LIFETIME_EXPIRES_AT_ISO = '2099-12-31T23:59:59.000Z';

export const VIP_PLANS: VipPlanDefinition[] = [
  {
    code: 'monthly',
    name: 'VIP Mensuel',
    shortLabel: 'Mensuel',
    periodLabel: '/ 30 jours',
    durationDays: 30,
    isLifetime: false,
    defaultPriceXof: 5000,
    accent: 'emerald',
    summary: 'Idéal pour tester toutes les analyses IA et pronostics pendant un mois complet.',
    features: [
      'Accès à toutes les analyses IA (8 moteurs)',
      'Meilleurs pronostics & coupons VIP quotidiens',
      'Probabilités exactes, cotes fair & Kelly',
      'Historique détaillé & suivi des performances',
    ],
  },
  {
    code: 'yearly',
    name: 'VIP Annuel',
    shortLabel: 'Annuel',
    periodLabel: '/ 1 an (365 jours)',
    durationDays: 365,
    isLifetime: false,
    defaultPriceXof: 30000,
    badge: 'Meilleur choix · -50%',
    highlight: true,
    accent: 'green',
    summary: 'Une saison complète à moitié prix par rapport au tarif mensuel (soit 2 500 FCFA / mois).',
    features: [
      'Tout ce qui est inclus dans le VIP Mensuel',
      'Économie de 30 000 FCFA sur 12 mois',
      'Accès prioritaire aux coupes & grands matchs',
      'Support prioritaire validation MTN MoMo',
    ],
  },
  {
    code: 'lifetime',
    name: 'VIP À Vie',
    shortLabel: 'À Vie',
    periodLabel: 'paiement unique',
    durationDays: null,
    isLifetime: true,
    defaultPriceXof: 100000,
    badge: 'Accès illimité',
    accent: 'gold',
    summary: 'Payez une seule fois et profitez de toutes les analyses VIP pour toujours, sans renouvellement.',
    features: [
      'Accès permanent sans date d’expiration',
      'Toutes les futures mises à jour IA incluses',
      'Coupons VIP, marchés asiatiques & Monte Carlo',
      'Statut membre Fondateur VIP KOVIX07',
    ],
  },
];

export function isValidVipPlanCode(value: unknown): value is VipPlanCode {
  return value === 'monthly' || value === 'yearly' || value === 'lifetime';
}

export function getVipPlanDefinition(code: unknown): VipPlanDefinition {
  if (code === 'yearly') return VIP_PLANS[1];
  if (code === 'lifetime') return VIP_PLANS[2];
  return VIP_PLANS[0];
}

export function formatXof(amount: number): string {
  return `${Math.round(amount).toLocaleString('fr-FR')} FCFA`;
}

export function getPlanPriceFromSettings(
  code: VipPlanCode,
  settings: {
    vip_monthly_price_xof: number;
    vip_yearly_price_xof?: number;
    vip_lifetime_price_xof?: number;
  }
): number {
  if (code === 'yearly') return settings.vip_yearly_price_xof || 30000;
  if (code === 'lifetime') return settings.vip_lifetime_price_xof || 100000;
  return settings.vip_monthly_price_xof || 5000;
}

export function formatSubscriptionExpiry(expiresAt: string | null | undefined, isLifetime?: boolean): string {
  if (isLifetime) return 'Accès illimité (À vie)';
  if (!expiresAt) return '—';
  const dt = new Date(expiresAt);
  if (Number.isNaN(dt.getTime())) return '—';
  if (dt.getUTCFullYear() >= 2090) return 'Accès illimité (À vie)';
  return dt.toLocaleDateString('fr-FR');
}
