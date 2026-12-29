import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  WifiOff,
  RefreshCw,
  ShieldAlert,
  Info,
  Clock,
  BarChart3,
  Globe,
  Trophy,
  Scale,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  AviatorPeriodKey,
  AviatorStatsApiResponse,
} from '../utils/aviatorEngineTypes';

type CrashPublicSourceId = 'aviator' | 'jetx' | 'spaceman';

interface AllCrashSourcesResponse {
  success: boolean;
  connectedCount: number;
  totalSources: number;
  sources: Partial<Record<CrashPublicSourceId, AviatorStatsApiResponse>>;
  error?: string;
}

interface CrashPublicSourcesCardProps {
  userCount?: number;
  userRateAtLeast1000?: number;
  userMean?: number;
}

const SOURCE_META: Array<{
  id: CrashPublicSourceId;
  shortName: string;
  provider: string;
  rtpHint: string;
}> = [
  { id: 'aviator', shortName: 'Aviator', provider: 'Spribe', rtpHint: '97%' },
  { id: 'jetx', shortName: 'JetX', provider: 'SmartSoft', rtpHint: '97%' },
  { id: 'spaceman', shortName: 'Spaceman', provider: 'Pragmatic', rtpHint: '96.5%' },
];

const PERIOD_OPTIONS: Array<{ id: AviatorPeriodKey; label: string }> = [
  { id: '7d', label: '7j' },
  { id: '30d', label: '30j' },
  { id: '90d', label: '90j' },
  { id: 'all', label: 'Global' },
];

