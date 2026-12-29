import { FifaLeague, FifaMatch } from '../types';
import {
  cleanFifaTeamName,
  computeRealFifaPrediction,
  findDailyPenaltyTip,
  getLeagueFlag,
} from '../utils/fifaMatches';
import { getClubLogo } from '../utils/clubLogos';
import { getCanonicalTeamName } from '../utils/teamNormalizer';
import { validateExternalSourceUrl } from './browserSourceService';

/**
 * Connecteur officiel temps réel 1xBet / BetB2B pour FC26 Penalty & FIFA eSports.
 * - Miroirs strictement allowlistés (protection SSRF)
 * - Retry / bascule multi-miroirs + disjoncteur (circuit breaker)
 * - Validation JSON stricte (rejette HTML / défis Cloudflare / pages géo-bloquées)
 * - Extraction de scores, périodes, tirs au but, cotes et statistiques RÉELLES (Get1x2_VZip + GetGameZip)
 * - Fail-safe strict : si le flux est indisponible, renvoie un état vide propre (matches: [], leagues: [])
 *   sans JAMAIS fabriquer de faux matchs ou de fausses statistiques.
 */

export const ONEXBET_OFFICIAL_MIRRORS = [
  '1xbet.ci',
  '1xbet.com',
  '1xbet.mobi',
  '1xbet.cm',
  '1xbet.sn',
  '22bet.com',
] as const;

export type Fc26FeedState = 'LIVE' | 'DEGRADED' | 'EMPTY_FEED_DOWN';

export interface Fc26PeriodScore {
  period: number;
  label: string;
  team1: number;
  team2: number;
}

export interface Fc26StatItem {
  key: string;
  label: string;
  team1: string;
  team2: string;
}

export interface Fc26PenaltyLiveMatch extends FifaMatch {
  gameId: string;
  sourceMirror: string;
  sportId: number;
  isFc26: boolean;
  isRealTimeData: true;
  periodScores: Fc26PeriodScore[];
  liveStatistics: Fc26StatItem[];
  statisticsAvailable: boolean;
  fetchedAt: string;
}

export interface Fc26MirrorHealth {
  host: string;
  consecutiveFailures: number;
  circuitOpenUntil: number | null;
  lastStatus: number | null;
  lastError: string | null;
  lastLatencyMs: number | null;
  lastSuccessAt: string | null;
}

export interface Fc26FetchAttemptLog {
  host: string;
  endpoint: string;
  ok: boolean;
  status: number | null;
  latencyMs: number;
  itemCount: number;
  reason?: string;
}

export interface Fc26FeedResult {
  success: boolean;
  sourceAvailable: boolean;
  isEmpty: boolean;
  feedState: Fc26FeedState;
  provider: string;
  activeMirror: string | null;
  leagues: FifaLeague[];
  allMatches: Fc26PenaltyLiveMatch[];
  penaltyMatches: Fc26PenaltyLiveMatch[];
  dailyPenaltyTip: Fc26PenaltyLiveMatch | null;
  statisticsAvailable: boolean;
  fetchedAt: string;
  latencyMs: number;
  fromCache: boolean;
  error?: string;
  attempts: Fc26FetchAttemptLog[];
}

export interface Fc26MatchDetailResult {
  success: boolean;
  sourceAvailable: boolean;
  isEmpty: boolean;
  feedState: Fc26FeedState;
  gameId: string;
  match: Fc26PenaltyLiveMatch | null;
  activeMirror: string | null;
  fetchedAt: string;
  error?: string;
}

const SPORT_ID_FIFA_ESPORTS = 85;
const CACHE_TTL_MS = 15_000;
const EMPTY_FAILURE_CACHE_TTL_MS = 8_000;
const REQUEST_TIMEOUT_MS = 3_800;
const DETAIL_TIMEOUT_MS = 4_200;
const CIRCUIT_FAILURE_THRESHOLD = 3;
const CIRCUIT_COOLDOWN_MS = 60_000;

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const mirrorHealthMap = new Map<string, Fc26MirrorHealth>();
let cachedFeed: { result: Fc26FeedResult; storedAt: number } | null = null;
let lastSuccessAtGlobal: string | null = null;
let lastAttemptAtGlobal: string | null = null;
let consecutiveGlobalFailures = 0;

