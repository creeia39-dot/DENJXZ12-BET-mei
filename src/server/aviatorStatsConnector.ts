import fs from 'fs';
import path from 'path';
import {
  AviatorPeriodKey,
  AviatorStatsApiResponse,
  AviatorStatsBandItem,
  AviatorStatsDailyPoint,
  AviatorStatsPeakRecord,
  AviatorStatsPublicPayload,
  AviatorStatsWindow,
} from '../utils/aviatorEngineTypes';

export type CrashPublicSourceId = 'aviator' | 'jetx' | 'spaceman';

export interface CrashPublicSourceConfig {
  id: CrashPublicSourceId;
  label: string;
  sourceName: string;
  gameName: string;
  provider: string;
  url: string;
  allowedHost: string;
  cacheFileName: string;
}

// Sources publiques officielles CC BY 4.0 (aucune clé API ni token requis)
export const CRASH_PUBLIC_SOURCES: Record<CrashPublicSourceId, CrashPublicSourceConfig> = {
  aviator: {
    id: 'aviator',
    label: 'Aviator (Spribe)',
    sourceName: 'AviatorStats',
    gameName: 'Aviator',
    provider: 'Spribe',
    url: 'https://aviatorstats.com/api/v1/game.json',
    allowedHost: 'aviatorstats.com',
    cacheFileName: 'aviatorstats_cache.json',
  },
  jetx: {
    id: 'jetx',
    label: 'JetX (SmartSoft)',
    sourceName: 'JetXTracker',
    gameName: 'JetX',
    provider: 'SmartSoft Gaming',
    url: 'https://jetxtracker.com/api/v1/game.json',
    allowedHost: 'jetxtracker.com',
    cacheFileName: 'jetxtracker_cache.json',
  },
  spaceman: {
    id: 'spaceman',
    label: 'Spaceman (Pragmatic)',
    sourceName: 'SpacemanTracker',
    gameName: 'Spaceman',
    provider: 'Pragmatic Play',
    url: 'https://spacemantracker.com/api/v1/game.json',
    allowedHost: 'spacemantracker.com',
    cacheFileName: 'spacemantracker_cache.json',
  },
};

export const CRASH_PUBLIC_SOURCE_IDS: CrashPublicSourceId[] = ['aviator', 'jetx', 'spaceman'];

// Rétrocompatibilité export AviatorStats
export const AVIATOR_STATS_ENDPOINT = CRASH_PUBLIC_SOURCES.aviator.url;

const DATA_DIR = path.join(process.cwd(), 'data');

const FETCH_TIMEOUT_MS = 10000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024; // 2 Mo max
const CACHE_TTL_MS = 10 * 60 * 1000; // Actualisation auto toutes les 10 min
const MANUAL_REFRESH_COOLDOWN_MS = 30 * 1000; // Protection anti-spam (30 s)
const BACKGROUND_REFRESH_INTERVAL_MS = 15 * 60 * 1000; // Tâche de fond toutes les 15 min

const PERIOD_LABELS: Record<AviatorPeriodKey, string> = {
  '7d': '7 jours',
  '30d': '30 jours',
  '90d': '90 jours',
  all: 'Historique global',
};

interface CachedEnvelope {
  data: AviatorStatsPublicPayload;
  lastSuccessfulSyncAt: string;
  httpStatus: number | null;
  latencyMs: number | null;
}

interface SourceRuntimeSlot {
  inMemoryCache: CachedEnvelope | null;
  inFlightPromise: Promise<AviatorStatsApiResponse> | null;
  lastAttemptAtMs: number;
  lastAttemptIso: string | null;
  lastErrorMsg: string | null;
  lastHttpStatus: number | null;
  lastLatencyMs: number | null;
}

const runtimeSlots: Record<CrashPublicSourceId, SourceRuntimeSlot> = {
  aviator: createEmptySlot(),
  jetx: createEmptySlot(),
  spaceman: createEmptySlot(),
};

