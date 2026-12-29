import React, { useState, useMemo } from 'react';
import {
  Target,
  Sparkles,
  TrendingUp,
  Layers,
  Copy,
  Check,
  Flame,
  Grid3x3,
  ListFilter,
  Clock,
} from 'lucide-react';
import { ExactScoreProb } from '../types';
import {
  computeBivariateDixonColesMatrix,
  ExactScoreDetails,
  ScoreMatrixCell,
} from '../utils/mathPrediction';

export interface CorrectScorePredictionProps {
  team1: string;
  team2: string;
  topExactScore: ExactScoreProb;
  probableScores: ExactScoreProb[];
  scoreMatrix?: ScoreMatrixCell[];
  exactScoreDetails?: ExactScoreDetails;
  predictedHalfTime?: string;
  predictedFullTime?: string;
  isFinished?: boolean;
  finalScore?: { t1: number; t2: number };
  v1?: number;
  vx?: number;
  v2?: number;
  xG1?: number;
  xG2?: number;
  rhoUsed?: number;
  confidencePercent?: number;
  league?: string;
  onSelectScore?: (score: string) => void;
}

interface ScoreMatrixItem {
  score: string;
  s1: number;
  s2: number;
  probPercent: number;
  odd: number;
  outcome: '1' | 'X' | '2';
  isTop?: boolean;
}

