import fs from 'fs';
import path from 'path';
import { MatchData, MatchAiDetailedAnalysis } from '../types';
import { getMatchDeduplicationKey, getCanonicalTeamName } from '../utils/teamNormalizer';
import { isExcludedSpecialFixture } from '../utils/matchSelection';
import { saveToHistoryArchive } from './historyManager';

const DATA_DIR = path.join(process.cwd(), 'data');
const DAILY_HISTORY_FILE = path.join(DATA_DIR, 'daily_history.json');
const REAL_HISTORY_FILE = path.join(DATA_DIR, 'real_history.json');

export const HISTORY_TIMEZONE = 'Africa/Abidjan';

export interface DailyHistoryEntry extends MatchData {
  recordedAt: string;
  analyzedAt?: string;
  aiAnalyzed?: boolean;
  historyDay: string; // YYYY-MM-DD in Africa/Abidjan (UTC+0)
}

interface DailyHistoryStore {
  date: string; // YYYY-MM-DD in Africa/Abidjan (UTC+0)
  lastResetAt: string;
  resetCount: number;
  entries: DailyHistoryEntry[];
  futureScheduled: DailyHistoryEntry[];
}

export interface DailyHistorySnapshot {
  date: string;
  timezone: typeof HISTORY_TIMEZONE;
  lastResetAt: string;
  resetCount: number;
  nextResetAt: string;
  total: number;
  liveCount: number;
  upcomingCount: number;
  finishedCount: number;
  futureScheduledCount: number;
  entries: DailyHistoryEntry[];
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

/**
 * Date du jour au format YYYY-MM-DD dans le fuseau horaire Africa/Abidjan (UTC+0).
 */
export function getAbidjanTodayDateStr(nowInput: number | Date = Date.now()): string {
  const dateObj = nowInput instanceof Date ? nowInput : new Date(nowInput);
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: HISTORY_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(dateObj);
  } catch {
    return dateObj.toISOString().split('T')[0];
  }
}

/**
 * Calcule le prochain instant exact 00:00:01 Africa/Abidjan (UTC+0).
 * Côte d'Ivoire (Africa/Abidjan) est en UTC+0 toute l'année sans heure d'été.
 */
export function getNextMidnightAbidjanIso(nowMs: number = Date.now()): string {
  const todayStr = getAbidjanTodayDateStr(nowMs);
  const todayMidnightMs = Date.parse(`${todayStr}T00:00:00.000Z`);
  const nextMidnightMs = todayMidnightMs + 24 * 60 * 60 * 1000;
  return new Date(nextMidnightMs).toISOString();
}

function getMsUntilNextMidnightAbidjan(nowMs: number = Date.now()): number {
  const nextIso = getNextMidnightAbidjanIso(nowMs);
  const diff = Date.parse(nextIso) + 1000 - nowMs; // +1s marge de sécurité après 00:00:00
  return Math.max(2000, diff);
}

function buildEntryKey(match: Pick<MatchData, 'team1' | 'team2' | 'startDate'>): string {
  return `${getMatchDeduplicationKey(match.team1, match.team2)}__${match.startDate || ''}`;
}

function normalizeMatchDate(match: MatchData, fallbackDate: string): string {
  if (typeof match.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(match.startDate.trim())) {
    return match.startDate.trim();
  }
  if (typeof match.startTimestamp === 'number' && Number.isFinite(match.startTimestamp) && match.startTimestamp > 0) {
    return getAbidjanTodayDateStr(match.startTimestamp);
  }
  return fallbackDate;
}

function statusRank(status?: MatchData['status']): number {
  if (status === 'FINISHED') return 3;
  if (status === 'LIVE') return 2;
  return 1;
}

