import fs from 'fs';
import dns from 'dns/promises';
import net from 'net';
import { chromium, type Browser, type BrowserContext } from 'playwright-core';

export type SourceAvailabilityStatus =
  | 'OK'
  | 'UNAVAILABLE'
  | 'BLOCKED'
  | 'TIMEOUT'
  | 'INVALID_URL'
  | 'INVALID_PAYLOAD';

export interface ProxyNodeConfig {
  id: string;
  server: string;
  username?: string;
  password?: string;
  maskedLabel: string;
  successCount: number;
  failureCount: number;
  consecutiveFailures: number;
  cooldownUntil: number;
  lastUsedAt?: string;
  lastError?: string;
  avgLatencyMs?: number;
}

export interface BrowserFetchOptions {
  url: string;
  waitForSelector?: string;
  timeoutMs?: number;
  maxAttempts?: number;
  allowHttpFallback?: boolean;
  parseJsonResponse?: boolean;
  allowedHosts?: string[];
}

export interface ExtractedSourceMatch {
  team1: string;
  team2: string;
  league?: string;
  startTime?: string;
  score?: { t1: number; t2: number };
  status?: 'LIVE' | 'UPCOMING' | 'FINISHED';
  odds?: { v1?: number; vx?: number; v2?: number };
}

export interface BrowserSourceResult<T = unknown> {
  available: boolean;
  status: SourceAvailabilityStatus;
  httpStatus?: number;
  url: string;
  usedProxy: string | null;
  renderedWithBrowser: boolean;
  fetchedAt: string;
  durationMs: number;
  data?: T;
  matches: ExtractedSourceMatch[];
  error?: string;
}

export class SourceUnavailableError extends Error {
  public readonly code: SourceAvailabilityStatus;
  public readonly httpStatus?: number;

  constructor(code: SourceAvailabilityStatus, message: string, httpStatus?: number) {
    super(message);
    this.name = 'SourceUnavailableError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

const USER_AGENT_POOL = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0',
];

const CHROMIUM_CANDIDATE_PATHS = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '',
  '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell',
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
].filter(Boolean);

export function detectChromiumExecutable(): string | undefined {
  for (const candidate of CHROMIUM_CANDIDATE_PATHS) {
    try {
      if (candidate && fs.existsSync(candidate)) {
        return candidate;
      }
    } catch {
      // ignorer
    }
  }
  return undefined;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, '').toLowerCase();
  if (clean === '::1' || clean === '::' || clean.startsWith('fe80:') || clean.startsWith('fc') || clean.startsWith('fd')) {
    return true;
  }
  const v4Mapped = clean.startsWith('::ffff:') ? clean.slice(7) : clean;
  if (!net.isIPv4(v4Mapped)) {
    return !net.isIPv6(clean);
  }
  const parts = v4Mapped.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

/**
 * Valide une URL externe avant toute requête réseau ou navigation Playwright (protection SSRF).
 */
