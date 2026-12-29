import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  CrashAnalysisReport,
  CrashMultiplierEntry,
  CrashStatePayload,
  buildCrashAnalysisReport,
  computeCrashStats,
  parseCrashMultiplierInput,
} from '../utils/crashAnalytics';

const DATA_DIR = path.join(process.cwd(), 'data');
const CRASH_STORE_FILE = path.join(DATA_DIR, 'crash_history.json');

const MAX_ENTRIES_PER_USER = 1000;
const MAX_REPORTS_PER_USER = 30;

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

interface UserCrashBucket {
  entries: CrashMultiplierEntry[];
  reports: CrashAnalysisReport[];
  updatedAt: string;
}

type CrashStoreSchema = Record<string, UserCrashBucket>;

function loadStore(): CrashStoreSchema {
  try {
    if (!fs.existsSync(CRASH_STORE_FILE)) return {};
    const raw = fs.readFileSync(CRASH_STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as CrashStoreSchema;
    }
  } catch (err) {
    console.warn('[CrashEngine] Erreur lecture crash_history.json:', err);
  }
  return {};
}

function saveStore(store: CrashStoreSchema): void {
  try {
    const tmpFile = `${CRASH_STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tmpFile, CRASH_STORE_FILE);
  } catch (err) {
    console.error('[CrashEngine] Erreur écriture crash_history.json:', err);
  }
}

function getOrCreateUserBucket(store: CrashStoreSchema, userId: string): UserCrashBucket {
  const safeId = String(userId || '').trim();
  if (!store[safeId]) {
    store[safeId] = {
      entries: [],
      reports: [],
      updatedAt: new Date().toISOString(),
    };
  }
  if (!Array.isArray(store[safeId].entries)) store[safeId].entries = [];
  if (!Array.isArray(store[safeId].reports)) store[safeId].reports = [];
  return store[safeId];
}

function buildPayload(bucket: UserCrashBucket): CrashStatePayload {
  // Retourne les entrées du plus récent au plus ancien pour l'affichage historique
  const sortedEntries = [...bucket.entries].sort(
    (a, b) => (new Date(b.createdAt).getTime() || 0) - (new Date(a.createdAt).getTime() || 0)
  );
  const sortedReports = [...bucket.reports].sort(
    (a, b) => (new Date(b.createdAt).getTime() || 0) - (new Date(a.createdAt).getTime() || 0)
  );
  return {
    entries: sortedEntries,
    stats: computeCrashStats(bucket.entries),
    reports: sortedReports,
    updatedAt: bucket.updatedAt,
  };
}

export function getCrashStateForUser(userId: string): CrashStatePayload {
  const store = loadStore();
  const bucket = getOrCreateUserBucket(store, userId);
  return buildPayload(bucket);
}

export function addCrashMultipliersForUser(
  userId: string,
  rawInput: string | number | Array<string | number>,
  note?: string
): { success: boolean; addedCount?: number; invalidTokens?: string[]; error?: string; state?: CrashStatePayload } {
  let values: number[] = [];
  let invalidTokens: string[] = [];

  if (Array.isArray(rawInput)) {
    for (const item of rawInput) {
      const parsed = parseCrashMultiplierInput(String(item ?? ''));
      values.push(...parsed.values);
      invalidTokens.push(...parsed.invalidTokens);
    }
  } else {
    const parsed = parseCrashMultiplierInput(String(rawInput ?? ''));
    values = parsed.values;
    invalidTokens = parsed.invalidTokens;
  }

  if (values.length === 0) {
    return {
      success: false,
      invalidTokens,
      error:
        invalidTokens.length > 0
          ? `Valeur(s) invalide(s) : ${invalidTokens.slice(0, 5).join(', ')}. Utilisez des nombres >= 1.00 (ex: 1.85).`
          : 'Saisissez au moins un multiplicateur valide (>= 1.00).',
    };
  }

  const cappedValues = values.slice(0, 200);
  const store = loadStore();
  const bucket = getOrCreateUserBucket(store, userId);
  const baseTime = Date.now();
  const cleanNote = typeof note === 'string' && note.trim() ? note.trim().slice(0, 80) : undefined;

  cappedValues.forEach((val, index) => {
    const entry: CrashMultiplierEntry = {
      id: `cr_${baseTime}_${crypto.randomBytes(4).toString('hex')}_${index}`,
      value: val,
      createdAt: new Date(baseTime + index).toISOString(),
      ...(cleanNote ? { note: cleanNote } : {}),
    };
    bucket.entries.push(entry);
  });

  if (bucket.entries.length > MAX_ENTRIES_PER_USER) {
    bucket.entries = bucket.entries.slice(-MAX_ENTRIES_PER_USER);
  }
  bucket.updatedAt = new Date().toISOString();
  saveStore(store);

  return {
    success: true,
    addedCount: cappedValues.length,
    invalidTokens,
    state: buildPayload(bucket),
  };
}

export function deleteCrashEntryForUser(
  userId: string,
  entryId: string
): { success: boolean; error?: string; state?: CrashStatePayload } {
  const store = loadStore();
  const bucket = getOrCreateUserBucket(store, userId);
  const prevLen = bucket.entries.length;
  bucket.entries = bucket.entries.filter((e) => e.id !== entryId);
  if (bucket.entries.length === prevLen) {
    return { success: false, error: 'Multiplicateur introuvable.' };
  }
  bucket.updatedAt = new Date().toISOString();
  saveStore(store);
  return { success: true, state: buildPayload(bucket) };
}

export function clearCrashHistoryForUser(userId: string): {
  success: boolean;
  state: CrashStatePayload;
} {
  const store = loadStore();
  const bucket = getOrCreateUserBucket(store, userId);
  bucket.entries = [];
  bucket.updatedAt = new Date().toISOString();
  saveStore(store);
  return { success: true, state: buildPayload(bucket) };
}

export function createCrashReportForUser(userId: string): {
  success: boolean;
  report?: CrashAnalysisReport;
  error?: string;
  state?: CrashStatePayload;
} {
  const store = loadStore();
  const bucket = getOrCreateUserBucket(store, userId);
  if (bucket.entries.length === 0) {
    return {
      success: false,
      error: 'Saisissez au moins un multiplicateur avant de générer un rapport.',
    };
  }
  const reportId = `rpt_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const report = buildCrashAnalysisReport(bucket.entries, reportId);
  bucket.reports.unshift(report);
  if (bucket.reports.length > MAX_REPORTS_PER_USER) {
    bucket.reports = bucket.reports.slice(0, MAX_REPORTS_PER_USER);
  }
  bucket.updatedAt = new Date().toISOString();
  saveStore(store);
  return { success: true, report, state: buildPayload(bucket) };
}

export function deleteCrashReportForUser(
  userId: string,
  reportId: string
): { success: boolean; error?: string; state?: CrashStatePayload } {
  const store = loadStore();
  const bucket = getOrCreateUserBucket(store, userId);
  const prevLen = bucket.reports.length;
  bucket.reports = bucket.reports.filter((r) => r.id !== reportId);
  if (bucket.reports.length === prevLen) {
    return { success: false, error: 'Rapport introuvable.' };
  }
  bucket.updatedAt = new Date().toISOString();
  saveStore(store);
  return { success: true, state: buildPayload(bucket) };
}
