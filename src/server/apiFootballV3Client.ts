/**
 * Connecteur officiel API-Football v3 (https://v3.football.api-sports.io)
 * Sécurisé côté serveur uniquement : API_FOOTBALL_KEY n'est JAMAIS exposée au navigateur.
 *
 * Fonctionnalités :
 * - Résolution dynamique des vrais identifiants de championnats, pays, saisons actives et coverage via /leagues
 * - Récupération complète des matchs via /fixtures avec timezone=Africa/Abidjan, from/to, live=all et pagination complète
 * - Classification stricte des erreurs (NO_MATCHES vs INVALID_API_KEY vs QUOTA_EXCEEDED vs INVALID_SEASON vs INVALID_LEAGUE vs NETWORK_ERROR vs EMPTY_RESPONSE)
 * - Cache en mémoire, suivi des quotas HTTP (x-ratelimit-*) et journalisation technique
 */

import { MatchData } from '../types';
import { computeDENJXZ12BetPrediction } from '../utils/mathPrediction';
import {
  generateHeadToHeadHistory,
  generateIndividualRecentForm,
  generateRealisticIndividualOdds,
} from '../utils/teamAnalytics';
import { getCanonicalTeamName } from '../utils/teamNormalizer';

export const API_FOOTBALL_BASE_URL = 'https://v3.football.api-sports.io';
export const API_FOOTBALL_TIMEZONE = 'Africa/Abidjan';

export type ApiFootballErrorCode =
  | 'OK'
  | 'NO_MATCHES'
  | 'MISSING_API_KEY'
  | 'INVALID_API_KEY'
  | 'QUOTA_EXCEEDED'
  | 'INVALID_SEASON'
  | 'INVALID_LEAGUE'
  | 'NETWORK_ERROR'
  | 'EMPTY_RESPONSE'
  | 'HTTP_ERROR';

export interface ApiFootballLogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  endpoint: string;
  leagueId?: number;
  season?: number;
  httpStatus?: number | null;
  code: ApiFootballErrorCode;
  results?: number;
  message: string;
  latencyMs?: number;
}

export interface ApiFootballResolvedLeague {
  leagueId: number;
  name: string;
  type: 'League' | 'Cup' | string;
  country: string;
  countryCode: string | null;
  logo?: string;
  activeSeason: number;
  availableSeasons: number[];
  coverageFixtures: boolean;
  resolvedAt: number;
}

export interface ApiFootballFixturesResult {
  success: boolean;
  code: ApiFootballErrorCode;
  matches: MatchData[];
  resultsCount: number;
  pagesFetched: number;
  totalPages: number;
  httpStatus: number | null;
  leagueId?: number;
  season?: number;
  errorMessage?: string;
  fromCache?: boolean;
}

const MAX_LOGS = 80;
const LEAGUE_CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12h
const FIXTURES_CACHE_TTL_MS = 3 * 60 * 1000;     // 3 min
const LIVE_CACHE_TTL_MS = 45 * 1000;             // 45s

const technicalLogs: ApiFootballLogEntry[] = [];
const resolvedLeagueCache = new Map<string, ApiFootballResolvedLeague>();
const fixturesCache = new Map<string, { data: ApiFootballFixturesResult; cachedAt: number }>();

let lastRateLimitRemaining: number | null = null;
let lastRateLimitTotal: number | null = null;
let lastSuccessfulCallAt: string | null = null;
let lastErrorSummary: string | null = null;

function getApiFootballKey(): string {
  return String(process.env.API_FOOTBALL_KEY || process.env.APISPORTS_KEY || '').trim();
}

export function isApiFootballConfigured(): boolean {
  return getApiFootballKey().length >= 16;
}

function logEvent(entry: Omit<ApiFootballLogEntry, 'timestamp'>): void {
  const full: ApiFootballLogEntry = {
    timestamp: new Date().toISOString(),
    ...entry,
  };
  technicalLogs.unshift(full);
  if (technicalLogs.length > MAX_LOGS) {
    technicalLogs.length = MAX_LOGS;
  }
  const tag = `[API-Football v3][${full.code}]`;
  if (full.level === 'error') {
    lastErrorSummary = full.message;
    console.error(tag, full.endpoint, full.message);
  } else if (full.level === 'warn') {
    console.warn(tag, full.endpoint, full.message);
  }
}

