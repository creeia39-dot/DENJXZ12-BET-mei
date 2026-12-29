import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  AVIATOR_EDUCATIONAL_NOTICE,
  AviatorAvailabilitySample,
  AviatorConnectionStatus,
  AviatorOverviewPayload,
  AviatorPeriodKey,
  AviatorReliabilityLevel,
  AviatorRoundRecord,
  AviatorSourceDescriptor,
  AviatorSyncLogEntry,
  AviatorTableAnalysisPayload,
  AviatorTableSummary,
  auditAndCleanTableRecords,
  buildTableSummary,
  computeAviatorAiAnalysis,
  computeAviatorPeriodStats,
  filterRecordsByPeriod,
} from '../utils/aviatorEngineTypes';
import { getCrashStateForUser } from './crashEngine';
import {
  AVIATOR_STATS_ENDPOINT,
  getAviatorStatsPublicData,
  getCrashPublicSourceData,
} from './aviatorStatsConnector';

const DATA_DIR = path.join(process.cwd(), 'data');
const AVIATOR_STORE_FILE = path.join(DATA_DIR, 'aviator_engine.json');

const MAX_RECORDS_PER_USER = 5000;
const MAX_IMPORT_BATCH = 2000;
const MAX_SYNC_LOGS = 120;
const MAX_AVAILABILITY_SAMPLES = 20;
const PROBE_TIMEOUT_MS = 4000;
const AUTO_PROBE_COOLDOWN_MS = 5 * 60 * 1000;

// Liste blanche stricte d'hôtes publics pour éviter tout accès non autorisé / SSRF
const ALLOWED_PROBE_HOSTS = new Set<string>([
  'aviatorstats.com',
  'www.aviatorstats.com',
  '1xbet.ci',
  '888starz.bet',
]);

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

interface SourceRuntimeState {
  connectionStatus: AviatorConnectionStatus;
  statusLabel: string;
  lastSyncAt: string | null;
  lastError: string | null;
  reliabilityLevel: AviatorReliabilityLevel;
  availabilityHistory: AviatorAvailabilitySample[];
}

interface UserAviatorBucket {
  records: AviatorRoundRecord[];
  updatedAt: string;
}

interface AviatorStoreSchema {
  sourceStates: Record<string, SourceRuntimeState>;
  syncLogs: AviatorSyncLogEntry[];
  userBuckets: Record<string, UserAviatorBucket>;
  lastGlobalSyncAt: string | null;
}

export interface AviatorProbeResult {
  connectionStatus: AviatorConnectionStatus;
  statusLabel: string;
  reliabilityLevel: AviatorReliabilityLevel;
  latencyMs: number | null;
  httpStatus: number | null;
  reason: string;
  fetchedRecords?: AviatorRoundRecord[];
}

/**
 * Interface d'adaptateur extensible pour ajouter de futurs fournisseurs officiels
 * sans modifier le moteur central.
 */
export interface AviatorSourceAdapter {
  id: string;
  name: string;
  category: AviatorSourceDescriptor['category'];
  description: string;
  officialDomain: string | null;
  requiresPrivateAuth: boolean;
  defaultReliability: AviatorReliabilityLevel;
  probe(userId: string): Promise<AviatorProbeResult>;
}

function defaultStore(): AviatorStoreSchema {
  return {
    sourceStates: {},
    syncLogs: [],
    userBuckets: {},
    lastGlobalSyncAt: null,
  };
}

function loadStore(): AviatorStoreSchema {
  try {
    if (!fs.existsSync(AVIATOR_STORE_FILE)) return defaultStore();
    const raw = fs.readFileSync(AVIATOR_STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return {
        sourceStates: parsed.sourceStates && typeof parsed.sourceStates === 'object' ? parsed.sourceStates : {},
        syncLogs: Array.isArray(parsed.syncLogs) ? parsed.syncLogs : [],
        userBuckets: parsed.userBuckets && typeof parsed.userBuckets === 'object' ? parsed.userBuckets : {},
        lastGlobalSyncAt: typeof parsed.lastGlobalSyncAt === 'string' ? parsed.lastGlobalSyncAt : null,
      };
    }
  } catch (err) {
    console.warn('[AviatorEngine] Erreur lecture aviator_engine.json:', err);
  }
  return defaultStore();
}

