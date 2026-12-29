import React, { useState } from 'react';
import {
  Bell,
  BellRing,
  BellOff,
  CheckCircle2,
  Clock,
  Sparkles,
  ShieldCheck,
  Send,
  X,
  AlertCircle,
  ExternalLink,
  Volume2,
  RefreshCw,
  Lock,
  Settings2,
  Zap,
  Info,
  Vibrate,
  VolumeX
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { useNotificationAlerts } from '../context/NotificationAlertContext';
import { playNotificationSound, triggerMobileVibration } from '../utils/sound';

interface PushNotificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  favoriteMatchIds: string[];
}

export const PushNotificationModal: React.FC<PushNotificationModalProps> = ({
  isOpen,
  onClose,
  favoriteMatchIds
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
    pushSoundEnabled,
    pushVibrationEnabled,
    setPushSoundEnabled,
    setPushVibrationEnabled,
    subscribe,
    unsubscribe,
    sendTestNotification,
    refreshStatus,
    requestPermissionManually
  } = usePushNotifications();

  const {
    inAppAlertsEnabled,
    alertFrequencyMinutes,
    soundEnabled,
    setInAppAlertsEnabled,
    setAlertFrequencyMinutes,
    setSoundEnabled,
    triggerTestAlert
  } = useNotificationAlerts();

  const [selectedFreq, setSelectedFreq] = useState<number>(alertFrequencyMinutes || 10);
  const [isCheckingPermission, setIsCheckingPermission] = useState<boolean>(false);
  const [unblockMessage, setUnblockMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleTogglePush = async () => {
    if (isSubscribed) {
      await unsubscribe();
    } else {
      await subscribe(favoriteMatchIds, user?.id, selectedFreq);
    }
  };

  const handleFrequencyChange = (freq: number) => {
    setSelectedFreq(freq);
    setAlertFrequencyMinutes(freq);
    if (isSubscribed) {
      subscribe(favoriteMatchIds, user?.id, freq);
    }
  };

  const handleCheckAndUnblock = async () => {
    setIsCheckingPermission(true);
    setUnblockMessage(null);
    try {
      const perm = await requestPermissionManually();
      await refreshStatus();
      if (perm === 'granted') {
        setUnblockMessage('Autorisation accordée ! Les notifications système sont débloquées.');
        await subscribe(favoriteMatchIds, user?.id, selectedFreq);
      } else if (perm === 'denied') {
        setUnblockMessage('Le navigateur a encore le statut "Bloqué". Suivez les étapes 1 et 2 ci-dessous dans la barre d\'adresse, ou activez l\'alerte sonore de secours.');
      } else {
        setUnblockMessage('Statut mis à jour. Cliquez sur "Activer les notifications".');
      }
    } catch {
      setUnblockMessage('Vérification effectuée. Suivez les étapes de déblocage ci-dessous.');
    } finally {
      setIsCheckingPermission(false);
    }
  };

  const handleOpenStandalone = () => {
    // Ouvre l'URL dans un nouvel onglet sans iframe pour permettre le pop-up Chrome natif
    try {
      window.open(window.location.href, '_blank');
    } catch {
      window.location.href = window.location.href;
    }
  };

  const handleTestSoundAndVibration = () => {
    playNotificationSound();
    triggerMobileVibration([200, 100, 200]);
    triggerTestAlert(
      '🔔 Test Sonore & Visuel 10 Minutes',
      'Votre carillon d\'alerte et la vibration fonctionnent à merveille ! Vous recevrez cette alerte toutes les 10 minutes.'
    );
  };

  const isBlocked = permission === 'denied';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="w-full max-w-lg max-h-[92vh] flex flex-col bg-white/95 dark:bg-[#061329] rounded-3xl shadow-2xl border border-sky-200/80 dark:border-blue-800/60 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête */}
        <div className="p-5 bg-gradient-to-r from-[#020817] via-[#061329] to-[#1D4ED8] border-b border-amber-400/35 text-white relative shrink-0">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/15 border border-amber-300/35 backdrop-blur-xs flex items-center justify-center text-amber-200 shadow-inner">
              <BellRing className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded-full">
                  Centre d&apos;Alertes
                </span>
                <span className="text-[10px] font-bold text-amber-300 bg-black/25 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Zap className="w-3 h-3" />
                  <span>Toutes les 10 minutes</span>
                </span>
              </div>
              <h2 className="text-lg font-black text-white mt-0.5 tracking-tight">
                Alertes &amp; Notifications Directes
              </h2>
            </div>
          </div>
        </div>

        {/* Corps avec scroll si nécessaire */}
        <div className="p-4 sm:p-5 space-y-4 text-xs overflow-y-auto">
          {/* Section 1 : Choix de la Fréquence des Alertes (Toutes les 10 minutes) */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#081736] border border-sky-200/70 dark:border-blue-800/60 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-black text-slate-900 dark:text-white text-xs sm:text-sm flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#0EA5E9] dark:text-amber-300" />
                <span>Fréquence des Alertes :</span>
              </span>
              <span className="text-[10px] bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold px-2 py-0.5 rounded-full">
                {selectedFreq === 10 ? '⚡ 10 min (Demandé)' : `${selectedFreq} min`}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                onClick={() => handleFrequencyChange(10)}
                className={`p-2.5 rounded-xl border text-center transition flex flex-col items-center gap-1 ${
                  selectedFreq === 10
                    ? 'border-amber-300/60 bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-sm'
                    : 'border-sky-200/70 dark:border-blue-800/60 bg-white dark:bg-[#061329] text-slate-700 dark:text-slate-300 hover:border-amber-400/60'
                }`}
              >
                <span className="text-[11px] font-black">Chaque 10 min</span>
                <span className={`text-[9px] ${selectedFreq === 10 ? 'text-amber-100' : 'text-slate-400'}`}>
                  Nouveaux coupons &amp; matchs
                </span>
              </button>

              <button
                onClick={() => handleFrequencyChange(15)}
                className={`p-2.5 rounded-xl border text-center transition flex flex-col items-center gap-1 ${
                  selectedFreq === 15
                    ? 'border-amber-300/60 bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-sm'
                    : 'border-sky-200/70 dark:border-blue-800/60 bg-white dark:bg-[#061329] text-slate-700 dark:text-slate-300 hover:border-amber-400/60'
                }`}
              >
                <span className="text-[11px] font-black">Chaque 15 min</span>
                <span className={`text-[9px] ${selectedFreq === 15 ? 'text-amber-100' : 'text-slate-400'}`}>
                  Équilibré
                </span>
              </button>

              <button
                onClick={() => handleFrequencyChange(30)}
                className={`p-2.5 rounded-xl border text-center transition flex flex-col items-center gap-1 ${
                  selectedFreq === 30
                    ? 'border-amber-300/60 bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-sm'
                    : 'border-sky-200/70 dark:border-blue-800/60 bg-white dark:bg-[#061329] text-slate-700 dark:text-slate-300 hover:border-amber-400/60'
                }`}
              >
                <span className="text-[11px] font-black">30 min avant</span>
                <span className={`text-[9px] ${selectedFreq === 30 ? 'text-amber-100' : 'text-slate-400'}`}>
                  Coup d&apos;envoi favori
                </span>
              </button>
            </div>
          </div>

          {/* Section 2 : Explication du blocage & Solution de Déblocage */}
          {isBlocked && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-400 dark:border-amber-700 text-amber-900 dark:text-amber-200 space-y-3">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-400/40">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-black text-xs sm:text-sm text-amber-950 dark:text-amber-100">
                    Pourquoi la notification est bloquée ?
                  </h4>
                  <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5 leading-relaxed">
                    Votre navigateur (Chrome sur Android ou autre) a enregistré le statut <strong>« Bloqué »</strong>, ou le site est ouvert dans un cadre aperçu qui bloque les fenêtres d&apos;autorisation.
                  </p>
                </div>
              </div>

              {/* Guide de déblocage pas à pas */}
              <div className="p-3 rounded-xl bg-white/85 dark:bg-[#061329]/90 border border-amber-300 dark:border-amber-800 space-y-2 text-[11px] text-slate-700 dark:text-slate-300">
                <span className="font-black text-slate-900 dark:text-white block uppercase tracking-wider text-[10px]">
                  🔓 Comment débloquer en 3 étapes simples :
                </span>
                <div className="space-y-1.5 pl-1">
                  <div className="flex items-start gap-2">
                    <span className="w-4 h-4 rounded-full bg-[#0B204A] text-amber-200 flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">1</span>
                    <span>Appuyez sur l&apos;icône <strong>Cadenas 🔒</strong> ou <strong>Paramètres du site</strong> tout en haut dans la barre d&apos;adresse de votre navigateur.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="w-4 h-4 rounded-full bg-[#0B204A] text-amber-200 flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">2</span>
                    <span>Appuyez sur <strong>« Autorisations »</strong> ou <strong>« Notifications »</strong> puis choisissez <strong>« Autoriser »</strong>.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="w-4 h-4 rounded-full bg-[#0EA5E9] text-white flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">3</span>
                    <span>Revenez ici et appuyez sur le bouton ci-dessous <strong>« Vérifier &amp; Réactiver »</strong>.</span>
                  </div>
                </div>
              </div>

              {/* Boutons d'action pour débloquer */}
              <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
                <button
                  onClick={handleCheckAndUnblock}
                  disabled={isCheckingPermission}
                  className="w-full sm:flex-1 py-2.5 px-3 rounded-xl bg-[#0B204A] hover:bg-[#1D4ED8] text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCheckingPermission ? 'animate-spin' : ''}`} />
                  <span>{isCheckingPermission ? 'Vérification...' : '🔄 Vérifier & Réactiver'}</span>
                </button>

                <button
                  onClick={handleOpenStandalone}
                  className="w-full sm:flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95"
                  title="Ouvrir dans un nouvel onglet plein écran pour afficher le pop-up d'autorisation"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>🌐 Ouvrir plein écran</span>
                </button>
              </div>

              {unblockMessage && (
                <div className="p-2.5 rounded-xl bg-white dark:bg-[#061329] border border-amber-300 dark:border-amber-800 text-[11px] font-bold text-slate-800 dark:text-slate-200">
                  {unblockMessage}
                </div>
              )}
            </div>
          )}

          {/* Section 3 : Système de Secours Garanti (Alertes In-App Sonores & Visuelles) */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-sky-50 via-white to-amber-50/40 dark:from-[#081736] dark:via-[#061329] dark:to-[#0B204A] border-2 border-sky-500/60 dark:border-blue-700/70 space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0 border border-sky-500/30">
                  <Volume2 className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-black text-xs sm:text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>Alerte Sonore &amp; Visuelle dans l&apos;App (10 min)</span>
                    <span className="text-[9px] bg-sky-400 text-slate-950 font-black px-1.5 py-0.2 rounded-md">
                      100% Garanti
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Fonctionne même si le navigateur bloque le Web Push !
                  </p>
                </div>
              </div>

              <button
                onClick={() => setInAppAlertsEnabled(!inAppAlertsEnabled)}
                className={`w-12 h-6 rounded-full transition-colors relative flex items-center p-0.5 ${
                  inAppAlertsEnabled ? 'bg-sky-500' : 'bg-slate-300 dark:bg-blue-950'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform ${
                    inAppAlertsEnabled ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              Toutes les {selectedFreq} minutes, un carillon sonore retentit, le téléphone vibre et une bannière s&apos;affiche avec le dernier coupon 1xBet vérifié (ex: code <strong>UD3UL</strong>) et les alertes de coup d&apos;envoi.
            </p>

            <div className="flex items-center justify-between pt-1 border-t border-slate-200 dark:border-blue-800/60">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSoundEnabled(!soundEnabled)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black border transition flex items-center gap-1 ${
                    soundEnabled
                      ? 'bg-[#0B204A] border-amber-300/40 text-amber-200'
                      : 'bg-slate-100 dark:bg-[#081736] border-slate-300 dark:border-blue-800/60 text-slate-500 dark:text-slate-300'
                  }`}
                >
                  <Volume2 className="w-3 h-3" />
                  <span>Son : {soundEnabled ? 'Activé' : 'Muet'}</span>
                </button>
              </div>

              <button
                onClick={handleTestSoundAndVibration}
                className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-xs transition active:scale-95"
              >
                <Send className="w-3 h-3" />
                <span>Tester le son &amp; l&apos;alerte</span>
              </button>
            </div>
          </div>

          {/* Section 4 : Web Push Standard (si supporté et non bloqué) */}
          {!isBlocked && isSupported && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#081736] border border-sky-200/70 dark:border-blue-800/60 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-extrabold text-slate-900 dark:text-white block text-sm">
                    {isSubscribed ? 'Notifications Web Push Actives' : 'Activer le Web Push Système'}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isSubscribed
                      ? `${favoriteMatchIds.length} match(s) favori(s) sous surveillance ⏰`
                      : 'Recevez les alertes système même si l\'application est fermée'}
                  </span>
                </div>

                <button
                  onClick={handleTogglePush}
                  disabled={isLoading}
                  className={`px-4 py-2 rounded-xl text-xs font-black transition-all shadow-xs flex items-center gap-1.5 ${
                    isSubscribed
                      ? 'bg-[#0B204A] hover:bg-[#1D4ED8] text-amber-200 border border-blue-700/60'
                      : 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] text-white'
                  }`}
                >
                  {isLoading ? (
                    <span className="animate-spin text-sm">⏳</span>
                  ) : isSubscribed ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Désactiver</span>
                    </>
                  ) : (
                    <>
                      <Bell className="w-4 h-4" />
                      <span>Activer</span>
                    </>
                  )}
                </button>
              </div>

              {/* Réglages son & vibration pour les notifications système Android flottantes */}
              <div className="pt-2 border-t border-slate-200 dark:border-blue-800/60 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void setPushSoundEnabled(!pushSoundEnabled)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black border flex items-center gap-1.5 transition ${
                    pushSoundEnabled
                      ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-[#061329] border-slate-300 dark:border-blue-800/60 text-slate-500'
                  }`}
                >
                  {pushSoundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  <span>Sonnerie Push : {pushSoundEnabled ? 'Activée' : 'Muette'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void setPushVibrationEnabled(!pushVibrationEnabled)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black border flex items-center gap-1.5 transition ${
                    pushVibrationEnabled
                      ? 'bg-amber-500/15 border-amber-400/50 text-amber-700 dark:text-amber-300'
                      : 'bg-slate-100 dark:bg-[#061329] border-slate-300 dark:border-blue-800/60 text-slate-500'
                  }`}
                >
                  <Vibrate className="w-3.5 h-3.5" />
                  <span>Vibration : {pushVibrationEnabled ? 'Activée' : 'Désactivée'}</span>
                </button>
              </div>

              {isSubscribed && (
                <div className="pt-2 border-t border-slate-200 dark:border-blue-800/60 flex items-center justify-between">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-sky-500" />
                    <span>Notifications flottantes connectées</span>
                  </span>

                  <button
                    onClick={() => sendTestNotification(user?.id)}
                    disabled={isTesting}
                    className="px-3 py-1.5 rounded-lg bg-sky-500/15 dark:bg-[#0B204A] text-[#0284C7] dark:text-amber-200 font-bold hover:opacity-90 transition text-[11px] flex items-center gap-1.5"
                  >
                    <Send className={`w-3 h-3 ${isTesting ? 'animate-spin' : ''}`} />
                    <span>{isTesting ? 'Envoi...' : 'Tester Push'}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Feedback & Erreurs */}
          {testFeedback && (
            <div className="p-3 rounded-xl bg-sky-50 dark:bg-[#0B204A] border border-sky-300 text-sky-800 dark:text-sky-300 text-[11px] font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-sky-500 shrink-0" />
              <span>{testFeedback}</span>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 text-rose-800 dark:text-rose-300 text-[11px] font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Pied de page */}
        <div className="p-4 bg-slate-50 dark:bg-[#040E24] border-t border-sky-200/80 dark:border-blue-800/60 flex items-center justify-between shrink-0">
          <span className="text-[10px] text-slate-500 dark:text-sky-200/75">
            Alerte automatique toutes les {selectedFreq} min
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-200/80 dark:bg-[#081736] text-slate-800 dark:text-slate-200 font-extrabold hover:bg-sky-100 dark:hover:bg-[#0B204A] transition text-xs"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