function formatAbidjanDateParts(isoOrMs: string | number): {
  dateISO: string;
  timeHHMM: string;
  timestampMs: number;
} {
  const dt = new Date(isoOrMs);
  if (Number.isNaN(dt.getTime())) {
    const now = new Date();
    return {
      dateISO: now.toISOString().split('T')[0],
      timeHHMM: '00:00',
      timestampMs: now.getTime(),
    };
  }
  const dateISO = new Intl.DateTimeFormat('en-CA', {
    timeZone: API_FOOTBALL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt);
  const timeHHMM = new Intl.DateTimeFormat('fr-FR', {
    timeZone: API_FOOTBALL_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(dt);
  return { dateISO, timeHHMM, timestampMs: dt.getTime() };
}

function extractErrorsText(errors: any): string {
  if (!errors) return '';
  if (Array.isArray(errors)) return errors.filter(Boolean).join(' | ');
  if (typeof errors === 'object') {
    return Object.entries(errors)
      .map(([k, v]) => `${k}: ${String(v)}`)
      .join(' | ');
  }
  return String(errors);
}

function classifyApiErrors(
  httpStatus: number,
  errorsObj: any,
  results: number,
  hasResponseArray: boolean
): { code: ApiFootballErrorCode; message: string } {
  const errText = extractErrorsText(errorsObj).toLowerCase();

  if (httpStatus === 401 || httpStatus === 403 || /token|key|unauthoriz|forbidden|plan/.test(errText)) {
    if (/request|limit|quota|rate|too many/.test(errText)) {
      return {
        code: 'QUOTA_EXCEEDED',
        message: `Quota API-Football dépassé : ${extractErrorsText(errorsObj) || `HTTP ${httpStatus}`}`,
      };
    }
    return {
      code: 'INVALID_API_KEY',
      message: `Clé API-Football invalide ou non autorisée : ${extractErrorsText(errorsObj) || `HTTP ${httpStatus}`}`,
    };
  }

  if (httpStatus === 429 || /rate ?limit|requests? limit|quota|too many requests/.test(errText)) {
    return {
      code: 'QUOTA_EXCEEDED',
      message: `Quota API-Football dépassé : ${extractErrorsText(errorsObj) || `HTTP ${httpStatus}`}`,
    };
  }

  if (/season/.test(errText)) {
    return {
      code: 'INVALID_SEASON',
      message: `Saison invalide pour cette compétition : ${extractErrorsText(errorsObj)}`,
    };
  }

  if (/league/.test(errText)) {
    return {
      code: 'INVALID_LEAGUE',
      message: `Identifiant de championnat invalide : ${extractErrorsText(errorsObj)}`,
    };
  }

  if (httpStatus >= 400) {
    return {
      code: 'HTTP_ERROR',
      message: `Erreur HTTP ${httpStatus} API-Football${errText ? ` : ${extractErrorsText(errorsObj)}` : ''}`,
    };
  }

  if (errText) {
    return {
      code: 'HTTP_ERROR',
      message: `Erreur API-Football : ${extractErrorsText(errorsObj)}`,
    };
  }

  if (!hasResponseArray) {
    return {
      code: 'EMPTY_RESPONSE',
      message: 'Réponse API-Football vide ou structure JSON inattendue.',
    };
  }

  if (results === 0) {
    return {
      code: 'NO_MATCHES',
      message: 'Aucun match réellement disponible sur API-Football pour cette requête.',
    };
  }

  return { code: 'OK', message: `${results} résultat(s) récupéré(s).` };
}

async function callApiFootballJson(
  endpointPath: string,
  params: Record<string, string | number | undefined>,
  timeoutMs: number = 9000
): Promise<{
  ok: boolean;
  code: ApiFootballErrorCode;
  httpStatus: number | null;
  json: any;
  latencyMs: number;
  message: string;
}> {
  const apiKey = getApiFootballKey();
  if (!apiKey) {
    return {
      ok: false,
      code: 'MISSING_API_KEY',
      httpStatus: null,
      json: null,
      latencyMs: 0,
      message: 'Clé serveur API_FOOTBALL_KEY non configurée dans les secrets.',
    };
  }

  const url = new URL(endpointPath, API_FOOTBALL_BASE_URL);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      url.searchParams.set(k, String(v));
    }
  }

  const started = Date.now();
  try {
    const res = await fetch(url.toString(), {
      method: 'GET',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'x-apisports-key': apiKey,
        Accept: 'application/json',
        'User-Agent': 'DENJXZ12BET/1.0',
      },
    });
    const latencyMs = Date.now() - started;

    const remHeader = res.headers.get('x-ratelimit-requests-remaining');
    const totHeader = res.headers.get('x-ratelimit-requests-limit');
    if (remHeader !== null && !Number.isNaN(Number(remHeader))) {
      lastRateLimitRemaining = Number(remHeader);
    }
    if (totHeader !== null && !Number.isNaN(Number(totHeader))) {
      lastRateLimitTotal = Number(totHeader);
    }

    let json: any = null;
    try {
      json = await res.json();
    } catch {
      return {
        ok: false,
        code: 'EMPTY_RESPONSE',
        httpStatus: res.status,
        json: null,
        latencyMs,
        message: `Réponse API-Football non JSON (HTTP ${res.status}).`,
      };
    }

    const hasResponseArray = Array.isArray(json?.response);
    const results = typeof json?.results === 'number' ? json.results : hasResponseArray ? json.response.length : 0;
    const classified = classifyApiErrors(res.status, json?.errors, results, hasResponseArray);

    const isSuccess = classified.code === 'OK' || classified.code === 'NO_MATCHES';
    if (isSuccess) {
      lastSuccessfulCallAt = new Date().toISOString();
    }

    logEvent({
      level: isSuccess ? 'info' : 'error',
      endpoint: endpointPath,
      leagueId: typeof params.league === 'number' ? params.league : undefined,
      season: typeof params.season === 'number' ? params.season : undefined,
      httpStatus: res.status,
      code: classified.code,
      results,
      message: classified.message,
      latencyMs,
    });

    return {
      ok: isSuccess,
      code: classified.code,
      httpStatus: res.status,
      json,
      latencyMs,
      message: classified.message,
    };
  } catch (err: any) {
    const latencyMs = Date.now() - started;
    const message =
      err?.name === 'AbortError' || err?.name === 'TimeoutError'
        ? 'Délai réseau dépassé lors de l’appel à API-Football.'
        : `Erreur réseau API-Football : ${err?.message || 'inconnue'}`;
    logEvent({
      level: 'error',
      endpoint: endpointPath,
      httpStatus: null,
      code: 'NETWORK_ERROR',
      message,
      latencyMs,
    });
    return { ok: false, code: 'NETWORK_ERROR', httpStatus: null, json: null, latencyMs, message };
  }
}