function saveStore(store: AviatorStoreSchema): void {
  try {
    const tmpFile = `${AVIATOR_STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tmpFile, AVIATOR_STORE_FILE);
  } catch (err) {
    console.error('[AviatorEngine] Erreur écriture aviator_engine.json:', err);
  }
}

function appendSyncLog(
  store: AviatorStoreSchema,
  entry: Omit<AviatorSyncLogEntry, 'id' | 'timestamp'>
): void {
  store.syncLogs.unshift({
    id: `avlog_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (store.syncLogs.length > MAX_SYNC_LOGS) {
    store.syncLogs = store.syncLogs.slice(0, MAX_SYNC_LOGS);
  }
}

function getSafeUserBucket(store: AviatorStoreSchema, userId: string): UserAviatorBucket {
  const safeId = String(userId || '').trim();
  if (!store.userBuckets[safeId]) {
    store.userBuckets[safeId] = { records: [], updatedAt: new Date().toISOString() };
  }
  if (!Array.isArray(store.userBuckets[safeId].records)) {
    store.userBuckets[safeId].records = [];
  }
  return store.userBuckets[safeId];
}

/**
 * Requête HTTP sécurisée strictement limitée aux hôtes publics autorisés.
 * Ne tente jamais de contourner une authentification ou un défi Cloudflare.
 */
async function probeAllowlistedJsonUrl(urlStr: string): Promise<{
  ok: boolean;
  httpStatus: number | null;
  latencyMs: number;
  reason: string;
  json?: any;
}> {
  const started = Date.now();
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    return { ok: false, httpStatus: null, latencyMs: 0, reason: 'URL invalide.' };
  }
  if (parsed.protocol !== 'https:' || !ALLOWED_PROBE_HOSTS.has(parsed.hostname.toLowerCase())) {
    return { ok: false, httpStatus: null, latencyMs: 0, reason: 'Domaine non autorisé.' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const res = await fetch(parsed.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'DENJXZ12-BET-AviatorStatsCheck/1.0',
      },
    });
    const latencyMs = Date.now() - started;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();

    if (res.status >= 300 && res.status < 400) {
      return {
        ok: false,
        httpStatus: res.status,
        latencyMs,
        reason: 'Redirection détectée : aucun flux JSON public ouvert.',
      };
    }
    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        httpStatus: res.status,
        latencyMs,
        reason: 'Accès protégé ou authentification privée requise.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        httpStatus: res.status,
        latencyMs,
        reason: `Endpoint public indisponible (HTTP ${res.status}).`,
      };
    }
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        httpStatus: res.status,
        latencyMs,
        reason: 'Réponse non JSON (HTML ou page protégée ignorée).',
      };
    }
    const json = await res.json();
    return { ok: true, httpStatus: res.status, latencyMs, reason: 'Réponse JSON publique valide.', json };
  } catch (err: any) {
    const latencyMs = Date.now() - started;
    const msg = err?.name === 'AbortError' ? 'Délai dépassé (timeout).' : 'Source injoignable.';
    return { ok: false, httpStatus: null, latencyMs, reason: msg };
  } finally {
    clearTimeout(timeout);
  }
}

