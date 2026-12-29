/**
 * Moteur statistique pur pour le module PRONOSTICS CRASH (DENJXZ12 BET).
 * Toutes les analyses reposent exclusivement sur les multiplicateurs réels saisis
 * par l'utilisateur. Aucun résultat n'est inventé et chaque tour Crash reste aléatoire.
 */

export const CRASH_TARGETS = [1.5, 2.0, 3.0, 5.0] as const;
export type CrashTargetValue = (typeof CRASH_TARGETS)[number];

export interface CrashMultiplierEntry {
  id: string;
  value: number;
  createdAt: string;
  note?: string;
}

export interface CrashTargetStats {
  target: CrashTargetValue;
  label: string;
  hits: number;
  total: number;
  frequencyPercent: number;
  theoreticalRefPercent: number;
  deltaPercent: number;
  currentGap: number;
  averageGap: number;
  maxGap: number;
  maxHitStreak: number;
  status: 'AU_DESSUS' | 'EN_DESSOUS' | 'PROCHE_REF' | 'INSUFFISANT';
}

export interface CrashDistributionBucket {
  key: string;
  label: string;
  min: number;
  max: number | null;
  count: number;
  percent: number;
  color: string;
}

export interface CrashSeriesPoint {
  index: number;
  id: string;
  value: number;
  movingAvg5: number;
  movingAvg10: number;
  timeLabel: string;
  isHigh: boolean;
}

export interface CrashStatsSummary {
  count: number;
  mean: number;
  median: number;
  min: number;
  max: number;
  stdDev: number;
  movingAvg5: number;
  movingAvg10: number;
  movingAvg20: number;
  rateBelow150: number;
  rateAtLeast200: number;
  rateAtLeast500: number;
  rateAtLeast1000: number;
  recentWindowSize: number;
  recentMean: number;
  recentRate200: number;
  trend: 'HAUSSE' | 'BAISSE' | 'STABLE' | 'INSUFFISANT';
  trendDetail: string;
  volatility: 'FAIBLE' | 'MODÉRÉE' | 'ÉLEVÉE' | 'EXTRÊME' | 'INSUFFISANT';
  historicalIndicatorScore: number; // 0..100 : indice de fréquence historique observée (>= x2.00)
  historicalIndicatorLabel: string;
  targets: CrashTargetStats[];
  distribution: CrashDistributionBucket[];
  series: CrashSeriesPoint[];
}

export interface CrashAnalysisReport {
  id: string;
  createdAt: string;
  sampleSize: number;
  mean: number;
  median: number;
  max: number;
  trend: CrashStatsSummary['trend'];
  volatility: CrashStatsSummary['volatility'];
  historicalIndicatorScore: number;
  focusTarget: CrashTargetValue;
  focusFrequencyPercent: number;
  summaryText: string;
  observations: string[];
  targetSnapshots: Array<{
    target: CrashTargetValue;
    label: string;
    frequencyPercent: number;
    currentGap: number;
    averageGap: number;
    status: CrashTargetStats['status'];
  }>;
  disclaimer: string;
}

export interface CrashStatePayload {
  entries: CrashMultiplierEntry[];
  stats: CrashStatsSummary;
  reports: CrashAnalysisReport[];
  updatedAt: string;
}

export const CRASH_DISCLAIMER =
  "Avertissement : ces analyses décrivent uniquement l'historique saisi. Chaque tour Crash est indépendant et aléatoire ; aucun indicateur ne garantit le prochain multiplicateur.";

const DISTRIBUTION_DEFS: Array<{
  key: string;
  label: string;
  min: number;
  max: number | null;
  color: string;
}> = [
  { key: '1.00-1.49', label: '1.00–1.49x', min: 1.0, max: 1.5, color: '#64748B' },
  { key: '1.50-1.99', label: '1.50–1.99x', min: 1.5, max: 2.0, color: '#8B5CF6' },
  { key: '2.00-2.99', label: '2.00–2.99x', min: 2.0, max: 3.0, color: '#A855F7' },
  { key: '3.00-4.99', label: '3.00–4.99x', min: 3.0, max: 5.0, color: '#C084FC' },
  { key: '5.00-9.99', label: '5.00–9.99x', min: 5.0, max: 10.0, color: '#E879F9' },
  { key: '10+', label: '≥10.00x', min: 10.0, max: null, color: '#FACC15' },
];

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round1(n: number): number {
  return Math.round((n + Number.EPSILON) * 10) / 10;
}