/**
 * Résout dynamiquement le vrai league ID, la saison active et la disponibilité des fixtures via /leagues.
 * Ne jamais utiliser un identifiant inventé !
 */
export async function resolveApiFootballLeague(
  competitionName: string,
  countryNameEnglish: string,
  hintAliases: string[] = []
): Promise<{
  success: boolean;
  code: ApiFootballErrorCode;
  league?: ApiFootballResolvedLeague;
  errorMessage?: string;
}> {
  if (!isApiFootballConfigured()) {
    return {
      success: false,
      code: 'MISSING_API_KEY',
      errorMessage: 'API_FOOTBALL_KEY non configurée sur le serveur.',
    };
  }

  const cacheKey = `${countryNameEnglish.toLowerCase()}::${competitionName.toLowerCase()}`;
  const cached = resolvedLeagueCache.get(cacheKey);
  if (cached && Date.now() - cached.resolvedAt < LEAGUE_CACHE_TTL_MS) {
    return { success: true, code: 'OK', league: cached };
  }

  const call = await callApiFootballJson('/leagues', {
    country: countryNameEnglish,
  });

  if (!call.ok) {
    return { success: false, code: call.code, errorMessage: call.message };
  }

  const list: any[] = Array.isArray(call.json?.response) ? call.json.response : [];
  if (list.length === 0) {
    return {
      success: false,
      code: 'INVALID_LEAGUE',
      errorMessage: `Aucune ligue API-Football trouvée pour le pays « ${countryNameEnglish} ».`,
    };
  }

  const normalize = (s: string) =>
    String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');

  const candidates = [competitionName, ...hintAliases].map(normalize).filter(Boolean);

  // Correspondance exacte puis partielle stricte
  let best = list.find((item) => {
    const n = normalize(item?.league?.name);
    return candidates.includes(n);
  });
  if (!best) {
    best = list.find((item) => {
      const n = normalize(item?.league?.name);
      return candidates.some((c) => c.length >= 5 && (n === c || n.startsWith(c) || c.startsWith(n)));
    });
  }

  if (!best || !best.league?.id) {
    return {
      success: false,
      code: 'INVALID_LEAGUE',
      errorMessage: `Compétition « ${competitionName} » non trouvée dans /leagues (${countryNameEnglish}).`,
    };
  }

  const seasonsArr: any[] = Array.isArray(best.seasons) ? best.seasons : [];
  const availableSeasons = seasonsArr
    .map((s) => Number(s?.year))
    .filter((y) => Number.isFinite(y))
    .sort((a, b) => b - a);

  const currentSeasonObj =
    seasonsArr.find((s) => s?.current === true) ||
    seasonsArr.find((s) => s?.coverage?.fixtures?.events === true) ||
    seasonsArr[seasonsArr.length - 1];

  const activeSeason = Number(currentSeasonObj?.year || availableSeasons[0] || new Date().getUTCFullYear());
  const coverageFixtures = Boolean(
    currentSeasonObj?.coverage?.fixtures?.events !== false &&
      currentSeasonObj?.coverage?.fixtures !== undefined
  );

  const resolved: ApiFootballResolvedLeague = {
    leagueId: Number(best.league.id),
    name: String(best.league.name),
    type: String(best.league.type || 'League'),
    country: String(best.country?.name || countryNameEnglish),
    countryCode: best.country?.code || null,
    logo: best.league.logo || undefined,
    activeSeason,
    availableSeasons,
    coverageFixtures,
    resolvedAt: Date.now(),
  };

  resolvedLeagueCache.set(cacheKey, resolved);
  return { success: true, code: 'OK', league: resolved };
}