// =====================================================================
// REGISTRE EXTENSIBLE DES ADAPTATEURS AVIATOR
// =====================================================================
const adapterRegistry: AviatorSourceAdapter[] = [
  {
    id: 'aviatorstats',
    name: 'AviatorStats',
    category: 'PUBLIC_STATS',
    description: 'Source publique agrégée (api/v1/game.json, licence CC BY 4.0, aucune clé API). Statistiques MODÉLISÉES basées sur le RTP théorique 97% — distinctes des vrais résultats 1xBet.',
    officialDomain: 'https://aviatorstats.com',
    requiresPrivateAuth: false,
    defaultReliability: 'MOYENNE',
    async probe() {
      const res = await getAviatorStatsPublicData({ forceRefresh: false });
      if (res.data) {
        const allWin = res.data.windows.all;
        const isFresh = res.status === 'CONNECTED' && !res.isStale;
        return {
          connectionStatus: isFresh ? 'CONNECTED' : 'DEGRADED',
          statusLabel: isFresh ? 'Connectée (modélisée)' : 'En cache (source instable)',
          reliabilityLevel: 'MOYENNE',
          latencyMs: res.latencyMs,
          httpStatus: res.httpStatus,
          reason: isFresh
            ? `${allWin.rounds.toLocaleString('fr-FR')} vols modélisés chargés (${allWin.days} jours, modèle ${res.data.meta.modelVersion}, RTP ${res.data.game.theoreticalRtpPct}%). Ce ne sont pas des vols réels 1xBet.`
            : `${res.error || 'Source temporairement indisponible.'} Dernières données en cache conservées (${allWin.rounds.toLocaleString('fr-FR')} vols modélisés).`,
        };
      }
      return {
        connectionStatus: 'UNAVAILABLE',
        statusLabel: 'Indisponible',
        reliabilityLevel: 'NON_VÉRIFIÉE',
        latencyMs: res.latencyMs,
        httpStatus: res.httpStatus,
        reason: res.error || 'Source publique AviatorStats temporairement indisponible.',
      };
    },
  },
  {
    id: 'jetxtracker',
    name: 'JetXTracker (JetX)',
    category: 'PUBLIC_STATS',
    description: 'Source publique agrégée JetX (SmartSoft, licence CC BY 4.0, aucune clé API). Statistiques MODÉLISÉES RTP 97% — distinctes des vrais résultats 1xBet.',
    officialDomain: 'https://jetxtracker.com',
    requiresPrivateAuth: false,
    defaultReliability: 'MOYENNE',
    async probe() {
      const res = await getCrashPublicSourceData('jetx', { forceRefresh: false });
      if (res.data) {
        const allWin = res.data.windows.all;
        const isFresh = res.status === 'CONNECTED' && !res.isStale;
        return {
          connectionStatus: isFresh ? 'CONNECTED' : 'DEGRADED',
          statusLabel: isFresh ? 'Connectée (modélisée)' : 'En cache (source instable)',
          reliabilityLevel: 'MOYENNE',
          latencyMs: res.latencyMs,
          httpStatus: res.httpStatus,
          reason: isFresh
            ? `${allWin.rounds.toLocaleString('fr-FR')} vols JetX modélisés (${allWin.days} jours, RTP ${res.data.game.theoreticalRtpPct}%).`
            : `${res.error || 'Source temporairement indisponible.'} Cache conservé.`,
        };
      }
      return {
        connectionStatus: 'UNAVAILABLE',
        statusLabel: 'Indisponible',
        reliabilityLevel: 'NON_VÉRIFIÉE',
        latencyMs: res.latencyMs,
        httpStatus: res.httpStatus,
        reason: res.error || 'Source publique JetXTracker indisponible.',
      };
    },
  },
  {
    id: 'spacemantracker',
    name: 'SpacemanTracker (Spaceman)',
    category: 'PUBLIC_STATS',
    description: 'Source publique agrégée Spaceman (Pragmatic Play, licence CC BY 4.0, aucune clé API). Statistiques MODÉLISÉES RTP 96.5% — distinctes des vrais résultats 1xBet.',
    officialDomain: 'https://spacemantracker.com',
    requiresPrivateAuth: false,
    defaultReliability: 'MOYENNE',
    async probe() {
      const res = await getCrashPublicSourceData('spaceman', { forceRefresh: false });
      if (res.data) {
        const allWin = res.data.windows.all;
        const isFresh = res.status === 'CONNECTED' && !res.isStale;
        return {
          connectionStatus: isFresh ? 'CONNECTED' : 'DEGRADED',
          statusLabel: isFresh ? 'Connectée (modélisée)' : 'En cache (source instable)',
          reliabilityLevel: 'MOYENNE',
          latencyMs: res.latencyMs,
          httpStatus: res.httpStatus,
          reason: isFresh
            ? `${allWin.rounds.toLocaleString('fr-FR')} vols Spaceman modélisés (${allWin.days} jours, RTP ${res.data.game.theoreticalRtpPct}%).`
            : `${res.error || 'Source temporairement indisponible.'} Cache conservé.`,
        };
      }
      return {
        connectionStatus: 'UNAVAILABLE',
        statusLabel: 'Indisponible',
        reliabilityLevel: 'NON_VÉRIFIÉE',
        latencyMs: res.latencyMs,
        httpStatus: res.httpStatus,
        reason: res.error || 'Source publique SpacemanTracker indisponible.',
      };
    },
  },
  {
    id: '1xbet',
    name: '1xBet (Aviator / Crash)',
    category: 'BOOKMAKER_OFFICIAL',
    description: 'Connecteur officiel réservé uniquement si une API publique autorisée sans authentification privée est exposée.',
    officialDomain: 'https://1xbet.ci',
    requiresPrivateAuth: true,
    defaultReliability: 'NON_VÉRIFIÉE',
    async probe() {
      const check = await probeAllowlistedJsonUrl('https://1xbet.ci/service-api/Games/GetCrashHistory?lng=fr');
      return {
        connectionStatus: 'UNAVAILABLE',
        statusLabel: 'Accès non disponible',
        reliabilityLevel: 'NON_VÉRIFIÉE',
        latencyMs: check.latencyMs,
        httpStatus: check.httpStatus,
        reason: 'Aucune API publique Aviator ouverte : flux opérateur privé nécessitant une session authentifiée.',
      };
    },
  },
  {
    id: '888starz',
    name: '888Starz (Aviator)',
    category: 'BOOKMAKER_OFFICIAL',
    description: 'Connecteur officiel réservé uniquement si une API publique autorisée sans authentification privée est exposée.',
    officialDomain: 'https://888starz.bet',
    requiresPrivateAuth: true,
    defaultReliability: 'NON_VÉRIFIÉE',
    async probe() {
      return {
        connectionStatus: 'UNAVAILABLE',
        statusLabel: 'Accès non disponible',
        reliabilityLevel: 'NON_VÉRIFIÉE',
        latencyMs: null,
        httpStatus: null,
        reason: 'Aucune API publique Aviator officielle fournie par 888Starz / Spribe (accès B2B privé uniquement).',
      };
    },
  },
  {
    id: 'authorized_import',
    name: 'Importation historique autorisée',
    category: 'AUTHORIZED_IMPORT',
    description: 'Import direct CSV, JSON ou liste texte de vos historiques autorisés (aucune clé API requise).',
    officialDomain: null,
    requiresPrivateAuth: false,
    defaultReliability: 'HAUTE',
    async probe(userId: string) {
      const store = loadStore();
      const bucket = store.userBuckets[userId];
      const count = bucket?.records?.filter((r) => r.sourceId === 'authorized_import').length || 0;
      return {
        connectionStatus: 'CONNECTED',
        statusLabel: 'Connectée',
        reliabilityLevel: 'HAUTE',
        latencyMs: 1,
        httpStatus: 200,
        reason: count > 0 ? `Source locale prête (${count} enregistrement(s) importé(s)).` : 'Source locale prête pour importation CSV / JSON / Texte.',
      };
    },
  },
  {
    id: 'crash_local_history',
    name: 'Historique local DENJXZ12 BET',
    category: 'LOCAL_HISTORY',
    description: 'Synchronisation automatique en lecture seule avec vos multiplicateurs enregistrés dans Pronostics Crash.',
    officialDomain: null,
    requiresPrivateAuth: false,
    defaultReliability: 'HAUTE',
    async probe(userId: string) {
      const state = getCrashStateForUser(userId);
      const count = state.entries.length;
      return {
        connectionStatus: 'CONNECTED',
        statusLabel: 'Connectée',
        reliabilityLevel: 'HAUTE',
        latencyMs: 1,
        httpStatus: 200,
        reason: count > 0 ? `Synchronisée avec ${count} tour(s) réels enregistrés.` : 'Connectée (en attente de multiplicateurs dans Pronostics Crash).',
      };
    },
  },
];