function getOrCreateMirrorHealth(host: string): Fc26MirrorHealth {
  let state = mirrorHealthMap.get(host);
  if (!state) {
    state = {
      host,
      consecutiveFailures: 0,
      circuitOpenUntil: null,
      lastStatus: null,
      lastError: null,
      lastLatencyMs: null,
      lastSuccessAt: null,
    };
    mirrorHealthMap.set(host, state);
  }
  return state;
}

function isMirrorCircuitOpen(host: string, now: number): boolean {
  const health = mirrorHealthMap.get(host);
  if (!health || !health.circuitOpenUntil) return false;
  if (now >= health.circuitOpenUntil) {
    // Fin du cooldown : demi-ouvert pour retenter
    health.circuitOpenUntil = null;
    health.consecutiveFailures = Math.max(0, CIRCUIT_FAILURE_THRESHOLD - 1);
    return false;
  }
  return true;
}

function recordMirrorSuccess(host: string, status: number, latencyMs: number): void {
  const health = getOrCreateMirrorHealth(host);
  health.consecutiveFailures = 0;
  health.circuitOpenUntil = null;
  health.lastStatus = status;
  health.lastError = null;
  health.lastLatencyMs = latencyMs;
  health.lastSuccessAt = new Date().toISOString();
}

function recordMirrorFailure(host: string, status: number | null, latencyMs: number, error: string): void {
  const health = getOrCreateMirrorHealth(host);
  health.consecutiveFailures += 1;
  health.lastStatus = status;
  health.lastLatencyMs = latencyMs;
  health.lastError = error.slice(0, 180);
  if (health.consecutiveFailures >= CIRCUIT_FAILURE_THRESHOLD) {
    health.circuitOpenUntil = Date.now() + CIRCUIT_COOLDOWN_MS;
  }
}

function isLikelyHtmlOrChallenge(body: string, contentType: string): boolean {
  const ct = contentType.toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/xhtml')) return true;
  const head = body.slice(0, 512).toLowerCase().trimStart();
  if (
    head.startsWith('<!doctype') ||
    head.startsWith('<html') ||
    head.includes('cf-browser-verification') ||
    head.includes('just a moment') ||
    head.includes('cloudflare')
  ) {
    return true;
  }
  return false;
}

async function fetchJsonFromOfficialMirror(
  host: string,
  pathAndQuery: string,
  timeoutMs: number
): Promise<{
  ok: boolean;
  status: number | null;
  latencyMs: number;
  json: any | null;
  reason?: string;
}> {
  const started = Date.now();
  const url = `https://${host}${pathAndQuery}`;

  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        Accept: 'application/json, text/plain, */*',
        'User-Agent': USER_AGENT,
        'X-Requested-With': 'XMLHttpRequest',
        Referer: `https://${host}/fr/live/fifa`,
      },
    });
    const latencyMs = Date.now() - started;

    if (!res.ok) {
      const reason =
        res.status === 403 || res.status === 429 || res.status === 503
          ? `HTTP ${res.status} (blocage/limitation)`
          : `HTTP ${res.status}`;
      recordMirrorFailure(host, res.status, latencyMs, reason);
      return { ok: false, status: res.status, latencyMs, json: null, reason };
    }

    const contentType = res.headers.get('content-type') || '';
    const text = await res.text();
    if (!text || isLikelyHtmlOrChallenge(text, contentType)) {
      const reason = 'Réponse HTML/Cloudflare reçue au lieu de JSON';
      recordMirrorFailure(host, res.status, latencyMs, reason);
      return { ok: false, status: res.status, latencyMs, json: null, reason };
    }

    let parsed: any = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      const reason = 'JSON invalide renvoyé par le flux';
      recordMirrorFailure(host, res.status, latencyMs, reason);
      return { ok: false, status: res.status, latencyMs, json: null, reason };
    }

    if (parsed && parsed.Success === false) {
      const reason = String(parsed.Error || 'Flux 1xBet a retourné Success=false');
      recordMirrorFailure(host, res.status, latencyMs, reason);
      return { ok: false, status: res.status, latencyMs, json: null, reason };
    }

    recordMirrorSuccess(host, res.status, latencyMs);
    return { ok: true, status: res.status, latencyMs, json: parsed };
  } catch (err: any) {
    const latencyMs = Date.now() - started;
    const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
    const reason = isTimeout
      ? `Timeout (${timeoutMs}ms)`
      : String(err?.cause?.code || err?.message || 'Erreur réseau');
    recordMirrorFailure(host, null, latencyMs, reason);
    return { ok: false, status: null, latencyMs, json: null, reason };
  }
}