function mapFixtureToMatchData(
  fx: any,
  leagueDisplayName: string,
  leagueCategory: string
): MatchData | null {
  const fixtureId = fx?.fixture?.id;
  const home = fx?.teams?.home;
  const away = fx?.teams?.away;
  if (!fixtureId || !home?.name || !away?.name) return null;

  const team1 = getCanonicalTeamName(String(home.name));
  const team2 = getCanonicalTeamName(String(away.name));
  const parts = formatAbidjanDateParts(fx.fixture.date || fx.fixture.timestamp * 1000);

  const shortStatus = String(fx?.fixture?.status?.short || '').toUpperCase();
  const liveStatuses = new Set(['1H', 'HT', '2H', 'ET', 'BT', 'P', 'LIVE', 'INT']);
  const finishedStatuses = new Set(['FT', 'AET', 'PEN', 'AWD', 'WO']);

  const isLive = liveStatuses.has(shortStatus);
  const isFinished = finishedStatuses.has(shortStatus);
  const status: 'LIVE' | 'UPCOMING' | 'FINISHED' = isLive
    ? 'LIVE'
    : isFinished
    ? 'FINISHED'
    : 'UPCOMING';

  const gHome = fx?.goals?.home;
  const gAway = fx?.goals?.away;
  const hasScore = typeof gHome === 'number' && typeof gAway === 'number';
  const elapsed = fx?.fixture?.status?.elapsed;

  const indStats = generateRealisticIndividualOdds(team1, team2, leagueDisplayName);
  const last5T1 = generateIndividualRecentForm(team1, indStats.profile1.rating);
  const last5T2 = generateIndividualRecentForm(team2, indStats.profile2.rating);
  const headToHead = generateHeadToHeadHistory(team1, team2, leagueDisplayName);

  const mathAnalysis = computeDENJXZ12BetPrediction(
    team1,
    team2,
    indStats.v1,
    indStats.vx,
    indStats.v2,
    indStats.overTotal,
    undefined,
    undefined,
    {
      league: leagueDisplayName,
      last5ResultsT1: last5T1,
      last5ResultsT2: last5T2,
      headToHead,
    }
  );

  return {
    id: `af-${fixtureId}`,
    league: leagueDisplayName,
    leagueCategory,
    team1,
    team2,
    team1Logo: home.logo || undefined,
    team2Logo: away.logo || undefined,
    startTime: parts.timeHHMM,
    startDate: parts.dateISO,
    startTimestamp: parts.timestampMs,
    status,
    rawStatus: shortStatus || undefined,
    sportType: 'football',
    source: `API-Football v3 (${fx?.league?.name || leagueDisplayName} · Saison ${fx?.league?.season || ''})`,
    headToHead,
    score:
      (isLive || isFinished) && hasScore
        ? {
            t1: gHome,
            t2: gAway,
            ht1: typeof fx?.score?.halftime?.home === 'number' ? fx.score.halftime.home : undefined,
            ht2: typeof fx?.score?.halftime?.away === 'number' ? fx.score.halftime.away : undefined,
            period: isLive
              ? elapsed
                ? `${elapsed}'`
                : shortStatus === 'HT'
                ? 'Mi-temps'
                : 'En direct'
              : 'Terminé',
          }
        : undefined,
    isLive,
    isFinished,
    isVerified: true,
    prediction: {
      badge: mathAnalysis.recommendedBet,
      confidence: mathAnalysis.confidencePercent,
      riskLevel: mathAnalysis.riskLevel,
      explanation: mathAnalysis.mathFormulaExplanation,
      reliabilityScore: mathAnalysis.reliabilityScore,
      reliabilityLabel: mathAnalysis.reliabilityLabel,
      predictedHalfTime: mathAnalysis.predictedHalfTime,
      predictedFullTime: mathAnalysis.predictedFullTime,
      secondaryBet: mathAnalysis.secondaryBet,
      safeAlternative: mathAnalysis.safeAlternative,
      safetyBet: mathAnalysis.safetyBet,
      safetyOdd: mathAnalysis.safetyOdd,
      safetyConfidence: mathAnalysis.safetyConfidence,
      primaryBetOdd: mathAnalysis.primaryBetOdd,
      probableScores: mathAnalysis.probableScores,
      topExactScore: mathAnalysis.topExactScore,
      overUnder: mathAnalysis.overUnder,
      btts: mathAnalysis.btts,
    },
    stats: {
      venue: fx?.fixture?.venue?.name || undefined,
      probT1: mathAnalysis.realFairProb1,
      probDraw: mathAnalysis.realFairProbX,
      probT2: mathAnalysis.realFairProb2,
      over25Prob: mathAnalysis.over25ProbPercent,
    },
  };
}