/**
 * Permet d'enregistrer ultérieurement un nouvel adaptateur officiel.
 */
export function registerAviatorAdapter(adapter: AviatorSourceAdapter): void {
  const idx = adapterRegistry.findIndex((a) => a.id === adapter.id);
  if (idx >= 0) adapterRegistry[idx] = adapter;
  else adapterRegistry.push(adapter);
}

/**
 * Récupère tous les enregistrements bruts disponibles pour un utilisateur
 * (strictement séparés par tableId).
 */
function gatherUserRecords(store: AviatorStoreSchema, userId: string): AviatorRoundRecord[] {
  const bucket = store.userBuckets[userId];
  const imported = Array.isArray(bucket?.records) ? [...bucket.records] : [];

  // Miroir lecture seule de l'historique réel Pronostics Crash (table distincte !)
  const crashState = getCrashStateForUser(userId);
  const localCrashRecords: AviatorRoundRecord[] = crashState.entries.map((entry) => ({
    id: `local_${entry.id}`,
    sourceId: 'crash_local_history',
    tableId: 'denjxz12_local_crash',
    tableLabel: 'Pronostics Crash (local)',
    multiplier: entry.value,
    timestamp: entry.createdAt,
    roundRef: entry.id,
    provenance: 'LOCAL_HISTORY',
    importedAt: entry.createdAt,
  }));

  return [...imported, ...localCrashRecords];
}

function getSourceName(sourceId: string): string {
  const found = adapterRegistry.find((a) => a.id === sourceId);
  return found ? found.name : sourceId;
}

function buildSourceDescriptors(
  store: AviatorStoreSchema,
  records: AviatorRoundRecord[]
): AviatorSourceDescriptor[] {
  return adapterRegistry.map((adapter) => {
    const rt = store.sourceStates[adapter.id];
    const sourceRecords = records.filter((r) => r.sourceId === adapter.id);
    const tablesSet = new Set(sourceRecords.map((r) => r.tableId));
    const history = Array.isArray(rt?.availabilityHistory) ? rt.availabilityHistory : [];
    const availabilityRatePercent =
      history.length > 0
        ? Math.round((history.filter((s) => s.ok).length / history.length) * 100)
        : null;

    // Fallback honnête si jamais aucune sonde n'a encore tourné
    const isLocalReady = adapter.category === 'AUTHORIZED_IMPORT' || adapter.category === 'LOCAL_HISTORY';
    const connectionStatus: AviatorConnectionStatus = rt?.connectionStatus
      ? rt.connectionStatus
      : isLocalReady
      ? 'CONNECTED'
      : 'UNAVAILABLE';
    const statusLabel = rt?.statusLabel
      ? rt.statusLabel
      : isLocalReady
      ? 'Connectée'
      : 'Accès non disponible';

    return {
      id: adapter.id,
      name: adapter.name,
      category: adapter.category,
      description: adapter.description,
      officialDomain: adapter.officialDomain,
      requiresPrivateAuth: adapter.requiresPrivateAuth,
      connectionStatus,
      statusLabel,
      lastSyncAt: rt?.lastSyncAt || null,
      reliabilityLevel: rt?.reliabilityLevel || adapter.defaultReliability,
      lastError: rt?.lastError || (isLocalReady ? null : 'Aucune API publique sans clé disponible.'),
      recordsCount: sourceRecords.length,
      tablesCount: tablesSet.size,
      availabilityHistory: history,
      availabilityRatePercent,
    };
  });
}

