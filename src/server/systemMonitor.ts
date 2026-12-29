export type MonitoringIncidentKind =
  | 'HTTP_502'
  | 'HTTP_504'
  | 'HTTP_503'
  | 'HTTP_500'
  | 'SLOW_REQUEST'
  | 'UPSTREAM_ERROR'
  | 'WORKER_CRASH'
  | 'CLIENT_RENDER_ERROR'
  | 'CLIENT_NETWORK_ERROR';

export type UpstreamServiceKey =
  | 'footballData'
  | 'espn'
  | 'fifa'
  | 'sega'
  | 'gemini'
  | 'manageBetCodes'
  | 'backgroundWorker';

export interface MonitoringIncident {
  id: string;
  timestamp: string;
  tsMs: number;
  kind: MonitoringIncidentKind;
  source: 'server' | 'client';
  method?: string;
  path?: string;
  statusCode?: number;
  durationMs?: number;
  message: string;
  userAgent?: string;
}

export interface UpstreamHealthState {
  service: UpstreamServiceKey;
  label: string;
  status: 'UP' | 'DEGRADED' | 'DOWN';
  lastCheckedAt: string | null;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastError?: string;
  consecutiveFailures: number;
  lastLatencyMs?: number;
}

const MAX_INCIDENTS = 120;
const MAX_LATENCIES = 250;
const SLOW_REQUEST_THRESHOLD_MS = 4000;

const startedAtMs = Date.now();
const latencySamples: number[] = [];
const recentIncidents: MonitoringIncident[] = [];
const clientReportRateLimiter = new Map<string, { count: number; windowStart: number }>();

let totalRequests = 0;
let successCount = 0;
let clientErrorCount = 0;
let serverErrorCount = 0;
let http502Count = 0;
let http503Count = 0;
let http504Count = 0;
let slowRequestCount = 0;
let clientRenderErrorCount = 0;
let clientNetworkErrorCount = 0;
let unhandledErrorCount = 0;
let lastSlowEventLoopLagMs = 0;

const upstreamRegistry: Record<UpstreamServiceKey, UpstreamHealthState> = {
  footballData: {
    service: 'footballData',
    label: 'Football-Data.org',
    status: 'UP',
    lastCheckedAt: null,
    lastSuccessAt: null,
    lastErrorAt: null,
    consecutiveFailures: 0,
  },
  espn: {
    service: 'espn',
    label: 'ESPN Football Feed',
    status: 'UP',
    lastCheckedAt: null,
    lastSuccessAt: null,
    lastErrorAt: null,
    consecutiveFailures: 0,
  },
  fifa: {
    service: 'fifa',
    label: 'Flux FIFA Virtuel',
    status: 'UP',
    lastCheckedAt: null,
    lastSuccessAt: null,
    lastErrorAt: null,
    consecutiveFailures: 0,
  },
  sega: {
    service: 'sega',
    label: 'Flux SEGA Football',
    status: 'UP',
    lastCheckedAt: null,
    lastSuccessAt: null,
    lastErrorAt: null,
    consecutiveFailures: 0,
  },
  gemini: {
    service: 'gemini',
    label: 'Moteur Gemini IA',
    status: 'UP',
    lastCheckedAt: null,
    lastSuccessAt: null,
    lastErrorAt: null,
    consecutiveFailures: 0,
  },
  manageBetCodes: {
    service: 'manageBetCodes',
    label: 'API Manage Bet Codes',
    status: 'UP',
    lastCheckedAt: null,
    lastSuccessAt: null,
    lastErrorAt: null,
    consecutiveFailures: 0,
  },
  backgroundWorker: {
    service: 'backgroundWorker',
    label: 'Tâche de fond & Alertes',
    status: 'UP',
    lastCheckedAt: null,
    lastSuccessAt: null,
    lastErrorAt: null,
    consecutiveFailures: 0,
  },
};

