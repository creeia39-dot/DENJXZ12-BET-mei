import React, { useState } from 'react';
import {
  Download,
  Smartphone,
  ShieldCheck,
  Check,
  Copy,
  Globe,
  MessageCircle,
  HelpCircle,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { ADMIN_WHATSAPP_URL } from '../types';
import { PWAInstallModal } from './PWAInstallModal';
import { AppLogo } from './AppLogo';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const DownloadAppBanner: React.FC = () => {
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [showInstructions, setShowInstructions] = useState<boolean>(false);
  const [showPWAModal, setShowPWAModal] = useState<boolean>(false);

  const { isInstalled, isInstallable, isAndroid, installUrl, chromeIntentUrl, install } =
    usePWAInstall();

  const handlePrimaryInstall = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowPWAModal(true);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(installUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
    } catch {
      setCopiedLink(false);
    }
  };

  if (isInstalled) {
    return null;
  }

  return (
    <>
      <div className="rounded-3xl bg-gradient-to-br from-[#020817] via-[#061329] to-[#0B204A] text-white p-6 sm:p-7 shadow-xl border border-amber-400/40 space-y-5 relative overflow-hidden">
        <div className="absolute -right-6 -bottom-6 opacity-10 pointer-events-none">
          <Smartphone className="w-56 h-56 text-white" />
        </div>

        <div className="relative z-10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="bg-amber-400 text-slate-950 font-black text-[10px] tracking-wider uppercase px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1">
                <Download className="w-3.5 h-3.5" />
                APPLICATION OFFICIELLE
              </span>
              <span className="bg-[#081736] text-amber-200 font-semibold text-[11px] px-2.5 py-1 rounded-full border border-amber-400/30 font-mono">
                Android &amp; iPhone PWA
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-sky-300 font-bold">
              <ShieldCheck className="w-4 h-4" />
              <span>Installation sécurisée</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <AppLogo size="lg" className="shrink-0" />
            <div>
              <h2 className="text-xl sm:text-2xl font-black tracking-tight leading-snug">
                DENJXZ12 BET — Installer sur votre Téléphone
              </h2>
              <p className="text-xs sm:text-sm text-sky-100/85 max-w-2xl leading-relaxed mt-0.5">
                Installez DENJXZ12 BET directement sur votre écran d&apos;accueil Android ou iPhone sans fichier APK bloqué par le téléphone.
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handlePrimaryInstall}
              className="px-5 py-3 rounded-2xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] border border-amber-300/40 text-white font-black text-xs transition flex items-center gap-2.5 shadow-lg shadow-blue-900/30 shrink-0 active:scale-95"
            >
              <Smartphone className="w-4 h-4 text-white" />
              <span>
                {isInstallable
                  ? "Installer l'application maintenant"
                  : "Installer sur Android & iPhone"}
              </span>
            </button>

            {isAndroid ? (
              <a
                href={chromeIntentUrl}
                className="px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-amber-200 text-slate-950 font-black text-xs transition flex items-center gap-2.5 shadow-lg shadow-amber-500/20 shrink-0"
              >
                <Globe className="w-4 h-4 text-slate-950" />
                <span>Ouvrir dans Google Chrome</span>
              </a>
            ) : null}

            <button
              type="button"
              onClick={handleCopyLink}
              className="px-4 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-extrabold text-xs transition flex items-center gap-2 border border-white/15 backdrop-blur-xs shrink-0"
            >
              {copiedLink ? (
                <>
                  <Check className="w-4 h-4 text-sky-400" />
                  <span>Lien copié !</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-amber-300" />
                  <span>Copier le lien mobile</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowInstructions(!showInstructions)}
              className="px-3.5 py-3 rounded-2xl bg-black/35 hover:bg-black/55 text-amber-200 text-xs font-bold transition flex items-center gap-1.5 border border-amber-400/25 shrink-0"
            >
              <HelpCircle className="w-3.5 h-3.5 text-amber-300" />
              <span>Comment installer ?</span>
              {showInstructions ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {showInstructions && (
            <div className="bg-[#040E24]/85 border border-blue-800/60 rounded-2xl p-4 sm:p-5 space-y-3 text-xs animate-in fade-in duration-200">
              <h4 className="font-black text-amber-300 flex items-center gap-2 text-xs uppercase tracking-wide">
                <span>Étapes simples pour installer DENJXZ12 BET sur votre téléphone :</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-[#081736] border border-blue-800/60 space-y-1">
                  <span className="w-5 h-5 rounded-full bg-[#0EA5E9] text-white font-black text-[11px] flex items-center justify-center">
                    1
                  </span>
                  <div className="font-bold text-white text-xs">Ouvrir le lien</div>
                  <p className="text-[11px] text-sky-100/75">
                    Ouvrez le lien officiel dans <strong>Google Chrome</strong> (Android) ou <strong>Safari</strong> (iPhone).
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-[#081736] border border-blue-800/60 space-y-1">
                  <span className="w-5 h-5 rounded-full bg-[#0EA5E9] text-white font-black text-[11px] flex items-center justify-center">
                    2
                  </span>
                  <div className="font-bold text-white text-xs">Menu du navigateur</div>
                  <p className="text-[11px] text-sky-100/75">
                    Sur Chrome touchez <strong>⋮</strong> puis <strong>Installer l&apos;application</strong>. Sur Safari touchez <strong>Partager</strong>.
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-[#081736] border border-blue-800/60 space-y-1">
                  <span className="w-5 h-5 rounded-full bg-[#0EA5E9] text-white font-black text-[11px] flex items-center justify-center">
                    3
                  </span>
                  <div className="font-bold text-white text-xs">Confirmer l&apos;ajout</div>
                  <p className="text-[11px] text-sky-100/75">
                    L&apos;icône officielle DENJXZ12 BET apparaît sur votre écran d&apos;accueil en plein écran.
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-blue-800/60 flex items-center justify-between text-[11px] text-sky-100/75">
                <span>Besoin d&apos;aide pour l&apos;installation ?</span>
                <a
                  href={ADMIN_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sky-400 hover:underline flex items-center gap-1 font-bold"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Assistance WhatsApp directe</span>
                </a>
              </div>
            </div>
          )}
        </div>
      </div>

      <PWAInstallModal
        isOpen={showPWAModal}
        onClose={() => setShowPWAModal(false)}
      />
    </>
  );
};