function buildTablesSummaries(
  records: AviatorRoundRecord[],
  unavailableSources: AviatorSourceDescriptor[]
): AviatorTableSummary[] {
  const grouped = new Map<string, AviatorRoundRecord[]>();
  for (const r of records) {
    const list = grouped.get(r.tableId) || [];
    list.push(r);
    grouped.set(r.tableId, list);
  }

  const summaries: AviatorTableSummary[] = [];
  for (const [tableId, list] of grouped.entries()) {
    const sample = list[0];
    const sourceName = getSourceName(sample.sourceId);
    const { cleaned } = auditAndCleanTableRecords(
      list,
      tableId,
      sample.tableLabel,
      sourceName,
      unavailableSources
    );
    summaries.push(
      buildTableSummary(
        tableId,
        sample.tableLabel,
        sample.sourceId,
        sourceName,
        sample.provenance,
        cleaned,
        sample.sourceId === 'authorized_import'
      )
    );
  }

  summaries.sort((a, b) => b.recordCount - a.recordCount);
  return summaries;
}

/**
 * Exécute la détection et synchronisation automatique de tous les adaptateurs.
 * Ne bloque jamais l'application même si toutes les sources distantes sont indisponibles.
 */
export async function syncAllAviatorSourcesForUser(userId: string): Promise<AviatorOverviewPayload> {
  const store = loadStore();
  const nowIso = new Date().toISOString();

  const results = await Promise.allSettled(
    adapterRegistry.map(async (adapter) => {
      const result = await adapter.probe(userId);
      return { adapter, result };
    })
  );

  for (const settled of results) {
    if (settled.status !== 'fulfilled') continue;
    const { adapter, result } = settled.value;
    const prev = store.sourceStates[adapter.id];
    const prevHistory = Array.isArray(prev?.availabilityHistory) ? prev.availabilityHistory : [];

    const isOk = result.connectionStatus === 'CONNECTED';
    const nextHistory: AviatorAvailabilitySample[] = [
      {
        checkedAt: nowIso,
        ok: isOk,
        latencyMs: result.latencyMs,
        httpStatus: result.httpStatus,
        reason: result.reason,
      },
      ...prevHistory,
    ].slice(0, MAX_AVAILABILITY_SAMPLES);

    store.sourceStates[adapter.id] = {
      connectionStatus: result.connectionStatus,
      statusLabel: result.statusLabel,
      lastSyncAt: nowIso,
      lastError: isOk ? null : result.reason,
      reliabilityLevel: result.reliabilityLevel,
      availabilityHistory: nextHistory,
    };

    // Si une API publique ouverte a réellement renvoyé des données, les persister proprement
    if (isOk && Array.isArray(result.fetchedRecords) && result.fetchedRecords.length > 0) {
      const bucket = getSafeUserBucket(store, userId);
      const existingIds = new Set(bucket.records.map((r) => `${r.sourceId}|${r.roundRef || r.timestamp}|${r.multiplier}`));
      let added = 0;
      for (const rec of result.fetchedRecords) {
        const key = `${rec.sourceId}|${rec.roundRef || rec.timestamp}|${rec.multiplier}`;
        if (!existingIds.has(key)) {
          bucket.records.push(rec);
          existingIds.add(key);
          added += 1;
        }
      }
      if (bucket.records.length > MAX_RECORDS_PER_USER) {
        bucket.records = bucket.records.slice(-MAX_RECORDS_PER_USER);
      }
      bucket.updatedAt = nowIso;
      appendSyncLog(store, {
        sourceId: adapter.id,
        sourceName: adapter.name,
        level: 'success',
        message: `${added} nouveau(x) tour(s) public(s) synchronisé(s).`,
        recordsAffected: added,
        latencyMs: result.latencyMs,
      });
    } else {
      appendSyncLog(store, {
        sourceId: adapter.id,
        sourceName: adapter.name,
        level: isOk ? 'info' : 'warning',
        message: result.reason,
        latencyMs: result.latencyMs,
      });
    }
  }

  store.lastGlobalSyncAt = nowIso;
  saveStore(store);

  return getAviatorOverviewForUser(userId, false);
}

