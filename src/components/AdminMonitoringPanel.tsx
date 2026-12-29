import React, { useEffect, useState, useCallback } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  RefreshCw,
  Server,
  ShieldAlert,
  Wifi,
  XCircle,
} from 'lucide-react';
import { safeReadJson } from '../utils/resilientFetch';

interface AdminMonitoringPanelProps {
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

interface MonitoringReport {
  status: 'HEALTHY' | 'DEGRADED' | 'CRITICAL';
  startedAt: string;
  uptimeSec: number;
  eventLoopLagMs: number;
  memoryMB: {
    rss: number;
    heapUsed: number;
    heapTotal: number;
  };
  metrics: {
    totalRequests: number;
    successCount: number;
    clientErrorCount: number;
    serverErrorCount: number;
    http502Count: number;
    http503Count: number;
    http504Count: number;
    slowRequestCount: number;
    clientRenderErrorCount: number;
    clientNetworkErrorCount: number;
    unhandledErrorCount: number;
    avgLatencyMs: number;
    p95LatencyMs: number;
  };
  upstreams: Array<{
    service: string;
    label: string;
    status: 'UP' | 'DEGRADED' | 'DOWN';
    lastCheckedAt: string | null;
    lastSuccessAt: string | null;
    lastErrorAt: string | null;
    lastError?: string;
    consecutiveFailures: number;
    lastLatencyMs?: number;
  }>;
  recentIncidents: Array<{
    id: string;
    timestamp: string;
    kind: string;
    source: 'server' | 'client';
    method?: string;
    path?: string;
    statusCode?: number;
    durationMs?: number;
    message: string;
  }>;
}

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export const AdminMonitoringPanel: React.FC<AdminMonitoringPanelProps> = ({ authFetch }) => {
  const [report, setReport] = useState<MonitoringReport | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<string>('');

  const fetchMonitoring = useCallback(
    async (manual = false) => {
      if (manual) setLoading(true);
      try {
        const res = await authFetch('/api/admin/monitoring');
        const data = await safeReadJson<{ success?: boolean; report?: MonitoringReport; error?: string }>(res);
        if (res.ok && data?.success && data.report) {
          setReport(data.report);
          setError(null);
          setLastRefreshed(new Date().toLocaleTimeString('fr-FR'));
        } else {
          setError(data?.error || `Erreur serveur HTTP ${res.status}`);
        }
      } catch (err: any) {
        setError(err?.message || 'Impossible de contacter le système de surveillance.');
      } finally {
        setLoading(false);
      }
    },
    [authFetch]
  );

  useEffect(() => {
    void fetchMonitoring();
    const timer = window.setInterval(() => {
      void fetchMonitoring(false);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [fetchMonitoring]);

  const statusConfig =
    report?.status === 'CRITICAL'
      ? {
          bg: 'bg-rose-500/15 border-rose-400/50 text-rose-200',
          badge: 'bg-rose-500 text-white',
          label: 'ALERTE CRITIQUE',
        }
      : report?.status === 'DEGRADED'
      ? {
          bg: 'bg-amber-500/15 border-amber-400/50 text-amber-200',
          badge: 'bg-amber-400 text-slate-950',
          label: 'DÉGRADÉ',
        }
      : {
          bg: 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200',
          badge: 'bg-emerald-400 text-slate-950',
          label: 'SYSTÈME OPÉRATIONNEL',
        };

  return (
    <div className="space-y-5 animate-in fade-in">
      <div className="rounded-3xl bg-[#061329] text-white border border-sky-400/35 p-5 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center shrink-0">
              <Activity className="w-5 h-5 text-sky-300" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">
                Surveillance Temps Réel (502 / 504 / Pannes & Latence)
              </h2>
              <p className="text-xs text-sky-100/75">
                Détection automatique des coupures, requêtes lentes, erreurs client Android et état des flux API.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {report && (
              <span className={`px-3 py-1 rounded-full text-[11px] font-black uppercase ${statusConfig.badge}`}>
                {statusConfig.label}
              </span>
            )}
            <button
              type="button"
              onClick={() => fetchMonitoring(true)}
              disabled={loading}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 px-3.5 py-2.5 text-xs font-semibold text-rose-200 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {report && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl bg-[#040E24] border border-blue-900/80 p-3">
              <div className="text-[10px] font-bold uppercase text-sky-200/70 flex items-center gap-1">
                <Server className="w-3 h-3" /> Disponibilité
              </div>
              <div className="text-xl font-black font-mono text-white mt-0.5">
                {formatDuration(report.uptimeSec)}
              </div>
              <div className="text-[10px] text-sky-200/60">
                Maj {lastRefreshed || '—'}
              </div>
            </div>

            <div className="rounded-2xl bg-[#040E24] border border-blue-900/80 p-3">
              <div className="text-[10px] font-bold uppercase text-sky-200/70 flex items-center gap-1">
                <Clock className="w-3 h-3" /> Latence Moy / P95
              </div>
              <div className="text-xl font-black font-mono text-sky-300 mt-0.5">
                {report.metrics.avgLatencyMs}ms
              </div>
              <div className="text-[10px] text-sky-200/60 font-mono">
                P95 : {report.metrics.p95LatencyMs}ms · Lag {report.eventLoopLagMs}ms
              </div>
            </div>

            <div className="rounded-2xl bg-[#040E24] border border-blue-900/80 p-3">
              <div className="text-[10px] font-bold uppercase text-rose-200/80 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 text-rose-400" /> Erreurs 502 / 504
              </div>
              <div className="text-xl font-black font-mono text-amber-300 mt-0.5">
                {report.metrics.http502Count} / {report.metrics.http504Count}
              </div>
              <div className="text-[10px] text-sky-200/60">
                Lentes : {report.metrics.slowRequestCount} · 503 : {report.metrics.http503Count}
              </div>
            </div>

            <div className="rounded-2xl bg-[#040E24] border border-blue-900/80 p-3">
              <div className="text-[10px] font-bold uppercase text-sky-200/70 flex items-center gap-1">
                <Cpu className="w-3 h-3" /> Mémoire & Client
              </div>
              <div className="text-xl font-black font-mono text-white mt-0.5">
                {report.memoryMB.heapUsed} MB
              </div>
              <div className="text-[10px] text-sky-200/60">
                RSS {report.memoryMB.rss} MB · Client err : {report.metrics.clientRenderErrorCount + report.metrics.clientNetworkErrorCount}
              </div>
            </div>
          </div>
        )}
      </div>

      {report && (
        <>
          {/* État des sources externes & tâches */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Wifi className="w-4 h-4 text-[#0284C7]" />
              <span>État des Flux Externes & Services</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {report.upstreams.map((up) => (
                <div
                  key={up.service}
                  className={`rounded-2xl p-3 border text-xs space-y-1 ${
                    up.status === 'UP'
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60'
                      : up.status === 'DEGRADED'
                      ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/60'
                      : 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-slate-900 dark:text-white truncate">
                      {up.label}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        up.status === 'UP'
                          ? 'bg-emerald-500 text-slate-950'
                          : up.status === 'DEGRADED'
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-rose-500 text-white'
                      }`}
                    >
                      {up.status === 'UP' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <XCircle className="w-3 h-3" />
                      )}
                      {up.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center justify-between">
                    <span>
                      {typeof up.lastLatencyMs === 'number' ? `${up.lastLatencyMs}ms` : 'En attente'}
                    </span>
                    <span>
                      {up.lastCheckedAt
                        ? new Date(up.lastCheckedAt).toLocaleTimeString('fr-FR')
                        : '—'}
                    </span>
                  </div>
                  {up.lastError && (
                    <p className="text-[11px] text-rose-700 dark:text-rose-300 font-semibold truncate">
                      {up.lastError}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Journal des incidents détectés */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-500" />
                <span>Journal des Incidents Détectés ({report.recentIncidents.length})</span>
              </h3>
              <span className="text-[11px] text-slate-500">
                Total requêtes : {report.metrics.totalRequests}
              </span>
            </div>

            {report.recentIncidents.length === 0 ? (
              <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/50 p-4 text-center text-xs font-bold text-emerald-700 dark:text-emerald-300">
                Aucun incident 502, 504, lenteur critique ou erreur client détecté depuis le démarrage.
              </div>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {report.recentIncidents.map((inc) => (
                  <div
                    key={inc.id}
                    className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-2.5 text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                            inc.kind.includes('502') || inc.kind.includes('504') || inc.kind === 'WORKER_CRASH'
                              ? 'bg-rose-500 text-white'
                              : inc.kind === 'SLOW_REQUEST'
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-sky-500 text-white'
                          }`}
                        >
                          {inc.kind}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px] font-bold uppercase text-slate-700 dark:text-slate-200">
                          {inc.source}
                        </span>
                        {inc.path && (
                          <span className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate max-w-[200px]">
                            {inc.path}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-slate-500">
                        {new Date(inc.timestamp).toLocaleTimeString('fr-FR')}
                        {typeof inc.durationMs === 'number' ? ` · ${inc.durationMs}ms` : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-700 dark:text-slate-300 break-words">
                      {inc.message}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
