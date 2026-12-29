import { INITIAL_APP_VERSION } from '../types';

export const APPLIED_BUILD_ID_KEY = 'denjxz12_applied_build_id';
export const APPLIED_VERSION_KEY = 'denjxz12_applied_version';
export const PENDING_UPDATE_VERSION_KEY = 'denjxz12_pending_update_version';
export const PENDING_UPDATE_BUILD_KEY = 'denjxz12_pending_update_build_id';
const AUTO_RELOAD_GUARD_KEY = 'denjxz12_last_auto_reload_build';
const AUTO_RELOAD_TS_KEY = 'denjxz12_last_auto_reload_ts';
const AUTO_RELOAD_COOLDOWN_MS = 30_000;

export interface LiveVersionResponse {
  success: boolean;
  version: string;
  buildId: string;
  publishedAt: string;
  assets: string[];
  hasApkUpdate: boolean;
  releaseNotes: string;
  highlights: string[];
  isMandatory: boolean;
}

export interface PwaUpdateStatus {
  installedVersion: string;
  installedBuildId: string | null;
  latestVersion: string;
  latestBuildId: string | null;
  updateAvailable: boolean;
  isChecking: boolean;
  isApplying: boolean;
  lastCheckedAt: string | null;
  releaseNotes: string;
  highlights: string[];
}

type StatusListener = (status: PwaUpdateStatus) => void;

const listeners = new Set<StatusListener>();
let initialized = false;
let currentStatus: PwaUpdateStatus = {
  installedVersion: readStoredString(APPLIED_VERSION_KEY) || INITIAL_APP_VERSION,
  installedBuildId: readStoredString(APPLIED_BUILD_ID_KEY),
  latestVersion: readStoredString(APPLIED_VERSION_KEY) || INITIAL_APP_VERSION,
  latestBuildId: readStoredString(APPLIED_BUILD_ID_KEY),
  updateAvailable: false,
  isChecking: false,
  isApplying: false,
  lastCheckedAt: null,
  releaseNotes: '',
  highlights: [],
};

function readStoredString(key: string): string | null {
  try {
    const val = localStorage.getItem(key);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

function writeStoredString(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore storage errors
  }
}

function removeStoredKey(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

function emitStatus(): void {
  const snapshot = { ...currentStatus };
  listeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {
      // ignore listener error
    }
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('denjxz_pwa_update_status', { detail: snapshot }));
  }
}

