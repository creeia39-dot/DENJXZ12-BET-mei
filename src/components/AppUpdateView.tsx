import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  RefreshCw,
  Download,
  CheckCircle2,
  Sparkles,
  ShieldCheck,
  Smartphone,
  Clock,
  AlertCircle,
  ExternalLink,
  HardDrive,
} from 'lucide-react';
import { INITIAL_APP_VERSION } from '../types';
import { AppLogo } from './AppLogo';
import {
  applyPwaUpdateNow,
  checkForPwaUpdate,
  getPwaUpdateStatus,
  PwaUpdateStatus,
  subscribePwaUpdateStatus,
} from '../utils/pwaUpdateManager';

interface UpdateHistoryItem {
  version: string;
  publishedAt: string;
  releaseNotes: string;
  highlights: string[];
  isMandatory: boolean;
  hasApk: boolean;
}

export interface AppUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  clientVersion: string;
  updateAvailable: boolean;
  isMandatory: boolean;
  preservesUserData: boolean;
  buildId: string;
  releaseNotes: string;
  highlights: string[];
  apkUrl: string | null;
  fileSizeBytes: number | null;
  publishedAt: string;
  history: UpdateHistoryItem[];
}

interface AppUpdateViewProps {
  onBack: () => void;
}

function formatFileSize(bytes?: number | null): string | null {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return null;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} Mo`;
  return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
}

function formatFrenchDate(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('fr-FR', {
      timeZone: 'Africa/Abidjan',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export const AppUpdateView: React.FC<AppUpdateViewProps> = ({ onBack }) => {
  const [info, setInfo] = useState<AppUpdateInfo | null>(null);
  const [pwaStatus, setPwaStatus] = useState<PwaUpdateStatus>(() => getPwaUpdateStatus());
  const [isChecking, setIsChecking] = useState<boolean>(true);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);

  const [downloadPhase, setDownloadPhase] = useState<
    'idle' | 'downloading' | 'ready' | 'browser' | 'error'
  >('idle');
  const [downloadProgress, setDownloadProgress] = useState<number>(0);
  const [downloadedBytes, setDownloadedBytes] = useState<number>(0);
  const [totalBytes, setTotalBytes] = useState<number | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const downloadedBlobUrlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const unsub = subscribePwaUpdateStatus((status) => {
      setPwaStatus(status);
    });
    return unsub;
  }, []);

  const checkForUpdates = useCallback(async () => {
    setIsChecking(true);
    setCheckError(null);
    try {
      const [pwaRes, res] = await Promise.all([
        checkForPwaUpdate({ autoApplyOnLaunch: false }),
        fetch(
          `/api/app-update/check?clientVersion=${encodeURIComponent(
            getPwaUpdateStatus().installedVersion || INITIAL_APP_VERSION
          )}`,
          { headers: { Accept: 'application/json' }, cache: 'no-store' }
        ),
      ]);
      if (!res.ok) {
        setCheckError('Une erreur est survenue, veuillez réessayer.');
        return;
      }
      const data = await res.json();
      if (!data?.success) {
        setCheckError('Une erreur est survenue, veuillez réessayer.');
        return;
      }
      setInfo(data as AppUpdateInfo);
      setLastCheckedAt(
        pwaRes.lastCheckedAt ||
          new Date().toLocaleTimeString('fr-FR', {
            timeZone: 'Africa/Abidjan',
            hour: '2-digit',
            minute: '2-digit',
          })
      );
    } catch {
      setCheckError('Vérification impossible pour le moment. Vérifiez votre connexion.');
    } finally {
      setIsChecking(false);
    }
  }, []);

  useEffect(() => {
    void checkForUpdates();
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      if (downloadedBlobUrlRef.current) {
        URL.revokeObjectURL(downloadedBlobUrlRef.current);
      }
    };
  }, [checkForUpdates]);

  const triggerInstallFile = (href: string, filename: string) => {
    const link = document.createElement('a');
    link.href = href;
    link.download = filename;
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadUpdate = async () => {
    if (!info?.updateAvailable || !info.apkUrl) return;
    if (!info.apkUrl.startsWith('https://')) {
      setDownloadPhase('error');
      setDownloadError('Lien de mise à jour non disponible pour le moment.');
      return;
    }

    const safeFileName = `DENJXZ12-BET-${info.latestVersion.replace(/[^a-zA-Z0-9._-]/g, '')}.apk`;

    if (downloadedBlobUrlRef.current) {
      URL.revokeObjectURL(downloadedBlobUrlRef.current);
      downloadedBlobUrlRef.current = null;
    }

    setDownloadPhase('downloading');
    setDownloadProgress(0);
    setDownloadedBytes(0);
    setTotalBytes(info.fileSizeBytes || null);
    setDownloadError(null);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch(info.apkUrl, {
        method: 'GET',
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error('download_unavailable');
      }

      const contentLength = Number(response.headers.get('content-length') || 0);
      const effectiveTotal = contentLength > 0 ? contentLength : info.fileSizeBytes || null;
      setTotalBytes(effectiveTotal);

      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.length;
          setDownloadedBytes(received);
          if (effectiveTotal && effectiveTotal > 0) {
            setDownloadProgress(Math.min(100, Math.round((received / effectiveTotal) * 100)));
          }
        }
      }

      const blob = new Blob(chunks as BlobPart[], {
        type: 'application/vnd.android.package-archive',
      });
      const blobUrl = URL.createObjectURL(blob);
      downloadedBlobUrlRef.current = blobUrl;
      setDownloadProgress(100);
      setDownloadPhase('ready');
      triggerInstallFile(blobUrl, safeFileName);
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setDownloadPhase('idle');
        return;
      }
      // Certains serveurs distants n'autorisent pas le suivi interne de progression :
      // on lance alors le téléchargement sécurisé direct sans simuler de barre fictive.
      triggerInstallFile(info.apkUrl, safeFileName);
      setDownloadPhase('browser');
    } finally {
      abortRef.current = null;
    }
  };

  const handleInstallAgain = () => {
    if (!info?.apkUrl) return;
    const safeFileName = `DENJXZ12-BET-${info.latestVersion.replace(/[^a-zA-Z0-9._-]/g, '')}.apk`;
    if (downloadedBlobUrlRef.current) {
      triggerInstallFile(downloadedBlobUrlRef.current, safeFileName);
    } else if (info.apkUrl.startsWith('https://')) {
      triggerInstallFile(info.apkUrl, safeFileName);
    }
  };

  const sizeLabel = formatFileSize(totalBytes ?? info?.fileSizeBytes);
  const downloadedLabel = formatFileSize(downloadedBytes);

  return (
    <div className="max-w-3xl mx-auto px-3 sm:px-4 py-4 space-y-4">
      {/* Barre supérieure */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 text-xs font-bold text-slate-800 dark:text-sky-100 hover:border-amber-400/70 transition active:scale-95"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Retour aux paramètres</span>
        </button>

        <button
          type="button"
          onClick={checkForUpdates}
          disabled={isChecking}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-50 dark:bg-[#081736] border border-sky-200 dark:border-blue-700/60 text-xs font-black text-[#0284C7] dark:text-amber-300 hover:bg-sky-100 dark:hover:bg-[#0B204A] transition active:scale-95 disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
          <span>{isChecking ? 'Vérification…' : 'Vérifier'}</span>
        </button>
      </div>

      {/* En-tête héro */}
      <div className="rounded-3xl bg-gradient-to-br from-[#061329] via-[#0B204A] to-[#040E24] text-white border border-sky-400/35 p-5 sm:p-6 shadow-xl relative overflow-hidden">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-white/10 border border-amber-300/40 flex items-center justify-center shrink-0">
              <AppLogo size="md" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-2xl font-black tracking-tight uppercase leading-tight">
                Mise à jour de l&apos;application
              </h1>
              <p className="text-xs text-sky-100/80 mt-0.5">
                Vérification automatique · Vos comptes et données sont toujours préservés
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="rounded-2xl bg-white/10 border border-white/15 px-3.5 py-2 text-center">
              <div className="text-[10px] uppercase tracking-wider font-bold text-sky-200/80">
                Installée
              </div>
              <div className="font-mono font-black text-sm text-amber-300 tabular-nums">
                {pwaStatus.installedVersion || INITIAL_APP_VERSION}
              </div>
            </div>
            {(info?.updateAvailable || pwaStatus.updateAvailable) && (
              <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400/50 px-3.5 py-2 text-center">
                <div className="text-[10px] uppercase tracking-wider font-bold text-emerald-200">
                  Nouvelle
                </div>
                <div className="font-mono font-black text-sm text-emerald-300 tabular-nums">
                  {pwaStatus.updateAvailable ? pwaStatus.latestVersion : info?.latestVersion}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Synchronisation automatique Web Chrome, Android & iPhone */}
      <div
        className={`rounded-[22px] border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 shadow-xs ${
          pwaStatus.updateAvailable
            ? 'bg-sky-50/95 dark:bg-[#081736] border-sky-400/70 dark:border-sky-500/50'
            : 'bg-white/95 dark:bg-[#061329] border-sky-200/80 dark:border-blue-800/60'
        }`}
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              pwaStatus.updateAvailable
                ? 'bg-sky-100 dark:bg-sky-500/20 text-[#0284C7] dark:text-sky-300 border-sky-300/70 dark:border-sky-500/40'
                : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/35'
            }`}
          >
            {pwaStatus.updateAvailable ? (
              <RefreshCw className={`w-4 h-4 ${pwaStatus.isApplying ? 'animate-spin' : ''}`} />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
              {pwaStatus.updateAvailable
                ? `Nouvelle mise à jour prête (${pwaStatus.latestVersion})`
                : 'Chrome, Android & iPhone synchronisés'}
            </div>
            <p className="text-[11px] text-slate-600 dark:text-sky-200/75 leading-snug">
              {pwaStatus.updateAvailable
                ? 'Les nouveaux fichiers sont prêts. Appliquez la mise à jour sans désinstaller ni perdre vos données.'
                : `Cette installation exécute exactement la dernière version publiée (${pwaStatus.installedVersion || INITIAL_APP_VERSION}).`}
            </p>
          </div>
        </div>

        {pwaStatus.updateAvailable && (
          <button
            type="button"
            disabled={pwaStatus.isApplying}
            onClick={() => void applyPwaUpdateNow(pwaStatus.latestVersion, pwaStatus.latestBuildId || undefined)}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-110 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-sm shrink-0 transition active:scale-95 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${pwaStatus.isApplying ? 'animate-spin' : ''}`} />
            <span>{pwaStatus.isApplying ? 'Mise à jour…' : 'Appliquer maintenant'}</span>
          </button>
        )}
      </div>

      {/* État principal */}
      {isChecking && !info ? (
        <div className="rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-8 text-center space-y-3 shadow-xs">
          <div className="w-10 h-10 border-4 border-sky-500 border-t-amber-400 rounded-full animate-spin mx-auto" />
          <p className="text-xs sm:text-sm font-bold text-slate-700 dark:text-sky-100">
            Recherche d&apos;une nouvelle version de DENJXZ12 BET…
          </p>
        </div>
      ) : checkError ? (
        <div className="rounded-[22px] bg-white/95 dark:bg-[#061329] border border-rose-200 dark:border-rose-500/40 p-6 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <p className="text-sm font-bold text-slate-900 dark:text-white">{checkError}</p>
          <button
            type="button"
            onClick={checkForUpdates}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white text-xs font-black inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Réessayer</span>
          </button>
        </div>
      ) : info?.updateAvailable ? (
        <div className="rounded-[22px] bg-white/95 dark:bg-[#061329] border-2 border-emerald-400/60 dark:border-emerald-500/45 p-5 space-y-4 shadow-md">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 px-2.5 py-1 rounded-lg">
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {info.isMandatory ? 'Mise à jour recommandée' : 'Nouvelle version disponible'}
                </span>
              </div>
              <h2 className="text-xl font-black text-slate-900 dark:text-white">
                DENJXZ12 BET {info.latestVersion}
              </h2>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-sky-200/75">
                {info.publishedAt && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Publiée le {formatFrenchDate(info.publishedAt)}</span>
                  </span>
                )}
                {sizeLabel && (
                  <span className="inline-flex items-center gap-1">
                    <HardDrive className="w-3.5 h-3.5" />
                    <span>Taille : {sizeLabel}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Nouveautés et corrections */}
          <div className="rounded-2xl bg-slate-50 dark:bg-[#081736] border border-sky-200/70 dark:border-blue-800/60 p-4 space-y-2.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#0284C7] dark:text-amber-300">
              Nouveautés &amp; corrections
            </h3>
            <ul className="space-y-2">
              {(info.highlights.length > 0 ? info.highlights : [info.releaseNotes]).map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-xs sm:text-sm text-slate-700 dark:text-sky-100/90 leading-snug"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Barre de progression réelle pendant le téléchargement */}
          {downloadPhase === 'downloading' && (
            <div className="rounded-2xl bg-sky-50 dark:bg-[#081736] border border-sky-300/70 dark:border-sky-500/40 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-black text-slate-900 dark:text-white">
                <span>Téléchargement de la mise à jour…</span>
                <span className="font-mono text-[#0284C7] dark:text-amber-300 tabular-nums">
                  {totalBytes ? `${downloadProgress}%` : downloadedLabel || 'En cours'}
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full bg-gradient-to-r from-[#0EA5E9] to-emerald-500 transition-all duration-200 ${
                    !totalBytes ? 'w-2/3 animate-pulse' : ''
                  }`}
                  style={totalBytes ? { width: `${downloadProgress}%` } : undefined}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-sky-200/75">
                <span>
                  {downloadedLabel || '0 Ko'}
                  {sizeLabel ? ` / ${sizeLabel}` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="font-bold text-rose-600 dark:text-rose-400 hover:underline"
                >
                  Annuler
                </button>
              </div>
            </div>
          )}

          {downloadPhase === 'ready' && (
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-300/70 dark:border-emerald-500/40 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-emerald-800 dark:text-emerald-200">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Téléchargement terminé ! Prêt à installer.</span>
              </div>
              <p className="text-xs text-emerald-900/80 dark:text-emerald-100/80 leading-relaxed">
                Ouvrez le fichier téléchargé dans vos notifications Android pour installer la version {info.latestVersion}. Votre compte, vos favoris et vos données sont conservés.
              </p>
            </div>
          )}

          {downloadPhase === 'browser' && (
            <div className="rounded-2xl bg-sky-50 dark:bg-[#081736] border border-sky-300/70 dark:border-sky-500/45 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                <ExternalLink className="w-4 h-4 text-[#0EA5E9] shrink-0" />
                <span>Téléchargement lancé</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-sky-100/80 leading-relaxed">
                Suivez l&apos;avancement dans la barre de téléchargements de votre téléphone, puis appuyez sur le fichier APK pour lancer l&apos;installation.
              </p>
            </div>
          )}

          {downloadPhase === 'error' && downloadError && (
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/35 border border-rose-300/70 dark:border-rose-500/40 p-3 text-xs font-bold text-rose-700 dark:text-rose-200">
              {downloadError}
            </div>
          )}

          {/* Boutons d'action */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            {downloadPhase === 'ready' || downloadPhase === 'browser' ? (
              <button
                type="button"
                onClick={handleInstallAgain}
                className="flex-1 min-h-[48px] px-5 py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white font-black text-sm inline-flex items-center justify-center gap-2 shadow-lg transition active:scale-95"
              >
                <Smartphone className="w-4 h-4" />
                <span>Installer la nouvelle version</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleDownloadUpdate}
                disabled={downloadPhase === 'downloading'}
                className="flex-1 min-h-[48px] px-5 py-3 rounded-2xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-110 text-white font-black text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-blue-900/25 border border-amber-300/40 transition active:scale-95 disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                <span>
                  {downloadPhase === 'downloading'
                    ? 'Téléchargement en cours…'
                    : 'Télécharger la mise à jour'}
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-sky-200/70 pt-1">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>
              Mise à jour sécurisée : aucun compte supprimé et aucune donnée perdue lors de l&apos;installation.
            </span>
          </div>
        </div>
      ) : (
        <div className="rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-6 text-center space-y-3 shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-emerald-600 dark:text-emerald-300 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              Votre application est à jour
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-sky-200/80 max-w-md mx-auto">
              Vous utilisez déjà la dernière version disponible ({pwaStatus.installedVersion || INITIAL_APP_VERSION}). Vous serez averti automatiquement dès qu&apos;une nouvelle mise à jour sera publiée.
            </p>
          </div>
          {lastCheckedAt && (
            <p className="text-[11px] font-mono text-slate-400 dark:text-sky-300/60">
              Dernière vérification à {lastCheckedAt} UTC+0
            </p>
          )}
        </div>
      )}

      {/* Historique des versions */}
      {info?.history && info.history.length > 0 && (
        <div className="rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-4 sm:p-5 space-y-3 shadow-xs">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-sky-200/75">
            Notes de version
          </h3>
          <div className="space-y-3">
            {info.history.map((rel) => (
              <div
                key={rel.version}
                className="rounded-2xl bg-slate-50 dark:bg-[#081736] border border-sky-100 dark:border-blue-800/50 p-3.5 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-black text-sm text-[#0284C7] dark:text-amber-300 tabular-nums">
                      {rel.version}
                    </span>
                    {rel.version === (pwaStatus.installedVersion || INITIAL_APP_VERSION) && (
                      <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-500/20 text-[#0284C7] dark:text-sky-200">
                        Installée
                      </span>
                    )}
                  </div>
                  {rel.publishedAt && (
                    <span className="text-[11px] text-slate-500 dark:text-sky-200/65">
                      {formatFrenchDate(rel.publishedAt)}
                    </span>
                  )}
                </div>
                <ul className="space-y-1 pt-1">
                  {(rel.highlights.length > 0 ? rel.highlights : [rel.releaseNotes]).map((h, i) => (
                    <li
                      key={i}
                      className="text-xs text-slate-700 dark:text-sky-100/85 flex items-start gap-1.5"
                    >
                      <span className="text-[#0EA5E9] dark:text-amber-300 font-black">•</span>
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
