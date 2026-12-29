import fs from 'fs';
import path from 'path';
import dns from 'dns/promises';
import net from 'net';
import crypto from 'crypto';
import { INITIAL_APP_VERSION } from '../types';

const DATA_DIR = path.join(process.cwd(), 'data');
const VERSION_FILE = path.join(DATA_DIR, 'app_version.json');

export interface AppReleaseRecord {
  version: string;
  buildId: string;
  apkUrl: string;
  fileSizeBytes: number | null;
  releaseNotes: string;
  highlights: string[];
  isMandatory: boolean;
  preservesUserData: boolean;
  publishedAt: string;
  notifiedCount?: number;
}

export interface StoredAppVersionState {
  currentVersion: string;
  latestRelease: AppReleaseRecord;
  history: AppReleaseRecord[];
}

export interface PublicAppUpdatePayload {
  currentVersion: string;
  latestVersion: string;
  clientVersion: string;
  updateAvailable: boolean;
  isMandatory: boolean;
  preservesUserData: boolean;
  buildId: string;
  releaseNotes: string;
  highlights: string[];
  apkUrl: string | null;
  fileSizeBytes: number | null;
  publishedAt: string;
  history: Array<{
    version: string;
    publishedAt: string;
    releaseNotes: string;
    highlights: string[];
    isMandatory: boolean;
    hasApk: boolean;
  }>;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function normalizeVersionLabel(raw: string): string {
  const cleaned = String(raw || '').trim().replace(/\s+/g, '');
  const match = cleaned.match(/(\d+)\.(\d+)\.(\d+)/);
  if (!match) return '';
  return `v.${match[1]}.${match[2]}.${match[3]}`;
}

export function parseVersionTuple(raw: string): [number, number, number] | null {
  const match = String(raw || '').trim().match(/(\d+)\.(\d+)\.(\d+)/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function compareVersions(a: string, b: string): number {
  const ta = parseVersionTuple(a);
  const tb = parseVersionTuple(b);
  if (!ta || !tb) return 0;
  for (let i = 0; i < 3; i++) {
    if (ta[i] !== tb[i]) return ta[i] > tb[i] ? 1 : -1;
  }
  return 0;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) return true;
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(lower.slice(7));
    }
    return false;
  }
  return true;
}

export function validateApkUrlSyntax(rawUrl: string): {
  ok: boolean;
  normalizedUrl?: string;
  error?: string;
} {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Le lien de téléchargement APK est requis.' };
  }
  if (trimmed.length > 1000) {
    return { ok: false, error: 'Le lien fourni est trop long.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Veuillez saisir une adresse HTTPS valide.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Seuls les liens sécurisés (HTTPS) sont autorisés.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '169.254.169.254'
  ) {
    return { ok: false, error: 'Adresse de téléchargement non autorisée.' };
  }

  if (net.isIP(host) && isPrivateOrReservedIp(host)) {
    return { ok: false, error: 'Adresse réseau privée non autorisée.' };
  }

  return { ok: true, normalizedUrl: parsed.toString() };
}

