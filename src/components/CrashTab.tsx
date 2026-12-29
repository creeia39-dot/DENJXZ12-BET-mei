import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Activity,
  BarChart3,
  Plus,
  Trash2,
  Sparkles,
  FileText,
  Copy,
  Check,
  Download,
  AlertTriangle,
  RefreshCw,
  Target,
  History,
  Gauge,
  Rocket,
  ShieldAlert,
  Play,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import {
  CRASH_DISCLAIMER,
  CrashAnalysisReport,
  CrashMultiplierEntry,
  CrashStatePayload,
  computeCrashStats,
  formatCrashReportAsText,
} from '../utils/crashAnalytics';
import { CrashFlightCanvas } from './CrashFlightCanvas';
import { CrashPublicSourcesCard } from './CrashPublicSourcesCard';

const QUICK_MULTIPLIERS = [1.15, 1.5, 2.0, 3.0, 5.0, 10.0];

function getMultiplierBadgeStyle(value: number): string {
  if (value >= 10) {
    return 'bg-amber-400/20 text-amber-300 border-amber-400/50';
  }
  if (value >= 5) {
    return 'bg-fuchsia-500/25 text-fuchsia-200 border-fuchsia-400/55';
  }
  if (value >= 2) {
    return 'bg-violet-600/35 text-violet-100 border-violet-400/55';
  }
  if (value >= 1.5) {
    return 'bg-purple-900/55 text-purple-200 border-purple-500/45';
  }
  return 'bg-zinc-900/90 text-zinc-300 border-zinc-700/70';
}

function getTargetStatusBadge(status: string): { label: string; className: string } {
  switch (status) {
    case 'AU_DESSUS':
      return {
        label: 'Au-dessus réf.',
        className: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/40',
      };
    case 'EN_DESSOUS':
      return {
        label: 'Sous réf.',
        className: 'bg-zinc-800 text-zinc-300 border-zinc-600/60',
      };
    case 'PROCHE_REF':
      return {
        label: 'Proche réf.',
        className: 'bg-violet-500/20 text-violet-200 border-violet-400/40',
      };
    default:
      return {
        label: 'Échantillon court',
        className: 'bg-zinc-900 text-zinc-400 border-zinc-700',
      };
  }
}