function sanitizeText(val: unknown, maxLen = 220): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function pushIncident(incident: Omit<MonitoringIncident, 'id' | 'timestamp' | 'tsMs'>): void {
  const now = Date.now();
  recentIncidents.unshift({
    id: `inc_${now}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date(now).toISOString(),
    tsMs: now,
    ...incident,
  });
  if (recentIncidents.length > MAX_INCIDENTS) {
    recentIncidents.length = MAX_INCIDENTS;
  }
}

export function recordHttpRequest(params: {
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
}): void {
  const { method, path, statusCode, durationMs } = params;
  totalRequests++;

  const safeDur = Math.max(0, Math.round(durationMs));
  latencySamples.push(safeDur);
  if (latencySamples.length > MAX_LATENCIES) {
    latencySamples.shift();
  }

  if (statusCode >= 200 && statusCode < 400) {
    successCount++;
  } else if (statusCode >= 400 && statusCode < 500) {
    clientErrorCount++;
  } else if (statusCode >= 500) {
    serverErrorCount++;
  }

  if (statusCode === 502) {
    http502Count++;
    pushIncident({
      kind: 'HTTP_502',
      source: 'server',
      method,
      path: sanitizeText(path, 120),
      statusCode,
      durationMs: safeDur,
      message: `Erreur 502 détectée sur ${method} ${sanitizeText(path, 100)}`,
    });
  } else if (statusCode === 504) {
    http504Count++;
    pushIncident({
      kind: 'HTTP_504',
      source: 'server',
      method,
      path: sanitizeText(path, 120),
      statusCode,
      durationMs: safeDur,
      message: `Délai dépassé (504) sur ${method} ${sanitizeText(path, 100)} (${safeDur}ms)`,
    });
  } else if (statusCode === 503) {
    http503Count++;
    pushIncident({
      kind: 'HTTP_503',
      source: 'server',
      method,
      path: sanitizeText(path, 120),
      statusCode,
      durationMs: safeDur,
      message: `Service indisponible (503) sur ${method} ${sanitizeText(path, 100)}`,
    });
  } else if (statusCode >= 500) {
    pushIncident({
      kind: 'HTTP_500',
      source: 'server',
      method,
      path: sanitizeText(path, 120),
      statusCode,
      durationMs: safeDur,
      message: `Erreur serveur (${statusCode}) sur ${method} ${sanitizeText(path, 100)}`,
    });
  }

  if (safeDur >= SLOW_REQUEST_THRESHOLD_MS) {
    slowRequestCount++;
    pushIncident({
      kind: 'SLOW_REQUEST',
      source: 'server',
      method,
      path: sanitizeText(path, 120),
      statusCode,
      durationMs: safeDur,
      message: `Requête lente (${safeDur}ms) sur ${method} ${sanitizeText(path, 100)}`,
    });
  }
}

export function recordUpstreamHealth(params: {
  service: UpstreamServiceKey;
  ok: boolean;
  latencyMs?: number;
  error?: string;
}): void {
  const entry = upstreamRegistry[params.service];
  if (!entry) return;
  const nowIso = new Date().toISOString();
  entry.lastCheckedAt = nowIso;
  if (typeof params.latencyMs === 'number') {
    entry.lastLatencyMs = Math.max(0, Math.round(params.latencyMs));
  }

  if (params.ok) {
    entry.lastSuccessAt = nowIso;
    entry.consecutiveFailures = 0;
    entry.lastError = undefined;
    entry.status = 'UP';
  } else {
    entry.consecutiveFailures += 1;
    entry.lastErrorAt = nowIso;
    entry.lastError = sanitizeText(params.error || 'Source indisponible', 180);
    entry.status = entry.consecutiveFailures >= 3 ? 'DOWN' : 'DEGRADED';

    pushIncident({
      kind: 'UPSTREAM_ERROR',
      source: 'server',
      path: entry.label,
      durationMs: entry.lastLatencyMs,
      message: `${entry.label} : ${entry.lastError}`,
    });
  }
}

export function recordServerCrashOrException(message: string, kind: 'WORKER_CRASH' | 'HTTP_500' = 'WORKER_CRASH'): void {
  unhandledErrorCount++;
  pushIncident({
    kind,
    source: 'server',
    message: sanitizeText(message || 'Exception serveur non gérée', 220),
  });
}

export function recordClientMonitoringEvent(
  ipKey: string,
  payload: {
    kind?: unknown;
    path?: unknown;
    statusCode?: unknown;
    durationMs?: unknown;
    message?: unknown;
    userAgent?: unknown;
  }
): { accepted: boolean } {
  const now = Date.now();
  const safeIp = sanitizeText(ipKey || 'unknown', 64) || 'unknown';
  const bucket = clientReportRateLimiter.get(safeIp);
  if (!bucket || now - bucket.windowStart > 60_000) {
    clientReportRateLimiter.set(safeIp, { count: 1, windowStart: now });
  } else {
    if (bucket.count >= 25) {
      return { accepted: false };
    }
    bucket.count += 1;
  }

  if (clientReportRateLimiter.size > 500) {
    for (const [k, v] of clientReportRateLimiter.entries()) {
      if (now - v.windowStart > 120_000) {
        clientReportRateLimiter.delete(k);
      }
    }
  }

  const rawKind = sanitizeText(payload.kind, 40).toUpperCase();
  const allowedClientKinds = new Set<MonitoringIncidentKind>([
    'HTTP_502',
    'HTTP_504',
    'HTTP_503',
    'SLOW_REQUEST',
    'CLIENT_RENDER_ERROR',
    'CLIENT_NETWORK_ERROR',
  ]);
  const kind: MonitoringIncidentKind = allowedClientKinds.has(rawKind as MonitoringIncidentKind)
    ? (rawKind as MonitoringIncidentKind)
    : 'CLIENT_NETWORK_ERROR';

  if (kind === 'CLIENT_RENDER_ERROR') {
    clientRenderErrorCount++;
  } else if (kind === 'CLIENT_NETWORK_ERROR') {
    clientNetworkErrorCount++;
  } else if (kind === 'HTTP_502') {
    http502Count++;
  } else if (kind === 'HTTP_504') {
    http504Count++;
  } else if (kind === 'SLOW_REQUEST') {
    slowRequestCount++;
  }

  const statusCodeNum =
    typeof payload.statusCode === 'number' && Number.isFinite(payload.statusCode)
      ? Math.round(payload.statusCode)
      : undefined;
  const durationNum =
    typeof payload.durationMs === 'number' && Number.isFinite(payload.durationMs)
      ? Math.max(0, Math.round(payload.durationMs))
      : undefined;

  pushIncident({
    kind,
    source: 'client',
    path: sanitizeText(payload.path, 120) || '/',
    statusCode: statusCodeNum,
    durationMs: durationNum,
    message: sanitizeText(payload.message, 220) || 'Incident signalé par le client',
    userAgent: sanitizeText(payload.userAgent, 120) || undefined,
  });

  return { accepted: true };
}

// Moniteur léger de latence de la boucle d'événements Node.js
let lastTick = Date.now();
const lagTimer = setInterval(() => {
  const now = Date.now();
  const lag = Math.max(0, now - lastTick - 2000);
  lastSlowEventLoopLagMs = lag;
  lastTick = now;
}, 2000);
if (typeof lagTimer.unref === 'function') {
  lagTimer.unref();
}

function computeLatencyStats() {
  if (latencySamples.length === 0) {
    return { avgLatencyMs: 0, p95LatencyMs: 0 };
  }
  const sum = latencySamples.reduce((a, b) => a + b, 0);
  const sorted = [...latencySamples].sort((a, b) => a - b);
  const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
  return {
    avgLatencyMs: Math.round(sum / latencySamples.length),
    p95LatencyMs: sorted[p95Idx] || 0,
  };
}

function computeGlobalStatus(): 'HEALTHY' | 'DEGRADED' | 'CRITICAL' {
  const recentWindowMs = 5 * 60 * 1000;
  const now = Date.now();
  const recentSevere = recentIncidents.filter(
    (inc) =>
      now - inc.tsMs <= recentWindowMs &&
      (inc.kind === 'HTTP_502' || inc.kind === 'HTTP_504' || inc.kind === 'WORKER_CRASH')
  ).length;

  const downUpstreams = Object.values(upstreamRegistry).filter((u) => u.status === 'DOWN').length;

  if (recentSevere >= 5 || downUpstreams >= 2 || lastSlowEventLoopLagMs > 1500) {
    return 'CRITICAL';
  }
  if (recentSevere >= 1 || downUpstreams >= 1 || lastSlowEventLoopLagMs > 400) {
    return 'DEGRADED';
  }
  return 'HEALTHY';
}

export function getPublicHealthSnapshot() {
  const mem = process.memoryUsage();
  const { avgLatencyMs, p95LatencyMs } = computeLatencyStats();
  const status = computeGlobalStatus();
  return {
    status,
    uptimeSec: Math.round((Date.now() - startedAtMs) / 1000),
    memoryMB: {
      rss: Math.round(mem.rss / 1024 / 1024),
      heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
    },
    avgLatencyMs,
    p95LatencyMs,
    http502Count,
    http504Count,
    http503Count,
    slowRequestCount,
  };
}

export function getAdminMonitoringReport() {
  const mem = process.memoryUsage();
  const { avgLatencyMs, p95LatencyMs } = computeLatencyStats();
  const status = computeGlobalStatus();

  return {
    status,
    startedAt: new Date(startedAtMs).toISOString(),
    uptimeSec: Math.round((Date.now() - startedAtMs) / 1000),
    eventLoopLagMs: lastSlowEventLoopLagMs,
    memoryMB: {
      rss: Math.round(mem.rss / 1024 / 1024),
      heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
      heapTotal: Math.round(mem.heapTotal / 1024 / 1024),
    },
    metrics: {
      totalRequests,
      successCount,
      clientErrorCount,
      serverErrorCount,
      http502Count,
      http503Count,
      http504Count,
      slowRequestCount,
      clientRenderErrorCount,
      clientNetworkErrorCount,
      unhandledErrorCount,
      avgLatencyMs,
      p95LatencyMs,
    },
    upstreams: Object.values(upstreamRegistry),
    recentIncidents: recentIncidents.slice(0, 60),
  };
}