export async function verifyRemoteApkReachability(rawUrl: string): Promise<{
  ok: boolean;
  reachable: boolean;
  fileSizeBytes: number | null;
  looksLikeApk: boolean;
  error?: string;
}> {
  const syntax = validateApkUrlSyntax(rawUrl);
  if (!syntax.ok || !syntax.normalizedUrl) {
    return { ok: false, reachable: false, fileSizeBytes: null, looksLikeApk: false, error: syntax.error };
  }

  const parsed = new URL(syntax.normalizedUrl);
  try {
    const records = await dns.lookup(parsed.hostname, { all: true });
    if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
      return {
        ok: false,
        reachable: false,
        fileSizeBytes: null,
        looksLikeApk: false,
        error: 'Destination de téléchargement non autorisée.',
      };
    }
  } catch {
    return {
      ok: false,
      reachable: false,
      fileSizeBytes: null,
      looksLikeApk: false,
      error: 'Impossible de joindre le lien de téléchargement indiqué.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    let res = await fetch(syntax.normalizedUrl, {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal,
    });
    if (!res.ok && (res.status === 405 || res.status === 403)) {
      res = await fetch(syntax.normalizedUrl, {
        method: 'GET',
        headers: { Range: 'bytes=0-3' },
        redirect: 'follow',
        signal: controller.signal,
      });
    }

    if (!res.ok) {
      return {
        ok: false,
        reachable: false,
        fileSizeBytes: null,
        looksLikeApk: false,
        error: 'Le fichier APK est inaccessible sur ce lien.',
      };
    }

    const finalUrl = res.url || syntax.normalizedUrl;
    const finalSyntax = validateApkUrlSyntax(finalUrl);
    if (!finalSyntax.ok) {
      return {
        ok: false,
        reachable: false,
        fileSizeBytes: null,
        looksLikeApk: false,
        error: 'La redirection du lien n’est pas autorisée.',
      };
    }

    const contentLengthHeader = res.headers.get('content-length');
    const contentRangeHeader = res.headers.get('content-range');
    let fileSizeBytes: number | null = null;
    if (contentRangeHeader) {
      const m = contentRangeHeader.match(/\/(\d+)$/);
      if (m) fileSizeBytes = Number(m[1]);
    }
    if (fileSizeBytes === null && contentLengthHeader) {
      const num = Number(contentLengthHeader);
      if (Number.isFinite(num) && num > 0) fileSizeBytes = num;
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const contentDisposition = (res.headers.get('content-disposition') || '').toLowerCase();
    const pathLower = parsed.pathname.toLowerCase();
    const looksLikeApk =
      pathLower.endsWith('.apk') ||
      contentType.includes('android.package-archive') ||
      contentType.includes('octet-stream') ||
      contentDisposition.includes('.apk');

    return {
      ok: true,
      reachable: true,
      fileSizeBytes,
      looksLikeApk,
    };
  } catch {
    return {
      ok: false,
      reachable: false,
      fileSizeBytes: null,
      looksLikeApk: false,
      error: 'Délai dépassé lors de la vérification du fichier APK.',
    };
  } finally {
    clearTimeout(timer);
  }
}

function createInitialState(): StoredAppVersionState {
  const initialRecord: AppReleaseRecord = {
    version: INITIAL_APP_VERSION,
    buildId: 'initial',
    apkUrl: '',
    fileSizeBytes: null,
    releaseNotes: 'Version stable installée. Aucune nouvelle mise à jour disponible pour le moment.',
    highlights: [
      'Protection complète de votre compte et de vos données',
      'Synchronisation fluide des matchs et des analyses',
      'Historique quotidien automatique (00h00 UTC+0)',
    ],
    isMandatory: false,
    preservesUserData: true,
    publishedAt: new Date().toISOString(),
  };
  return {
    currentVersion: INITIAL_APP_VERSION,
    latestRelease: initialRecord,
    history: [initialRecord],
  };
}

let cachedState: StoredAppVersionState | null = null;

function persistState(state: StoredAppVersionState): void {
  ensureDataDir();
  const tmpFile = `${VERSION_FILE}.tmp`;
  try {
    fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf-8');
    fs.renameSync(tmpFile, VERSION_FILE);
  } catch {
    fs.writeFileSync(VERSION_FILE, JSON.stringify(state, null, 2), 'utf-8');
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // ignore
    }
  }
}