export async function validateExternalSourceUrl(
  rawUrl: string,
  allowedHosts?: string[]
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL((rawUrl || '').trim());
  } catch {
    throw new SourceUnavailableError('INVALID_URL', 'URL source invalide ou malformée.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new SourceUnavailableError(
      'INVALID_URL',
      `Protocole non autorisé (${parsed.protocol}). Utilisez uniquement HTTP ou HTTPS.`
    );
  }

  if (parsed.username || parsed.password) {
    throw new SourceUnavailableError(
      'INVALID_URL',
      'Les identifiants intégrés dans l’URL ne sont pas autorisés.'
    );
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new SourceUnavailableError(
      'INVALID_URL',
      'Accès aux hôtes locaux ou internes bloqué par sécurité.'
    );
  }

  if (net.isIP(host) && isPrivateOrReservedIp(host)) {
    throw new SourceUnavailableError(
      'INVALID_URL',
      'Adresse IP privée ou réservée bloquée par sécurité.'
    );
  }

  const envAllowlist = (process.env.ALLOWED_SOURCE_HOSTS || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  const combinedAllowlist = [...(allowedHosts || []), ...envAllowlist];

  if (combinedAllowlist.length > 0) {
    const allowed = combinedAllowlist.some(
      (entry) => host === entry || host.endsWith(`.${entry}`)
    );
    if (!allowed) {
      throw new SourceUnavailableError(
        'INVALID_URL',
        `L’hôte ${host} ne figure pas dans la liste blanche des sources autorisées.`
      );
    }
  }

  try {
    const resolved = await dns.lookup(host, { all: true });
    if (resolved.length === 0) {
      throw new SourceUnavailableError('UNAVAILABLE', `Résolution DNS impossible pour ${host}.`);
    }
    for (const addr of resolved) {
      if (isPrivateOrReservedIp(addr.address)) {
        throw new SourceUnavailableError(
          'INVALID_URL',
          'La résolution DNS pointe vers une adresse IP privée interdite.'
        );
      }
    }
  } catch (err) {
    if (err instanceof SourceUnavailableError) throw err;
    throw new SourceUnavailableError(
      'UNAVAILABLE',
      `Hôte source injoignable lors de la résolution DNS (${host}).`
    );
  }

  return parsed;
}

export function maskProxyUrl(rawProxy: string): string {
  try {
    const u = new URL(rawProxy);
    return `${u.protocol}//${u.hostname}${u.port ? ':' + u.port : ''}`;
  } catch {
    return '[proxy]';
  }
}

/**
 * Gestionnaire de rotation de proxies côté serveur avec cooldown exponentiel et suivi de santé.
 * Lit les proxies depuis process.env.SCRAPER_PROXY_LIST (sans jamais exposer les identifiants).
 */
export class RotatingProxyManager {
  private pool: ProxyNodeConfig[] = [];
  private cursor = 0;
  private lastEnvHash = '';

  private syncFromEnv(): void {
    const raw = (process.env.SCRAPER_PROXY_LIST || '').trim();
    if (raw === this.lastEnvHash) return;
    this.lastEnvHash = raw;

    if (!raw) {
      this.pool = [];
      this.cursor = 0;
      return;
    }

    const entries = raw
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const parsedNodes: ProxyNodeConfig[] = [];
    entries.forEach((entry, idx) => {
      try {
        const normalized = /^[a-z0-9+.-]+:\/\//i.test(entry) ? entry : `http://${entry}`;
        const u = new URL(normalized);
        if (!['http:', 'https:', 'socks5:', 'socks4:'].includes(u.protocol)) return;
        parsedNodes.push({
          id: `proxy-${idx + 1}`,
          server: `${u.protocol}//${u.hostname}${u.port ? `:${u.port}` : ''}`,
          username: u.username ? decodeURIComponent(u.username) : undefined,
          password: u.password ? decodeURIComponent(u.password) : undefined,
          maskedLabel: maskProxyUrl(normalized),
          successCount: 0,
          failureCount: 0,
          consecutiveFailures: 0,
          cooldownUntil: 0,
        });
      } catch {
        // Ignorer les lignes de proxy malformées
      }
    });

    this.pool = parsedNodes;
    this.cursor = 0;
  }

  public getNextProxy(excludeIds: Set<string> = new Set()): ProxyNodeConfig | null {
    this.syncFromEnv();
    if (this.pool.length === 0) return null;

    const now = Date.now();
    for (let offset = 0; offset < this.pool.length; offset++) {
      const idx = (this.cursor + offset) % this.pool.length;
      const candidate = this.pool[idx];
      if (excludeIds.has(candidate.id)) continue;
      if (candidate.cooldownUntil <= now) {
        this.cursor = (idx + 1) % this.pool.length;
        candidate.lastUsedAt = new Date(now).toISOString();
        return candidate;
      }
    }

    // Si tous sont en cooldown, choisir celui dont le cooldown expire le plus tôt
    const available = this.pool.filter((p) => !excludeIds.has(p.id));
    if (available.length === 0) return null;
    available.sort((a, b) => a.cooldownUntil - b.cooldownUntil);
    const fallback = available[0];
    fallback.lastUsedAt = new Date(now).toISOString();
    return fallback;
  }