function mergeDailyEntry(existing: DailyHistoryEntry, incoming: DailyHistoryEntry): DailyHistoryEntry {
  const keepFinished = existing.status === 'FINISHED' && incoming.status !== 'FINISHED';
  const nextStatus = keepFinished
    ? 'FINISHED'
    : statusRank(incoming.status) >= statusRank(existing.status)
    ? incoming.status
    : existing.status;

  // Conserver les scores les plus complets
  const nextScore =
    incoming.score && (incoming.status === 'FINISHED' || incoming.status === 'LIVE' || !existing.score)
      ? incoming.score
      : existing.score;

  // Conserver la vraie prédiction IA existante si l'entrée entrante est moins complète ou verrouillée
  const incomingHasRealPred =
    Boolean(incoming.prediction) &&
    !incoming.predictionLocked &&
    Number(incoming.prediction?.confidence || 0) > 0;
  const existingHasRealPred =
    Boolean(existing.prediction) &&
    !existing.predictionLocked &&
    Number(existing.prediction?.confidence || 0) > 0;

  const nextPrediction = incomingHasRealPred
    ? incoming.prediction
    : existingHasRealPred
    ? existing.prediction
    : incoming.prediction || existing.prediction;

  return {
    ...existing,
    ...incoming,
    team1: getCanonicalTeamName(incoming.team1 || existing.team1),
    team2: getCanonicalTeamName(incoming.team2 || existing.team2),
    team1Logo: incoming.team1Logo || existing.team1Logo,
    team2Logo: incoming.team2Logo || existing.team2Logo,
    league: incoming.league || existing.league,
    startTime: incoming.startTime || existing.startTime,
    startTimestamp: incoming.startTimestamp || existing.startTimestamp,
    status: nextStatus,
    score: nextScore,
    odds: incoming.odds?.v1 ? incoming.odds : existing.odds,
    prediction: nextPrediction,
    predictionLocked: existingHasRealPred ? false : incoming.predictionLocked,
    aiAnalyzed: Boolean(existing.aiAnalyzed || incoming.aiAnalyzed),
    analyzedAt: incoming.analyzedAt || existing.analyzedAt,
    recordedAt: existing.recordedAt || incoming.recordedAt,
    historyDay: existing.historyDay || incoming.historyDay,
  };
}

let memoryStore: DailyHistoryStore | null = null;
let midnightTimeoutHandle: ReturnType<typeof setTimeout> | null = null;
let pollIntervalHandle: ReturnType<typeof setInterval> | null = null;

function createEmptyStore(todayStr: string, lastResetAt = new Date().toISOString(), resetCount = 0): DailyHistoryStore {
  return {
    date: todayStr,
    lastResetAt,
    resetCount,
    entries: [],
    futureScheduled: [],
  };
}

function persistStore(store: DailyHistoryStore): void {
  ensureDataDir();
  const tmpFile = `${DAILY_HISTORY_FILE}.tmp`;
  try {
    fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DAILY_HISTORY_FILE);
  } catch (err) {
    try {
      fs.writeFileSync(DAILY_HISTORY_FILE, JSON.stringify(store, null, 2), 'utf-8');
    } catch (innerErr) {
      console.error('Erreur écriture daily_history.json:', innerErr);
    }
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // ignore
    }
  }
}