export function loadAppVersionState(): StoredAppVersionState {
  if (cachedState) return cachedState;
  ensureDataDir();
  if (!fs.existsSync(VERSION_FILE)) {
    const fresh = createInitialState();
    persistState(fresh);
    cachedState = fresh;
    return fresh;
  }
  try {
    const raw = fs.readFileSync(VERSION_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoredAppVersionState>;
    if (
      parsed &&
      typeof parsed.currentVersion === 'string' &&
      parsed.latestRelease &&
      typeof parsed.latestRelease.version === 'string'
    ) {
      cachedState = {
        currentVersion: parsed.currentVersion,
        latestRelease: parsed.latestRelease,
        history: Array.isArray(parsed.history) ? parsed.history : [parsed.latestRelease],
      };
      return cachedState;
    }
  } catch {
    // Fallback to clean initial state
  }
  const fallback = createInitialState();
  persistState(fallback);
  cachedState = fallback;
  return fallback;
}

export function getPublicAppUpdateInfo(rawClientVersion?: string): PublicAppUpdatePayload {
  const state = loadAppVersionState();
  const normalizedClient = normalizeVersionLabel(rawClientVersion || '') || INITIAL_APP_VERSION;
  const latest = state.latestRelease;
  const latestVersion = normalizeVersionLabel(latest.version) || INITIAL_APP_VERSION;

  const hasValidApk = Boolean(latest.apkUrl && validateApkUrlSyntax(latest.apkUrl).ok);
  const isNewer = compareVersions(latestVersion, normalizedClient) > 0;
  // Règle stricte : ne jamais afficher de fausse mise à jour ni proposer un téléchargement inexistant
  const updateAvailable = isNewer && hasValidApk;

  return {
    currentVersion: normalizedClient,
    latestVersion,
    clientVersion: normalizedClient,
    updateAvailable,
    isMandatory: updateAvailable ? Boolean(latest.isMandatory) : false,
    preservesUserData: true,
    buildId: latest.buildId,
    releaseNotes: latest.releaseNotes,
    highlights: Array.isArray(latest.highlights) ? latest.highlights : [],
    apkUrl: hasValidApk ? latest.apkUrl : null,
    fileSizeBytes: latest.fileSizeBytes ?? null,
    publishedAt: latest.publishedAt,
    history: state.history.slice(0, 15).map((item) => ({
      version: item.version,
      publishedAt: item.publishedAt,
      releaseNotes: item.releaseNotes,
      highlights: Array.isArray(item.highlights) ? item.highlights : [],
      isMandatory: Boolean(item.isMandatory),
      hasApk: Boolean(item.apkUrl && validateApkUrlSyntax(item.apkUrl).ok),
    })),
  };
}

export function getNextSuggestedVersion(): string {
  const state = loadAppVersionState();
  const tuple = parseVersionTuple(state.latestRelease.version) || parseVersionTuple(INITIAL_APP_VERSION) || [260, 4, 1];
  return `v.${tuple[0]}.${tuple[1]}.${tuple[2] + 1}`;
}

export async function publishAppUpdate(params: {
  version: string;
  apkUrl: string;
  releaseNotes: string;
  highlights?: string[];
  isMandatory?: boolean;
  skipReachabilityCheck?: boolean;
}): Promise<{ ok: boolean; release?: AppReleaseRecord; state?: StoredAppVersionState; error?: string }> {
  const version = normalizeVersionLabel(params.version);
  if (!version) {
    return {
      ok: false,
      error: 'Format de version invalide. Exemple attendu : v.260.4.2',
    };
  }

  const state = loadAppVersionState();
  if (compareVersions(version, state.latestRelease.version) <= 0) {
    return {
      ok: false,
      error: `Le numéro de version doit être supérieur à la version actuelle (${state.latestRelease.version}).`,
    };
  }

  const urlCheck = validateApkUrlSyntax(params.apkUrl);
  if (!urlCheck.ok || !urlCheck.normalizedUrl) {
    return { ok: false, error: urlCheck.error || 'Lien APK invalide.' };
  }

  let fileSizeBytes: number | null = null;
  if (!params.skipReachabilityCheck) {
    const remoteCheck = await verifyRemoteApkReachability(urlCheck.normalizedUrl);
    if (!remoteCheck.ok) {
      return {
        ok: false,
        error: remoteCheck.error || 'Le fichier APK indiqué n’est pas accessible.',
      };
    }
    if (!remoteCheck.looksLikeApk) {
      return {
        ok: false,
        error: 'Le lien fourni ne semble pas pointer vers un véritable fichier APK Android.',
      };
    }
    fileSizeBytes = remoteCheck.fileSizeBytes;
  }

  const notes = String(params.releaseNotes || '').trim().slice(0, 2000);
  const rawHighlights = Array.isArray(params.highlights)
    ? params.highlights
    : notes
        .split('\n')
        .map((line) => line.replace(/^[-•*]\s*/, '').trim())
        .filter(Boolean);
  const highlights = rawHighlights.map((h) => String(h).trim().slice(0, 240)).filter(Boolean).slice(0, 12);

  if (!notes && highlights.length === 0) {
    return {
      ok: false,
      error: 'Veuillez indiquer les nouveautés ou corrections de cette version.',
    };
  }

  const release: AppReleaseRecord = {
    version,
    buildId: crypto.randomBytes(4).toString('hex'),
    apkUrl: urlCheck.normalizedUrl,
    fileSizeBytes,
    releaseNotes: notes || highlights.join('\n'),
    highlights: highlights.length > 0 ? highlights : [notes],
    isMandatory: Boolean(params.isMandatory),
    preservesUserData: true,
    publishedAt: new Date().toISOString(),
  };

  const nextState: StoredAppVersionState = {
    currentVersion: version,
    latestRelease: release,
    history: [release, ...state.history.filter((h) => h.version !== version)].slice(0, 25),
  };

  persistState(nextState);
  cachedState = nextState;

  return { ok: true, release, state: nextState };
}

export function updateReleaseNotifiedCount(version: string, count: number): void {
  const state = loadAppVersionState();
  if (state.latestRelease.version === version) {
    state.latestRelease.notifiedCount = count;
  }
  const idx = state.history.findIndex((h) => h.version === version);
  if (idx >= 0) {
    state.history[idx].notifiedCount = count;
  }
  persistState(state);
}

export interface LiveWebBuildInfo {
  version: string;
  buildId: string;
  cacheName: string;
  publishedAt: string;
  assets: string[];
  hasApkUpdate: boolean;
  apkUrl: string | null;
  releaseNotes: string;
  highlights: string[];
  isMandatory: boolean;
}

function extractAssetsFromHtml(html: string): string[] {
  const assets = new Set<string>();
  const re = /(?:src|href)=["'](\/assets\/[^"'?#]+\.(?:js|css))["']/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    if (m[1]) assets.add(m[1]);
  }
  return Array.from(assets);
}