  public reportSuccess(proxyId: string, latencyMs: number): void {
    const node = this.pool.find((p) => p.id === proxyId);
    if (!node) return;
    node.successCount += 1;
    node.consecutiveFailures = 0;
    node.cooldownUntil = 0;
    node.lastError = undefined;
    node.avgLatencyMs = node.avgLatencyMs
      ? Math.round(node.avgLatencyMs * 0.7 + latencyMs * 0.3)
      : Math.round(latencyMs);
  }

  public reportFailure(proxyId: string, reason: string, isBlock = false): void {
    const node = this.pool.find((p) => p.id === proxyId);
    if (!node) return;
    node.failureCount += 1;
    node.consecutiveFailures += 1;
    node.lastError = reason;
    const baseMs = isBlock ? 90_000 : 30_000;
    const backoffMs = Math.min(600_000, baseMs * Math.pow(2, Math.min(4, node.consecutiveFailures - 1)));
    node.cooldownUntil = Date.now() + backoffMs;
  }

  public getDiagnostics() {
    this.syncFromEnv();
    const now = Date.now();
    return {
      totalConfigured: this.pool.length,
      healthyCount: this.pool.filter((p) => p.cooldownUntil <= now).length,
      cooldownCount: this.pool.filter((p) => p.cooldownUntil > now).length,
      proxies: this.pool.map((p) => ({
        id: p.id,
        endpoint: p.maskedLabel,
        healthy: p.cooldownUntil <= now,
        cooldownSecondsRemaining: p.cooldownUntil > now ? Math.ceil((p.cooldownUntil - now) / 1000) : 0,
        successCount: p.successCount,
        failureCount: p.failureCount,
        avgLatencyMs: p.avgLatencyMs ?? null,
        lastUsedAt: p.lastUsedAt ?? null,
      })),
    };
  }
}

export const rotatingProxyManager = new RotatingProxyManager();

function parseMatchesFromPayload(rawText: string): ExtractedSourceMatch[] {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return [];

  // 1. Essai JSON structuré (ex: API / payload embarqué)
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.matches)
        ? parsed.matches
        : Array.isArray(parsed.events)
        ? parsed.events
        : [];
      return list
        .filter((m: any) => m && (m.team1 || m.homeTeam) && (m.team2 || m.awayTeam))
        .map((m: any) => ({
          team1: String(m.team1 || m.homeTeam?.name || m.homeTeam || '').trim(),
          team2: String(m.team2 || m.awayTeam?.name || m.awayTeam || '').trim(),
          league: m.league || m.competition?.name || undefined,
          startTime: m.startTime || m.utcDate || undefined,
          status: m.status,
          score: m.score,
          odds: m.odds,
        }));
    } catch {
      // Continuer vers extraction texte/HTML
    }
  }

  return [];
}

/**
 * Exécute une collecte sécurisée via Playwright (avec rotation de proxies et arrêt strict si source indisponible).
 */
