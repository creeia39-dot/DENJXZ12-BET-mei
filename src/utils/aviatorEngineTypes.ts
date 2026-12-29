/**
 * Modèle de données commun, audit qualité et moteur AVIATOR AI ANALYSIS
 * pour le module AVIATOR MULTI-SOURCE ENGINE (DENJXZ12 BET).
 *
 * Exigences strictes :
 * - Aucune clé API requise ni exposée.
 * - Zéro donnée inventée ou simulée comme donnée réelle.
 * - Séparation stricte des tables (jamais de fusion silencieuse entre sources/tables différentes).
 * - Mode exclusivement analytique et éducatif (aucun pari, dépôt ou lien de mise).
 */

export type AviatorSourceId =
  | 'aviatorstats'
  | '1xbet'
  | '888starz'
  | 'authorized_import'
  | 'crash_local_history';

export type AviatorConnectionStatus =
  | 'CONNECTED'
  | 'UNAVAILABLE'
  | 'OFFLINE'
  | 'DEGRADED';

export type AviatorReliabilityLevel =
  | 'HAUTE'
  | 'MOYENNE'
  | 'LIMITÉE'
  | 'NON_VÉRIFIÉE';

export type AviatorProvenance =
  | 'PUBLIC_FEED'
  | 'AUTHORIZED_IMPORT'
  | 'LOCAL_HISTORY';

export type AviatorPeriodKey = '7d' | '30d' | '90d' | 'all';

export interface AviatorRoundRecord {
  id: string;
  sourceId: AviatorSourceId | string;
  tableId: string; // Clé stricte de séparation des tables
  tableLabel: string;
  multiplier: number;
  timestamp: string; // ISO-8601
  roundRef?: string;
  provenance: AviatorProvenance;
  importedAt: string;
}

export interface AviatorAvailabilitySample {
  checkedAt: string;
  ok: boolean;
  latencyMs: number | null;
  httpStatus: number | null;
  reason: string;
}

export interface AviatorSourceDescriptor {
  id: AviatorSourceId | string;
  name: string;
  category: 'PUBLIC_STATS' | 'BOOKMAKER_OFFICIAL' | 'AUTHORIZED_IMPORT' | 'LOCAL_HISTORY';
  description: string;
  officialDomain: string | null;
  requiresPrivateAuth: boolean;
  connectionStatus: AviatorConnectionStatus;
  statusLabel: string; // ex: 'Connectée', 'Accès non disponible', 'Hors ligne'
  lastSyncAt: string | null;
  reliabilityLevel: AviatorReliabilityLevel;
  lastError: string | null;
  recordsCount: number;
  tablesCount: number;
  availabilityHistory: AviatorAvailabilitySample[];
  availabilityRatePercent: number | null;
}

export interface AviatorSyncLogEntry {
  id: string;
  timestamp: string;
  sourceId: string;
  sourceName: string;
  level: 'info' | 'success' | 'warning' | 'error';
  message: string;
  recordsAffected?: number;
  latencyMs?: number | null;
}

export interface AviatorTableSummary {
  tableId: string;
  tableLabel: string;
  sourceId: string;
  sourceName: string;
  provenance: AviatorProvenance;
  recordCount: number;
  mean: number;
  median: number;
  min: number;
  max: number;
  stdDev: number;
  rateAtLeast150: number;
  rateAtLeast200: number;
  rateAtLeast500: number;
  rateAtLeast1000: number;
  earliestAt: string | null;
  latestAt: string | null;
  deletable: boolean;
}

export interface AviatorDataQualityReport {
  tableId: string;
  tableLabel: string;
  sourceName: string;
  checkedAt: string;
  rawCount: number;
  validCount: number;
  duplicatesRemoved: number;
  incoherentRejected: number;
  missingDatesCount: number;
  provenanceVerified: boolean;
  tablesIsolated: boolean;
  unavailableSourcesCount: number;
  unavailableSourcesNames: string[];
  warnings: string[];
  qualityScorePercent: number;
  qualityLabel: 'EXCELLENTE' | 'BONNE' | 'LIMITÉE' | 'INSUFFISANTE';
}

export interface AviatorDistributionBucket {
  key: string;
  label: string;
  min: number;
  max: number | null;
  count: number;
  percent: number;
  color: string;
}