function formatCheckTime(): string {
  try {
    return new Date().toLocaleTimeString('fr-FR', {
      timeZone: 'Africa/Abidjan',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return new Date().toISOString().slice(11, 19);
  }
}

export function getInstalledAppVersion(): string {
  return readStoredString(APPLIED_VERSION_KEY) || INITIAL_APP_VERSION;
}

export function getPwaUpdateStatus(): PwaUpdateStatus {
  return { ...currentStatus };
}

export function subscribePwaUpdateStatus(listener: StatusListener): () => void {
  listeners.add(listener);
  listener({ ...currentStatus });
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Purge uniquement les anciens caches HTTP obsolètes (HTML/CSS/JS).
 * NE TOUCHE JAMAIS à localStorage, aux comptes utilisateurs, aux sessions,
 * aux favoris, aux abonnements ni aux données côté serveur.
 */
export async function purgeObsoleteCaches(keepCacheName?: string): Promise<number> {
  if (typeof window === 'undefined' || !('caches' in window)) return 0;
  try {
    const names = await caches.keys();
    let deleted = 0;
    await Promise.all(
      names.map(async (name) => {
        if (keepCacheName && name === keepCacheName) return;
        const ok = await caches.delete(name);
        if (ok) deleted++;
      })
    );
    return deleted;
  } catch {
    return 0;
  }
}

async function fetchLiveVersionManifest(): Promise<LiveVersionResponse | null> {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.success || typeof data.buildId !== 'string') return null;
    return data as LiveVersionResponse;
  } catch {
    return null;
  }
}

/**
 * Applique proprement la nouvelle version HTML/CSS/JS :
 * 1) Demande au Service Worker de se mettre à jour immédiatement (SKIP_WAITING).
 * 2) Vide les anciens caches HTTP obsolètes.
 * 3) Pré-charge le nouvel index.html (sans cache) + enregistre la nouvelle signature.
 * 4) Recharge proprement sans déconnecter l'utilisateur ni perdre aucune donnée.
 */
export async function applyPwaUpdateNow(targetVersion?: string, targetBuildId?: string): Promise<void> {
  if (currentStatus.isApplying) return;
  currentStatus = { ...currentStatus, isApplying: true };
  emitStatus();

  try {
    const nextVersion = targetVersion || currentStatus.latestVersion || INITIAL_APP_VERSION;
    const nextBuildId = targetBuildId || currentStatus.latestBuildId || '';

    // 1. Vérifier d'abord que le serveur répond correctement en HTML avant de vider le cache ou recharger
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      currentStatus = { ...currentStatus, isApplying: false };
      emitStatus();
      return;
    }

    const htmlCheckRes = await fetch(`/?_v=${Date.now()}`, {
      cache: 'no-store',
      credentials: 'same-origin',
    }).catch(() => null);
    const htmlCheckCt = (htmlCheckRes?.headers.get('content-type') || '').toLowerCase();
    if (!htmlCheckRes || !htmlCheckRes.ok || !htmlCheckCt.includes('text/html')) {
      currentStatus = { ...currentStatus, isApplying: false };
      emitStatus();
      return;
    }

    // 2. Mettre à jour le Service Worker et activer celui en attente
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration('/');
        if (reg) {
          await reg.update().catch(() => {});
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
          if (reg.installing) {
            await new Promise<void>((resolve) => {
              const worker = reg.installing!;
              const done = () => resolve();
              const timer = window.setTimeout(done, 2500);
              worker.addEventListener('statechange', () => {
                if (worker.state === 'activated' || worker.state === 'redundant') {
                  window.clearTimeout(timer);
                  resolve();
                }
              });
            });
          }
        }
      } catch {
        // continue with cache refresh even if SW update skipped
      }
    }

    // 3. Vider uniquement les caches HTTP obsolètes (les comptes/sessions/données restent intacts)
    await purgeObsoleteCaches();

    // 4. Enregistrer la version et le build comme appliqués + verrou anti-boucle persistant
    if (nextBuildId) {
      writeStoredString(APPLIED_BUILD_ID_KEY, nextBuildId);
      try {
        sessionStorage.setItem(AUTO_RELOAD_GUARD_KEY, nextBuildId);
      } catch {
        // ignore
      }
    }
    writeStoredString(AUTO_RELOAD_TS_KEY, String(Date.now()));
    if (nextVersion) {
      writeStoredString(APPLIED_VERSION_KEY, nextVersion);
    }
    removeStoredKey(PENDING_UPDATE_VERSION_KEY);
    removeStoredKey(PENDING_UPDATE_BUILD_KEY);

    currentStatus = {
      ...currentStatus,
      installedVersion: nextVersion,
      installedBuildId: nextBuildId || currentStatus.installedBuildId,
      updateAvailable: false,
      isApplying: false,
    };
    emitStatus();

    // 5. Recharge propre sur le même chemin (préserve tous les paramètres et la session)
    if (typeof window !== 'undefined') {
      const u = new URL(window.location.href);
      u.searchParams.set('_upd', String(Date.now()));
      window.location.replace(u.toString());
    }
  } catch {
    currentStatus = { ...currentStatus, isApplying: false };
    emitStatus();
  }
}