/**
 * Parse un ou plusieurs multiplicateurs saisis par l'utilisateur (virgule, point-virgule,
 * espace ou retour à la ligne, avec ou sans préfixe/suffixe "x").
 */
export function parseCrashMultiplierInput(raw: string): {
  values: number[];
  invalidTokens: string[];
} {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return { values: [], invalidTokens: [] };

  // Si l'utilisateur saisit une seule valeur avec virgule décimale (ex: "2,45"), la conserver intacte
  const singleDecimalComma = /^\s*[xX×]?\s*(\d+,\d+)\s*[xX×]?\s*$/.exec(cleaned);
  const tokens = singleDecimalComma
    ? [singleDecimalComma[1]]
    : cleaned
        .split(/[\s;|/\n]+|,(?!\d{1,2}(?:\D|$))/)
        .map((t) => t.trim())
        .filter(Boolean);

  // Traite aussi "1.50, 2.30, 4.10" (virgule suivie d'un espace déjà coupée, ou sans espace entre décimaux)
  const expandedTokens: string[] = [];
  for (const tok of tokens) {
    if (tok.includes('.') && tok.includes(',')) {
      expandedTokens.push(...tok.split(',').map((s) => s.trim()).filter(Boolean));
    } else if (/^\d+(,\d+){2,}$/.test(tok)) {
      expandedTokens.push(...tok.split(',').map((s) => s.trim()).filter(Boolean));
    } else {
      expandedTokens.push(tok);
    }
  }

  const values: number[] = [];
  const invalidTokens: string[] = [];

  for (const token of expandedTokens) {
    const stripped = token.replace(/^[xX×]+|[xX×]+$/g, '').replace(',', '.').trim();
    if (!stripped) continue;
    if (!/^\d+(?:\.\d+)?$/.test(stripped)) {
      invalidTokens.push(token);
      continue;
    }
    const num = Number(stripped);
    if (!Number.isFinite(num) || num < 1.0 || num > 10000) {
      invalidTokens.push(token);
      continue;
    }
    values.push(round2(num));
  }

  return { values, invalidTokens };
}

function formatShortTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

/**
 * Calcule les statistiques complètes à partir de l'historique réel.
 * entries doit être trié du plus RÉCENT au plus ANCIEN ou dans n'importe quel ordre :
 * la fonction trie en interne par createdAt croissant pour les séries temporelles.
 */