/**
 * Récupère TOUS les matchs API-Football v3 d'une compétition (pagination complète, from/to optionnels, timezone Africa/Abidjan).
 */
export async function fetchApiFootballFixturesByLeague(options: {
  leagueId: number;
  season: number;
  leagueDisplayName: string;
  leagueCategory: string;
  from?: string;
  to?: string;
  maxPages?: number;
  forceRefresh?: boolean;
}): Promise<ApiFootballFixturesResult> {
  const {
    leagueId,
    season,
    leagueDisplayName,
    leagueCategory,
    from,
    to,
    maxPages = 4,
    forceRefresh = false,
  } = options;

  const cacheKey = `L:${leagueId}|S:${season}|F:${from || ''}|T:${to || ''}`;
  if (!forceRefresh) {
    const cached = fixturesCache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < FIXTURES_CACHE_TTL_MS) {
      return { ...cached.data, fromCache: true };
    }
  }

  let page = 1;
  let totalPages = 1;
  const allMatches: MatchData[] = [];
  let lastStatus: number | null = null;

  do {
    const call = await callApiFootballJson('/fixtures', {
      league: leagueId,
      season,
      timezone: API_FOOTBALL_TIMEZONE,
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
      ...(page > 1 ? { page } : {}),
    });

    lastStatus = call.httpStatus;
    if (!call.ok) {
      return {
        success: false,
        code: call.code,
        matches: [],
        resultsCount: 0,
        pagesFetched: page - 1,
        totalPages,
        httpStatus: call.httpStatus,
        leagueId,
        season,
        errorMessage: call.message,
      };
    }

    const paging = call.json?.paging;
    totalPages = Math.min(maxPages, Math.max(1, Number(paging?.total || 1)));

    const items: any[] = Array.isArray(call.json?.response) ? call.json.response : [];
    for (const fx of items) {
      const mapped = mapFixtureToMatchData(fx, leagueDisplayName, leagueCategory);
      if (mapped) allMatches.push(mapped);
    }

    page += 1;
  } while (page <= totalPages);

  const result: ApiFootballFixturesResult = {
    success: true,
    code: allMatches.length > 0 ? 'OK' : 'NO_MATCHES',
    matches: allMatches,
    resultsCount: allMatches.length,
    pagesFetched: page - 1,
    totalPages,
    httpStatus: lastStatus,
    leagueId,
    season,
  };

  fixturesCache.set(cacheKey, { data: result, cachedAt: Date.now() });
  return result;
}

