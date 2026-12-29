import React from 'react';
import {
  BellRing,
  CheckCircle2,
  Send,
  Sparkles,
  ChevronRight,
  Clock,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { useAuth } from '../context/AuthContext';

interface PushNotificationBannerProps {
  favoriteMatchIds: string[];
  onOpenSettingsModal?: () => void;
}

export const PushNotificationBanner: React.FC<PushNotificationBannerProps> = ({
  favoriteMatchIds,
  onOpenSettingsModal
}) => {
  const { user } = useAuth();
  const {
    isSupported,
    permission,
    isSubscribed,
    isLoading,
    isTesting,
    error,
    testFeedback,
    subscribe,
    sendTestNotification
  } = usePushNotifications();

  if (!isSupported) {
    return null; // Pas de support push, ne pas encombrer l'écran
  }

  const handleActivate = async () => {
    if (permission === 'denied') {
      onOpenSettingsModal?.();
      return;
    }
    await subscribe(favoriteMatchIds, user?.id);
  };

  if (permission === 'denied') {
    return (
      <div
        onClick={onOpenSettingsModal}
        className="p-3.5 sm:p-4 rounded-2xl bg-amber-950/80 border-2 border-amber-500/40 text-white shadow-sm flex items-center justify-between gap-3 cursor-pointer hover:border-amber-400 transition"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30">
            <AlertCircle className="w-5 h-5 text-amber-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-black text-amber-300">
                Notifications bloquées par le navigateur
              </span>
              <span className="text-[10px] font-bold bg-amber-500 text-slate-950 px-2 py-0.2 rounded-full">
                À débloquer
              </span>
            </div>
            <p className="text-[11px] text-slate-300 truncate">
              Appuyez ici pour débloquer en 3 étapes ou activer le carillon 10 minutes.
            </p>
          </div>
        </div>

        <button
          onClick={(e) => {
            e.stopPropagation();
            onOpenSettingsModal?.();
          }}
          className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shrink-0 flex items-center gap-1 shadow-sm"
        >
          <span>Débloquer</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  if (isSubscribed) {
    return (
      <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-[#020817] via-[#061329] to-[#081736] border border-sky-500/45 text-white shadow-sm flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center shrink-0 border border-sky-500/30">
            <BellRing className="w-5 h-5 text-sky-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-black text-white">
                Alertes Matchs 30 min Actives
              </span>
              <span className="text-[10px] font-bold text-sky-300 bg-[#0B204A] px-2 py-0.5 rounded-full border border-sky-500/35 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-sky-400" />
                <span>{favoriteMatchIds.length} favori(s) surveillé(s)</span>
              </span>
            </div>
            <p className="text-[11px] text-sky-100/75 truncate">
              Notification push programmée 30 minutes avant chaque coup d&apos;envoi.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => sendTestNotification(user?.id)}
            disabled={isTesting}
            className="px-2.5 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 text-[11px] font-bold border border-sky-500/40 transition flex items-center gap-1"
            title="Envoyer une notification push test"
          >
            <Send className={`w-3 h-3 ${isTesting ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{isTesting ? 'Envoi...' : 'Tester'}</span>
          </button>

          {onOpenSettingsModal && (
            <button
              onClick={onOpenSettingsModal}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white transition"
              title="Configurer les alertes"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    );
  }

  // Si pas encore abonné
  return (
    <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-[#020817] via-[#061329] to-[#0B204A] border border-amber-400/35 text-white shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0 border border-amber-300/35">
          <Clock className="w-5 h-5 text-amber-300 animate-pulse" />
        </div>
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-black text-white">
              Alerte Coup d&apos;Envoi à T-30 minutes
            </span>
            <span className="text-[10px] font-bold text-amber-300 bg-black/25 px-2 py-0.5 rounded-full border border-amber-400/35">
              Web Push
            </span>
          </div>
          <p className="text-[11px] text-sky-100/85 leading-snug">
            Recevez une alerte push 30 min avant chaque match marqué d&apos;une étoile ⭐ avec son pronostic IA 99%.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
        <button
          onClick={handleActivate}
          disabled={isLoading}
          className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] border border-amber-300/40 text-white text-xs font-black shadow-md shadow-blue-900/25 flex items-center gap-1.5 transition disabled:opacity-50"
        >
          <BellRing className="w-3.5 h-3.5" />
          <span>{isLoading ? 'Activation...' : 'Activer les alertes 30 min'}</span>
        </button>

        {onOpenSettingsModal && (
          <button
            onClick={onOpenSettingsModal}
            className="p-2 rounded-xl bg-[#081736] text-sky-200 hover:text-white transition border border-blue-800/60"
            title="Détails"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};