export function computeCrashStats(entries: CrashMultiplierEntry[]): CrashStatsSummary {
  const chronological = [...entries].sort((a, b) => {
    const ta = new Date(a.createdAt).getTime() || 0;
    const tb = new Date(b.createdAt).getTime() || 0;
    return ta - tb;
  });

  const count = chronological.length;

  if (count === 0) {
    return {
      count: 0,
      mean: 0,
      median: 0,
      min: 0,
      max: 0,
      stdDev: 0,
      movingAvg5: 0,
      movingAvg10: 0,
      movingAvg20: 0,
      rateBelow150: 0,
      rateAtLeast200: 0,
      rateAtLeast500: 0,
      rateAtLeast1000: 0,
      recentWindowSize: 0,
      recentMean: 0,
      recentRate200: 0,
      trend: 'INSUFFISANT',
      trendDetail: 'Ajoutez au moins 5 multiplicateurs pour dégager une tendance historique.',
      volatility: 'INSUFFISANT',
      historicalIndicatorScore: 0,
      historicalIndicatorLabel: 'Aucune donnée',
      targets: CRASH_TARGETS.map((target) => ({
        target,
        label: `x${target.toFixed(2)}`,
        hits: 0,
        total: 0,
        frequencyPercent: 0,
        theoreticalRefPercent: round1(97 / target),
        deltaPercent: 0,
        currentGap: 0,
        averageGap: 0,
        maxGap: 0,
        maxHitStreak: 0,
        status: 'INSUFFISANT',
      })),
      distribution: DISTRIBUTION_DEFS.map((d) => ({
        key: d.key,
        label: d.label,
        min: d.min,
        max: d.max,
        count: 0,
        percent: 0,
        color: d.color,
      })),
      series: [],
    };
  }

  const values = chronological.map((e) => e.value);
  const sum = values.reduce((acc, v) => acc + v, 0);
  const mean = sum / count;

  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(count / 2);
  const median = count % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const min = sorted[0];
  const max = sorted[count - 1];

  const variance = values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / count;
  const stdDev = Math.sqrt(variance);

  const avgLast = (n: number) => {
    const slice = values.slice(-n);
    return slice.reduce((acc, v) => acc + v, 0) / slice.length;
  };
  const movingAvg5 = avgLast(5);
  const movingAvg10 = avgLast(10);
  const movingAvg20 = avgLast(20);

  const rateBelow150 = (values.filter((v) => v < 1.5).length / count) * 100;
  const rateAtLeast200 = (values.filter((v) => v >= 2.0).length / count) * 100;
  const rateAtLeast500 = (values.filter((v) => v >= 5.0).length / count) * 100;
  const rateAtLeast1000 = (values.filter((v) => v >= 10.0).length / count) * 100;

  // Tendance récente vs moyenne globale
  const recentWindowSize = Math.min(Math.max(5, Math.floor(count * 0.35)), Math.min(10, count));
  const recentSlice = values.slice(-recentWindowSize);
  const recentMean = recentSlice.reduce((acc, v) => acc + v, 0) / recentSlice.length;
  const recentRate200 = (recentSlice.filter((v) => v >= 2.0).length / recentSlice.length) * 100;

  let trend: CrashStatsSummary['trend'] = 'INSUFFISANT';
  let trendDetail = 'Ajoutez au moins 5 multiplicateurs pour calculer la tendance historique.';
  if (count >= 5) {
    // Compare taux >= x2.00 récent et médiane pour limiter l'effet des multiplicateurs extrêmes
    const rateDiff = recentRate200 - rateAtLeast200;
    if (rateDiff >= 8 || (recentMean - mean) / Math.max(mean, 0.01) >= 0.18) {
      trend = 'HAUSSE';
      trendDetail = `Sur les ${recentWindowSize} derniers tours, la fréquence ≥ x2.00 (${round1(recentRate200)}%) est supérieure à la moyenne historique (${round1(rateAtLeast200)}%).`;
    } else if (rateDiff <= -8 || (mean - recentMean) / Math.max(mean, 0.01) >= 0.18) {
      trend = 'BAISSE';
      trendDetail = `Sur les ${recentWindowSize} derniers tours, la fréquence ≥ x2.00 (${round1(recentRate200)}%) est inférieure à la moyenne historique (${round1(rateAtLeast200)}%).`;
    } else {
      trend = 'STABLE';
      trendDetail = `Les ${recentWindowSize} derniers tours restent proches de la moyenne historique (${round1(recentRate200)}% vs ${round1(rateAtLeast200)}% à ≥ x2.00).`;
    }
  }

  // Volatilité
  let volatility: CrashStatsSummary['volatility'] = 'INSUFFISANT';
  if (count >= 3) {
    if (stdDev < 0.85) volatility = 'FAIBLE';
    else if (stdDev < 2.0) volatility = 'MODÉRÉE';
    else if (stdDev < 4.5) volatility = 'ÉLEVÉE';
    else volatility = 'EXTRÊME';
  }

  // Indice de fréquence historique observée (basé uniquement sur >= x2.00 vs référence ~48.5%)
  const historicalIndicatorScore = Math.max(0, Math.min(100, Math.round(rateAtLeast200)));
  let historicalIndicatorLabel = 'Historique faible';
  if (count < 5) {
    historicalIndicatorLabel = 'Échantillon limité';
  } else if (rateAtLeast200 >= 55) {
    historicalIndicatorLabel = 'Fréquence élevée observée';
  } else if (rateAtLeast200 >= 40) {
    historicalIndicatorLabel = 'Fréquence équilibrée';
  } else {
    historicalIndicatorLabel = 'Série basse observée';
  }

  // Statistiques par cible (x1.50, x2.00, x3.00, x5.00)
  const targets: CrashTargetStats[] = CRASH_TARGETS.map((target) => {
    const hitsIndices: number[] = [];
    let currentGap = 0;
    let maxGap = 0;
    let runningGap = 0;
    let maxHitStreak = 0;
    let runningHitStreak = 0;

    values.forEach((v, idx) => {
      if (v >= target) {
        hitsIndices.push(idx);
        runningHitStreak += 1;
        if (runningHitStreak > maxHitStreak) maxHitStreak = runningHitStreak;
        if (runningGap > maxGap) maxGap = runningGap;
        runningGap = 0;
      } else {
        runningHitStreak = 0;
        runningGap += 1;
        if (runningGap > maxGap) maxGap = runningGap;
      }
    });

    currentGap = runningGap;
    const hits = hitsIndices.length;
    const frequencyPercent = round1((hits / count) * 100);
    const theoreticalRefPercent = round1(97 / target);
    const deltaPercent = round1(frequencyPercent - theoreticalRefPercent);

    // Écart moyen entre deux occurrences (nombre de tours entre hits)
    let averageGap = 0;
    if (hits >= 2) {
      let gapSum = 0;
      for (let i = 1; i < hitsIndices.length; i += 1) {
        gapSum += hitsIndices[i] - hitsIndices[i - 1] - 1;
      }
      averageGap = round1(gapSum / (hits - 1));
    } else if (hits === 1) {
      averageGap = round1(count - 1);
    } else {
      averageGap = round1(count);
    }

    let status: CrashTargetStats['status'] = 'INSUFFISANT';
    if (count >= 5) {
      if (deltaPercent >= 6) status = 'AU_DESSUS';
      else if (deltaPercent <= -6) status = 'EN_DESSOUS';
      else status = 'PROCHE_REF';
    }

    return {
      target,
      label: `x${target.toFixed(2)}`,
      hits,
      total: count,
      frequencyPercent,
      theoreticalRefPercent,
      deltaPercent,
      currentGap,
      averageGap,
      maxGap,
      maxHitStreak,
      status,
    };
  });

  // Distribution par tranches
  const distribution: CrashDistributionBucket[] = DISTRIBUTION_DEFS.map((def) => {
    const bucketCount = values.filter((v) =>
      def.max === null ? v >= def.min : v >= def.min && v < def.max
    ).length;
    return {
      key: def.key,
      label: def.label,
      min: def.min,
      max: def.max,
      count: bucketCount,
      percent: round1((bucketCount / count) * 100),
      color: def.color,
    };
  });

  // Série chronologique (limité aux 40 derniers tours pour lisibilité sur mobile Android)
  const displaySlice = chronological.slice(-40);
  const startOffset = chronological.length - displaySlice.length;
  const series: CrashSeriesPoint[] = displaySlice.map((entry, idx) => {
    const globalIdx = startOffset + idx;
    const win5 = values.slice(Math.max(0, globalIdx - 4), globalIdx + 1);
    const win10 = values.slice(Math.max(0, globalIdx - 9), globalIdx + 1);
    return {
      index: globalIdx + 1,
      id: entry.id,
      value: round2(entry.value),
      movingAvg5: round2(win5.reduce((a, b) => a + b, 0) / win5.length),
      movingAvg10: round2(win10.reduce((a, b) => a + b, 0) / win10.length),
      timeLabel: formatShortTime(entry.createdAt),
      isHigh: entry.value >= 2.0,
    };
  });

  return {
    count,
    mean: round2(mean),
    median: round2(median),
    min: round2(min),
    max: round2(max),
    stdDev: round2(stdDev),
    movingAvg5: round2(movingAvg5),
    movingAvg10: round2(movingAvg10),
    movingAvg20: round2(movingAvg20),
    rateBelow150: round1(rateBelow150),
    rateAtLeast200: round1(rateAtLeast200),
    rateAtLeast500: round1(rateAtLeast500),
    rateAtLeast1000: round1(rateAtLeast1000),
    recentWindowSize,
    recentMean: round2(recentMean),
    recentRate200: round1(recentRate200),
    trend,
    trendDetail,
    volatility,
    historicalIndicatorScore,
    historicalIndicatorLabel,
    targets,
    distribution,
    series,
  };
}