const BAND_COLORS = ['#71717A', '#A855F7', '#C084FC', '#E879F9', '#FACC15'];
const AUTO_REFRESH_MS = 5 * 60 * 1000;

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
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const CrashPublicSourcesCard: React.FC<CrashPublicSourcesCardProps> = ({
  userCount = 0,
  userRateAtLeast1000 = 0,
  userMean = 0,
}) => {
  const [bundle, setBundle] = useState<AllCrashSourcesResponse | null>(null);
  const [selectedSource, setSelectedSource] = useState<CrashPublicSourceId>('aviator');
  const [selectedPeriod, setSelectedPeriod] = useState<AviatorPeriodKey>('7d');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [networkError, setNetworkError] = useState<string | null>(null);

  const loadSources = useCallback(async (forceRefresh: boolean = false) => {
    if (forceRefresh) setIsRefreshing(true);
    try {
      const url = forceRefresh ? '/api/crash/public-sources?refresh=1' : '/api/crash/public-sources';
      const res = await fetch(url, { cache: 'no-store' });
      const json: AllCrashSourcesResponse = await res.json();
      setBundle(json);
      setNetworkError(json.error || null);
    } catch {
      setNetworkError('Impossible de joindre le serveur pour charger les sources publiques Crash.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadSources(false);
    const id = window.setInterval(() => {
      void loadSources(false);
    }, AUTO_REFRESH_MS);
    return () => window.clearInterval(id);
  }, [loadSources]);

  const activeResponse = bundle?.sources?.[selectedSource] || null;
  const activePayload = activeResponse?.data || null;
  const activeWindow = activePayload?.windows?.[selectedPeriod] || null;

  const connectedCount = useMemo(() => {
    if (!bundle?.sources) return 0;
    return SOURCE_META.filter((s) => Boolean(bundle.sources?.[s.id]?.data)).length;
  }, [bundle]);

  const rateDiff10x = useMemo(() => {
    if (!activeWindow || userCount < 5) return null;
    return Math.round((userRateAtLeast1000 - activeWindow.bigRatePct) * 10) / 10;
  }, [activeWindow, userCount, userRateAtLeast1000]);

  return (
    <section
      aria-label="Sources publiques Crash connectées"
      className="rounded-3xl bg-gradient-to-br from-[#0D051B] via-[#170A2E] to-[#080311] border border-violet-500/45 p-4 sm:p-5 space-y-3.5 shadow-[0_14px_40px_rgba(88,28,135,0.28)]"
    >
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Globe className="w-4 h-4 text-fuchsia-400 shrink-0" />
            <h2 className="text-sm sm:text-base font-extrabold text-white">
              Sources publiques Crash connectées
            </h2>
            <span
              className={`px-2 py-0.5 rounded-full border text-[10.5px] font-bold inline-flex items-center gap-1 ${
                connectedCount > 0
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40'
                  : 'bg-rose-500/15 text-rose-200 border-rose-400/40'
              }`}
            >
              {connectedCount > 0 ? (
                <CheckCircle2 className="w-3 h-3" />
              ) : (
                <WifiOff className="w-3 h-3" />
              )}
              <span>
                {isLoading ? 'Connexion…' : `${connectedCount}/3 actives`}
              </span>
            </span>
          </div>
          <p className="text-[11px] text-violet-200/75">
            Flux publics CC BY 4.0 (Aviator · JetX · Spaceman) — aucune clé API ni token requis
          </p>
        </div>

        <button
          type="button"
          disabled={isRefreshing || isLoading}
          onClick={() => void loadSources(true)}
          className="min-h-[38px] px-3 rounded-xl bg-black/55 hover:bg-violet-950/70 border border-violet-400/40 text-violet-100 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition active:scale-95 disabled:opacity-50 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>{isRefreshing ? 'Actualisation…' : 'Actualiser'}</span>
        </button>
      </div>

      {/* Bandeau transparence : Modélisé vs 1xBet réel */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] leading-snug">
        <div className="rounded-2xl bg-violet-950/55 border border-violet-400/30 px-3 py-2 flex items-start gap-2 text-violet-100">
          <Info className="w-3.5 h-3.5 text-fuchsia-300 shrink-0 mt-0.5" />
          <span>
            <strong>Données publiques modélisées (CC BY 4.0)</strong> issues des RTP officiels publiés.
            Aucun vol manquant n’est inventé.
          </span>
        </div>
        <div className="rounded-2xl bg-amber-950/40 border border-amber-400/35 px-3 py-2 flex items-start gap-2 text-amber-100">
          <ShieldAlert className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
          <span>
            <strong>Pas de flux direct 1xBet :</strong> ces statistiques servent de référence externe,
            séparées de vos multiplicateurs saisis manuellement.
          </span>
        </div>
      </div>

      {/* Sélecteur des 3 jeux Crash connectés */}
      <div className="grid grid-cols-3 gap-2">
        {SOURCE_META.map((src) => {
          const itemRes = bundle?.sources?.[src.id];
          const active = selectedSource === src.id;
          const ok = Boolean(itemRes?.data) && itemRes?.status === 'CONNECTED';
          const degraded = Boolean(itemRes?.data) && itemRes?.status !== 'CONNECTED';
          return (
            <button
              key={src.id}
              type="button"
              onClick={() => setSelectedSource(src.id)}
              className={`rounded-2xl border p-2.5 text-left transition active:scale-[0.98] ${
                active
                  ? 'bg-gradient-to-br from-violet-700/80 to-fuchsia-700/60 border-fuchsia-300/65 text-white shadow-[0_6px_18px_rgba(147,51,234,0.35)]'
                  : 'bg-black/60 border-violet-500/25 text-violet-200 hover:border-violet-400/50'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-extrabold truncate">{src.shortName}</span>
                <span
                  title={ok ? 'Connectée' : degraded ? 'En cache' : 'Indisponible'}
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isLoading
                      ? 'bg-violet-400 animate-pulse'
                      : ok
                      ? 'bg-emerald-400'
                      : degraded
                      ? 'bg-amber-400'
                      : 'bg-rose-400'
                  }`}
                />
              </div>
              <div className="text-[10px] opacity-80 truncate">
                {src.provider} · RTP {itemRes?.data?.game.theoreticalRtpPct ?? src.rtpHint}
              </div>
            </button>
          );
        })}
      </div>

      {/* Erreur globale ou par source */}
      {(networkError || activeResponse?.error) && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-950/55 border border-rose-400/45 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-100"
        >
          <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="font-bold text-rose-200">
              {activePayload
                ? 'Source temporairement instable (dernières données en cache affichées)'
                : 'Source actuellement indisponible'}
            </div>
            <p className="text-rose-100/90 mt-0.5">
              {activeResponse?.error || networkError}
            </p>
          </div>
        </div>
      )}

      {/* Chargement initial */}
      {isLoading && !activePayload && (
        <div className="rounded-2xl bg-black/50 border border-violet-500/20 p-6 text-center text-xs text-violet-200/75 space-y-2">
          <RefreshCw className="w-5 h-5 text-fuchsia-400 animate-spin mx-auto" />
          <p>Connexion automatique aux sources publiques Crash…</p>
        </div>
      )}

      {/* Contenu des statistiques de la source active */}
      {activePayload && activeWindow && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {PERIOD_OPTIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPeriod(p.id)}
                  className={`px-3 py-1 rounded-xl text-[11px] font-bold border transition ${
                    selectedPeriod === p.id
                      ? 'bg-fuchsia-600 border-fuchsia-300/60 text-white'
                      : 'bg-black/60 border-violet-500/25 text-violet-200/80 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="text-[10.5px] text-violet-200/70 inline-flex items-center gap-1 tabular-nums">
              <Clock className="w-3 h-3 text-violet-400" />
              <span>
                {formatDateFr(activePayload.firstDay)} → {formatDateFr(activePayload.lastDay)} · Maj{' '}
                {formatDateTimeFr(activeResponse?.lastSuccessfulSyncAt)}
              </span>
            </div>
          </div>

          {/* KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <div className="rounded-2xl bg-black/65 border border-violet-500/25 p-2.5">
              <div className="text-[10.5px] text-violet-300/75">Vols modélisés</div>
              <div className="text-base sm:text-lg font-extrabold text-white tabular-nums">
                {activeWindow.rounds.toLocaleString('fr-FR')}
              </div>
            </div>
            <div className="rounded-2xl bg-black/65 border border-violet-500/25 p-2.5">
              <div className="text-[10.5px] text-violet-300/75">Moyenne</div>
              <div className="text-base sm:text-lg font-extrabold text-fuchsia-300 tabular-nums">
                x{activeWindow.avgMultiplier.toFixed(2)}
              </div>
            </div>
            <div className="rounded-2xl bg-black/65 border border-amber-400/30 p-2.5">
              <div className="text-[10.5px] text-amber-200/80">Max enregistré</div>
              <div className="text-base sm:text-lg font-extrabold text-amber-300 tabular-nums">
                {activeWindow.max ? `x${activeWindow.max.m.toLocaleString('fr-FR')}` : '—'}
              </div>
            </div>
            <div className="rounded-2xl bg-black/65 border border-violet-500/25 p-2.5">
              <div className="text-[10.5px] text-violet-300/75">Taux ≥ x{activePayload.bigThreshold}</div>
              <div className="text-base sm:text-lg font-extrabold text-emerald-300 tabular-nums">
                {activeWindow.bigRatePct.toFixed(1)}%
              </div>
            </div>
            <div className="rounded-2xl bg-black/65 border border-violet-500/25 p-2.5">
              <div className="text-[10.5px] text-violet-300/75">Écart max</div>
              <div className="text-base sm:text-lg font-extrabold text-violet-200 tabular-nums">
                {activeWindow.longestGap} vols
              </div>
            </div>
            <div className="rounded-2xl bg-black/65 border border-violet-500/25 p-2.5">
              <div className="text-[10.5px] text-violet-300/75">Pic UTC</div>
              <div className="text-base sm:text-lg font-extrabold text-white tabular-nums">
                {activeWindow.peakHour !== null
                  ? `${String(activeWindow.peakHour).padStart(2, '0')}h00`
                  : '—'}
              </div>
            </div>
          </div>

          {/* Graphique compact des fréquences */}
          <div className="rounded-2xl bg-black/65 border border-violet-500/25 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white inline-flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 text-fuchsia-400" />
                <span>Répartition des multiplicateurs ({activePayload.game.name} · {activeWindow.label})</span>
              </span>
              <span className="text-[10.5px] text-violet-300/70">{activePayload.meta.license}</span>
            </div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activeWindow.bands} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(167,139,250,0.14)" />
                  <XAxis dataKey="label" tick={{ fill: '#DDD6FE', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#DDD6FE', fontSize: 10 }} unit="%" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0A0414',
                      borderColor: '#C084FC',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                    formatter={(val: any, _n: any, props: any) => [
                      `${Number(val).toFixed(1)}% (${Number(props?.payload?.count || 0).toLocaleString('fr-FR')} vols)`,
                      'Part',
                    ]}
                  />
                  <Bar dataKey="percent" radius={[7, 7, 0, 0]}>
                    {activeWindow.bands.map((b, idx) => (
                      <Cell key={b.label} fill={BAND_COLORS[idx % BAND_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Records mensuels compacts */}
          {activePayload.records.monthlyBest.length > 0 && (
            <div className="rounded-2xl bg-black/60 border border-amber-400/20 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
                <Trophy className="w-3.5 h-3.5 text-amber-300" />
                <span>Records mensuels ({activePayload.game.name})</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5 text-[11px] tabular-nums">
                {activePayload.records.monthlyBest.slice(-6).map((r, idx) => (
                  <div
                    key={`${r.date}-${idx}`}
                    className="rounded-xl bg-violet-950/45 border border-violet-500/20 px-2.5 py-1.5 flex items-center justify-between gap-1"
                  >
                    <span className="text-violet-200/80 truncate">{r.date.slice(0, 7)}</span>
                    <span className="font-extrabold text-amber-300">
                      x{r.m.toLocaleString('fr-FR')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Comparaison transparente avec vos multiplicateurs saisis (sans fusionner les données !) */}
          {userCount >= 5 && rateDiff10x !== null && (
            <div className="rounded-2xl bg-fuchsia-950/35 border border-fuchsia-400/35 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-fuchsia-100 leading-relaxed">
              <Scale className="w-4 h-4 text-fuchsia-300 shrink-0 mt-0.5" />
              <span>
                <strong>Comparaison séparée (vos {userCount} tours réels saisis vs référence {activePayload.game.name}) :</strong>{' '}
                votre fréquence ≥ x10.00 est de <strong>{userRateAtLeast1000.toFixed(1)}%</strong> contre{' '}
                <strong>{activeWindow.bigRatePct.toFixed(1)}%</strong> dans l’échantillon modélisé (écart :{' '}
                <strong>{rateDiff10x >= 0 ? `+${rateDiff10x}` : rateDiff10x} pts</strong> ; votre moyenne :{' '}
                <strong>x{userMean.toFixed(2)}</strong>). Les deux jeux de données restent strictement séparés.
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
