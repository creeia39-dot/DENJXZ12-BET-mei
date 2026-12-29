import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Info,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Trophy,
  WifiOff,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  AviatorPeriodKey,
  AviatorStatsApiResponse,
  AviatorStatsPeakRecord,
} from '../utils/aviatorEngineTypes';

const AUTO_REFRESH_MS = 5 * 60 * 1000; // Actualisation automatique toutes les 5 min

const PERIOD_TABS: Array<{ id: AviatorPeriodKey; label: string }> = [
  { id: '7d', label: '7 jours' },
  { id: '30d', label: '30 jours' },
  { id: '90d', label: '90 jours' },
  { id: 'all', label: 'Historique global' },
];

const BAND_COLORS = ['#64748B', '#38BDF8', '#8B5CF6', '#C084FC', '#FACC15'];

function formatDateFr(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatDateTimeFr(iso: string | null | undefined): string {
  if (!iso) return 'Jamais';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatPeakLabel(rec: AviatorStatsPeakRecord | null): string {
  if (!rec) return '—';
  const dateLabel = formatDateFr(rec.date);
  return rec.timeUtc ? `${dateLabel} · ${rec.timeUtc} UTC` : dateLabel;
}

export const AviatorStatsPublicPanel: React.FC = () => {
  const [response, setResponse] = useState<AviatorStatsApiResponse | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState<AviatorPeriodKey>('7d');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [recordsView, setRecordsView] = useState<'monthly' | 'top'>('monthly');

  const loadStats = useCallback(async (forceRefresh: boolean = false) => {
    if (forceRefresh) setIsRefreshing(true);

    try {
      const url = forceRefresh ? '/api/aviator/aviatorstats?refresh=1' : '/api/aviator/aviatorstats';
      const res = await fetch(url, { cache: 'no-store' });
      const json: AviatorStatsApiResponse = await res.json();
      setResponse(json);
      setFetchError(json.error || null);
    } catch {
      setFetchError(
        'Impossible de contacter le serveur pour récupérer les statistiques publiques AviatorStats.'
      );
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadStats(false);
    const id = window.setInterval(() => {
      void loadStats(false);
    }, AUTO_REFRESH_MS);
    return () => window.clearInterval(id);
  }, [loadStats]);

  const payload = response?.data || null;
  const activeWindow = payload?.windows[selectedPeriod] || null;

  const filteredDaily = useMemo(() => {
    if (!payload?.daily?.length) return [];
    if (selectedPeriod === '7d') return payload.daily.slice(-7);
    if (selectedPeriod === '30d') return payload.daily.slice(-30);
    if (selectedPeriod === '90d') return payload.daily.slice(-90);
    return payload.daily;
  }, [payload, selectedPeriod]);

  const statusInfo = useMemo(() => {
    if (!response) {
      return {
        label: 'Chargement…',
        className: 'bg-sky-500/15 text-sky-200 border-sky-400/35',
        Icon: RefreshCw,
      };
    }
    if (response.status === 'CONNECTED' && !response.isStale) {
      return {
        label: 'Source connectée · Auto-actualisation',
        className: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40',
        Icon: CheckCircle2,
      };
    }
    if (response.status === 'DEGRADED' && payload) {
      return {
        label: 'En cache · Source instable',
        className: 'bg-amber-500/15 text-amber-200 border-amber-400/40',
        Icon: AlertTriangle,
      };
    }
    return {
      label: 'Source indisponible',
      className: 'bg-rose-500/15 text-rose-200 border-rose-400/45',
      Icon: WifiOff,
    };
  }, [response, payload]);

  const StatusIcon = statusInfo.Icon;

  return (
    <section
      aria-label="Statistiques publiques AviatorStats"
      className="rounded-3xl bg-gradient-to-br from-[#040E24] via-[#071735] to-[#110826] border border-sky-400/40 p-4 sm:p-5 space-y-4 shadow-[0_14px_40px_rgba(2,8,23,0.55)]"
    >
      {/* En-tête source publique automatique */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
              AviatorStats · Flux public automatique
            </h2>
            <span
              className={`px-2.5 py-0.5 rounded-full border text-[10.5px] font-bold inline-flex items-center gap-1 ${statusInfo.className}`}
            >
              <StatusIcon className={`w-3 h-3 ${!response ? 'animate-spin' : ''}`} />
              <span>{statusInfo.label}</span>
            </span>
          </div>
          <p className="text-[11.5px] text-sky-200/80 leading-snug">
            Endpoint public : <span className="font-mono text-sky-300">aviatorstats.com/api/v1/game.json</span> · Aucune clé API ni token requis
          </p>
        </div>

        <button
          type="button"
          disabled={isRefreshing || isLoading}
          onClick={() => void loadStats(true)}
          className="min-h-[40px] px-3.5 rounded-xl bg-sky-600/25 hover:bg-sky-600/40 border border-sky-400/45 text-sky-100 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition active:scale-95 disabled:opacity-50 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>{isRefreshing ? 'Actualisation…' : 'Actualiser'}</span>
        </button>
      </div>

      {/* Distinction stricte : Modélisé vs 1xBet réel */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        <div className="rounded-2xl bg-sky-950/55 border border-sky-400/35 px-3.5 py-2.5 flex items-start gap-2.5 text-[11.5px] text-sky-100 leading-relaxed">
          <Info className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
          <div>
            <div className="font-extrabold text-sky-200 uppercase tracking-wide text-[10.5px]">
              Statistiques modélisées ({payload?.meta.license || 'CC BY 4.0'})
            </div>
            <span>
              Échantillon statistique généré à partir du RTP théorique publié (
              <strong>{payload?.game.theoreticalRtpPct ?? 97}%</strong>, modèle{' '}
              <strong>{payload?.meta.modelVersion || 'v3'}</strong>). Aucun vol individuel manquant n’est inventé.
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-amber-950/45 border border-amber-400/40 px-3.5 py-2.5 flex items-start gap-2.5 text-[11.5px] text-amber-100 leading-relaxed">
          <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
          <div>
            <div className="font-extrabold text-amber-200 uppercase tracking-wide text-[10.5px]">
              Résultats réels 1xBet non connectés
            </div>
            <span>
              Ces chiffres <strong>ne sont pas des résultats observés en direct sur 1xBet</strong>. Sans flux API officiel autorisé, aucun tirage individuel 1xBet n’est récupéré ni affiché ici.
            </span>
          </div>
        </div>
      </div>

      {/* Message d'erreur clair si la source est indisponible ou dégradée */}
      {(fetchError || (response && !response.success)) && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-950/60 border border-rose-400/50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-rose-100"
        >
          <div className="flex items-start gap-2.5">
            <WifiOff className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
            <div>
              <div className="font-extrabold text-rose-200">
                {payload
                  ? 'Source AviatorStats temporairement indisponible (données en cache affichées)'
                  : 'Source AviatorStats indisponible'}
              </div>
              <p className="text-rose-100/90 mt-0.5">
                {fetchError ||
                  response?.error ||
                  'Impossible de récupérer les statistiques publiques depuis AviatorStats.'}
              </p>
              {response?.lastSuccessfulSyncAt && (
                <p className="text-[11px] text-rose-200/75 mt-0.5">
                  Dernière synchronisation réussie : {formatDateTimeFr(response.lastSuccessfulSyncAt)}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadStats(true)}
            className="min-h-[36px] px-3 rounded-xl bg-rose-600/35 hover:bg-rose-600/55 border border-rose-300/45 text-white font-bold text-[11px] shrink-0"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* État chargement initial sans cache */}
      {isLoading && !payload && (
        <div className="rounded-2xl bg-[#020817]/80 border border-sky-400/20 p-8 text-center text-xs text-sky-200/80 space-y-2">
          <RefreshCw className="w-5 h-5 text-sky-400 animate-spin mx-auto" />
          <p>Récupération automatique des statistiques publiques AviatorStats…</p>
        </div>
      )}

      {/* Données valides affichées */}
      {payload && activeWindow && (
        <>
          {/* Métadonnées de fraîcheur */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-sky-200/75 bg-[#020817]/70 border border-sky-400/20 rounded-xl px-3 py-2">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-sky-400" />
              <span>
                Période couverte :{' '}
                <strong className="text-white">
                  {formatDateFr(payload.firstDay)} → {formatDateFr(payload.lastDay)}
                </strong>{' '}
                ({payload.windows.all.days} jours)
              </span>
            </span>
            <span className="tabular-nums">
              Dernière maj :{' '}
              <strong className="text-sky-200">
                {formatDateTimeFr(response?.lastSuccessfulSyncAt || payload.fetchedAt)}
              </strong>
              {response?.cached ? ' (cache serveur)' : ''}
            </span>
          </div>

          {/* Sélecteur des 4 périodes demandées */}
          <div
            role="tablist"
            aria-label="Période des statistiques AviatorStats"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
          >
            {PERIOD_TABS.map((tab) => {
              const active = selectedPeriod === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedPeriod(tab.id)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap border transition active:scale-95 shrink-0 ${
                    active
                      ? 'bg-gradient-to-r from-sky-600 to-violet-600 border-sky-300/60 text-white shadow-[0_6px_16px_rgba(14,165,233,0.35)]'
                      : 'bg-[#020817] border-sky-400/25 text-sky-200/80 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* KPIs de la période sélectionnée */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <div className="rounded-2xl bg-[#020817]/90 border border-sky-400/25 p-3">
              <div className="text-[11px] text-sky-200/70">Vols modélisés</div>
              <div className="text-lg sm:text-xl font-extrabold text-white tabular-nums mt-0.5">
                {activeWindow.rounds.toLocaleString('fr-FR')}
              </div>
              <div className="text-[10.5px] text-sky-300/65 tabular-nums">
                {activeWindow.days} jours
              </div>
            </div>

            <div className="rounded-2xl bg-[#020817]/90 border border-violet-400/30 p-3">
              <div className="text-[11px] text-violet-200/75">Multiplicateur moyen</div>
              <div className="text-lg sm:text-xl font-extrabold text-violet-200 tabular-nums mt-0.5">
                x{activeWindow.avgMultiplier.toFixed(2)}
              </div>
              <div className="text-[10.5px] text-violet-300/65">
                Moy. arithm. modélisée
              </div>
            </div>

            <div className="rounded-2xl bg-[#020817]/90 border border-amber-400/35 p-3">
              <div className="text-[11px] text-amber-200/80">Max enregistré</div>
              <div className="text-lg sm:text-xl font-extrabold text-amber-300 tabular-nums mt-0.5">
                {activeWindow.max ? `x${activeWindow.max.m.toLocaleString('fr-FR')}` : '—'}
              </div>
              <div className="text-[10.5px] text-amber-200/70 truncate">
                {activeWindow.max ? formatDateFr(activeWindow.max.date) : '—'}
              </div>
            </div>

            <div className="rounded-2xl bg-[#020817]/90 border border-fuchsia-400/30 p-3">
              <div className="text-[11px] text-fuchsia-200/80">
                Fréquence ≥ x{payload.bigThreshold}
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-fuchsia-300 tabular-nums mt-0.5">
                {activeWindow.bigRatePct.toFixed(1)}%
              </div>
              <div className="text-[10.5px] text-fuchsia-200/65 tabular-nums">
                {activeWindow.big.toLocaleString('fr-FR')} vols
              </div>
            </div>

            <div className="rounded-2xl bg-[#020817]/90 border border-sky-400/25 p-3">
              <div className="text-[11px] text-sky-200/70">Plus long écart</div>
              <div className="text-lg sm:text-xl font-extrabold text-sky-300 tabular-nums mt-0.5">
                {activeWindow.longestGap}
              </div>
              <div className="text-[10.5px] text-sky-300/65">
                vols sans ≥ x{payload.bigThreshold}
              </div>
            </div>

            <div className="rounded-2xl bg-[#020817]/90 border border-emerald-400/25 p-3">
              <div className="text-[11px] text-emerald-200/75">Heure de pic (UTC)</div>
              <div className="text-lg sm:text-xl font-extrabold text-emerald-300 tabular-nums mt-0.5">
                {activeWindow.peakHour !== null
                  ? `${String(activeWindow.peakHour).padStart(2, '0')}h00`
                  : '—'}
              </div>
              <div className="text-[10.5px] text-emerald-200/65">
                Fréquence ≥ x{payload.bigThreshold}
              </div>
            </div>
          </div>

          {/* Graphiques : Répartition par tranches + Évolution quotidienne */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-[#020817]/85 border border-sky-400/25 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-sky-400" />
                  <h3 className="text-xs sm:text-sm font-bold text-white">
                    Fréquences par tranche ({activeWindow.label})
                  </h3>
                </div>
                <span className="text-[10.5px] text-sky-300/70">Modélisé</span>
              </div>

              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={activeWindow.bands}
                    margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(125,211,252,0.14)" />
                    <XAxis dataKey="label" tick={{ fill: '#BAE6FD', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#BAE6FD', fontSize: 11 }} unit="%" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#020817',
                        borderColor: '#38BDF8',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                      formatter={(val: any, _n: any, props: any) => [
                        `${Number(val).toFixed(1)}% (${Number(props?.payload?.count || 0).toLocaleString('fr-FR')} vols)`,
                        'Part',
                      ]}
                    />
                    <Bar dataKey="percent" radius={[8, 8, 0, 0]}>
                      {activeWindow.bands.map((b, idx) => (
                        <Cell key={b.label} fill={BAND_COLORS[idx % BAND_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-5 gap-1.5 text-center text-[10.5px] tabular-nums">
                {activeWindow.bands.map((b, idx) => (
                  <div
                    key={b.label}
                    className="rounded-lg bg-[#081736]/75 border border-sky-400/15 py-1.5 px-1"
                  >
                    <div
                      className="font-extrabold"
                      style={{ color: BAND_COLORS[idx % BAND_COLORS.length] }}
                    >
                      {b.label}
                    </div>
                    <div className="text-white font-bold">{b.percent.toFixed(1)}%</div>
                    <div className="text-sky-200/60 text-[9.5px]">
                      {b.count.toLocaleString('fr-FR')}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-[#020817]/85 border border-sky-400/25 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-fuchsia-400" />
                  <h3 className="text-xs sm:text-sm font-bold text-white">
                    Évolution quotidienne — Taux ≥ x{payload.bigThreshold} &amp; Vols
                  </h3>
                </div>
                <span className="text-[10.5px] text-sky-300/70">
                  {filteredDaily.length} j
                </span>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={filteredDaily}
                    margin={{ top: 8, right: 8, left: -14, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(125,211,252,0.14)" />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#BAE6FD', fontSize: 10 }}
                      minTickGap={16}
                    />
                    <YAxis
                      yAxisId="left"
                      tick={{ fill: '#BAE6FD', fontSize: 10 }}
                      domain={[0, 'auto']}
                      unit="%"
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fill: '#FACC15', fontSize: 10 }}
                      domain={['dataMin - 200', 'dataMax + 200']}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#020817',
                        borderColor: '#8B5CF6',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                      formatter={(val: any, name: any) => {
                        if (name === 'Taux ≥ 10x') return [`${Number(val).toFixed(1)}%`, name];
                        return [Number(val).toLocaleString('fr-FR'), name];
                      }}
                      labelFormatter={(label: any, items: any) => {
                        const row = items?.[0]?.payload;
                        return row
                          ? `${formatDateFr(row.date)} · Max x${Number(row.max).toLocaleString('fr-FR')}`
                          : String(label);
                      }}
                    />
                    <Area
                      yAxisId="left"
                      type="monotone"
                      dataKey="bigRatePct"
                      name="Taux ≥ 10x"
                      stroke="#C084FC"
                      fill="rgba(192,132,252,0.22)"
                      strokeWidth={2}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="rounds"
                      name="Vols/jour"
                      stroke="#38BDF8"
                      strokeWidth={1.8}
                      dot={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Records mensuels & Top multiplicateurs */}
          <div className="rounded-2xl bg-[#020817]/85 border border-amber-400/25 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-300" />
                <h3 className="text-xs sm:text-sm font-bold text-white">
                  Records de multiplicateurs maximums (échantillon modélisé)
                </h3>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRecordsView('monthly')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                    recordsView === 'monthly'
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      : 'bg-[#081736]/60 border-sky-400/20 text-sky-200/75'
                  }`}
                >
                  Records mensuels ({payload.records.monthlyBest.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRecordsView('top')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                    recordsView === 'top'
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      : 'bg-[#081736]/60 border-sky-400/20 text-sky-200/75'
                  }`}
                >
                  Top enregistrés ({Math.min(12, payload.records.top.length)})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {(recordsView === 'monthly'
                ? payload.records.monthlyBest
                : payload.records.top.slice(0, 12)
              ).map((rec, idx) => (
                <div
                  key={`${recordsView}-${rec.date}-${rec.t ?? idx}`}
                  className="rounded-xl bg-[#081736]/75 border border-sky-400/20 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">
                      {formatPeakLabel(rec)}
                    </div>
                    <div className="text-[10.5px] text-sky-300/65 inline-flex items-center gap-1">
                      <Activity className="w-3 h-3" />
                      <span>Modélisé · AviatorStats</span>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-lg bg-amber-400/20 border border-amber-400/45 text-amber-300 font-extrabold tabular-nums shrink-0">
                    x{rec.m.toLocaleString('fr-FR')}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Note de licence / provenance */}
          <p className="text-[10.5px] text-sky-200/65 leading-relaxed">
            Source : AviatorStats ({payload.meta.license}) — « {payload.meta.disclaimer} ».
            Généré par la source le {formatDateTimeFr(payload.meta.generatedAt)}. Les statistiques
            affichées proviennent exclusivement de ce JSON public ; aucune donnée manquante n’est inventée.
          </p>
        </>
      )}
    </section>
  );
};