/**
 * Génère un rapport d'analyse statistique horodaté à partir des données réelles.
 */
export function buildCrashAnalysisReport(
  entries: CrashMultiplierEntry[],
  id: string
): CrashAnalysisReport {
  const stats = computeCrashStats(entries);
  const t150 = stats.targets.find((t) => t.target === 1.5)!;
  const t200 = stats.targets.find((t) => t.target === 2.0)!;
  const t300 = stats.targets.find((t) => t.target === 3.0)!;
  const t500 = stats.targets.find((t) => t.target === 5.0)!;

  // Sélection purement statistique de la cible la plus stable observée (parmi x1.50 / x2.00)
  const focusTargetObj =
    stats.count >= 5 && t200.frequencyPercent >= 48 ? t200 : t150;

  const observations: string[] = [];
  if (stats.count < 10) {
    observations.push(
      `Échantillon court (${stats.count} tour${stats.count > 1 ? 's' : ''}) : les fréquences peuvent varier fortement avec quelques saisies supplémentaires.`
    );
  } else {
    observations.push(
      `Sur ${stats.count} tours saisis, la moyenne s'établit à x${stats.mean.toFixed(2)} et la médiane à x${stats.median.toFixed(2)}.`
    );
  }
  observations.push(stats.trendDetail);
  observations.push(
    `Cibles observées : x1.50 (${t150.frequencyPercent}%), x2.00 (${t200.frequencyPercent}%), x3.00 (${t300.frequencyPercent}%), x5.00 (${t500.frequencyPercent}%).`
  );
  observations.push(
    `Écart actuel sans passage : ${t200.currentGap} tour${t200.currentGap > 1 ? 's' : ''} pour x2.00 (écart moyen observé : ${t200.averageGap}).`
  );
  observations.push(
    `Volatilité mesurée : ${stats.volatility} (écart-type ${stats.stdDev.toFixed(2)} · max x${stats.max.toFixed(2)}).`
  );

  const summaryText =
    stats.count === 0
      ? 'Aucune donnée disponible pour générer une estimation statistique.'
      : `Lecture historique prudente : la cible ${focusTargetObj.label} affiche la fréquence observée la plus régulière (${focusTargetObj.frequencyPercent}% sur ${stats.count} tours). Ce repère reste purement descriptif et ne prédit pas le résultat du prochain tour.`;

  return {
    id,
    createdAt: new Date().toISOString(),
    sampleSize: stats.count,
    mean: stats.mean,
    median: stats.median,
    max: stats.max,
    trend: stats.trend,
    volatility: stats.volatility,
    historicalIndicatorScore: stats.historicalIndicatorScore,
    focusTarget: focusTargetObj.target,
    focusFrequencyPercent: focusTargetObj.frequencyPercent,
    summaryText,
    observations,
    targetSnapshots: stats.targets.map((t) => ({
      target: t.target,
      label: t.label,
      frequencyPercent: t.frequencyPercent,
      currentGap: t.currentGap,
      averageGap: t.averageGap,
      status: t.status,
    })),
    disclaimer: CRASH_DISCLAIMER,
  };
}

