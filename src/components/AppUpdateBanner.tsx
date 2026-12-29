import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, Sparkles, X } from 'lucide-react';
import { INITIAL_APP_VERSION } from '../types';
import {
  applyPwaUpdateNow,
  PwaUpdateStatus,
  subscribePwaUpdateStatus,
} from '../utils/pwaUpdateManager';
import type { AppUpdateInfo } from './AppUpdateView';

interface AppUpdateBannerProps {
  onOpenUpdates: () => void;
}

export const AppUpdateBanner: React.FC<AppUpdateBannerProps> = ({ onOpenUpdates }) => {
  const [apkUpdateInfo, setApkUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [pwaStatus, setPwaStatus] = useState<PwaUpdateStatus | null>(null);
  const [dismissedKey, setDismissedKey] = useState<string | null>(() => {
    try {
      return localStorage.getItem('denjxz12_dismissed_update_version');
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const unsub = subscribePwaUpdateStatus((status) => {
      setPwaStatus(status);
    });
    return unsub;
  }, []);

  useEffect(() => {
    let active = true;

    const checkSilently = async () => {
      try {
        const res = await fetch(
          `/api/app-update/check?clientVersion=${encodeURIComponent(INITIAL_APP_VERSION)}`,
          { headers: { Accept: 'application/json' }, cache: 'no-store' }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (active && data?.success && data.updateAvailable) {
          setApkUpdateInfo(data as AppUpdateInfo);
        } else if (active && data?.success && !data.updateAvailable) {
          setApkUpdateInfo(null);
        }
      } catch {
        // Silence network errors during background check
      }
    };

    void checkSilently();
    const timer = window.setInterval(checkSilently, 10 * 60 * 1000);
    const onPublished = () => {
      void checkSilently();
    };
    window.addEventListener('denjxz_app_update_published', onPublished);

    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('denjxz_app_update_published', onPublished);
    };
  }, []);

  // Priorité 1 : Mise à jour PWA (HTML/CSS/JS) détectée entre le serveur et cet appareil
  if (pwaStatus?.updateAvailable) {
    const pwaKey = `pwa:${pwaStatus.latestBuildId || pwaStatus.latestVersion}`;
    if (dismissedKey === pwaKey) return null;

    const pwaSummary =
      pwaStatus.highlights?.[0] ||
      pwaStatus.releaseNotes ||
      'Appuyez pour appliquer la dernière version sur cet appareil sans rien perdre.';

    return (
      <div className="max-w-6xl mx-auto w-full px-3 sm:px-5 pt-3 relative z-10">
        <div className="rounded-2xl bg-gradient-to-r from-[#061329] via-[#0B204A] to-sky-700 text-white border border-sky-300/50 px-4 py-3 shadow-md flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-sky-400/20 border border-sky-300/45 flex items-center justify-center shrink-0">
              <RefreshCw className={`w-4 h-4 text-sky-200 ${pwaStatus.isApplying ? 'animate-spin' : ''}`} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-black text-sky-100 truncate">
                Nouvelle mise à jour disponible · {pwaStatus.latestVersion}
              </div>
              <p className="text-[11px] text-white/90 line-clamp-2">{pwaSummary}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={pwaStatus.isApplying}
              onClick={() => void applyPwaUpdateNow(pwaStatus.latestVersion, pwaStatus.latestBuildId || undefined)}
              className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black inline-flex items-center gap-1.5 shadow-xs transition active:scale-95 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${pwaStatus.isApplying ? 'animate-spin' : ''}`} />
              <span>{pwaStatus.isApplying ? 'Mise à jour…' : 'Mettre à jour'}</span>
            </button>
            <button
              type="button"
              aria-label="Fermer l'alerte de mise à jour"
              onClick={() => {
                setDismissedKey(pwaKey);
                try {
                  localStorage.setItem('denjxz12_dismissed_update_version', pwaKey);
                } catch {
                  // ignore
                }
              }}
              className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-black/20 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Priorité 2 : Mise à jour APK Android publiée
  if (!apkUpdateInfo || !apkUpdateInfo.updateAvailable) return null;
  if (!apkUpdateInfo.isMandatory && dismissedKey === apkUpdateInfo.latestVersion) return null;

  const summary =
    apkUpdateInfo.highlights?.[0] ||
    apkUpdateInfo.releaseNotes ||
    'Nouveautés et améliorations disponibles.';

  return (
    <div className="max-w-6xl mx-auto w-full px-3 sm:px-5 pt-3 relative z-10">
      <div className="rounded-2xl bg-gradient-to-r from-[#061329] via-[#0B204A] to-emerald-700 text-white border border-emerald-300/50 px-4 py-3 shadow-md flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-xl bg-emerald-400/20 border border-emerald-300/45 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-emerald-200" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-black text-emerald-200 truncate">
              Nouvelle mise à jour disponible · {apkUpdateInfo.latestVersion}
            </div>
            <p className="text-[11px] text-white/90 line-clamp-2">{summary}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenUpdates}
            className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-[11px] font-black inline-flex items-center gap-1.5 shadow-xs transition active:scale-95"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Voir &amp; Installer</span>
          </button>
          {!apkUpdateInfo.isMandatory && (
            <button
              type="button"
              aria-label="Fermer l'alerte de mise à jour"
              onClick={() => {
                setDismissedKey(apkUpdateInfo.latestVersion);
                try {
                  localStorage.setItem(
                    'denjxz12_dismissed_update_version',
                    apkUpdateInfo.latestVersion
                  );
                } catch {
                  // ignore
                }
              }}
              className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-black/20 transition"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