function readPackageVersion(): string {
  try {
    const pkgPath = path.join(process.cwd(), 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
      if (pkg && typeof pkg.version === 'string') {
        const norm = normalizeVersionLabel(pkg.version);
        if (norm) return norm;
      }
    }
  } catch {
    // ignore
  }
  return INITIAL_APP_VERSION;
}

export function isRunningProductionBuild(): boolean {
  if (process.env.NODE_ENV === 'production') return true;
  const distIndexPath = path.join(process.cwd(), 'dist', 'index.html');
  const argvJoined = process.argv.join(' ').toLowerCase();
  const runningBuiltServer = argvJoined.includes('dist/server') || argvJoined.includes('dist\\server');
  return runningBuiltServer && fs.existsSync(distIndexPath);
}

/**
 * Calcule dynamiquement la signature réelle du build web actif (HTML/CSS/JS)
 * afin que Chrome, l'app Android installée et l'app iPhone détectent automatiquement
 * toute nouvelle version publiée sur Cloud Run et purgent les anciens caches obsolètes.
 */
export function getLiveWebBuildInfo(): LiveWebBuildInfo {
  const state = loadAppVersionState();
  const latest = state.latestRelease;
  const releaseVersion = normalizeVersionLabel(latest.version) || INITIAL_APP_VERSION;
  const codeVersion = compareVersions(readPackageVersion(), INITIAL_APP_VERSION) >= 0
    ? readPackageVersion()
    : INITIAL_APP_VERSION;
  let activeVersion = compareVersions(codeVersion, releaseVersion) >= 0 ? codeVersion : releaseVersion;
  const hasApk = Boolean(latest.apkUrl && validateApkUrlSyntax(latest.apkUrl).ok);

  const rootDir = process.cwd();
  const distIndexPath = path.join(rootDir, 'dist', 'index.html');
  const distMetaPath = path.join(rootDir, 'dist', 'build-meta.json');
  const devIndexPath = path.join(rootDir, 'index.html');
  const isProd = isRunningProductionBuild();
  const distExists = isProd && fs.existsSync(distIndexPath);

  let signatureSource = `${activeVersion}|${latest.buildId}|${latest.publishedAt}`;
  let assets: string[] = [];
  let publishedAt = latest.publishedAt;
  let metaBuildId = '';

  if (distExists) {
    try {
      if (fs.existsSync(distMetaPath)) {
        const meta = JSON.parse(fs.readFileSync(distMetaPath, 'utf-8'));
        if (meta && typeof meta.buildId === 'string' && meta.buildId.trim()) {
          metaBuildId = meta.buildId.trim();
        }
        if (meta && typeof meta.version === 'string') {
          const metaVer = normalizeVersionLabel(meta.version);
          if (metaVer && compareVersions(metaVer, activeVersion) > 0) {
            activeVersion = metaVer;
          }
        }
        if (Array.isArray(meta?.assets)) {
          assets = meta.assets.filter((a: unknown): a is string => typeof a === 'string' && a.startsWith('/assets/'));
        }
        if (meta && typeof meta.builtAt === 'string' && Date.parse(meta.builtAt) > Date.parse(publishedAt || '1970-01-01')) {
          publishedAt = meta.builtAt;
        }
        signatureSource += `|meta:${metaBuildId}`;
      }

      const html = fs.readFileSync(distIndexPath, 'utf-8');
      const stat = fs.statSync(distIndexPath);
      if (assets.length === 0) {
        assets = extractAssetsFromHtml(html);
      }
      signatureSource += `|dist:${html}|${assets.join(',')}`;
      if (stat.mtime.getTime() > Date.parse(publishedAt || '1970-01-01')) {
        publishedAt = stat.mtime.toISOString();
      }
    } catch {
      // keep fallback signature
    }
  } else if (fs.existsSync(devIndexPath)) {
    try {
      const html = fs.readFileSync(devIndexPath, 'utf-8');
      const htmlHash = crypto.createHash('sha256').update(html).digest('hex').slice(0, 12);
      signatureSource += `|dev:${htmlHash}`;
    } catch {
      // keep fallback signature
    }
  }

  const hash = crypto.createHash('sha256').update(signatureSource).digest('hex').slice(0, 12);
  const safeVerSlug = activeVersion.replace(/[^a-zA-Z0-9._-]/g, '');
  const cacheName = `denjxz12-bet-${safeVerSlug}-${hash}`;

  const isCodeNewerThanRelease = compareVersions(activeVersion, releaseVersion) > 0;

  return {
    version: activeVersion,
    buildId: metaBuildId ? `${metaBuildId}-${hash.slice(0, 6)}` : hash,
    cacheName,
    publishedAt,
    assets,
    hasApkUpdate: hasApk,
    apkUrl: hasApk ? latest.apkUrl : null,
    releaseNotes: isCodeNewerThanRelease
      ? 'Nouvelle version DENJXZ12 BET avec synchronisation automatique améliorée et nouveautés.'
      : latest.releaseNotes,
    highlights: isCodeNewerThanRelease
      ? [
          'Synchronisation automatique entre Cloud Run, Chrome et Android',
          'Actualisation transparente du cache sans perte de données',
          'Nouveau jeu compétitif Football Challenge avec crédits d’analyse IA',
        ]
      : (Array.isArray(latest.highlights) ? latest.highlights : []),
    isMandatory: Boolean(latest.isMandatory),
  };
}

export function _resetAppVersionCacheForTests(): void {
  cachedState = null;
}
