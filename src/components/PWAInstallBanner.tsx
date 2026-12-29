import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallBannerProps {
  onOpenManualGuide: () => void;
}

/**
 * Proposition non intrusive d'installation PWA :
 * S'affiche UNIQUEMENT lorsque Google Chrome autorise réellement l'installation
 * via l'événement système `beforeinstallprompt` (aucune fausse fenêtre).
 */
export const PWAInstallBanner: React.FC<PWAInstallBannerProps> = ({ onOpenManualGuide }) => {
  const { isInstalled, isInstallable, isBannerDismissed, dismissBanner, install } =
    usePWAInstall();
  const [installing, setInstalling] = useState(false);

  if (isInstalled || !isInstallable || isBannerDismissed) {
    return null;
  }

  const handleInstall = async () => {
    setInstalling(true);
    const accepted = await install();
    setInstalling(false);
    if (!accepted) {
      onOpenManualGuide();
    }
  };

  return (
    <div
      role="region"
      aria-label="Installer DENJXZ12 BET"
      className="fixed bottom-[4.75rem] md:bottom-5 left-3 right-3 sm:left-auto sm:right-5 sm:max-w-sm z-40 rounded-2xl bg-[#061329]/95 border border-amber-400/45 shadow-2xl shadow-blue-950/60 backdrop-blur-md p-3 flex items-center gap-3 text-white animate-in fade-in slide-in-from-bottom-4 duration-300"
    >
      <img
        src="/pwa-192x192.png"
        alt="DENJXZ12 BET"
        className="w-11 h-11 rounded-xl border border-amber-300/40 object-cover shrink-0 shadow-sm"
      />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-black tracking-tight text-white truncate">
          Installer DENJXZ12 BET
        </p>
        <p className="text-[11px] text-sky-100/80 leading-tight line-clamp-1">
          Ouverture plein écran sur votre écran d&apos;accueil
        </p>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={handleInstall}
          disabled={installing}
          className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] border border-amber-300/40 text-white text-xs font-black flex items-center gap-1.5 transition active:scale-95 disabled:opacity-60 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{installing ? '...' : 'Installer'}</span>
        </button>
        <button
          type="button"
          onClick={dismissBanner}
          aria-label="Fermer la proposition d'installation"
          title="Plus tard"
          className="p-1.5 rounded-lg text-sky-200/70 hover:text-white hover:bg-white/10 transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
