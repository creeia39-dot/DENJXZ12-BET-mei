import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  RefreshCw,
  AlertTriangle,
  Clock,
  TrendingUp,
  TrendingDown,
  Minus,
  Database,
  Plus,
  Trash2,
  BarChart3,
  Eye,
  Calculator,
  Info,
  ShieldAlert,
  Gamepad2,
  Brain,
  SlidersHorizontal,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { TabType } from '../types';
import {
  DenjxGameAnalysisSnapshot,
  DenjxGameModuleConfig,
  DenjxGameModuleOverview,
  DenjxGameOverviewResponse,
  DenjxGameReliabilityLevel,
  DenjxGameSourceStatus,
} from '../types/denjxgame';
import { getDenjxGameLogo } from '../utils/denjxGameLogos';
import { FORTUNE_POMME_ROW_RULES } from '../utils/fortunePommeAnalytics';
import { FortunePommeSignalTab } from './FortunePommeSignalTab';
import { CrashTab } from './CrashTab';
import { AviatorMultiSourceTab } from './AviatorMultiSourceTab';

interface DenjxGameTabProps {
  initialGameId?: string;
  onNavigateTab?: (tab: TabType) => void;
}

type ModuleViewMode = 'analysis' | 'interactive';
type RiskProfile = 'PRUDENT' | 'EQUILIBRE' | 'OFFENSIF';

function formatDateTimeFr(iso: string | null | undefined): string {
  if (!iso) return 'Non disponible';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Non disponible';
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(d);
}

function reliabilityColorClass(level: DenjxGameReliabilityLevel): string {
  if (level === 'HIGH') return 'text-emerald-700 dark:text-emerald-400';
  if (level === 'MEDIUM') return 'text-sky-700 dark:text-sky-400';
  if (level === 'LOW') return 'text-amber-700 dark:text-amber-400';
  return 'text-rose-700 dark:text-rose-400';
}

function sourceStatusTextClass(status: DenjxGameSourceStatus): string {
  if (status === 'USER_HISTORY') return 'text-emerald-700 dark:text-emerald-400';
  if (status === 'CONNECTED_MODELED') return 'text-sky-700 dark:text-sky-400';
  if (status === 'PARTIAL') return 'text-amber-700 dark:text-amber-400';
  return 'text-rose-700 dark:text-rose-400';
}

function displayModuleTitle(mod: DenjxGameModuleConfig): string {
  if (mod.id === 'crash') return 'Pronostics Crash';
  return mod.name;
}

function hasEmbeddedInteractiveView(mod: DenjxGameModuleConfig): boolean {
  return mod.kind === 'FORTUNE_POMME' || mod.kind === 'CRASH' || mod.id === 'aviator';
}

const GameLogoAvatar: React.FC<{
  gameId: string;
  gameName: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ gameId, gameName, size = 'md' }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const logo = getDenjxGameLogo(gameId, gameName);
  const boxClass =
    size === 'lg'
      ? 'w-14 h-14 rounded-2xl'
      : size === 'sm'
      ? 'w-9 h-9 rounded-lg'
      : 'w-11 h-11 rounded-xl';

  if (!logo || imgFailed) {
    return (
      <div
        className={`${boxClass} shrink-0 bg-gradient-to-br ${
          logo?.fallbackBg || 'from-[#0756C9] to-slate-900'
        } border border-white/15 flex items-center justify-center text-white`}
      >
        <Gamepad2 className={size === 'lg' ? 'w-7 h-7' : 'w-5 h-5'} />
      </div>
    );
  }

  return (
    <div
      className={`${boxClass} shrink-0 overflow-hidden bg-slate-950 border border-slate-200/80 dark:border-slate-700/80`}
    >
      <img
        src={logo.src}
        alt={logo.alt}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={logo.imgClassName}
      />
    </div>
  );
};

