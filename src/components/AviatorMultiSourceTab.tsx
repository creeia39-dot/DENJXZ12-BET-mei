import React, { useState, useEffect, useCallback } from 'react';
import {
  Radar,
  RefreshCw,
  Database,
  History,
  BarChart3,
  Brain,
  GitCompare,
  Activity,
  CheckCircle2,
  AlertTriangle,
  WifiOff,
  Upload,
  Trash2,
  Download,
  ShieldCheck,
  Info,
  Clock,
  FileSpreadsheet,
  Lock,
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
  ReferenceLine,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import {
  AVIATOR_EDUCATIONAL_NOTICE,
  AviatorOverviewPayload,
  AviatorPeriodKey,
  AviatorRoundRecord,
  AviatorSourceDescriptor,
  AviatorTableAnalysisPayload,
  AviatorTableSummary,
} from '../utils/aviatorEngineTypes';
import { AviatorStatsPublicPanel } from './AviatorStatsPublicPanel';

type AviatorSubTab = 'sources' | 'history' | 'stats' | 'ai' | 'compare' | 'status';
type HistoryFilter = 'ALL' | 'LOW' | 'GTE2' | 'GTE5' | 'GTE10';

const SUB_TABS: Array<{
  id: AviatorSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'sources', label: 'Sources Aviator', icon: Database },
  { id: 'history', label: 'Historique', icon: History },
  { id: 'stats', label: 'Statistiques', icon: BarChart3 },
  { id: 'ai', label: 'Analyse IA', icon: Brain },
  { id: 'compare', label: 'Comparaison', icon: GitCompare },
  { id: 'status', label: 'État des connexions', icon: Activity },
];

const PERIOD_OPTIONS: Array<{ id: AviatorPeriodKey; label: string }> = [
  { id: '7d', label: '7 jours' },
  { id: '30d', label: '30 jours' },
  { id: '90d', label: '90 jours' },
  { id: 'all', label: 'Tout' },
];

function getMultiplierStyle(val: number): string {
  if (val >= 10) return 'bg-amber-400/20 text-amber-300 border-amber-400/45';
  if (val >= 5) return 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/45';
  if (val >= 2) return 'bg-sky-500/20 text-sky-200 border-sky-400/45';
  if (val >= 1.5) return 'bg-violet-500/20 text-violet-200 border-violet-400/40';
  return 'bg-zinc-900/90 text-zinc-300 border-zinc-700/70';
}

function getConnectionBadge(src: AviatorSourceDescriptor): {
  label: string;
  className: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  if (src.connectionStatus === 'CONNECTED') {
    return {
      label: src.statusLabel || 'Connectée',
      className: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40',
      Icon: CheckCircle2,
    };
  }
  if (src.connectionStatus === 'DEGRADED') {
    return {
      label: src.statusLabel || 'En cache',
      className: 'bg-amber-500/15 text-amber-200 border-amber-400/40',
      Icon: AlertTriangle,
    };
  }
  if (src.connectionStatus === 'UNAVAILABLE') {
    return {
      label: src.statusLabel || 'Accès non disponible',
      className: 'bg-amber-500/15 text-amber-200 border-amber-400/40',
      Icon: AlertTriangle,
    };
  }
  return {
    label: src.statusLabel || 'Hors ligne',
    className: 'bg-rose-500/15 text-rose-300 border-rose-400/40',
    Icon: WifiOff,
  };
}

