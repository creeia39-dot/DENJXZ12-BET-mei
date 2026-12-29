import React, { useEffect, useState } from 'react';
import { WifiOff, RefreshCw, AlertTriangle, X } from 'lucide-react';
import {
  ConnectionHealthState,
  subscribeConnectionHealth,
  probeServerRecovery,
} from '../utils/resilientFetch';
import { useAppLanguage, translate } from '../utils/i18n';

export const OfflineIndicator: React.FC = () => {
  const lang = useAppLanguage();
  const [healthState, setHealthState] = useState<ConnectionHealthState>('ONLINE');
  const [isProbing, setIsProbing] = useState(false);
  const [dismissedState, setDismissedState] = useState<ConnectionHealthState | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeConnectionHealth((nextState) => {
      setHealthState(nextState);
      if (nextState === 'ONLINE') {
        setDismissedState(null);
      }
    });
    return unsubscribe;
  }, []);

  if (healthState === 'ONLINE' || dismissedState === healthState) return null;

  const handleRetryProbe = async () => {
    setIsProbing(true);
    try {
      await probeServerRecovery();
    } finally {
      setIsProbing(false);
    }
  };

  if (healthState === 'OFFLINE') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="bg-[#0B204A] text-sky-50 border-b border-amber-400/45 px-3 sm:px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-center gap-2.5 z-50 sticky top-0 shadow-sm"
      >
        <div className="flex items-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0 text-amber-300" />
          <span>{translate(lang, 'offlineBanner')}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleRetryProbe}
            disabled={isProbing}
            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-[11px] inline-flex items-center gap-1 transition disabled:opacity-60"
          >
            <RefreshCw className={`w-3 h-3 ${isProbing ? 'animate-spin' : ''}`} />
            <span>{translate(lang, 'retry')}</span>
          </button>
          <button
            type="button"
            onClick={() => setDismissedState(healthState)}
            aria-label="Fermer"
            className="min-w-[28px] min-h-[28px] rounded-lg hover:bg-white/10 flex items-center justify-center text-sky-200"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-[#061329] text-sky-50 border-b border-sky-400/40 px-3 sm:px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-center gap-2.5 z-50 sticky top-0 shadow-sm"
    >
      {healthState === 'RECONNECTING' ? (
        <>
          <RefreshCw className="w-3.5 h-3.5 shrink-0 text-sky-300 animate-spin" />
          <span>{translate(lang, 'reconnectingBanner')}</span>
        </>
      ) : (
        <>
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-300" />
          <span>{translate(lang, 'degradedBanner')}</span>
          <button
            type="button"
            onClick={handleRetryProbe}
            disabled={isProbing}
            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-[11px] inline-flex items-center gap-1 transition disabled:opacity-60"
          >
            <RefreshCw className={`w-3 h-3 ${isProbing ? 'animate-spin' : ''}`} />
            <span>{translate(lang, 'retry')}</span>
          </button>
          <button
            type="button"
            onClick={() => setDismissedState(healthState)}
            aria-label="Fermer"
            className="min-w-[28px] min-h-[28px] rounded-lg hover:bg-white/10 flex items-center justify-center text-sky-200"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </>
      )}
    </div>
  );
};
