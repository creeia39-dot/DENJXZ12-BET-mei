import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  X,
  Check,
  MessageCircle,
  ExternalLink,
  Crown,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  CalendarClock,
  PauseCircle,
} from 'lucide-react';
import { ADMIN_WHATSAPP_NUMBER, ADMIN_WHATSAPP_URL } from '../types';
import { formatVipDate } from '../utils/vipAccess';
import { formatAbidjanDateTime } from '../utils/vipPricing';

export const SubscriptionModal: React.FC = () => {
  const {
    user,
    isVip,
    isAdmin,
    vipStatus,
    refreshUser,
    isSubscriptionModalOpen,
    closeSubscriptionModal,
    vipConfig,
    effectiveVipPlans,
    isVipPurchaseEnabled,
  } = useAuth();
  const [selectedPlanId, setSelectedPlanId] = useState<string>('vip-30d');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  if (!isSubscriptionModalOpen) return null;

  const getWhatsAppLinkForPlan = (planLabel: string, finalPrice: number) => {
    const userEmail = user?.email || '';
    const userName = user?.name || '';
    const userId = user?.id || '';
    const text = `Bonjour DENJXZ12, je souhaite activer ou renouveler mon abonnement ${planLabel} (${finalPrice.toLocaleString('fr-FR')} FCFA).\n\n👤 Nom : ${userName}\n🆔 ID : ${userId}\n📧 Email : ${userEmail}\n👑 Formule choisie : ${planLabel}\n💳 Tarif : ${finalPrice.toLocaleString('fr-FR')} FCFA`;
    return `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
  };

  const getBadgeText = (planId: string, isPopular?: boolean, durationDays?: number | null, customBadge?: string) => {
    if (customBadge) return customBadge;
    if (durationDays == null) return 'ILLIMITÉ';
    if (isPopular) return 'POPULAIRE';
    if (planId === 'vip-7d') return '7 JOURS';
    if (planId === 'vip-15d') return '15 JOURS';
    if (planId === 'vip-30d') return '30 JOURS';
    if (planId === 'vip-3m') return '3 MOIS';
    if (planId === 'vip-6m') return '6 MOIS';
    if (planId === 'vip-12m') return '12 MOIS';
    return 'PASS VIP';
  };

  const handleRefreshStatus = async () => {
    setIsRefreshing(true);
    try {
      await refreshUser();
    } finally {
      setIsRefreshing(false);
    }
  };

  const scheduledText =
    vipConfig.autoReactivateEnabled && vipConfig.reactivationScheduledAt
      ? formatAbidjanDateTime(vipConfig.reactivationScheduledAt)
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={closeSubscriptionModal}
    >
      <div
        className="bg-slate-50 dark:bg-[#040E24] rounded-[28px] max-w-xl w-full shadow-2xl border border-sky-200/90 dark:border-blue-800/60 max-h-[92vh] overflow-y-auto flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header Boutique VIP */}
        <div className="sticky top-0 z-20 bg-slate-50/95 dark:bg-[#040E24]/95 backdrop-blur-md px-5 sm:px-6 pt-5 pb-4 border-b border-sky-200/70 dark:border-blue-800/60 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Crown className="w-6 h-6 text-amber-500 dark:text-amber-300 shrink-0" />
              <h3 className="font-black text-2xl sm:text-3xl tracking-tight uppercase text-slate-900 dark:text-white leading-none">
                ABONNEMENT VIP
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-sky-200/75 mt-1.5 font-medium">
              Football Réel, FIFA &amp; SEGA · Coupons VIP &amp; Analyses détaillées
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-black px-2.5 py-1 rounded-full border ${
                  isVip || isAdmin
                    ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-800'
                    : vipStatus.isExpired
                    ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                    : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                }`}
              >
                {isVip || isAdmin ? (
                  <ShieldCheck className="w-3.5 h-3.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" />
                )}
                <span>
                  {vipStatus.statusLabel}
                  {vipStatus.expiresAt ? ` · Exp. ${formatVipDate(vipStatus.expiresAt)}` : ''}
                </span>
              </span>

              <button
                type="button"
                onClick={handleRefreshStatus}
                disabled={isRefreshing}
                className="text-[11px] font-bold text-[#0284C7] dark:text-amber-300 hover:underline inline-flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>Actualiser</span>
              </button>
            </div>
          </div>

          <button
            onClick={closeSubscriptionModal}
            aria-label="Fermer la fenêtre VIP"
            className="min-w-[40px] min-h-[40px] rounded-full bg-white dark:bg-[#081736] border border-sky-200 dark:border-blue-800/60 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center justify-center transition shadow-xs"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-4">
          {!isVipPurchaseEnabled ? (
            /* MODE SUSPENDU TEMPORAIREMENT */
            <div className="space-y-4">
              <div className="rounded-[24px] bg-gradient-to-br from-[#0B204A] via-[#081736] to-[#040E24] border border-amber-400/50 p-5 sm:p-6 text-white space-y-3.5 shadow-lg">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/45 text-amber-300 text-[11px] font-black uppercase tracking-wider">
                  <PauseCircle className="w-3.5 h-3.5" />
                  <span>Souscriptions temporairement désactivées</span>
                </span>

                <h4 className="text-lg font-black tracking-tight">
                  Pause temporaire des paiements VIP
                </h4>

                <p className="text-xs sm:text-sm text-sky-100/85 leading-relaxed">
                  {vipConfig.suspensionMessage}
                </p>

                <div className="rounded-2xl bg-[#020817]/65 border border-white/10 p-3.5 space-y-2 text-xs">
                  <div className="flex items-center gap-2 text-sky-300 font-bold">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Les abonnés VIP existants conservent l&apos;intégralité de leur accès et données.</span>
                  </div>
                  {scheduledText && (
                    <div className="flex items-center gap-2 text-amber-300 font-bold">
                      <CalendarClock className="w-4 h-4 shrink-0" />
                      <span>Réouverture programmée : {scheduledText} (Abidjan)</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-[24px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-5 space-y-3 shadow-xs">
                <h4 className="font-black text-sm sm:text-base text-slate-900 dark:text-white">
                  Tarifs permanents des abonnements VIP
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {effectiveVipPlans.map((plan) => (
                    <div
                      key={plan.id}
                      className="rounded-2xl bg-slate-100 dark:bg-[#081736] border border-sky-200/70 dark:border-blue-800/60 p-3 flex items-center justify-between gap-2"
                    >
                      <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                        {plan.emoji ? `${plan.emoji} ` : ''}{plan.label}
                      </span>
                      <span className="text-sm font-black text-[#0284C7] dark:text-amber-300 font-mono shrink-0">
                        {plan.basePriceFCFA.toLocaleString('fr-FR')} FCFA
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-1 pb-2">
                <a
                  href={ADMIN_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[46px] py-3 px-4 rounded-2xl bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 hover:border-amber-400/60 text-slate-800 dark:text-slate-200 font-bold text-xs transition flex items-center justify-center gap-2 shadow-xs"
                >
                  <MessageCircle className="w-4 h-4 text-[#0EA5E9] shrink-0" />
                  <span>Assistance &amp; Support Admin (+225 05 00 07 50 55)</span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </a>
              </div>
            </div>
          ) : (
            /* MODE ACTIF : TARIFS NORMAUX ET PERMANENTS */
            <>
              {vipStatus.isExpired && (
                <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold flex items-center gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                  <span>
                    Votre précédent abonnement VIP a expiré le {formatVipDate(vipStatus.expiresAt)}. Choisissez une formule ci-dessous pour réactiver l&apos;accès complet.
                  </span>
                </div>
              )}

              {effectiveVipPlans.map((plan) => {
                const isSelected = selectedPlanId === plan.id;
                const priceFCFA = plan.basePriceFCFA;
                const link = getWhatsAppLinkForPlan(plan.label, priceFCFA);
                const badgeText = getBadgeText(plan.id, plan.isPopular, plan.durationDays, plan.badgeText);
                const featureList =
                  plan.features && plan.features.length > 0
                    ? plan.features
                    : [plan.description];

                return (
                  <div
                    key={plan.id}
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={`rounded-[24px] bg-white/95 dark:bg-[#061329] p-5 sm:p-6 transition cursor-pointer space-y-4 shadow-xs border ${
                      isSelected
                        ? 'border-amber-400 ring-2 ring-amber-400/20'
                        : 'border-sky-200/80 dark:border-blue-800/60 hover:border-amber-400/50'
                    }`}
                  >
                    {/* Top Row: Offer Title + Duration Badge */}
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="font-black text-lg sm:text-xl text-slate-900 dark:text-white tracking-tight">
                          {plan.emoji ? `${plan.emoji} ` : ''}{plan.label}
                        </h4>
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
                          {plan.description}
                        </p>
                      </div>

                      <span className="bg-[#0B204A] border border-amber-300/40 text-amber-300 text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full shrink-0">
                        {badgeText}
                      </span>
                    </div>

                    {/* Benefits Checklist */}
                    <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-200 font-medium">
                      {featureList.map((feat, idx) => (
                        <li key={idx} className="flex items-center gap-2.5">
                          <Check className="w-4 h-4 text-[#0EA5E9] shrink-0 stroke-[2.5]" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>

                    {/* Rounded TOTAL Price Summary Box */}
                    <div className="rounded-2xl bg-slate-100 dark:bg-[#081736] border border-sky-200/60 dark:border-blue-800/50 px-4 py-3.5 flex items-center justify-between gap-3">
                      <span className="text-xs font-bold tracking-wider uppercase text-slate-500 dark:text-sky-200/75">
                        TOTAL À PAYER
                      </span>
                      <span className="text-xl sm:text-2xl font-black tabular-nums text-slate-900 dark:text-amber-300">
                        {priceFCFA.toLocaleString('fr-FR')} FCFA
                      </span>
                    </div>

                    {/* Full-width Gradient Luminous Blue CTA Button */}
                    <a
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedPlanId(plan.id);
                      }}
                      className="w-full min-h-[48px] py-3.5 rounded-full bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] border border-amber-300/40 text-white font-black text-sm tracking-wide uppercase flex items-center justify-center shadow-lg shadow-sky-900/25 active:scale-[0.99] transition"
                    >
                      ACTIVER VIA WHATSAPP · {priceFCFA.toLocaleString('fr-FR')} FCFA
                    </a>
                  </div>
                );
              })}

              {/* Direct WhatsApp Support Footer Link */}
              <div className="pt-1 pb-2">
                <a
                  href={ADMIN_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[46px] py-3 px-4 rounded-2xl bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 hover:border-amber-400/60 text-slate-800 dark:text-slate-200 font-bold text-xs transition flex items-center justify-center gap-2 shadow-xs"
                >
                  <MessageCircle className="w-4 h-4 text-[#0EA5E9] shrink-0" />
                  <span>Discuter avec l&apos;administrateur (+225 05 00 07 50 55)</span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </a>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
