import React, { useState, useEffect, useMemo } from 'react';
import { BacktestPastMatch, PoissonAdvancedConfig } from '../types';
import {
  DEFAULT_POISSON_CONFIG,
  computeDENJXZ12BetPrediction,
  computePenaltyPrediction,
  analyzeOddsVolatility,
  sanitizePoissonConfig,
} from '../utils/mathPrediction';
import { evaluatePredictionOutcome } from '../utils/predictionEvaluator';
import {
  FlaskConical,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Sparkles,
  Crosshair,
  TrendingUp,
  RotateCcw,
  Save,
  Filter,
  AlertTriangle,
  BarChart3,
} from 'lucide-react';

interface AdminBacktestPanelProps {
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  poissonConfig: PoissonAdvancedConfig;
  setPoissonConfig: React.Dispatch<React.SetStateAction<PoissonAdvancedConfig>>;
  onSaveConfig: (e: React.FormEvent) => Promise<void>;
  onResetConfig: () => Promise<void>;
  isSavingConfig: boolean;
  onNotify: (msg: string) => void;
}

const STANDARD_BASELINE: PoissonAdvancedConfig = {
  shotsOnTargetWeight: 1.0,
  foulsWeight: 1.0,
  penaltySensitivity: 1.0,
  boxDominanceBoost: 0.7,
};