function detectIsPenaltyLeague(leagueName: string): boolean {
  const low = (leagueName || '').toLowerCase();
  return (
    low.includes('penalt') ||
    low.includes('tirs au but') ||
    low.includes('shootout')
  );
}

function detectIsFc26League(leagueName: string): boolean {
  const low = (leagueName || '').toLowerCase();
  return (
    low.includes('fc 26') ||
    low.includes('fc26') ||
    low.includes('ea fc 26') ||
    low.includes('fifa 26') ||
    low.includes('fc 25') ||
    low.includes('fc25') ||
    low.includes('fc 24') ||
    low.includes('fc24')
  );
}

function extractPeriodScores(sc: any): Fc26PeriodScore[] {
  const periods = Array.isArray(sc?.PS) ? sc.PS : [];
  const result: Fc26PeriodScore[] = [];
  for (const p of periods) {
    const periodNum = Number(p?.Key);
    const val = p?.Value;
    if (!Number.isFinite(periodNum) || !val || typeof val !== 'object') continue;
    const s1 = Number(val.S1 ?? 0);
    const s2 = Number(val.S2 ?? 0);
    if (!Number.isFinite(s1) || !Number.isFinite(s2)) continue;
    result.push({
      period: periodNum,
      label: typeof val.NF === 'string' && val.NF.trim() ? val.NF.trim() : `P${periodNum}`,
      team1: s1,
      team2: s2,
    });
  }
  return result;
}

function extractRealLiveStatistics(sc: any): Fc26StatItem[] {
  const statGroups = Array.isArray(sc?.ST) ? sc.ST : [];
  const items: Fc26StatItem[] = [];
  for (const group of statGroups) {
    const entries = Array.isArray(group?.Value) ? group.Value : [];
    for (const entry of entries) {
      const label = String(entry?.N || '').trim();
      const s1 = entry?.S1 !== undefined && entry?.S1 !== null ? String(entry.S1).trim() : '';
      const s2 = entry?.S2 !== undefined && entry?.S2 !== null ? String(entry.S2).trim() : '';
      if (!label || (!s1 && !s2)) continue;
      items.push({
        key: String(entry?.ID ?? label).toLowerCase().replace(/\s+/g, '_'),
        label,
        team1: s1 || '0',
        team2: s2 || '0',
      });
    }
  }
  return items;
}

function formatAbidjanTime(timestampSec: number): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      timeZone: 'Africa/Abidjan',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(timestampSec * 1000));
  } catch {
    const d = new Date(timestampSec * 1000);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}

