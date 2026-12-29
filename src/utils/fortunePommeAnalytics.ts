export const FORTUNE_POMME_ROWS = 10;
export const FORTUNE_POMME_COLS = 5;

export interface FortunePommeRowRule {
  row: number; // 1 = bottom starting row, 10 = top row
  safeCount: number;
  trapCount: number;
  theoreticalSafeRate: number; // %
  cumulativeSafeRate: number; // %
  multiplierLabel: number;
}

/**
 * Règles théoriques transparentes (10 rangées x 5 pommes rondes).
 * Valeurs mathématiques purement indicatives en mode simulation (aucun argent réel).
 */
export const FORTUNE_POMME_ROW_RULES: FortunePommeRowRule[] = [
  { row: 1, safeCount: 4, trapCount: 1, theoreticalSafeRate: 80.0, cumulativeSafeRate: 80.0, multiplierLabel: 1.23 },
  { row: 2, safeCount: 4, trapCount: 1, theoreticalSafeRate: 80.0, cumulativeSafeRate: 64.0, multiplierLabel: 1.54 },
  { row: 3, safeCount: 4, trapCount: 1, theoreticalSafeRate: 80.0, cumulativeSafeRate: 51.2, multiplierLabel: 1.93 },
  { row: 4, safeCount: 4, trapCount: 1, theoreticalSafeRate: 80.0, cumulativeSafeRate: 40.96, multiplierLabel: 2.41 },
  { row: 5, safeCount: 3, trapCount: 2, theoreticalSafeRate: 60.0, cumulativeSafeRate: 24.58, multiplierLabel: 4.02 },
  { row: 6, safeCount: 3, trapCount: 2, theoreticalSafeRate: 60.0, cumulativeSafeRate: 14.75, multiplierLabel: 6.71 },
  { row: 7, safeCount: 3, trapCount: 2, theoreticalSafeRate: 60.0, cumulativeSafeRate: 8.85, multiplierLabel: 11.18 },
  { row: 8, safeCount: 2, trapCount: 3, theoreticalSafeRate: 40.0, cumulativeSafeRate: 3.54, multiplierLabel: 27.97 },
  { row: 9, safeCount: 2, trapCount: 3, theoreticalSafeRate: 40.0, cumulativeSafeRate: 1.42, multiplierLabel: 69.92 },
  { row: 10, safeCount: 1, trapCount: 4, theoreticalSafeRate: 20.0, cumulativeSafeRate: 0.28, multiplierLabel: 349.6 },
];

export type FortunePommeRoundSource = 'FORTUNE_POMME_SIM' | 'FORTUNE_DES_POMMES_LOG';
export type FortunePommeOutcome = 'CLEARED' | 'SAVED' | 'TRAP';

export interface FortunePommePickRecord {
  row: number;
  col: number;
  safe: boolean;
}

export interface FortunePommeRoundRecord {
  id: string;
  source: FortunePommeRoundSource;
  createdAt: string;
  outcome: FortunePommeOutcome;
  rowsCleared: number;
  totalRows: number;
  reachedMultiplier: number;
  picks: FortunePommePickRecord[];
}

export type FortunePommeReliabilityLevel = 'INSUFFICIENT' | 'LOW' | 'MEDIUM' | 'HIGH';
export type FortunePommeRiskLevel = 'INDETERMINATE' | 'LOW' | 'MODERATE' | 'HIGH';

export interface FortunePommeColumnStat {
  col: number;
  label: string;
  safePicks: number;
  totalPicks: number;
  safeRate: number | null; // %
}

export interface FortunePommeRowStat {
  row: number;
  reachedCount: number;
  survivedCount: number;
  survivalRate: number | null; // %
  theoreticalRate: number; // %
}

export interface FortunePommeAnalysisSnapshot {
  id: string;
  createdAt: string;
  sampleSize: number;
  localSimRounds: number;
  legacyLogRounds: number;
  dataSourceLabel: string;
  reliabilityLevel: FortunePommeReliabilityLevel;
  reliabilityLabel: string;
  reliabilityScore: number | null; // 0..100 or null when insufficient
  reliabilityReason: string;
  riskLevel: FortunePommeRiskLevel;
  riskLabel: string;
  riskReason: string;
  avgRowsCleared: number | null;
  maxRowsCleared: number | null;
  avgMultiplier: number | null;
  safeStopRate: number | null; // % of rounds ended as SAVED or CLEARED
  trapRate: number | null; // % of rounds ended on TRAP
  recentTrendLabel: string;
  recentTrendDirection: 'UP' | 'DOWN' | 'STABLE' | 'UNKNOWN';
  columnStats: FortunePommeColumnStat[];
  rowStats: FortunePommeRowStat[];
  observedSummary: string;
  unknownOutcomeNote: string;
  disclaimer: string;
}

