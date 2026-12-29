import React, { useState } from 'react';
import {
  Lock,
  Crown,
  CheckCircle2,
  ShieldAlert,
  RefreshCw,
  MessageCircle,
  ExternalLink,
  Gamepad2,
  Trophy,
  CalendarClock,
  PauseCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ADMIN_WHATSAPP_URL } from '../types';
import { formatVipDate } from '../utils/vipAccess';
import { formatAbidjanDateTime } from '../utils/vipPricing';

interface VipLockViewProps {
  category: 'football' | 'fifa';
}

export const VipLockView: React.FC<VipLockViewProps> = ({ category }) => {
  const {
    user,
    vipStatus,
    openSubscriptionModal,
    refreshUser,
    vipConfig,
    isVipPurchaseEnabled,
  } = useAuth();
  const [isChecking, setIsChecking] = useState(false);

  const isFifa = category === 'fifa';

  const handleRefreshStatus = async () => {
    setIsChecking(true);
    try {
      await refreshUser();
    } finally {
      setIsChecking(false);
    }
  };

  const scheduledText =
    vipConfig.autoReactivateEnabled && vipConfig.reactivationScheduledAt
      ? formatAbidjanDateTime(vipConfig.reactivationScheduledAt)
      : null;

  return (
    <div className="max-w-xl mx-auto px-4 py-6 sm:py-10">
      <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#040E24] via-[#081736] to-[#0B204A] text-white border border-sky-400/45 shadow-2xl p-6 sm:p-8 space-y-6">
        <div className="absolute -top-16 -right-16 w-48 h-48 bg-sky-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-48 h-48 bg-amber-500/15 rounded-full blur-3xl pointer-events-none" />

        {/* Badge & Icon */}
        <div className="relative z-10 flex flex-col items-center text-center space-y-3">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-[#0EA5E9]/30 to-amber-500/25 border border-amber-400/50 flex items-center justify-center shadow-lg">
            <Lock className="w-8 h-8 text-amber-300" />
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-[11px] font-black uppercase tracking-wider">
            <Crown className="w-3.5 h-3.5 text-amber-400" />
            <span>Accès Exclusif Membres VIP 🔒</span>
          </span>

          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
            {isFifa
              ? 'Jeux Virtuels FIFA — Pronostics VIP Verrouillés'
              : 'Pronostics Football & Analyses — Réservé aux Membres VIP'}
          </h2>

          <p className="text-xs sm:text-sm text-sky-100/80 leading-relaxed max-w-md">
            {isFifa
              ? 'Vous pouvez suivre librement les rencontres et scores FIFA. Les pronostics détaillés, scores exacts et marchés VIP sont réservés aux membres VIP actifs.'
              : 'Vous pouvez consulter tous les matchs, horaires et scores en direct. Les pronostics IA, probabilités, scores exacts MT/FT et coupons sont réservés aux membres VIP actifs.'}
          </p>
        </div>

        {/* Expired Alert */}
        {vipStatus.isExpired && (
          <div className="relative z-10 rounded-2xl bg-rose-950/70 border border-rose-500/40 p-4 flex items-start gap-3 text-left">
            <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-black text-rose-200">
                Votre abonnement VIP a expiré
                {vipStatus.expiresAt ? ` (le ${formatVipDate(vipStatus.expiresAt)})` : ''}.
              </p>
              <p className="text-rose-300/90 leading-relaxed">
                Les pronostics des deux catégories (Football Réel et Jeux Virtuels FIFA/SEGA) ont été automatiquement verrouillés.
              </p>
            </div>
          </div>
        )}

        {/* Suspension Notice (only shown if disabled by admin) */}
        {!isVipPurchaseEnabled && (
          <div className="relative z-10 rounded-2xl bg-[#020817]/75 border border-amber-400/45 p-4 space-y-2.5 text-left">
            <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-amber-300">
              <PauseCircle className="w-4 h-4 shrink-0" />
              <span>Souscriptions VIP temporairement désactivées</span>
            </span>
            <p className="text-xs text-sky-100/85 leading-relaxed">
              {vipConfig.suspensionMessage}
            </p>
            {scheduledText && (
              <div className="flex items-center gap-2 text-xs font-bold text-amber-200 pt-1">
                <CalendarClock className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Réouverture prévue : {scheduledText} (Abidjan)</span>
              </div>
            )}
          </div>
        )}

        {/* Unified VIP Benefits */}
        <div className="relative z-10 rounded-2xl bg-white/5 border border-sky-300/20 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
            <span className="text-xs font-black uppercase tracking-wider text-amber-300">
              1 seul abonnement VIP débloque tout
            </span>
            <span className="text-[11px] font-bold text-sky-100/80 truncate">
              {user?.name || 'Membre'}
            </span>
          </div>

          <ul className="space-y-2.5 text-xs sm:text-sm text-slate-200">
            <li className="flex items-center gap-2.5">
              <Trophy className="w-4 h-4 text-sky-400 shrink-0" />
              <span>
                <strong>Football Réel 🔒 :</strong> Analyses IA, scores exacts MT/FT, coupons 1xBet &amp; PariPesa, ligues et historique
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              <Gamepad2 className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                <strong>FIFA &amp; SEGA Virtuel 🔒 :</strong> Tous les championnats virtuels 24h/24 et pronostics doubles
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                <strong>Comptes VIP préservés :</strong> Aucune perte de données pour les membres déjà actifs
              </span>
            </li>
          </ul>
        </div>

        {/* Action Buttons */}
        <div className="relative z-10 space-y-2.5">
          {isVipPurchaseEnabled && (
            <button
              type="button"
              onClick={openSubscriptionModal}
              className="w-full min-h-[48px] py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] border border-amber-300/40 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-sky-900/30 active:scale-[0.99] transition"
            >
              <Crown className="w-4 h-4 text-amber-300" />
              <span>
                {vipStatus.isExpired
                  ? 'Renouveler mon Abonnement VIP'
                  : 'Voir les Tarifs & Activer mon VIP'}
              </span>
            </button>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleRefreshStatus}
              disabled={isChecking}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs flex items-center justify-center gap-2 transition disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
              <span>{isChecking ? 'Vérification...' : 'Vérifier mon statut VIP'}</span>
            </button>

            <a
              href={ADMIN_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-bold text-xs flex items-center justify-center gap-2 transition"
            >
              <MessageCircle className="w-3.5 h-3.5 text-amber-300" />
              <span>{isVipPurchaseEnabled ? "Contacter l'Admin" : 'Support Admin'}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