function mapRawItemToFc26Match(
  item: any,
  sourceMirror: string,
  fetchedAt: string
): Fc26PenaltyLiveMatch | null {
  if (!item || typeof item !== 'object') return null;

  const rawId = item.I ?? item.Num;
  if (rawId === undefined || rawId === null || !String(rawId).trim()) return null;
  const gameId = String(rawId).trim();

  const team1 = String(item.O1 || '').trim();
  const team2 = String(item.O2 || '').trim();
  if (!team1 || !team2) return null;

  const leagueName = String(item.L || 'eSports FC 26').trim();
  const isPenalty = detectIsPenaltyLeague(leagueName);
  const isFc26 = detectIsFc26League(leagueName);
  const leagueFlag = getLeagueFlag(leagueName);

  const nowEpoch = Math.floor(Date.now() / 1000);
  const startTimestamp = typeof item.S === 'number' && Number.isFinite(item.S) ? item.S : nowEpoch;

  const sc = item.SC && typeof item.SC === 'object' ? item.SC : undefined;
  const periodScores = extractPeriodScores(sc);
  const liveStatistics = extractRealLiveStatistics(sc);

  const hasFsScore = Boolean(
    sc?.FS &&
      typeof sc.FS === 'object' &&
      (sc.FS.S1 !== undefined || sc.FS.S2 !== undefined)
  );
  const isFinished =
    sc?.I === 'Match terminé' ||
    String(sc?.CPS || '').toLowerCase().includes('termin') ||
    String(sc?.CPS || '').toLowerCase().includes('finished');
  const isLive = !isFinished && (hasFsScore || Boolean(sc?.CPS) || (startTimestamp <= nowEpoch && nowEpoch - startTimestamp < 900));

  const status: 'LIVE' | 'UPCOMING' | 'FINISHED' = isFinished
    ? 'FINISHED'
    : isLive
    ? 'LIVE'
    : 'UPCOMING';

  let score: { t1: number; t2: number; halfTime?: string } | undefined;
  let elapsedTime: string | undefined;

  if (hasFsScore || isLive || isFinished) {
    const s1 = Number(sc?.FS?.S1 ?? 0);
    const s2 = Number(sc?.FS?.S2 ?? 0);
    const firstPeriod = periodScores[0];
    const halfTime = firstPeriod
      ? `${firstPeriod.team1}-${firstPeriod.team2}`
      : sc?.CP
      ? `P${sc.CP}`
      : typeof sc?.CPS === 'string' && sc.CPS.trim()
      ? sc.CPS.trim()
      : undefined;
    score = {
      t1: Number.isFinite(s1) ? s1 : 0,
      t2: Number.isFinite(s2) ? s2 : 0,
      halfTime,
    };
    elapsedTime =
      (typeof sc?.CPS === 'string' && sc.CPS.trim()) ||
      (typeof sc?.TS === 'number' && Number.isFinite(sc.TS)
        ? `${Math.floor(sc.TS / 60)}'`
        : isFinished
        ? 'Terminé'
        : 'En cours');
  }

  // Extraction stricte des cotes réelles 1xBet
  const events = Array.isArray(item.E) ? item.E : [];
  const findOdd = (predicate: (e: any) => boolean): number | undefined => {
    const found = events.find(predicate);
    const val = Number(found?.C);
    return Number.isFinite(val) && val > 1.0 ? val : undefined;
  };

  const v1 = findOdd((e) => e.G === 1 && e.T === 1);
  const vx = findOdd((e) => e.G === 1 && e.T === 2);
  const v2 = findOdd((e) => e.G === 1 && e.T === 3);
  const doubleChance1X = findOdd((e) => e.G === 8 && e.T === 4);
  const doubleChanceX2 = findOdd((e) => e.G === 8 && e.T === 6);
  const totalUnderEv = events.find((e: any) => (e.G === 17 || e.G === 15 || e.G === 62) && e.T === 10);
  const totalOverEv = events.find((e: any) => (e.G === 17 || e.G === 15 || e.G === 62) && e.T === 9);
  const totalUnder = Number.isFinite(Number(totalUnderEv?.C)) ? Number(totalUnderEv.C) : undefined;
  const totalOver = Number.isFinite(Number(totalOverEv?.C)) ? Number(totalOverEv.C) : undefined;
  const rawLine = totalUnderEv?.P ?? totalOverEv?.P;
  const totalLine = rawLine !== undefined && Number.isFinite(Number(rawLine)) ? Number(rawLine) : undefined;

  const prediction = computeRealFifaPrediction(
    team1,
    team2,
    leagueName,
    isPenalty,
    v1,
    vx,
    v2,
    doubleChance1X,
    doubleChanceX2,
    totalLine,
    totalUnder,
    totalOver,
    score,
    status === 'LIVE',
    gameId
  );

  const cleanT1 = cleanFifaTeamName(team1);
  const cleanT2 = cleanFifaTeamName(team2);
  const leagueId = `league-${String(item.LI || leagueName.toLowerCase().replace(/[^a-z0-9]+/g, '-'))}`;

  return {
    id: `fifa-real-${gameId}`,
    gameId,
    oneXBetId: gameId,
    sportId: SPORT_ID_FIFA_ESPORTS,
    sourceMirror,
    isPenalty,
    isFc26,
    isRealTimeData: true,
    leagueId,
    leagueName,
    leagueFlag,
    team1: cleanT1,
    team2: cleanT2,
    team1Logo: getClubLogo(cleanT1) || undefined,
    team2Logo: getClubLogo(cleanT2) || undefined,
    startTime: formatAbidjanTime(startTimestamp),
    startTimestamp,
    status,
    elapsedTime,
    score,
    periodScores,
    liveStatistics,
    statisticsAvailable: liveStatistics.length > 0 || periodScores.length > 0,
    fetchedAt,
    odds: {
      v1,
      vx,
      v2,
      doubleChance1X,
      doubleChanceX2,
      totalLine,
      totalUnder,
      totalOver,
    },
    prediction,
  };
}