export const CorrectScorePrediction: React.FC<CorrectScorePredictionProps> = ({
  team1,
  team2,
  topExactScore,
  scoreMatrix: providedMatrix,
  exactScoreDetails,
  predictedHalfTime,
  predictedFullTime,
  isFinished = false,
  finalScore,
  v1 = 2.1,
  v2 = 3.2,
  xG1,
  xG2,
  rhoUsed = -0.12,
  confidencePercent = 75,
  onSelectScore,
}) => {
  const [filterOutcome, setFilterOutcome] = useState<'ALL' | '1' | 'X' | '2'>('ALL');
  const [matrixView, setMatrixView] = useState<'heatmap' | 'list'>('heatmap');
  const [copied, setCopied] = useState<boolean>(false);

  // Espérance mathématique de buts (xG) synchronisée avec Poisson v6.0
  const lambda1 = xG1 ?? parseFloat(Math.max(0.55, (v2 / (v1 + v2)) * 2.72).toFixed(2));
  const lambda2 = xG2 ?? parseFloat(Math.max(0.4, (v1 / (v1 + v2)) * 2.72).toFixed(2));
  const totalXG = parseFloat((lambda1 + lambda2).toFixed(2));

  // Matrice complète des scores exacts (8×8 Dixon-Coles Poisson v6.0)
  const fullScoreMatrix = useMemo<ScoreMatrixItem[]>(() => {
    const sourceCells =
      providedMatrix && providedMatrix.length >= 25
        ? providedMatrix
        : computeBivariateDixonColesMatrix(lambda1, lambda2, rhoUsed, 7).cells;

    return sourceCells.map((cell, idx) => ({
      score: cell.score,
      s1: cell.s1,
      s2: cell.s2,
      probPercent: cell.probPercent,
      odd: cell.odd,
      outcome: cell.outcome,
      isTop: cell.score === topExactScore.score || idx === 0,
    }));
  }, [providedMatrix, lambda1, lambda2, rhoUsed, topExactScore.score]);

  // Fallback local si exactScoreDetails n'est pas fourni par un appelant externe
  const computedDetails = useMemo(() => {
    if (exactScoreDetails) return exactScoreDetails;

    const topCell = fullScoreMatrix[0] || {
      score: topExactScore.score,
      s1: 1,
      s2: 0,
      probPercent: topExactScore.probPercent,
      odd: topExactScore.odd,
      outcome: '1' as const,
    };

    let p01 = 0;
    let p23 = 0;
    let p4p = 0;
    for (const c of fullScoreMatrix) {
      const tot = c.s1 + c.s2;
      if (tot <= 1) p01 += c.probPercent;
      else if (tot <= 3) p23 += c.probPercent;
      else p4p += c.probPercent;
    }
    const sumBands = p01 + p23 + p4p || 100;
    const b01 = Math.round((p01 / sumBands) * 100);
    const b23 = Math.round((p23 / sumBands) * 100);
    const b4p = Math.max(1, 100 - b01 - b23);
    const goalBands: ExactScoreDetails['goalBands'] = [
      { key: '0-1', label: '0 - 1 but', probPercent: b01 },
      { key: '2-3', label: '2 - 3 buts', probPercent: b23 },
      { key: '4+', label: '4+ buts', probPercent: b4p },
    ];
    const dominantGoalBand = [...goalBands].sort((a, b) => b.probPercent - a.probPercent)[0];

    const top3CombinedProb = parseFloat(
      fullScoreMatrix.slice(0, 3).reduce((sum, s) => sum + s.probPercent, 0).toFixed(1)
    );
    const top5CombinedProb = parseFloat(
      fullScoreMatrix.slice(0, 5).reduce((sum, s) => sum + s.probPercent, 0).toFixed(1)
    );

    const ftLabel = predictedFullTime || `${topCell.s1}-${topCell.s2}`;
    const htLabel = predictedHalfTime || `${Math.floor(topCell.s1 * 0.45)}-${Math.floor(topCell.s2 * 0.45)}`;
    const [ht1 = 0, ht2 = 0] = htLabel.split('-').map((n) => parseInt(n.trim(), 10) || 0);
    const shLabel = `${Math.max(0, topCell.s1 - ht1)}-${Math.max(0, topCell.s2 - ht2)}`;

    const matrix5x5: ExactScoreDetails['matrix5x5'] = [];
    for (let s1 = 0; s1 <= 4; s1++) {
      for (let s2 = 0; s2 <= 4; s2++) {
        const cell = fullScoreMatrix.find((c) => c.s1 === s1 && c.s2 === s2);
        if (cell) {
          matrix5x5.push({
            s1,
            s2,
            score: cell.score,
            probPercent: cell.probPercent,
            odd: cell.odd,
            outcome: cell.outcome,
          });
        }
      }
    }

    const diff = topCell.s1 - topCell.s2;
    const goalDiffLabel =
      diff > 0
        ? `+${diff} but${diff > 1 ? 's' : ''} ${team1}`
        : diff < 0
        ? `+${Math.abs(diff)} but${Math.abs(diff) > 1 ? 's' : ''} ${team2}`
        : 'Score de parité (Match nul)';

    const topHome = fullScoreMatrix.find((c) => c.outcome === '1') || null;
    const topDraw = fullScoreMatrix.find((c) => c.outcome === 'X') || null;
    const topAway = fullScoreMatrix.find((c) => c.outcome === '2') || null;

    const precisionTier: ExactScoreDetails['precisionTier'] =
      top3CombinedProb >= 37
        ? 'TRÈS PRÉCIS'
        : top3CombinedProb >= 31
        ? 'PRÉCIS'
        : top3CombinedProb >= 25
        ? 'MODÉRÉ'
        : 'OUVERT';

    return {
      topScore: { ...topCell, isTop: true },
      halfTimeScore: {
        score: htLabel,
        probPercent: parseFloat(Math.max(12, topCell.probPercent * 2.1).toFixed(1)),
        odd: parseFloat(Math.max(2.3, (100 / Math.max(12, topCell.probPercent * 2.1)) * 1.05).toFixed(2)),
      },
      secondHalfScore: shLabel,
      halfTimeFullTime: {
        label: `${htLabel} / ${ftLabel}`,
        probPercent: parseFloat(Math.max(2.0, topCell.probPercent * 0.45).toFixed(1)),
        odd: parseFloat(Math.max(6.5, (100 / Math.max(2.0, topCell.probPercent * 0.45)) * 1.06).toFixed(2)),
      },
      goalDiffLabel,
      dominantGoalBand,
      goalBands,
      top3CombinedProb,
      top5CombinedProb,
      precisionTier,
      outcomeTopScores: {
        home: topHome ? { score: topHome.score, probPercent: topHome.probPercent, odd: topHome.odd, outcome: '1' as const } : null,
        draw: topDraw ? { score: topDraw.score, probPercent: topDraw.probPercent, odd: topDraw.odd, outcome: 'X' as const } : null,
        away: topAway ? { score: topAway.score, probPercent: topAway.probPercent, odd: topAway.odd, outcome: '2' as const } : null,
      },
      matrix5x5,
      precisionFactors: [
        `Intensité offensive estimée : ${team1} ${lambda1} vs ${team2} ${lambda2} (Total ${totalXG} buts)`,
        `Concentration Top 3 : ${top3CombinedProb}% · Top 5 : ${top5CombinedProb}% (${precisionTier})`,
        `Tranche dominante : ${dominantGoalBand.label} (${dominantGoalBand.probPercent}%)`,
      ],
    };
  }, [exactScoreDetails, fullScoreMatrix, topExactScore, predictedHalfTime, predictedFullTime, team1, team2, lambda1, lambda2, totalXG, rhoUsed]);

  // Scores filtrés (vue liste)
  const displayedMatrix = useMemo(() => {
    if (filterOutcome === 'ALL') return fullScoreMatrix.slice(0, 12);
    return fullScoreMatrix.filter((item) => item.outcome === filterOutcome).slice(0, 8);
  }, [fullScoreMatrix, filterOutcome]);

  // Pack Couverture Groupée (Top 3 et Top 5)
  const multiScoreCluster = useMemo(() => {
    const top3 = fullScoreMatrix.slice(0, 3);
    const top5 = fullScoreMatrix.slice(0, 5);
    const prob3 = parseFloat(top3.reduce((sum, i) => sum + i.probPercent, 0).toFixed(1));
    const prob5 = parseFloat(top5.reduce((sum, i) => sum + i.probPercent, 0).toFixed(1));
    const odd3 = Math.max(2.15, parseFloat(((1 / Math.max(0.05, prob3 / 100)) * 1.1).toFixed(2)));
    const odd5 = Math.max(1.45, parseFloat(((1 / Math.max(0.05, prob5 / 100)) * 1.1).toFixed(2)));
    return {
      top3Scores: top3.map((s) => s.score),
      prob3,
      odd3,
      top5Scores: top5.map((s) => s.score),
      prob5,
      odd5,
    };
  }, [fullScoreMatrix]);

  const maxHeatmapProb = useMemo(() => {
    return Math.max(1, ...computedDetails.matrix5x5.map((c) => c.probPercent));
  }, [computedDetails.matrix5x5]);

  const isTopScoreWon =
    isFinished && finalScore
      ? topExactScore.score.replace(/\s+/g, '') === `${finalScore.t1}-${finalScore.t2}`
      : null;

  const precisionBadgeClass =
    computedDetails.precisionTier === 'TRÈS PRÉCIS'
      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
      : computedDetails.precisionTier === 'PRÉCIS'
      ? 'bg-sky-500/20 text-sky-200 border-sky-400/40'
      : computedDetails.precisionTier === 'MODÉRÉ'
      ? 'bg-amber-400/20 text-amber-200 border-amber-300/40'
      : 'bg-slate-500/25 text-slate-200 border-slate-400/40';

  const handleCopy = () => {
    const textToCopy = [
      `🎯 Score Exact Haute Précision DENJXZ12 BET : ${team1} vs ${team2}`,
      `⭐ Score Final (FT) #1 : ${topExactScore.score} (${topExactScore.probPercent}% · Cote ~${topExactScore.odd})`,
      `⏱️ Mi-Temps (MT) : ${computedDetails.halfTimeScore.score} (${computedDetails.halfTimeScore.probPercent}%) · 2ème MT : ${computedDetails.secondHalfScore}`,
      `🔀 Scénario MT/FT : ${computedDetails.halfTimeFullTime.label} (${computedDetails.halfTimeFullTime.probPercent}% · Cote ~${computedDetails.halfTimeFullTime.odd})`,
      `📊 Tranche dominante : ${computedDetails.dominantGoalBand.label} (${computedDetails.dominantGoalBand.probPercent}%)`,
      `🛡️ Top 3 Scores (${multiScoreCluster.prob3}%) : ${multiScoreCluster.top3Scores.join(' / ')}`,
      `🛡️ Top 5 Scores (${multiScoreCluster.prob5}%) : ${multiScoreCluster.top5Scores.join(' / ')}`,
      `xG calibrés : ${lambda1} vs ${lambda2} (ρ=${rhoUsed}) · Précision : ${computedDetails.precisionTier}`,
    ].join('\n');
    navigator.clipboard?.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="bg-slate-50 dark:bg-[#061329]/90 rounded-2xl p-4 sm:p-5 border border-sky-200/80 dark:border-amber-400/35 space-y-4 shadow-sm">
      {/* En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-900/15 dark:border-blue-800/60 pb-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#0EA5E9] to-[#2563EB] text-amber-200 flex items-center justify-center shadow-md shrink-0 border border-amber-300/40">
            <Target className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
              <span>Scores Exacts Haute Précision</span>
            </h3>
            <span className="text-[10px] text-slate-500 dark:text-sky-200/75 font-medium">
              Analyse avancée 8×8 · MT/FT · Carte thermique 5×5 ({team1} vs {team2})
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-black border border-amber-300/60 dark:border-amber-400/40 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-amber-500 dark:text-amber-300" />
            {computedDetails.precisionTier}
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="p-1.5 rounded-lg bg-white dark:bg-[#081736] border border-slate-200 dark:border-blue-800 text-slate-600 dark:text-sky-200 hover:text-[#0284C7] dark:hover:text-amber-300 transition"
            title="Copier l'analyse complète des scores exacts"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Hero Card : Score Exact #1 + MT + 2MT + MT/FT */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#020817] via-[#0B204A] to-[#0284C7] text-white p-4 sm:p-5 shadow-lg border border-amber-400/45 space-y-3">
        <div className="absolute -right-8 -bottom-8 w-32 h-32 bg-amber-400/15 rounded-full blur-2xl pointer-events-none" />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-amber-200 flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-amber-300" />
            Score Exact #1 (DENJXZ12 IA)
          </span>

          {isFinished && finalScore ? (
            <span
              className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                isTopScoreWon ? 'bg-emerald-400 text-slate-950' : 'bg-black/40 text-slate-200'
              }`}
            >
              {isTopScoreWon ? 'Score Exact Validé' : `Final : ${finalScore.t1} - ${finalScore.t2}`}
            </span>
          ) : (
            <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${precisionBadgeClass}`}>
              Précision : {computedDetails.precisionTier}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-3xl sm:text-4xl font-mono font-black tracking-wider text-white drop-shadow-sm flex items-center gap-3 tabular-nums flex-wrap">
              <span>{topExactScore.score}</span>
              <span className="text-xs sm:text-sm font-sans font-bold px-2 py-0.5 rounded-lg bg-black/25 border border-amber-300/30 text-amber-200">
                {topExactScore.probPercent}% prob.
              </span>
            </div>
            <div className="text-xs text-sky-100 font-medium">
              {computedDetails.goalDiffLabel} · xG : <strong>{lambda1}</strong> vs <strong>{lambda2}</strong>
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="text-2xl font-black font-mono text-amber-300 tabular-nums">
              ~{topExactScore.odd}
            </div>
            <span className="text-[9px] text-amber-100/80 uppercase font-semibold block">
              Cote Équitable
            </span>
          </div>
        </div>

        {/* Découpage temporel MT / 2ème MT / Scénario MT-FT */}
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/20 text-center">
          <div className="rounded-xl bg-black/25 border border-white/10 p-2">
            <div className="text-[9px] uppercase font-bold text-sky-200 flex items-center justify-center gap-1">
              <Clock className="w-2.5 h-2.5" />
              <span>1ère Mi-Temps</span>
            </div>
            <div className="text-sm sm:text-base font-mono font-black text-white mt-0.5">
              {computedDetails.halfTimeScore.score}
            </div>
            <div className="text-[9px] text-amber-200 font-mono">
              {computedDetails.halfTimeScore.probPercent}% · ~{computedDetails.halfTimeScore.odd}
            </div>
          </div>

          <div className="rounded-xl bg-black/25 border border-white/10 p-2">
            <div className="text-[9px] uppercase font-bold text-sky-200">
              2ème Mi-Temps
            </div>
            <div className="text-sm sm:text-base font-mono font-black text-white mt-0.5">
              {computedDetails.secondHalfScore}
            </div>
            <div className="text-[9px] text-sky-200/80 font-medium">
              Buts projetés 2MT
            </div>
          </div>

          <div className="rounded-xl bg-black/25 border border-amber-300/30 p-2">
            <div className="text-[9px] uppercase font-bold text-amber-200">
              Scénario MT / FT
            </div>
            <div className="text-xs sm:text-sm font-mono font-black text-amber-300 mt-0.5">
              {computedDetails.halfTimeFullTime.label}
            </div>
            <div className="text-[9px] text-amber-100/90 font-mono">
              {computedDetails.halfTimeFullTime.probPercent}% · ~{computedDetails.halfTimeFullTime.odd}
            </div>
          </div>
        </div>
      </div>

      {/* Meilleur Score Exact par Issue (1 / X / 2) */}
      <div className="grid grid-cols-3 gap-2">
        {[
          {
            key: '1',
            title: team1.slice(0, 12),
            sub: 'Victoire Dom.',
            cell: computedDetails.outcomeTopScores.home,
            ring: 'border-sky-300 dark:border-sky-700/70 bg-sky-50/70 dark:bg-sky-950/35',
            accent: 'text-sky-700 dark:text-sky-300',
          },
          {
            key: 'X',
            title: 'Match Nul',
            sub: 'Parité (X)',
            cell: computedDetails.outcomeTopScores.draw,
            ring: 'border-amber-300 dark:border-amber-700/70 bg-amber-50/70 dark:bg-amber-950/25',
            accent: 'text-amber-700 dark:text-amber-300',
          },
          {
            key: '2',
            title: team2.slice(0, 12),
            sub: 'Victoire Ext.',
            cell: computedDetails.outcomeTopScores.away,
            ring: 'border-indigo-300 dark:border-indigo-700/70 bg-indigo-50/70 dark:bg-indigo-950/35',
            accent: 'text-indigo-700 dark:text-indigo-300',
          },
        ].map(({ key, title, sub, cell, ring, accent }) => (
          <div
            key={key}
            onClick={() => cell && onSelectScore?.(cell.score)}
            className={`p-2.5 rounded-xl border text-center cursor-pointer transition hover:opacity-90 ${ring}`}
          >
            <div className="text-[9px] font-black uppercase text-slate-500 dark:text-slate-400 truncate">
              {sub}
            </div>
            <div className="text-[10px] font-bold text-slate-700 dark:text-slate-200 truncate">
              {title}
            </div>
            <div className={`text-base sm:text-lg font-mono font-black mt-0.5 tabular-nums ${accent}`}>
              {cell ? cell.score : '—'}
            </div>
            {cell && (
              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                {cell.probPercent}% · ~{cell.odd}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Répartition par Tranches de Buts */}
      <div className="p-3 bg-white dark:bg-[#081736] rounded-xl border border-slate-200 dark:border-blue-800/60 space-y-2">
        <div className="flex items-center justify-between text-[11px] font-black text-slate-700 dark:text-sky-100 uppercase">
          <span>Tranches de Buts Exactes</span>
          <span className="text-[#0284C7] dark:text-amber-300">
            Dominante : {computedDetails.dominantGoalBand.label} ({computedDetails.dominantGoalBand.probPercent}%)
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {computedDetails.goalBands.map((band) => {
            const isDom = band.key === computedDetails.dominantGoalBand.key;
            return (
              <div
                key={band.key}
                className={`p-2 rounded-lg border text-center ${
                  isDom
                    ? 'bg-sky-50 dark:bg-[#0B204A] border-[#0EA5E9] dark:border-amber-400/60'
                    : 'bg-slate-50 dark:bg-[#040E24] border-slate-200 dark:border-blue-900/50'
                }`}
              >
                <div className="text-[10px] font-bold text-slate-500 dark:text-sky-200/75">
                  {band.label}
                </div>
                <div
                  className={`text-sm font-mono font-black tabular-nums ${
                    isDom ? 'text-[#0284C7] dark:text-amber-300' : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {band.probPercent}%
                </div>
                <div className="w-full bg-slate-200 dark:bg-[#020817] h-1.5 rounded-full overflow-hidden mt-1">
                  <div
                    className={`h-full rounded-full ${isDom ? 'bg-[#0EA5E9] dark:bg-amber-400' : 'bg-slate-400'}`}
                    style={{ width: `${Math.min(100, band.probPercent)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Top 6 Scores Probables */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-black text-slate-700 dark:text-sky-100 uppercase">
          <span className="flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-[#0EA5E9] dark:text-amber-300" />
            Top 6 des Scores les Plus Probables
          </span>
          <span className="text-[10px] text-slate-400 font-semibold">Triés par probabilité</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {fullScoreMatrix.slice(0, 6).map((item, idx) => {
            const isTop = idx === 0;
            return (
              <div
                key={item.score}
                onClick={() => onSelectScore?.(item.score)}
                className={`p-2.5 rounded-xl border transition cursor-pointer ${
                  isTop
                    ? 'bg-sky-50/90 dark:bg-[#0B204A]/70 border-[#0EA5E9]/60 dark:border-amber-400/60 shadow-2xs'
                    : 'bg-white dark:bg-[#081736] border-slate-200 dark:border-blue-800/60 hover:border-amber-400/50'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${
                        isTop
                          ? 'bg-[#0EA5E9] text-white'
                          : 'bg-slate-200 dark:bg-[#0B204A] text-slate-700 dark:text-sky-200'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <span className="font-mono text-base font-black text-slate-900 dark:text-white tabular-nums">
                      {item.score}
                    </span>
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                        item.outcome === '1'
                          ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                          : item.outcome === '2'
                          ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}
                    >
                      {item.outcome === '1' ? 'Dom.' : item.outcome === '2' ? 'Ext.' : 'Nul'}
                    </span>
                  </div>

                  <div className="text-right">
                    <span className="text-xs font-mono font-black text-[#0284C7] dark:text-amber-300 block tabular-nums">
                      {item.probPercent}%
                    </span>
                    <span className="text-[9px] text-slate-400 font-mono">
                      Cote ~{item.odd}
                    </span>
                  </div>
                </div>

                <div className="w-full bg-slate-200 dark:bg-[#020817] h-1.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isTop ? 'bg-[#0EA5E9]' : 'bg-amber-400'
                    }`}
                    style={{ width: `${Math.min(100, item.probPercent * 6.5)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Pack Couverture Groupée (Top 3 & Top 5) */}
      <div className="p-3.5 bg-gradient-to-r from-sky-50 to-amber-50/70 dark:from-[#081736] dark:to-[#0B204A] rounded-xl border border-amber-400/40 space-y-2.5">
        <div className="flex items-center justify-between text-xs flex-wrap gap-2">
          <span className="font-black text-[#0284C7] dark:text-amber-300 uppercase flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-[#0EA5E9] dark:text-amber-400" />
            Couverture Multi-Scores (Analyse 8×8)
          </span>
          <span className="font-mono font-black text-[11px] px-2 py-0.5 rounded-full bg-[#0B204A] text-amber-200 border border-amber-300/30">
            Top 3 : {multiScoreCluster.prob3}% · Top 5 : {multiScoreCluster.prob5}%
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="p-2.5 rounded-lg bg-white/90 dark:bg-[#040E24] border border-amber-400/30 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="text-slate-600 dark:text-sky-200">Pack 3 Scores ({multiScoreCluster.prob3}%)</span>
              <span className="font-mono text-[#0284C7] dark:text-amber-300">~{multiScoreCluster.odd3}</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {multiScoreCluster.top3Scores.map((sc) => (
                <span
                  key={sc}
                  className="px-2 py-0.5 rounded bg-sky-50 dark:bg-[#081736] border border-sky-200 dark:border-blue-800 font-mono font-black text-[11px] text-[#0284C7] dark:text-amber-300"
                >
                  {sc}
                </span>
              ))}
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-white/90 dark:bg-[#040E24] border border-sky-300/40 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="text-slate-600 dark:text-sky-200">Pack Élargi 5 Scores ({multiScoreCluster.prob5}%)</span>
              <span className="font-mono text-[#0284C7] dark:text-sky-300">~{multiScoreCluster.odd5}</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {multiScoreCluster.top5Scores.map((sc) => (
                <span
                  key={sc}
                  className="px-2 py-0.5 rounded bg-slate-50 dark:bg-[#081736] border border-slate-200 dark:border-blue-800 font-mono font-bold text-[10px] text-slate-800 dark:text-sky-100"
                >
                  {sc}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Matrice Complète : Heatmap 5×5 OU Liste Filtrée */}
      <div className="space-y-2.5 pt-1">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-purple-500" />
            Matrice des Probabilités (0 à 4 buts)
          </span>

          <div className="flex items-center gap-1 text-[10px] font-bold">
            <button
              type="button"
              onClick={() => setMatrixView('heatmap')}
              className={`px-2 py-1 rounded-md flex items-center gap-1 transition ${
                matrixView === 'heatmap'
                  ? 'bg-[#0EA5E9] text-white'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Grid3x3 className="w-3 h-3" />
              <span>Grille 5×5</span>
            </button>
            <button
              type="button"
              onClick={() => setMatrixView('list')}
              className={`px-2 py-1 rounded-md flex items-center gap-1 transition ${
                matrixView === 'list'
                  ? 'bg-[#0EA5E9] text-white'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <ListFilter className="w-3 h-3" />
              <span>Filtre 1/X/2</span>
            </button>
          </div>
        </div>

        {matrixView === 'heatmap' ? (
          <div className="overflow-x-auto">
            <div className="min-w-[300px] bg-white dark:bg-[#040E24] rounded-xl p-2.5 border border-slate-200 dark:border-blue-900/60">
              <div className="grid grid-cols-6 gap-1 text-center text-[10px] font-mono">
                <div className="p-1 font-sans font-black text-slate-400 text-[9px] flex items-center justify-center">
                  {team1.slice(0, 3).toUpperCase()}\{team2.slice(0, 3).toUpperCase()}
                </div>
                {[0, 1, 2, 3, 4].map((awayG) => (
                  <div key={`h-${awayG}`} className="p-1 font-black text-indigo-600 dark:text-indigo-300">
                    {awayG}
                  </div>
                ))}

                {[0, 1, 2, 3, 4].map((homeG) => (
                  <React.Fragment key={`r-${homeG}`}>
                    <div className="p-1 font-black text-sky-700 dark:text-sky-300 flex items-center justify-center">
                      {homeG}
                    </div>
                    {[0, 1, 2, 3, 4].map((awayG) => {
                      const cell = computedDetails.matrix5x5.find(
                        (c) => c.s1 === homeG && c.s2 === awayG
                      );
                      const prob = cell?.probPercent ?? 0;
                      const intensity = Math.min(1, prob / maxHeatmapProb);
                      const isTop = cell?.score === topExactScore.score;
                      const bgClass = isTop
                        ? 'bg-[#0EA5E9] text-white border-amber-300 ring-1 ring-amber-300'
                        : intensity >= 0.72
                        ? 'bg-sky-500/80 text-white border-sky-400'
                        : intensity >= 0.45
                        ? 'bg-sky-500/35 text-slate-900 dark:text-white border-sky-400/50'
                        : intensity >= 0.2
                        ? 'bg-sky-500/15 text-slate-800 dark:text-sky-100 border-slate-200 dark:border-blue-900/50'
                        : 'bg-slate-50 dark:bg-[#061329] text-slate-400 border-slate-100 dark:border-blue-950';

                      return (
                        <button
                          key={`${homeG}-${awayG}`}
                          type="button"
                          onClick={() => cell && onSelectScore?.(cell.score)}
                          className={`p-1.5 rounded-lg border transition hover:scale-105 ${bgClass}`}
                          title={cell ? `${cell.score} : ${cell.probPercent}% (Cote ~${cell.odd})` : ''}
                        >
                          <div className="font-black text-[10px] leading-tight">
                            {homeG}-{awayG}
                          </div>
                          <div className="text-[9px] font-bold opacity-90">
                            {prob.toFixed(1)}%
                          </div>
                        </button>
                      );
                    })}
                  </React.Fragment>
                ))}
              </div>
              <p className="text-[9px] text-slate-400 text-center mt-2">
                Lignes : buts {team1} · Colonnes : buts {team2} · Case encadrée or : Score #1 ({topExactScore.score})
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-1 text-[10px] font-bold flex-wrap">
              {[
                { key: 'ALL' as const, label: 'Tous', active: 'bg-purple-600 text-white' },
                { key: '1' as const, label: `${team1.slice(0, 8)} (1)`, active: 'bg-blue-600 text-white' },
                { key: 'X' as const, label: 'Nuls (X)', active: 'bg-amber-500 text-white' },
                { key: '2' as const, label: `${team2.slice(0, 8)} (2)`, active: 'bg-indigo-600 text-white' },
              ].map((btn) => (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => setFilterOutcome(btn.key)}
                  className={`px-2 py-0.5 rounded-md transition ${
                    filterOutcome === btn.key
                      ? btn.active
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {displayedMatrix.map((item) => (
                <div
                  key={item.score}
                  onClick={() => onSelectScore?.(item.score)}
                  className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                    item.isTop
                      ? 'bg-purple-100 dark:bg-purple-950/70 border-purple-400 dark:border-purple-600 shadow-xs'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-purple-300'
                  }`}
                >
                  <div className="font-mono text-sm font-black text-slate-900 dark:text-white">
                    {item.score}
                  </div>
                  <div className="flex items-center justify-center gap-1.5 text-[10px] mt-0.5">
                    <span className="font-bold text-purple-600 dark:text-purple-400 font-mono">
                      {item.probPercent}%
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500 font-mono">~{item.odd}</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Facteurs de Précision & Méthodologie */}
      <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex items-center justify-between text-slate-700 dark:text-slate-300 font-bold text-xs flex-wrap gap-1">
          <span>Critères de Précision DENJXZ12 IA :</span>
          <span className="font-mono text-purple-600 dark:text-purple-400">
            {team1} {lambda1} xG · {lambda2} xG {team2} (Total {totalXG})
          </span>
        </div>
        <ul className="space-y-0.5 list-disc list-inside text-[10px] leading-relaxed">
          {computedDetails.precisionFactors.map((factor, idx) => (
            <li key={idx}>{factor}</li>
          ))}
        </ul>
      </div>
    </div>
  );
};
