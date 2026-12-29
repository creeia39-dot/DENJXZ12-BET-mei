import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  Clock,
  MessageCircle,
  RefreshCw,
  LogOut,
  ExternalLink,
  ShieldCheck,
  AlertOctagon,
  Mail,
  PauseCircle,
  CalendarClock,
} from 'lucide-react';
import { ADMIN_WHATSAPP_NUMBER, ADMIN_WHATSAPP_URL } from '../types';
import { OPENING_LOGO_SRC } from './OpeningSplashScreen';
import { formatAbidjanDateTime } from '../utils/vipPricing';

export const PendingApprovalView: React.FC = () => {
  const { user, refreshUser, logout, vipConfig, effectiveVipPlans, isVipPurchaseEnabled } = useAuth();
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('vip-30d');

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refreshUser();
    setTimeout(() => setIsRefreshing(false), 800);
  };

  const getWhatsAppLinkForPlan = (planLabel: string, priceFCFA: number) => {
    const userEmail = user?.email || '';
    const userName = user?.name || '';
    const text = `Bonjour DENJXZ12, je viens de votre application et j'aimerais activer mon compte.\n\n👤 Mon Nom : ${userName}\n📧 Mon Email : ${userEmail}\n💳 Formule choisie : ${planLabel} (${priceFCFA.toLocaleString('fr-FR')} FCFA)`;
    return `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
  };

  const isSuspended = user?.status === 'SUSPENDED';
  const scheduledText =
    vipConfig.autoReactivateEnabled && vipConfig.reactivationScheduledAt
      ? formatAbidjanDateTime(vipConfig.reactivationScheduledAt)
      : null;

  return (
    <div className="min-h-screen bg-[#020817]/90 text-slate-100 flex items-center justify-center p-4 py-8">
      <div className="bg-[#061329]/95 border border-sky-400/40 rounded-3xl p-6 sm:p-8 max-w-2xl w-full shadow-2xl space-y-6 backdrop-blur-xl">
        {/* En-tête Statut En Attente ou Suspendu */}
        <div className="text-center space-y-3">
          <div className="flex items-center justify-center gap-3">
            <img
              src={OPENING_LOGO_SRC}
              alt="DENJXZ12 BET"
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-2xl object-cover border-2 border-amber-400/60 shadow-lg"
            />
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-inner ${
                isSuspended
                  ? 'bg-rose-500/20 text-rose-400'
                  : 'bg-amber-500/20 text-amber-400 animate-pulse'
              }`}
            >
              {isSuspended ? <AlertOctagon className="w-6 h-6" /> : <Clock className="w-6 h-6" />}
            </div>
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-xs font-black uppercase">
            <span>
              {isSuspended
                ? "Compte Désactivé par l'administrateur"
                : "Statut : Vérification du compte"}
            </span>
          </div>

          <h2 className="text-xl sm:text-2xl font-black text-white">
            Bonjour {user?.name || 'Parieur'} 👋
          </h2>

          <div className="bg-[#040E24]/90 border border-blue-800/60 rounded-2xl p-4 text-xs sm:text-sm text-slate-300 max-w-lg mx-auto leading-relaxed space-y-2">
            <p>
              Votre compte (<span className="font-bold text-white font-mono">{user?.email}</span>) est actuellement{' '}
              <strong className="text-amber-400">{isSuspended ? 'suspendu' : 'en cours de vérification'}</strong>.
            </p>
            <p className="text-amber-200/90 text-xs">
              {isVipPurchaseEnabled
                ? "Choisissez une formule ci-dessous puis contactez l'administrateur sur WhatsApp pour activer votre accès."
                : "Les paiements et nouvelles souscriptions VIP sont temporairement suspendus. Votre inscription reste bien enregistrée."}
            </p>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#040E24] border border-blue-800/60 text-[11px] text-slate-300">
            <Mail className="w-3.5 h-3.5 text-amber-400" />
            <span>Administrateur :</span>
            <strong className="text-white font-bold">DENJXZ12</strong>
          </div>
        </div>

        {/* Mode Suspendu vs Mode Actif */}
        {!isVipPurchaseEnabled ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-gradient-to-br from-[#0B204A]/90 to-[#040E24] border border-amber-400/45 p-4 sm:p-5 space-y-3 text-left">
              <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-amber-300">
                <PauseCircle className="w-4 h-4 shrink-0" />
                <span>Souscriptions &amp; Paiements VIP suspendus</span>
              </span>

              <p className="text-xs text-sky-100/85 leading-relaxed">
                {vipConfig.suspensionMessage}
              </p>

              {scheduledText && (
                <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
                  <CalendarClock className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Réouverture programmée : {scheduledText} (Abidjan)</span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-black uppercase tracking-wider text-amber-200/80">
                Tarifs permanents des abonnements VIP :
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {effectiveVipPlans.map((plan) => (
                  <div
                    key={plan.id}
                    className="p-3.5 rounded-2xl bg-[#040E24]/85 border border-blue-800/50 space-y-1"
                  >
                    <span className="font-extrabold text-xs text-white block truncate">
                      {plan.emoji ? `${plan.emoji} ` : ''}{plan.label}
                    </span>
                    <span className="text-sm font-black text-amber-300 font-mono block">
                      {plan.basePriceFCFA.toLocaleString('fr-FR')} FCFA
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-amber-200/80">
                Choisissez votre formule VIP :
              </span>
              <span className="text-[11px] font-bold text-sky-300 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Tarifs officiels permanents</span>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {effectiveVipPlans.map((plan) => {
                const isSelected = selectedPlanId === plan.id;
                const priceFCFA = plan.basePriceFCFA;
                const link = getWhatsAppLinkForPlan(plan.label, priceFCFA);

                return (
                  <div
                    key={plan.id}
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={`p-3.5 rounded-2xl cursor-pointer transition border relative flex flex-col justify-between ${
                      isSelected
                        ? 'bg-[#0EA5E9]/20 border-amber-400 shadow-md'
                        : 'bg-[#040E24]/80 border-blue-800/50 hover:border-sky-600'
                    }`}
                  >
                    {plan.isPopular && (
                      <span className="absolute -top-2 right-3 bg-amber-400 text-slate-950 text-[9px] font-black uppercase px-2 py-0.5 rounded-full shadow-xs">
                        ⭐ POPULAIRE
                      </span>
                    )}

                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-extrabold text-xs sm:text-sm text-white">
                          {plan.emoji ? `${plan.emoji} ` : ''}{plan.label}
                        </h4>
                        <span className="text-sm font-black text-amber-300 font-mono shrink-0">
                          {priceFCFA.toLocaleString('fr-FR')} FCFA
                        </span>
                      </div>

                      {plan.features && plan.features.length > 0 ? (
                        <ul className="space-y-1 text-[11px] text-slate-300">
                          {plan.features.map((feat, idx) => (
                            <li key={idx}>• {feat}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[11px] text-slate-400">{plan.description}</p>
                      )}
                    </div>

                    <div className="mt-3 pt-2 border-t border-blue-900/60 flex items-center justify-between">
                      <span className="text-[10px] font-bold text-slate-400">
                        {plan.badgeText || (plan.durationDays ? `${plan.durationDays} j` : 'VIP')}
                      </span>

                      <a
                        href={link}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="px-2.5 py-1 rounded-lg bg-[#0EA5E9] hover:bg-[#38BDF8] text-white text-[10px] font-black flex items-center gap-1 transition"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>Commander</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Contact Admin WhatsApp */}
        <div className="bg-sky-500/10 border border-sky-500/30 rounded-2xl p-4 sm:p-5 text-center space-y-3">
          <div className="flex items-center justify-center gap-2 text-sky-300 text-xs font-black uppercase">
            <MessageCircle className="w-4 h-4 text-amber-300" />
            <span>Contact Direct Administrateur DENJXZ12</span>
          </div>

          <p className="text-xs text-sky-100/85 max-w-md mx-auto">
            {isVipPurchaseEnabled
              ? "Envoyez un message sur WhatsApp au numéro officiel +225 05 00 07 50 55 pour activer votre accès avec la formule choisie."
              : "Besoin d'aide ? Contactez le support officiel sur WhatsApp au +225 05 00 07 50 55."}
          </p>

          <a
            href={ADMIN_WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-110 text-white font-extrabold text-sm shadow-xl shadow-sky-600/25 transition transform hover:scale-[1.02] active:scale-95 border border-amber-300/40"
          >
            <MessageCircle className="w-5 h-5" />
            <span>
              {isVipPurchaseEnabled
                ? "Contacter l'administrateur sur WhatsApp"
                : 'Support WhatsApp Administrateur'}
            </span>
            <ExternalLink className="w-4 h-4 opacity-75" />
          </a>
        </div>

        {/* Boutons d'Action Inférieurs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-blue-900/60">
          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="px-4 py-2.5 rounded-xl bg-[#081736] hover:bg-[#0B204A] text-white text-xs font-extrabold flex items-center gap-2 transition border border-blue-800/60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Actualiser le statut de mon compte</span>
          </button>

          <button
            onClick={logout}
            className="px-3 py-2 text-xs font-bold text-rose-400 hover:text-rose-300 transition flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Se déconnecter / Changer de compte</span>
          </button>
        </div>
      </div>
    </div>
  );
};