export const DenjxGameTab: React.FC<DenjxGameTabProps> = ({
  initialGameId,
}) => {
  const { authFetch } = useAuth();
  const [overview, setOverview] = useState<DenjxGameModuleOverview[]>([]);
  const [globalNotice, setGlobalNotice] = useState<string>('');
  const [selectedGameId, setSelectedGameId] = useState<string>(initialGameId || 'aviator');
  const [viewMode, setViewMode] = useState<ModuleViewMode>('analysis');
  const [activeModule, setActiveModule] = useState<DenjxGameModuleConfig | null>(null);
  const [analysis, setAnalysis] = useState<DenjxGameAnalysisSnapshot | null>(null);
  const [analysisHistory, setAnalysisHistory] = useState<DenjxGameAnalysisSnapshot[]>([]);
  const [isLoadingOverview, setIsLoadingOverview] = useState<boolean>(true);
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState<'ALL' | 'OUTLIER'>('ALL');

  // Calculateur statistique honnête (estimation mathématique & gestion du risque)
  const [stakeFcfa, setStakeFcfa] = useState<number>(1000);
  const [riskProfile, setRiskProfile] = useState<RiskProfile>('PRUDENT');

  // Saisie optionnelle de résultats observés
  const [manualInput, setManualInput] = useState<string>('');
  const [manualLabel, setManualLabel] = useState<string>('');
  const [isSavingEntries, setIsSavingEntries] = useState<boolean>(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  useEffect(() => {
    if (initialGameId) {
      setSelectedGameId(initialGameId);
      setViewMode(initialGameId === 'fortune_pomme' || initialGameId === 'crash' ? 'interactive' : 'analysis');
    }
  }, [initialGameId]);

  const fetchOverview = useCallback(async () => {
    setIsLoadingOverview(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/denjxgame/overview', {
        headers: { Accept: 'application/json' },
      });
      const data: DenjxGameOverviewResponse = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error((data as any)?.error || 'Impossible de charger DENJXGAME.');
      }
      setOverview(data.modules || []);
      setGlobalNotice(data.globalNotice || '');
      if (data.modules.length > 0) {
        setSelectedGameId((prev) =>
          data.modules.some((m) => m.module.id === prev) ? prev : data.modules[0].module.id
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur réseau lors du chargement de DENJXGAME.');
    } finally {
      setIsLoadingOverview(false);
    }
  }, [authFetch]);

  const fetchModuleDetail = useCallback(
    async (gameId: string) => {
      if (!gameId) return;
      setIsLoadingDetail(true);
      setErrorMsg(null);
      try {
        const res = await authFetch(`/api/denjxgame/modules/${encodeURIComponent(gameId)}`, {
          headers: { Accept: 'application/json' },
        });
        const data = await res.json();
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || 'Module indisponible.');
        }
        setActiveModule(data.module || null);
        setAnalysis(data.latestAnalysis || null);
        setAnalysisHistory(Array.isArray(data.analysisHistory) ? data.analysisHistory : []);
      } catch (err: any) {
        setErrorMsg(err?.message || 'Impossible de charger les détails du jeu.');
      } finally {
        setIsLoadingDetail(false);
      }
    },
    [authFetch]
  );

  useEffect(() => {
    void fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    if (!isLoadingOverview && selectedGameId && overview.some((m) => m.module.id === selectedGameId)) {
      void fetchModuleDetail(selectedGameId);
    }
  }, [selectedGameId, isLoadingOverview, overview.length, fetchModuleDetail]);

  const handleSelectModule = (gameId: string) => {
    setSelectedGameId(gameId);
    setViewMode('analysis');
    setHistoryFilter('ALL');
  };

  const handleRefreshAnalysis = async () => {
    if (!selectedGameId || isRefreshing) return;
    setIsRefreshing(true);
    setErrorMsg(null);
    try {
      const res = await authFetch(`/api/denjxgame/modules/${encodeURIComponent(selectedGameId)}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceRefresh: true }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Actualisation impossible.');
      }
      setAnalysis(data.analysis || null);
      setAnalysisHistory(Array.isArray(data.analysisHistory) ? data.analysisHistory : []);
      if (data.analysis) {
        setOverview((prev) =>
          prev.map((item) =>
            item.module.id === selectedGameId
              ? {
                  ...item,
                  sampleSize: data.analysis.sampleSize,
                  lastAnalyzedAt: data.analysis.analyzedAt,
                  reliabilityLevel: data.analysis.reliabilityLevel,
                  reliabilityLabel: data.analysis.reliabilityLabel,
                  anomalyCount: data.analysis.anomalies.length,
                  latestResultText: data.analysis.latestResults[0]?.valueText || null,
                  sourceStatus: data.analysis.sourceStatus,
                  latestAnalysis: data.analysis,
                }
              : item
          )
        );
      }
      showToast('Analyse actualisée et enregistrée.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de l’actualisation de l’analyse.');
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleSaveManualEntries = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGameId || !manualInput.trim() || isSavingEntries) return;
    setIsSavingEntries(true);
    setErrorMsg(null);
    try {
      const res = await authFetch(`/api/denjxgame/modules/${encodeURIComponent(selectedGameId)}/results`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          values: manualInput.trim(),
          label: manualLabel.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Impossible d’enregistrer ces valeurs.');
      }
      setManualInput('');
      setManualLabel('');
      showToast(`${data.addedCount || 1} résultat(s) ajouté(s) à l’historique.`);
      await fetchModuleDetail(selectedGameId);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de l’enregistrement.');
    } finally {
      setIsSavingEntries(false);
    }
  };

  const handleClearManualEntries = async () => {
    if (!selectedGameId) return;
    try {
      const res = await authFetch(`/api/denjxgame/modules/${encodeURIComponent(selectedGameId)}/results`, {
        method: 'DELETE',
      });
      if (res.ok) {
        showToast('Saisies manuelles DENJXGAME effacées pour ce module.');
        await fetchModuleDetail(selectedGameId);
      }
    } catch {
      setErrorMsg('Impossible de supprimer les saisies locales.');
    }
  };

  // Estimations mathématiques réelles selon le profil (aucune prédiction aléatoire garantie)
  const riskEstimation = useMemo(() => {
    const safeStake = Number.isFinite(stakeFcfa) && stakeFcfa > 0 ? Math.round(stakeFcfa) : 1000;
    if (!activeModule) return null;

    if (activeModule.kind === 'FORTUNE_POMME') {
      const rowIndex = riskProfile === 'PRUDENT' ? 2 : riskProfile === 'EQUILIBRE' ? 3 : 5;
      const rule = FORTUNE_POMME_ROW_RULES[rowIndex];
      const potentialGain = Math.round(safeStake * rule.multiplierLabel);
      const netGain = potentialGain - safeStake;
      return {
        targetLabel: `Palier ${rule.row} sur 10`,
        multiplier: rule.multiplierLabel,
        theoreticalProbPct: rule.cumulativeSafeRate,
        potentialGain,
        netGain,
        formulaNote: `Probabilité mathématique cumulée exacte pour atteindre le palier ${rule.row} (tirages indépendants sur la grille 10×5).`,
      };
    }

    const rtp = activeModule.theoreticalRtpPct ?? 97;
    const targetMult = riskProfile === 'PRUDENT' ? 1.5 : riskProfile === 'EQUILIBRE' ? 2.0 : 3.5;
    const theoProb = Math.round(((rtp / 100) / targetMult) * 1000) / 10;
    const potentialGain = Math.round(safeStake * targetMult);
    const netGain = potentialGain - safeStake;
    return {
      targetLabel: `Objectif x${targetMult.toFixed(2)}`,
      multiplier: targetMult,
      theoreticalProbPct: theoProb,
      potentialGain,
      netGain,
      formulaNote: `Probabilité théorique indicative calculée à partir du RTP publié (${rtp}%) : P(X ≥ ${targetMult.toFixed(2)}) ≈ ${theoProb}% par manche indépendante.`,
    };
  }, [activeModule, riskProfile, stakeFcfa]);

  const filteredHistory = (analysis?.history || []).filter((row) =>
    historyFilter === 'OUTLIER' ? Boolean(row.isOutlier) : true
  );

  const selectedOverview = overview.find((item) => item.module.id === selectedGameId) || null;
  const maxDistPct = Math.max(1, ...(analysis?.distribution || []).map((d) => d.percent || 0));

  const TrendIcon =
    analysis?.trendDirection === 'UP'
      ? TrendingUp
      : analysis?.trendDirection === 'DOWN'
      ? TrendingDown
      : Minus;

  const showEmbeddedGame =
    Boolean(activeModule && hasEmbeddedInteractiveView(activeModule) && viewMode === 'interactive');

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-5 pt-4 pb-24 space-y-6">
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold shadow-lg whitespace-nowrap"
        >
          {toastMsg}
        </div>
      )}

      {/* En-tête DENJXGAME */}
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-1.5 min-w-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            DENJXZ12 BET
            <span className="mx-1.5" aria-hidden="true">·</span>
            Centre unifié des jeux
            <span className="mx-1.5" aria-hidden="true">·</span>
            {overview.length} module{overview.length > 1 ? 's' : ''} actif{overview.length > 1 ? 's' : ''}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
            DENJXGAME
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
            Fortune Pomme, Pronostics Crash, Aviator et jeux compatibles réunis au même endroit : historiques, estimations mathématiques, gestion de risque et modules interactifs.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefreshAnalysis}
          disabled={isRefreshing || !selectedGameId || overview.length === 0}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-[#0756C9] hover:bg-[#0645A5] disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-4 h-4 shrink-0 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>{isRefreshing ? 'Actualisation...' : 'Actualiser l’analyse'}</span>
        </button>
      </header>

      {/* Sélecteur des jeux avec logos officiels générés */}
      {isLoadingOverview ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/50 animate-pulse"
            />
          ))}
        </div>
      ) : overview.length === 0 ? (
        <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center space-y-2">
          <p className="text-base font-semibold text-slate-900 dark:text-white">
            Aucun module de jeu activé
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            L’administrateur n’a actuellement activé aucun module DENJXGAME.
          </p>
        </div>
      ) : (
        <section
          aria-label="Catalogue DENJXGAME"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5"
        >
          {overview.map((item) => {
            const isSelected = item.module.id === selectedGameId;
            return (
              <button
                key={item.module.id}
                type="button"
                onClick={() => handleSelectModule(item.module.id)}
                className={`p-3 min-h-[82px] rounded-xl text-left border transition-colors flex items-center gap-3 ${
                  isSelected
                    ? 'bg-[#0756C9] border-[#0756C9] text-white'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 hover:border-slate-400 dark:hover:border-slate-600'
                }`}
              >
                <GameLogoAvatar
                  gameId={item.module.id}
                  gameName={item.module.name}
                  size="md"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-sm font-semibold truncate">
                    {displayModuleTitle(item.module)}
                  </div>
                  <div
                    className={`text-xs truncate ${
                      isSelected ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {item.module.shortTag}
                  </div>
                  <div
                    className={`text-[11px] font-mono tabular-nums truncate ${
                      isSelected ? 'text-blue-50' : sourceStatusTextClass(item.sourceStatus)
                    }`}
                  >
                    {item.sampleSize > 0
                      ? `${item.sampleSize.toLocaleString('fr-FR')} éch.`
                      : 'Aucune donnée'}
                    {!item.module.enabled && ' · Désactivé'}
                  </div>
                </div>
              </button>
            );
          })}
        </section>
      )}

      {/* Transparence sur les sources 1xBet */}
      <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/60 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs sm:text-sm text-amber-950 dark:text-amber-200/90 leading-relaxed">
          <p className="font-semibold">
            État vérifié des sources 1xBet (Aviator, Crash, Apple of Fortune)
          </p>
          <p>
            1xBet ne fournit aucune API publique officielle pour récupérer en direct les manches d’<strong>Aviator</strong> (géré sur les serveurs privés Spribe), de <strong>Crash</strong> ou de <strong>Fortune Pomme</strong> (1xGames authentifiés par session). Seules les statistiques publiques modélisées CC BY 4.0 (AviatorStats, JetXTracker, SpacemanTracker) et vos historiques enregistrés sont utilisés.
          </p>
          {globalNotice && (
            <p className="text-xs opacity-90">{globalNotice}</p>
          )}
        </div>
      </div>

      {/* Commutateur Analyse IA / Module interactif complet */}
      {activeModule && hasEmbeddedInteractiveView(activeModule) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('analysis')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'analysis'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Brain className="w-3.5 h-3.5" />
              <span>Analyse &amp; Estimations IA</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('interactive')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'interactive'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>
                {activeModule.kind === 'FORTUNE_POMME'
                  ? 'Grille Fortune Pomme'
                  : activeModule.kind === 'CRASH'
                  ? 'Module Pronostics Crash'
                  : 'Sources & Stats Aviator'}
              </span>
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-sm text-rose-800 dark:text-rose-200 flex items-center gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* VUE 1 : MODULE INTERACTIF INTÉGRÉ */}
      {showEmbeddedGame && activeModule ? (
        <section className="rounded-xl overflow-hidden">
          {activeModule.kind === 'FORTUNE_POMME' && (
            <FortunePommeSignalTab onBack={() => setViewMode('analysis')} />
          )}
          {activeModule.kind === 'CRASH' && <CrashTab />}
          {activeModule.id === 'aviator' && <AviatorMultiSourceTab />}
        </section>
      ) : isLoadingDetail ? (
        <div className="space-y-4">
          <div className="h-32 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/50 animate-pulse" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-44 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/50 animate-pulse" />
            <div className="h-44 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/50 animate-pulse" />
          </div>
        </div>
      ) : (
        activeModule &&
        analysis && (
          <div className="space-y-6">
            {/* Bandeau du jeu sélectionné avec logo */}
            <section className="p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                <GameLogoAvatar
                  gameId={activeModule.id}
                  gameName={activeModule.name}
                  size="lg"
                />
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span>{activeModule.provider}</span>
                    <span aria-hidden="true">·</span>
                    <span className={sourceStatusTextClass(analysis.sourceStatus)}>
                      {selectedOverview?.sourceStatusLabel || analysis.sourceStatus}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={reliabilityColorClass(analysis.reliabilityLevel)}>
                      Fiabilité : {analysis.reliabilityLabel}
                      {analysis.reliabilityScore !== null ? ` (${analysis.reliabilityScore}/100)` : ''}
                    </span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    {displayModuleTitle(activeModule)}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                    {activeModule.description}
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
                <div className="flex items-center gap-1.5 font-mono tabular-nums">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>Analyse du {formatDateTimeFr(analysis.analyzedAt)}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <TrendIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{analysis.trendLabel}</span>
                </div>
              </div>

              <div className="text-xs text-slate-600 dark:text-slate-400 flex items-start gap-2 pt-1">
                <Database className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-500" />
                <span>{analysis.dataAvailabilityNotice}</span>
              </div>
            </section>

            {/* Module de prédiction statistique / estimation de probabilité & gestion du risque */}
            {riskEstimation && (
              <section className="p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                      <SlidersHorizontal className="w-4 h-4 text-[#0756C9] dark:text-sky-400 shrink-0" />
                      <h3 className="text-base font-semibold">
                        Estimation probabiliste &amp; gestion de risque (indicatif)
                      </h3>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Calcul mathématique exact sur tirages indépendants — ne prédit pas le résultat du prochain tour.
                    </p>
                  </div>

                  <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start">
                    {(['PRUDENT', 'EQUILIBRE', 'OFFENSIF'] as RiskProfile[]).map((prof) => (
                      <button
                        key={prof}
                        type="button"
                        onClick={() => setRiskProfile(prof)}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                          riskProfile === prof
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {prof === 'PRUDENT'
                          ? 'Prudent'
                          : prof === 'EQUILIBRE'
                          ? 'Équilibré'
                          : 'Offensif'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
                  <div className="space-y-1">
                    <label
                      htmlFor="denjx-stake-input"
                      className="text-xs font-medium text-slate-500 dark:text-slate-400 block"
                    >
                      Mise de simulation (FCFA)
                    </label>
                    <input
                      id="denjx-stake-input"
                      type="number"
                      min={100}
                      step={100}
                      value={stakeFcfa}
                      onChange={(e) => setStakeFcfa(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0756C9]"
                    />
                  </div>

                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Palier / Cible</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      {riskEstimation.targetLabel}
                    </div>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      Cote x{riskEstimation.multiplier.toFixed(2)}
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Probabilité théorique</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-sky-700 dark:text-sky-400">
                      {riskEstimation.theoreticalProbPct}%
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Par tentative indépendante
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Gain potentiel brut</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {riskEstimation.potentialGain.toLocaleString('fr-FR')} FCFA
                    </div>
                    <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      Net : +{riskEstimation.netGain.toLocaleString('fr-FR')} FCFA
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {riskEstimation.formulaNote}
                </p>
              </section>
            )}

            {/* Indicateurs statistiques */}
            <section aria-label="Indicateurs statistiques" className="grid grid-cols-2 lg:grid-cols-3 gap-3">
              {analysis.indicators.map((ind) => (
                <div
                  key={ind.key}
                  className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="truncate">{ind.label}</span>
                    <span className="shrink-0">
                      {ind.kind === 'OBSERVED'
                        ? 'Observé'
                        : ind.kind === 'THEORETICAL'
                        ? 'Théorique'
                        : 'Estimé'}
                    </span>
                  </div>
                  <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {ind.value}
                    {ind.unit && (
                      <span className="text-xs font-sans font-normal text-slate-500 dark:text-slate-400">
                        {ind.unit}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {ind.context}
                  </div>
                </div>
              ))}
            </section>

            {/* Analyse IA */}
            <section className="p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Analyse IA
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {analysis.engineMode === 'GEMINI_ASSISTED'
                    ? 'Moteur statistique + synthèse IA'
                    : 'Moteur statistique déterministe'}
                </span>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {analysis.summary}
              </p>
              {analysis.aiCommentary && (
                <p className="pt-3 border-t border-slate-100 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {analysis.aiCommentary}
                </p>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Motif de fiabilité : {analysis.reliabilityReason}
              </p>
            </section>

            {/* Observations vs Estimations */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
              <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                  <Eye className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <h3 className="text-base font-semibold">Faits observés dans l’historique</h3>
                </div>
                <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {analysis.observations.map((obs, idx) => (
                    <li
                      key={idx}
                      className="pb-2.5 border-b border-slate-100 dark:border-slate-800/80 last:border-b-0 last:pb-0"
                    >
                      {obs}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                  <Calculator className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                  <h3 className="text-base font-semibold">Estimations et références théoriques</h3>
                </div>
                <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {analysis.estimations.map((est, idx) => (
                    <li
                      key={idx}
                      className="pb-2.5 border-b border-slate-100 dark:border-slate-800/80 last:border-b-0 last:pb-0"
                    >
                      {est}
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {/* Distribution */}
            {analysis.distribution.length > 0 && (
              <section className="p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      {activeModule.kind === 'FORTUNE_POMME'
                        ? 'Taux de réussite observé par colonne (descriptif uniquement)'
                        : 'Distribution des fréquences par palier'}
                    </h3>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {analysis.sampleSize.toLocaleString('fr-FR')} éch.
                  </span>
                </div>

                <div className="space-y-3">
                  {analysis.distribution.map((band) => (
                    <div key={band.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {band.label}
                        </span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {band.percent}% · {band.count.toLocaleString('fr-FR')}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#0756C9] dark:bg-sky-500 transition-transform origin-left"
                          style={{
                            width: `${Math.max(2, Math.min(100, (band.percent / maxDistPct) * 100))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Anomalies */}
            <section className="p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Anomalies et écarts détectés
                </h3>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {analysis.anomalies.length} signalement{analysis.anomalies.length > 1 ? 's' : ''}
                </span>
              </div>
              {analysis.anomalies.length === 0 ? (
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {analysis.sampleSize === 0
                    ? 'Impossible de détecter des anomalies sans données historiques.'
                    : 'Aucun écart statistique extrême détecté sur la période analysée.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {analysis.anomalies.map((anom) => (
                    <div
                      key={anom.id}
                      className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          {anom.title}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                          {anom.detail}
                        </p>
                      </div>
                      <div className="text-xs font-mono tabular-nums text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
                        {anom.severity}
                        {anom.metricValue ? ` · ${anom.metricValue}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Ajout de résultats observés */}
            {activeModule.kind !== 'FORTUNE_POMME' && (
              <section className="p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      Ajouter des résultats observés
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Saisissez des multiplicateurs réels séparés par des virgules ou espaces (ex. 1.32, 2.45, 6.10).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearManualEntries}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-400 hover:underline"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Vider mes saisies</span>
                  </button>
                </div>

                <form onSubmit={handleSaveManualEntries} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <input
                    type="text"
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    placeholder="Ex: 1.25, 3.80, 1.04, 12.40"
                    className="sm:col-span-6 min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white font-mono placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-[#0756C9]"
                  />
                  <input
                    type="text"
                    value={manualLabel}
                    onChange={(e) => setManualLabel(e.target.value)}
                    placeholder="Note (optionnel)"
                    maxLength={60}
                    className="sm:col-span-4 min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0756C9]"
                  />
                  <button
                    type="submit"
                    disabled={isSavingEntries || !manualInput.trim()}
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-40 transition whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Enregistrer</span>
                  </button>
                </form>
              </section>
            )}

            {/* Historique */}
            <section className="p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Derniers résultats et historique
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {filteredHistory.length} entrée{filteredHistory.length > 1 ? 's' : ''} affichée{filteredHistory.length > 1 ? 's' : ''}
                  </p>
                </div>

                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start">
                  <button
                    type="button"
                    onClick={() => setHistoryFilter('ALL')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      historyFilter === 'ALL'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Tout
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryFilter('OUTLIER')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      historyFilter === 'OUTLIER'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Écarts notables
                  </button>
                </div>
              </div>

              {filteredHistory.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  {historyFilter === 'OUTLIER'
                    ? 'Aucun écart notable dans l’historique actuel.'
                    : 'Aucun résultat historique disponible pour ce module.'}
                </div>
              ) : (
                <div className="overflow-x-auto -mx-2 px-2">
                  <table className="w-full text-left border-collapse min-w-[520px]">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 pr-4">Date</th>
                        <th className="py-2.5 pr-4">Détail</th>
                        <th className="py-2.5 pr-4">Source</th>
                        <th className="py-2.5 text-right">Valeur</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                      {filteredHistory.slice(0, 30).map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 pr-4 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {formatDateTimeFr(row.timestamp)}
                          </td>
                          <td className="py-2.5 pr-4 text-slate-800 dark:text-slate-200">
                            {row.label}
                            {row.isOutlier && (
                              <span className="ml-2 text-xs text-amber-700 dark:text-amber-400">
                                · Écart
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 pr-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {row.source}
                          </td>
                          <td className="py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                            {row.valueText}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Historique des analyses sauvegardées */}
            {analysisHistory.length > 0 && (
              <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Historique des analyses enregistrées
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {analysisHistory.slice(0, 8).map((snap) => (
                    <div
                      key={snap.id}
                      className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
                    >
                      <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {formatDateTimeFr(snap.analyzedAt)}
                      </span>
                      <span className="text-xs text-slate-700 dark:text-slate-300 truncate sm:max-w-md">
                        {snap.sampleSize.toLocaleString('fr-FR')} éch. · Fiabilité : {snap.reliabilityLabel} · {snap.trendLabel}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Limites */}
            <section className="p-5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Info className="w-4 h-4 text-slate-500 shrink-0" />
                <span>Limites méthodologiques</span>
              </div>
              <ul className="space-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {analysis.limits.map((lim, idx) => (
                  <li key={idx}>• {lim}</li>
                ))}
              </ul>
              <p className="pt-2 border-t border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300">
                {analysis.disclaimer}
              </p>
            </section>
          </div>
        )
      )}
    </div>
  );
};
