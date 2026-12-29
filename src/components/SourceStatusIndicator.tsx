import React, { useEffect, useState } from 'react';
import {
  RefreshCw,
  WifiOff,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Radio,
} from 'lucide-react';
import {
  ConnectionHealthState,
  subscribeConnectionHealth,
} from '../utils/resilientFetch';

export type SourceSyncVisualState = 'live' | 'syncing' | 'stale' | 'offline';

export interface SourceStatusIndicatorProps {
  lastUpdated: string | null;
  lastUpdatedMs?: number | null;
  isLoading: boolean;
  isVerified: boolean;
  sourceUnavailable: boolean;
  errorMessage?: string | null;
  retryCountdown?: number | null;
  onRefresh: () => void | Promise<void>;
  sourceLabel?: string;
  staleAfterMs?: number;
  className?: string;
}

function formatElapsedFr(elapsedMs: number): string {
  const seconds = Math.max(0, Math.floor(elapsedMs / 1000));
  if (seconds < 5) return "à l'instant";
  if (seconds < 60) return `il y a ${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `il y a ${hours} h`;
}

export const SourceStatusIndicator: React.FC<SourceStatusIndicatorProps> = ({
  lastUpdated,
  lastUpdatedMs = null,
  isLoading,
  isVerified,
  sourceUnavailable,
  errorMessage = null,
  retryCountdown = null,
  onRefresh,
  sourceLabel = 'Flux sportif DENJXZ12 BET',
  staleAfterMs = 90_000,
  className = '',
}) => {
  const [healthState, setHealthState] = useState<ConnectionHealthState>('ONLINE');
  const [isRefreshingLocal, setIsRefreshingLocal] = useState(false);
  const [justSynced, setJustSynced] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const unsubscribe = subscribeConnectionHealth((next) => {
      setHealthState(next);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const isSyncing = isLoading || isRefreshingLocal;
  const elapsedMs =
    typeof lastUpdatedMs === 'number' && lastUpdatedMs > 0
      ? Math.max(0, nowMs - lastUpdatedMs)
      : null;
  const isStaleByAge = elapsedMs !== null && elapsedMs >= staleAfterMs;

  const syncState: SourceSyncVisualState = (() => {
    if (isSyncing) return 'syncing';
    if (sourceUnavailable || healthState === 'OFFLINE') return 'offline';
    if (
      healthState === 'DEGRADED' ||
      healthState === 'RECONNECTING' ||
      Boolean(errorMessage) ||
      !isVerified ||
      isStaleByAge ||
      !lastUpdated
    ) {
      return 'stale';
    }
    return 'live';
  })();

  const handleManualRefresh = async () => {
    if (isSyncing) return;
    setIsRefreshingLocal(true);
    setJustSynced(false);
    try {
      await Promise.resolve(onRefresh());
      setNowMs(Date.now());
      setJustSynced(true);
      window.setTimeout(() => setJustSynced(false), 2200);
    } finally {
      setIsRefreshingLocal(false);
    }
  };

  const config: Record<
    SourceSyncVisualState,
    {
      title: string;
      subtitle: string;
      containerClass: string;
      iconWrapClass: string;
      badgeClass: string;
      badgeText: string;
      buttonClass: string;
    }
  > = {
    live: {
      title: 'Données synchronisées en temps réel',
      subtitle: `${sourceLabel} · Actualisation auto 15 s`,
      containerClass:
        'bg-white/95 dark:bg-[#061329]/95 border-emerald-200/90 dark:border-emerald-500/35 shadow-sm shadow-emerald-900/5',
      iconWrapClass:
        'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/35',
      badgeClass:
        'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/35',
      badgeText: 'Temps réel',
      buttonClass:
        'bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500/20 dark:hover:bg-emerald-500/30 text-white dark:text-emerald-200 border border-transparent dark:border-emerald-400/40',
    },
    syncing: {
      title: 'Synchronisation en cours…',
      subtitle: `Mise à jour depuis ${sourceLabel}`,
      containerClass:
        'bg-white/95 dark:bg-[#061329]/95 border-sky-200/90 dark:border-sky-500/40 shadow-sm shadow-sky-900/5',
      iconWrapClass:
        'bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-200 dark:border-sky-500/35',
      badgeClass:
        'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-500/35',
      badgeText: 'Sync',
      buttonClass:
        'bg-sky-600 text-white dark:bg-sky-500/25 dark:text-sky-200 border border-transparent dark:border-sky-400/40 opacity-80',
    },
    stale: {
      title:
        healthState === 'RECONNECTING'
          ? 'Reconnexion à la source…'
          : 'Synchronisation différée',
      subtitle:
        errorMessage ||
        (!lastUpdated
          ? 'En attente de la première synchronisation'
          : isStaleByAge
          ? 'Dernières données légèrement anciennes — actualisez'
          : 'Connexion instable — rafraîchissement automatique actif'),
      containerClass:
        'bg-white/95 dark:bg-[#061329]/95 border-amber-300/90 dark:border-amber-500/40 shadow-sm shadow-amber-900/5',
      iconWrapClass:
        'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-200 dark:border-amber-500/35',
      badgeClass:
        'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200/90 dark:border-amber-500/35',
      badgeText: 'En attente',
      buttonClass:
        'bg-amber-500 hover:bg-amber-400 text-slate-950 border border-amber-300/60',
    },
    offline: {
      title: 'Erreur lors de la récupération des données',
      subtitle:
        typeof retryCountdown === 'number' && retryCountdown > 0
          ? `Mise à jour des données dans ${retryCountdown} seconde${retryCountdown > 1 ? 's' : ''}`
          : errorMessage || 'Erreur lors de la récupération des données',
      containerClass:
        'bg-white/95 dark:bg-[#061329]/95 border-rose-300/90 dark:border-rose-500/45 shadow-sm shadow-rose-900/5',
      iconWrapClass:
        'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-200 dark:border-rose-500/35',
      badgeClass:
        'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200/90 dark:border-rose-500/35',
      badgeText: 'Erreur sync',
      buttonClass:
        'bg-rose-600 hover:bg-rose-500 text-white border border-rose-400/50',
    },
  };

  const view = config[syncState];

  return (
    <section
      role="status"
      aria-live="polite"
      aria-label="État de synchronisation de la source de données"
      className={`rounded-2xl border px-3.5 sm:px-4 py-3 backdrop-blur-sm transition-colors duration-300 ${view.containerClass} ${className}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Gauche : indicateur visuel + libellé + horodatage */}
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div
            className={`relative w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${view.iconWrapClass}`}
          >
            {syncState === 'live' && (
              <>
                <span className="animate-ping absolute inline-flex h-7 w-7 rounded-lg bg-emerald-400/25" />
                <Radio className="w-4 h-4 relative" />
              </>
            )}
            {syncState === 'syncing' && (
              <RefreshCw className="w-4 h-4 animate-spin" />
            )}
            {syncState === 'stale' && <AlertTriangle className="w-4 h-4" />}
            {syncState === 'offline' && <WifiOff className="w-4 h-4" />}
          </div>

          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white leading-tight">
                {view.title}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wide px-2 py-0.5 rounded-md border ${view.badgeClass}`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    syncState === 'live'
                      ? 'bg-emerald-500 animate-pulse'
                      : syncState === 'syncing'
                      ? 'bg-sky-500 animate-pulse'
                      : syncState === 'stale'
                      ? 'bg-amber-500'
                      : 'bg-rose-500'
                  }`}
                />
                {view.badgeText}
              </span>
            </div>

            <p className="text-[11px] text-slate-600 dark:text-sky-200/75 truncate">
              {view.subtitle}
            </p>
          </div>
        </div>

        {/* Droite : horodatage dernière mise à jour + bouton rafraîchir */}
        <div className="flex items-center justify-between sm:justify-end gap-2.5 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200/70 dark:border-blue-900/50 shrink-0">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-sky-100/80 min-w-0">
            <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-sky-300/70 shrink-0" />
            <div className="flex flex-col leading-tight">
              <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400 dark:text-sky-300/60">
                Dernière mise à jour
              </span>
              <span className="font-mono font-bold tabular-nums text-slate-800 dark:text-white whitespace-nowrap">
                {lastUpdated ? (
                  <>
                    {lastUpdated}
                    <span className="text-slate-400 dark:text-sky-300/60 font-semibold">
                      {' '}
                      UTC+0
                    </span>
                    {elapsedMs !== null && (
                      <span className="text-slate-500 dark:text-sky-200/70 font-sans font-semibold ml-1.5">
                        · {formatElapsedFr(elapsedMs)}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="font-sans font-semibold text-slate-500 dark:text-sky-200/60">
                    En attente…
                  </span>
                )}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isSyncing}
            aria-label="Rafraîchir manuellement les données"
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 transition active:scale-95 disabled:cursor-not-allowed whitespace-nowrap shrink-0 shadow-xs ${view.buttonClass}`}
          >
            {justSynced && !isSyncing && syncState === 'live' ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>À jour</span>
              </>
            ) : (
              <>
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                />
                <span>
                  {isSyncing
                    ? 'Actualisation…'
                    : syncState === 'offline' || syncState === 'stale'
                    ? 'Réessayer'
                    : 'Actualiser'}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
};
