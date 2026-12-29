import React from 'react';
import { Ticket, Gift, X, Volume2 } from 'lucide-react';
import { useNotificationAlerts } from '../context/NotificationAlertContext';

interface InAppNotificationBannerProps {
  onNavigateToTab?: (tab: 'coupon' | 'favorites' | 'fifa' | 'home') => void;
}

export const InAppNotificationBanner: React.FC<InAppNotificationBannerProps> = ({ onNavigateToTab }) => {
  const { activeAlert, dismissAlert } = useNotificationAlerts();

  if (!activeAlert) return null;

  const isBonus = activeAlert.type === 'bonus';

  const handleAction = () => {
    if (activeAlert.targetTab && onNavigateToTab) {
      onNavigateToTab(activeAlert.targetTab);
    }
    dismissAlert();
  };

  return (
    <div className="fixed top-4 left-4 right-4 max-w-lg mx-auto z-50 animate-in fade-in slide-in-from-top-4 duration-300">
      <div
        className={`relative overflow-hidden rounded-2xl text-white p-3.5 shadow-2xl border-2 backdrop-blur-md ${
          isBonus
            ? 'bg-gradient-to-r from-[#020817] via-[#0B204A] to-[#064E3B] border-amber-400/70'
            : 'bg-gradient-to-r from-[#020817] via-[#061329] to-[#1D4ED8] border-amber-400/50'
        }`}
      >
        <div className="absolute -top-10 -right-10 w-28 h-28 bg-amber-400/20 rounded-full blur-xl pointer-events-none" />

        <div className="relative z-10 flex items-start gap-3">
          {/* Logo officiel DENJXZ12 BET (jamais l'icône Chrome) */}
          <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-amber-300/60 shadow-md bg-[#04112E]">
            <img
              src="/icon-192.png"
              alt="DENJXZ12 BET"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] uppercase font-black tracking-wider text-amber-300 flex items-center gap-1 min-w-0 truncate">
                <Volume2 className="w-3 h-3 text-amber-300 shrink-0" />
                <span className="truncate">{activeAlert.title}</span>
              </span>
              <span className="text-[10px] font-mono text-sky-200/80 shrink-0">{activeAlert.timestamp}</span>
            </div>

            <p className="text-xs font-semibold text-slate-100 leading-snug">
              {activeAlert.body}
            </p>

            {isBonus && (
              <div className="pt-1.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAction}
                  className="px-3 py-1 rounded-lg bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-sm transition active:scale-95"
                >
                  <Gift className="w-3.5 h-3.5" />
                  <span>Choisir mon match</span>
                </button>
              </div>
            )}

            {!isBonus && activeAlert.couponCode && (
              <div className="pt-1.5 flex items-center gap-2">
                <div className="px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-300 font-mono font-black text-xs">
                  Code : {activeAlert.couponCode}
                </div>
                {activeAlert.odds && (
                  <span className="text-xs font-bold text-amber-300">
                    Cote {Number(activeAlert.odds).toFixed(2)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleAction}
                  className="ml-auto px-3 py-1 rounded-lg bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] border border-amber-300/40 text-white font-black text-xs flex items-center gap-1 shadow-sm transition active:scale-95"
                >
                  <Ticket className="w-3.5 h-3.5" />
                  <span>Voir Coupon</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={dismissAlert}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 transition shrink-0"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