export function formatCrashReportAsText(report: CrashAnalysisReport): string {
  const dateStr = new Date(report.createdAt).toLocaleString('fr-FR');
  const lines = [
    `DENJXZ12 BET — RAPPORT D'ANALYSE CRASH`,
    `Date : ${dateStr}`,
    `Échantillon : ${report.sampleSize} multiplicateur(s)`,
    `Moyenne : x${report.mean.toFixed(2)} | Médiane : x${report.median.toFixed(2)} | Max : x${report.max.toFixed(2)}`,
    `Tendance : ${report.trend} | Volatilité : ${report.volatility}`,
    `Indice de fréquence historique (≥ x2.00) : ${report.historicalIndicatorScore}%`,
    `Cible de référence observée : x${report.focusTarget.toFixed(2)} (${report.focusFrequencyPercent}%)`,
    ``,
    `--- SYNTHÈSE ---`,
    report.summaryText,
    ``,
    `--- CIBLES STATISTIQUES ---`,
    ...report.targetSnapshots.map(
      (t) =>
        `• ${t.label} : ${t.frequencyPercent}% | Écart actuel : ${t.currentGap} (moy. ${t.averageGap})`
    ),
    ``,
    `--- OBSERVATIONS ---`,
    ...report.observations.map((o) => `• ${o}`),
    ``,
    report.disclaimer,
  ];
  return lines.join('\n');
}