function groupMatchesIntoLeagues(matches: Fc26PenaltyLiveMatch[]): FifaLeague[] {
  const leaguesMap = new Map<string, FifaLeague>();
  for (const m of matches) {
    let league = leaguesMap.get(m.leagueId);
    if (!league) {
      league = {
        id: m.leagueId,
        name: m.leagueName,
        flag: m.leagueFlag,
        countryOrType: m.isPenalty ? 'FC26 Penalty · 1xBet' : 'eSports FIFA · 1xBet',
        liveCount: 0,
        upcomingCount: 0,
        totalCount: 0,
        matches: [],
      };
      leaguesMap.set(m.leagueId, league);
    }
    league.matches.push(m);
    if (m.status === 'LIVE') league.liveCount += 1;
    if (m.status === 'UPCOMING') league.upcomingCount += 1;
    league.totalCount = league.matches.length;
  }

  return Array.from(leaguesMap.values()).sort((a, b) => {
    const aPen = detectIsPenaltyLeague(a.name) ? 2 : 0;
    const bPen = detectIsPenaltyLeague(b.name) ? 2 : 0;
    if (aPen !== bPen) return bPen - aPen;
    const aFc = detectIsFc26League(a.name) ? 1 : 0;
    const bFc = detectIsFc26League(b.name) ? 1 : 0;
    if (aFc !== bFc) return bFc - aFc;
    return b.matches.length - a.matches.length;
  });
}

function deduplicateMatches(matches: Fc26PenaltyLiveMatch[]): Fc26PenaltyLiveMatch[] {
  const seenIds = new Set<string>();
  const seenPairs = new Set<string>();
  const unique: Fc26PenaltyLiveMatch[] = [];

  for (const m of matches) {
    if (seenIds.has(m.gameId)) continue;
    const c1 = getCanonicalTeamName(cleanFifaTeamName(m.team1)).toLowerCase();
    const c2 = getCanonicalTeamName(cleanFifaTeamName(m.team2)).toLowerCase();
    const pairKey = `${m.leagueId}::${[c1, c2].sort().join('___')}`;
    if (seenPairs.has(pairKey)) continue;
    seenIds.add(m.gameId);
    seenPairs.add(pairKey);
    unique.push(m);
  }

  return unique;
}

async function tryOptionalRelayFeed(): Promise<{
  ok: boolean;
  items: any[];
  sourceLabel?: string;
  reason?: string;
}> {
  const rawRelay = (process.env.ONEXBET_FC26_RELAY_URL || '').trim();
  if (!rawRelay) return { ok: false, items: [] };

  let validatedUrl: URL;
  try {
    validatedUrl = await validateExternalSourceUrl(rawRelay);
  } catch (err: any) {
    return { ok: false, items: [], reason: err?.message || 'Relay URL non autorisée' };
  }

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': USER_AGENT,
    };
    const token = (process.env.ONEXBET_FC26_RELAY_TOKEN || process.env.ONEXBET_CODE_RELAY_TOKEN || '').trim();
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(validatedUrl.toString(), {
      method: 'GET',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers,
    });
    if (!res.ok) return { ok: false, items: [], reason: `Relay HTTP ${res.status}` };
    const json = await res.json().catch(() => null);
    const items = Array.isArray(json?.Value)
      ? json.Value
      : Array.isArray(json?.items)
      ? json.items
      : [];
    return { ok: items.length > 0, items, sourceLabel: 'relay-configured' };
  } catch (err: any) {
    return { ok: false, items: [], reason: err?.message || 'Relay inaccessible' };
  }
}