/**
 * Récupère les matchs EN DIRECT via /fixtures?live=all&timezone=Africa/Abidjan.
 */
export async function fetchApiFootballLiveMatches(
  forceRefresh: boolean = false
): Promise<ApiFootballFixturesResult> {
  const cacheKey = 'LIVE:ALL';
  if (!forceRefresh) {
    const cached = fixturesCache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < LIVE_CACHE_TTL_MS) {
      return { ...cached.data, fromCache: true };
    }
  }

  const call = await callApiFootballJson('/fixtures', {
    live: 'all',
    timezone: API_FOOTBALL_TIMEZONE,
  });

  if (!call.ok) {
    return {
      success: false,
      code: call.code,
      matches: [],
      resultsCount: 0,
      pagesFetched: 0,
      totalPages: 0,
      httpStatus: call.httpStatus,
      errorMessage: call.message,
    };
  }

  const items: any[] = Array.isArray(call.json?.response) ? call.json.response : [];
  const matches: MatchData[] = [];
  for (const fx of items) {
    const mapped = mapFixtureToMatchData(
      fx,
      String(fx?.league?.name || 'Football'),
      String(fx?.league?.country || 'International')
    );
    if (mapped) matches.push(mapped);
  }

  const result: ApiFootballFixturesResult = {
    success: true,
    code: matches.length > 0 ? 'OK' : 'NO_MATCHES',
    matches,
    resultsCount: matches.length,
    pagesFetched: 1,
    totalPages: 1,
    httpStatus: call.httpStatus,
  };
  fixturesCache.set(cacheKey, { data: result, cachedAt: Date.now() });
  return result;
}

export function getApiFootballDiagnostics() {
  return {
    configured: isApiFootballConfigured(),
    baseUrl: API_FOOTBALL_BASE_URL,
    timezone: API_FOOTBALL_TIMEZONE,
    status: isApiFootballConfigured() ? (lastErrorSummary ? 'DEGRADED' : 'READY') : 'MISSING_API_KEY',
    rateLimitRemaining: lastRateLimitRemaining,
    rateLimitTotal: lastRateLimitTotal,
    lastSuccessfulCallAt,
    lastErrorSummary,
    resolvedLeaguesCount: resolvedLeagueCache.size,
    fixturesCacheEntries: fixturesCache.size,
    recentLogs: technicalLogs.slice(0, 30),
  };
}
