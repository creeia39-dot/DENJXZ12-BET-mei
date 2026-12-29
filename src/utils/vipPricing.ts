import {
  SUBSCRIPTION_PLANS,
  VipCampaignConfig,
  VipPlanConfig,
  EffectiveVipPlan,
} from '../types';

export const DEFAULT_VIP_CAMPAIGN_CONFIG: VipCampaignConfig = {
  subscriptionsEnabled: true,
  suspensionMessage:
    'Les abonnements VIP sont temporairement désactivés pour le moment. Ils seront réactivés prochainement par l’administrateur DENJXZ12 BET.',
  autoReactivateEnabled: false,
  reactivationScheduledAt: null,
  reactivatedAt: null,
  christmasPromo: {
    enabled: false,
    title: '',
    badgeText: '',
    description: '',
  },
  reopeningAnnouncement: {
    enabled: false,
    title: '',
    message: '',
  },
  plans: SUBSCRIPTION_PLANS.map((plan) => ({
    id: plan.id,
    label: plan.label,
    emoji: plan.emoji,
    badgeText: plan.badgeText,
    description: plan.description,
    features: plan.features,
    durationDays: plan.durationDays ?? null,
    basePriceFCFA: plan.priceFCFA,
    discountPercent: 0,
    isPopular: Boolean(plan.isPopular),
  })),
  updatedAt: '2026-12-24T00:00:00.000Z',
};

export function clampDiscountPercent(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(90, Math.round(num)));
}

export function sanitizeBasePriceFCFA(value: unknown, fallback = 500): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.round(num);
}

export function normalizeVipCampaignConfig(
  raw?: Partial<VipCampaignConfig> | null
): VipCampaignConfig {
  const source = raw || {};
  const defaultPlansMap = new Map(
    DEFAULT_VIP_CAMPAIGN_CONFIG.plans.map((p) => [p.id, p])
  );

  const rawPlans = Array.isArray(source.plans) && source.plans.length > 0
    ? source.plans
    : DEFAULT_VIP_CAMPAIGN_CONFIG.plans;

  const plans: VipPlanConfig[] = DEFAULT_VIP_CAMPAIGN_CONFIG.plans.map((defPlan) => {
    const found = rawPlans.find((p) => p && p.id === defPlan.id) || defPlan;
    const baseDef = defaultPlansMap.get(defPlan.id) || defPlan;
    return {
      id: defPlan.id,
      label:
        typeof found.label === 'string' && found.label.trim()
          ? found.label.trim()
          : baseDef.label,
      emoji: typeof found.emoji === 'string' ? found.emoji : baseDef.emoji,
      badgeText:
        typeof found.badgeText === 'string' && found.badgeText.trim()
          ? found.badgeText.trim()
          : baseDef.badgeText,
      description:
        typeof found.description === 'string' && found.description.trim()
          ? found.description.trim()
          : baseDef.description,
      features:
        Array.isArray(found.features) && found.features.length > 0
          ? found.features.map((f) => String(f)).filter(Boolean)
          : baseDef.features,
      durationDays:
        found.durationDays === null
          ? null
          : Number.isFinite(Number(found.durationDays))
          ? Math.max(1, Math.round(Number(found.durationDays)))
          : baseDef.durationDays,
      basePriceFCFA: sanitizeBasePriceFCFA(found.basePriceFCFA, baseDef.basePriceFCFA),
      discountPercent: 0,
      isPopular: found.isPopular !== undefined ? Boolean(found.isPopular) : Boolean(baseDef.isPopular),
    };
  });

  let scheduledAt: string | null = DEFAULT_VIP_CAMPAIGN_CONFIG.reactivationScheduledAt;
  if (source.reactivationScheduledAt === null || source.reactivationScheduledAt === '') {
    scheduledAt = null;
  } else if (typeof source.reactivationScheduledAt === 'string') {
    const parsed = new Date(source.reactivationScheduledAt);
    if (!Number.isNaN(parsed.getTime())) {
      scheduledAt = parsed.toISOString();
    }
  }

  return {
    subscriptionsEnabled:
      typeof source.subscriptionsEnabled === 'boolean'
        ? source.subscriptionsEnabled
        : DEFAULT_VIP_CAMPAIGN_CONFIG.subscriptionsEnabled,
    suspensionMessage:
      typeof source.suspensionMessage === 'string' && source.suspensionMessage.trim()
        ? source.suspensionMessage.trim()
        : DEFAULT_VIP_CAMPAIGN_CONFIG.suspensionMessage,
    autoReactivateEnabled:
      typeof source.autoReactivateEnabled === 'boolean'
        ? source.autoReactivateEnabled
        : DEFAULT_VIP_CAMPAIGN_CONFIG.autoReactivateEnabled,
    reactivationScheduledAt: scheduledAt,
    reactivatedAt:
      typeof source.reactivatedAt === 'string' && source.reactivatedAt
        ? source.reactivatedAt
        : null,
    christmasPromo: {
      enabled: false,
      title: '',
      badgeText: '',
      description: '',
    },
    reopeningAnnouncement: {
      enabled: false,
      title: '',
      message: '',
    },
    plans,
    updatedAt:
      typeof source.updatedAt === 'string' && source.updatedAt
        ? source.updatedAt
        : new Date().toISOString(),
  };
}

export function computeEffectiveVipPlans(config?: VipCampaignConfig | null): EffectiveVipPlan[] {
  const normalized = normalizeVipCampaignConfig(config);

  return normalized.plans.map((plan) => {
    const basePriceFCFA = sanitizeBasePriceFCFA(plan.basePriceFCFA, 500);

    return {
      ...plan,
      basePriceFCFA,
      discountPercent: 0,
      finalPriceFCFA: basePriceFCFA,
      savingsFCFA: 0,
      hasDiscount: false,
    };
  });
}

export function isScheduledReactivationReached(
  config: VipCampaignConfig,
  nowMs: number = Date.now()
): boolean {
  if (config.subscriptionsEnabled) return false;
  if (!config.autoReactivateEnabled || !config.reactivationScheduledAt) return false;
  const targetMs = new Date(config.reactivationScheduledAt).getTime();
  if (Number.isNaN(targetMs)) return false;
  return nowMs >= targetMs;
}

export function formatAbidjanDateTime(isoString?: string | null): string {
  if (!isoString) return 'Non programmée';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Date invalide';
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      timeZone: 'Africa/Abidjan',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString('fr-FR');
  }
}

export function toAbidjanDateTimeInputValue(isoString?: string | null): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  // Africa/Abidjan est en UTC+0 toute l'année sans heure d'été
  return date.toISOString().slice(0, 16);
}

export function fromAbidjanDateTimeInputValue(localVal: string): string | null {
  const trimmed = (localVal || '').trim();
  if (!trimmed) return null;
  const isoCandidate = trimmed.endsWith('Z') ? trimmed : `${trimmed}:00.000Z`;
  const parsed = new Date(isoCandidate);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}
