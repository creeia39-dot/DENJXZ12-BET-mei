import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  DenjxGameAdminOverviewResponse,
  DenjxGameAdminUserActivity,
  DenjxGameAnalysisSnapshot,
  DenjxGameAnomaly,
  DenjxGameDistributionItem,
  DenjxGameHistoryEntry,
  DenjxGameIndicator,
  DenjxGameModuleConfig,
  DenjxGameModuleKind,
  DenjxGameModuleOverview,
  DenjxGameReliabilityLevel,
  DenjxGameSourceStatus,
} from '../types/denjxgame';
import { getCrashPublicSourceData, isCrashPublicSourceId } from './aviatorStatsConnector';
import { getCrashStateForUser } from './crashEngine';
import { getFortunePommeStateForUser } from './fortunePommeEngine';
import { getAllUsers } from './userManager';
import {
  GEMINI_TEXT_MODELS,
  executeGeminiWithRetryAndFallback,
  getThinkingLevelForModel,
  validateGeminiServerConfig,
} from './geminiResilientClient';
import {
  FORTUNE_POMME_COLS,
  FORTUNE_POMME_ROW_RULES,
  FORTUNE_POMME_ROWS,
} from '../utils/fortunePommeAnalytics';

const DATA_DIR = path.join(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'denjxgame_store.json');

const MAX_CUSTOM_ENTRIES_PER_GAME_USER = 500;
const MAX_SAVED_ANALYSES = 120;

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

interface CustomGameEntry {
  id: string;
  value: number;
  label?: string;
  category?: string;
  createdAt: string;
}

interface DenjxGameStoreSchema {
  modules: DenjxGameModuleConfig[];
  analyses: DenjxGameAnalysisSnapshot[];
  // keyed by `${userId}::${gameId}`
  customEntries: Record<string, CustomGameEntry[]>;
  updatedAt: string;
}

const DEFAULT_MODULES: DenjxGameModuleConfig[] = [
  {
    id: 'aviator',
    slug: 'aviator',
    name: 'Aviator',
    shortTag: 'Crash multiplicateur',
    provider: 'Spribe',
    kind: 'AVIATOR',
    description:
      'Étude statistique des multiplicateurs historiques, fréquences par paliers, tendances journalières et détection d’écarts atypiques.',
    enabled: true,
    isCore: true,
    order: 1,
    linkedAppTab: 'aviator',
    publicSourceId: 'aviator',
    theoreticalRtpPct: 97,
    officialSourceConnected: false,
    sourceLabel: 'AviatorStats (modélisé CC BY 4.0) + saisies utilisateur',
    sourceNotice:
      'Aucune connexion directe à un serveur officiel de casino ou 1xBet. Les statistiques publiques proviennent d’un échantillon statistique modélisé (RTP théorique 97 %) clairement distingué des résultats réellement observés.',
    createdAt: '2026-12-25T00:00:00.000Z',
    updatedAt: '2026-12-25T00:00:00.000Z',
  },
  {
    id: 'fortune_pomme',
    slug: 'fortune-pomme',
    name: 'Fortune Pomme',
    shortTag: 'Grille 10×5',
    provider: 'Module analytique interne',
    kind: 'FORTUNE_POMME',
    description:
      'Analyse descriptive des historiques enregistrés (paliers atteints, répartition observée par colonne, fréquence d’arrêt) comparée aux probabilités théoriques.',
    enabled: true,
    isCore: true,
    order: 2,
    linkedAppTab: 'fortune_pomme',
    theoreticalRtpPct: null,
    officialSourceConnected: false,
    sourceLabel: 'Historique utilisateur enregistré uniquement',
    sourceNotice:
      'Aucune source externe officielle disponible. Les positions gagnantes sont indépendantes à chaque manche : DENJXGAME n’invente jamais de cases sûres ni de prédiction à l’avance.',
    createdAt: '2026-12-25T00:00:00.000Z',
    updatedAt: '2026-12-25T00:00:00.000Z',
  },
  {
    id: 'crash',
    slug: 'crash',
    name: 'Crash',
    shortTag: 'Série de multiplicateurs',
    provider: 'Multi-éditeurs',
    kind: 'CRASH',
    description:
      'Suivi des séries enregistrées manuellement par l’utilisateur : moyennes mobiles, écarts aux seuils (x1.50, x2.00, x3.00, x5.00), volatilité et anomalies.',
    enabled: true,
    isCore: true,
    order: 3,
    linkedAppTab: 'crash',
    theoreticalRtpPct: 97,
    officialSourceConnected: false,
    sourceLabel: 'Historique saisi par l’utilisateur',
    sourceNotice:
      'Aucune source casino en direct connectée. Chaque manche Crash étant indépendante et aléatoire, les tendances passées ne permettent pas de prévoir le prochain multiplicateur.',
    createdAt: '2026-12-25T00:00:00.000Z',
    updatedAt: '2026-12-25T00:00:00.000Z',
  },
  {
    id: 'jetx',
    slug: 'jetx',
    name: 'JetX',
    shortTag: 'Crash compatible',
    provider: 'SmartSoft Gaming',
    kind: 'CUSTOM_MULTIPLIER',
    description:
      'Module compatible supplémentaire exploitant les statistiques publiques modélisées JetXTracker (CC BY 4.0) et vos saisies manuelles.',
    enabled: true,
    isCore: false,
    order: 4,
    linkedAppTab: 'aviator',
    publicSourceId: 'jetx',
    theoreticalRtpPct: 97,
    officialSourceConnected: false,
    sourceLabel: 'JetXTracker (modélisé CC BY 4.0) + saisies utilisateur',
    sourceNotice:
      'Données publiques issues d’une modélisation statistique (non issues d’un flux casino officiel). Aucun résultat futur n’est garanti.',
    createdAt: '2026-12-25T00:00:00.000Z',
    updatedAt: '2026-12-25T00:00:00.000Z',
  },
  {
    id: 'spaceman',
    slug: 'spaceman',
    name: 'Spaceman',
    shortTag: 'Crash compatible',
    provider: 'Pragmatic Play',
    kind: 'CUSTOM_MULTIPLIER',
    description:
      'Module compatible supplémentaire exploitant les statistiques publiques modélisées SpacemanTracker (CC BY 4.0) et vos saisies manuelles.',
    enabled: true,
    isCore: false,
    order: 5,
    linkedAppTab: 'aviator',
    publicSourceId: 'spaceman',
    theoreticalRtpPct: 96.5,
    officialSourceConnected: false,
    sourceLabel: 'SpacemanTracker (modélisé CC BY 4.0) + saisies utilisateur',
    sourceNotice:
      'Données publiques issues d’une modélisation statistique (non issues d’un flux casino officiel). Aucun résultat futur n’est garanti.',
    createdAt: '2026-12-25T00:00:00.000Z',
    updatedAt: '2026-12-25T00:00:00.000Z',
  },
];

function sanitizeText(raw: unknown, fallback: string, maxLen = 240): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, maxLen);
  return cleaned || fallback;
}

function sanitizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

