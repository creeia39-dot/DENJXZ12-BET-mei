import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  FORTUNE_POMME_COLS,
  FORTUNE_POMME_ROWS,
  FortunePommeAnalysisSnapshot,
  FortunePommeOutcome,
  FortunePommePickRecord,
  FortunePommeRoundRecord,
  FortunePommeStatePayload,
  computeFortunePommeAnalysis,
  computeFortunePommeSummary,
  getRowRule,
} from '../utils/fortunePommeAnalytics';

const DATA_DIR = path.join(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'fortune_pomme_signal.json');
const LEGACY_FORTUNE_FILE = path.join(DATA_DIR, 'fortune_pommes.json');

const MAX_ROUNDS_PER_USER = 250;
const MAX_ANALYSES_PER_USER = 40;

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

interface UserFortunePommeBucket {
  rounds: FortunePommeRoundRecord[];
  analyses: FortunePommeAnalysisSnapshot[];
  autoAnalysisEnabled: boolean;
  updatedAt: string;
}

type FortunePommeStoreSchema = Record<string, UserFortunePommeBucket>;

function loadStore(): FortunePommeStoreSchema {
  try {
    if (!fs.existsSync(STORE_FILE)) return {};
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as FortunePommeStoreSchema;
    }
  } catch (err) {
    console.warn('[FortunePommeEngine] Erreur lecture store:', err);
  }
  return {};
}

function saveStore(store: FortunePommeStoreSchema): void {
  try {
    const tmpFile = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tmpFile, STORE_FILE);
  } catch (err) {
    console.error('[FortunePommeEngine] Erreur écriture store:', err);
  }
}

function getOrCreateBucket(store: FortunePommeStoreSchema, userId: string): UserFortunePommeBucket {
  const safeId = String(userId || '').trim();
  if (!store[safeId]) {
    store[safeId] = {
      rounds: [],
      analyses: [],
      autoAnalysisEnabled: true,
      updatedAt: new Date().toISOString(),
    };
  }
  if (!Array.isArray(store[safeId].rounds)) store[safeId].rounds = [];
  if (!Array.isArray(store[safeId].analyses)) store[safeId].analyses = [];
  if (typeof store[safeId].autoAnalysisEnabled !== 'boolean') {
    store[safeId].autoAnalysisEnabled = true;
  }
  return store[safeId];
}

/**
 * Lecture seule et non destructive de l'historique existant Fortune des Pommes
 * appartenant au même utilisateur, afin d'enrichir l'analyse sans jamais inventer de données.
 */