export interface AviatorEvolutionPoint {
  dateKey: string; // YYYY-MM-DD
  label: string;   // DD/MM
  count: number;
  mean: number;
  median: number;
  max: number;
  rateAtLeast200: number;
  rateAtLeast500: number;
}

export interface AviatorPeriodStats {
  period: AviatorPeriodKey;
  label: string;
  count: number;
  mean: number;
  median: number;
  min: number;
  max: number;
  stdDev: number;
  p25: number;
  p75: number;
  p90: number;
  rateBelow150: number;
  rateAtLeast150: number;
  rateAtLeast200: number;
  rateAtLeast300: number;
  rateAtLeast500: number;
  rateAtLeast1000: number;
  distribution: AviatorDistributionBucket[];
  evolution: AviatorEvolutionPoint[];
}

export interface AviatorHistoricalProbability {
  target: number;
  label: string;
  hits: number;
  total: number;
  empiricalPercent: number;
  theoreticalRefPercent: number; // ~97 / target (RTP indicatif 97%)
  deltaPercent: number;
  currentGap: number;
  maxGap: number;
}

export interface AviatorAnomalyItem {
  id: string;
  timestamp: string;
  multiplier: number;
  zScore: number;
  method: 'IQR_EXTREME' | 'Z_SCORE' | 'LOW_STREAK';
  severity: 'MODÉRÉE' | 'FORTE';
  description: string;
}

export interface AviatorPeriodComparisonDelta {
  comparisonLabel: string;
  basePeriod: AviatorPeriodKey;
  comparePeriod: AviatorPeriodKey;
  baseCount: number;
  compareCount: number;
  meanDelta: number | null;
  medianDelta: number | null;
  rate200Delta: number | null;
  rate500Delta: number | null;
  summary: string;
}

export interface AviatorAiAnalysisReport {
  generatedAt: string;
  tableId: string;
  tableLabel: string;
  sourceName: string;
  sampleSize: number;
  engineLabel: string;
  executiveSummary: string;
  periodComparisons: AviatorPeriodComparisonDelta[];
  historicalProbabilities: AviatorHistoricalProbability[];
  variations: {
    coefficientOfVariation: number;
    volatilityLabel: 'FAIBLE' | 'MODÉRÉE' | 'ÉLEVÉE' | 'EXTRÊME' | 'INSUFFISANT';
    lag1Autocorrelation: number | null;
    independenceAssessment: string;
    longestLowStreakUnder150: number;
    longestHighStreakAtLeast200: number;
  };
  anomalies: AviatorAnomalyItem[];
  limitations: string[];
  disclaimer: string;
}

export interface AviatorOverviewPayload {
  generatedAt: string;
  mode: 'ANALYTICAL_EDUCATIONAL_ONLY';
  apiKeyRequired: false;
  summary: {
    availableSourcesCount: number;
    connectedSourcesCount: number;
    unavailableSourcesCount: number;
    offlineSourcesCount: number;
    totalRecordsStored: number;
    totalTables: number;
    lastGlobalSyncAt: string | null;
    overallMean: number | null;
    overallMax: number | null;
  };
  sources: AviatorSourceDescriptor[];
  tables: AviatorTableSummary[];
  recentLogs: AviatorSyncLogEntry[];
  educationalNotice: string;
  aviatorStatsMeta?: {
    available: boolean;
    isStale: boolean;
    lastFetchedAt: string | null;
    totalModeledRounds: number | null;
    daysCovered: number | null;
    sourceUrl: string;
    error: string | null;
  };
}

export interface AviatorTableAnalysisPayload {
  table: AviatorTableSummary;
  quality: AviatorDataQualityReport;
  statsByPeriod: Record<AviatorPeriodKey, AviatorPeriodStats>;
  aiAnalysis: AviatorAiAnalysisReport;
}

// =====================================================================
// TYPES POUR LA SOURCE PUBLIQUE AVIATORSTATS (api/v1/game.json)
// Données agrégées MODÉLISÉES (non observées sur 1xBet)
// =====================================================================

export interface AviatorStatsPeakRecord {
  date: string; // YYYY-MM-DD
  t: number | null; // ms depuis minuit UTC
  timeUtc: string | null; // HH:MM:SS UTC
  m: number; // multiplicateur
}

