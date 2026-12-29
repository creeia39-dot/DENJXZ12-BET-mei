import React, { useState, useEffect, useCallback } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  Users,
  Eye,
  Calendar,
  CalendarDays,
  CalendarRange,
  Radio,
  UserPlus,
  UserCheck,
  Globe,
  Smartphone,
  Monitor,
  Compass,
  FileText,
  RefreshCw,
  ShieldCheck,
  BarChart3,
} from 'lucide-react';
import { AdminVisitorAnalyticsPayload } from '../types';

interface AdminVisitorAnalyticsPanelProps {
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

type ChartRange = 'daily' | 'weekly' | 'monthly';

export const AdminVisitorAnalyticsPanel: React.FC<AdminVisitorAnalyticsPanelProps> = ({
  authFetch,
}) => {
  const [analytics, setAnalytics] = useState<AdminVisitorAnalyticsPayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [chartRange, setChartRange] = useState<ChartRange>('daily');

  const fetchAnalytics = useCallback(
    async (manual = false) => {
      if (manual) setIsRefreshing(true);
      try {
        const res = await authFetch('/api/admin/analytics', {
          headers: { Accept: 'application/json' },
        });
        const data = await res.json();
        if (!res.ok || !data?.success || !data.analytics) {
          setError(data?.error || 'Impossible de charger les statistiques visiteurs.');
          return;
        }
        setAnalytics(data.analytics);
        setError(null);
      } catch {
        setError('Erreur réseau lors de la lecture des statistiques visiteurs.');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [authFetch]
  );

  useEffect(() => {
    fetchAnalytics(false);
    const timer = window.setInterval(() => {
      fetchAnalytics(false);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [fetchAnalytics]);

  if (isLoading && !analytics) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-10 border border-slate-200 dark:border-slate-800 text-center space-y-3">
        <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
          Chargement des statistiques visiteurs en temps réel...
        </p>
      </div>
    );
  }

  if (error && !analytics) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-rose-200 dark:border-rose-900/50 text-center space-y-3">
        <p className="text-sm font-bold text-rose-600 dark:text-rose-400">{error}</p>
        <button
          type="button"
          onClick={() => fetchAnalytics(true)}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-black inline-flex items-center gap-2"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Réessayer</span>
        </button>
      </div>
    );
  }

  if (!analytics) return null;

  const { summary, charts, breakdowns } = analytics;
  const activeChartData =
    chartRange === 'daily'
      ? charts.daily
      : chartRange === 'weekly'
      ? charts.weekly
      : charts.monthly;

  const totalTypedVisitors = Math.max(
    1,
    summary.newVisitorsTotal + summary.returningVisitorsTotal
  );
  const newVisitorsPct = Math.round((summary.newVisitorsTotal / totalTypedVisitors) * 100);
  const returningVisitorsPct = 100 - newVisitorsPct;

  const getDeviceIcon = (key: string) => {
    if (key === 'Android' || key === 'iPhone') {
      return <Smartphone className="w-4 h-4 text-emerald-500 shrink-0" />;
    }
    if (key === 'Ordinateur') {
      return <Monitor className="w-4 h-4 text-blue-500 shrink-0" />;
    }
    return <Globe className="w-4 h-4 text-slate-400 shrink-0" />;
  };

  return (
    <div className="space-y-5 animate-in fade-in">
      {/* En-tête analytique + actualisation live */}
      <div className="bg-white dark:bg-[#061329] rounded-3xl p-5 border border-slate-200 dark:border-blue-800/60 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-sky-50 dark:bg-[#081736] border border-sky-200 dark:border-sky-500/40 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                Statistiques des Visiteurs en Direct
              </h2>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-300/70 dark:border-emerald-700/60">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="tabular-nums">{summary.onlineNow} en ligne</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-sky-200/75 mt-0.5">
              Visiteurs uniques dédupliqués, visites totales, appareils et pages consultées ({analytics.timezone}).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-sky-200/80 bg-slate-100 dark:bg-[#081736] px-2.5 py-1.5 rounded-xl">
            <ShieldCheck className="w-3.5 h-3.5 text-sky-500" />
            <span>Données protégées (Admin)</span>
          </span>
          <button
            type="button"
            onClick={() => fetchAnalytics(true)}
            disabled={isRefreshing}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] text-white text-xs font-black flex items-center gap-2 transition active:scale-95 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
        </div>
      </div>

      {/* 1 à 5 : Cartes KPI principales */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Total depuis lancement */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
            <span>Total visiteurs</span>
            <Users className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {summary.totalUniqueVisitors.toLocaleString('fr-FR')}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {summary.totalVisits.toLocaleString('fr-FR')} visites · {summary.totalPageViews.toLocaleString('fr-FR')} vues
          </div>
        </div>

        {/* Aujourd'hui */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
            <span>Aujourd&apos;hui</span>
            <Calendar className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {summary.todayUniqueVisitors.toLocaleString('fr-FR')}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {summary.todayVisits.toLocaleString('fr-FR')} visites du jour
          </div>
        </div>

        {/* Cette semaine */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
            <span>Cette semaine</span>
            <CalendarDays className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {summary.weekUniqueVisitors.toLocaleString('fr-FR')}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {summary.weekVisits.toLocaleString('fr-FR')} visites
          </div>
        </div>

        {/* Ce mois */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
            <span>Ce mois</span>
            <CalendarRange className="w-4 h-4 text-cyan-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {summary.monthUniqueVisitors.toLocaleString('fr-FR')}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {summary.monthVisits.toLocaleString('fr-FR')} visites
          </div>
        </div>

        {/* En ligne actuellement */}
        <div className="bg-emerald-50/80 dark:bg-emerald-950/30 rounded-2xl p-4 border border-emerald-300/70 dark:border-emerald-700/60 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[11px] font-black text-emerald-700 dark:text-emerald-300">
            <span>En ligne</span>
            <Radio className="w-4 h-4 text-emerald-500 animate-pulse" />
          </div>
          <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
            {summary.onlineNow.toLocaleString('fr-FR')}
          </div>
          <div className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80 tabular-nums">
            Actifs ({Math.round(analytics.onlineWindowSeconds / 60)} min)
          </div>
        </div>

        {/* Nouveaux vs Réguliers */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
            <span>Nouveaux / Réguliers</span>
            <Eye className="w-4 h-4 text-rose-500" />
          </div>
          <div className="flex items-baseline gap-1.5 text-sm font-black tabular-nums">
            <span className="text-emerald-600 dark:text-emerald-400">
              {summary.newVisitorsTotal.toLocaleString('fr-FR')}
            </span>
            <span className="text-slate-400">/</span>
            <span className="text-amber-600 dark:text-amber-400">
              {summary.returningVisitorsTotal.toLocaleString('fr-FR')}
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
            <div
              className="bg-emerald-500 h-full transition-all"
              style={{ width: `${newVisitorsPct}%` }}
            />
            <div
              className="bg-amber-400 h-full transition-all"
              style={{ width: `${returningVisitorsPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
            <span className="flex items-center gap-1">
              <UserPlus className="w-3 h-3 text-emerald-500" />
              Nouv. {newVisitorsPct}%
            </span>
            <span className="flex items-center gap-1">
              <UserCheck className="w-3 h-3 text-amber-500" />
              Rég. {returningVisitorsPct}%
            </span>
          </div>
        </div>
      </div>

      {/* 6 : Graphique des visites par jour, semaine et mois */}
      <div className="bg-white dark:bg-[#061329] rounded-3xl p-5 border border-slate-200 dark:border-blue-800/60 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
              Évolution des Visiteurs Uniques &amp; Visites Totales
            </h3>
            <p className="text-xs text-slate-500 dark:text-sky-200/75">
              Comparaison entre personnes uniques et nombre total de sessions ouvertes.
            </p>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-[#081736] border border-slate-200 dark:border-blue-800/60 text-xs font-bold">
            {(
              [
                { id: 'daily', label: 'Jour (14j)' },
                { id: 'weekly', label: 'Semaine (8s)' },
                { id: 'monthly', label: 'Mois (6m)' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setChartRange(item.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg transition ${
                  chartRange === item.id
                    ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                    : 'text-slate-600 dark:text-sky-200/75 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={activeChartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="dxzUniqueGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0EA5E9" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="dxzVisitsGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#F59E0B" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#94A3B8' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: '#94A3B8' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#061329',
                  borderColor: 'rgba(251,191,36,0.45)',
                  borderRadius: '14px',
                  fontSize: '12px',
                  color: '#F8FAFC',
                }}
              />
              <Area
                type="monotone"
                dataKey="totalVisits"
                name="Visites totales"
                stroke="#F59E0B"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#dxzVisitsGrad)"
              />
              <Area
                type="monotone"
                dataKey="uniqueVisitors"
                name="Visiteurs uniques"
                stroke="#0EA5E9"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#dxzUniqueGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-sky-200/75 pt-1 border-t border-slate-100 dark:border-blue-900/50">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-bold">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0EA5E9]" />
              Visiteurs uniques
            </span>
            <span className="inline-flex items-center gap-1.5 font-bold">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              Visites totales
            </span>
          </div>
          <span className="tabular-nums">
            Aujourd&apos;hui : {summary.todayNewVisitors} nouveaux · {summary.todayReturningVisitors} réguliers
          </span>
        </div>
      </div>

      {/* 7, 8, 9, 10 : Répartitions détaillées (Appareils, Navigateurs, Pays, Pages consultées) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 8. Appareils utilisés */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-emerald-500" />
              <span>Types d&apos;appareils utilisés</span>
            </h3>
            <span className="text-[11px] font-bold text-slate-400">Android · iPhone · PC</span>
          </div>

          <div className="space-y-2.5">
            {breakdowns.devices.map((item) => (
              <div key={item.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                    {getDeviceIcon(item.key)}
                    <span>{item.label}</span>
                  </span>
                  <span className="font-mono font-black text-slate-900 dark:text-white tabular-nums">
                    {item.count.toLocaleString('fr-FR')}{' '}
                    <span className="text-slate-400 font-semibold">({item.percentage}%)</span>
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      item.key === 'Android'
                        ? 'bg-emerald-500'
                        : item.key === 'iPhone'
                        ? 'bg-amber-400'
                        : item.key === 'Ordinateur'
                        ? 'bg-blue-500'
                        : 'bg-slate-400'
                    }`}
                    style={{ width: `${Math.max(item.count > 0 ? 4 : 0, item.percentage)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 9. Navigateurs utilisés */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Compass className="w-4 h-4 text-blue-500" />
              <span>Navigateurs utilisés</span>
            </h3>
            <span className="text-[11px] font-bold text-slate-400 tabular-nums">
              {breakdowns.browsers.length} détectés
            </span>
          </div>

          {breakdowns.browsers.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
              Aucun visiteur enregistré pour l&apos;instant.
            </p>
          ) : (
            <div className="space-y-2.5">
              {breakdowns.browsers.slice(0, 6).map((item) => (
                <div key={item.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800 dark:text-slate-200 truncate pr-2">
                      {item.label}
                    </span>
                    <span className="font-mono font-black text-slate-900 dark:text-white tabular-nums shrink-0">
                      {item.count.toLocaleString('fr-FR')}{' '}
                      <span className="text-slate-400 font-semibold">({item.percentage}%)</span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all"
                      style={{ width: `${Math.max(item.count > 0 ? 4 : 0, item.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 7. Répartition par pays */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-amber-500" />
              <span>Répartition des visites par pays</span>
            </h3>
            <span className="text-[11px] font-bold text-slate-400 tabular-nums">
              {breakdowns.countries.length} zone(s)
            </span>
          </div>

          {breakdowns.countries.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
              En attente des premières connexions géolocalisées.
            </p>
          ) : (
            <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
              {breakdowns.countries.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-1.5 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 font-mono text-[10px] font-black text-slate-700 dark:text-slate-200 shrink-0">
                      {item.key}
                    </span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                      {item.label}
                    </span>
                  </div>
                  <div className="font-mono font-black text-slate-900 dark:text-white tabular-nums shrink-0">
                    {item.count.toLocaleString('fr-FR')}{' '}
                    <span className="text-slate-400 font-semibold">({item.percentage}%)</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 10. Pages les plus consultées */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-rose-500" />
              <span>Pages les plus consultées</span>
            </h3>
            <span className="text-[11px] font-bold text-slate-400 tabular-nums">
              {summary.totalPageViews.toLocaleString('fr-FR')} vues
            </span>
          </div>

          {breakdowns.topPages.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
              Aucune consultation de page enregistrée pour le moment.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
              {breakdowns.topPages.map((item, idx) => (
                <div key={item.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                      <span className="font-mono text-slate-400 mr-1.5">#{idx + 1}</span>
                      {item.label}
                    </span>
                    <span className="font-mono font-black text-slate-900 dark:text-white tabular-nums shrink-0">
                      {item.count.toLocaleString('fr-FR')} vues
                      {typeof item.uniqueVisitors === 'number' && (
                        <span className="text-slate-400 font-semibold">
                          {' '}· {item.uniqueVisitors} uniq.
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#0EA5E9] to-amber-400 transition-all"
                      style={{ width: `${Math.max(item.count > 0 ? 4 : 0, item.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