export async function getAviatorOverviewForUser(
  userId: string,
  allowAutoProbe: boolean = true
): Promise<AviatorOverviewPayload> {
  let store = loadStore();
  const lastSyncMs = store.lastGlobalSyncAt ? new Date(store.lastGlobalSyncAt).getTime() : 0;

  if (allowAutoProbe && (!lastSyncMs || Date.now() - lastSyncMs > AUTO_PROBE_COOLDOWN_MS)) {
    return syncAllAviatorSourcesForUser(userId);
  }

  const records = gatherUserRecords(store, userId);
  const sources = buildSourceDescriptors(store, records);
  const unavailableSources = sources.filter((s) => s.connectionStatus === 'UNAVAILABLE');
  const connectedSources = sources.filter((s) => s.connectionStatus === 'CONNECTED');
  const offlineSources = sources.filter((s) => s.connectionStatus === 'OFFLINE');
  const tables = buildTablesSummaries(records, unavailableSources);

  // Statistiques globales uniquement informatives (ne fusionnent jamais les tables pour l'analyse IA)
  const overallMean =
    records.length > 0
      ? Math.round((records.reduce((s, r) => s + r.multiplier, 0) / records.length) * 100) / 100
      : null;
  const overallMax =
    records.length > 0
      ? Math.round(records.reduce((m, r) => Math.max(m, r.multiplier), 0) * 100) / 100
      : null;

  const aviatorStatsRes = await getAviatorStatsPublicData({ forceRefresh: false });

  return {
    generatedAt: new Date().toISOString(),
    mode: 'ANALYTICAL_EDUCATIONAL_ONLY',
    apiKeyRequired: false,
    summary: {
      availableSourcesCount: sources.length,
      connectedSourcesCount: connectedSources.length,
      unavailableSourcesCount: unavailableSources.length,
      offlineSourcesCount: offlineSources.length,
      totalRecordsStored: records.length,
      totalTables: tables.length,
      lastGlobalSyncAt: store.lastGlobalSyncAt,
      overallMean,
      overallMax,
    },
    sources,
    tables,
    recentLogs: store.syncLogs.slice(0, 40),
    educationalNotice: AVIATOR_EDUCATIONAL_NOTICE,
    aviatorStatsMeta: {
      available: Boolean(aviatorStatsRes.data),
      isStale: aviatorStatsRes.isStale,
      lastFetchedAt: aviatorStatsRes.lastSuccessfulSyncAt,
      totalModeledRounds: aviatorStatsRes.data?.windows.all.rounds ?? null,
      daysCovered: aviatorStatsRes.data?.windows.all.days ?? null,
      sourceUrl: AVIATOR_STATS_ENDPOINT,
      error: aviatorStatsRes.error,
    },
  };
}

function sanitizeTableLabel(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[<>"'`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  return cleaned || 'Import autorisé';
}

function toTableId(label: string): string {
  const slug = label
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36);
  return `imp_${slug || 'table'}`;
}

/**
 * Importation historique autorisée (JSON, CSV ou texte multiplicateurs).
 * Aucune clé API ni connexion externe requise.
 */