export interface AviatorStatsBandItem {
  label: string;
  count: number;
  percent: number;
}

export interface AviatorStatsWindow {
  period: AviatorPeriodKey;
  label: string;
  days: number;
  rounds: number;
  big: number;
  bigRatePct: number;
  avgMultiplier: number;
  bands: AviatorStatsBandItem[];
  longestGap: number;
  peakHour: number | null;
  max: AviatorStatsPeakRecord | null;
}

export interface AviatorStatsDailyPoint {
  date: string; // YYYY-MM-DD
  label: string; // DD/MM
  rounds: number;
  big: number;
  bigRatePct: number;
  max: number;
  maxTimeUtc: string | null;
}

export interface AviatorStatsPublicPayload {
  sourceUrl: string;
  fetchedAt: string;
  meta: {
    source: string; // ex: 'simulation'
    isModeled: boolean;
    disclaimer: string;
    license: string;
    modelVersion: string;
    generatedAt: string | null;
  };
  game: {
    slug: string;
    name: string;
    provider: string;
    kind: string;
    theoreticalRtpPct: number;
    maxMultiplier: number;
  };
  bigThreshold: number;
  bandLabels: string[];
  firstDay: string | null;
  lastDay: string | null;
  windows: Record<AviatorPeriodKey, AviatorStatsWindow>;
  records: {
    monthlyBest: AviatorStatsPeakRecord[];
    top: AviatorStatsPeakRecord[];
  };
  daily: AviatorStatsDailyPoint[];
}

export interface AviatorStatsApiResponse {
  success: boolean;
  status: 'CONNECTED' | 'DEGRADED' | 'UNAVAILABLE';
  isStale: boolean;
  cached: boolean;
  sourceUrl: string;
  lastAttemptAt: string;
  lastSuccessfulSyncAt: string | null;
  nextRefreshAt: string | null;
  latencyMs: number | null;
  httpStatus: number | null;
  error: string | null;
  data: AviatorStatsPublicPayload | null;
}

export const AVIATOR_EDUCATIONAL_NOTICE =
  "Mode exclusivement analytique et éducatif : aucun dépôt, aucun pari réel, aucune transaction ni lien de mise. Chaque tour Aviator est indépendant et aléatoire ; aucune analyse ne prédit ni ne garantit le prochain multiplicateur.";

export const AVIATOR_AI_LIMITATIONS = [
  "Chaque tour Aviator repose sur un générateur aléatoire indépendant (système Provably Fair chez les fournisseurs officiels) : le passé ne modifie pas la probabilité du tour suivant.",
  "L'IA décrit uniquement des fréquences, écarts et anomalies historiques observés sur la table sélectionnée ; elle ne connaît jamais le prochain multiplicateur.",
  "Les échantillons de petite taille (moins de 100 à 500 tours) produisent une variance statistique importante qui peut sembler former des tendances illusoires.",
  "Aucune estimation ni probabilité historique présentée ici ne constitue un taux de réussite garanti.",
  "Les tables de différentes plateformes ou sessions ne sont jamais fusionnées afin d'éviter tout biais statistique.",
];

const DISTRIBUTION_DEFS: Array<{
  key: string;
  label: string;
  min: number;
  max: number | null;
  color: string;
}> = [
  { key: '1.00-1.49', label: '1.00–1.49x', min: 1.0, max: 1.5, color: '#64748B' },
  { key: '1.50-1.99', label: '1.50–1.99x', min: 1.5, max: 2.0, color: '#38BDF8' },
  { key: '2.00-2.99', label: '2.00–2.99x', min: 2.0, max: 3.0, color: '#0EA5E9' },
  { key: '3.00-4.99', label: '3.00–4.99x', min: 3.0, max: 5.0, color: '#8B5CF6' },
  { key: '5.00-9.99', label: '5.00–9.99x', min: 5.0, max: 10.0, color: '#C084FC' },
  { key: '10+', label: '≥10.00x', min: 10.0, max: null, color: '#FACC15' },
];

const PROBABILITY_TARGETS = [1.2, 1.5, 2.0, 3.0, 5.0, 10.0] as const;

