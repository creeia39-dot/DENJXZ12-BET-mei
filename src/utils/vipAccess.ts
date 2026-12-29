import { UserAccount } from '../types';

export interface VipStatusInfo {
  isVipActive: boolean;
  isExpired: boolean;
  isAdmin: boolean;
  expiresAt: string | null;
  daysRemaining: number | null;
  statusLabel: string;
}

/**
 * Évaluation unifiée de l'accès VIP (Football Réel + Jeux Virtuels FIFA).
 * Un seul abonnement VIP actif débloque les deux catégories.
 * Si la date d'expiration est dépassée, les deux catégories sont automatiquement bloquées.
 */
export function evaluateVipAccess(
  user: Partial<UserAccount> | null | undefined,
  nowMs: number = Date.now()
): VipStatusInfo {
  if (!user) {
    return {
      isVipActive: false,
      isExpired: false,
      isAdmin: false,
      expiresAt: null,
      daysRemaining: null,
      statusLabel: 'Non connecté',
    };
  }

  const roleUpper = String(user.role || '').toUpperCase();
  const isAdminUser =
    roleUpper === 'ADMIN' ||
    roleUpper === 'SUPER_ADMIN';

  if (isAdminUser) {
    return {
      isVipActive: true,
      isExpired: false,
      isAdmin: true,
      expiresAt: null,
      daysRemaining: null,
      statusLabel: 'Administrateur · VIP Illimité',
    };
  }

  if (user.status === 'SUSPENDED') {
    return {
      isVipActive: false,
      isExpired: false,
      isAdmin: false,
      expiresAt: user.vipExpiresAt || null,
      daysRemaining: 0,
      statusLabel: 'Compte suspendu',
    };
  }

  if (user.status !== 'ACTIVE') {
    return {
      isVipActive: false,
      isExpired: false,
      isAdmin: false,
      expiresAt: user.vipExpiresAt || null,
      daysRemaining: 0,
      statusLabel: "En attente d'activation",
    };
  }

  // Vérification du statut VIP (isVip explicite ou rétrocompatibilité isUnlimited)
  const hasVipFlag =
    user.isVip === true || (user.isVip === undefined && user.isUnlimited === true);

  if (!hasVipFlag) {
    const hadExpiredDate = Boolean(
      user.vipExpiresAt && !isNaN(new Date(user.vipExpiresAt).getTime()) && new Date(user.vipExpiresAt).getTime() <= nowMs
    );
    return {
      isVipActive: false,
      isExpired: hadExpiredDate,
      isAdmin: false,
      expiresAt: user.vipExpiresAt || null,
      daysRemaining: 0,
      statusLabel: hadExpiredDate ? 'Abonnement VIP expiré' : 'Gratuit (Non VIP)',
    };
  }

  if (user.vipExpiresAt) {
    const expMs = new Date(user.vipExpiresAt).getTime();
    if (!isNaN(expMs)) {
      if (expMs <= nowMs) {
        return {
          isVipActive: false,
          isExpired: true,
          isAdmin: false,
          expiresAt: user.vipExpiresAt,
          daysRemaining: 0,
          statusLabel: 'Abonnement VIP expiré',
        };
      }

      const diffMs = expMs - nowMs;
      const hoursRemaining = Math.max(1, Math.ceil(diffMs / 3600000));
      const daysRemaining = Math.max(1, Math.ceil(diffMs / 86400000));
      const statusLabel =
        diffMs <= 86400000
          ? `VIP Actif (${hoursRemaining} h restante${hoursRemaining > 1 ? 's' : ''})`
          : `VIP Actif (${daysRemaining} j restant${daysRemaining > 1 ? 's' : ''})`;
      return {
        isVipActive: true,
        isExpired: false,
        isAdmin: false,
        expiresAt: user.vipExpiresAt,
        daysRemaining,
        statusLabel,
      };
    }
  }

  return {
    isVipActive: true,
    isExpired: false,
    isAdmin: false,
    expiresAt: null,
    daysRemaining: null,
    statusLabel: 'VIP Illimité Actif',
  };
}

export function formatVipDate(isoDate?: string | null): string {
  if (!isoDate) return 'Illimité';
  const d = new Date(isoDate);
  if (isNaN(d.getTime())) return 'Illimité';
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function toDateInputValue(isoDate?: string | null): string {
  if (!isoDate) return '';
  const d = new Date(isoDate);
  if (isNaN(d.getTime())) return '';
  return d.toISOString().split('T')[0];
}
