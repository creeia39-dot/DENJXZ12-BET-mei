import React, { useState } from 'react';
import {
  Smartphone,
  CheckCircle2,
  Share,
  PlusSquare,
  X,
  Copy,
  Check,
  ExternalLink,
  Globe,
  AlertTriangle,
  Download
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { OPENING_LOGO_SRC } from './OpeningSplashScreen';

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;
  return <PWAInstallModalContent isOpen={isOpen} onClose={onClose} />;
};

const PWAInstallModalContent: React.FC<PWAInstallModalProps> = ({ onClose }) => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isMiBrowser,
    isChrome,
    isInIframe,
    isRestrictedPreview,
    isCookieGatedPreview,
    isRealChromeAndroid,
    installError,
    installUrl,
    chromeIntentUrl,
    installWithStatus
  } = usePWAInstall();
  const [installing, setInstalling] = useState(false);
  const [success, setSuccess] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(installUrl);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = installUrl;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleInstallClick = async () => {
    if (isInstallable) {
      setInstalling(true);
      setLocalError(null);
      const status = await installWithStatus();
      setInstalling(false);
      if (status === 'accepted') {
        setSuccess(true);
        setTimeout(() => {
          onClose();
        }, 2000);
      } else if (status === 'dismissed') {
        setLocalError("Installation annulée. Vous pouvez réessayer depuis le menu Chrome (⋮ → Installer l'application).");
      } else if (status === 'error' || status === 'unavailable') {
        setLocalError("Chrome n'a pas pu lancer l'installation native sur cette adresse. Suivez les étapes ci-dessous.");
      }
    } else if (isAndroid && (isMiBrowser || !isChrome || isInIframe || isRestrictedPreview)) {
      window.location.href = chromeIntentUrl;
    } else {
      window.open(installUrl, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white/95 dark:bg-[#061329] rounded-3xl overflow-hidden shadow-2xl border border-sky-200/80 dark:border-blue-800/60 text-slate-900 dark:text-white relative animate-in zoom-in-95 duration-200 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête */}
        <div className="bg-gradient-to-br from-[#020817] via-[#061329] to-[#1D4ED8] border-b border-amber-400/35 p-5 sm:p-6 text-white relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-white/10 p-0.5 border border-amber-300/45 shadow-lg flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src="/pwa-192x192.png"
                onError={(e) => { (e.currentTarget as HTMLImageElement).src = OPENING_LOGO_SRC; }}
                alt="DENJXZ12 BET"
                className="w-full h-full object-cover rounded-[14px]"
              />
            </div>

            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-400 text-slate-950">
                  Application Officielle Android &amp; iOS
                </span>
              </div>
              <h2 className="text-lg font-black tracking-tight leading-snug mt-1 text-white">
                DENJXZ12 BET
              </h2>
              <p className="text-xs text-sky-100/90 font-medium line-clamp-1">
                Pronostics Football &amp; FIFA · Accès instantané
              </p>
            </div>
          </div>
        </div>

        {/* Corps */}
        <div className="p-5 sm:p-6 space-y-4">
          {success ? (
            <div className="py-8 text-center space-y-2">
              <div className="w-16 h-16 rounded-full bg-sky-100 dark:bg-[#0B204A] text-sky-600 dark:text-sky-400 mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                Application installée avec succès !
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Retrouvez DENJXZ12 BET directement sur l&apos;écran d&apos;accueil de votre téléphone.
              </p>
            </div>
          ) : isInstalled ? (
            <div className="py-6 text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-sky-50 dark:bg-[#081736] text-[#0EA5E9] dark:text-amber-300 mx-auto flex items-center justify-center">
                <Smartphone className="w-8 h-8" />
              </div>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Application déjà installée
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Vous utilisez déjà DENJXZ12 BET en mode application autonome sur votre appareil.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-[#081736] text-xs font-bold"
              >
                Continuer
              </button>
            </div>
          ) : (
            <>
              {(localError || installError) && (
                <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/35 text-rose-900 dark:text-rose-200 text-xs font-medium leading-relaxed">
                  {localError || installError}
                </div>
              )}

              {(isCookieGatedPreview || isInIframe || isRestrictedPreview || isMiBrowser || (!isChrome && isAndroid)) && (
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/35 text-amber-900 dark:text-amber-200 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                    <span className="font-extrabold text-xs">
                      {isCookieGatedPreview
                        ? 'Lien d’aperçu protégé — installation Android bloquée par l’hébergeur'
                        : isInIframe || isRestrictedPreview
                        ? 'Ouvrez le lien public sur votre téléphone'
                        : 'Utilisez Google Chrome pour installer directement'}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
                    {isCookieGatedPreview
                      ? "Cette adresse d'aperçu AI Studio redirige les requêtes sans cookie vers /__cookie_check.html, ce qui empêche Google Chrome de générer l'APK Web (message « Impossible d'installer cette appli. »). Publiez l'application sur un domaine HTTPS public sans redirection d'authentification pour activer l'installation native complète."
                      : isInIframe || isRestrictedPreview
                      ? "L'aperçu intégré bloque le bouton d'installation système. Ouvrez le lien public officiel ci-dessous dans Google Chrome (Android) ou Safari (iPhone)."
                      : "Ce navigateur ne permet pas l'installation directe. Ouvrez le lien dans Google Chrome pour installer DENJXZ12 BET en un appui."}
                  </p>
                </div>
              )}

              {/* Action principale */}
              {isInstallable ? (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  disabled={installing}
                  className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] border border-amber-300/40 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-900/25 active:scale-95 transition"
                >
                  <Download className="w-5 h-5 text-amber-200" />
                  <span>
                    {installing
                      ? 'Installation en cours...'
                      : 'Installer DENJXZ12 BET maintenant'}
                  </span>
                </button>
              ) : isRealChromeAndroid ? (
                <div className="w-full py-3 px-4 rounded-2xl bg-sky-500/10 border border-sky-400/40 text-sky-900 dark:text-sky-100 text-xs font-semibold leading-relaxed">
                  Si Chrome n&apos;affiche pas encore la fenêtre automatique, touchez les <strong>3 points ⋮</strong> en haut à droite de Chrome puis <strong>« Installer l&apos;application »</strong> (ou <strong>« Ajouter à l&apos;écran d&apos;accueil »</strong>).
                </div>
              ) : isAndroid ? (
                <a
                  href={chromeIntentUrl}
                  className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] border border-amber-300/40 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-900/25 active:scale-95 transition text-center"
                >
                  <Globe className="w-5 h-5 shrink-0 text-amber-200" />
                  <span>Ouvrir dans Google Chrome &amp; Installer</span>
                </a>
              ) : (
                <a
                  href={installUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] border border-amber-300/40 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-900/25 active:scale-95 transition text-center"
                >
                  <ExternalLink className="w-5 h-5 shrink-0 text-amber-200" />
                  <span>Ouvrir le lien d&apos;installation dans le navigateur</span>
                </a>
              )}

              {/* Guide Android Chrome */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#081736] border border-sky-200/70 dark:border-blue-800/60 space-y-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-sky-500/15 text-[#0284C7] dark:text-sky-300 flex items-center justify-center shrink-0">
                    <Smartphone className="w-3.5 h-3.5" />
                  </div>
                  <span className="font-extrabold text-xs text-slate-900 dark:text-white">
                    Sur Android (Google Chrome) :
                  </span>
                </div>

                <ol className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 font-medium">
                  <li className="flex items-start gap-2">
                    <span className="w-4 h-4 rounded-full bg-[#0B204A] text-amber-200 font-black text-[9px] flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      Ouvrez le lien ci-dessous dans <strong>Google Chrome</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-4 h-4 rounded-full bg-[#0B204A] text-amber-200 font-black text-[9px] flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      Appuyez sur les <strong>3 points ⋮</strong> en haut à droite de Chrome.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-4 h-4 rounded-full bg-[#0EA5E9] text-white font-black text-[9px] flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <span>
                      Choisissez <strong>« Installer l&apos;application »</strong> puis confirmez <strong>Installer</strong>.
                    </span>
                  </li>
                </ol>
              </div>

              {/* Guide iPhone & iPad (Safari iOS) */}
              <div
                className={`p-3.5 rounded-2xl border space-y-2 ${
                  isIOS
                    ? 'bg-sky-50/70 dark:bg-[#081736] border-amber-400/50'
                    : 'bg-slate-50/70 dark:bg-[#081736] border-sky-200/70 dark:border-blue-800/60'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-black text-[#0284C7] dark:text-amber-300">
                  <Smartphone className="w-4 h-4" />
                  <span>Sur iPhone / iPad (Safari) :</span>
                </div>

                <ol className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200 font-medium">
                  <li className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded-full bg-sky-100 dark:bg-[#0B204A] text-[#0284C7] dark:text-amber-200 font-black text-[9px] flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span>
                      Ouvrez le lien dans <strong>Safari</strong> puis touchez <Share className="w-3.5 h-3.5 inline mx-0.5 text-[#0EA5E9] dark:text-amber-300" /> <strong>Partager</strong>.
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded-full bg-sky-100 dark:bg-[#0B204A] text-[#0284C7] dark:text-amber-200 font-black text-[9px] flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span>
                      Choisissez <PlusSquare className="w-3.5 h-3.5 inline mx-0.5 text-[#0EA5E9] dark:text-amber-300" /> <strong>Sur l&apos;écran d&apos;accueil</strong>.
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded-full bg-[#0EA5E9] text-white font-black text-[9px] flex items-center justify-center shrink-0">
                      3
                    </span>
                    <span>
                      Validez avec <strong>Ajouter</strong> en haut à droite.
                    </span>
                  </li>
                </ol>
              </div>

              {/* Lien public officiel à copier */}
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#081736] border border-sky-200/70 dark:border-blue-800/60 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-sky-200/75">
                    Lien public officiel de l&apos;application
                  </span>
                  <span className="text-[10px] text-sky-600 dark:text-sky-400 font-bold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse"></span>
                    Prêt sur mobile
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 p-2 rounded-xl bg-white dark:bg-[#040E24] border border-sky-200/70 dark:border-blue-800/60 text-xs font-mono text-slate-700 dark:text-slate-200 truncate select-all">
                    {installUrl}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className={`px-3 py-2 rounded-xl text-xs font-black transition flex items-center gap-1.5 shrink-0 ${
                      copiedLink
                        ? 'bg-sky-400 text-slate-950'
                        : 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] text-white shadow-sm'
                    }`}
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLink ? 'Copié !' : 'Copier'}</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 rounded-xl text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 text-xs font-semibold text-center transition"
              >
                Fermer
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