export function invalidateFc26PenaltyCache(): void {
  cachedFeed = null;
}

export function buildEmptyFc26FeedResult(
  error: string,
  attempts: Fc26FetchAttemptLog[],
  latencyMs: number
): Fc26FeedResult {
  return {
    success: false,
    sourceAvailable: false,
    isEmpty: true,
    feedState: 'EMPTY_FEED_DOWN',
    provider: 'Flux Officiel 1xBet FC26 Penalty (indisponible)',
    activeMirror: null,
    leagues: [],
    allMatches: [],
    penaltyMatches: [],
    dailyPenaltyTip: null,
    statisticsAvailable: false,
    fetchedAt: new Date().toISOString(),
    latencyMs,
    fromCache: false,
    error,
    attempts,
  };
}

/**
 * Récupère en temps réel les matchs, scores et statistiques FIFA / FC26 Penalty
 * directement depuis les miroirs officiels 1xBet / BetB2B.
 * En cas d'indisponibilité, retourne STRICTEMENT un état vide fail-safe (zero mock data).
 */
export async function fetchRealFc26PenaltyFeed(options?: {
  forceRefresh?: boolean;
  onlyPenalty?: boolean;
}): Promise<Fc26FeedResult> {
  const forceRefresh = Boolean(options?.forceRefresh);
  const onlyPenalty = Boolean(options?.onlyPenalty);
  const now = Date.now();

  if (!forceRefresh && cachedFeed) {
    const ttl = cachedFeed.result.sourceAvailable ? CACHE_TTL_MS : EMPTY_FAILURE_CACHE_TTL_MS;
    if (now - cachedFeed.storedAt < ttl) {
      const base = cachedFeed.result;
      if (!onlyPenalty) {
        return { ...base, fromCache: true };
      }
      const penLeagues = groupMatchesIntoLeagues(base.penaltyMatches);
      return {
        ...base,
        fromCache: true,
        allMatches: base.penaltyMatches,
        leagues: penLeagues,
        isEmpty: base.penaltyMatches.length === 0,
      };
    }
  }

  const startedAt = Date.now();
  lastAttemptAtGlobal = new Date(startedAt).toISOString();
  const attempts: Fc26FetchAttemptLog[] = [];
  const rawCollected: Array<{ item: any; mirror: string }> = [];
  let activeMirror: string | null = null;
  let anyMirrorSucceeded = false;

  // 1. Relais serveur optionnel (si configuré via variable d'environnement)
  const relay = await tryOptionalRelayFeed();
  if (relay.ok && relay.items.length > 0) {
    anyMirrorSucceeded = true;
    activeMirror = relay.sourceLabel || 'relay';
    for (const item of relay.items) {
      rawCollected.push({ item, mirror: activeMirror });
    }
  }

  // 2. Interroger les miroirs officiels 1xBet / BetB2B (LiveFeed + LineFeed)
  if (rawCollected.length === 0) {
    const liveEndpoints = [
      `/service-api/LiveFeed/Get1x2_VZip?sports=${SPORT_ID_FIFA_ESPORTS}&count=100&lng=fr&mode=4`,
      `/LiveFeed/Get1x2_VZip?sports=${SPORT_ID_FIFA_ESPORTS}&count=100&lng=fr&mode=4`,
    ];
    const lineEndpoints = [
      `/service-api/LineFeed/Get1x2_VZip?sports=${SPORT_ID_FIFA_ESPORTS}&count=100&lng=fr&mode=4`,
      `/LineFeed/Get1x2_VZip?sports=${SPORT_ID_FIFA_ESPORTS}&count=100&lng=fr&mode=4`,
    ];

    for (const host of ONEXBET_OFFICIAL_MIRRORS) {
      if (isMirrorCircuitOpen(host, Date.now())) {
        attempts.push({
          host,
          endpoint: 'circuit-breaker',
          ok: false,
          status: null,
          latencyMs: 0,
          itemCount: 0,
          reason: 'Circuit ouvert temporairement après échecs répétés',
        });
        continue;
      }

      // LiveFeed pour ce miroir
      let liveFetched = false;
      for (const ep of liveEndpoints) {
        const res = await fetchJsonFromOfficialMirror(host, ep, REQUEST_TIMEOUT_MS);
        const items = Array.isArray(res.json?.Value) ? res.json.Value : [];
        attempts.push({
          host,
          endpoint: ep,
          ok: res.ok,
          status: res.status,
          latencyMs: res.latencyMs,
          itemCount: items.length,
          reason: res.reason,
        });
        if (res.ok) {
          anyMirrorSucceeded = true;
          liveFetched = true;
          activeMirror = host;
          for (const item of items) {
            rawCollected.push({ item, mirror: host });
          }
          break;
        }
        // Si blocage Cloudflare / 403 / 429, inutile d'essayer le deuxième chemin sur le même hôte
        if (res.reason?.includes('HTML/Cloudflare') || res.status === 403 || res.status === 429) {
          break;
        }
      }

      // LineFeed pour ce miroir si LiveFeed a répondu ou n'a pas été bloqué
      if (liveFetched) {
        for (const ep of lineEndpoints) {
          const res = await fetchJsonFromOfficialMirror(host, ep, REQUEST_TIMEOUT_MS);
          const items = Array.isArray(res.json?.Value) ? res.json.Value : [];
          attempts.push({
            host,
            endpoint: ep,
            ok: res.ok,
            status: res.status,
            latencyMs: res.latencyMs,
            itemCount: items.length,
            reason: res.reason,
          });
          if (res.ok) {
            for (const item of items) {
              rawCollected.push({ item, mirror: host });
            }
            break;
          }
        }
        // Ce miroir officiel a répondu : inutile de solliciter les autres miroirs
        if (rawCollected.length > 0) break;
      }
    }
  }

  const totalLatencyMs = Date.now() - startedAt;

  // Fail-safe strict : si aucun miroir officiel n'a répondu -> état vide garanti (aucune fausse donnée)
  if (!anyMirrorSucceeded) {
    consecutiveGlobalFailures += 1;
    const summaryReason =
      attempts.find((a) => a.reason?.includes('Cloudflare'))?.reason ||
      attempts.find((a) => a.reason)?.reason ||
      'Tous les miroirs officiels 1xBet sont temporairement inaccessibles.';
    const emptyResult = buildEmptyFc26FeedResult(
      `Flux officiel 1xBet FC26 Penalty indisponible (${summaryReason}). État vide sécurisé affiché.`,
      attempts,
      totalLatencyMs
    );
    cachedFeed = { result: emptyResult, storedAt: Date.now() };
    return emptyResult;
  }

  consecutiveGlobalFailures = 0;
  const fetchedAt = new Date().toISOString();
  lastSuccessAtGlobal = fetchedAt;

  const mappedMatches: Fc26PenaltyLiveMatch[] = [];
  for (const entry of rawCollected) {
    const mapped = mapRawItemToFc26Match(entry.item, entry.mirror, fetchedAt);
    if (mapped) mappedMatches.push(mapped);
  }

  const uniqueAllMatches = deduplicateMatches(mappedMatches);
  const penaltyMatches = uniqueAllMatches.filter((m) => m.isPenalty);
  const leagues = groupMatchesIntoLeagues(uniqueAllMatches);
  const dailyPenaltyTip =
    (findDailyPenaltyTip(penaltyMatches) as Fc26PenaltyLiveMatch | null) ||
    (findDailyPenaltyTip(uniqueAllMatches) as Fc26PenaltyLiveMatch | null);

  const hasAnyRealStats = uniqueAllMatches.some((m) => m.statisticsAvailable);
  const fullResult: Fc26FeedResult = {
    success: true,
    sourceAvailable: true,
    isEmpty: uniqueAllMatches.length === 0,
    feedState: 'LIVE',
    provider: `Flux Officiel 1xBet (${activeMirror || 'direct'})`,
    activeMirror,
    leagues,
    allMatches: uniqueAllMatches,
    penaltyMatches,
    dailyPenaltyTip,
    statisticsAvailable: hasAnyRealStats,
    fetchedAt,
    latencyMs: totalLatencyMs,
    fromCache: false,
    attempts,
  };

  cachedFeed = { result: fullResult, storedAt: Date.now() };

  if (!onlyPenalty) {
    return fullResult;
  }

  return {
    ...fullResult,
    allMatches: penaltyMatches,
    leagues: groupMatchesIntoLeagues(penaltyMatches),
    isEmpty: penaltyMatches.length === 0,
  };
}