export async function fetchSourceSafely(options: BrowserFetchOptions): Promise<BrowserSourceResult> {
  const startedAt = Date.now();
  const timeoutMs = Math.min(30_000, Math.max(4_000, options.timeoutMs ?? 15_000));
  const maxAttempts = Math.min(5, Math.max(1, options.maxAttempts ?? 3));

  let validatedUrl: URL;
  try {
    validatedUrl = await validateExternalSourceUrl(options.url, options.allowedHosts);
  } catch (err: any) {
    const code = err instanceof SourceUnavailableError ? err.code : 'INVALID_URL';
    return {
      available: false,
      status: code,
      url: options.url,
      usedProxy: null,
      renderedWithBrowser: false,
      fetchedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      matches: [],
      error: err?.message || 'URL source invalide.',
    };
  }

  const executablePath = detectChromiumExecutable();
  const triedProxyIds = new Set<string>();
  let lastError = 'Source de données inaccessible.';
  let lastStatus: SourceAvailabilityStatus = 'UNAVAILABLE';
  let lastHttpStatus: number | undefined;
  let lastProxyMasked: string | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const proxyNode = rotatingProxyManager.getNextProxy(triedProxyIds);
    if (proxyNode) {
      triedProxyIds.add(proxyNode.id);
      lastProxyMasked = proxyNode.maskedLabel;
    }

    const userAgent = USER_AGENT_POOL[(attempt - 1) % USER_AGENT_POOL.length];
    const attemptStart = Date.now();

    if (executablePath) {
      let browser: Browser | null = null;
      let context: BrowserContext | null = null;
      try {
        browser = await chromium.launch({
          executablePath,
          headless: true,
          args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-gpu',
          ],
          proxy: proxyNode
            ? {
                server: proxyNode.server,
                username: proxyNode.username,
                password: proxyNode.password,
              }
            : undefined,
        });

        context = await browser.newContext({
          userAgent,
          locale: 'fr-FR',
          timezoneId: 'Africa/Abidjan',
          viewport: { width: 1366, height: 768 },
        });

        // Filtrage réseau : bloquer médias/polices et prévenir toute redirection vers IP privée
        await context.route('**/*', async (route) => {
          const req = route.request();
          const resType = req.resourceType();
          if (resType === 'image' || resType === 'media' || resType === 'font' || resType === 'stylesheet') {
            return route.abort();
          }
          try {
            const reqUrl = new URL(req.url());
            if (reqUrl.protocol !== 'https:' && reqUrl.protocol !== 'http:') {
              return route.abort();
            }
            const h = reqUrl.hostname.toLowerCase();
            if (h === 'localhost' || (net.isIP(h) && isPrivateOrReservedIp(h))) {
              return route.abort();
            }
          } catch {
            return route.abort();
          }
          return route.continue();
        });

        const page = await context.newPage();
        page.setDefaultTimeout(timeoutMs);

        const response = await page.goto(validatedUrl.toString(), {
          waitUntil: 'domcontentloaded',
          timeout: timeoutMs,
        });

        if (!response) {
          throw new SourceUnavailableError('UNAVAILABLE', 'Aucune réponse HTTP reçue du serveur cible.');
        }

        const httpStatus = response.status();
        lastHttpStatus = httpStatus;

        if (httpStatus === 403 || httpStatus === 429) {
          if (proxyNode) rotatingProxyManager.reportFailure(proxyNode.id, `HTTP ${httpStatus}`, true);
          throw new SourceUnavailableError(
            'BLOCKED',
            `Accès temporairement bloqué par la source (HTTP ${httpStatus}).`,
            httpStatus
          );
        }

        if (httpStatus >= 500 || httpStatus === 404) {
          if (proxyNode) rotatingProxyManager.reportFailure(proxyNode.id, `HTTP ${httpStatus}`, false);
          throw new SourceUnavailableError(
            'UNAVAILABLE',
            `Source indisponible (HTTP ${httpStatus}).`,
            httpStatus
          );
        }

        if (options.waitForSelector) {
          await page.waitForSelector(options.waitForSelector, { timeout: Math.min(8000, timeoutMs) });
        }

        const rawBody = await page.evaluate(() => document.body?.innerText || '');
        const matches = parseMatchesFromPayload(rawBody);

        if (proxyNode) {
          rotatingProxyManager.reportSuccess(proxyNode.id, Date.now() - attemptStart);
        }

        return {
          available: true,
          status: 'OK',
          httpStatus,
          url: validatedUrl.toString(),
          usedProxy: lastProxyMasked,
          renderedWithBrowser: true,
          fetchedAt: new Date().toISOString(),
          durationMs: Date.now() - startedAt,
          data: options.parseJsonResponse ? (() => { try { return JSON.parse(rawBody); } catch { return rawBody; } })() : rawBody,
          matches,
        };
      } catch (err: any) {
        if (err instanceof SourceUnavailableError) {
          lastStatus = err.code;
          lastError = err.message;
        } else if (String(err?.message || '').toLowerCase().includes('timeout')) {
          lastStatus = 'TIMEOUT';
          lastError = `Délai d’attente dépassé (${timeoutMs} ms) sur la source.`;
          if (proxyNode) rotatingProxyManager.reportFailure(proxyNode.id, 'TIMEOUT', false);
        } else {
          lastStatus = 'UNAVAILABLE';
          lastError = err?.message || 'Erreur lors du rendu Playwright de la source.';
          if (proxyNode) rotatingProxyManager.reportFailure(proxyNode.id, lastError, false);
        }
      } finally {
        await context?.close().catch(() => {});
        await browser?.close().catch(() => {});
      }
    } else if (options.allowHttpFallback !== false) {
      // Fallback HTTP sécurisé si aucun binaire Chromium n'est installé localement
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        const res = await fetch(validatedUrl.toString(), {
          signal: controller.signal,
          headers: {
            'User-Agent': userAgent,
            Accept: 'application/json,text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8',
          },
        });
        clearTimeout(timer);
        lastHttpStatus = res.status;

        if (res.status === 403 || res.status === 429) {
          if (proxyNode) rotatingProxyManager.reportFailure(proxyNode.id, `HTTP ${res.status}`, true);
          throw new SourceUnavailableError(
            'BLOCKED',
            `Accès bloqué par la source (HTTP ${res.status}).`,
            res.status
          );
        }

        if (!res.ok) {
          throw new SourceUnavailableError(
            'UNAVAILABLE',
            `Source indisponible (HTTP ${res.status}).`,
            res.status
          );
        }

        const rawText = await res.text();
        const matches = parseMatchesFromPayload(rawText);
        if (proxyNode) {
          rotatingProxyManager.reportSuccess(proxyNode.id, Date.now() - attemptStart);
        }

        return {
          available: true,
          status: 'OK',
          httpStatus: res.status,
          url: validatedUrl.toString(),
          usedProxy: lastProxyMasked,
          renderedWithBrowser: false,
          fetchedAt: new Date().toISOString(),
          durationMs: Date.now() - startedAt,
          data: options.parseJsonResponse ? (() => { try { return JSON.parse(rawText); } catch { return rawText; } })() : rawText,
          matches,
        };
      } catch (err: any) {
        if (err instanceof SourceUnavailableError) {
          lastStatus = err.code;
          lastError = err.message;
        } else if (err?.name === 'AbortError') {
          lastStatus = 'TIMEOUT';
          lastError = `Délai d’attente dépassé (${timeoutMs} ms).`;
        } else {
          lastStatus = 'UNAVAILABLE';
          lastError = err?.message || 'Source externe inaccessible.';
        }
      }
    } else {
      lastStatus = 'UNAVAILABLE';
      lastError = 'Binaire Chromium Playwright non installé sur cet hôte (définir PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH).';
      break;
    }
  }

  // Arrêt strict : retourner matches: [] si la source est indisponible
  return {
    available: false,
    status: lastStatus,
    httpStatus: lastHttpStatus,
    url: validatedUrl.toString(),
    usedProxy: lastProxyMasked,
    renderedWithBrowser: false,
    fetchedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    matches: [],
    error: lastError,
  };
}

export function getBrowserSourceArchitectureStatus() {
  return {
    chromiumAvailable: Boolean(detectChromiumExecutable()),
    proxyPool: rotatingProxyManager.getDiagnostics(),
    failClosedPolicy: 'STOP_MATCH_RENDERING_ON_UNAVAILABLE',
    ssrfProtectionEnabled: true,
  };
}