function r2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function r1(n: number): number {
  return Math.round((n + Number.EPSILON) * 10) / 10;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

/**
 * Nettoie et audite les enregistrements d'UNE SEULE table avant analyse.
 * - Rejette les multiplicateurs incohérents (< 1.00, > 100000, non finis)
 * - Vérifie les dates ISO (signale les dates manquantes ou futures)
 * - Élimine les doublons exacts
 */
export function auditAndCleanTableRecords(
  records: AviatorRoundRecord[],
  tableId: string,
  tableLabel: string,
  sourceName: string,
  unavailableSources: AviatorSourceDescriptor[]
): { cleaned: AviatorRoundRecord[]; quality: AviatorDataQualityReport } {
  const checkedAt = new Date().toISOString();
  const maxFutureMs = Date.now() + 5 * 60 * 1000;
  const warnings: string[] = [];

  // Sécurité stricte : ne garder que la table demandée
  const tableOnly = records.filter((r) => r.tableId === tableId);
  const foreignSkipped = records.length - tableOnly.length;
  if (foreignSkipped > 0) {
    warnings.push(`${foreignSkipped} enregistrement(s) d'une autre table exclu(s) pour préserver l'intégrité.`);
  }

  let incoherentRejected = 0;
  let missingDatesCount = 0;
  let duplicatesRemoved = 0;
  const seenKeys = new Set<string>();
  const cleaned: AviatorRoundRecord[] = [];

  for (const rec of tableOnly) {
    const val = Number(rec.multiplier);
    if (!Number.isFinite(val) || val < 1.0 || val > 100000) {
      incoherentRejected += 1;
      continue;
    }

    const parsedDate = rec.timestamp ? new Date(rec.timestamp) : null;
    const hasValidDate = parsedDate !== null && !Number.isNaN(parsedDate.getTime());
    if (!hasValidDate) {
      missingDatesCount += 1;
      incoherentRejected += 1;
      continue;
    }
    if (parsedDate.getTime() > maxFutureMs) {
      incoherentRejected += 1;
      continue;
    }

    // Déduplication par clé métier (source + table + roundRef ou timestamp à la seconde + multiplicateur)
    const roundedMult = r2(val);
    const dedupKey = rec.roundRef
      ? `${rec.sourceId}|${rec.tableId}|ref:${rec.roundRef.trim()}`
      : `${rec.sourceId}|${rec.tableId}|ts:${Math.floor(parsedDate.getTime() / 1000)}|m:${roundedMult}`;

    if (seenKeys.has(dedupKey)) {
      duplicatesRemoved += 1;
      continue;
    }
    seenKeys.add(dedupKey);

    cleaned.push({
      ...rec,
      multiplier: roundedMult,
      timestamp: parsedDate.toISOString(),
    });
  }

  // Tri chronologique croissant pour les calculs temporels
  cleaned.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  if (duplicatesRemoved > 0) {
    warnings.push(`${duplicatesRemoved} doublon(s) détecté(s) et retiré(s) avant l'analyse.`);
  }
  if (incoherentRejected > 0) {
    warnings.push(`${incoherentRejected} valeur(s) incohérente(s) ou date invalide écartée(s).`);
  }
  if (cleaned.length > 0 && cleaned.length < 30) {
    warnings.push(`Échantillon limité (${cleaned.length} tours) : les écarts statistiques peuvent être fortement influencés par quelques valeurs.`);
  }
  if (unavailableSources.length > 0) {
    warnings.push(
      `${unavailableSources.length} source(s) externe(s) marquée(s) « Accès non disponible » (aucune clé API requise).`
    );
  }

  let qualityScore = 100;
  if (tableOnly.length === 0 || cleaned.length === 0) {
    qualityScore = 0;
  } else {
    const rejectRatio = incoherentRejected / tableOnly.length;
    const dupRatio = duplicatesRemoved / tableOnly.length;
    qualityScore -= Math.round(rejectRatio * 45);
    qualityScore -= Math.round(dupRatio * 20);
    if (cleaned.length < 10) qualityScore -= 25;
    else if (cleaned.length < 30) qualityScore -= 12;
    else if (cleaned.length < 100) qualityScore -= 5;
  }
  qualityScore = Math.max(0, Math.min(100, qualityScore));

  let qualityLabel: AviatorDataQualityReport['qualityLabel'] = 'INSUFFISANTE';
  if (cleaned.length === 0) qualityLabel = 'INSUFFISANTE';
  else if (qualityScore >= 85) qualityLabel = 'EXCELLENTE';
  else if (qualityScore >= 65) qualityLabel = 'BONNE';
  else if (qualityScore >= 40) qualityLabel = 'LIMITÉE';

  return {
    cleaned,
    quality: {
      tableId,
      tableLabel,
      sourceName,
      checkedAt,
      rawCount: tableOnly.length,
      validCount: cleaned.length,
      duplicatesRemoved,
      incoherentRejected,
      missingDatesCount,
      provenanceVerified: cleaned.every((r) => Boolean(r.sourceId && r.provenance)),
      tablesIsolated: true,
      unavailableSourcesCount: unavailableSources.length,
      unavailableSourcesNames: unavailableSources.map((s) => s.name),
      warnings,
      qualityScorePercent: qualityScore,
      qualityLabel,
    },
  };
}

export function filterRecordsByPeriod(
  chronological: AviatorRoundRecord[],
  period: AviatorPeriodKey,
  nowMs: number = Date.now()
): AviatorRoundRecord[] {
  if (period === 'all') return chronological;
  const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
  const cutoff = nowMs - days * 24 * 60 * 60 * 1000;
  return chronological.filter((r) => new Date(r.timestamp).getTime() >= cutoff);
}

const PERIOD_LABELS: Record<AviatorPeriodKey, string> = {
  '7d': '7 derniers jours',
  '30d': '30 derniers jours',
  '90d': '90 derniers jours',
  all: 'Tout l’historique',
};

export function computeAviatorPeriodStats(
  chronological: AviatorRoundRecord[],
  period: AviatorPeriodKey
): AviatorPeriodStats {
  const subset = filterRecordsByPeriod(chronological, period);
  const count = subset.length;

  if (count === 0) {
    return {
      period,
      label: PERIOD_LABELS[period],
      count: 0,
      mean: 0,
      median: 0,
      min: 0,
      max: 0,
      stdDev: 0,
      p25: 0,
      p75: 0,
      p90: 0,
      rateBelow150: 0,
      rateAtLeast150: 0,
      rateAtLeast200: 0,
      rateAtLeast300: 0,
      rateAtLeast500: 0,
      rateAtLeast1000: 0,
      distribution: DISTRIBUTION_DEFS.map((d) => ({
        key: d.key,
        label: d.label,
        min: d.min,
        max: d.max,
        count: 0,
        percent: 0,
        color: d.color,
      })),
      evolution: [],
    };
  }

  const values = subset.map((r) => r.multiplier);
  const sorted = [...values].sort((a, b) => a - b);
  const sum = values.reduce((a, b) => a + b, 0);
  const mean = sum / count;
  const variance = values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / count;
  const stdDev = Math.sqrt(variance);

  const countWhere = (fn: (v: number) => boolean) => values.filter(fn).length;

  const distribution: AviatorDistributionBucket[] = DISTRIBUTION_DEFS.map((def) => {
    const c = values.filter((v) =>
      def.max === null ? v >= def.min : v >= def.min && v < def.max
    ).length;
    return {
      key: def.key,
      label: def.label,
      min: def.min,
      max: def.max,
      count: c,
      percent: r1((c / count) * 100),
      color: def.color,
    };
  });

  // Regroupement par jour (YYYY-MM-DD) pour les graphiques d'évolution
  const dayMap = new Map<string, number[]>();
  for (const rec of subset) {
    const dateKey = rec.timestamp.slice(0, 10);
    const list = dayMap.get(dateKey) || [];
    list.push(rec.multiplier);
    dayMap.set(dateKey, list);
  }

  const evolution: AviatorEvolutionPoint[] = Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-90)
    .map(([dateKey, dayVals]) => {
      const s = [...dayVals].sort((a, b) => a - b);
      const dayMean = dayVals.reduce((a, b) => a + b, 0) / dayVals.length;
      const [, mm, dd] = dateKey.split('-');
      return {
        dateKey,
        label: `${dd}/${mm}`,
        count: dayVals.length,
        mean: r2(dayMean),
        median: r2(percentile(s, 0.5)),
        max: r2(s[s.length - 1]),
        rateAtLeast200: r1((dayVals.filter((v) => v >= 2).length / dayVals.length) * 100),
        rateAtLeast500: r1((dayVals.filter((v) => v >= 5).length / dayVals.length) * 100),
      };
    });

  return {
    period,
    label: PERIOD_LABELS[period],
    count,
    mean: r2(mean),
    median: r2(percentile(sorted, 0.5)),
    min: r2(sorted[0]),
    max: r2(sorted[count - 1]),
    stdDev: r2(stdDev),
    p25: r2(percentile(sorted, 0.25)),
    p75: r2(percentile(sorted, 0.75)),
    p90: r2(percentile(sorted, 0.9)),
    rateBelow150: r1((countWhere((v) => v < 1.5) / count) * 100),
    rateAtLeast150: r1((countWhere((v) => v >= 1.5) / count) * 100),
    rateAtLeast200: r1((countWhere((v) => v >= 2.0) / count) * 100),
    rateAtLeast300: r1((countWhere((v) => v >= 3.0) / count) * 100),
    rateAtLeast500: r1((countWhere((v) => v >= 5.0) / count) * 100),
    rateAtLeast1000: r1((countWhere((v) => v >= 10.0) / count) * 100),
    distribution,
    evolution,
  };
}