/**
 * Récupère le détail temps réel (score exact par période, statistiques et cotes)
 * d'un match FC26 Penalty précis via GetGameZip sur les miroirs officiels 1xBet.
 */
export async function fetchRealFc26PenaltyMatchDetail(
  rawGameId: string
): Promise<Fc26MatchDetailResult> {
  const cleanId = String(rawGameId || '').replace(/^fifa-real-/i, '').trim();
  const fetchedAt = new Date().toISOString();

  if (!/^\d{3,16}$/.test(cleanId)) {
    return {
      success: false,
      sourceAvailable: false,
      isEmpty: true,
      feedState: 'EMPTY_FEED_DOWN',
      gameId: cleanId,
      match: null,
      activeMirror: null,
      fetchedAt,
      error: 'Identifiant de match 1xBet invalide.',
    };
  }

  const now = Date.now();
  const endpoints = [
    `/service-api/LiveFeed/GetGameZip?id=${encodeURIComponent(cleanId)}&lng=fr`,
    `/LiveFeed/GetGameZip?id=${encodeURIComponent(cleanId)}&lng=fr`,
    `/service-api/LineFeed/GetGameZip?id=${encodeURIComponent(cleanId)}&lng=fr`,
    `/LineFeed/GetGameZip?id=${encodeURIComponent(cleanId)}&lng=fr`,
  ];

  for (const host of ONEXBET_OFFICIAL_MIRRORS) {
    if (isMirrorCircuitOpen(host, now)) continue;
    for (const ep of endpoints) {
      const res = await fetchJsonFromOfficialMirror(host, ep, DETAIL_TIMEOUT_MS);
      if (res.ok && res.json?.Value && typeof res.json.Value === 'object') {
        const mapped = mapRawItemToFc26Match(res.json.Value, host, fetchedAt);
        if (mapped) {
          return {
            success: true,
            sourceAvailable: true,
            isEmpty: false,
            feedState: 'LIVE',
            gameId: cleanId,
            match: mapped,
            activeMirror: host,
            fetchedAt,
          };
        }
      }
      if (res.reason?.includes('HTML/Cloudflare') || res.status === 403 || res.status === 429) {
        break;
      }
    }
  }

  return {
    success: false,
    sourceAvailable: false,
    isEmpty: true,
    feedState: 'EMPTY_FEED_DOWN',
    gameId: cleanId,
    match: null,
    activeMirror: null,
    fetchedAt,
    error: 'Détails temps réel indisponibles sur les miroirs officiels 1xBet.',
  };
}