export async function checkForPwaUpdate(options?: {
  autoApplyOnLaunch?: boolean;
}): Promise<PwaUpdateStatus> {
  if (currentStatus.isChecking) return getPwaUpdateStatus();

  currentStatus = { ...currentStatus, isChecking: true };
  emitStatus();

  try {
    // 1. Demander aussi au Service Worker de vérifier une nouvelle version de sw.js
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration('/')
        .then((reg) => reg?.update().catch(() => {}))
        .catch(() => {});
    }

    // 2. Récupérer la signature réelle du build actif sur le serveur (sans cache)
    const live = await fetchLiveVersionManifest();
    const checkedAt = formatCheckTime();

    if (!live) {
      currentStatus = {
        ...currentStatus,
        isChecking: false,
        lastCheckedAt: checkedAt,
      };
      emitStatus();
      return getPwaUpdateStatus();
    }

    const storedBuildId = readStoredString(APPLIED_BUILD_ID_KEY);
    const storedVersion = readStoredString(APPLIED_VERSION_KEY);

    // Premier enregistrement sur cet appareil : mémorise la version actuellement ouverte
    if (!storedBuildId) {
      writeStoredString(APPLIED_BUILD_ID_KEY, live.buildId);
      writeStoredString(APPLIED_VERSION_KEY, live.version);
      currentStatus = {
        installedVersion: live.version,
        installedBuildId: live.buildId,
        latestVersion: live.version,
        latestBuildId: live.buildId,
        updateAvailable: false,
        isChecking: false,
        isApplying: false,
        lastCheckedAt: checkedAt,
        releaseNotes: live.releaseNotes || '',
        highlights: live.highlights || [],
      };
      emitStatus();
      return getPwaUpdateStatus();
    }

    const isNewBuild = live.buildId !== storedBuildId || (storedVersion && live.version !== storedVersion);

    if (!isNewBuild) {
      removeStoredKey(PENDING_UPDATE_VERSION_KEY);
      removeStoredKey(PENDING_UPDATE_BUILD_KEY);
      currentStatus = {
        installedVersion: storedVersion || live.version,
        installedBuildId: storedBuildId,
        latestVersion: live.version,
        latestBuildId: live.buildId,
        updateAvailable: false,
        isChecking: false,
        isApplying: false,
        lastCheckedAt: checkedAt,
        releaseNotes: live.releaseNotes || '',
        highlights: live.highlights || [],
      };
      emitStatus();
      return getPwaUpdateStatus();
    }

    // Nouvelle version détectée !
    writeStoredString(PENDING_UPDATE_VERSION_KEY, live.version);
    writeStoredString(PENDING_UPDATE_BUILD_KEY, live.buildId);

    // Pré-télécharger silencieusement les nouveaux assets HTML/CSS/JS en arrière-plan
    if (typeof window !== 'undefined' && Array.isArray(live.assets) && live.assets.length > 0 && navigator.onLine !== false) {
      Promise.allSettled(
        live.assets.slice(0, 20).map((assetPath) =>
          fetch(assetPath, { cache: 'reload', credentials: 'same-origin' }).catch(() => null)
        )
      ).catch(() => {});
    }

    currentStatus = {
      installedVersion: storedVersion || INITIAL_APP_VERSION,
      installedBuildId: storedBuildId,
      latestVersion: live.version,
      latestBuildId: live.buildId,
      updateAvailable: true,
      isChecking: false,
      isApplying: false,
      lastCheckedAt: checkedAt,
      releaseNotes: live.releaseNotes || 'Nouveautés et améliorations disponibles.',
      highlights: live.highlights || [],
    };
    emitStatus();

    // Auto-activation silencieuse au lancement si pas déjà rechargé pour ce build et hors période de grâce anti-boucle
    if (options?.autoApplyOnLaunch && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      let alreadyReloadedForBuild = false;
      try {
        alreadyReloadedForBuild = sessionStorage.getItem(AUTO_RELOAD_GUARD_KEY) === live.buildId;
      } catch {
        alreadyReloadedForBuild = false;
      }
      const lastReloadTs = Number(readStoredString(AUTO_RELOAD_TS_KEY) || '0');
      const inCooldown = Number.isFinite(lastReloadTs) && lastReloadTs > 0 && Date.now() - lastReloadTs < AUTO_RELOAD_COOLDOWN_MS;
      if (!alreadyReloadedForBuild && !inCooldown) {
        await applyPwaUpdateNow(live.version, live.buildId);
      }
    }

    return getPwaUpdateStatus();
  } catch {
    currentStatus = {
      ...currentStatus,
      isChecking: false,
      lastCheckedAt: formatCheckTime(),
    };
    emitStatus();
    return getPwaUpdateStatus();
  }
}