let backgroundTimerStarted = false;

function createEmptySlot(): SourceRuntimeSlot {
  return {
    inMemoryCache: null,
    inFlightPromise: null,
    lastAttemptAtMs: 0,
    lastAttemptIso: null,
    lastErrorMsg: null,
    lastHttpStatus: null,
    lastLatencyMs: null,
  };
}

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export function isCrashPublicSourceId(raw: unknown): raw is CrashPublicSourceId {
  return raw === 'aviator' || raw === 'jetx' || raw === 'spaceman';
}

function getCacheFilePath(cfg: CrashPublicSourceConfig): string {
  return path.join(DATA_DIR, cfg.cacheFileName);
}

function cleanText(raw: unknown, fallback: string, maxLen: number = 180): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLen);
  return cleaned || fallback;
}

function finiteNonNeg(raw: unknown, fallback: number = 0): number {
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function isValidIsoDate(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const d = new Date(`${raw}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime());
}

function formatMsSinceMidnightUtc(raw: unknown): { t: number | null; timeUtc: string | null } {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0 || num >= 86_400_000) {
    return { t: null, timeUtc: null };
  }
  const totalSec = Math.floor(num / 1000);
  const hh = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  return { t: Math.round(num), timeUtc: `${hh}:${mm}:${ss}` };
}

function normalizePeakRecord(raw: unknown): AviatorStatsPeakRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (!isValidIsoDate(obj.date)) return null;
  const m = Number(obj.m);
  if (!Number.isFinite(m) || m < 1 || m > 1_000_000) return null;
  const { t, timeUtc } = formatMsSinceMidnightUtc(obj.t);
  return {
    date: obj.date,
    t,
    timeUtc,
    m: Math.round(m * 100) / 100,
  };
}

function normalizeWindow(
  raw: unknown,
  period: AviatorPeriodKey,
  bandLabels: string[]
): AviatorStatsWindow | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const rounds = Math.round(finiteNonNeg(obj.rounds, -1));
  const days = Math.round(finiteNonNeg(obj.days, -1));
  if (rounds < 0 || days < 0) return null;

  const rawBands = Array.isArray(obj.bands) ? obj.bands : [];
  const rawBandsPct = Array.isArray(obj.bandsPct) ? obj.bandsPct : [];
  const bands: AviatorStatsBandItem[] = bandLabels.map((label, idx) => {
    const count = Math.round(finiteNonNeg(rawBands[idx], 0));
    const explicitPct = Number(rawBandsPct[idx]);
    const pct =
      Number.isFinite(explicitPct) && explicitPct >= 0 && explicitPct <= 100
        ? Math.round(explicitPct * 10) / 10
        : rounds > 0
        ? Math.round((count / rounds) * 1000) / 10
        : 0;
    return { label, count, percent: pct };
  });

  const peakHourRaw = Number(obj.peakHour);
  const peakHour =
    Number.isInteger(peakHourRaw) && peakHourRaw >= 0 && peakHourRaw <= 23
      ? peakHourRaw
      : null;

  return {
    period,
    label: PERIOD_LABELS[period],
    days,
    rounds,
    big: Math.round(finiteNonNeg(obj.big, 0)),
    bigRatePct: Math.round(finiteNonNeg(obj.bigRatePct, 0) * 10) / 10,
    avgMultiplier: Math.round(finiteNonNeg(obj.avgMultiplier, 0) * 100) / 100,
    bands,
    longestGap: Math.round(finiteNonNeg(obj.longestGap, 0)),
    peakHour,
    max: normalizePeakRecord(obj.max),
  };
}

function normalizePayload(
  raw: unknown,
  fetchedAt: string,
  cfg: CrashPublicSourceConfig
): AviatorStatsPublicPayload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  if (!obj.windows || typeof obj.windows !== 'object' || Array.isArray(obj.windows)) {
    return null;
  }
  const windowsObj = obj.windows as Record<string, unknown>;

  const rawLabels = Array.isArray(obj.band_labels) ? obj.band_labels : [];
  const bandLabels = rawLabels
    .map((l) => cleanText(l, '', 24))
    .filter(Boolean)
    .slice(0, 10);
  if (bandLabels.length === 0) return null;

  const w7 = normalizeWindow(windowsObj['7d'], '7d', bandLabels);
  const w30 = normalizeWindow(windowsObj['30d'], '30d', bandLabels);
  const w90 = normalizeWindow(windowsObj['90d'], '90d', bandLabels);
  const wAll = normalizeWindow(windowsObj['all'], 'all', bandLabels);

  if (!w7 || !w30 || !w90 || !wAll) return null;

  const metaObj =
    obj.meta && typeof obj.meta === 'object' && !Array.isArray(obj.meta)
      ? (obj.meta as Record<string, unknown>)
      : {};
  const gameObj =
    obj.game && typeof obj.game === 'object' && !Array.isArray(obj.game)
      ? (obj.game as Record<string, unknown>)
      : {};
  const recordsObj =
    obj.records && typeof obj.records === 'object' && !Array.isArray(obj.records)
      ? (obj.records as Record<string, unknown>)
      : {};

  const sourceKind = cleanText(metaObj.source, 'simulation', 40).toLowerCase();
  const generatedRaw = typeof metaObj.generated_at === 'string' ? metaObj.generated_at : null;
  const generatedDate = generatedRaw ? new Date(generatedRaw) : null;
  const generatedAt =
    generatedDate && !Number.isNaN(generatedDate.getTime()) ? generatedDate.toISOString() : null;

  const dailyRaw = Array.isArray(obj.daily) ? obj.daily : [];
  const daily: AviatorStatsDailyPoint[] = [];
  for (const item of dailyRaw.slice(-365)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const d = item as Record<string, unknown>;
    if (!isValidIsoDate(d.date)) continue;
    const rounds = Math.round(finiteNonNeg(d.rounds, 0));
    const big = Math.round(finiteNonNeg(d.big, 0));
    const max = Math.round(finiteNonNeg(d.max, 0) * 100) / 100;
    const [, mm, dd] = d.date.split('-');
    const { timeUtc } = formatMsSinceMidnightUtc(d.maxT);
    daily.push({
      date: d.date,
      label: `${dd}/${mm}`,
      rounds,
      big,
      bigRatePct: rounds > 0 ? Math.round((big / rounds) * 1000) / 10 : 0,
      max,
      maxTimeUtc: timeUtc,
    });
  }
  daily.sort((a, b) => a.date.localeCompare(b.date));

  const monthlyBest = (Array.isArray(recordsObj.monthly_best) ? recordsObj.monthly_best : [])
    .map(normalizePeakRecord)
    .filter((x): x is AviatorStatsPeakRecord => x !== null)
    .slice(0, 24);

  const top = (Array.isArray(recordsObj.top) ? recordsObj.top : [])
    .map(normalizePeakRecord)
    .filter((x): x is AviatorStatsPeakRecord => x !== null)
    .slice(0, 50);

  return {
    sourceUrl: cfg.url,
    fetchedAt,
    meta: {
      source: sourceKind,
      isModeled: sourceKind.includes('simulat') || sourceKind.includes('model'),
      disclaimer: cleanText(
        metaObj.disclaimer,
        'Échantillon statistique modélisé dérivé du RTP théorique publié. Ce ne sont pas des résultats observés sur un casino ou sur 1xBet.',
        280
      ),
      license: cleanText(metaObj.license, 'CC BY 4.0', 40),
      modelVersion: cleanText(metaObj.model_version, 'v3', 24),
      generatedAt,
    },
    game: {
      slug: cleanText(gameObj.slug, cfg.id, 32),
      name: cleanText(gameObj.name, cfg.gameName, 48),
      provider: cleanText(gameObj.provider, cfg.provider, 48),
      kind: cleanText(gameObj.kind, 'crash', 24),
      theoreticalRtpPct: Math.round(finiteNonNeg(gameObj.theoretical_rtp_pct, 97) * 100) / 100,
      maxMultiplier: Math.round(finiteNonNeg(gameObj.max_multiplier, 10000) * 100) / 100,
    },
    bigThreshold: Math.round(finiteNonNeg(obj.big_threshold, 10) * 100) / 100,
    bandLabels,
    firstDay: isValidIsoDate(obj.first_day) ? obj.first_day : daily[0]?.date || null,
    lastDay: isValidIsoDate(obj.last_day) ? obj.last_day : daily[daily.length - 1]?.date || null,
    windows: {
      '7d': w7,
      '30d': w30,
      '90d': w90,
      all: wAll,
    },
    records: {
      monthlyBest,
      top,
    },
    daily,
  };
}

function loadDiskCache(cfg: CrashPublicSourceConfig): CachedEnvelope | null {
  try {
    const file = getCacheFilePath(cfg);
    if (!fs.existsSync(file)) return null;
    const raw = fs.readFileSync(file, 'utf-8');
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      parsed.data &&
      typeof parsed.lastSuccessfulSyncAt === 'string'
    ) {
      return parsed as CachedEnvelope;
    }
  } catch (err) {
    console.warn(`[CrashPublic:${cfg.id}] Lecture cache disque impossible:`, err);
  }
  return null;
}

function saveDiskCache(cfg: CrashPublicSourceConfig, envelope: CachedEnvelope): void {
  try {
    const file = getCacheFilePath(cfg);
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(envelope, null, 2), 'utf-8');
    fs.renameSync(tmp, file);
  } catch (err) {
    console.warn(`[CrashPublic:${cfg.id}] Sauvegarde cache disque impossible:`, err);
  }
}

function getCurrentCache(cfg: CrashPublicSourceConfig): CachedEnvelope | null {
  const slot = runtimeSlots[cfg.id];
  if (!slot.inMemoryCache) {
    slot.inMemoryCache = loadDiskCache(cfg);
  }
  return slot.inMemoryCache;
}

function buildResponseFromCache(
  cfg: CrashPublicSourceConfig,
  slot: SourceRuntimeSlot,
  cache: CachedEnvelope | null,
  options: {
    status: 'CONNECTED' | 'DEGRADED' | 'UNAVAILABLE';
    isStale: boolean;
    cached: boolean;
    error: string | null;
    latencyMs: number | null;
    httpStatus: number | null;
  }
): AviatorStatsApiResponse {
  const nowIso = slot.lastAttemptIso || new Date().toISOString();
  const nextRefreshMs =
    cache && !options.isStale
      ? new Date(cache.lastSuccessfulSyncAt).getTime() + CACHE_TTL_MS
      : Date.now() + MANUAL_REFRESH_COOLDOWN_MS;
  return {
    success: Boolean(cache?.data),
    status: options.status,
    isStale: options.isStale,
    cached: options.cached,
    sourceUrl: cfg.url,
    lastAttemptAt: nowIso,
    lastSuccessfulSyncAt: cache?.lastSuccessfulSyncAt || null,
    nextRefreshAt: new Date(nextRefreshMs).toISOString(),
    latencyMs: options.latencyMs,
    httpStatus: options.httpStatus,
    error: options.error,
    data: cache?.data || null,
  };
}

async function fetchUpstream(cfg: CrashPublicSourceConfig): Promise<AviatorStatsApiResponse> {
  const slot = runtimeSlots[cfg.id];
  const started = Date.now();
  const attemptIso = new Date(started).toISOString();
  slot.lastAttemptAtMs = started;
  slot.lastAttemptIso = attemptIso;

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(cfg.url);
  } catch {
    slot.lastErrorMsg = `URL ${cfg.sourceName} invalide.`;
    return buildResponseFromCache(cfg, slot, getCurrentCache(cfg), {
      status: getCurrentCache(cfg) ? 'DEGRADED' : 'UNAVAILABLE',
      isStale: Boolean(getCurrentCache(cfg)),
      cached: Boolean(getCurrentCache(cfg)),
      error: slot.lastErrorMsg,
      latencyMs: 0,
      httpStatus: null,
    });
  }

  if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname.toLowerCase() !== cfg.allowedHost) {
    slot.lastErrorMsg = `Domaine ${cfg.sourceName} non autorisé.`;
    return buildResponseFromCache(cfg, slot, null, {
      status: 'UNAVAILABLE',
      isStale: false,
      cached: false,
      error: slot.lastErrorMsg,
      latencyMs: 0,
      httpStatus: null,
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(parsedUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'DENJXZ12-BET-CrashStats/1.0',
      },
    });
    const latencyMs = Date.now() - started;
    slot.lastLatencyMs = latencyMs;
    slot.lastHttpStatus = res.status;

    if (res.status >= 300 && res.status < 400) {
      slot.lastErrorMsg = `La source ${cfg.sourceName} a retourné une redirection inattendue (HTTP ${res.status}).`;
    } else if (res.status === 429) {
      slot.lastErrorMsg = `La source ${cfg.sourceName} limite temporairement les requêtes (HTTP 429).`;
    } else if (!res.ok) {
      slot.lastErrorMsg = `La source ${cfg.sourceName} est actuellement indisponible (HTTP ${res.status}).`;
    } else {
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        slot.lastErrorMsg = `La réponse reçue depuis ${cfg.sourceName} n’est pas un JSON valide.`;
      } else {
        const contentLen = Number(res.headers.get('content-length') || 0);
        if (contentLen > MAX_RESPONSE_BYTES) {
          slot.lastErrorMsg = `La réponse ${cfg.sourceName} dépasse la taille maximale autorisée.`;
        } else {
          const text = await res.text();
          if (text.length > MAX_RESPONSE_BYTES) {
            slot.lastErrorMsg = `La réponse ${cfg.sourceName} dépasse la taille maximale autorisée.`;
          } else {
            let rawJson: unknown;
            try {
              rawJson = JSON.parse(text);
            } catch {
              rawJson = null;
            }
            const normalized = normalizePayload(rawJson, attemptIso, cfg);
            if (!normalized) {
              slot.lastErrorMsg = `Format de données ${cfg.sourceName} incomplet ou modifié : aucune donnée inventée.`;
            } else {
              const envelope: CachedEnvelope = {
                data: normalized,
                lastSuccessfulSyncAt: attemptIso,
                httpStatus: res.status,
                latencyMs,
              };
              slot.inMemoryCache = envelope;
              slot.lastErrorMsg = null;
              saveDiskCache(cfg, envelope);
              return buildResponseFromCache(cfg, slot, envelope, {
                status: 'CONNECTED',
                isStale: false,
                cached: false,
                error: null,
                latencyMs,
                httpStatus: res.status,
              });
            }
          }
        }
      }
    }
  } catch (err: any) {
    slot.lastLatencyMs = Date.now() - started;
    slot.lastHttpStatus = null;
    if (err?.name === 'AbortError') {
      slot.lastErrorMsg = `Délai de connexion dépassé lors de la récupération de ${cfg.sourceName}.`;
    } else {
      slot.lastErrorMsg = `Impossible de joindre la source publique ${cfg.sourceName} (réseau indisponible).`;
    }
  } finally {
    clearTimeout(timer);
  }

  const fallback = getCurrentCache(cfg);
  return buildResponseFromCache(cfg, slot, fallback, {
    status: fallback ? 'DEGRADED' : 'UNAVAILABLE',
    isStale: Boolean(fallback),
    cached: Boolean(fallback),
    error: slot.lastErrorMsg || `Source ${cfg.sourceName} indisponible.`,
    latencyMs: slot.lastLatencyMs,
    httpStatus: slot.lastHttpStatus,
  });
}

/**
 * Retourne automatiquement les statistiques publiques d'un jeu Crash (Aviator, JetX ou Spaceman).
 * Aucune clé API ni token requis.
 */
export async function getCrashPublicSourceData(
  sourceId: CrashPublicSourceId,
  options?: { forceRefresh?: boolean }
): Promise<AviatorStatsApiResponse> {
  const cfg = CRASH_PUBLIC_SOURCES[sourceId];
  const slot = runtimeSlots[sourceId];
  const forceRefresh = Boolean(options?.forceRefresh);
  const now = Date.now();
  const cache = getCurrentCache(cfg);
  const cacheAgeMs = cache
    ? now - new Date(cache.lastSuccessfulSyncAt).getTime()
    : Number.POSITIVE_INFINITY;

  const canBypassCache =
    !cache ||
    cacheAgeMs >= CACHE_TTL_MS ||
    (forceRefresh && now - slot.lastAttemptAtMs >= MANUAL_REFRESH_COOLDOWN_MS);

  if (!canBypassCache && cache) {
    return buildResponseFromCache(cfg, slot, cache, {
      status: slot.lastErrorMsg ? 'DEGRADED' : 'CONNECTED',
      isStale: Boolean(slot.lastErrorMsg) || cacheAgeMs >= CACHE_TTL_MS,
      cached: true,
      error: slot.lastErrorMsg,
      latencyMs: slot.lastLatencyMs ?? cache.latencyMs,
      httpStatus: slot.lastHttpStatus ?? cache.httpStatus,
    });
  }

  if (!slot.inFlightPromise) {
    slot.inFlightPromise = fetchUpstream(cfg).finally(() => {
      slot.inFlightPromise = null;
    });
  }
  return slot.inFlightPromise;
}

/**
 * Retourne toutes les sources publiques Crash vérifiées (Aviator, JetX, Spaceman).
 */
export async function getAllCrashPublicSourcesData(options?: {
  forceRefresh?: boolean;
}): Promise<{
  success: boolean;
  connectedCount: number;
  totalSources: number;
  sources: Record<CrashPublicSourceId, AviatorStatsApiResponse>;
  catalog: CrashPublicSourceConfig[];
}> {
  const results = await Promise.all(
    CRASH_PUBLIC_SOURCE_IDS.map(async (id) => ({
      id,
      res: await getCrashPublicSourceData(id, options),
    }))
  );

  const sources = {} as Record<CrashPublicSourceId, AviatorStatsApiResponse>;
  let connectedCount = 0;
  for (const { id, res } of results) {
    sources[id] = res;
    if (res.data) connectedCount += 1;
  }

  return {
    success: connectedCount > 0,
    connectedCount,
    totalSources: CRASH_PUBLIC_SOURCE_IDS.length,
    sources,
    catalog: CRASH_PUBLIC_SOURCE_IDS.map((id) => CRASH_PUBLIC_SOURCES[id]),
  };
}

/**
 * Wrapper rétrocompatible pour AviatorStats seul.
 */
export async function getAviatorStatsPublicData(options?: {
  forceRefresh?: boolean;
}): Promise<AviatorStatsApiResponse> {
  return getCrashPublicSourceData('aviator', options);
}

/**
 * Lance l'actualisation automatique en arrière-plan des 3 sources publiques Crash.
 */
export function startAviatorStatsAutoRefresh(): void {
  if (backgroundTimerStarted) return;
  backgroundTimerStarted = true;

  const refreshAll = () => {
    void Promise.allSettled(
      CRASH_PUBLIC_SOURCE_IDS.map((id) => getCrashPublicSourceData(id, { forceRefresh: false }))
    );
  };

  refreshAll();
  const timer = setInterval(refreshAll, BACKGROUND_REFRESH_INTERVAL_MS);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }
}