function readLegacyFortuneRoundsForUser(userId: string): FortunePommeRoundRecord[] {
  try {
    if (!fs.existsSync(LEGACY_FORTUNE_FILE)) return [];
    const raw = fs.readFileSync(LEGACY_FORTUNE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    const userBucket = parsed?.users?.[userId] ?? parsed?.[userId];
    const history = Array.isArray(userBucket?.history) ? userBucket.history : [];
    const mapped: FortunePommeRoundRecord[] = [];
    for (const item of history) {
      if (!item || typeof item !== 'object') continue;
      const statusRaw = String(item.status || '').toUpperCase();
      const outcome: FortunePommeOutcome =
        statusRaw === 'WON' || statusRaw === 'COMPLETED'
          ? 'CLEARED'
          : statusRaw === 'CASHOUT' || statusRaw === 'CASHED_OUT'
          ? 'SAVED'
          : 'TRAP';
      const rowsCleared = Math.max(0, Math.min(FORTUNE_POMME_ROWS, Number(item.clearedLevels ?? item.level ?? 0) || 0));
      const mult = Math.max(1, Number(item.multiplier ?? item.finalMultiplier ?? 1) || 1);
      const createdAt = typeof item.endedAt === 'string'
        ? item.endedAt
        : typeof item.createdAt === 'string'
        ? item.createdAt
        : new Date().toISOString();
      const picks: FortunePommePickRecord[] = Array.isArray(item.picks)
        ? item.picks
            .map((p: any) => ({
              row: Math.max(1, Math.min(FORTUNE_POMME_ROWS, Number(p?.level ?? p?.row ?? 0) || 0)),
              col: Math.max(0, Math.min(FORTUNE_POMME_COLS - 1, Number(p?.pickedIndex ?? p?.col ?? 0) || 0)),
              safe: Boolean(p?.isSafe ?? p?.safe),
            }))
            .filter((p: FortunePommePickRecord) => p.row >= 1)
        : [];
      mapped.push({
        id: `leg_${String(item.id || crypto.randomBytes(4).toString('hex'))}`,
        source: 'FORTUNE_DES_POMMES_LOG',
        createdAt,
        outcome,
        rowsCleared,
        totalRows: 8,
        reachedMultiplier: mult,
        picks,
      });
    }
    return mapped.slice(0, 120);
  } catch {
    return [];
  }
}

function getCombinedRounds(bucket: UserFortunePommeBucket, userId: string): FortunePommeRoundRecord[] {
  const legacy = readLegacyFortuneRoundsForUser(userId);
  const combined = [...bucket.rounds, ...legacy];
  combined.sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
  return combined.slice(0, MAX_ROUNDS_PER_USER);
}

function buildPayload(bucket: UserFortunePommeBucket, userId: string): FortunePommeStatePayload {
  const combinedRounds = getCombinedRounds(bucket, userId);
  const analyses = [...bucket.analyses].sort(
    (a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0)
  );
  const localSimRounds = combinedRounds.filter((r) => r.source === 'FORTUNE_POMME_SIM').length;
  const legacyLogRounds = combinedRounds.filter((r) => r.source === 'FORTUNE_DES_POMMES_LOG').length;

  return {
    rounds: combinedRounds,
    analyses,
    latestAnalysis: analyses[0] || null,
    summaryStats: computeFortunePommeSummary(combinedRounds),
    autoAnalysisEnabled: bucket.autoAnalysisEnabled,
    sourceCounts: {
      localSimRounds,
      legacyLogRounds,
    },
    updatedAt: bucket.updatedAt,
  };
}

export function getFortunePommeStateForUser(userId: string): FortunePommeStatePayload {
  const store = loadStore();
  const bucket = getOrCreateBucket(store, userId);
  return buildPayload(bucket, userId);
}

export function recordFortunePommeSimulationRound(
  userId: string,
  input: {
    outcome?: unknown;
    rowsCleared?: unknown;
    picks?: unknown;
  }
): {
  success: boolean;
  round?: FortunePommeRoundRecord;
  error?: string;
  state?: FortunePommeStatePayload;
} {
  const outcomeRaw = String(input?.outcome || '').toUpperCase();
  if (outcomeRaw !== 'CLEARED' && outcomeRaw !== 'SAVED' && outcomeRaw !== 'TRAP') {
    return { success: false, error: 'Résultat de simulation invalide.' };
  }

  const rawPicks = Array.isArray(input?.picks) ? input.picks : [];
  const validPicks: FortunePommePickRecord[] = [];
  for (const p of rawPicks.slice(0, FORTUNE_POMME_ROWS)) {
    const row = Number((p as any)?.row);
    const col = Number((p as any)?.col);
    if (
      !Number.isInteger(row) ||
      row < 1 ||
      row > FORTUNE_POMME_ROWS ||
      !Number.isInteger(col) ||
      col < 0 ||
      col >= FORTUNE_POMME_COLS
    ) {
      continue;
    }
    validPicks.push({
      row,
      col,
      safe: Boolean((p as any)?.safe),
    });
  }

  if (validPicks.length === 0) {
    return { success: false, error: 'Aucun choix valide enregistré dans la simulation.' };
  }

  const clearedFromPicks = validPicks.filter((p) => p.safe).length;
  const rowsCleared = Math.max(0, Math.min(FORTUNE_POMME_ROWS, clearedFromPicks));
  const reachedMultiplier = rowsCleared > 0 ? getRowRule(rowsCleared).multiplierLabel : 1.0;

  const store = loadStore();
  const bucket = getOrCreateBucket(store, userId);
  const nowIso = new Date().toISOString();

  const round: FortunePommeRoundRecord = {
    id: `fp_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    source: 'FORTUNE_POMME_SIM',
    createdAt: nowIso,
    outcome: outcomeRaw,
    rowsCleared,
    totalRows: FORTUNE_POMME_ROWS,
    reachedMultiplier,
    picks: validPicks,
  };

  bucket.rounds.unshift(round);
  if (bucket.rounds.length > MAX_ROUNDS_PER_USER) {
    bucket.rounds = bucket.rounds.slice(0, MAX_ROUNDS_PER_USER);
  }

  // If automatic analysis is enabled, refresh an analysis snapshot automatically
  if (bucket.autoAnalysisEnabled) {
    const combined = getCombinedRounds(bucket, userId);
    const analysisId = `fpa_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const snap = computeFortunePommeAnalysis(combined, analysisId);
    bucket.analyses.unshift(snap);
    if (bucket.analyses.length > MAX_ANALYSES_PER_USER) {
      bucket.analyses = bucket.analyses.slice(0, MAX_ANALYSES_PER_USER);
    }
  }

  bucket.updatedAt = nowIso;
  saveStore(store);

  return {
    success: true,
    round,
    state: buildPayload(bucket, userId),
  };
}

export function runAndSaveFortunePommeAnalysis(userId: string): {
  success: boolean;
  analysis: FortunePommeAnalysisSnapshot;
  state: FortunePommeStatePayload;
} {
  const store = loadStore();
  const bucket = getOrCreateBucket(store, userId);
  const combined = getCombinedRounds(bucket, userId);
  const analysisId = `fpa_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const analysis = computeFortunePommeAnalysis(combined, analysisId);

  bucket.analyses.unshift(analysis);
  if (bucket.analyses.length > MAX_ANALYSES_PER_USER) {
    bucket.analyses = bucket.analyses.slice(0, MAX_ANALYSES_PER_USER);
  }
  bucket.updatedAt = new Date().toISOString();
  saveStore(store);

  return {
    success: true,
    analysis,
    state: buildPayload(bucket, userId),
  };
}

export function toggleFortunePommeAutoAnalysis(
  userId: string,
  enabled: boolean
): { success: boolean; state: FortunePommeStatePayload } {
  const store = loadStore();
  const bucket = getOrCreateBucket(store, userId);
  bucket.autoAnalysisEnabled = Boolean(enabled);
  bucket.updatedAt = new Date().toISOString();
  saveStore(store);
  return { success: true, state: buildPayload(bucket, userId) };
}

export function deleteFortunePommeAnalysis(
  userId: string,
  analysisId: string
): { success: boolean; error?: string; state?: FortunePommeStatePayload } {
  const store = loadStore();
  const bucket = getOrCreateBucket(store, userId);
  const prevLen = bucket.analyses.length;
  bucket.analyses = bucket.analyses.filter((a) => a.id !== analysisId);
  if (bucket.analyses.length === prevLen) {
    return { success: false, error: 'Analyse introuvable.' };
  }
  bucket.updatedAt = new Date().toISOString();
  saveStore(store);
  return { success: true, state: buildPayload(bucket, userId) };
}

export function clearFortunePommeLocalData(userId: string): {
  success: boolean;
  state: FortunePommeStatePayload;
} {
  const store = loadStore();
  const bucket = getOrCreateBucket(store, userId);
  bucket.rounds = [];
  bucket.analyses = [];
  bucket.updatedAt = new Date().toISOString();
  saveStore(store);
  return { success: true, state: buildPayload(bucket, userId) };
}