/**
 * Initialise la synchronisation automatique PWA entre Chrome Web, Android et iPhone.
 * Nettoie aussi le paramètre technique ?_upd=... après un rechargement de mise à jour.
 */
export function initPwaAutoSync(): () => void {
  if (initialized || typeof window === 'undefined') {
    return () => {};
  }
  initialized = true;

  // Nettoie proprement le paramètre ?_upd= de la barre d'adresse
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('_upd')) {
      url.searchParams.delete('_upd');
      const cleaned = url.pathname + (url.search ? url.search : '') + url.hash;
      window.history.replaceState({}, '', cleaned);
    }
  } catch {
    // ignore
  }

  // Enregistrement & écoute Service Worker
  const handleSwMessage = (event: MessageEvent) => {
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'DENJXZ12_SW_UPDATED') {
      const swBuildId = typeof data.buildId === 'string' ? data.buildId : '';
      const swVersion = typeof data.version === 'string' ? data.version : '';
      const appliedBuildId = readStoredString(APPLIED_BUILD_ID_KEY);
      if (swBuildId && appliedBuildId && swBuildId !== appliedBuildId) {
        writeStoredString(PENDING_UPDATE_BUILD_KEY, swBuildId);
        if (swVersion) writeStoredString(PENDING_UPDATE_VERSION_KEY, swVersion);
        currentStatus = {
          ...currentStatus,
          latestBuildId: swBuildId,
          latestVersion: swVersion || currentStatus.latestVersion,
          updateAvailable: true,
        };
        emitStatus();
      } else if (swBuildId && !appliedBuildId) {
        writeStoredString(APPLIED_BUILD_ID_KEY, swBuildId);
        if (swVersion) writeStoredString(APPLIED_VERSION_KEY, swVersion);
      }
    }
  };

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', handleSwMessage);

    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((reg) => {
        // Force immédiatement la vérification d'un nouveau Service Worker dès l'ouverture
        void reg.update().catch(() => {});

        if (reg.waiting && navigator.serviceWorker.controller) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          void checkForPwaUpdate({ autoApplyOnLaunch: false });
        }

        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              // Nouvelle version SW prête : force activation et vérifie la signature serveur
              newWorker.postMessage({ type: 'SKIP_WAITING' });
              void checkForPwaUpdate({ autoApplyOnLaunch: false });
            }
          });
        });
      })
      .catch(() => {});
  }

  // 1) Vérification rapide au lancement pour détecter immédiatement toute publication Cloud Run
  const initialCheckTimer = window.setTimeout(() => {
    void checkForPwaUpdate({ autoApplyOnLaunch: true });
  }, 800);

  // 2) Vérification périodique toutes les 60 secondes (sans rechargement brutal en cours d'utilisation)
  const intervalId = window.setInterval(() => {
    void checkForPwaUpdate({ autoApplyOnLaunch: false });
  }, 60_000);

  // 3) Vérification immédiate au retour au premier plan (crucial sur Android & iPhone PWA!)
  const handleResume = () => {
    if (document.visibilityState === 'visible') {
      void checkForPwaUpdate({ autoApplyOnLaunch: false });
    }
  };
  const handleOnline = () => {
    void checkForPwaUpdate({ autoApplyOnLaunch: false });
  };

  document.addEventListener('visibilitychange', handleResume);
  window.addEventListener('pageshow', handleResume);
  window.addEventListener('focus', handleResume);
  window.addEventListener('online', handleOnline);

  return () => {
    window.clearTimeout(initialCheckTimer);
    window.clearInterval(intervalId);
    document.removeEventListener('visibilitychange', handleResume);
    window.removeEventListener('pageshow', handleResume);
    window.removeEventListener('focus', handleResume);
    window.removeEventListener('online', handleOnline);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    }
    initialized = false;
  };
}