export const AdminBacktestPanel: React.FC<AdminBacktestPanelProps> = ({
  authFetch,
  poissonConfig,
  setPoissonConfig,
  onSaveConfig,
  onResetConfig,
  isSavingConfig,
  onNotify,
}) => {
  const [pastMatches, setPastMatches] = useState<BacktestPastMatch[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [daysWindow, setDaysWindow] = useState<number>(7);
  const [leagueFilter, setLeagueFilter] = useState<string>('ALL');
  const [onlyTelemetry, setOnlyTelemetry] = useState<boolean>(false);
  const [onlyCertified, setOnlyCertified] = useState<boolean>(false);
  const [lastFetchedAt, setLastFetchedAt] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadBacktestMatches = async (days: number, forceRefresh: boolean = false) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await authFetch(
        `/api/admin/backtest-matches?days=${days}${forceRefresh ? '&refresh=1' : ''}`,
        { headers: { Accept: 'application/json' } }
      );
      const data = await res.json();
      if (res.ok && data?.success && Array.isArray(data.matches)) {
        setPastMatches(data.matches);
        setLastFetchedAt(data.fetchedAt || new Date().toISOString());
        if (forceRefresh) {
          onNotify(`📊 ${data.matches.length} matchs réels passés chargés pour le backtesting.`);
        }
      } else {
        setErrorMsg(data?.error || 'Impossible de charger les matchs réels passés.');
      }
    } catch {
      setErrorMsg('Erreur réseau lors du chargement des données historiques.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadBacktestMatches(daysWindow, false);
  }, [daysWindow]);

  const availableLeagues = useMemo(() => {
    const set = new Set<string>();
    pastMatches.forEach((m) => {
      if (m.league) set.add(m.league);
    });
    return Array.from(set).sort();
  }, [pastMatches]);

  const filteredSourceMatches = useMemo(() => {
    return pastMatches.filter((m) => {
      if (leagueFilter !== 'ALL' && m.league !== leagueFilter) return false;
      if (onlyTelemetry && !m.stats?.hasRealMatchStats) return false;
      return true;
    });
  }, [pastMatches, leagueFilter, onlyTelemetry]);

  const runSimulation = (matches: BacktestPastMatch[], cfg: PoissonAdvancedConfig) => {
    const cleanCfg = sanitizePoissonConfig(cfg);
    return matches.map((m) => {
      const analysis = computeDENJXZ12BetPrediction(
        m.team1,
        m.team2,
        m.odds.v1,
        m.odds.vx,
        m.odds.v2,
        m.odds.overTotal,
        undefined,
        undefined,
        {
          league: m.league,
          last5ResultsT1: m.last5ResultsT1,
          last5ResultsT2: m.last5ResultsT2,
          shotsOnTargetT1: m.stats?.shotsOnTargetT1,
          shotsOnTargetT2: m.stats?.shotsOnTargetT2,
          foulsT1: m.stats?.foulsT1,
          foulsT2: m.stats?.foulsT2,
          advancedConfig: cleanCfg,
        }
      );

      const volatility = analyzeOddsVolatility(m.odds, false);
      const penaltyPred = volatility.isPenaltyAlert
        ? computePenaltyPrediction(m.team1, m.team2, analysis.lambda1, analysis.lambda2, {
            league: m.league,
            shotsOnTargetT1: m.stats?.shotsOnTargetT1,
            shotsOnTargetT2: m.stats?.shotsOnTargetT2,
            foulsT1: m.stats?.foulsT1,
            foulsT2: m.stats?.foulsT2,
            advancedConfig: cleanCfg,
            oddsVolatility: volatility,
          })
        : analysis.penaltyPrediction;

      const outcome1 = evaluatePredictionOutcome(
        analysis.recommendedBet,
        m.score,
        true,
        false,
        m.team1,
        m.team2
      );
      const outcome2 = evaluatePredictionOutcome(
        analysis.secondaryBet.label,
        m.score,
        true,
        false,
        m.team1,
        m.team2
      );

      const pick1Won = outcome1?.status === 'WON';
      const pick2Won = outcome2?.status === 'WON';
      const pick1Odd = analysis.primaryBetOdd || m.odds.v1 || 1.3;

      return {
        match: m,
        analysis,
        penaltyPred,
        volatility,
        pick1Won,
        pick2Won,
        pick1Odd,
      };
    });
  };

  const backtestRows = useMemo(() => {
    const allRows = runSimulation(filteredSourceMatches, poissonConfig);
    return onlyCertified ? allRows.filter((r) => r.analysis.isAiCertified) : allRows;
  }, [filteredSourceMatches, poissonConfig, onlyCertified]);

  const baselineRows = useMemo(() => {
    const allRows = runSimulation(filteredSourceMatches, STANDARD_BASELINE);
    return onlyCertified ? allRows.filter((r) => r.analysis.isAiCertified) : allRows;
  }, [filteredSourceMatches, onlyCertified]);

  const metrics = useMemo(() => {
    const computeSummary = (rows: ReturnType<typeof runSimulation>) => {
      const total = rows.length;
      if (total === 0) {
        return {
          total: 0,
          pick1Won: 0,
          pick1Rate: 0,
          pick2Won: 0,
          pick2Rate: 0,
          certifiedCount: 0,
          certifiedWon: 0,
          certifiedRate: 0,
          roiPct: 0,
          avgReliability: 0,
          telemetryTotal: 0,
          penaltyBrierScore: 0,
          penaltyMatchesCount: 0,
          avgLambdaWhenPenalty: 0,
          avgLambdaWhenNoPenalty: 0,
          penaltySignalAccuracy: 0,
        };
      }

      let pick1Won = 0;
      let pick2Won = 0;
      let certifiedCount = 0;
      let certifiedWon = 0;
      let roiUnits = 0;
      let sumRel = 0;

      let telemetryTotal = 0;
      let brierSum = 0;
      let penaltyMatchesCount = 0;
      let noPenaltyCount = 0;
      let sumLambdaPen = 0;
      let sumLambdaNoPen = 0;
      let penaltySignalHits = 0;

      for (const r of rows) {
        if (r.pick1Won) {
          pick1Won++;
          roiUnits += r.pick1Odd - 1;
        } else {
          roiUnits -= 1;
        }
        if (r.pick2Won) pick2Won++;

        if (r.analysis.isAiCertified) {
          certifiedCount++;
          if (r.pick1Won) certifiedWon++;
        }

        sumRel += r.analysis.reliabilityScore;

        const actualPen = r.match.stats?.actualPenaltyOccurred;
        if (typeof actualPen === 'boolean') {
          telemetryTotal++;
          const pYes = r.penaltyPred.penaltyYesProb / 100;
          const y = actualPen ? 1 : 0;
          brierSum += Math.pow(pYes - y, 2);

          if (actualPen) {
            penaltyMatchesCount++;
            sumLambdaPen += r.penaltyPred.lambdaPenalty;
            if (r.penaltyPred.penaltyYesProb >= 30) penaltySignalHits++;
          } else {
            noPenaltyCount++;
            sumLambdaNoPen += r.penaltyPred.lambdaPenalty;
            if (r.penaltyPred.penaltyYesProb < 38) penaltySignalHits++;
          }
        }
      }

      return {
        total,
        pick1Won,
        pick1Rate: Math.round((pick1Won / total) * 1000) / 10,
        pick2Won,
        pick2Rate: Math.round((pick2Won / total) * 1000) / 10,
        certifiedCount,
        certifiedWon,
        certifiedRate: certifiedCount > 0 ? Math.round((certifiedWon / certifiedCount) * 1000) / 10 : 0,
        roiPct: Math.round((roiUnits / total) * 1000) / 10,
        avgReliability: Math.round(sumRel / total),
        telemetryTotal,
        penaltyBrierScore: telemetryTotal > 0 ? parseFloat((1 - brierSum / telemetryTotal).toFixed(3)) : 0,
        penaltyMatchesCount,
        avgLambdaWhenPenalty: penaltyMatchesCount > 0 ? parseFloat((sumLambdaPen / penaltyMatchesCount).toFixed(2)) : 0,
        avgLambdaWhenNoPenalty: noPenaltyCount > 0 ? parseFloat((sumLambdaNoPen / noPenaltyCount).toFixed(2)) : 0,
        penaltySignalAccuracy: telemetryTotal > 0 ? Math.round((penaltySignalHits / telemetryTotal) * 1000) / 10 : 0,
      };
    };

    const current = computeSummary(backtestRows);
    const baseline = computeSummary(baselineRows);
    return { current, baseline };
  }, [backtestRows, baselineRows]);

  const pick1Delta = parseFloat((metrics.current.pick1Rate - metrics.baseline.pick1Rate).toFixed(1));
  const brierDelta = parseFloat((metrics.current.penaltyBrierScore - metrics.baseline.penaltyBrierScore).toFixed(3));

  return (
    <div className="space-y-4 animate-in fade-in">
      {/* En-tête Backtesting */}
      <div className="bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white rounded-3xl p-5 sm:p-6 border border-indigo-500/40 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center shrink-0">
              <FlaskConical className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <h3 className="font-black text-base sm:text-lg flex items-center gap-2">
                <span>Backtesting Temps Réel · Poisson v5</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-black uppercase">
                  Données Réelles
                </span>
              </h3>
              <p className="text-xs text-indigo-200/90 mt-0.5">
                Validez l&apos;impact des nouveaux paramètres (tirs cadrés, fautes, sensibilité penaltys) en direct sur les matchs officiels terminés.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex rounded-xl bg-white/10 p-1 border border-white/15">
              {[7, 14].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDaysWindow(d)}
                  className={`px-3 py-1 rounded-lg text-xs font-black transition ${
                    daysWindow === d ? 'bg-cyan-400 text-slate-950' : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {d} jours
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => loadBacktestMatches(daysWindow, true)}
              disabled={isLoading}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 border border-white/20 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Actualiser les matchs réels</span>
            </button>
          </div>
        </div>

        {/* KPIs Temps Réel */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div className="p-3 rounded-2xl bg-white/10 border border-white/10">
            <span className="text-[10px] uppercase font-bold text-indigo-200 block">Précision Pick 1</span>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="text-xl font-black text-emerald-400 tabular-nums">
                {metrics.current.pick1Rate}%
              </span>
              {pick1Delta !== 0 && (
                <span className={`text-[10px] font-black ${pick1Delta > 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {pick1Delta > 0 ? `+${pick1Delta}%` : `${pick1Delta}%`}
                </span>
              )}
            </div>
            <span className="text-[10px] text-slate-300 tabular-nums">
              {metrics.current.pick1Won}/{metrics.current.total} matchs
            </span>
          </div>

          <div className="p-3 rounded-2xl bg-white/10 border border-white/10">
            <span className="text-[10px] uppercase font-bold text-indigo-200 block">Précision Pick 2</span>
            <span className="text-xl font-black text-cyan-300 tabular-nums block mt-0.5">
              {metrics.current.pick2Rate}%
            </span>
            <span className="text-[10px] text-slate-300 tabular-nums">
              {metrics.current.pick2Won}/{metrics.current.total} matchs
            </span>
          </div>

          <div className="p-3 rounded-2xl bg-white/10 border border-white/10">
            <span className="text-[10px] uppercase font-bold text-amber-200 block">IA Certifiée (&gt;90%)</span>
            <span className="text-xl font-black text-amber-300 tabular-nums block mt-0.5">
              {metrics.current.certifiedCount > 0 ? `${metrics.current.certifiedRate}%` : '—'}
            </span>
            <span className="text-[10px] text-slate-300 tabular-nums">
              {metrics.current.certifiedWon}/{metrics.current.certifiedCount} certifiés
            </span>
          </div>

          <div className="p-3 rounded-2xl bg-white/10 border border-white/10">
            <span className="text-[10px] uppercase font-bold text-rose-200 block">Calibration Penaltys</span>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="text-xl font-black text-white tabular-nums">
                {metrics.current.telemetryTotal > 0 ? `${metrics.current.penaltySignalAccuracy}%` : '—'}
              </span>
              {brierDelta !== 0 && metrics.current.telemetryTotal > 0 && (
                <span className={`text-[10px] font-black ${brierDelta > 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {brierDelta > 0 ? `+${brierDelta}` : brierDelta}
                </span>
              )}
            </div>
            <span className="text-[10px] text-slate-300 tabular-nums">
              Brier {metrics.current.penaltyBrierScore} ({metrics.current.telemetryTotal} télém.)
            </span>
          </div>

          <div className="p-3 rounded-2xl bg-white/10 border border-white/10 col-span-2 sm:col-span-1">
            <span className="text-[10px] uppercase font-bold text-indigo-200 block">ROI Simulé (1u)</span>
            <span className={`text-xl font-black tabular-nums block mt-0.5 ${
              metrics.current.roiPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}>
              {metrics.current.roiPct >= 0 ? `+${metrics.current.roiPct}%` : `${metrics.current.roiPct}%`}
            </span>
            <span className="text-[10px] text-slate-300 tabular-nums">
              Fiabilité moy. {metrics.current.avgReliability}%
            </span>
          </div>
        </div>

        {metrics.current.telemetryTotal > 0 && (
          <div className="rounded-2xl bg-black/30 border border-white/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="flex items-center gap-1.5 font-bold text-cyan-200">
              <Crosshair className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>
                Séparation λ Penalty sur données ESPN réelles ({metrics.current.penaltyMatchesCount} matchs avec penalty vs {metrics.current.telemetryTotal - metrics.current.penaltyMatchesCount} sans) :
              </span>
            </span>
            <span className="font-mono font-black text-white">
              λ moyen Avec Penalty = <span className="text-emerald-400">{metrics.current.avgLambdaWhenPenalty}</span> · Sans Penalty = <span className="text-slate-300">{metrics.current.avgLambdaWhenNoPenalty}</span>
            </span>
          </div>
        )}
      </div>

      {/* Réglages Temps Réel Synchronisés */}
      <form
        onSubmit={onSaveConfig}
        className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Ajustement en Temps Réel des Paramètres Poisson v5</span>
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Modifiez les curseurs ci-dessous : les métriques et prédictions historiques se recalculent instantanément.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setPoissonConfig(STANDARD_BASELINE)}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
            >
              Standard (1.00)
            </button>
            <button
              type="button"
              onClick={() => setPoissonConfig(DEFAULT_POISSON_CONFIG)}
              className="px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-[11px] font-black text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 transition"
            >
              Pro (Recommandé)
            </button>
            <button
              type="button"
              onClick={() => setPoissonConfig({ shotsOnTargetWeight: 1.65, foulsWeight: 1.55, penaltySensitivity: 1.35, boxDominanceBoost: 1.15 })}
              className="px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-[11px] font-black text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 transition"
            >
              Haute Tension
            </button>
            <button
              type="button"
              onClick={onResetConfig}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition"
              title="Réinitialiser"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800 dark:text-white">Tirs cadrés</span>
              <span className="font-mono font-black text-indigo-600 dark:text-indigo-400">
                ×{poissonConfig.shotsOnTargetWeight.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="2.5"
              step="0.05"
              value={poissonConfig.shotsOnTargetWeight}
              onChange={(e) => setPoissonConfig({ ...poissonConfig, shotsOnTargetWeight: Number(e.target.value) })}
              className="w-full accent-indigo-600 cursor-pointer"
            />
          </div>

          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800 dark:text-white">Fautes</span>
              <span className="font-mono font-black text-rose-600 dark:text-rose-400">
                ×{poissonConfig.foulsWeight.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="2.5"
              step="0.05"
              value={poissonConfig.foulsWeight}
              onChange={(e) => setPoissonConfig({ ...poissonConfig, foulsWeight: Number(e.target.value) })}
              className="w-full accent-rose-600 cursor-pointer"
            />
          </div>

          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800 dark:text-white">Sensibilité Penalty</span>
              <span className="font-mono font-black text-blue-600 dark:text-blue-400">
                ×{poissonConfig.penaltySensitivity.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min="0.5"
              max="2.0"
              step="0.05"
              value={poissonConfig.penaltySensitivity}
              onChange={(e) => setPoissonConfig({ ...poissonConfig, penaltySensitivity: Number(e.target.value) })}
              className="w-full accent-blue-600 cursor-pointer"
            />
          </div>

          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800 dark:text-white">Pression Surface</span>
              <span className="font-mono font-black text-amber-600 dark:text-amber-400">
                ×{poissonConfig.boxDominanceBoost.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="1.5"
              step="0.05"
              value={poissonConfig.boxDominanceBoost}
              onChange={(e) => setPoissonConfig({ ...poissonConfig, boxDominanceBoost: Number(e.target.value) })}
              className="w-full accent-amber-600 cursor-pointer"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {lastFetchedAt ? `Dernier jeu historique synchronisé : ${new Date(lastFetchedAt).toLocaleTimeString('fr-FR')}` : 'Synchronisation en cours...'}
          </span>
          <button
            type="submit"
            disabled={isSavingConfig}
            className="min-h-[40px] px-4 py-2 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs flex items-center gap-2 shadow-md shadow-indigo-500/20 transition disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSavingConfig ? 'Enregistrement...' : 'Valider & Enregistrer en Production'}</span>
          </button>
        </div>
      </form>

      {/* Filtres & Résultats Match par Match */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-white">
            <Filter className="w-4 h-4 text-blue-600" />
            <span>Détail des Matchs Réels Passés ({backtestRows.length})</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={leagueFilter}
              onChange={(e) => setLeagueFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-white"
            >
              <option value="ALL">Toutes les compétitions ({pastMatches.length})</option>
              {availableLeagues.map((lg) => (
                <option key={lg} value={lg}>{lg}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setOnlyTelemetry((p) => !p)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                onlyTelemetry
                  ? 'bg-cyan-600 text-white border-cyan-600'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              Tirs/Fautes/Penaltys réels
            </button>

            <button
              type="button"
              onClick={() => setOnlyCertified((p) => !p)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1 ${
                onlyCertified
                  ? 'bg-amber-500 text-slate-950 border-amber-500'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>IA Certifiée (&gt;90%)</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {isLoading ? (
          <div className="py-10 text-center text-xs font-bold text-slate-500 dark:text-slate-400">
            Chargement des matchs réels officiels et recalcul Poisson v5...
          </div>
        ) : backtestRows.length === 0 ? (
          <div className="py-10 text-center text-xs font-bold text-slate-500 dark:text-slate-400">
            Aucun match réel passé ne correspond aux filtres sélectionnés.
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
            {backtestRows.map(({ match, analysis, penaltyPred, pick1Won, pick2Won, pick1Odd }) => {
              const hasTelemetry = match.stats?.hasRealMatchStats;
              const actualPen = match.stats?.actualPenaltyOccurred;

              return (
                <div
                  key={match.id}
                  className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-black text-slate-600 dark:text-slate-300">{match.league}</span>
                      <span className="text-slate-400">• {match.startDate}</span>
                      {analysis.isAiCertified && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/35 text-cyan-700 dark:text-cyan-300 font-black text-[10px]">
                          <Sparkles className="w-2.5 h-2.5" />
                          IA Certifiée ({analysis.reliabilityScore}%)
                        </span>
                      )}
                      {hasTelemetry && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-bold text-[10px]">
                          Stats réelles : {match.stats?.shotsOnTargetT1 ?? '-'}/{match.stats?.shotsOnTargetT2 ?? '-'} tirs cadrés · {match.stats?.foulsT1 ?? '-'}/{match.stats?.foulsT2 ?? '-'} fautes
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {actualPen === true && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300 font-black text-[10px]">
                          Penalty réel ({match.stats?.penaltyCount || 1})
                        </span>
                      )}
                      {actualPen === false && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold text-[10px]">
                          0 penalty réel
                        </span>
                      )}
                      <span className="font-mono font-black px-2 py-0.5 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-xs">
                        {match.score.t1} - {match.score.t2}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                      {match.team1} <span className="text-slate-400 font-bold">vs</span> {match.team2}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Penalty Poisson : <strong className={penaltyPred.penaltyYesProb >= 35 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-700 dark:text-slate-200'}>{penaltyPred.penaltyYesProb}%</strong> (λ={penaltyPred.lambdaPenalty.toFixed(2)})
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 ${
                      pick1Won
                        ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-800 dark:text-emerald-300'
                        : 'bg-rose-500/10 border-rose-500/40 text-rose-800 dark:text-rose-300'
                    }`}>
                      <span className="font-bold truncate">
                        P1 : {analysis.recommendedBet} <span className="font-mono opacity-80">@{pick1Odd.toFixed(2)}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-black text-[11px] shrink-0">
                        {pick1Won ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                        {pick1Won ? 'VALIDÉ' : 'PERDU'}
                      </span>
                    </div>

                    <div className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 ${
                      pick2Won
                        ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-800 dark:text-emerald-300'
                        : 'bg-rose-500/10 border-rose-500/40 text-rose-800 dark:text-rose-300'
                    }`}>
                      <span className="font-bold truncate">
                        P2 : {analysis.secondaryBet.label} <span className="font-mono opacity-80">@{analysis.secondaryBet.odd.toFixed(2)}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-black text-[11px] shrink-0">
                        {pick2Won ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                        {pick2Won ? 'VALIDÉ' : 'PERDU'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