export function importAuthorizedAviatorDataForUser(
  userId: string,
  payload: { tableLabel: string; format: 'auto' | 'csv' | 'json' | 'text'; content: string }
): {
  success: boolean;
  error?: string;
  tableId?: string;
  tableLabel?: string;
  importedCount?: number;
  duplicatesSkipped?: number;
  rejectedCount?: number;
} {
  const content = String(payload?.content || '').trim();
  if (!content) {
    return { success: false, error: 'Collez ou importez des données historiques valides (CSV, JSON ou texte).' };
  }
  if (content.length > 500_000) {
    return { success: false, error: 'Fichier trop volumineux (limite : 500 Ko).' };
  }

  const tableLabel = sanitizeTableLabel(payload.tableLabel);
  const tableId = toTableId(tableLabel);
  const nowMs = Date.now();
  const importedAt = new Date(nowMs).toISOString();

  const parsedItems: Array<{ multiplier: number; timestamp: string; roundRef?: string }> = [];
  let rejectedCount = 0;

  const detectedFormat =
    payload.format === 'auto'
      ? content.startsWith('[') || content.startsWith('{')
        ? 'json'
        : content.includes('\n') && /[,;]/.test(content.split('\n')[0])
        ? 'csv'
        : 'text'
      : payload.format;

  const tryPush = (rawMult: any, rawTs?: any, rawRef?: any, fallbackOffsetMs: number = 0) => {
    const cleanMultStr = String(rawMult ?? '').replace(/^[xX×]+|[xX×]+$/g, '').replace(',', '.').trim();
    const num = Number(cleanMultStr);
    if (!Number.isFinite(num) || num < 1.0 || num > 100000) {
      rejectedCount += 1;
      return;
    }
    let tsIso = new Date(nowMs - fallbackOffsetMs).toISOString();
    if (rawTs !== undefined && rawTs !== null && String(rawTs).trim() !== '') {
      const d = new Date(String(rawTs).trim());
      if (!Number.isNaN(d.getTime()) && d.getTime() <= nowMs + 5 * 60 * 1000) {
        tsIso = d.toISOString();
      }
    }
    const roundRef =
      rawRef !== undefined && rawRef !== null && String(rawRef).trim() !== ''
        ? String(rawRef).replace(/[<>"'`]/g, '').trim().slice(0, 64)
        : undefined;
    parsedItems.push({
      multiplier: Math.round(num * 100) / 100,
      timestamp: tsIso,
      roundRef,
    });
  };

  if (detectedFormat === 'json') {
    try {
      const data = JSON.parse(content);
      const arr = Array.isArray(data) ? data : Array.isArray(data?.rounds) ? data.rounds : [data];
      arr.slice(0, MAX_IMPORT_BATCH).forEach((item: any, idx: number) => {
        if (typeof item === 'number' || typeof item === 'string') {
          tryPush(item, undefined, undefined, (arr.length - idx) * 60_000);
        } else if (item && typeof item === 'object') {
          tryPush(
            item.multiplier ?? item.value ?? item.mult ?? item.crash ?? item.result,
            item.timestamp ?? item.date ?? item.createdAt ?? item.time,
            item.roundRef ?? item.round_id ?? item.id,
            (arr.length - idx) * 60_000
          );
        } else {
          rejectedCount += 1;
        }
      });
    } catch {
      return { success: false, error: 'Format JSON invalide. Exemple : [{"multiplier": 2.45, "timestamp": "2026-12-20T14:00:00Z"}]' };
    }
  } else if (detectedFormat === 'csv') {
    const lines = content
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, MAX_IMPORT_BATCH + 1);
    if (lines.length === 0) {
      return { success: false, error: 'Aucune ligne CSV détectée.' };
    }
    const sep = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
    const firstCols = lines[0].split(sep).map((c) => c.trim().toLowerCase());
    const hasHeader = firstCols.some((c) => /mult|value|crash|date|time|round|id/.test(c));
    const dataLines = hasHeader ? lines.slice(1) : lines;
    const multIdx = hasHeader
      ? Math.max(0, firstCols.findIndex((c) => /mult|value|crash|coeff|result/.test(c)))
      : 0;
    const tsIdx = hasHeader ? firstCols.findIndex((c) => /date|time|stamp|created/.test(c)) : 1;
    const refIdx = hasHeader ? firstCols.findIndex((c) => /round|ref|id/.test(c)) : 2;

    dataLines.slice(0, MAX_IMPORT_BATCH).forEach((line, idx) => {
      const cols = line.split(sep).map((c) => c.replace(/^["']|["']$/g, '').trim());
      if (cols.length === 0) return;
      tryPush(
        cols[multIdx],
        tsIdx >= 0 ? cols[tsIdx] : undefined,
        refIdx >= 0 ? cols[refIdx] : undefined,
        (dataLines.length - idx) * 60_000
      );
    });
  } else {
    const tokens = content
      .split(/[\s;|/\r\n]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, MAX_IMPORT_BATCH);
    tokens.forEach((tok, idx) => {
      // ignore headers accidentally pasted
      if (/^[a-zA-Zéèêà]+$/.test(tok)) return;
      tryPush(tok, undefined, undefined, (tokens.length - idx) * 60_000);
    });
  }

  if (parsedItems.length === 0) {
    return {
      success: false,
      error: `Aucun multiplicateur valide (>= 1.00) trouvé (${rejectedCount} valeur(s) rejetée(s)).`,
    };
  }

  const store = loadStore();
  const bucket = getSafeUserBucket(store, userId);

  const existingKeys = new Set<string>(
    bucket.records
      .filter((r) => r.tableId === tableId)
      .map((r) =>
        r.roundRef
          ? `ref:${r.roundRef}`
          : `ts:${Math.floor(new Date(r.timestamp).getTime() / 1000)}|m:${r.multiplier}`
      )
  );

  let importedCount = 0;
  let duplicatesSkipped = 0;

  for (let i = 0; i < parsedItems.length; i += 1) {
    const item = parsedItems[i];
    const key = item.roundRef
      ? `ref:${item.roundRef}`
      : `ts:${Math.floor(new Date(item.timestamp).getTime() / 1000)}|m:${item.multiplier}`;
    if (existingKeys.has(key)) {
      duplicatesSkipped += 1;
      continue;
    }
    existingKeys.add(key);
    bucket.records.push({
      id: `av_${nowMs}_${crypto.randomBytes(3).toString('hex')}_${i}`,
      sourceId: 'authorized_import',
      tableId,
      tableLabel,
      multiplier: item.multiplier,
      timestamp: item.timestamp,
      ...(item.roundRef ? { roundRef: item.roundRef } : {}),
      provenance: 'AUTHORIZED_IMPORT',
      importedAt,
    });
    importedCount += 1;
  }

  if (bucket.records.length > MAX_RECORDS_PER_USER) {
    bucket.records = bucket.records.slice(-MAX_RECORDS_PER_USER);
  }
  bucket.updatedAt = importedAt;

  appendSyncLog(store, {
    sourceId: 'authorized_import',
    sourceName: 'Importation historique autorisée',
    level: importedCount > 0 ? 'success' : 'info',
    message: `Table « ${tableLabel} » : ${importedCount} ajoutée(s), ${duplicatesSkipped} doublon(s) ignoré(s), ${rejectedCount} rejetée(s).`,
    recordsAffected: importedCount,
    latencyMs: 1,
  });

  saveStore(store);

  return {
    success: true,
    tableId,
    tableLabel,
    importedCount,
    duplicatesSkipped,
    rejectedCount,
  };
}

export function deleteAuthorizedAviatorTableForUser(
  userId: string,
  tableId: string
): { success: boolean; removedCount?: number; error?: string } {
  const safeTableId = String(tableId || '').trim();
  if (!safeTableId.startsWith('imp_')) {
    return { success: false, error: 'Seules les tables importées peuvent être supprimées depuis ce module.' };
  }
  const store = loadStore();
  const bucket = getSafeUserBucket(store, userId);
  const prevLen = bucket.records.length;
  bucket.records = bucket.records.filter((r) => r.tableId !== safeTableId);
  const removed = prevLen - bucket.records.length;
  if (removed === 0) {
    return { success: false, error: 'Table introuvable.' };
  }
  bucket.updatedAt = new Date().toISOString();
  appendSyncLog(store, {
    sourceId: 'authorized_import',
    sourceName: 'Importation historique autorisée',
    level: 'info',
    message: `Table supprimée (${removed} enregistrement(s) retiré(s)).`,
    recordsAffected: removed,
  });
  saveStore(store);
  return { success: true, removedCount: removed };
}

export function getAviatorTableAnalysisForUser(
  userId: string,
  requestedTableId?: string
): { success: boolean; error?: string; analysis?: AviatorTableAnalysisPayload } {
  const store = loadStore();
  const records = gatherUserRecords(store, userId);
  const sources = buildSourceDescriptors(store, records);
  const unavailableSources = sources.filter((s) => s.connectionStatus === 'UNAVAILABLE');
  const tables = buildTablesSummaries(records, unavailableSources);

  if (tables.length === 0) {
    return { success: false, error: 'Aucune donnée enregistrée. Importez un historique autorisé ou saisissez des tours dans Pronostics Crash.' };
  }

  const chosen =
    (requestedTableId && tables.find((t) => t.tableId === requestedTableId)) || tables[0];

  const { cleaned, quality } = auditAndCleanTableRecords(
    records,
    chosen.tableId,
    chosen.tableLabel,
    chosen.sourceName,
    unavailableSources
  );

  const statsByPeriod: Record<AviatorPeriodKey, ReturnType<typeof computeAviatorPeriodStats>> = {
    '7d': computeAviatorPeriodStats(cleaned, '7d'),
    '30d': computeAviatorPeriodStats(cleaned, '30d'),
    '90d': computeAviatorPeriodStats(cleaned, '90d'),
    all: computeAviatorPeriodStats(cleaned, 'all'),
  };

  const summary = buildTableSummary(
    chosen.tableId,
    chosen.tableLabel,
    chosen.sourceId,
    chosen.sourceName,
    chosen.provenance,
    cleaned,
    chosen.deletable
  );

  const aiAnalysis = computeAviatorAiAnalysis(cleaned, summary, statsByPeriod);

  return {
    success: true,
    analysis: {
      table: summary,
      quality,
      statsByPeriod,
      aiAnalysis,
    },
  };
}

export function getAviatorTableHistoryForUser(
  userId: string,
  options: {
    tableId?: string;
    period?: AviatorPeriodKey;
    filter?: 'ALL' | 'LOW' | 'GTE2' | 'GTE5' | 'GTE10';
    limit?: number;
  }
): {
  success: boolean;
  tableId: string | null;
  tableLabel: string | null;
  totalMatching: number;
  entries: AviatorRoundRecord[];
} {
  const store = loadStore();
  const records = gatherUserRecords(store, userId);
  const sources = buildSourceDescriptors(store, records);
  const unavailableSources = sources.filter((s) => s.connectionStatus === 'UNAVAILABLE');
  const tables = buildTablesSummaries(records, unavailableSources);

  if (tables.length === 0) {
    return { success: true, tableId: null, tableLabel: null, totalMatching: 0, entries: [] };
  }

  const chosen = (options.tableId && tables.find((t) => t.tableId === options.tableId)) || tables[0];
  const { cleaned } = auditAndCleanTableRecords(
    records,
    chosen.tableId,
    chosen.tableLabel,
    chosen.sourceName,
    unavailableSources
  );

  let filtered = filterRecordsByPeriod(cleaned, options.period || 'all');
  switch (options.filter) {
    case 'LOW':
      filtered = filtered.filter((r) => r.multiplier < 1.5);
      break;
    case 'GTE2':
      filtered = filtered.filter((r) => r.multiplier >= 2.0);
      break;
    case 'GTE5':
      filtered = filtered.filter((r) => r.multiplier >= 5.0);
      break;
    case 'GTE10':
      filtered = filtered.filter((r) => r.multiplier >= 10.0);
      break;
    default:
      break;
  }

  // Retourne du plus récent au plus ancien
  const desc = [...filtered].reverse();
  const safeLimit = Math.max(10, Math.min(500, Number(options.limit) || 150));

  return {
    success: true,
    tableId: chosen.tableId,
    tableLabel: chosen.tableLabel,
    totalMatching: desc.length,
    entries: desc.slice(0, safeLimit),
  };
}

export function getAviatorComparisonForUser(userId: string): {
  success: boolean;
  tables: AviatorTableSummary[];
  note: string;
} {
  const store = loadStore();
  const records = gatherUserRecords(store, userId);
  const sources = buildSourceDescriptors(store, records);
  const unavailableSources = sources.filter((s) => s.connectionStatus === 'UNAVAILABLE');
  const tables = buildTablesSummaries(records, unavailableSources);

  return {
    success: true,
    tables,
    note: 'Comparaison côte à côte strictement séparée : aucune donnée brute provenant de tables ou sources différentes n’est fusionnée.',
  };
}

export function getAviatorSyncLogs(): AviatorSyncLogEntry[] {
  const store = loadStore();
  return store.syncLogs.slice(0, 60);
}