export function buildTableSummary(
  tableId: string,
  tableLabel: string,
  sourceId: string,
  sourceName: string,
  provenance: AviatorProvenance,
  cleaned: AviatorRoundRecord[],
  deletable: boolean
): AviatorTableSummary {
  const stats = computeAviatorPeriodStats(cleaned, 'all');
  return {
    tableId,
    tableLabel,
    sourceId,
    sourceName,
    provenance,
    recordCount: cleaned.length,
    mean: stats.mean,
    median: stats.median,
    min: stats.min,
    max: stats.max,
    stdDev: stats.stdDev,
    rateAtLeast150: stats.rateAtLeast150,
    rateAtLeast200: stats.rateAtLeast200,
    rateAtLeast500: stats.rateAtLeast500,
    rateAtLeast1000: stats.rateAtLeast1000,
    earliestAt: cleaned.length > 0 ? cleaned[0].timestamp : null,
    latestAt: cleaned.length > 0 ? cleaned[cleaned.length - 1].timestamp : null,
    deletable,
  };
}

function computeLag1Autocorrelation(values: number[]): number | null {
  if (values.length < 10) return null;
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i += 1) {
    const diff = values[i] - mean;
    den += diff * diff;
    if (i > 0) {
      num += (values[i] - mean) * (values[i - 1] - mean);
    }
  }
  if (den === 0) return 0;
  return r2(num / den);
}

