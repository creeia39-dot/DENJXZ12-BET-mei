export type ConnectionHealthState = 'ONLINE' | 'RECONNECTING' | 'DEGRADED' | 'OFFLINE';

export interface ResilientFetchOptions extends RequestInit {
  timeoutMs?: number;
  maxRetries?: number;
  retryDelayMs?: number;
  retryOnTransient?: boolean;
  skipTelemetry?: boolean;
}

type ConnectionListener = (state: ConnectionHealthState) => void;

const TRANSIENT_HTTP_STATUSES = new Set([502, 503, 504, 429]);
let currentConnectionState: ConnectionHealthState = 'ONLINE';
let consecutiveNetworkFailures = 0;
let activeProbePromise: Promise<boolean> | null = null;
const connectionListeners = new Set<ConnectionListener>();
const telemetryThrottleMap = new Map<string, number>();

function setConnectionState(next: ConnectionHealthState): void {
  if (currentConnectionState === next) return;
  const previous = currentConnectionState;
  currentConnectionState = next;
  connectionListeners.forEach((cb) => {
    try {
      cb(next);
    } catch {
      // ignore listener errors
    }
  });
  if (previous !== 'ONLINE' && next === 'ONLINE' && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('denjxz_connection_restored'));
  }
}

export function getConnectionHealthState(): ConnectionHealthState {
  return currentConnectionState;
}

export function subscribeConnectionHealth(listener: ConnectionListener): () => void {
  connectionListeners.add(listener);
  listener(currentConnectionState);
  return () => {
    connectionListeners.delete(listener);
  };
}

/**
 * Vérification réelle de la connexion via /api/health avant d'afficher tout message hors ligne.
 * Évite les faux positifs fréquents de navigator.onLine sur Chrome Android / WebViews.
 */
export async function verifyActualConnectivity(): Promise<boolean> {
  if (activeProbePromise) return activeProbePromise;

  activeProbePromise = (async () => {
    try {
      const res = await fetchOnceWithAbortTimeout(
        '/api/health',
        { method: 'GET', cache: 'no-store', headers: { Accept: 'application/json' } },
        3500
      );
      if (res.ok || res.status < 500) {
        consecutiveNetworkFailures = 0;
        setConnectionState('ONLINE');
        return true;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setConnectionState('OFFLINE');
      } else {
        setConnectionState('DEGRADED');
      }
      return false;
    } catch {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setConnectionState('OFFLINE');
      } else {
        consecutiveNetworkFailures += 1;
        if (consecutiveNetworkFailures >= 2) {
          setConnectionState('OFFLINE');
        }
      }
      return false;
    } finally {
      activeProbePromise = null;
    }
  })();

  return activeProbePromise;
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    consecutiveNetworkFailures = 0;
    setConnectionState('ONLINE');
    void verifyActualConnectivity();
  });

  window.addEventListener('offline', () => {
    // Attendre 500ms puis confirmer réellement avec le serveur avant d'afficher "hors ligne"
    window.setTimeout(() => {
      void verifyActualConnectivity();
    }, 500);
  });

  const handleWakeCheck = () => {
    if (document.visibilityState === 'visible' && currentConnectionState !== 'ONLINE') {
      void verifyActualConnectivity();
    }
  };
  window.addEventListener('focus', handleWakeCheck);
  document.addEventListener('visibilitychange', handleWakeCheck);

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    window.setTimeout(() => {
      void verifyActualConnectivity();
    }, 250);
  }
}

function getPathLabel(input: RequestInfo | URL): string {
  try {
    if (typeof input === 'string') return input.slice(0, 120);
    if (input instanceof URL) return input.pathname.slice(0, 120);
    return (input.url || '').slice(0, 120);
  } catch {
    return '/unknown';
  }
}

export function reportClientMonitoringEvent(payload: {
  kind:
    | 'HTTP_502'
    | 'HTTP_504'
    | 'HTTP_503'
    | 'SLOW_REQUEST'
    | 'CLIENT_RENDER_ERROR'
    | 'CLIENT_NETWORK_ERROR';
  path: string;
  statusCode?: number;
  durationMs?: number;
  message: string;
}): void {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  const key = `${payload.kind}:${payload.path}`;
  const now = Date.now();
  const lastSent = telemetryThrottleMap.get(key) || 0;
  if (now - lastSent < 15000) return;
  telemetryThrottleMap.set(key, now);

  try {
    void fetch('/api/monitoring/client-error', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        ...payload,
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      }),
    }).catch(() => {});
  } catch {
    // Ignore monitoring upload errors
  }
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function fetchOnceWithAbortTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  if (typeof AbortController === 'undefined') {
    return fetch(input, init);
  }

  const controller = new AbortController();
  const externalSignal = init.signal;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = window.setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  return fetch(input, {
    ...init,
    signal: controller.signal,
  }).finally(() => {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  });
}