export interface FortunePommeEvolutionPoint {
  index: number;
  label: string;
  rowsCleared: number;
  multiplier: number;
  outcome: FortunePommeOutcome;
  rollingAvgRows: number;
  createdAt: string;
}

export interface FortunePommeSummaryStats {
  totalRounds: number;
  clearedCount: number;
  savedCount: number;
  trapCount: number;
  avgRowsCleared: number | null;
  maxRowsCleared: number | null;
  avgMultiplier: number | null;
  safeStopRate: number | null;
  trapRate: number | null;
  evolution: FortunePommeEvolutionPoint[];
}

export interface FortunePommeStatePayload {
  rounds: FortunePommeRoundRecord[];
  analyses: FortunePommeAnalysisSnapshot[];
  latestAnalysis: FortunePommeAnalysisSnapshot | null;
  summaryStats: FortunePommeSummaryStats;
  autoAnalysisEnabled: boolean;
  sourceCounts: {
    localSimRounds: number;
    legacyLogRounds: number;
  };
  updatedAt: string;
}

function roundTo(val: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

export function getRowRule(row: number): FortunePommeRowRule {
  return (
    FORTUNE_POMME_ROW_RULES.find((r) => r.row === row) || FORTUNE_POMME_ROW_RULES[0]
  );
}

export function computeFortunePommeSummary(
  rounds: FortunePommeRoundRecord[]
): FortunePommeSummaryStats {
  if (!rounds.length) {
    return {
      totalRounds: 0,
      clearedCount: 0,
      savedCount: 0,
      trapCount: 0,
      avgRowsCleared: null,
      maxRowsCleared: null,
      avgMultiplier: null,
      safeStopRate: null,
      trapRate: null,
      evolution: [],
    };
  }

  // Chronological order for chart evolution
  const chronological = [...rounds].sort(
    (a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0)
  );

  let clearedCount = 0;
  let savedCount = 0;
  let trapCount = 0;
  let sumRows = 0;
  let maxRows = 0;
  let sumMult = 0;

  for (const r of chronological) {
    if (r.outcome === 'CLEARED') clearedCount += 1;
    else if (r.outcome === 'SAVED') savedCount += 1;
    else trapCount += 1;
    sumRows += r.rowsCleared;
    if (r.rowsCleared > maxRows) maxRows = r.rowsCleared;
    sumMult += r.reachedMultiplier;
  }

  const total = chronological.length;
  const recentWindow = chronological.slice(-40);
  const evolution: FortunePommeEvolutionPoint[] = recentWindow.map((r, i) => {
    const start = Math.max(0, i - 4);
    const slice = recentWindow.slice(start, i + 1);
    const rollingAvg = slice.reduce((acc, item) => acc + item.rowsCleared, 0) / slice.length;
    return {
      index: i + 1,
      label: `#${total - recentWindow.length + i + 1}`,
      rowsCleared: r.rowsCleared,
      multiplier: roundTo(r.reachedMultiplier, 2),
      outcome: r.outcome,
      rollingAvgRows: roundTo(rollingAvg, 2),
      createdAt: r.createdAt,
    };
  });

  return {
    totalRounds: total,
    clearedCount,
    savedCount,
    trapCount,
    avgRowsCleared: roundTo(sumRows / total, 2),
    maxRowsCleared: maxRows,
    avgMultiplier: roundTo(sumMult / total, 2),
    safeStopRate: roundTo(((clearedCount + savedCount) / total) * 100, 1),
    trapRate: roundTo((trapCount / total) * 100, 1),
    evolution,
  };
}

export function computeFortunePommeAnalysis(
  rounds: FortunePommeRoundRecord[],
  id: string
): FortunePommeAnalysisSnapshot {
  const nowIso = new Date().toISOString();
  const sampleSize = rounds.length;
  const localSimRounds = rounds.filter((r) => r.source === 'FORTUNE_POMME_SIM').length;
  const legacyLogRounds = rounds.filter((r) => r.source === 'FORTUNE_DES_POMMES_LOG').length;

  const dataSourceParts: string[] = [];
  if (localSimRounds > 0) dataSourceParts.push(`${localSimRounds} partie(s) Fortune Pomme`);
  if (legacyLogRounds > 0) dataSourceParts.push(`${legacyLogRounds} partie(s) Fortune des Pommes`);
  const dataSourceLabel =
    dataSourceParts.length > 0
      ? dataSourceParts.join(' · ')
      : 'Aucune partie enregistrée';

  // Column stats (observed picks only — never fabricated)
  const colAgg = Array.from({ length: FORTUNE_POMME_COLS }, (_, idx) => ({
    col: idx,
    label: `Col ${idx + 1}`,
    safePicks: 0,
    totalPicks: 0,
  }));

  const rowAgg = FORTUNE_POMME_ROW_RULES.map((rule) => ({
    row: rule.row,
    reachedCount: 0,
    survivedCount: 0,
    theoreticalRate: rule.theoreticalSafeRate,
  }));

  for (const r of rounds) {
    for (const p of r.picks || []) {
      if (p.col >= 0 && p.col < FORTUNE_POMME_COLS) {
        colAgg[p.col].totalPicks += 1;
        if (p.safe) colAgg[p.col].safePicks += 1;
      }
      if (p.row >= 1 && p.row <= FORTUNE_POMME_ROWS) {
        const ra = rowAgg[p.row - 1];
        ra.reachedCount += 1;
        if (p.safe) ra.survivedCount += 1;
      }
    }
  }

  const columnStats: FortunePommeColumnStat[] = colAgg.map((c) => ({
    ...c,
    safeRate: c.totalPicks > 0 ? roundTo((c.safePicks / c.totalPicks) * 100, 1) : null,
  }));

  const rowStats: FortunePommeRowStat[] = rowAgg.map((ra) => ({
    row: ra.row,
    reachedCount: ra.reachedCount,
    survivedCount: ra.survivedCount,
    survivalRate:
      ra.reachedCount > 0 ? roundTo((ra.survivedCount / ra.reachedCount) * 100, 1) : null,
    theoreticalRate: ra.theoreticalRate,
  }));

  const disclaimer =
    'Analyse statistique exclusivement éducative et simulée (aucun argent réel). Chaque tirage étant indépendant et aléatoire, aucune tendance passée ne garantit le prochain résultat.';
  const unknownOutcomeNote =
    'Positions des pommes piégées sur le prochain tirage : inconnues et aléatoires. Les taux affichés décrivent uniquement le passé observé.';

  if (sampleSize === 0) {
    return {
      id,
      createdAt: nowIso,
      sampleSize: 0,
      localSimRounds: 0,
      legacyLogRounds: 0,
      dataSourceLabel,
      reliabilityLevel: 'INSUFFICIENT',
      reliabilityLabel: 'Données insuffisantes',
      reliabilityScore: null,
      reliabilityReason:
        'Aucune partie simulée enregistrée pour le moment. Lancez au moins 5 parties sur la grille pour obtenir un premier relevé statistique.',
      riskLevel: 'INDETERMINATE',
      riskLabel: 'Indéterminé',
      riskReason:
        'Impossible d’estimer un niveau de risque observé sans historique réel de parties simulées.',
      avgRowsCleared: null,
      maxRowsCleared: null,
      avgMultiplier: null,
      safeStopRate: null,
      trapRate: null,
      recentTrendLabel: 'En attente de données',
      recentTrendDirection: 'UNKNOWN',
      columnStats,
      rowStats,
      observedSummary:
        'Données insuffisantes : aucun résultat disponible à analyser. Aucune valeur fictive n’a été générée.',
      unknownOutcomeNote,
      disclaimer,
    };
  }

  const summary = computeFortunePommeSummary(rounds);

  // Reliability strictly linked to real sample size
  let reliabilityLevel: FortunePommeReliabilityLevel = 'INSUFFICIENT';
  let reliabilityLabel = 'Données insuffisantes';
  let reliabilityScore: number | null = Math.min(24, Math.round((sampleSize / 5) * 20));
  let reliabilityReason = `Échantillon très faible (${sampleSize} partie(s)). Il faut au moins 5 parties pour un aperçu initial et 40 pour une stabilité statistique.`;

  if (sampleSize >= 40) {
    reliabilityLevel = 'HIGH';
    reliabilityLabel = 'Fiabilité élevée';
    reliabilityScore = Math.min(95, 70 + Math.round(Math.min(sampleSize - 40, 100) / 4));
    reliabilityReason = `Échantillon solide de ${sampleSize} parties enregistrées (variance réduite sur les moyennes observées).`;
  } else if (sampleSize >= 15) {
    reliabilityLevel = 'MEDIUM';
    reliabilityLabel = 'Fiabilité moyenne';
    reliabilityScore = 45 + Math.round(((sampleSize - 15) / 25) * 24);
    reliabilityReason = `${sampleSize} parties enregistrées : les fréquences deviennent lisibles mais restent sensibles aux séries courtes.`;
  } else if (sampleSize >= 5) {
    reliabilityLevel = 'LOW';
    reliabilityLabel = 'Fiabilité faible';
    reliabilityScore = 25 + Math.round(((sampleSize - 5) / 10) * 19);
    reliabilityReason = `Seulement ${sampleSize} parties enregistrées : l’écart statistique reste élevé sur les colonnes et rangées.`;
  }

  // Empirical risk derived from trapRate and average depth
  const trapRate = summary.trapRate ?? 0;
  const avgRows = summary.avgRowsCleared ?? 0;

  let riskLevel: FortunePommeRiskLevel = 'INDETERMINATE';
  let riskLabel = 'Indéterminé';
  let riskReason = 'Données insuffisantes (< 5 parties) pour qualifier le niveau de risque observé.';

  if (sampleSize >= 5) {
    if (trapRate >= 65 || avgRows >= 6) {
      riskLevel = 'HIGH';
      riskLabel = 'Risque élevé';
      riskReason = `Taux de piège observé de ${trapRate}% sur ${sampleSize} parties (profondeur moyenne ${avgRows.toFixed(1)} rangée(s)).`;
    } else if (trapRate >= 40 || avgRows >= 3.5) {
      riskLevel = 'MODERATE';
      riskLabel = 'Risque modéré';
      riskReason = `Taux de piège observé de ${trapRate}% sur ${sampleSize} parties (profondeur moyenne ${avgRows.toFixed(1)} rangée(s)).`;
    } else {
      riskLevel = 'LOW';
      riskLabel = 'Risque faible (observé)';
      riskReason = `Arrêts prudents fréquents : taux de piège observé de ${trapRate}% sur ${sampleSize} parties.`;
    }
  }

  // Trend: compare latest half vs previous half when at least 6 rounds exist
  const chronological = [...rounds].sort(
    (a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0)
  );
  let recentTrendLabel = 'Échantillon trop court pour dégager une tendance (< 6 parties)';
  let recentTrendDirection: 'UP' | 'DOWN' | 'STABLE' | 'UNKNOWN' = 'UNKNOWN';

  if (sampleSize >= 6) {
    const windowSize = Math.min(10, Math.floor(sampleSize / 2));
    const recentSlice = chronological.slice(-windowSize);
    const prevSlice = chronological.slice(-windowSize * 2, -windowSize);
    const recentAvg = recentSlice.reduce((s, r) => s + r.rowsCleared, 0) / recentSlice.length;
    const prevAvg = prevSlice.reduce((s, r) => s + r.rowsCleared, 0) / prevSlice.length;
    const delta = roundTo(recentAvg - prevAvg, 2);
    if (delta >= 0.45) {
      recentTrendDirection = 'UP';
      recentTrendLabel = `En hausse récente (+${delta.toFixed(2)} rangée en moyenne sur les ${windowSize} dernières parties)`;
    } else if (delta <= -0.45) {
      recentTrendDirection = 'DOWN';
      recentTrendLabel = `En baisse récente (${delta.toFixed(2)} rangée en moyenne sur les ${windowSize} dernières parties)`;
    } else {
      recentTrendDirection = 'STABLE';
      recentTrendLabel = `Stable (écart de ${delta >= 0 ? '+' : ''}${delta.toFixed(2)} rangée sur les ${windowSize} dernières parties)`;
    }
  }

  const mostSampledCol = [...columnStats]
    .filter((c) => c.totalPicks > 0)
    .sort((a, b) => b.totalPicks - a.totalPicks)[0];

  const observedSummary = mostSampledCol
    ? `Sur ${sampleSize} partie(s) analysée(s), profondeur moyenne de ${avgRows.toFixed(2)} rangée(s), taux de réussite/arrêt sûr de ${summary.safeStopRate ?? 0}% et taux de piège de ${trapRate}%. Colonne la plus testée : ${mostSampledCol.label} (${mostSampledCol.totalPicks} choix, ${mostSampledCol.safeRate ?? 0}% sains).`
    : `Sur ${sampleSize} partie(s) analysée(s), profondeur moyenne de ${avgRows.toFixed(2)} rangée(s), taux de réussite/arrêt sûr de ${summary.safeStopRate ?? 0}% et taux de piège de ${trapRate}%.`;

  return {
    id,
    createdAt: nowIso,
    sampleSize,
    localSimRounds,
    legacyLogRounds,
    dataSourceLabel,
    reliabilityLevel,
    reliabilityLabel,
    reliabilityScore,
    reliabilityReason,
    riskLevel,
    riskLabel,
    riskReason,
    avgRowsCleared: summary.avgRowsCleared,
    maxRowsCleared: summary.maxRowsCleared,
    avgMultiplier: summary.avgMultiplier,
    safeStopRate: summary.safeStopRate,
    trapRate: summary.trapRate,
    recentTrendLabel,
    recentTrendDirection,
    columnStats,
    rowStats,
    observedSummary,
    unknownOutcomeNote,
    disclaimer,
  };
}