export function getFc26PenaltyConnectorHealth(): {
  feedState: Fc26FeedState;
  lastSuccessAt: string | null;
  lastAttemptAt: string | null;
  consecutiveGlobalFailures: number;
  cachedMatchCount: number;
  cachedPenaltyMatchCount: number;
  mirrors: Fc26MirrorHealth[];
} {
  const now = Date.now();
  const mirrors = ONEXBET_OFFICIAL_MIRRORS.map((host) => {
    const h = getOrCreateMirrorHealth(host);
    return {
      ...h,
      circuitOpenUntil: h.circuitOpenUntil && h.circuitOpenUntil > now ? h.circuitOpenUntil : null,
    };
  });

  const feedState: Fc26FeedState = cachedFeed
    ? cachedFeed.result.feedState
    : consecutiveGlobalFailures > 0
    ? 'EMPTY_FEED_DOWN'
    : 'DEGRADED';

  return {
    feedState,
    lastSuccessAt: lastSuccessAtGlobal,
    lastAttemptAt: lastAttemptAtGlobal,
    consecutiveGlobalFailures,
    cachedMatchCount: cachedFeed?.result.allMatches.length || 0,
    cachedPenaltyMatchCount: cachedFeed?.result.penaltyMatches.length || 0,
    mirrors,
  };
}