function formatDateTime(iso: string | null | undefined): string {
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

function sanitizeCsvCell(value: string | number): string {
  const s = String(value);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const AviatorMultiSourceTab: React.FC = () => {
  const { authFetch, user, openAuthModal } = useAuth();

  const [activeSubTab, setActiveSubTab] = useState<AviatorSubTab>('sources');
  const [overview, setOverview] = useState<AviatorOverviewPayload | null>(null);
  const [selectedTableId, setSelectedTableId] = useState<string>('');
  const [selectedPeriod, setSelectedPeriod] = useState<AviatorPeriodKey>('30d');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('ALL');

  const [analysis, setAnalysis] = useState<AviatorTableAnalysisPayload | null>(null);
  const [historyEntries, setHistoryEntries] = useState<AviatorRoundRecord[]>([]);
  const [historyTotal, setHistoryTotal] = useState<number>(0);
  const [comparisonTables, setComparisonTables] = useState<AviatorTableSummary[]>([]);
  const [comparisonNote, setComparisonNote] = useState<string>('');

  const [isLoadingOverview, setIsLoadingOverview] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isLoadingDetails, setIsLoadingDetails] = useState<boolean>(false);

  // Formulaire d'importation historique autorisée (AUCUNE clé API)
  const [importLabel, setImportLabel] = useState<string>('Historique Aviator personnel');
  const [importFormat, setImportFormat] = useState<'auto' | 'csv' | 'json' | 'text'>('auto');
  const [importContent, setImportContent] = useState<string>('');
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadOverview = useCallback(
    async (autoProbe: boolean = true) => {
      if (!user) {
        setIsLoadingOverview(false);
        return;
      }
      setIsLoadingOverview(true);
      try {
        const res = await authFetch(`/api/aviator/overview?probe=${autoProbe ? '1' : '0'}`);
        const data = await res.json();
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || 'Impossible de charger les sources Aviator.');
        }
        const ov: AviatorOverviewPayload = data.overview;
        setOverview(ov);
        if (ov.tables.length > 0) {
          setSelectedTableId((prev) =>
            prev && ov.tables.some((t) => t.tableId === prev) ? prev : ov.tables[0].tableId
          );
        } else {
          setSelectedTableId('');
          setAnalysis(null);
          setHistoryEntries([]);
          setHistoryTotal(0);
        }
      } catch (err: any) {
        setFeedback({ type: 'err', text: err?.message || 'Erreur réseau.' });
      } finally {
        setIsLoadingOverview(false);
      }
    },
    [authFetch, user]
  );

  const loadTableAnalysis = useCallback(
    async (tableId: string) => {
      if (!user || !tableId) {
        setAnalysis(null);
        return;
      }
      setIsLoadingDetails(true);
      try {
        const res = await authFetch(
          `/api/aviator/analysis?tableId=${encodeURIComponent(tableId)}`
        );
        const data = await res.json();
        if (res.ok && data?.success) {
          setAnalysis(data.analysis);
        } else {
          setAnalysis(null);
        }
      } catch {
        setAnalysis(null);
      } finally {
        setIsLoadingDetails(false);
      }
    },
    [authFetch, user]
  );

  const loadTableHistory = useCallback(
    async (tableId: string, period: AviatorPeriodKey, filter: HistoryFilter) => {
      if (!user || !tableId) {
        setHistoryEntries([]);
        setHistoryTotal(0);
        return;
      }
      try {
        const params = new URLSearchParams({
          tableId,
          period,
          filter,
          limit: '200',
        });
        const res = await authFetch(`/api/aviator/history?${params.toString()}`);
        const data = await res.json();
        if (res.ok && data?.success) {
          setHistoryEntries(Array.isArray(data.entries) ? data.entries : []);
          setHistoryTotal(Number(data.totalMatching) || 0);
        }
      } catch {
        // garde l'état existant
      }
    },
    [authFetch, user]
  );

  const loadComparison = useCallback(async () => {
    if (!user) return;
    try {
      const res = await authFetch('/api/aviator/compare');
      const data = await res.json();
      if (res.ok && data?.success) {
        setComparisonTables(Array.isArray(data.tables) ? data.tables : []);
        setComparisonNote(String(data.note || ''));
      }
    } catch {
      // ignore
    }
  }, [authFetch, user]);

  useEffect(() => {
    loadOverview(true);
  }, [loadOverview]);

  useEffect(() => {
    if (user && selectedTableId) {
      loadTableAnalysis(selectedTableId);
      loadTableHistory(selectedTableId, selectedPeriod, historyFilter);
    }
  }, [user, selectedTableId, selectedPeriod, historyFilter, loadTableAnalysis, loadTableHistory]);

  useEffect(() => {
    if (user && activeSubTab === 'compare') {
      loadComparison();
    }
  }, [user, activeSubTab, loadComparison]);

  const handleSyncSources = async () => {
    if (!user) {
      openAuthModal();
      return;
    }
    setIsSyncing(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/aviator/sync', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Synchronisation impossible.');
      }
      const ov: AviatorOverviewPayload = data.overview;
      setOverview(ov);
      if (ov.tables.length > 0 && (!selectedTableId || !ov.tables.some((t) => t.tableId === selectedTableId))) {
        setSelectedTableId(ov.tables[0].tableId);
      }
      setFeedback({
        type: 'ok',
        text: `Détection terminée : ${ov.summary.connectedSourcesCount} source(s) connectée(s), ${ov.summary.unavailableSourcesCount} non disponible(s).`,
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Erreur lors de la synchronisation.' });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    if (!importContent.trim()) {
      setFeedback({ type: 'err', text: 'Collez des données CSV, JSON ou des multiplicateurs valides.' });
      return;
    }
    setIsImporting(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/aviator/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableLabel: importLabel,
          format: importFormat,
          content: importContent,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Importation refusée.');
      }
      setImportContent('');
      setFeedback({
        type: 'ok',
        text: `Table « ${data.tableLabel} » : ${data.importedCount} tour(s) ajouté(s), ${data.duplicatesSkipped} doublon(s) ignoré(s), ${data.rejectedCount} rejeté(s).`,
      });
      await loadOverview(false);
      if (data.tableId) {
        setSelectedTableId(data.tableId);
        await loadTableAnalysis(data.tableId);
        await loadTableHistory(data.tableId, selectedPeriod, historyFilter);
      }
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Erreur importation.' });
    } finally {
      setIsImporting(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 500_000) {
      setFeedback({ type: 'err', text: 'Fichier trop volumineux (max 500 Ko).' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setImportContent(text);
      if (file.name.toLowerCase().endsWith('.json')) setImportFormat('json');
      else if (file.name.toLowerCase().endsWith('.csv')) setImportFormat('csv');
      else setImportFormat('auto');
      const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      if (baseName) setImportLabel(baseName.slice(0, 50));
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleDeleteTable = async (tableId: string, label: string) => {
    if (!user) return;
    setFeedback(null);
    try {
      const res = await authFetch(`/api/aviator/table/${encodeURIComponent(tableId)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Suppression impossible.');
      }
      setFeedback({ type: 'ok', text: `Table « ${label} » supprimée (${data.removedCount} tours retirés).` });
      await loadOverview(false);
      await loadComparison();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Erreur suppression.' });
    }
  };

  const handleExportCsv = () => {
    if (!historyEntries.length) return;
    const header = ['Date_ISO', 'Table', 'Source', 'Multiplicateur', 'Reference'].join(',');
    const rows = historyEntries.map((r) =>
      [
        sanitizeCsvCell(r.timestamp),
        sanitizeCsvCell(r.tableLabel),
        sanitizeCsvCell(r.sourceId),
        sanitizeCsvCell(r.multiplier.toFixed(2)),
        sanitizeCsvCell(r.roundRef || ''),
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aviator-${(selectedTableId || 'export').replace(/[^a-z0-9_-]/gi, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const currentPeriodStats = analysis?.statsByPeriod[selectedPeriod] || null;
  const tables = overview?.tables || [];
  const activeTableSummary = tables.find((t) => t.tableId === selectedTableId) || tables[0] || null;

  return (
    <div className="min-h-[75vh] space-y-4 pb-24 text-white">
      {/* En-tête AVIATOR MULTI-SOURCE ENGINE */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#040E24] via-[#0B1E43] to-[#13082A] border border-sky-400/35 p-4 sm:p-6 shadow-[0_18px_48px_rgba(2,8,23,0.65)]">
        <div className="pointer-events-none absolute -right-12 -top-12 w-48 h-48 rounded-full bg-sky-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -left-10 -bottom-10 w-44 h-44 rounded-full bg-violet-600/20 blur-3xl" />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-500 to-violet-600 border border-sky-300/50 flex items-center justify-center shadow-[0_8px_24px_rgba(14,165,233,0.4)] shrink-0">
              <Radar className="w-6 h-6 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight text-white">
                  Aviator Multi-Source Engine
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-400/40">
                  Sans clé API
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-sky-500/15 text-sky-200 border border-sky-400/35">
                  Analytique &amp; Éducatif
                </span>
              </div>
              <p className="text-xs sm:text-sm text-sky-100/80 mt-0.5">
                Détection multi-sources automatique · Audit qualité · Stats 7/30/90j · Aviator AI Analysis
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSyncing || !user}
            onClick={handleSyncSources}
            className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 hover:brightness-110 border border-sky-300/45 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50 shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Détection…' : 'Synchroniser'}</span>
          </button>
        </div>

        {/* Bandeau mode éducatif strict */}
        <div className="relative z-10 mt-3.5 rounded-2xl bg-[#020817]/75 border border-sky-400/25 px-3.5 py-2.5 flex items-start gap-2.5 text-[11.5px] sm:text-xs text-sky-100/90 leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
          <span>{AVIATOR_EDUCATIONAL_NOTICE}</span>
        </div>
      </section>

      {/* Statistiques publiques automatiques AviatorStats (api/v1/game.json — aucune clé API ni connexion requise) */}
      <AviatorStatsPublicPanel />

      {/* Non connecté */}
      {!user && (
        <section className="rounded-3xl bg-[#040E24] border border-sky-400/35 p-6 text-center space-y-3">
          <Lock className="w-10 h-10 text-sky-400 mx-auto" />
          <h2 className="text-base font-bold text-white">Connexion requise</h2>
          <p className="text-xs sm:text-sm text-sky-200/80 max-w-md mx-auto">
            Connectez-vous à votre compte DENJXZ12 BET pour consulter vos sources Aviator, importer des historiques autorisés et lancer l’analyse IA locale.
          </p>
          <button
            type="button"
            onClick={openAuthModal}
            className="min-h-[44px] px-6 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 text-white font-bold text-sm hover:brightness-110 transition active:scale-95"
          >
            Se connecter
          </button>
        </section>
      )}

      {user && (
        <>
          {/* KPIs Globaux du Tableau de bord */}
          {overview && (
            <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <div className="rounded-2xl bg-[#040E24] border border-sky-400/25 p-3">
                <div className="text-[11px] text-sky-200/70">Sources détectées</div>
                <div className="text-xl font-extrabold text-white tabular-nums mt-0.5">
                  {overview.summary.availableSourcesCount}
                </div>
              </div>
              <div className="rounded-2xl bg-[#040E24] border border-emerald-400/30 p-3">
                <div className="text-[11px] text-emerald-200/80">Connectées</div>
                <div className="text-xl font-extrabold text-emerald-300 tabular-nums mt-0.5">
                  {overview.summary.connectedSourcesCount}
                </div>
              </div>
              <div className="rounded-2xl bg-[#040E24] border border-amber-400/30 p-3">
                <div className="text-[11px] text-amber-200/80">Non disponibles</div>
                <div className="text-xl font-extrabold text-amber-300 tabular-nums mt-0.5">
                  {overview.summary.unavailableSourcesCount + overview.summary.offlineSourcesCount}
                </div>
              </div>
              <div className="rounded-2xl bg-[#040E24] border border-sky-400/25 p-3">
                <div className="text-[11px] text-sky-200/70">Données enregistrées</div>
                <div className="text-xl font-extrabold text-sky-300 tabular-nums mt-0.5">
                  {overview.summary.totalRecordsStored}
                </div>
              </div>
              <div className="rounded-2xl bg-[#040E24] border border-violet-400/25 p-3">
                <div className="text-[11px] text-violet-200/75">Moyenne hist.</div>
                <div className="text-xl font-extrabold text-violet-200 tabular-nums mt-0.5">
                  {overview.summary.overallMean !== null ? `x${overview.summary.overallMean.toFixed(2)}` : '—'}
                </div>
              </div>
              <div className="rounded-2xl bg-[#040E24] border border-amber-400/25 p-3">
                <div className="text-[11px] text-amber-200/75">Max historique</div>
                <div className="text-xl font-extrabold text-amber-300 tabular-nums mt-0.5">
                  {overview.summary.overallMax !== null ? `x${overview.summary.overallMax.toFixed(2)}` : '—'}
                </div>
              </div>
            </section>
          )}

          {/* Feedback message */}
          {feedback && (
            <div
              className={`rounded-2xl px-4 py-2.5 text-xs font-semibold border flex items-center justify-between gap-2 ${
                feedback.type === 'ok'
                  ? 'bg-emerald-950/60 border-emerald-400/40 text-emerald-200'
                  : 'bg-rose-950/60 border-rose-400/40 text-rose-200'
              }`}
            >
              <span>{feedback.text}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="opacity-75 hover:opacity-100 font-bold"
              >
                ×
              </button>
            </div>
          )}

          {/* Barre des 6 onglets demandés */}
          <nav
            aria-label="Navigation Aviator Multi-Source"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
          >
            {SUB_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSubTab(tab.id)}
                  className={`min-h-[40px] px-3.5 rounded-2xl text-xs font-bold whitespace-nowrap border flex items-center gap-1.5 transition active:scale-95 shrink-0 ${
                    active
                      ? 'bg-gradient-to-r from-sky-600 to-violet-600 border-sky-300/60 text-white shadow-[0_6px_18px_rgba(14,165,233,0.35)]'
                      : 'bg-[#040E24] border-sky-400/25 text-sky-100/80 hover:border-sky-300/45 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Sélecteur de table isolée (affiché sur Historique, Statistiques, Analyse IA) */}
          {(activeSubTab === 'history' || activeSubTab === 'stats' || activeSubTab === 'ai') &&
            tables.length > 0 && (
              <div className="rounded-2xl bg-[#040E24] border border-sky-400/30 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 text-xs text-sky-200/85 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0" />
                  <span className="truncate">
                    Table analysée (tables séparées, jamais fusionnées) :
                  </span>
                </div>
                <select
                  value={selectedTableId}
                  onChange={(e) => setSelectedTableId(e.target.value)}
                  className="min-h-[38px] px-3 rounded-xl bg-[#020817] border border-sky-400/40 text-white text-xs font-bold outline-none focus:border-sky-300"
                >
                  {tables.map((t) => (
                    <option key={t.tableId} value={t.tableId}>
                      {t.tableLabel} · {t.recordCount} tours ({t.sourceName})
                    </option>
                  ))}
                </select>
              </div>
            )}

          {/* ================= ONGLET 1 : SOURCES AVIATOR ================= */}
          {activeSubTab === 'sources' && (
            <div className="space-y-4">
              {/* Liste des sources */}
              <section className="rounded-3xl bg-[#040E24] border border-sky-400/30 p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-white">
                      Sources de données Aviator
                    </h2>
                    <p className="text-[11.5px] text-sky-200/70">
                      Dernière synchronisation globale : {formatDateTime(overview?.summary.lastGlobalSyncAt)} · Aucune clé API requise
                    </p>
                  </div>
                </div>

                {isLoadingOverview && !overview ? (
                  <p className="text-xs text-sky-200/70 py-6 text-center">
                    Détection automatique des sources disponibles…
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(overview?.sources || []).map((src) => {
                      const badge = getConnectionBadge(src);
                      const BadgeIcon = badge.Icon;
                      return (
                        <article
                          key={src.id}
                          className="rounded-2xl bg-[#020817]/90 border border-sky-400/20 p-3.5 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="text-sm font-extrabold text-white truncate">{src.name}</h3>
                              <p className="text-[11px] text-sky-200/70 leading-snug mt-0.5">
                                {src.description}
                              </p>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full border text-[10.5px] font-bold flex items-center gap-1 shrink-0 ${badge.className}`}
                            >
                              <BadgeIcon className="w-3 h-3" />
                              <span>{badge.label}</span>
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                            <div className="rounded-xl bg-[#081736]/70 px-2.5 py-1.5">
                              <div className="text-sky-300/65">Fiabilité</div>
                              <div className="font-bold text-white">{src.reliabilityLevel}</div>
                            </div>
                            <div className="rounded-xl bg-[#081736]/70 px-2.5 py-1.5">
                              <div className="text-sky-300/65">Données</div>
                              <div className="font-bold text-sky-200 tabular-nums">{src.recordsCount}</div>
                            </div>
                            <div className="rounded-xl bg-[#081736]/70 px-2.5 py-1.5">
                              <div className="text-sky-300/65">Tables</div>
                              <div className="font-bold text-violet-200 tabular-nums">{src.tablesCount}</div>
                            </div>
                          </div>

                          {src.lastError && (
                            <p className="text-[11px] text-amber-200/85 bg-amber-500/10 border border-amber-400/25 rounded-xl px-2.5 py-1.5">
                              {src.lastError}
                            </p>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Importation historique autorisée (zéro clé API) */}
              <section className="rounded-3xl bg-[#040E24] border border-violet-400/35 p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="w-5 h-5 text-sky-400" />
                    <div>
                      <h2 className="text-sm sm:text-base font-bold text-white">
                        Importation de données historiques autorisées
                      </h2>
                      <p className="text-[11.5px] text-sky-200/70">
                        Formats acceptés : CSV, JSON ou liste de multiplicateurs (aucune clé API ni connexion externe).
                      </p>
                    </div>
                  </div>

                  <label className="cursor-pointer min-h-[38px] px-3 rounded-xl bg-violet-700/80 hover:bg-violet-600 border border-violet-400/45 text-white text-xs font-bold flex items-center gap-1.5 transition">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Charger CSV/JSON</span>
                    <input
                      type="file"
                      accept=".csv,.json,.txt"
                      onChange={handleFileUpload}
                      className="sr-only"
                    />
                  </label>
                </div>

                <form onSubmit={handleImportSubmit} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={importLabel}
                      onChange={(e) => setImportLabel(e.target.value)}
                      maxLength={60}
                      placeholder="Nom de la table (séparation stricte)"
                      className="sm:col-span-2 min-h-[42px] px-3.5 rounded-xl bg-[#020817] border border-sky-400/35 text-white placeholder-sky-300/40 text-xs font-semibold outline-none focus:border-sky-300"
                    />
                    <select
                      value={importFormat}
                      onChange={(e) => setImportFormat(e.target.value as any)}
                      className="min-h-[42px] px-3 rounded-xl bg-[#020817] border border-sky-400/35 text-white text-xs font-bold outline-none focus:border-sky-300"
                    >
                      <option value="auto">Détection auto</option>
                      <option value="csv">Format CSV</option>
                      <option value="json">Format JSON</option>
                      <option value="text">Liste texte</option>
                    </select>
                  </div>

                  <textarea
                    rows={4}
                    value={importContent}
                    onChange={(e) => setImportContent(e.target.value)}
                    placeholder={`Exemples :\n1.35 2.80 1.09 4.20 12.50\nou CSV : multiplier,timestamp,round_id\n2.45,2026-12-20T14:20:00Z,R101`}
                    className="w-full p-3 rounded-2xl bg-[#020817] border border-sky-400/35 text-white placeholder-sky-300/35 text-xs font-mono outline-none focus:border-sky-300"
                  />

                  <button
                    type="submit"
                    disabled={isImporting}
                    className="min-h-[44px] px-5 rounded-2xl bg-gradient-to-r from-sky-600 to-violet-600 hover:brightness-110 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50"
                  >
                    <Upload className="w-4 h-4" />
                    <span>{isImporting ? 'Importation et audit qualité…' : 'Importer & vérifier la qualité'}</span>
                  </button>
                </form>
              </section>
            </div>
          )}

          {/* ================= ONGLET 2 : HISTORIQUE ================= */}
          {activeSubTab === 'history' && (
            <section className="rounded-3xl bg-[#040E24] border border-sky-400/30 p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-white">
                    Historique normalisé ({historyTotal} tours)
                  </h2>
                  {activeTableSummary && (
                    <p className="text-[11px] text-sky-200/70">
                      Source : {activeTableSummary.sourceName} · Table : {activeTableSummary.tableLabel}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={historyEntries.length === 0}
                    onClick={handleExportCsv}
                    className="px-3 py-1.5 rounded-xl bg-sky-600/25 hover:bg-sky-600/40 border border-sky-400/40 text-sky-100 text-[11px] font-bold flex items-center gap-1 disabled:opacity-40"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                  {activeTableSummary?.deletable && (
                    <button
                      type="button"
                      onClick={() => handleDeleteTable(activeTableSummary.tableId, activeTableSummary.tableLabel)}
                      className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-[11px] font-bold flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Supprimer table</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Filtres période & multiplicateur */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1">
                  {PERIOD_OPTIONS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPeriod(p.id)}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition ${
                        selectedPeriod === p.id
                          ? 'bg-sky-600 border-sky-300/60 text-white'
                          : 'bg-[#020817] border-sky-400/25 text-sky-200/80'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'ALL', label: 'Tous' },
                      { id: 'LOW', label: '< x1.50' },
                      { id: 'GTE2', label: '≥ x2.00' },
                      { id: 'GTE5', label: '≥ x5.00' },
                      { id: 'GTE10', label: '≥ x10.00' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setHistoryFilter(f.id)}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition ${
                        historyFilter === f.id
                          ? 'bg-violet-600 border-violet-300/60 text-white'
                          : 'bg-[#020817] border-violet-400/25 text-violet-200/75'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {historyEntries.length === 0 ? (
                <div className="rounded-2xl bg-[#020817]/70 border border-dashed border-sky-400/30 p-6 text-center text-xs text-sky-200/70">
                  Aucun enregistrement disponible pour ce filtre. Importez un historique autorisé dans <strong>Sources Aviator</strong> ou ajoutez des multiplicateurs dans <strong>Pronostics Crash</strong>.
                </div>
              ) : (
                <div className="max-h-96 overflow-y-auto space-y-1.5 pr-0.5">
                  {historyEntries.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#020817]/90 border border-sky-400/15"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`px-2 py-0.5 rounded-lg border text-xs font-extrabold tabular-nums shrink-0 ${getMultiplierStyle(
                            item.multiplier
                          )}`}
                        >
                          x{item.multiplier.toFixed(2)}
                        </span>
                        <span className="text-[11px] text-sky-100/80 tabular-nums truncate">
                          {formatDateTime(item.timestamp)}
                        </span>
                      </div>
                      <span className="text-[10.5px] font-mono text-sky-300/65 shrink-0">
                        {item.roundRef ? `#${item.roundRef.slice(0, 12)}` : item.provenance}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* ================= ONGLET 3 : STATISTIQUES ================= */}
          {activeSubTab === 'stats' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {PERIOD_OPTIONS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPeriod(p.id)}
                    className={`min-h-[36px] px-3.5 rounded-xl text-xs font-bold border transition ${
                      selectedPeriod === p.id
                        ? 'bg-gradient-to-r from-sky-600 to-blue-600 border-sky-300/60 text-white'
                        : 'bg-[#040E24] border-sky-400/25 text-sky-200/80'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {!currentPeriodStats || currentPeriodStats.count === 0 ? (
                <div className="rounded-3xl bg-[#040E24] border border-dashed border-sky-400/30 p-6 text-center text-xs text-sky-200/75">
                  {isLoadingDetails
                    ? 'Calcul des statistiques…'
                    : 'Aucune donnée sur cette période pour la table sélectionnée.'}
                </div>
              ) : (
                <>
                  <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="rounded-2xl bg-[#040E24] border border-sky-400/25 p-3">
                      <div className="text-[11px] text-sky-200/70">Tours ({currentPeriodStats.label})</div>
                      <div className="text-xl font-extrabold text-white tabular-nums">{currentPeriodStats.count}</div>
                    </div>
                    <div className="rounded-2xl bg-[#040E24] border border-sky-400/25 p-3">
                      <div className="text-[11px] text-sky-200/70">Moyenne / Médiane</div>
                      <div className="text-lg font-extrabold text-sky-300 tabular-nums">
                        x{currentPeriodStats.mean.toFixed(2)}{' '}
                        <span className="text-xs text-violet-200/80">/ x{currentPeriodStats.median.toFixed(2)}</span>
                      </div>
                    </div>
                    <div className="rounded-2xl bg-[#040E24] border border-amber-400/25 p-3">
                      <div className="text-[11px] text-amber-200/75">Min / Max</div>
                      <div className="text-lg font-extrabold text-amber-300 tabular-nums">
                        x{currentPeriodStats.min.toFixed(2)} / x{currentPeriodStats.max.toFixed(2)}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-[#040E24] border border-violet-400/25 p-3">
                      <div className="text-[11px] text-violet-200/75">≥ x2.00 / ≥ x5.00</div>
                      <div className="text-lg font-extrabold text-fuchsia-300 tabular-nums">
                        {currentPeriodStats.rateAtLeast200}%{' '}
                        <span className="text-xs text-amber-200">/ {currentPeriodStats.rateAtLeast500}%</span>
                      </div>
                    </div>
                  </section>

                  <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Répartition des multiplicateurs */}
                    <div className="rounded-3xl bg-[#040E24] border border-sky-400/30 p-4 space-y-2.5">
                      <h3 className="text-sm font-bold text-white">Répartition des multiplicateurs</h3>
                      <div className="h-60 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={currentPeriodStats.distribution} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(125,211,252,0.14)" />
                            <XAxis dataKey="label" tick={{ fill: '#BAE6FD', fontSize: 10 }} interval={0} />
                            <YAxis tick={{ fill: '#BAE6FD', fontSize: 11 }} unit="%" />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: '#020817',
                                borderColor: '#38BDF8',
                                borderRadius: '12px',
                                fontSize: '12px',
                              }}
                              formatter={(val: any, _n: any, props: any) => [
                                `${Number(val).toFixed(1)}% (${props?.payload?.count || 0} tours)`,
                                'Part',
                              ]}
                            />
                            <Bar dataKey="percent" radius={[8, 8, 0, 0]}>
                              {currentPeriodStats.distribution.map((b) => (
                                <Cell key={b.key} fill={b.color} />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    {/* Évolution quotidienne */}
                    <div className="rounded-3xl bg-[#040E24] border border-sky-400/30 p-4 space-y-2.5">
                      <h3 className="text-sm font-bold text-white">
                        Évolution moyenne &amp; taux ≥ x2.00 ({currentPeriodStats.label})
                      </h3>
                      <div className="h-60 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart data={currentPeriodStats.evolution} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(125,211,252,0.14)" />
                            <XAxis dataKey="label" tick={{ fill: '#BAE6FD', fontSize: 10 }} />
                            <YAxis yAxisId="left" tick={{ fill: '#BAE6FD', fontSize: 10 }} />
                            <YAxis yAxisId="right" orientation="right" tick={{ fill: '#FACC15', fontSize: 10 }} unit="%" />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: '#020817',
                                borderColor: '#8B5CF6',
                                borderRadius: '12px',
                                fontSize: '12px',
                              }}
                            />
                            <ReferenceLine yAxisId="left" y={2} stroke="#A855F7" strokeDasharray="4 4" />
                            <Area
                              yAxisId="left"
                              type="monotone"
                              dataKey="mean"
                              name="Moyenne (x)"
                              stroke="#38BDF8"
                              fill="rgba(56,189,248,0.22)"
                              strokeWidth={2.2}
                            />
                            <Line
                              yAxisId="right"
                              type="monotone"
                              dataKey="rateAtLeast200"
                              name="≥ x2.00 (%)"
                              stroke="#FACC15"
                              strokeWidth={2}
                              dot={{ r: 2 }}
                            />
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </section>
                </>
              )}
            </div>
          )}

          {/* ================= ONGLET 4 : ANALYSE IA ================= */}
          {activeSubTab === 'ai' && (
            <div className="space-y-4">
              {!analysis ? (
                <div className="rounded-3xl bg-[#040E24] border border-dashed border-sky-400/30 p-6 text-center text-xs text-sky-200/75">
                  Importez des données historiques autorisées ou enregistrez des multiplicateurs dans Pronostics Crash pour lancer AVIATOR AI ANALYSIS.
                </div>
              ) : (
                <>
                  {/* Audit Qualité des Données */}
                  <section className="rounded-3xl bg-[#040E24] border border-emerald-400/30 p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-5 h-5 text-emerald-400" />
                        <h2 className="text-sm sm:text-base font-bold text-white">
                          Audit qualité des données (avant analyse IA)
                        </h2>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold tabular-nums">
                        {analysis.quality.qualityLabel} · {analysis.quality.qualityScorePercent}%
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div className="rounded-xl bg-[#020817] border border-sky-400/20 p-2.5">
                        <div className="text-sky-200/70">Tours validés</div>
                        <div className="font-extrabold text-white tabular-nums">{analysis.quality.validCount}</div>
                      </div>
                      <div className="rounded-xl bg-[#020817] border border-sky-400/20 p-2.5">
                        <div className="text-sky-200/70">Doublons retirés</div>
                        <div className="font-extrabold text-sky-300 tabular-nums">{analysis.quality.duplicatesRemoved}</div>
                      </div>
                      <div className="rounded-xl bg-[#020817] border border-sky-400/20 p-2.5">
                        <div className="text-sky-200/70">Incohérents rejetés</div>
                        <div className="font-extrabold text-amber-300 tabular-nums">{analysis.quality.incoherentRejected}</div>
                      </div>
                      <div className="rounded-xl bg-[#020817] border border-sky-400/20 p-2.5">
                        <div className="text-sky-200/70">Tables isolées</div>
                        <div className="font-extrabold text-emerald-300">
                          {analysis.quality.tablesIsolated ? 'Oui (strict)' : 'Non'}
                        </div>
                      </div>
                    </div>

                    {analysis.quality.warnings.length > 0 && (
                      <ul className="space-y-1 text-[11.5px] text-amber-200/90">
                        {analysis.quality.warnings.map((w, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-300" />
                            <span>{w}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  {/* Synthèse IA */}
                  <section className="rounded-3xl bg-gradient-to-br from-[#081736] to-[#13082A] border border-violet-400/40 p-4 sm:p-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <Brain className="w-5 h-5 text-fuchsia-400" />
                      <div>
                        <h2 className="text-sm sm:text-base font-bold text-white">
                          AVIATOR AI ANALYSIS
                        </h2>
                        <p className="text-[11px] text-violet-200/75">{analysis.aiAnalysis.engineLabel}</p>
                      </div>
                    </div>
                    <p className="text-xs sm:text-sm text-sky-50 leading-relaxed">
                      {analysis.aiAnalysis.executiveSummary}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="rounded-2xl bg-[#020817]/80 border border-violet-400/25 p-3">
                        <div className="text-violet-200/70">Volatilité (CV {analysis.aiAnalysis.variations.coefficientOfVariation})</div>
                        <div className="font-extrabold text-fuchsia-300 mt-0.5">
                          {analysis.aiAnalysis.variations.volatilityLabel}
                        </div>
                      </div>
                      <div className="rounded-2xl bg-[#020817]/80 border border-violet-400/25 p-3">
                        <div className="text-violet-200/70">Autocorrélation lag-1</div>
                        <div className="font-extrabold text-sky-300 mt-0.5 tabular-nums">
                          {analysis.aiAnalysis.variations.lag1Autocorrelation ?? 'N/A'}
                        </div>
                      </div>
                      <div className="rounded-2xl bg-[#020817]/80 border border-violet-400/25 p-3">
                        <div className="text-violet-200/70">Séries max observées</div>
                        <div className="font-extrabold text-white mt-0.5 tabular-nums">
                          &lt;1.5x : {analysis.aiAnalysis.variations.longestLowStreakUnder150} · ≥2x : {analysis.aiAnalysis.variations.longestHighStreakAtLeast200}
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-sky-200/85 bg-[#020817]/60 rounded-xl px-3 py-2 border border-sky-400/20">
                      {analysis.aiAnalysis.variations.independenceAssessment}
                    </p>
                  </section>

                  {/* Comparaison des périodes 7/30/90j */}
                  <section className="rounded-3xl bg-[#040E24] border border-sky-400/30 p-4 sm:p-5 space-y-3">
                    <h3 className="text-sm font-bold text-white">Comparaison des périodes (7 / 30 / 90 jours)</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      {analysis.aiAnalysis.periodComparisons.map((pc) => (
                        <div
                          key={pc.comparisonLabel}
                          className="rounded-2xl bg-[#020817] border border-sky-400/20 p-3 space-y-1.5 text-xs"
                        >
                          <div className="font-extrabold text-sky-200">{pc.comparisonLabel}</div>
                          <div className="text-[11px] text-sky-300/65 tabular-nums">
                            {pc.baseCount} tours vs {pc.compareCount} tours
                          </div>
                          <p className="text-[11.5px] text-sky-100/85 leading-snug">{pc.summary}</p>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Probabilités historiques observées */}
                  <section className="rounded-3xl bg-[#040E24] border border-sky-400/30 p-4 sm:p-5 space-y-3">
                    <h3 className="text-sm font-bold text-white">
                      Probabilités historiques observées vs référence théorique (~97% RTP)
                    </h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-sky-400/20 text-sky-200/75">
                            <th className="py-2 pr-3">Seuil</th>
                            <th className="py-2 pr-3">Observé</th>
                            <th className="py-2 pr-3">Réf. théorique</th>
                            <th className="py-2 pr-3">Écart</th>
                            <th className="py-2">Écart max</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-sky-400/10 tabular-nums">
                          {analysis.aiAnalysis.historicalProbabilities.map((hp) => (
                            <tr key={hp.target}>
                              <td className="py-2 pr-3 font-extrabold text-white">{hp.label}</td>
                              <td className="py-2 pr-3 font-bold text-sky-300">
                                {hp.empiricalPercent}% ({hp.hits}/{hp.total})
                              </td>
                              <td className="py-2 pr-3 text-sky-200/75">~{hp.theoreticalRefPercent}%</td>
                              <td
                                className={`py-2 pr-3 font-bold ${
                                  hp.deltaPercent >= 0 ? 'text-emerald-300' : 'text-amber-300'
                                }`}
                              >
                                {hp.deltaPercent >= 0 ? `+${hp.deltaPercent}` : hp.deltaPercent} pts
                              </td>
                              <td className="py-2 text-violet-200">{hp.maxGap} tours</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {/* Anomalies détectées */}
                  <section className="rounded-3xl bg-[#040E24] border border-sky-400/30 p-4 sm:p-5 space-y-2.5">
                    <h3 className="text-sm font-bold text-white">
                      Anomalies statistiques détectées ({analysis.aiAnalysis.anomalies.length})
                    </h3>
                    {analysis.aiAnalysis.anomalies.length === 0 ? (
                      <p className="text-xs text-sky-200/70">
                        Aucune anomalie majeure (IQR / Z-score logarithmique / longue série basse) détectée sur cet échantillon.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {analysis.aiAnalysis.anomalies.map((an) => (
                          <div
                            key={an.id}
                            className="rounded-2xl bg-[#020817] border border-amber-400/25 px-3 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                          >
                            <div className="space-y-0.5">
                              <span
                                className={`inline-block mr-2 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  an.severity === 'FORTE'
                                    ? 'bg-rose-500/20 text-rose-300'
                                    : 'bg-amber-500/20 text-amber-200'
                                }`}
                              >
                                {an.method}
                              </span>
                              <span className="text-sky-100">{an.description}</span>
                            </div>
                            <span className="text-[11px] text-sky-300/65 tabular-nums shrink-0">
                              {formatDateTime(an.timestamp)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Limites transparentes de l'IA */}
                  <section className="rounded-3xl bg-amber-950/30 border border-amber-400/35 p-4 sm:p-5 space-y-2.5">
                    <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
                      <Info className="w-4 h-4 shrink-0" />
                      <h3>Limites de AVIATOR AI ANALYSIS</h3>
                    </div>
                    <ul className="space-y-1.5 text-xs text-amber-100/90 leading-relaxed">
                      {analysis.aiAnalysis.limitations.map((lim, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="text-amber-300 font-bold">•</span>
                          <span>{lim}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                </>
              )}
            </div>
          )}

          {/* ================= ONGLET 5 : COMPARAISON ================= */}
          {activeSubTab === 'compare' && (
            <section className="rounded-3xl bg-[#040E24] border border-sky-400/30 p-4 sm:p-5 space-y-3.5">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-white">
                  Comparaison côte à côte des tables distinctes
                </h2>
                <p className="text-[11.5px] text-sky-200/75 mt-0.5">
                  {comparisonNote || 'Aucune fusion brute entre tables ou sources différentes.'}
                </p>
              </div>

              {comparisonTables.length === 0 ? (
                <div className="rounded-2xl bg-[#020817] border border-dashed border-sky-400/30 p-6 text-center text-xs text-sky-200/70">
                  Aucune table à comparer pour le moment. Importez au moins une table historique autorisée pour visualiser la comparaison.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {comparisonTables.map((t) => (
                      <article
                        key={t.tableId}
                        className="rounded-2xl bg-[#020817] border border-sky-400/25 p-3.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-extrabold text-white">{t.tableLabel}</h3>
                            <p className="text-[11px] text-sky-300/70">{t.sourceName}</p>
                          </div>
                          <span className="px-2 py-0.5 rounded-lg bg-sky-500/15 border border-sky-400/30 text-[11px] font-bold text-sky-200 tabular-nums">
                            {t.recordCount} tours
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                          <div className="rounded-xl bg-[#081736]/70 px-2.5 py-1.5">
                            <div className="text-[10.5px] text-sky-300/65">Moyenne</div>
                            <div className="font-bold text-white">x{t.mean.toFixed(2)}</div>
                          </div>
                          <div className="rounded-xl bg-[#081736]/70 px-2.5 py-1.5">
                            <div className="text-[10.5px] text-sky-300/65">Médiane</div>
                            <div className="font-bold text-sky-200">x{t.median.toFixed(2)}</div>
                          </div>
                          <div className="rounded-xl bg-[#081736]/70 px-2.5 py-1.5">
                            <div className="text-[10.5px] text-sky-300/65">≥ x2.00</div>
                            <div className="font-bold text-emerald-300">{t.rateAtLeast200}%</div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-sky-200/70 tabular-nums">
                          <span>Max : x{t.max.toFixed(2)}</span>
                          <span>Écart-type : {t.stdDev.toFixed(2)}</span>
                        </div>
                      </article>
                    ))}
                  </div>

                  {comparisonTables.length >= 2 && (
                    <div className="h-60 w-full pt-2">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={comparisonTables.map((t) => ({
                            name: t.tableLabel.slice(0, 18),
                            mean: t.mean,
                            rate200: t.rateAtLeast200,
                          }))}
                          margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(125,211,252,0.14)" />
                          <XAxis dataKey="name" tick={{ fill: '#BAE6FD', fontSize: 10 }} />
                          <YAxis tick={{ fill: '#BAE6FD', fontSize: 11 }} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#020817',
                              borderColor: '#38BDF8',
                              borderRadius: '12px',
                              fontSize: '12px',
                            }}
                          />
                          <Bar dataKey="mean" name="Moyenne (x)" fill="#38BDF8" radius={[6, 6, 0, 0]} />
                          <Bar dataKey="rate200" name="Taux ≥ x2.00 (%)" fill="#A855F7" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {/* ================= ONGLET 6 : ÉTAT DES CONNEXIONS ================= */}
          {activeSubTab === 'status' && (
            <div className="space-y-4">
              <section className="rounded-3xl bg-[#040E24] border border-sky-400/30 p-4 sm:p-5 space-y-3">
                <h2 className="text-sm sm:text-base font-bold text-white">
                  Historique de disponibilité par adaptateur
                </h2>
                <div className="space-y-2.5">
                  {(overview?.sources || []).map((src) => {
                    const badge = getConnectionBadge(src);
                    return (
                      <div
                        key={src.id}
                        className="rounded-2xl bg-[#020817] border border-sky-400/20 p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs sm:text-sm font-extrabold text-white">
                            {src.name}
                          </div>
                          <div className="flex items-center gap-2 text-[11px]">
                            <span className="text-sky-200/70 tabular-nums">
                              Disponibilité : {src.availabilityRatePercent !== null ? `${src.availabilityRatePercent}%` : '—'}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full border font-bold ${badge.className}`}>
                              {badge.label}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          {src.availabilityHistory.length === 0 ? (
                            <span className="text-[11px] text-sky-300/60">Aucune vérification enregistrée.</span>
                          ) : (
                            src.availabilityHistory
                              .slice(0, 20)
                              .reverse()
                              .map((s, idx) => (
                                <span
                                  key={idx}
                                  title={`${formatDateTime(s.checkedAt)} — ${s.reason}`}
                                  className={`h-3 flex-1 max-w-[16px] rounded-sm ${
                                    s.ok ? 'bg-emerald-400/80' : 'bg-amber-400/60'
                                  }`}
                                />
                              ))
                          )}
                        </div>
                        <div className="text-[10.5px] text-sky-300/65">
                          Dernière synchro : {formatDateTime(src.lastSyncAt)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-3xl bg-[#040E24] border border-sky-400/30 p-4 sm:p-5 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-sky-400" />
                  <h3 className="text-sm font-bold text-white">Journaux de synchronisation</h3>
                </div>
                {(overview?.recentLogs || []).length === 0 ? (
                  <p className="text-xs text-sky-200/70">Aucun journal enregistré pour le moment.</p>
                ) : (
                  <div className="max-h-72 overflow-y-auto space-y-1.5 pr-0.5">
                    {(overview?.recentLogs || []).map((log) => (
                      <div
                        key={log.id}
                        className="rounded-xl bg-[#020817] border border-sky-400/15 px-3 py-2 text-[11.5px] flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                      >
                        <div className="min-w-0">
                          <span
                            className={`font-bold mr-2 ${
                              log.level === 'success'
                                ? 'text-emerald-300'
                                : log.level === 'warning'
                                ? 'text-amber-300'
                                : log.level === 'error'
                                ? 'text-rose-300'
                                : 'text-sky-300'
                            }`}
                          >
                            [{log.sourceName}]
                          </span>
                          <span className="text-sky-100/90">{log.message}</span>
                        </div>
                        <span className="text-[10.5px] text-sky-300/60 tabular-nums shrink-0">
                          {formatDateTime(log.timestamp)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
};