/**
 * Moteur déterministe AVIATOR AI ANALYSIS (sans aucune clé API requise).
 */
export function computeAviatorAiAnalysis(
  cleaned: AviatorRoundRecord[],
  table: AviatorTableSummary,
  statsByPeriod: Record<AviatorPeriodKey, AviatorPeriodStats>
): AviatorAiAnalysisReport {
  const generatedAt = new Date().toISOString();
  const n = cleaned.length;
  const values = cleaned.map((r) => r.multiplier);
  const allStats = statsByPeriod.all;

  // 1. Comparaisons inter-périodes (7j vs 30j, 7j vs 90j, 30j vs 90j)
  const buildDelta = (
    basePeriod: AviatorPeriodKey,
    comparePeriod: AviatorPeriodKey,
    comparisonLabel: string
  ): AviatorPeriodComparisonDelta => {
    const b = statsByPeriod[basePeriod];
    const c = statsByPeriod[comparePeriod];
    if (b.count === 0 || c.count === 0) {
      return {
        comparisonLabel,
        basePeriod,
        comparePeriod,
        baseCount: b.count,
        compareCount: c.count,
        meanDelta: null,
        medianDelta: null,
        rate200Delta: null,
        rate500Delta: null,
        summary: 'Données insuffisantes sur l’une des deux périodes pour comparer.',
      };
    }
    const meanDelta = r2(b.mean - c.mean);
    const medianDelta = r2(b.median - c.median);
    const rate200Delta = r1(b.rateAtLeast200 - c.rateAtLeast200);
    const rate500Delta = r1(b.rateAtLeast500 - c.rateAtLeast500);
    const sign = (v: number) => (v > 0 ? `+${v}` : `${v}`);
    const summary =
      Math.abs(rate200Delta) < 3
        ? `Stabilité relative : écart faible sur ≥ x2.00 (${sign(rate200Delta)} pts) entre ${b.label.toLowerCase()} et ${c.label.toLowerCase()}.`
        : rate200Delta > 0
        ? `Période récente légèrement plus haute : +${rate200Delta} pts de tours ≥ x2.00 (${b.rateAtLeast200}% vs ${c.rateAtLeast200}%).`
        : `Période récente légèrement plus basse : ${rate200Delta} pts de tours ≥ x2.00 (${b.rateAtLeast200}% vs ${c.rateAtLeast200}%).`;
    return {
      comparisonLabel,
      basePeriod,
      comparePeriod,
      baseCount: b.count,
      compareCount: c.count,
      meanDelta,
      medianDelta,
      rate200Delta,
      rate500Delta,
      summary,
    };
  };

  const periodComparisons: AviatorPeriodComparisonDelta[] = [
    buildDelta('7d', '30d', '7 jours vs 30 jours'),
    buildDelta('7d', '90d', '7 jours vs 90 jours'),
    buildDelta('30d', '90d', '30 jours vs 90 jours'),
  ];

  // 2. Probabilités historiques observées vs référence théorique
  const historicalProbabilities: AviatorHistoricalProbability[] = PROBABILITY_TARGETS.map((target) => {
    let hits = 0;
    let runningGap = 0;
    let maxGap = 0;
    for (const v of values) {
      if (v >= target) {
        hits += 1;
        runningGap = 0;
      } else {
        runningGap += 1;
        if (runningGap > maxGap) maxGap = runningGap;
      }
    }
    const empiricalPercent = n > 0 ? r1((hits / n) * 100) : 0;
    const theoreticalRefPercent = r1(97 / target);
    return {
      target,
      label: `x${target.toFixed(2)}`,
      hits,
      total: n,
      empiricalPercent,
      theoreticalRefPercent,
      deltaPercent: r1(empiricalPercent - theoreticalRefPercent),
      currentGap: runningGap,
      maxGap,
    };
  });

  // 3. Variations, séries et autocorrélation (test d'indépendance lag-1)
  const cv = allStats.mean > 0 ? r2(allStats.stdDev / allStats.mean) : 0;
  let volatilityLabel: AviatorAiAnalysisReport['variations']['volatilityLabel'] = 'INSUFFISANT';
  if (n >= 5) {
    if (allStats.stdDev < 0.85) volatilityLabel = 'FAIBLE';
    else if (allStats.stdDev < 2.2) volatilityLabel = 'MODÉRÉE';
    else if (allStats.stdDev < 6.0) volatilityLabel = 'ÉLEVÉE';
    else volatilityLabel = 'EXTRÊME';
  }

  let longestLow = 0;
  let runLow = 0;
  let longestHigh = 0;
  let runHigh = 0;
  for (const v of values) {
    if (v < 1.5) {
      runLow += 1;
      if (runLow > longestLow) longestLow = runLow;
    } else {
      runLow = 0;
    }
    if (v >= 2.0) {
      runHigh += 1;
      if (runHigh > longestHigh) longestHigh = runHigh;
    } else {
      runHigh = 0;
    }
  }

  const lag1 = computeLag1Autocorrelation(values);
  let independenceAssessment =
    'Échantillon insuffisant (au moins 10 tours requis) pour mesurer l’autocorrélation entre tours consécutifs.';
  if (lag1 !== null) {
    const absLag = Math.abs(lag1);
    if (absLag < 0.15) {
      independenceAssessment = `Autocorrélation lag-1 très faible (${lag1}) : compatible avec des tirages indépendants (le tour précédent ne prédit pas le suivant).`;
    } else if (absLag < 0.3) {
      independenceAssessment = `Autocorrélation lag-1 modérée (${lag1}) : généralement due à la taille limitée de l’échantillon plutôt qu’à une régularité exploitable.`;
    } else {
      independenceAssessment = `Autocorrélation lag-1 élevée (${lag1}) : à interpréter avec grande prudence sur un petit échantillon ou en présence de valeurs extrêmes.`;
    }
  }

  // 4. Détection statistique d'anomalies (IQR extrême & Z-score sur log(multiplier))
  const anomalies: AviatorAnomalyItem[] = [];
  if (n >= 8) {
    // Travail sur échelle logarithmique (naturelle pour la loi de Pareto d'Aviator)
    const logs = values.map((v) => Math.log(Math.max(1, v)));
    const logMean = logs.reduce((a, b) => a + b, 0) / n;
    const logVar = logs.reduce((acc, x) => acc + Math.pow(x - logMean, 2), 0) / n;
    const logStd = Math.sqrt(logVar);
    const iqr = Math.max(0.1, allStats.p75 - allStats.p25);
    const upperFence = allStats.p75 + 2.5 * iqr;

    cleaned.forEach((rec, idx) => {
      const z = logStd > 0 ? (logs[idx] - logMean) / logStd : 0;
      if (z >= 2.5 || rec.multiplier >= Math.max(10, upperFence)) {
        const isExtreme = z >= 3.2 || rec.multiplier >= 25;
        anomalies.push({
          id: rec.id,
          timestamp: rec.timestamp,
          multiplier: rec.multiplier,
          zScore: r2(z),
          method: z >= 2.5 ? 'Z_SCORE' : 'IQR_EXTREME',
          severity: isExtreme ? 'FORTE' : 'MODÉRÉE',
          description: `Multiplicateur inhabituellement élevé (x${rec.multiplier.toFixed(2)}, z-score log = +${r2(z)}) par rapport à la médiane x${allStats.median.toFixed(2)}.`,
        });
      }
    });

    // Détection d'une longue série consécutive sous x1.50
    let streak = 0;
    cleaned.forEach((rec) => {
      if (rec.multiplier < 1.5) {
        streak += 1;
        if (streak === 6 || streak === 9 || streak === 12) {
          anomalies.push({
            id: `streak_${rec.id}`,
            timestamp: rec.timestamp,
            multiplier: rec.multiplier,
            zScore: r2(-streak * 0.45),
            method: 'LOW_STREAK',
            severity: streak >= 9 ? 'FORTE' : 'MODÉRÉE',
            description: `Série de ${streak} tours consécutifs strictement inférieurs à x1.50 détectée dans l’historique.`,
          });
        }
      } else {
        streak = 0;
      }
    });
  }

  anomalies.sort((a, b) => Math.abs(b.zScore) - Math.abs(a.zScore));

  const executiveSummary =
    n === 0
      ? 'Aucune donnée disponible sur cette table pour produire une analyse IA.'
      : `Analyse descriptive de « ${table.tableLabel} » (${n} tour${n > 1 ? 's' : ''} vérifié${n > 1 ? 's' : ''}) : moyenne x${allStats.mean.toFixed(2)}, médiane x${allStats.median.toFixed(2)}, maximum x${allStats.max.toFixed(2)}. ` +
        `Fréquence observée ≥ x2.00 : ${allStats.rateAtLeast200}% (volatilité ${volatilityLabel.toLowerCase()}). ` +
        `${anomalies.length} anomalie${anomalies.length > 1 ? 's' : ''} statistique${anomalies.length > 1 ? 's' : ''} relevée${anomalies.length > 1 ? 's' : ''}. Ce bilan reste purement historique et ne prédit aucun tour futur.`;

  return {
    generatedAt,
    tableId: table.tableId,
    tableLabel: table.tableLabel,
    sourceName: table.sourceName,
    sampleSize: n,
    engineLabel: 'AVIATOR AI ANALYSIS · Moteur statistique local (sans clé API)',
    executiveSummary,
    periodComparisons,
    historicalProbabilities,
    variations: {
      coefficientOfVariation: cv,
      volatilityLabel,
      lag1Autocorrelation: lag1,
      independenceAssessment,
      longestLowStreakUnder150: longestLow,
      longestHighStreakAtLeast200: longestHigh,
    },
    anomalies: anomalies.slice(0, 15),
    limitations: AVIATOR_AI_LIMITATIONS,
    disclaimer: AVIATOR_EDUCATIONAL_NOTICE,
  };
}