export const CrashTab: React.FC = () => {
  const { authFetch, user, openAuthModal } = useAuth();

  const [state, setState] = useState<CrashStatePayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState<boolean>(false);
  const [isClearing, setIsClearing] = useState<boolean>(false);
  const [confirmClear, setConfirmClear] = useState<boolean>(false);

  const [inputValue, setInputValue] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copiedReportId, setCopiedReportId] = useState<string | null>(null);
  const [activeReport, setActiveReport] = useState<CrashAnalysisReport | null>(null);
  const [analysisPulseKey, setAnalysisPulseKey] = useState<number>(0);
  const [selectedFlightEntry, setSelectedFlightEntry] = useState<CrashMultiplierEntry | null>(null);
  const [crashView, setCrashView] = useState<'ALL' | 'FLIGHT' | 'HISTORY' | 'ANALYSIS' | 'REPORTS'>('ALL');
  const [historyFilter, setHistoryFilter] = useState<'ALL' | 'LOW' | 'GTE2' | 'GTE5' | 'GTE10'>('ALL');

  const flightSectionRef = useRef<HTMLDivElement | null>(null);
  const analysisSectionRef = useRef<HTMLDivElement | null>(null);
  const reportSectionRef = useRef<HTMLDivElement | null>(null);

  const showTempStatus = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => {
      setStatusMsg((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const loadState = async () => {
    if (!user) {
      setIsLoading(false);
      setState(null);
      return;
    }
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/crash/state');
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Impossible de charger les données Crash.');
      }
      setState(data.state);
      if (data.state?.reports?.length > 0 && !activeReport) {
        setActiveReport(data.state.reports[0]);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur réseau lors du chargement Crash.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const entries = state?.entries || [];
  const reports = state?.reports || [];
  const stats = useMemo(
    () => state?.stats || computeCrashStats(entries),
    [state?.stats, entries]
  );

  const filteredHistoryEntries = useMemo(() => {
    switch (historyFilter) {
      case 'LOW':
        return entries.filter((e) => e.value < 1.5);
      case 'GTE2':
        return entries.filter((e) => e.value >= 2.0);
      case 'GTE5':
        return entries.filter((e) => e.value >= 5.0);
      case 'GTE10':
        return entries.filter((e) => e.value >= 10.0);
      default:
        return entries;
    }
  }, [entries, historyFilter]);

  const handleReplayEntry = (entry: CrashMultiplierEntry) => {
    setSelectedFlightEntry(entry);
    if (crashView !== 'ALL' && crashView !== 'FLIGHT') {
      setCrashView('FLIGHT');
    }
    window.setTimeout(() => {
      flightSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  // Repère statistique prudent affiché sur la courbe de vol
  const benchmarkTarget = useMemo(() => {
    const t200 = stats.targets.find((t) => t.target === 2.0);
    if (stats.count >= 5 && t200 && t200.frequencyPercent >= 48) return 2.0;
    return 1.5;
  }, [stats.count, stats.targets]);

  const handleAddMultipliers = async (rawToAdd?: string) => {
    if (!user) {
      openAuthModal();
      return;
    }
    const payload = (rawToAdd ?? inputValue).trim();
    if (!payload) {
      setErrorMsg('Saisissez au moins un multiplicateur (ex: 1.85 ou 1.20 2.40 3.10).');
      return;
    }
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/crash/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: payload }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setErrorMsg(data?.error || 'Impossible d’enregistrer ce multiplicateur.');
        return;
      }
      setState(data.state);
      if (data.state?.entries?.length > 0) {
        setSelectedFlightEntry(data.state.entries[0]);
      }
      if (rawToAdd === undefined) setInputValue('');
      const count = data.addedCount || 1;
      const ignoredCount = Array.isArray(data.invalidTokens) ? data.invalidTokens.length : 0;
      showTempStatus(
        `${count} multiplicateur${count > 1 ? 's' : ''} enregistré${count > 1 ? 's' : ''}` +
          (ignoredCount > 0 ? ` (${ignoredCount} ignoré${ignoredCount > 1 ? 's' : ''})` : '.')
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur réseau lors de l’ajout.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    if (!user) return;
    setErrorMsg(null);
    try {
      const res = await authFetch(`/api/crash/entry/${encodeURIComponent(entryId)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setErrorMsg(data?.error || 'Suppression impossible.');
        return;
      }
      setState(data.state);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de la suppression.');
    }
  };

  const handleClearHistory = async () => {
    if (!user) return;
    setIsClearing(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/crash/clear', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setErrorMsg(data?.error || 'Impossible de vider l’historique.');
        return;
      }
      setState(data.state);
      setConfirmClear(false);
      showTempStatus('Historique des multiplicateurs effacé.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur réseau.');
    } finally {
      setIsClearing(false);
    }
  };

  const handleRunAnalysis = async () => {
    if (!user) {
      openAuthModal();
      return;
    }
    if (entries.length === 0) {
      setErrorMsg('Saisissez d’abord vos multiplicateurs précédents pour lancer l’analyse.');
      return;
    }
    setErrorMsg(null);
    setAnalysisPulseKey((k) => k + 1);
    showTempStatus(`Analyse actualisée sur ${stats.count} tour${stats.count > 1 ? 's' : ''}.`);
    analysisSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleGenerateNewPrediction = async () => {
    if (!user) {
      openAuthModal();
      return;
    }
    if (entries.length === 0) {
      setErrorMsg('Ajoutez au moins un multiplicateur avant de générer un nouveau pronostic statistique.');
      return;
    }
    setIsGeneratingReport(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/crash/report', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setErrorMsg(data?.error || 'Impossible de générer le rapport.');
        return;
      }
      setState(data.state);
      setActiveReport(data.report);
      showTempStatus('Nouveau rapport statistique enregistré.');
      window.setTimeout(() => {
        reportSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur réseau lors de la génération.');
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    if (!user) return;
    try {
      const res = await authFetch(`/api/crash/report/${encodeURIComponent(reportId)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data?.success) return;
      setState(data.state);
      if (activeReport?.id === reportId) {
        setActiveReport(data.state.reports?.[0] || null);
      }
    } catch {
      // ignore quietly
    }
  };

  const handleCopyReport = async (report: CrashAnalysisReport) => {
    try {
      await navigator.clipboard.writeText(formatCrashReportAsText(report));
      setCopiedReportId(report.id);
      window.setTimeout(() => setCopiedReportId(null), 2500);
    } catch {
      setErrorMsg('Impossible de copier le rapport dans le presse-papiers.');
    }
  };

  const handleDownloadReport = (report: CrashAnalysisReport) => {
    try {
      const content = formatCrashReportAsText(report);
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rapport-crash-denjxz12-${new Date(report.createdAt).toISOString().slice(0, 10)}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setErrorMsg('Téléchargement impossible sur cet appareil.');
    }
  };

  const TrendIcon =
    stats.trend === 'HAUSSE'
      ? TrendingUp
      : stats.trend === 'BAISSE'
      ? TrendingDown
      : Minus;

  const trendColorClass =
    stats.trend === 'HAUSSE'
      ? 'text-fuchsia-300'
      : stats.trend === 'BAISSE'
      ? 'text-rose-300'
      : 'text-violet-300';

  return (
    <div className="min-h-[75vh] space-y-4 pb-24 text-white">
      {/* En-tête Tableau de bord Crash (Violet & Noir) */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0A0414] via-[#160A2E] to-[#07030F] border border-violet-500/40 p-4 sm:p-6 shadow-[0_18px_48px_rgba(88,28,135,0.32)]">
        <div className="pointer-events-none absolute -right-12 -top-12 w-48 h-48 rounded-full bg-violet-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -left-10 -bottom-10 w-40 h-40 rounded-full bg-fuchsia-600/15 blur-3xl" />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-600 border border-violet-300/50 flex items-center justify-center shadow-[0_8px_24px_rgba(147,51,234,0.45)] shrink-0">
              <Rocket className="w-6 h-6 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                  Pronostics Crash
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-violet-500/20 text-violet-200 border border-violet-400/40 tabular-nums">
                  {stats.count} tour{stats.count > 1 ? 's' : ''} enregistré{stats.count > 1 ? 's' : ''}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-violet-200/80 mt-0.5 leading-snug">
                Tableau de bord statistique · Moyennes, fréquences, tendances &amp; rapports
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadState}
              disabled={isLoading}
              aria-label="Actualiser les données Crash"
              className="min-h-[42px] px-3 rounded-xl bg-black/50 hover:bg-black/70 border border-violet-500/40 text-violet-200 text-xs font-semibold flex items-center gap-1.5 transition active:scale-95 disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        {/* Bandeau de transparence */}
        <div className="relative z-10 mt-3.5 rounded-2xl bg-black/55 border border-violet-500/30 px-3.5 py-2.5 flex items-start gap-2.5 text-[11.5px] sm:text-xs text-violet-100/90 leading-relaxed">
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
          <span>{CRASH_DISCLAIMER}</span>
        </div>
      </section>

      {/* Sources publiques Crash connectées (Aviator, JetX, Spaceman — CC BY 4.0, aucune clé API requise) */}
      <CrashPublicSourcesCard
        userCount={user ? stats.count : 0}
        userRateAtLeast1000={user ? stats.rateAtLeast1000 : 0}
        userMean={user ? stats.mean : 0}
      />

      {/* Non connecté */}
      {!user && (
        <section className="rounded-3xl bg-[#0D061A] border border-violet-500/35 p-6 text-center space-y-3">
          <ShieldAlert className="w-10 h-10 text-violet-400 mx-auto" />
          <h2 className="text-base font-bold text-white">Connexion requise</h2>
          <p className="text-xs sm:text-sm text-violet-200/80 max-w-md mx-auto">
            Connectez-vous à votre compte DENJXZ12 BET pour enregistrer vos multiplicateurs Crash et conserver votre historique personnel.
          </p>
          <button
            type="button"
            onClick={openAuthModal}
            className="min-h-[46px] px-6 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-bold text-sm shadow-lg shadow-violet-900/40 hover:brightness-110 transition active:scale-95"
          >
            Se connecter
          </button>
        </section>
      )}

      {/* Saisie des multiplicateurs + visualiseur de vol façon 1xBet + boutons principaux */}
      {user && (
        <>
          {/* Sélecteur de volet Android-friendly */}
          <nav
            aria-label="Volets Crash"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
          >
            {(
              [
                { id: 'ALL', label: 'Tout' },
                { id: 'FLIGHT', label: 'Vol & Replay' },
                { id: 'HISTORY', label: `Précédents (${entries.length})` },
                { id: 'ANALYSIS', label: 'Analyse' },
                { id: 'REPORTS', label: `Rapports (${reports.length})` },
              ] as const
            ).map((tab) => {
              const active = crashView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCrashView(tab.id)}
                  className={`min-h-[38px] px-3.5 rounded-2xl text-xs font-bold whitespace-nowrap border transition active:scale-95 shrink-0 ${
                    active
                      ? 'bg-gradient-to-r from-violet-700 to-fuchsia-600 border-violet-300/60 text-white shadow-[0_6px_16px_rgba(147,51,234,0.35)]'
                      : 'bg-black/70 border-violet-500/30 text-violet-200 hover:bg-violet-950/70'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Volet Vol Crash animé (courbe & avion façon 1xBet basée sur l'historique réel saisi) */}
          {(crashView === 'ALL' || crashView === 'FLIGHT') && (
            <div ref={flightSectionRef}>
              <CrashFlightCanvas
                entries={entries}
                selectedEntry={selectedFlightEntry}
                onSelectEntry={setSelectedFlightEntry}
                benchmarkTarget={benchmarkTarget}
              />
            </div>
          )}

          <section className="rounded-3xl bg-[#0C0618] border border-violet-500/35 p-4 sm:p-5 space-y-3.5 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Plus className="w-5 h-5 text-violet-400" />
                <h2 className="text-sm sm:text-base font-bold text-white">
                  Saisie des multiplicateurs précédents
                </h2>
              </div>
              <span className="text-[11px] text-violet-300/75 font-medium hidden sm:inline">
                Unitaire ou liste multiple
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAddMultipliers();
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="text"
                inputMode="decimal"
                value={inputValue}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Ex : 2.35  ou plusieurs : 1.18 2.45 1.05 5.60"
                className="flex-1 min-h-[48px] px-4 rounded-2xl bg-black/80 border border-violet-500/45 focus:border-fuchsia-400 focus:ring-2 focus:ring-violet-500/30 text-white placeholder-violet-300/45 text-sm font-semibold outline-none transition"
              />
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-[48px] px-5 rounded-2xl bg-violet-700 hover:bg-violet-600 border border-violet-400/50 text-white font-bold text-sm flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-60 shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{isSubmitting ? 'Ajout...' : 'Ajouter'}</span>
              </button>
            </form>

            {/* Boutons rapides */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-violet-300/75 mr-1 font-medium">Ajout rapide :</span>
              {QUICK_MULTIPLIERS.map((val) => (
                <button
                  key={val}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleAddMultipliers(String(val))}
                  className="min-h-[34px] px-2.5 rounded-xl bg-black/70 hover:bg-violet-900/60 border border-violet-500/35 text-violet-200 text-xs font-bold tabular-nums transition active:scale-95 disabled:opacity-50"
                >
                  x{val.toFixed(2)}
                </button>
              ))}
            </div>

            {/* Messages de retour */}
            {errorMsg && (
              <div className="rounded-xl bg-rose-950/60 border border-rose-500/50 px-3.5 py-2.5 text-xs text-rose-200 font-medium">
                {errorMsg}
              </div>
            )}
            {statusMsg && (
              <div className="rounded-xl bg-violet-950/80 border border-fuchsia-400/45 px-3.5 py-2 text-xs text-fuchsia-200 font-semibold flex items-center gap-2">
                <Check className="w-4 h-4 text-fuchsia-300 shrink-0" />
                <span>{statusMsg}</span>
              </div>
            )}

            {/* Boutons principaux demandés : ANALYSER & NOUVEAU PRONOSTIC */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleRunAnalysis}
                className="min-h-[50px] px-5 rounded-2xl bg-gradient-to-r from-violet-700 via-purple-600 to-violet-700 hover:brightness-110 border border-violet-300/50 text-white font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(124,58,237,0.4)] transition active:scale-[0.98]"
              >
                <BarChart3 className="w-5 h-5" />
                <span>ANALYSER</span>
              </button>

              <button
                type="button"
                onClick={handleGenerateNewPrediction}
                disabled={isGeneratingReport}
                className="min-h-[50px] px-5 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-purple-700 hover:brightness-110 border border-fuchsia-300/50 text-white font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(192,38,211,0.35)] transition active:scale-[0.98] disabled:opacity-60"
              >
                <Sparkles className="w-5 h-5" />
                <span>{isGeneratingReport ? 'GÉNÉRATION...' : 'NOUVEAU PRONOSTIC'}</span>
              </button>
            </div>
          </section>

          {/* Historique complet des précédents Crash (ruban + tableau filtrable avec bouton Rejouer) */}
          {(crashView === 'ALL' || crashView === 'HISTORY' || crashView === 'FLIGHT') && (
            <section className="rounded-3xl bg-[#0C0618] border border-violet-500/30 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-violet-400" />
                  <h2 className="text-sm font-bold text-white">
                    Précédents Crash ({entries.length})
                  </h2>
                </div>

                {entries.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    {confirmClear ? (
                      <>
                        <button
                          type="button"
                          disabled={isClearing}
                          onClick={handleClearHistory}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold transition"
                        >
                          {isClearing ? '...' : 'Confirmer'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClear(false)}
                          className="px-2.5 py-1.5 rounded-xl bg-zinc-800 text-zinc-200 text-[11px] font-semibold"
                        >
                          Annuler
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmClear(true)}
                        className="px-2.5 py-1.5 rounded-xl bg-black/60 hover:bg-rose-950/60 border border-violet-500/30 text-violet-200 hover:text-rose-200 text-[11px] font-semibold flex items-center gap-1 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Vider</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {entries.length === 0 ? (
                <div className="rounded-2xl bg-black/50 border border-dashed border-violet-500/35 px-4 py-7 text-center space-y-1.5">
                  <p className="text-sm font-semibold text-violet-100">
                    Aucun multiplicateur enregistré pour le moment
                  </p>
                  <p className="text-xs text-violet-300/70">
                    Saisissez vos résultats réels ci-dessus pour alimenter automatiquement les replays animés, les graphiques et l’analyse.
                  </p>
                </div>
              ) : (
                <>
                  {/* Ruban des 24 derniers : toucher pour rejouer le vol */}
                  <div className="flex flex-wrap gap-1.5">
                    {entries.slice(0, 24).map((item) => {
                      const isSelected = (selectedFlightEntry?.id || entries[0]?.id) === item.id;
                      return (
                        <div
                          key={item.id}
                          className={`inline-flex items-center rounded-xl border text-xs font-extrabold tabular-nums transition ${getMultiplierBadgeStyle(
                            item.value
                          )} ${isSelected ? 'ring-2 ring-fuchsia-400/80' : ''}`}
                        >
                          <button
                            type="button"
                            title="Rejouer la vidéo de ce vol"
                            onClick={() => handleReplayEntry(item)}
                            className="pl-2.5 pr-1.5 py-1 inline-flex items-center gap-1 active:scale-95"
                          >
                            <Play className="w-2.5 h-2.5 opacity-80" />
                            <span>x{item.value.toFixed(2)}</span>
                          </button>
                          <button
                            type="button"
                            title="Supprimer ce multiplicateur"
                            onClick={() => handleDeleteEntry(item.id)}
                            className="pr-2 pl-0.5 py-1 opacity-55 hover:opacity-100 hover:text-rose-300"
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Filtres + liste détaillée des précédents Crash */}
                  <div className="pt-2 border-t border-violet-500/20 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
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
                              ? 'bg-violet-700 border-violet-400/60 text-white'
                              : 'bg-black/60 border-violet-500/25 text-violet-300 hover:text-white'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    <div className="max-h-72 overflow-y-auto space-y-1.5 pr-0.5">
                      {filteredHistoryEntries.length === 0 ? (
                        <p className="text-xs text-violet-300/70 py-3 text-center">
                          Aucun vol ne correspond à ce filtre.
                        </p>
                      ) : (
                        filteredHistoryEntries.map((item, idx) => {
                          const tourNumber = entries.length - entries.findIndex((e) => e.id === item.id);
                          const isSelected = (selectedFlightEntry?.id || entries[0]?.id) === item.id;
                          return (
                            <div
                              key={item.id}
                              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-2xl border transition ${
                                isSelected
                                  ? 'bg-violet-950/60 border-fuchsia-400/50'
                                  : 'bg-black/60 border-violet-500/20'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="text-[11px] font-mono text-violet-300/70 tabular-nums w-9 shrink-0">
                                  #{tourNumber > 0 ? tourNumber : idx + 1}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-lg border text-xs font-extrabold tabular-nums shrink-0 ${getMultiplierBadgeStyle(
                                    item.value
                                  )}`}
                                >
                                  x{item.value.toFixed(2)}
                                </span>
                                <span className="text-[11px] text-violet-200/75 truncate tabular-nums">
                                  {new Date(item.createdAt).toLocaleString('fr-FR')}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleReplayEntry(item)}
                                  className="px-2.5 py-1 rounded-xl bg-violet-700/80 hover:bg-fuchsia-600 text-white text-[11px] font-bold flex items-center gap-1 transition active:scale-95"
                                >
                                  <Play className="w-3 h-3" />
                                  <span className="hidden sm:inline">Rejouer</span>
                                </button>
                                <button
                                  type="button"
                                  aria-label="Supprimer ce vol"
                                  onClick={() => handleDeleteEntry(item.id)}
                                  className="p-1.5 rounded-xl bg-black/70 hover:bg-rose-950/70 text-zinc-400 hover:text-rose-300 transition"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </>
              )}
            </section>
          )}

          {/* Section Analyse statistique */}
          {entries.length > 0 && (crashView === 'ALL' || crashView === 'ANALYSIS') && (
            <div ref={analysisSectionRef} key={analysisPulseKey} className="space-y-4">
              {/* Indicateur de fréquence historique + KPIs */}
              <section className="rounded-3xl bg-[#0C0618] border border-violet-500/35 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Gauge className="w-5 h-5 text-fuchsia-400" />
                    <h2 className="text-sm sm:text-base font-bold text-white">
                      Indicateur statistique &amp; synthèse
                    </h2>
                  </div>
                  <span className={`inline-flex items-center gap-1 text-xs font-bold ${trendColorClass}`}>
                    <TrendIcon className="w-4 h-4" />
                    <span>Tendance : {stats.trend}</span>
                  </span>
                </div>

                {/* Jauge de fréquence historique (>= x2.00) */}
                <div className="rounded-2xl bg-black/65 border border-violet-500/30 p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-violet-200 font-semibold">
                      Indicateur de fréquence historique (tours ≥ x2.00)
                    </span>
                    <span className="text-base font-extrabold text-fuchsia-300 tabular-nums">
                      {stats.historicalIndicatorScore}%
                    </span>
                  </div>
                  <div className="w-full h-3 rounded-full bg-zinc-900 border border-violet-500/25 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-600 via-purple-500 to-fuchsia-400 transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(4, stats.historicalIndicatorScore))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-violet-300/75">
                    <span>{stats.historicalIndicatorLabel}</span>
                    <span>Réf. théorique ~48.5%</span>
                  </div>
                </div>

                {/* Grille KPI */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div className="rounded-2xl bg-black/60 border border-violet-500/25 p-3">
                    <div className="text-[11px] text-violet-300/75 font-medium">Moyenne</div>
                    <div className="text-xl font-extrabold text-white tabular-nums mt-0.5">
                      x{stats.mean.toFixed(2)}
                    </div>
                    <div className="text-[10.5px] text-violet-300/65 mt-0.5 tabular-nums">
                      Moy. 5 derniers : x{stats.movingAvg5.toFixed(2)}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-black/60 border border-violet-500/25 p-3">
                    <div className="text-[11px] text-violet-300/75 font-medium">Médiane</div>
                    <div className="text-xl font-extrabold text-violet-200 tabular-nums mt-0.5">
                      x{stats.median.toFixed(2)}
                    </div>
                    <div className="text-[10.5px] text-violet-300/65 mt-0.5 tabular-nums">
                      Écart-type : {stats.stdDev.toFixed(2)}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-black/60 border border-violet-500/25 p-3">
                    <div className="text-[11px] text-violet-300/75 font-medium">Maximum</div>
                    <div className="text-xl font-extrabold text-amber-300 tabular-nums mt-0.5">
                      x{stats.max.toFixed(2)}
                    </div>
                    <div className="text-[10.5px] text-violet-300/65 mt-0.5 tabular-nums">
                      Min : x{stats.min.toFixed(2)}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-black/60 border border-violet-500/25 p-3">
                    <div className="text-[11px] text-violet-300/75 font-medium">Tours &lt; x1.50</div>
                    <div className="text-xl font-extrabold text-zinc-200 tabular-nums mt-0.5">
                      {stats.rateBelow150}%
                    </div>
                    <div className="text-[10.5px] text-violet-300/65 mt-0.5">Zone basse</div>
                  </div>

                  <div className="rounded-2xl bg-black/60 border border-violet-500/25 p-3">
                    <div className="text-[11px] text-violet-300/75 font-medium">Tours ≥ x5.00</div>
                    <div className="text-xl font-extrabold text-fuchsia-300 tabular-nums mt-0.5">
                      {stats.rateAtLeast500}%
                    </div>
                    <div className="text-[10.5px] text-violet-300/65 mt-0.5 tabular-nums">
                      ≥ x10 : {stats.rateAtLeast1000}%
                    </div>
                  </div>

                  <div className="rounded-2xl bg-black/60 border border-violet-500/25 p-3">
                    <div className="text-[11px] text-violet-300/75 font-medium">Volatilité</div>
                    <div className="text-lg font-extrabold text-purple-200 mt-0.5 truncate">
                      {stats.volatility}
                    </div>
                    <div className="text-[10.5px] text-violet-300/65 mt-0.5 tabular-nums">
                      Moy. 10 : x{stats.movingAvg10.toFixed(2)}
                    </div>
                  </div>
                </div>

                {/* Lecture tendance */}
                <div className="rounded-2xl bg-violet-950/45 border border-violet-500/30 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-violet-100 leading-relaxed">
                  <Activity className="w-4 h-4 text-fuchsia-400 shrink-0 mt-0.5" />
                  <span>{stats.trendDetail}</span>
                </div>
              </section>

              {/* Cibles statistiques x1.50, x2.00, x3.00, x5.00 */}
              <section className="rounded-3xl bg-[#0C0618] border border-violet-500/35 p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center gap-2">
                  <Target className="w-5 h-5 text-violet-400" />
                  <h2 className="text-sm sm:text-base font-bold text-white">
                    Cibles statistiques (x1.50 · x2.00 · x3.00 · x5.00)
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {stats.targets.map((t) => {
                    const badge = getTargetStatusBadge(t.status);
                    return (
                      <div
                        key={t.target}
                        className="rounded-2xl bg-black/70 border border-violet-500/30 p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-lg font-extrabold text-white tabular-nums">
                            Cible {t.label}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10.5px] font-bold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </div>

                        <div className="flex items-end justify-between gap-2">
                          <div>
                            <div className="text-2xl font-extrabold text-fuchsia-300 tabular-nums leading-none">
                              {t.frequencyPercent}%
                            </div>
                            <div className="text-[11px] text-violet-300/75 mt-1 tabular-nums">
                              {t.hits} / {t.total} tours · réf. ~{t.theoreticalRefPercent}%
                            </div>
                          </div>
                          <div className="text-right text-[11px] text-violet-200/85 tabular-nums space-y-0.5">
                            <div>
                              Écart actuel : <strong className="text-white">{t.currentGap}</strong>
                            </div>
                            <div className="text-violet-300/70">
                              Moy. {t.averageGap} · Max {t.maxGap}
                            </div>
                          </div>
                        </div>

                        <div className="w-full h-2 rounded-full bg-zinc-900 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-400"
                            style={{ width: `${Math.min(100, Math.max(2, t.frequencyPercent))}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Graphiques statistiques (Recharts) */}
              <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Courbe chronologique + moyenne glissante */}
                <div className="rounded-3xl bg-[#0C0618] border border-violet-500/35 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-violet-400" />
                      <span>Évolution &amp; moyenne glissante</span>
                    </h3>
                    <span className="text-[11px] text-violet-300/70">
                      {stats.series.length} derniers tours
                    </span>
                  </div>

                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={stats.series} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                        <defs>
                          <linearGradient id="crashAreaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#A855F7" stopOpacity={0.55} />
                            <stop offset="95%" stopColor="#0B0617" stopOpacity={0.05} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(167,139,250,0.16)" />
                        <XAxis
                          dataKey="index"
                          stroke="#9CA3AF"
                          tick={{ fill: '#C4B5FD', fontSize: 11 }}
                        />
                        <YAxis
                          stroke="#9CA3AF"
                          tick={{ fill: '#C4B5FD', fontSize: 11 }}
                          domain={[0, 'auto']}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0D061A',
                            borderColor: '#7C3AED',
                            borderRadius: '12px',
                            color: '#F5F3FF',
                            fontSize: '12px',
                          }}
                          formatter={(val: any, name: any) => [
                            `x${Number(val).toFixed(2)}`,
                            name === 'value' ? 'Multiplicateur' : 'Moy. glissante (5)',
                          ]}
                          labelFormatter={(label) => `Tour #${label}`}
                        />
                        <ReferenceLine y={2} stroke="#E879F9" strokeDasharray="4 4" />
                        <Area
                          type="monotone"
                          dataKey="value"
                          stroke="#A855F7"
                          strokeWidth={2.2}
                          fill="url(#crashAreaGrad)"
                        />
                        <Line
                          type="monotone"
                          dataKey="movingAvg5"
                          stroke="#FACC15"
                          strokeWidth={2}
                          dot={false}
                          strokeDasharray="4 3"
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Histogramme de distribution */}
                <div className="rounded-3xl bg-[#0C0618] border border-violet-500/35 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-fuchsia-400" />
                      <span>Répartition par tranches</span>
                    </h3>
                    <span className="text-[11px] text-violet-300/70">Fréquence (%)</span>
                  </div>

                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stats.distribution} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(167,139,250,0.16)" />
                        <XAxis
                          dataKey="label"
                          stroke="#9CA3AF"
                          tick={{ fill: '#C4B5FD', fontSize: 10 }}
                          interval={0}
                        />
                        <YAxis
                          stroke="#9CA3AF"
                          tick={{ fill: '#C4B5FD', fontSize: 11 }}
                          unit="%"
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0D061A',
                            borderColor: '#7C3AED',
                            borderRadius: '12px',
                            color: '#F5F3FF',
                            fontSize: '12px',
                          }}
                          formatter={(val: any, _name: any, props: any) => [
                            `${Number(val).toFixed(1)}% (${props?.payload?.count || 0} tour(s))`,
                            'Fréquence',
                          ]}
                        />
                        <Bar dataKey="percent" radius={[8, 8, 0, 0]}>
                          {stats.distribution.map((bucket) => (
                            <Cell key={bucket.key} fill={bucket.color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* Rapports d'analyse générés */}
          {(crashView === 'ALL' || crashView === 'REPORTS') && (
          <section
            ref={reportSectionRef}
            className="rounded-3xl bg-[#0C0618] border border-violet-500/35 p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-fuchsia-400" />
                <h2 className="text-sm sm:text-base font-bold text-white">
                  Rapports d&apos;analyse ({reports.length})
                </h2>
              </div>
              {entries.length > 0 && (
                <button
                  type="button"
                  onClick={handleGenerateNewPrediction}
                  disabled={isGeneratingReport}
                  className="px-3 py-1.5 rounded-xl bg-violet-700/70 hover:bg-violet-600 border border-violet-400/40 text-white text-xs font-bold transition active:scale-95 disabled:opacity-50"
                >
                  + Générer
                </button>
              )}
            </div>

            {reports.length === 0 ? (
              <div className="rounded-2xl bg-black/50 border border-dashed border-violet-500/30 p-5 text-center text-xs text-violet-300/75">
                Cliquez sur <strong className="text-fuchsia-300">NOUVEAU PRONOSTIC</strong> pour créer et archiver un rapport statistique détaillé à partir de vos saisies.
              </div>
            ) : (
              <div className="space-y-3">
                {reports.map((report) => {
                  const isExpanded = activeReport?.id === report.id || reports[0]?.id === report.id;
                  return (
                    <article
                      key={report.id}
                      className="rounded-2xl bg-black/75 border border-violet-500/35 p-3.5 sm:p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setActiveReport((prev) => (prev?.id === report.id ? null : report))
                          }
                          className="text-left min-w-0"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded-lg bg-fuchsia-600/25 border border-fuchsia-400/40 text-fuchsia-200 text-[11px] font-extrabold tabular-nums">
                              Repère x{report.focusTarget.toFixed(2)} ({report.focusFrequencyPercent}%)
                            </span>
                            <span className="text-[11px] text-violet-300/75 tabular-nums">
                              {report.sampleSize} tours · {new Date(report.createdAt).toLocaleString('fr-FR')}
                            </span>
                          </div>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopyReport(report)}
                            aria-label="Copier le rapport"
                            className="p-2 rounded-xl bg-violet-950/80 hover:bg-violet-800/70 border border-violet-500/35 text-violet-200 transition"
                          >
                            {copiedReportId === report.id ? (
                              <Check className="w-3.5 h-3.5 text-fuchsia-300" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadReport(report)}
                            aria-label="Télécharger le rapport"
                            className="p-2 rounded-xl bg-violet-950/80 hover:bg-violet-800/70 border border-violet-500/35 text-violet-200 transition"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteReport(report.id)}
                            aria-label="Supprimer le rapport"
                            className="p-2 rounded-xl bg-black/70 hover:bg-rose-950/70 border border-zinc-700 text-zinc-400 hover:text-rose-300 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="space-y-2.5 pt-1 border-t border-violet-500/20">
                          <p className="text-xs sm:text-sm text-violet-50 leading-relaxed">
                            {report.summaryText}
                          </p>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                            {report.targetSnapshots.map((ts) => (
                              <div
                                key={ts.target}
                                className="rounded-xl bg-violet-950/45 border border-violet-500/25 px-2.5 py-2 tabular-nums"
                              >
                                <div className="text-[10.5px] text-violet-300/80">{ts.label}</div>
                                <div className="text-sm font-extrabold text-white">
                                  {ts.frequencyPercent}%
                                </div>
                                <div className="text-[10px] text-violet-300/70">
                                  Écart : {ts.currentGap}
                                </div>
                              </div>
                            ))}
                          </div>

                          <ul className="space-y-1 text-xs text-violet-200/85">
                            {report.observations.map((obs, idx) => (
                              <li key={idx} className="flex items-start gap-2">
                                <span className="text-fuchsia-400 font-bold">•</span>
                                <span>{obs}</span>
                              </li>
                            ))}
                          </ul>

                          <p className="text-[11px] text-amber-200/85 italic">
                            {report.disclaimer}
                          </p>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
          )}
        </>
      )}
    </div>
  );
};