function loadStore(): DenjxGameStoreSchema {
  try {
    if (!fs.existsSync(STORE_FILE)) {
      const initial: DenjxGameStoreSchema = {
        modules: [...DEFAULT_MODULES],
        analyses: [],
        customEntries: {},
        updatedAt: new Date().toISOString(),
      };
      saveStore(initial);
      return initial;
    }
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    const modules: DenjxGameModuleConfig[] = Array.isArray(parsed?.modules)
      ? parsed.modules
      : [...DEFAULT_MODULES];

    // Ensure core modules are always present without overwriting admin toggles
    const existingIds = new Set(modules.map((m) => m.id));
    for (const def of DEFAULT_MODULES) {
      if (def.isCore && !existingIds.has(def.id)) {
        modules.push({ ...def });
      }
    }
    modules.sort((a, b) => (a.order ?? 99) - (b.order ?? 99));

    return {
      modules,
      analyses: Array.isArray(parsed?.analyses) ? parsed.analyses : [],
      customEntries:
        parsed?.customEntries && typeof parsed.customEntries === 'object' && !Array.isArray(parsed.customEntries)
          ? parsed.customEntries
          : {},
      updatedAt: typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch (err) {
    console.warn('[DenjxGame] Lecture store impossible, réinitialisation sécurisée:', err);
    return {
      modules: [...DEFAULT_MODULES],
      analyses: [],
      customEntries: {},
      updatedAt: new Date().toISOString(),
    };
  }
}

function saveStore(store: DenjxGameStoreSchema): void {
  try {
    const tmp = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tmp, STORE_FILE);
  } catch (err) {
    console.error('[DenjxGame] Erreur écriture store:', err);
  }
}

function reliabilityLabelFromLevel(level: DenjxGameReliabilityLevel): string {
  if (level === 'HIGH') return 'Élevée';
  if (level === 'MEDIUM') return 'Modérée';
  if (level === 'LOW') return 'Faible';
  return 'Insuffisante';
}

function sourceStatusLabel(status: DenjxGameSourceStatus): string {
  switch (status) {
    case 'CONNECTED_MODELED':
      return 'Source publique modélisée';
    case 'USER_HISTORY':
      return 'Historique utilisateur';
    case 'PARTIAL':
      return 'Données partielles';
    case 'UNAVAILABLE':
      return 'Source indisponible';
    case 'NO_DATA':
    default:
      return 'Aucune donnée disponible';
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function computeBasicStats(values: number[]) {
  if (values.length === 0) {
    return {
      count: 0,
      mean: 0,
      median: 0,
      min: 0,
      max: 0,
      stdDev: 0,
      q1: 0,
      q3: 0,
      iqr: 0,
    };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const count = sorted.length;
  const mean = sorted.reduce((acc, v) => acc + v, 0) / count;
  const mid = Math.floor(count / 2);
  const median = count % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const variance = sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / count;
  const stdDev = Math.sqrt(variance);
  const q1 = sorted[Math.floor((count - 1) * 0.25)];
  const q3 = sorted[Math.floor((count - 1) * 0.75)];
  return {
    count,
    mean,
    median,
    min: sorted[0],
    max: sorted[count - 1],
    stdDev,
    q1,
    q3,
    iqr: q3 - q1,
  };
}

function customKey(userId: string, gameId: string): string {
  return `${String(userId || '').trim()}::${String(gameId || '').trim()}`;
}

function readCustomEntries(store: DenjxGameStoreSchema, userId: string, gameId: string): CustomGameEntry[] {
  const list = store.customEntries[customKey(userId, gameId)];
  return Array.isArray(list) ? list : [];
}

function getAllCustomEntriesForGame(store: DenjxGameStoreSchema, gameId: string): CustomGameEntry[] {
  const suffix = `::${gameId}`;
  const out: CustomGameEntry[] = [];
  for (const [key, list] of Object.entries(store.customEntries)) {
    if (key.endsWith(suffix) && Array.isArray(list)) {
      out.push(...list);
    }
  }
  out.sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
  return out;
}

async function maybeEnrichWithGemini(
  snapshot: DenjxGameAnalysisSnapshot,
  moduleCfg: DenjxGameModuleConfig
): Promise<{ commentary: string | null; engineMode: 'STATISTICAL_LOCAL' | 'GEMINI_ASSISTED' }> {
  if (snapshot.sampleSize < 5) {
    return { commentary: null, engineMode: 'STATISTICAL_LOCAL' };
  }
  const cfg = validateGeminiServerConfig();
  if (!cfg.configured) {
    return { commentary: null, engineMode: 'STATISTICAL_LOCAL' };
  }
  try {
    const promptPayload = {
      game: moduleCfg.name,
      kind: moduleCfg.kind,
      sampleSize: snapshot.sampleSize,
      sourceStatus: snapshot.sourceStatus,
      sourceLabel: snapshot.sourceLabel,
      reliability: snapshot.reliabilityLabel,
      trend: snapshot.trendLabel,
      observations: snapshot.observations.slice(0, 6),
      estimations: snapshot.estimations.slice(0, 4),
      anomalies: snapshot.anomalies.slice(0, 4).map((a) => `${a.title}: ${a.detail}`),
      indicators: snapshot.indicators.slice(0, 8).map((i) => `${i.label} (${i.kind}): ${i.value}${i.unit || ''}`),
    };

    const result = await executeGeminiWithRetryAndFallback({
      operationName: `DenjxGame_${moduleCfg.id}`,
      models: [GEMINI_TEXT_MODELS.PRIMARY_ANALYSIS, GEMINI_TEXT_MODELS.FALLBACK_HYDROGEN],
      maxAttemptsPerModel: 1,
      timeoutMs: 9000,
      buildRequest: (model) => ({
        contents: JSON.stringify(promptPayload),
        system_instruction:
          'Tu es DENJXGAME, un analyste statistique neutre intégré à DENJXZ12 BET. ' +
          'Rédige en français une synthèse claire de 3 phrases maximum à partir UNIQUEMENT des données fournies. ' +
          'Sépare strictement ce qui est observé dans l’historique de ce qui est théorique/estimé. ' +
          'INTERDICTION ABSOLUE de prédire le prochain multiplicateur (Aviator/Crash), de suggérer des cases sûres ou gagnantes (Fortune Pomme), d’inventer des chiffres ou de garantir un gain. ' +
          'Si la source est modélisée ou insuffisante, rappelle-le clairement.',
        config: {
          thinkingConfig: { thinkingLevel: getThinkingLevelForModel(model) },
        },
      }),
      parseResponse: (res) => (res.text || '').trim().slice(0, 750),
    });

    if (result.data && result.data.length > 15) {
      return { commentary: result.data, engineMode: 'GEMINI_ASSISTED' };
    }
  } catch (err: any) {
    console.warn(`[DenjxGame] Synthèse IA indisponible pour ${moduleCfg.id}, repli statistique local:`, err?.message);
  }
  return { commentary: null, engineMode: 'STATISTICAL_LOCAL' };
}

function buildPublicMultiplierSnapshot(params: {
  moduleCfg: DenjxGameModuleConfig;
  userId: string;
  publicData: NonNullable<Awaited<ReturnType<typeof getCrashPublicSourceData>>['data']>;
  publicStatus: 'CONNECTED' | 'DEGRADED' | 'UNAVAILABLE';
  publicError: string | null;
  userEntries: CustomGameEntry[];
}): DenjxGameAnalysisSnapshot {
  const { moduleCfg, userId, publicData, publicStatus, publicError, userEntries } = params;
  const nowIso = new Date().toISOString();
  const w7 = publicData.windows['7d'];
  const w30 = publicData.windows['30d'];
  const w90 = publicData.windows['90d'];
  const daily = publicData.daily || [];
  const anomalies: DenjxGameAnomaly[] = [];
  const observations: string[] = [];
  const estimations: string[] = [];
  const limits: string[] = [
    publicData.meta.isModeled
      ? 'Les données publiques proviennent d’un jeu de données modélisé (simulation statistique CC BY 4.0 dérivée du RTP théorique), et non de manches observées en direct sur un casino ou 1xBet.'
      : 'Les statistiques agrégées décrivent le passé uniquement.',
    'Chaque manche est mathématiquement indépendante : connaître les multiplicateurs précédents ne permet jamais de connaître le prochain multiplicateur à l’avance.',
    'Les valeurs moyennes sont fortement tirées vers le haut par quelques pics rares (ex. > 100x).',
  ];

  // Compare recent 7d big rate vs 30d & 90d baseline
  const deltaBig7vs30 = round1(w7.bigRatePct - w30.bigRatePct);
  const deltaAvg7vs30 = round2(w7.avgMultiplier - w30.avgMultiplier);
  let trendDirection: DenjxGameAnalysisSnapshot['trendDirection'] = 'STABLE';
  let trendLabel = 'Stable par rapport à la moyenne 30 jours';

  if (deltaBig7vs30 >= 1.2) {
    trendDirection = 'UP';
    trendLabel = `Fréquence des grands multiplicateurs (≥${publicData.bigThreshold}x) en légère hausse (+${deltaBig7vs30} pts sur 7j vs 30j)`;
  } else if (deltaBig7vs30 <= -1.2) {
    trendDirection = 'DOWN';
    trendLabel = `Fréquence des grands multiplicateurs (≥${publicData.bigThreshold}x) en léger repli (${deltaBig7vs30} pts sur 7j vs 30j)`;
  }

  // Daily anomaly detection (Z-score on daily bigRatePct & max spikes)
  const dailyRates = daily.slice(-30).map((d) => d.bigRatePct);
  const rateStats = computeBasicStats(dailyRates);
  const dailyMaxes = daily.slice(-30).map((d) => d.max);
  const maxStats = computeBasicStats(dailyMaxes);

  const outlierDates = new Set<string>();
  for (const d of daily.slice(-30)) {
    if (rateStats.stdDev > 0 && Math.abs(d.bigRatePct - rateStats.mean) >= 2.2 * rateStats.stdDev) {
      outlierDates.add(d.date);
      anomalies.push({
        id: `anom_rate_${d.date}`,
        severity: 'ATTENTION',
        title: `Écart inhabituel du taux ≥${publicData.bigThreshold}x le ${d.label}`,
        detail: `${d.bigRatePct}% observés sur ${d.rounds} manches contre une moyenne de ${round1(rateStats.mean)}% sur 30 jours (écart-type ${round1(rateStats.stdDev)}%).`,
        metricValue: `${d.bigRatePct}%`,
        detectedAt: nowIso,
      });
    } else if (maxStats.stdDev > 0 && d.max >= maxStats.mean + 2.5 * maxStats.stdDev && d.max >= 500) {
      outlierDates.add(d.date);
      anomalies.push({
        id: `anom_peak_${d.date}`,
        severity: 'INFO',
        title: `Pic extrême enregistré le ${d.label}`,
        detail: `Multiplicateur maximal de x${d.max.toLocaleString('fr-FR')} (nettement au-dessus de la médiane journalière x${round1(maxStats.median)}).`,
        metricValue: `x${d.max}`,
        detectedAt: nowIso,
      });
    }
  }

  if (w7.longestGap >= 60) {
    anomalies.push({
      id: `anom_gap_7d`,
      severity: 'INFO',
      title: 'Longue série sans multiplicateur ≥10x (7 jours)',
      detail: `Plus long écart observé : ${w7.longestGap} manches consécutives sous ${publicData.bigThreshold}x.`,
      metricValue: `${w7.longestGap} tours`,
      detectedAt: nowIso,
    });
  }

  if (publicStatus === 'DEGRADED' && publicError) {
    anomalies.push({
      id: `anom_source_degraded`,
      severity: 'ATTENTION',
      title: 'Source publique momentanément en cache',
      detail: publicError,
      detectedAt: nowIso,
    });
  }

  const bandUnder2 = w7.bands.find((b) => b.label.includes('<2'))?.percent ?? null;
  observations.push(
    `Sur 7 jours (${w7.rounds.toLocaleString('fr-FR')} manches dans la source ${publicData.meta.isModeled ? 'modélisée' : 'enregistrée'}) : multiplicateur moyen x${w7.avgMultiplier} (vs x${w30.avgMultiplier} sur 30j).`
  );
  if (bandUnder2 !== null) {
    observations.push(
      `${bandUnder2}% des manches sur 7 jours s’arrêtent avant x2.00 (${w7.bigRatePct}% atteignent ou dépassent x${publicData.bigThreshold}).`
    );
  }
  observations.push(
    `Plus long écart sans ≥${publicData.bigThreshold}x sur 7j : ${w7.longestGap} manches${w7.peakHour !== null ? ` · heure de pic observée : ${String(w7.peakHour).padStart(2, '0')}h UTC` : ''}.`
  );
  if (w90.max) {
    observations.push(
      `Record sur 90 jours : x${w90.max.m.toLocaleString('fr-FR')} (${w90.max.date}${w90.max.timeUtc ? ` à ${w90.max.timeUtc} UTC` : ''}).`
    );
  }
  if (userEntries.length > 0) {
    const uStats = computeBasicStats(userEntries.map((e) => e.value));
    observations.push(
      `Historique personnel ajouté : ${uStats.count} manche(s) (moyenne x${round2(uStats.mean)}, médiane x${round2(uStats.median)}, max x${round2(uStats.max)}).`
    );
  }

  // Theoretical / Estimated section — strictly separated from observations
  const rtp = publicData.game.theoreticalRtpPct;
  const theoAt2 = round1((rtp / 100) / 2 * 100);
  const theoAt5 = round1((rtp / 100) / 5 * 100);
  const theoAt10 = round1((rtp / 100) / 10 * 100);
  estimations.push(
    `Probabilité théorique indicative (RTP ${rtp}%) d’atteindre x2.00 : ≈ ${theoAt2}% par manche indépendante.`
  );
  estimations.push(
    `Probabilité théorique d’atteindre x5.00 : ≈ ${theoAt5}% · d’atteindre x10.00 : ≈ ${theoAt10}% (indépendante de l’historique).`
  );
  estimations.push(
    `Écart 7j vs 30j sur la moyenne : ${deltaAvg7vs30 >= 0 ? '+' : ''}${deltaAvg7vs30}x (simple fluctuation d’échantillonnage, non prédictive).`
  );
  estimations.push(
    'Estimation du prochain multiplicateur : impossible — chaque tirage est indépendant et ne peut être prédit.'
  );

  const distribution: DenjxGameDistributionItem[] = w7.bands.map((b) => ({
    label: b.label,
    count: b.count,
    percent: b.percent,
  }));

  const indicators: DenjxGameIndicator[] = [
    {
      key: 'rounds_7d',
      label: 'Volume (7 jours)',
      value: w7.rounds.toLocaleString('fr-FR'),
      unit: ' manches',
      context: publicData.meta.isModeled ? 'Source publique modélisée' : 'Source enregistrée',
      kind: 'OBSERVED',
    },
    {
      key: 'avg_7d',
      label: 'Moyenne (7 jours)',
      value: `x${w7.avgMultiplier}`,
      context: `30 jours : x${w30.avgMultiplier}`,
      kind: 'OBSERVED',
    },
    {
      key: 'big_rate_7d',
      label: `Taux ≥ x${publicData.bigThreshold}`,
      value: `${w7.bigRatePct}%`,
      context: `30j : ${w30.bigRatePct}% · 90j : ${w90.bigRatePct}%`,
      kind: 'OBSERVED',
    },
    {
      key: 'longest_gap',
      label: `Plus long écart (< x${publicData.bigThreshold})`,
      value: `${w7.longestGap}`,
      unit: ' tours',
      context: 'Sur la fenêtre de 7 jours',
      kind: 'OBSERVED',
    },
    {
      key: 'rtp_theo',
      label: 'RTP théorique publié',
      value: `${rtp}%`,
      context: `≈ ${theoAt2}% pour x2.00 (estimation mathématique)`,
      kind: 'THEORETICAL',
    },
    {
      key: 'user_count',
      label: 'Saisies personnelles',
      value: `${userEntries.length}`,
      unit: ' entrées',
      context: userEntries.length > 0 ? 'Incluses dans l’analyse' : 'Aucune saisie ajoutée',
      kind: 'OBSERVED',
    },
  ];

  // Combine user recent entries + daily public records for History
  const history: DenjxGameHistoryEntry[] = [];
  for (const e of userEntries.slice(0, 30)) {
    history.push({
      id: e.id,
      timestamp: e.createdAt,
      label: e.label || 'Manche saisie',
      valueText: `x${round2(e.value)}`,
      numericValue: e.value,
      category: 'Saisie utilisateur',
      source: 'Manuel',
      isOutlier: e.value >= publicData.bigThreshold,
    });
  }
  for (const d of [...daily].reverse().slice(0, 25)) {
    history.push({
      id: `pub_day_${d.date}`,
      timestamp: `${d.date}T00:00:00.000Z`,
      label: `Journée du ${d.label}`,
      valueText: `Max x${round2(d.max)} · ${d.bigRatePct}% ≥${publicData.bigThreshold}x`,
      numericValue: d.max,
      category: `${d.rounds.toLocaleString('fr-FR')} manches`,
      source: publicData.meta.isModeled ? 'Modélisé CC BY 4.0' : 'Source publique',
      isOutlier: outlierDates.has(d.date),
    });
  }

  const latestResults = history.slice(0, 8);

  const reliabilityLevel: DenjxGameReliabilityLevel = publicData.meta.isModeled
    ? userEntries.length >= 30
      ? 'MEDIUM'
      : 'LOW'
    : 'MEDIUM';
  const reliabilityScore = publicData.meta.isModeled
    ? userEntries.length >= 30
      ? 55
      : 38
    : 72;
  const reliabilityReason = publicData.meta.isModeled
    ? `Source publique modélisée (${publicData.meta.license}), non issue d’un casino réel en direct. ${
        userEntries.length > 0
          ? `${userEntries.length} saisie(s) personnelle(s) ajoutée(s).`
          : 'Ajoutez vos propres résultats observés pour enrichir l’étude réelle.'
      }`
    : `Basé sur ${w7.rounds} manches publiques.`;

  return {
    id: `dg_${moduleCfg.id}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    gameId: moduleCfg.id,
    gameName: moduleCfg.name,
    userId,
    analyzedAt: nowIso,
    engineMode: 'STATISTICAL_LOCAL',
    sampleSize: w7.rounds + userEntries.length,
    sourceStatus: publicStatus === 'UNAVAILABLE' ? 'UNAVAILABLE' : 'CONNECTED_MODELED',
    sourceLabel: moduleCfg.sourceLabel,
    dataAvailabilityNotice: moduleCfg.sourceNotice,
    reliabilityLevel,
    reliabilityLabel: reliabilityLabelFromLevel(reliabilityLevel),
    reliabilityScore,
    reliabilityReason,
    trendLabel,
    trendDirection,
    summary: `Analyse statistique de ${moduleCfg.name} : ${w7.rounds.toLocaleString('fr-FR')} manches modélisées (7 jours) avec une moyenne de x${w7.avgMultiplier} et ${w7.bigRatePct}% ≥ x${publicData.bigThreshold}. Aucune prédiction du prochain multiplicateur n’est effectuée.`,
    aiCommentary: null,
    observations,
    estimations,
    limits,
    anomalies: anomalies.slice(0, 6),
    indicators,
    distribution,
    latestResults,
    history,
    disclaimer:
      'Avertissement : ces statistiques décrivent uniquement des historiques passés ou modélisés. Chaque partie est aléatoire et indépendante ; DENJXGAME ne connaît jamais le prochain multiplicateur.',
  };
}

function buildUserMultiplierSnapshot(params: {
  moduleCfg: DenjxGameModuleConfig;
  userId: string;
  entries: Array<{ id: string; value: number; createdAt: string; label?: string }>;
  sourceUnavailableNote?: string;
}): DenjxGameAnalysisSnapshot {
  const { moduleCfg, userId, entries, sourceUnavailableNote } = params;
  const nowIso = new Date().toISOString();
  const ordered = [...entries].sort(
    (a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0)
  );
  const values = ordered.map((e) => e.value);

  if (values.length === 0) {
    return {
      id: `dg_${moduleCfg.id}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      gameId: moduleCfg.id,
      gameName: moduleCfg.name,
      userId,
      analyzedAt: nowIso,
      engineMode: 'STATISTICAL_LOCAL',
      sampleSize: 0,
      sourceStatus: sourceUnavailableNote ? 'UNAVAILABLE' : 'NO_DATA',
      sourceLabel: moduleCfg.sourceLabel,
      dataAvailabilityNotice:
        sourceUnavailableNote ||
        'Aucune donnée historique enregistrée pour ce jeu. Saisissez des résultats observés ou consultez un module compatible pour lancer une analyse réelle.',
      reliabilityLevel: 'INSUFFICIENT',
      reliabilityLabel: 'Insuffisante',
      reliabilityScore: null,
      reliabilityReason: 'Échantillon vide (0 manche enregistrée).',
      trendLabel: 'Données insuffisantes',
      trendDirection: 'UNKNOWN',
      summary: `Données insuffisantes pour analyser ${moduleCfg.name}. Aucun chiffre, tendance ni multiplicateur n’a été inventé.`,
      aiCommentary: null,
      observations: ['Aucun résultat historique disponible pour le moment.'],
      estimations: moduleCfg.theoreticalRtpPct
        ? [
            `Référence théorique indicative (RTP ${moduleCfg.theoreticalRtpPct}%) : ≈ ${round1(
              moduleCfg.theoreticalRtpPct / 2
            )}% d’atteindre x2.00 sur un tirage aléatoire indépendant.`,
            'Estimation du prochain multiplicateur : impossible.',
          ]
        : ['Aucune estimation fiable possible sans historique ni RTP vérifié.'],
      limits: [
        'Aucune source officielle externe n’est connectée pour ce jeu.',
        'L’analyse ne produit jamais de résultats fictifs pour remplir le tableau.',
        'Chaque manche future reste indépendante et imprévisible.',
      ],
      anomalies: [],
      indicators: [
        {
          key: 'sample_size',
          label: 'Manches enregistrées',
          value: '0',
          context: 'Ajoutez des résultats observés',
          kind: 'OBSERVED',
        },
        {
          key: 'rtp_ref',
          label: 'RTP théorique',
          value: moduleCfg.theoreticalRtpPct !== null ? `${moduleCfg.theoreticalRtpPct}%` : 'N/D',
          context: 'Référence publiée',
          kind: 'THEORETICAL',
        },
      ],
      distribution: [],
      latestResults: [],
      history: [],
      disclaimer:
        'Avertissement : aucune source officielle en direct n’est connectée. Ajoutez uniquement des résultats réellement observés ; aucune prédiction aléatoire n’est garantie.',
    };
  }

  const stats = computeBasicStats(values);
  const recent = values.slice(0, Math.min(10, values.length));
  const recentStats = computeBasicStats(recent);
  const below2 = values.filter((v) => v < 2).length;
  const band2to5 = values.filter((v) => v >= 2 && v < 5).length;
  const band5to10 = values.filter((v) => v >= 5 && v < 10).length;
  const band10plus = values.filter((v) => v >= 10).length;

  const pctBelow2 = round1((below2 / stats.count) * 100);
  const pctAtLeast2 = round1(100 - pctBelow2);
  const pctAtLeast5 = round1(((band5to10 + band10plus) / stats.count) * 100);
  const pctAtLeast10 = round1((band10plus / stats.count) * 100);

  let currentGap2 = 0;
  for (const v of values) {
    if (v >= 2) break;
    currentGap2++;
  }

  // Trend: compare recent 10 vs overall mean (when >= 12 entries)
  let trendDirection: DenjxGameAnalysisSnapshot['trendDirection'] = 'UNKNOWN';
  let trendLabel = 'Échantillon encore restreint pour dégager une tendance';
  if (stats.count >= 12) {
    const diff = recentStats.mean - stats.mean;
    if (diff > stats.stdDev * 0.35 && diff > 0.25) {
      trendDirection = 'UP';
      trendLabel = `Moyenne récente (${round2(recentStats.mean)}x) supérieure à la moyenne globale (${round2(stats.mean)}x)`;
    } else if (diff < -stats.stdDev * 0.35 && diff < -0.25) {
      trendDirection = 'DOWN';
      trendLabel = `Moyenne récente (${round2(recentStats.mean)}x) inférieure à la moyenne globale (${round2(stats.mean)}x)`;
    } else {
      trendDirection = 'STABLE';
      trendLabel = 'Moyenne récente proche de la moyenne globale observée';
    }
  }

  // Outlier detection via IQR & Z-score
  const upperFence = stats.q3 + 2.5 * Math.max(stats.iqr, 0.5);
  const anomalies: DenjxGameAnomaly[] = [];
  const outlierIds = new Set<string>();
  for (const e of ordered) {
    if (stats.count >= 8 && e.value > upperFence && e.value >= 10) {
      outlierIds.add(e.id);
      if (anomalies.length < 3) {
        anomalies.push({
          id: `anom_${e.id}`,
          severity: 'INFO',
          title: `Valeur atypique élevée : x${round2(e.value)}`,
          detail: `Cette manche dépasse nettement la dispersion normale de l’échantillon (médiane x${round2(stats.median)}, seuil IQR x${round2(upperFence)}).`,
          metricValue: `x${round2(e.value)}`,
          detectedAt: nowIso,
        });
      }
    }
  }
  if (currentGap2 >= 6) {
    anomalies.push({
      id: `anom_gap_${currentGap2}`,
      severity: 'ATTENTION',
      title: `Série de ${currentGap2} manches sous x2.00`,
      detail: `Aucun multiplicateur ≥ x2.00 sur les ${currentGap2} dernières entrées enregistrées.`,
      metricValue: `${currentGap2} tours`,
      detectedAt: nowIso,
    });
  }

  const reliabilityLevel: DenjxGameReliabilityLevel =
    stats.count >= 100 ? 'HIGH' : stats.count >= 30 ? 'MEDIUM' : stats.count >= 10 ? 'LOW' : 'INSUFFICIENT';
  const reliabilityScore =
    stats.count >= 100 ? 82 : stats.count >= 30 ? 64 : stats.count >= 10 ? 40 : Math.min(25, stats.count * 3);

  const observations = [
    `Échantillon analysé : ${stats.count} manche(s) enregistrée(s) (min x${round2(stats.min)}, max x${round2(stats.max)}).`,
    `Moyenne observée : x${round2(stats.mean)} · Médiane : x${round2(stats.median)} · Écart-type : ${round2(stats.stdDev)}.`,
    `Répartition observée : ${pctBelow2}% sous x2.00 · ${pctAtLeast2}% ≥ x2.00 · ${pctAtLeast5}% ≥ x5.00 · ${pctAtLeast10}% ≥ x10.00.`,
    `Série en cours sous x2.00 : ${currentGap2} manche(s) consécutive(s).`,
  ];

  const rtp = moduleCfg.theoreticalRtpPct;
  const estimations = [
    rtp !== null
      ? `Référence théorique (RTP ${rtp}%) : ≈ ${round1(rtp / 2)}% pour x2.00 (écart observé : ${round1(
          pctAtLeast2 - rtp / 2
        ) >= 0 ? '+' : ''}${round1(pctAtLeast2 - rtp / 2)} pts).`
      : 'Aucun RTP théorique configuré pour comparer les fréquences.',
    'Évolution future : les résultats passés n’exercent aucune mémoire sur le prochain tirage (pas de « rattrapage » garanti).',
  ];

  const limits = [
    'Analyse fondée exclusivement sur les résultats enregistrés par l’utilisateur (aucune connexion directe à un serveur officiel).',
    stats.count < 30
      ? 'Échantillon inférieur à 30 manches : forte variabilité statistique possible.'
      : 'Même sur un grand échantillon, chaque tirage futur reste indépendant.',
    'Ne jamais considérer un écart observé comme un signal garanti de gain.',
  ];

  const indicators: DenjxGameIndicator[] = [
    {
      key: 'count',
      label: 'Manches observées',
      value: `${stats.count}`,
      context: 'Historique enregistré',
      kind: 'OBSERVED',
    },
    {
      key: 'mean',
      label: 'Moyenne',
      value: `x${round2(stats.mean)}`,
      context: `Médiane : x${round2(stats.median)}`,
      kind: 'OBSERVED',
    },
    {
      key: 'rate_2x',
      label: 'Fréquence ≥ x2.00',
      value: `${pctAtLeast2}%`,
      context: rtp !== null ? `Réf. théorique ≈ ${round1(rtp / 2)}%` : 'Observé',
      kind: 'OBSERVED',
    },
    {
      key: 'gap_2x',
      label: 'Écart actuel (< x2.00)',
      value: `${currentGap2}`,
      unit: ' tours',
      context: 'Manches récentes consécutives',
      kind: 'OBSERVED',
    },
    {
      key: 'stddev',
      label: 'Volatilité (écart-type)',
      value: `${round2(stats.stdDev)}`,
      context: stats.stdDev > 6 ? 'Forte dispersion' : stats.stdDev > 2.5 ? 'Dispersion modérée' : 'Dispersion faible',
      kind: 'OBSERVED',
    },
    {
      key: 'max',
      label: 'Maximum observé',
      value: `x${round2(stats.max)}`,
      context: `Minimum : x${round2(stats.min)}`,
      kind: 'OBSERVED',
    },
  ];

  const distribution: DenjxGameDistributionItem[] = [
    { label: '<2x', count: below2, percent: pctBelow2 },
    { label: '2-5x', count: band2to5, percent: round1((band2to5 / stats.count) * 100) },
    { label: '5-10x', count: band5to10, percent: round1((band5to10 / stats.count) * 100) },
    { label: '10x+', count: band10plus, percent: pctAtLeast10 },
  ];

  const history: DenjxGameHistoryEntry[] = ordered.slice(0, 60).map((e) => ({
    id: e.id,
    timestamp: e.createdAt,
    label: e.label || 'Manche enregistrée',
    valueText: `x${round2(e.value)}`,
    numericValue: e.value,
    category: e.value >= 10 ? 'Pic élevé' : e.value >= 2 ? '≥ x2.00' : '< x2.00',
    source: 'Historique utilisateur',
    isOutlier: outlierIds.has(e.id),
  }));

  return {
    id: `dg_${moduleCfg.id}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    gameId: moduleCfg.id,
    gameName: moduleCfg.name,
    userId,
    analyzedAt: nowIso,
    engineMode: 'STATISTICAL_LOCAL',
    sampleSize: stats.count,
    sourceStatus: 'USER_HISTORY',
    sourceLabel: moduleCfg.sourceLabel,
    dataAvailabilityNotice: moduleCfg.sourceNotice,
    reliabilityLevel,
    reliabilityLabel: reliabilityLabelFromLevel(reliabilityLevel),
    reliabilityScore,
    reliabilityReason: `Échantillon réel de ${stats.count} manche(s) enregistrée(s) localement.`,
    trendLabel,
    trendDirection,
    summary: `Analyse de ${stats.count} manche(s) ${moduleCfg.name} : moyenne observée x${round2(
      stats.mean
    )}, médiane x${round2(stats.median)}, ${pctAtLeast2}% ≥ x2.00. Les tirages restent indépendants.`,
    aiCommentary: null,
    observations,
    estimations,
    limits,
    anomalies,
    indicators,
    distribution,
    latestResults: history.slice(0, 8),
    history,
    disclaimer:
      'Avertissement : ces analyses portent exclusivement sur les résultats enregistrés. Chaque manche future est aléatoire et ne peut être garantie.',
  };
}

function buildFortunePommeSnapshot(params: {
  moduleCfg: DenjxGameModuleConfig;
  userId: string;
}): DenjxGameAnalysisSnapshot {
  const { moduleCfg, userId } = params;
  const nowIso = new Date().toISOString();
  const fpState = getFortunePommeStateForUser(userId);
  const rounds = fpState.rounds || [];
  const summary = fpState.summaryStats;

  if (rounds.length === 0) {
    return {
      id: `dg_${moduleCfg.id}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      gameId: moduleCfg.id,
      gameName: moduleCfg.name,
      userId,
      analyzedAt: nowIso,
      engineMode: 'STATISTICAL_LOCAL',
      sampleSize: 0,
      sourceStatus: 'NO_DATA',
      sourceLabel: moduleCfg.sourceLabel,
      dataAvailabilityNotice:
        'Aucun historique de manches Fortune Pomme enregistré pour ce compte. Aucune position gagnante ni case sûre n’est jamais inventée.',
      reliabilityLevel: 'INSUFFICIENT',
      reliabilityLabel: 'Insuffisante',
      reliabilityScore: null,
      reliabilityReason: '0 manche enregistrée.',
      trendLabel: 'Données insuffisantes',
      trendDirection: 'UNKNOWN',
      summary:
        'Données insuffisantes pour Fortune Pomme. Enregistrez vos manches observées pour étudier la répartition statistique des paliers et colonnes, sans jamais prédire la prochaine grille.',
      aiCommentary: null,
      observations: ['Aucune manche Fortune Pomme enregistrée dans votre historique.'],
      estimations: [
        `Probabilité théorique de référence (grille 10×5) : Palier 1 = ${FORTUNE_POMME_ROW_RULES[0].theoreticalSafeRate}% (${FORTUNE_POMME_ROW_RULES[0].safeCount}/5 bonnes cases), Palier 3 cumulé = ${FORTUNE_POMME_ROW_RULES[2].cumulativeSafeRate}%, Palier 5 cumulé = ${FORTUNE_POMME_ROW_RULES[4].cumulativeSafeRate}%.`,
        'Positions gagnantes du prochain tour : impossibles à connaître à l’avance.',
      ],
      limits: [
        'Aucune source officielle externe connectée.',
        'Chaque rangée génère indépendamment ses cases : une colonne ayant réussi par le passé n’est jamais « sûre ».',
        'DENJXGAME refuse formellement d’afficher de fausses cases gagnantes.',
      ],
      anomalies: [],
      indicators: [
        {
          key: 'rounds',
          label: 'Manches enregistrées',
          value: '0',
          context: 'Historique vide',
          kind: 'OBSERVED',
        },
        {
          key: 'grid_size',
          label: 'Format étudié',
          value: `${FORTUNE_POMME_ROWS}×${FORTUNE_POMME_COLS}`,
          context: '10 paliers · 5 cases',
          kind: 'THEORETICAL',
        },
        {
          key: 'p3_theo',
          label: 'Réf. théorique Palier 3',
          value: `${FORTUNE_POMME_ROW_RULES[2].cumulativeSafeRate}%`,
          context: 'Probabilité cumulée mathématique',
          kind: 'THEORETICAL',
        },
      ],
      distribution: [],
      latestResults: [],
      history: [],
      disclaimer:
        'Avertissement : Fortune Pomme est un jeu de hasard indépendant. DENJXGAME n’invente jamais les positions gagnantes et ne prétend jamais connaître les cases sûres à l’avance.',
    };
  }

  // Column picks distribution & anomaly check (uniformity)
  const colTotal = Array(FORTUNE_POMME_COLS).fill(0);
  const colSafe = Array(FORTUNE_POMME_COLS).fill(0);
  let totalPicks = 0;

  for (const r of rounds) {
    for (const p of r.picks || []) {
      if (p.col >= 0 && p.col < FORTUNE_POMME_COLS) {
        colTotal[p.col] += 1;
        if (p.safe) colSafe[p.col] += 1;
        totalPicks += 1;
      }
    }
  }

  const anomalies: DenjxGameAnomaly[] = [];
  for (let c = 0; c < FORTUNE_POMME_COLS; c++) {
    if (colTotal[c] >= 12) {
      const rate = (colSafe[c] / colTotal[c]) * 100;
      if (rate <= 35) {
        anomalies.push({
          id: `anom_fp_col_${c}`,
          severity: 'INFO',
          title: `Écart observé sur la colonne ${c + 1}`,
          detail: `Taux de réussite historique observé : ${round1(rate)}% sur ${colTotal[c]} choix (fluctuation possible, ne rend aucune autre colonne « sûre »).`,
          metricValue: `${round1(rate)}%`,
          detectedAt: nowIso,
        });
      }
    }
  }

  const reliabilityLevel: DenjxGameReliabilityLevel =
    rounds.length >= 60 ? 'HIGH' : rounds.length >= 20 ? 'MEDIUM' : rounds.length >= 5 ? 'LOW' : 'INSUFFICIENT';
  const reliabilityScore =
    rounds.length >= 60 ? 78 : rounds.length >= 20 ? 58 : rounds.length >= 5 ? 36 : rounds.length * 6;

  const observations = [
    `${rounds.length} manche(s) enregistrée(s) : ${summary.clearedCount} complétée(s), ${summary.savedCount} encaissée(s), ${summary.trapCount} arrêtée(s) sur un piège.`,
    `Moyenne de paliers franchis : ${summary.avgRowsCleared ?? 'N/D'} (max ${summary.maxRowsCleared ?? 0}).`,
    `Taux d’arrêt sans piège : ${summary.safeStopRate ?? 'N/D'}% · Taux de piège : ${summary.trapRate ?? 'N/D'}%.`,
    `Total de choix de cases observés : ${totalPicks} (statistiques purement descriptives, aucune prédiction par case).`,
  ];

  const estimations = [
    `Probabilité théorique cumulée (10×5) : Palier 2 = ${FORTUNE_POMME_ROW_RULES[1].cumulativeSafeRate}%, Palier 3 = ${FORTUNE_POMME_ROW_RULES[2].cumulativeSafeRate}%, Palier 4 = ${FORTUNE_POMME_ROW_RULES[3].cumulativeSafeRate}%.`,
    'Aucune case de la prochaine manche ne peut être prédite ou classée comme « sûre ».',
  ];

  const limits = [
    'Aucune API officielle de jeu en direct n’est connectée.',
    'L’historique des colonnes reflète uniquement les choix passés du joueur et ne révèle aucun algorithme.',
    'Aucune garantie de résultat ou de position gagnante.',
  ];

  const indicators: DenjxGameIndicator[] = [
    {
      key: 'rounds',
      label: 'Manches observées',
      value: `${rounds.length}`,
      context: `Simulations : ${fpState.sourceCounts.localSimRounds} · Logs : ${fpState.sourceCounts.legacyLogRounds}`,
      kind: 'OBSERVED',
    },
    {
      key: 'avg_rows',
      label: 'Paliers moyens franchis',
      value: `${summary.avgRowsCleared ?? 'N/D'}`,
      context: `Record : ${summary.maxRowsCleared ?? 0} paliers`,
      kind: 'OBSERVED',
    },
    {
      key: 'safe_stop',
      label: 'Arrêts sans piège',
      value: `${summary.safeStopRate ?? 0}%`,
      context: `${summary.savedCount + summary.clearedCount} manche(s)`,
      kind: 'OBSERVED',
    },
    {
      key: 'trap_rate',
      label: 'Taux de piège',
      value: `${summary.trapRate ?? 0}%`,
      context: `${summary.trapCount} manche(s)`,
      kind: 'OBSERVED',
    },
    {
      key: 'theo_p3',
      label: 'Réf. théorique Palier 3',
      value: `${FORTUNE_POMME_ROW_RULES[2].cumulativeSafeRate}%`,
      context: 'Mathématique cumulée (x1.93)',
      kind: 'THEORETICAL',
    },
    {
      key: 'avg_mult',
      label: 'Multiplicateur moyen',
      value: summary.avgMultiplier !== null ? `x${summary.avgMultiplier}` : 'N/D',
      context: 'Observé sur manches enregistrées',
      kind: 'OBSERVED',
    },
  ];

  const distribution: DenjxGameDistributionItem[] = [0, 1, 2, 3, 4].map((c) => ({
    label: `Col. ${c + 1}`,
    count: colTotal[c],
    percent: colTotal[c] > 0 ? round1((colSafe[c] / colTotal[c]) * 100) : 0,
  }));

  const history: DenjxGameHistoryEntry[] = rounds.slice(0, 50).map((r) => ({
    id: r.id,
    timestamp: r.createdAt,
    label:
      r.outcome === 'CLEARED'
        ? `Grille franchie (${r.rowsCleared}/${r.totalRows})`
        : r.outcome === 'SAVED'
        ? `Arrêt sécurisé (${r.rowsCleared}/${r.totalRows})`
        : `Piège au palier ${Math.min(r.totalRows, r.rowsCleared + 1)}`,
    valueText: `x${round2(r.reachedMultiplier)}`,
    numericValue: r.reachedMultiplier,
    category: r.outcome === 'TRAP' ? 'Piège' : r.outcome === 'CLEARED' ? 'Complétée' : 'Encaissée',
    source: r.source === 'FORTUNE_DES_POMMES_LOG' ? 'Journal Fortune' : 'Simulation enregistrée',
    isOutlier: r.rowsCleared >= 6,
  }));

  const trendDirection: DenjxGameAnalysisSnapshot['trendDirection'] =
    fpState.latestAnalysis?.recentTrendDirection === 'UP'
      ? 'UP'
      : fpState.latestAnalysis?.recentTrendDirection === 'DOWN'
      ? 'DOWN'
      : fpState.latestAnalysis?.recentTrendDirection === 'STABLE'
      ? 'STABLE'
      : 'UNKNOWN';

  return {
    id: `dg_${moduleCfg.id}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    gameId: moduleCfg.id,
    gameName: moduleCfg.name,
    userId,
    analyzedAt: nowIso,
    engineMode: 'STATISTICAL_LOCAL',
    sampleSize: rounds.length,
    sourceStatus: 'USER_HISTORY',
    sourceLabel: moduleCfg.sourceLabel,
    dataAvailabilityNotice: moduleCfg.sourceNotice,
    reliabilityLevel,
    reliabilityLabel: reliabilityLabelFromLevel(reliabilityLevel),
    reliabilityScore,
    reliabilityReason: `Analyse basée sur ${rounds.length} manche(s) enregistrée(s) localement.`,
    trendLabel: fpState.latestAnalysis?.recentTrendLabel || 'Stabilité descriptive',
    trendDirection,
    summary: `Analyse de ${rounds.length} manche(s) Fortune Pomme : ${summary.avgRowsCleared ?? 0} paliers franchis en moyenne, ${summary.safeStopRate ?? 0}% d’arrêts sans piège. Aucune case gagnante n’est prédite.`,
    aiCommentary: null,
    observations,
    estimations,
    limits,
    anomalies,
    indicators,
    distribution,
    latestResults: history.slice(0, 8),
    history,
    disclaimer:
      'Avertissement : DENJXGAME ne devine jamais les cases gagnantes de Fortune Pomme. Les statistiques ci-dessus reflètent uniquement l’historique observé.',
  };
}

async function computeSnapshotForModule(
  store: DenjxGameStoreSchema,
  moduleCfg: DenjxGameModuleConfig,
  userId: string,
  options?: { forceRefresh?: boolean; useAi?: boolean }
): Promise<DenjxGameAnalysisSnapshot> {
  let snapshot: DenjxGameAnalysisSnapshot;

  if (moduleCfg.kind === 'FORTUNE_POMME') {
    snapshot = buildFortunePommeSnapshot({ moduleCfg, userId });
  } else if (moduleCfg.kind === 'CRASH') {
    const crashState = getCrashStateForUser(userId);
    const custom = readCustomEntries(store, userId, moduleCfg.id);
    const combined = [
      ...crashState.entries.map((e) => ({
        id: e.id,
        value: e.value,
        createdAt: e.createdAt,
        label: e.note || 'Manche Crash',
      })),
      ...custom.map((e) => ({
        id: e.id,
        value: e.value,
        createdAt: e.createdAt,
        label: e.label || 'Saisie DENJXGAME',
      })),
    ];
    snapshot = buildUserMultiplierSnapshot({
      moduleCfg,
      userId,
      entries: combined,
    });
  } else if (moduleCfg.publicSourceId && isCrashPublicSourceId(moduleCfg.publicSourceId)) {
    const userEntries = readCustomEntries(store, userId, moduleCfg.id);
    const publicRes = await getCrashPublicSourceData(moduleCfg.publicSourceId, {
      forceRefresh: Boolean(options?.forceRefresh),
    });
    if (publicRes.data) {
      snapshot = buildPublicMultiplierSnapshot({
        moduleCfg,
        userId,
        publicData: publicRes.data,
        publicStatus: publicRes.status,
        publicError: publicRes.error,
        userEntries,
      });
    } else {
      snapshot = buildUserMultiplierSnapshot({
        moduleCfg,
        userId,
        entries: userEntries,
        sourceUnavailableNote:
          publicRes.error || `La source publique ${moduleCfg.sourceLabel} est actuellement indisponible.`,
      });
    }
  } else {
    const userEntries = readCustomEntries(store, userId, moduleCfg.id);
    snapshot = buildUserMultiplierSnapshot({
      moduleCfg,
      userId,
      entries: userEntries,
    });
  }

  if (options?.useAi && snapshot.sampleSize >= 5) {
    const enriched = await maybeEnrichWithGemini(snapshot, moduleCfg);
    snapshot.aiCommentary = enriched.commentary;
    snapshot.engineMode = enriched.engineMode;
  }

  return snapshot;
}

export async function getDenjxGameOverview(userId: string, isAdmin: boolean) {
  const store = loadStore();
  const visibleModules = store.modules
    .filter((m) => isAdmin || m.enabled)
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));

  const items: DenjxGameModuleOverview[] = [];
  for (const mod of visibleModules) {
    const latestSaved = store.analyses
      .filter((a) => a.gameId === mod.id && (a.userId === userId || a.userId === 'global'))
      .sort((a, b) => (Date.parse(b.analyzedAt) || 0) - (Date.parse(a.analyzedAt) || 0))[0] || null;

    const liveSnap = await computeSnapshotForModule(store, mod, userId, {
      forceRefresh: false,
      useAi: false,
    });

    const chosen = latestSaved && latestSaved.sampleSize === liveSnap.sampleSize ? {
      ...liveSnap,
      aiCommentary: latestSaved.aiCommentary,
      engineMode: latestSaved.engineMode,
      analyzedAt: latestSaved.analyzedAt,
    } : liveSnap;

    items.push({
      module: mod,
      sourceStatus: chosen.sourceStatus,
      sourceStatusLabel: sourceStatusLabel(chosen.sourceStatus),
      sampleSize: chosen.sampleSize,
      latestResultText: chosen.latestResults[0]?.valueText || null,
      lastAnalyzedAt: chosen.analyzedAt,
      reliabilityLevel: chosen.reliabilityLevel,
      reliabilityLabel: chosen.reliabilityLabel,
      anomalyCount: chosen.anomalies.length,
      latestAnalysis: chosen,
    });
  }

  return {
    success: true,
    generatedAt: new Date().toISOString(),
    modules: items,
    totalEnabled: store.modules.filter((m) => m.enabled).length,
    globalNotice:
      'DENJXGAME étudie uniquement des historiques disponibles ou des jeux de données statistiques clairement identifiés. Aucune source officielle de casino en direct n’est connectée et aucune prédiction aléatoire n’est garantie.',
  };
}

export async function getDenjxGameModuleDetail(
  gameId: string,
  userId: string,
  isAdmin: boolean
): Promise<{
  success: boolean;
  error?: string;
  module?: DenjxGameModuleConfig;
  latestAnalysis?: DenjxGameAnalysisSnapshot;
  analysisHistory?: DenjxGameAnalysisSnapshot[];
}> {
  const store = loadStore();
  const mod = store.modules.find((m) => m.id === gameId);
  if (!mod) return { success: false, error: 'Module de jeu introuvable.' };
  if (!mod.enabled && !isAdmin) return { success: false, error: 'Ce module est actuellement désactivé par l’administrateur.' };

  const liveSnap = await computeSnapshotForModule(store, mod, userId, {
    forceRefresh: false,
    useAi: false,
  });

  const history = store.analyses
    .filter((a) => a.gameId === mod.id && (isAdmin || a.userId === userId))
    .sort((a, b) => (Date.parse(b.analyzedAt) || 0) - (Date.parse(a.analyzedAt) || 0))
    .slice(0, 15);

  const latestSaved = history.find((a) => a.userId === userId && a.sampleSize === liveSnap.sampleSize);
  const latestAnalysis: DenjxGameAnalysisSnapshot = latestSaved
    ? {
        ...liveSnap,
        id: latestSaved.id,
        analyzedAt: latestSaved.analyzedAt,
        aiCommentary: latestSaved.aiCommentary,
        engineMode: latestSaved.engineMode,
      }
    : liveSnap;

  return {
    success: true,
    module: mod,
    latestAnalysis,
    analysisHistory: history,
  };
}

export async function refreshDenjxGameAnalysis(
  gameId: string,
  userId: string,
  isAdmin: boolean,
  options?: { forceRefresh?: boolean }
): Promise<{
  success: boolean;
  error?: string;
  analysis?: DenjxGameAnalysisSnapshot;
  analysisHistory?: DenjxGameAnalysisSnapshot[];
}> {
  const store = loadStore();
  const mod = store.modules.find((m) => m.id === gameId);
  if (!mod) return { success: false, error: 'Module de jeu introuvable.' };
  if (!mod.enabled && !isAdmin) return { success: false, error: 'Ce module est désactivé.' };

  const snapshot = await computeSnapshotForModule(store, mod, userId, {
    forceRefresh: Boolean(options?.forceRefresh),
    useAi: true,
  });

  store.analyses.unshift(snapshot);
  if (store.analyses.length > MAX_SAVED_ANALYSES) {
    store.analyses = store.analyses.slice(0, MAX_SAVED_ANALYSES);
  }
  store.updatedAt = new Date().toISOString();
  saveStore(store);

  const analysisHistory = store.analyses
    .filter((a) => a.gameId === mod.id && (isAdmin || a.userId === userId))
    .sort((a, b) => (Date.parse(b.analyzedAt) || 0) - (Date.parse(a.analyzedAt) || 0))
    .slice(0, 15);

  return {
    success: true,
    analysis: snapshot,
    analysisHistory,
  };
}

export function addDenjxGameEntries(
  gameId: string,
  userId: string,
  rawValues: unknown,
  label?: unknown
): { success: boolean; addedCount?: number; error?: string } {
  const store = loadStore();
  const mod = store.modules.find((m) => m.id === gameId);
  if (!mod) return { success: false, error: 'Module introuvable.' };
  if (mod.kind === 'FORTUNE_POMME') {
    return {
      success: false,
      error: 'Utilisez le journal Fortune Pomme pour enregistrer vos manches sur la grille 10×5.',
    };
  }

  const text = Array.isArray(rawValues) ? rawValues.join(' ') : String(rawValues ?? '');
  const tokens = text
    .split(/[\s,;|]+/)
    .map((t) => t.trim().replace(/x$/i, '').replace(',', '.'))
    .filter(Boolean);

  const valid: number[] = [];
  for (const t of tokens) {
    const num = Number(t);
    if (Number.isFinite(num) && num >= 1.0 && num <= 1_000_000) {
      valid.push(round2(num));
    }
  }
  if (valid.length === 0) {
    return { success: false, error: 'Saisissez au moins un multiplicateur valide (ex: 1.45, 2.30, 4.10).' };
  }

  const key = customKey(userId, gameId);
  if (!Array.isArray(store.customEntries[key])) {
    store.customEntries[key] = [];
  }
  const cleanLabel = sanitizeText(label, `Saisie ${mod.name}`, 60);
  const now = Date.now();
  const added = valid.slice(0, 100);
  added.forEach((v, idx) => {
    store.customEntries[key].unshift({
      id: `dge_${now}_${idx}_${crypto.randomBytes(3).toString('hex')}`,
      value: v,
      label: cleanLabel,
      createdAt: new Date(now + idx).toISOString(),
    });
  });

  if (store.customEntries[key].length > MAX_CUSTOM_ENTRIES_PER_GAME_USER) {
    store.customEntries[key] = store.customEntries[key].slice(0, MAX_CUSTOM_ENTRIES_PER_GAME_USER);
  }
  store.updatedAt = new Date().toISOString();
  saveStore(store);

  return { success: true, addedCount: added.length };
}

export function clearDenjxGameUserEntries(gameId: string, userId: string): { success: boolean } {
  const store = loadStore();
  const key = customKey(userId, gameId);
  store.customEntries[key] = [];
  store.updatedAt = new Date().toISOString();
  saveStore(store);
  return { success: true };
}

// ============================================================
// ADMINISTRATION DENJXGAME
// ============================================================

export function getDenjxGameAdminOverview(): DenjxGameAdminOverviewResponse {
  const store = loadStore();
  const allUsers = getAllUsers();

  const users: DenjxGameAdminUserActivity[] = allUsers.map((u) => {
    const crashCount = getCrashStateForUser(u.id).entries.length;
    const fpCount = getFortunePommeStateForUser(u.id).rounds.length;
    let customCount = 0;
    const prefix = `${u.id}::`;
    for (const [k, list] of Object.entries(store.customEntries)) {
      if (k.startsWith(prefix) && Array.isArray(list)) {
        customCount += list.length;
      }
    }
    const analysesCount = store.analyses.filter((a) => a.userId === u.id).length;

    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      status: u.status,
      lastActiveAt: u.lastLoginAt || u.createdAt || null,
      crashEntriesCount: crashCount,
      fortuneRoundsCount: fpCount,
      denjxCustomEntriesCount: customCount,
      analysesCount,
    };
  });

  const activeUsersWithGameData = users.filter(
    (u) => u.crashEntriesCount + u.fortuneRoundsCount + u.denjxCustomEntriesCount + u.analysesCount > 0
  ).length;

  return {
    success: true,
    generatedAt: new Date().toISOString(),
    modules: [...store.modules].sort((a, b) => (a.order ?? 99) - (b.order ?? 99)),
    analyses: [...store.analyses]
      .sort((a, b) => (Date.parse(b.analyzedAt) || 0) - (Date.parse(a.analyzedAt) || 0))
      .slice(0, 60),
    users,
    stats: {
      totalModules: store.modules.length,
      enabledModules: store.modules.filter((m) => m.enabled).length,
      totalAnalyses: store.analyses.length,
      totalUsers: users.length,
      activeUsersWithGameData,
    },
  };
}

export function updateDenjxGameModuleAdmin(
  gameId: string,
  patch: {
    enabled?: unknown;
    name?: unknown;
    description?: unknown;
    shortTag?: unknown;
    provider?: unknown;
    order?: unknown;
    theoreticalRtpPct?: unknown;
    sourceNotice?: unknown;
  }
): { success: boolean; error?: string; module?: DenjxGameModuleConfig } {
  const store = loadStore();
  const idx = store.modules.findIndex((m) => m.id === gameId);
  if (idx === -1) return { success: false, error: 'Module introuvable.' };

  const current = store.modules[idx];
  const updated: DenjxGameModuleConfig = {
    ...current,
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled,
    name: typeof patch.name === 'string' ? sanitizeText(patch.name, current.name, 48) : current.name,
    shortTag:
      typeof patch.shortTag === 'string' ? sanitizeText(patch.shortTag, current.shortTag, 48) : current.shortTag,
    provider:
      typeof patch.provider === 'string' ? sanitizeText(patch.provider, current.provider, 48) : current.provider,
    description:
      typeof patch.description === 'string'
        ? sanitizeText(patch.description, current.description, 280)
        : current.description,
    sourceNotice:
      typeof patch.sourceNotice === 'string'
        ? sanitizeText(patch.sourceNotice, current.sourceNotice, 360)
        : current.sourceNotice,
    order:
      typeof patch.order === 'number' && Number.isFinite(patch.order)
        ? Math.max(1, Math.min(999, Math.round(patch.order)))
        : current.order,
    theoreticalRtpPct:
      patch.theoreticalRtpPct === null
        ? null
        : typeof patch.theoreticalRtpPct === 'number' &&
          Number.isFinite(patch.theoreticalRtpPct) &&
          patch.theoreticalRtpPct >= 50 &&
          patch.theoreticalRtpPct <= 100
        ? round2(patch.theoreticalRtpPct)
        : current.theoreticalRtpPct,
    updatedAt: new Date().toISOString(),
  };

  store.modules[idx] = updated;
  store.modules.sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  store.updatedAt = new Date().toISOString();
  saveStore(store);

  return { success: true, module: updated };
}

export function createDenjxGameModuleAdmin(input: {
  name?: unknown;
  shortTag?: unknown;
  provider?: unknown;
  kind?: unknown;
  description?: unknown;
  theoreticalRtpPct?: unknown;
}): { success: boolean; error?: string; module?: DenjxGameModuleConfig } {
  const name = sanitizeText(input.name, '', 48);
  if (name.length < 2) {
    return { success: false, error: 'Le nom du jeu doit contenir au moins 2 caractères.' };
  }

  const store = loadStore();
  const baseSlug = sanitizeSlug(name) || `jeu-${Date.now()}`;
  let id = baseSlug;
  let counter = 2;
  while (store.modules.some((m) => m.id === id)) {
    id = `${baseSlug}-${counter++}`;
  }

  const rawKind = String(input.kind || 'CUSTOM_MULTIPLIER').toUpperCase();
  const kind: DenjxGameModuleKind =
    rawKind === 'CUSTOM_ROUND' ? 'CUSTOM_ROUND' : 'CUSTOM_MULTIPLIER';

  const rtpNum = Number(input.theoreticalRtpPct);
  const theoreticalRtpPct =
    Number.isFinite(rtpNum) && rtpNum >= 50 && rtpNum <= 100 ? round2(rtpNum) : null;

  const nowIso = new Date().toISOString();
  const newModule: DenjxGameModuleConfig = {
    id,
    slug: id,
    name,
    shortTag: sanitizeText(input.shortTag, 'Module compatible', 48),
    provider: sanitizeText(input.provider, 'Source externe non connectée', 48),
    kind,
    description: sanitizeText(
      input.description,
      'Module statistique compatible prêt à recevoir des résultats réellement observés.',
      280
    ),
    enabled: true,
    isCore: false,
    order: store.modules.length + 1,
    theoreticalRtpPct,
    officialSourceConnected: false,
    sourceLabel: 'Historique saisi par l’utilisateur',
    sourceNotice:
      'Aucune source officielle externe n’est connectée pour ce module. Saisissez des résultats réellement observés pour calculer les statistiques.',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  store.modules.push(newModule);
  store.updatedAt = nowIso;
  saveStore(store);

  return { success: true, module: newModule };
}

export function deleteDenjxGameModuleAdmin(gameId: string): { success: boolean; error?: string } {
  const store = loadStore();
  const target = store.modules.find((m) => m.id === gameId);
  if (!target) return { success: false, error: 'Module introuvable.' };
  if (target.isCore) {
    return {
      success: false,
      error: 'Les modules principaux (Aviator, Fortune Pomme, Crash) peuvent être désactivés mais pas supprimés.',
    };
  }
  store.modules = store.modules.filter((m) => m.id !== gameId);
  store.updatedAt = new Date().toISOString();
  saveStore(store);
  return { success: true };
}

export function deleteDenjxGameAnalysisAdmin(analysisId: string): { success: boolean; error?: string } {
  const store = loadStore();
  const prevLen = store.analyses.length;
  store.analyses = store.analyses.filter((a) => a.id !== analysisId);
  if (store.analyses.length === prevLen) {
    return { success: false, error: 'Analyse introuvable.' };
  }
  store.updatedAt = new Date().toISOString();
  saveStore(store);
  return { success: true };
}

export function getDenjxGameModuleCountsForStats(gameId: string): number {
  const store = loadStore();
  return getAllCustomEntriesForGame(store, gameId).length;
}