/**
 * Fetch résilient compatible Android Chrome / WebViews :
 * - Timeout strict via AbortController (sans AbortSignal.timeout)
 * - Nouvelles tentatives progressives sur 502/503/504/coupure réseau pour requêtes idempotentes
 * - Confirmation réelle via /api/health pour ne jamais afficher de faux message hors ligne
 */
export async function resilientFetch(
  input: RequestInfo | URL,
  options: ResilientFetchOptions = {}
): Promise<Response> {
  const {
    timeoutMs = 14000,
    maxRetries,
    retryDelayMs = 650,
    retryOnTransient,
    skipTelemetry = false,
    ...init
  } = options;

  const method = String(init.method || 'GET').toUpperCase();
  const isSafeRetry = retryOnTransient ?? (method === 'GET' || method === 'HEAD');
  const attemptsLimit = isSafeRetry ? (maxRetries ?? 2) : 0;
  const pathLabel = getPathLabel(input);

  let lastError: unknown = null;

  for (let attempt = 0; attempt <= attemptsLimit; attempt++) {
    const startTs = Date.now();
    try {
      const res = await fetchOnceWithAbortTimeout(input, init, timeoutMs);
      const elapsed = Date.now() - startTs;

      if (TRANSIENT_HTTP_STATUSES.has(res.status)) {
        if (attempt < attemptsLimit && res.status !== 429) {
          await waitMs(retryDelayMs * Math.pow(2, attempt));
          continue;
        }

        if (!skipTelemetry && !pathLabel.includes('/api/monitoring/')) {
          if (res.status === 502 || res.status === 504 || res.status === 503) {
            reportClientMonitoringEvent({
              kind:
                res.status === 502
                  ? 'HTTP_502'
                  : res.status === 504
                  ? 'HTTP_504'
                  : 'HTTP_503',
              path: pathLabel,
              statusCode: res.status,
              durationMs: elapsed,
              message: `Réponse HTTP ${res.status} reçue par le navigateur sur ${pathLabel}`,
            });
          }
        }
        return res;
      }

      if (elapsed >= 5500 && !skipTelemetry && !pathLabel.includes('/api/monitoring/')) {
        reportClientMonitoringEvent({
          kind: 'SLOW_REQUEST',
          path: pathLabel,
          statusCode: res.status,
          durationMs: elapsed,
          message: `Requête lente côté client (${elapsed}ms) sur ${pathLabel}`,
        });
      }

      consecutiveNetworkFailures = 0;
      setConnectionState('ONLINE');
      return res;
    } catch (err: any) {
      lastError = err;
      const elapsed = Date.now() - startTs;
      const abortedByCaller = Boolean(init.signal?.aborted);
      if (abortedByCaller) {
        throw err;
      }

      if (attempt < attemptsLimit) {
        await waitMs(retryDelayMs * Math.pow(2, attempt));
        continue;
      }

      consecutiveNetworkFailures += 1;
      const offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false;

      if (offlineNow || consecutiveNetworkFailures >= 2) {
        void verifyActualConnectivity();
      }

      if (!skipTelemetry && !offlineNow && !pathLabel.includes('/api/monitoring/')) {
        const isTimeout = err?.name === 'AbortError';
        reportClientMonitoringEvent({
          kind: isTimeout ? 'HTTP_504' : 'CLIENT_NETWORK_ERROR',
          path: pathLabel,
          durationMs: elapsed,
          message: isTimeout
            ? `Timeout client (${timeoutMs}ms) sur ${pathLabel}`
            : `Perte de connexion serveur sur ${pathLabel}: ${err?.message || 'Network error'}`,
        });
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Connexion au serveur temporairement interrompue.');
}

/**
 * Lecture JSON sécurisée : empêche tout crash SyntaxError lorsque le proxy renvoie une page HTML 502/504.
 */
export async function safeReadJson<T = any>(res: Response): Promise<T | null> {
  try {
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType && !contentType.includes('application/json') && !contentType.includes('+json')) {
      return null;
    }
    const text = await res.text();
    if (!text || !text.trim()) return null;
    const trimmed = text.trim();
    if (trimmed.startsWith('<')) return null;
    return JSON.parse(trimmed) as T;
  } catch {
    return null;
  }
}

export async function probeServerRecovery(): Promise<boolean> {
  return verifyActualConnectivity();
}