function clearPreviousDayRealHistoryFile(todayStr: string): void {
  ensureDataDir();
  try {
    if (!fs.existsSync(REAL_HISTORY_FILE)) return;
    const raw = fs.readFileSync(REAL_HISTORY_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    const filtered = parsed.filter((m: any) => m && m.startDate === todayStr);
    if (filtered.length !== parsed.length) {
      fs.writeFileSync(REAL_HISTORY_FILE, JSON.stringify(filtered, null, 2), 'utf-8');
    }
  } catch {
    // ignore corrupt/locked file
  }
}

function loadStoreFromDisk(): DailyHistoryStore {
  const todayStr = getAbidjanTodayDateStr();
  ensureDataDir();
  if (!fs.existsSync(DAILY_HISTORY_FILE)) {
    const fresh = createEmptyStore(todayStr);
    persistStore(fresh);
    return fresh;
  }
  try {
    const raw = fs.readFileSync(DAILY_HISTORY_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && typeof parsed.date === 'string') {
      return {
        date: parsed.date,
        lastResetAt: typeof parsed.lastResetAt === 'string' ? parsed.lastResetAt : new Date().toISOString(),
        resetCount: Number.isFinite(parsed.resetCount) ? Number(parsed.resetCount) : 0,
        entries: Array.isArray(parsed.entries) ? parsed.entries : [],
        futureScheduled: Array.isArray(parsed.futureScheduled) ? parsed.futureScheduled : [],
      };
    }
  } catch (err) {
    console.warn('Erreur lecture daily_history.json, réinitialisation propre:', err);
  }
  const fallback = createEmptyStore(todayStr);
  persistStore(fallback);
  return fallback;
}

function getStore(): DailyHistoryStore {
  if (!memoryStore) {
    memoryStore = loadStoreFromDisk();
  }
  return memoryStore;
}

/**
 * Vérifie automatiquement si la journée Africa/Abidjan (UTC+0) a changé.
 * Si oui :
 *  - Archive les matchs terminés de la veille dans history_archive.json.
 *  - Supprime les matchs de la journée précédente de l'historique actif (compteur -> 0).
 *  - Conserve intactes les rencontres encore programmées pour des journées futures.
 */
export function checkAndResetDailyHistoryIfNeeded(nowMs: number = Date.now()): {
  wasReset: boolean;
  previousDate: string | null;
  currentDate: string;
} {
  const store = getStore();
  const currentDate = getAbidjanTodayDateStr(nowMs);

  if (store.date === currentDate) {
    // Nettoyer d'éventuels résidus hors date du jour dans entries sans réinitialiser
    const cleanedEntries = store.entries.filter((e) => e && e.startDate === currentDate && !isExcludedSpecialFixture(e));
    if (cleanedEntries.length !== store.entries.length) {
      store.entries = cleanedEntries;
      persistStore(store);
    }
    return { wasReset: false, previousDate: null, currentDate };
  }

  const previousDate = store.date;

  // 1. Archiver les matchs terminés de la journée précédente (pour les bilans mensuels / backtests)
  const finishedToArchive = store.entries.filter((e) => e.status === 'FINISHED' && e.score);
  if (finishedToArchive.length > 0) {
    try {
      saveToHistoryArchive(finishedToArchive);
    } catch {
      // non-blocking
    }
  }

  // 2. Préserver strictement les matchs programmés pour une journée future (startDate >= currentDate)
  // sans les mélanger dans l'historique vide du jour (qui démarre strictement à 0)
  const preservedFuture = store.futureScheduled.filter((m) => {
    if (!m || isExcludedSpecialFixture(m)) return false;
    return typeof m.startDate === 'string' && m.startDate >= currentDate;
  });

  // 3. Remise à zéro complète de l'historique quotidien à 00h00 (UTC+0)
  const nowIso = new Date(nowMs).toISOString();
  memoryStore = {
    date: currentDate,
    lastResetAt: nowIso,
    resetCount: (store.resetCount || 0) + 1,
    entries: [],
    futureScheduled: preservedFuture,
  };

  persistStore(memoryStore);
  clearPreviousDayRealHistoryFile(currentDate);

  console.log(
    `[DailyHistory] Réinitialisation automatique 00h00 UTC+0 : ${previousDate} -> ${currentDate} (historique remis à 0, ${preservedFuture.length} match(s) futur(s) conservé(s)).`
  );

  return { wasReset: true, previousDate, currentDate };
}

/**
 * Enregistre ou met à jour un match analysé par l'IA dans l'historique quotidien (ou futureScheduled si date > aujourd'hui).
 */
export function recordAnalyzedMatchInDailyHistory(
  match: MatchData,
  options?: { aiAnalyzed?: boolean; analyzedAt?: string; nowMs?: number }
): boolean {
  if (!match || !match.team1 || !match.team2) return false;
  if (isExcludedSpecialFixture(match)) return false;

  const nowMs = options?.nowMs ?? Date.now();
  checkAndResetDailyHistoryIfNeeded(nowMs);
  const store = getStore();
  const todayStr = store.date;
  const matchDate = normalizeMatchDate(match, todayStr);

  // Ne jamais ajouter un match d'une journée passée dans l'historique du jour
  if (matchDate < todayStr) {
    return false;
  }

  const nowIso = new Date(nowMs).toISOString();
  const entry: DailyHistoryEntry = {
    ...match,
    team1: getCanonicalTeamName(match.team1),
    team2: getCanonicalTeamName(match.team2),
    startDate: matchDate,
    recordedAt: nowIso,
    analyzedAt: options?.analyzedAt || nowIso,
    aiAnalyzed: options?.aiAnalyzed ?? true,
    historyDay: matchDate,
  };

  const targetKey = buildEntryKey(entry);
  let changed = false;

  if (matchDate === todayStr) {
    const idx = store.entries.findIndex((e) => buildEntryKey(e) === targetKey || (e.id && e.id === entry.id));
    if (idx >= 0) {
      store.entries[idx] = mergeDailyEntry(store.entries[idx], entry);
    } else {
      store.entries.unshift(entry);
    }
    // Retirer de futureScheduled s'il y était
    const nextFuture = store.futureScheduled.filter((f) => buildEntryKey(f) !== targetKey);
    if (nextFuture.length !== store.futureScheduled.length) {
      store.futureScheduled = nextFuture;
    }
    changed = true;
  } else {
    // Match programmé pour une journée future : sauvegarder sans mélanger avec la journée en cours
    const idx = store.futureScheduled.findIndex((e) => buildEntryKey(e) === targetKey || (e.id && e.id === entry.id));
    if (idx >= 0) {
      store.futureScheduled[idx] = mergeDailyEntry(store.futureScheduled[idx], entry);
    } else {
      store.futureScheduled.push(entry);
    }
    changed = true;
  }

  if (changed) {
    persistStore(store);
    if (entry.status === 'FINISHED' && entry.score && matchDate === todayStr) {
      try {
        saveToHistoryArchive([entry]);
      } catch {
        // non-blocking
      }
    }
  }

  return changed;
}

/**
 * Enregistre un lot de matchs (ex: la sélection intelligente des 20 matchs) en une seule écriture disque.
 */
export function recordAnalyzedMatchesBatch(
  matches: MatchData[],
  options?: { aiAnalyzed?: boolean; nowMs?: number }
): number {
  if (!Array.isArray(matches) || matches.length === 0) return 0;
  const nowMs = options?.nowMs ?? Date.now();
  checkAndResetDailyHistoryIfNeeded(nowMs);
  const store = getStore();
  const todayStr = store.date;
  const nowIso = new Date(nowMs).toISOString();

  let addedOrUpdated = 0;
  const todayIndexByKey = new Map<string, number>();
  const todayIndexById = new Map<string, number>();
  store.entries.forEach((e, idx) => {
    todayIndexByKey.set(buildEntryKey(e), idx);
    if (e.id) todayIndexById.set(e.id, idx);
  });

  const futureIndexByKey = new Map<string, number>();
  const futureIndexById = new Map<string, number>();
  store.futureScheduled.forEach((e, idx) => {
    futureIndexByKey.set(buildEntryKey(e), idx);
    if (e.id) futureIndexById.set(e.id, idx);
  });

  const finishedTodayForArchive: MatchData[] = [];

  for (let i = 0; i < matches.length; i++) {
    const match = matches[i];
    if (!match || !match.team1 || !match.team2) continue;
    if (isExcludedSpecialFixture(match)) continue;
    if (match.predictionLocked) continue;

    const matchDate = normalizeMatchDate(match, todayStr);
    if (matchDate < todayStr) continue;

    const entry: DailyHistoryEntry = {
      ...match,
      team1: getCanonicalTeamName(match.team1),
      team2: getCanonicalTeamName(match.team2),
      startDate: matchDate,
      recordedAt: nowIso,
      analyzedAt: nowIso,
      aiAnalyzed: options?.aiAnalyzed ?? true,
      historyDay: matchDate,
    };
    const key = buildEntryKey(entry);

    if (matchDate === todayStr) {
      const existingIdx = todayIndexByKey.has(key)
        ? todayIndexByKey.get(key)!
        : entry.id && todayIndexById.has(entry.id)
        ? todayIndexById.get(entry.id)!
        : -1;
      if (existingIdx >= 0) {
        store.entries[existingIdx] = mergeDailyEntry(store.entries[existingIdx], entry);
      } else {
        const newIdx = store.entries.length;
        store.entries.push(entry);
        todayIndexByKey.set(key, newIdx);
        if (entry.id) todayIndexById.set(entry.id, newIdx);
      }
      if (futureIndexByKey.has(key) || (entry.id && futureIndexById.has(entry.id))) {
        store.futureScheduled = store.futureScheduled.filter(
          (f) => buildEntryKey(f) !== key && (!entry.id || f.id !== entry.id)
        );
        futureIndexByKey.clear();
        futureIndexById.clear();
        store.futureScheduled.forEach((f, idx) => {
          futureIndexByKey.set(buildEntryKey(f), idx);
          if (f.id) futureIndexById.set(f.id, idx);
        });
      }
      if (entry.status === 'FINISHED' && entry.score) {
        finishedTodayForArchive.push(entry);
      }
      addedOrUpdated++;
    } else {
      const existingIdx = futureIndexByKey.has(key)
        ? futureIndexByKey.get(key)!
        : entry.id && futureIndexById.has(entry.id)
        ? futureIndexById.get(entry.id)!
        : -1;
      if (existingIdx >= 0) {
        store.futureScheduled[existingIdx] = mergeDailyEntry(store.futureScheduled[existingIdx], entry);
      } else {
        const newIdx = store.futureScheduled.length;
        store.futureScheduled.push(entry);
        futureIndexByKey.set(key, newIdx);
        if (entry.id) futureIndexById.set(entry.id, newIdx);
      }
      addedOrUpdated++;
    }
  }

  // Tri propre : EN DIRECT > À VENIR > TERMINÉ, puis heure de coup d'envoi
  const rankOrder = (s?: MatchData['status']) => (s === 'LIVE' ? 0 : s === 'UPCOMING' ? 1 : 2);
  store.entries.sort((a, b) => {
    const r = rankOrder(a.status) - rankOrder(b.status);
    if (r !== 0) return r;
    return (a.startTimestamp || 0) - (b.startTimestamp || 0);
  });

  if (addedOrUpdated > 0) {
    persistStore(store);
    if (finishedTodayForArchive.length > 0) {
      try {
        saveToHistoryArchive(finishedTodayForArchive);
      } catch {
        // non-blocking
      }
    }
  }

  return addedOrUpdated;
}

/**
 * Enregistre directement une analyse détaillée générée par /api/match-ai/analyze/:matchId.
 */
export function recordDetailedAiAnalysisInDailyHistory(
  match: MatchData,
  analysis: MatchAiDetailedAnalysis,
  nowMs: number = Date.now()
): boolean {
  if (!match || !analysis) return false;
  const enrichedMatch: MatchData = {
    ...match,
    team1: analysis.team1 || match.team1,
    team2: analysis.team2 || match.team2,
    league: analysis.league || match.league,
    startDate: analysis.startDate || match.startDate,
    startTime: analysis.startTime || match.startTime,
    status: analysis.status || match.status,
    predictionLocked: false,
    prediction: {
      ...(match.prediction || {
        badge: analysis.metrics.recommendedBet,
        confidence: analysis.metrics.confidencePercent,
        riskLevel: 'EQUILIBRE' as const,
        explanation: analysis.sections.aiPrediction || '',
      }),
      badge: analysis.metrics.prediction1?.label || analysis.metrics.recommendedBet || match.prediction?.badge || 'Analyse IA',
      confidence: analysis.metrics.confidencePercent || match.prediction?.confidence || 0,
      explanation: analysis.sections.aiPrediction || match.prediction?.explanation || '',
      secondaryBet: analysis.metrics.prediction2
        ? {
            label: analysis.metrics.prediction2.label,
            odd: analysis.metrics.prediction2.odd || 0,
            confidence: analysis.metrics.prediction2.probabilityPercent || analysis.metrics.confidencePercent || 0,
          }
        : match.prediction?.secondaryBet,
      topExactScore: analysis.metrics.probableScore
        ? {
            score: analysis.metrics.probableScore,
            probPercent: analysis.metrics.topExactScores?.[0]?.probPercent || 0,
            odd: analysis.metrics.topExactScores?.[0]?.odd || 0,
            isTop: true,
          }
        : match.prediction?.topExactScore,
      isAiCertified: true,
    },
  };
  return recordAnalyzedMatchInDailyHistory(enrichedMatch, {
    aiAnalyzed: true,
    analyzedAt: analysis.generatedAt,
    nowMs,
  });
}

/**
 * Met à jour uniquement le statut et le score des matchs déjà suivis dans l'historique du jour (sans ajouter de bruit).
 */
export function syncLiveScoresInDailyHistory(liveMatches: MatchData[], nowMs: number = Date.now()): void {
  if (!Array.isArray(liveMatches) || liveMatches.length === 0) return;
  checkAndResetDailyHistoryIfNeeded(nowMs);
  const store = getStore();
  if (store.entries.length === 0) return;

  const byKey = new Map<string, MatchData>();
  const byId = new Map<string, MatchData>();
  for (const lm of liveMatches) {
    if (!lm || isExcludedSpecialFixture(lm)) continue;
    byKey.set(buildEntryKey(lm), lm);
    if (lm.id) byId.set(lm.id, lm);
  }

  let updated = false;
  const newlyFinished: MatchData[] = [];

  for (let i = 0; i < store.entries.length; i++) {
    const existing = store.entries[i];
    const match = (existing.id && byId.get(existing.id)) || byKey.get(buildEntryKey(existing));
    if (!match) continue;

    const prevStatus = existing.status;
    const prevScore = existing.score ? `${existing.score.t1}-${existing.score.t2}` : '';
    const nextScore = match.score ? `${match.score.t1}-${match.score.t2}` : prevScore;
    if (match.status !== prevStatus || nextScore !== prevScore) {
      const merged: DailyHistoryEntry = {
        ...existing,
        status: statusRank(match.status) >= statusRank(existing.status) ? match.status : existing.status,
        score: match.score || existing.score,
        odds: match.odds?.v1 ? match.odds : existing.odds,
      };
      store.entries[i] = merged;
      updated = true;
      if (merged.status === 'FINISHED' && merged.score) {
        newlyFinished.push(merged);
      }
    }
  }

  if (updated) {
    persistStore(store);
    if (newlyFinished.length > 0) {
      try {
        saveToHistoryArchive(newlyFinished);
      } catch {
        // non-blocking
      }
    }
  }
}

/**
 * Retourne l'instantané complet de l'historique quotidien (exclusivement la journée en cours Africa/Abidjan).
 */
export function getDailyHistorySnapshot(nowMs: number = Date.now()): DailyHistorySnapshot {
  checkAndResetDailyHistoryIfNeeded(nowMs);
  const store = getStore();
  const todayStr = store.date;
  const entries = store.entries.filter((e) => e && e.startDate === todayStr && !isExcludedSpecialFixture(e));
  const futureCount = store.futureScheduled.filter((e) => e && e.startDate > todayStr && !isExcludedSpecialFixture(e)).length;

  return {
    date: todayStr,
    timezone: HISTORY_TIMEZONE,
    lastResetAt: store.lastResetAt,
    resetCount: store.resetCount,
    nextResetAt: getNextMidnightAbidjanIso(nowMs),
    total: entries.length,
    liveCount: entries.filter((e) => e.status === 'LIVE').length,
    upcomingCount: entries.filter((e) => e.status === 'UPCOMING').length,
    finishedCount: entries.filter((e) => e.status === 'FINISHED').length,
    futureScheduledCount: futureCount,
    entries,
  };
}

function scheduleExactMidnightReset(): void {
  if (midnightTimeoutHandle) {
    clearTimeout(midnightTimeoutHandle);
    midnightTimeoutHandle = null;
  }
  const waitMs = getMsUntilNextMidnightAbidjan();
  midnightTimeoutHandle = setTimeout(() => {
    try {
      checkAndResetDailyHistoryIfNeeded();
    } catch (err) {
      console.error('[DailyHistory] Erreur réinitialisation minuit:', err);
    } finally {
      scheduleExactMidnightReset();
    }
  }, waitMs);
  if (typeof midnightTimeoutHandle.unref === 'function') {
    midnightTimeoutHandle.unref();
  }
}

/**
 * Démarre le planificateur automatique de réinitialisation à 00h00 Africa/Abidjan (UTC+0).
 * Fonctionne même si aucun utilisateur n'ouvre l'application à minuit.
 */
export function startDailyHistoryAutoResetScheduler(): void {
  checkAndResetDailyHistoryIfNeeded();
  scheduleExactMidnightReset();

  if (pollIntervalHandle) {
    clearInterval(pollIntervalHandle);
    pollIntervalHandle = null;
  }
  // Filet de sécurité toutes les 30 secondes (ex: après redémarrage ou veille conteneur)
  pollIntervalHandle = setInterval(() => {
    try {
      checkAndResetDailyHistoryIfNeeded();
    } catch (err) {
      console.error('[DailyHistory] Erreur vérification périodique:', err);
    }
  }, 30_000);
  if (typeof pollIntervalHandle.unref === 'function') {
    pollIntervalHandle.unref();
  }
}

/**
 * Utilitaire de test interne pour recharger l'état mémoire depuis le disque.
 */
export function _resetMemoryCacheForTests(): void {
  memoryStore = null;
}
