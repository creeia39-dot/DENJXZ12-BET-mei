import { MatchData, Odds } from '../types';
import { getClubLogo } from '../utils/clubLogos';
import { computeDENJXZ12BetPrediction } from '../utils/mathPrediction';
import { deduplicateMatchList, getCanonicalTeamName } from '../utils/teamNormalizer';
import { validateExternalSourceUrl } from './browserSourceService';

/**
 * Connecteur officiel temps réel 1xBet Football (LiveFeed + LineFeed paginé par championnat).
 * - Miroirs strictement allowlistés (protection SSRF via validateExternalSourceUrl)
 * - Validation JSON stricte (rejette HTML / défis Cloudflare / pages géo-bloquées)
 * - Circuit breaker par miroir et bascule automatique
 * - Pagination complète sur TOUS les championnats de football disponibles (1ère/2ème div., coupes,
 *   international, féminin, jeunes), filtrant uniquement les marchés spéciaux/virtuels non-matchs.
 * - Fuseau horaire strict : Africa/Abidjan (UTC+0).
 * - Zéro donnée fictive : fail-safe propre avec diagnostics détaillés.
 */

export const ONEXBET_FOOTBALL_MIRRORS = [
  '1xbet.ci',
  '1xbet.cm',
  '1xbet.sn',
  '1xbet.mobi',
] as const;

const SPORT_ID_FOOTBALL = 1;
const LIVE_CACHE_TTL_MS = 15_000;
const LINE_CACHE_TTL_MS = 60_000;
const CHAMPS_CACHE_TTL_MS = 5 * 60_000;
const REQUEST_TIMEOUT_MS = 4_500;
const CHAMPS_BATCH_CONCURRENCY = 10;
const CIRCUIT_FAILURE_THRESHOLD = 3;
const CIRCUIT_COOLDOWN_MS = 60_000;
const MAX_LINE_CHAMPS_PER_CYCLE = 260;

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const TEAM_LOGO_CDN_BASE = 'https://v3.traincdn.com/sfiles/logo_teams';

const NON_MATCH_CHAMP_REGEX =
  /[eé]quipe\s*vs\.?\s*joueur|joueur\s*vs\.?\s*[eé]quipe|joueur\s*vs\.?\s*joueur|team\s*vs\.?\s*player|player\s*vs\.?\s*team|player\s*vs\.?\s*player|\bvs\.?\s*joueur\b|\bvs\.?\s*player\b|\bduel(s)?\s+de\s+joueurs?\b|statistiques?\s+(des?\s+)?joueurs?|player\s+(stats?|specials?|props?|duels?)|paris sp[eé]ciaux|statistiques du round|matchs alternatifs|alternatifs|\bduels\b|special bets|enhanced daily|stats de la journ[eé]e|pari du jour|meilleur buteur|\bvainqueur\b|hors-saison|transferts|long terme|r[eé]sultat de la journ[eé]e|\besoccer\b|\besports?\b|\bvirtual\b|\bcyber\b|\bfifa\b|\bfc\s*2[4567]\b|\bvolta\b|\bshort football\b|\bbudnesliga\b|\blfl\s*5x5\b|\bsrl\b|\bsimulated\b|\bstudent league\b|\b[2345][xх][2345]\b/i;

const SYNTHETIC_TEAM_REGEX =
  /^(home|away|total|sp[eé]cial|joueur|player|domicile|ext[eé]rieur|[aà]\s+domicile|[aà]\s+l['’]?ext[eé]rieur)\b|\(\s*(paris\s+sp[eé]ciaux|special\s+bets?|buts|goals|corners|cartons|cards|tirs|shots|fautes|fouls)\s*\)/i;

export interface OneXBetChampionshipMeta {
  id: number;
  name: string;
  nameEn?: string;
  countryName?: string;
  countryId?: number;
  gameCount: number;
  image?: string;
  source: 'LIVE' | 'LINE' | 'BOTH';
}

export interface OneXBetMirrorHealth {
  host: string;
  consecutiveFailures: number;
  circuitOpenUntil: number | null;
  lastStatus: number | null;
  lastError: string | null;
  lastLatencyMs: number | null;
  lastSuccessAt: string | null;
}

export interface OneXBetFootballDiagnostics {
  activeMirror: string | null;
  liveSourceOk: boolean;
  lineSourceOk: boolean;
  lastLiveSyncAt: string | null;
  lastLineSyncAt: string | null;
  lastChampsSyncAt: string | null;
  liveCount: number;
  lineCount: number;
  finishedTrackedTodayCount: number;
  totalChampionshipsRaw: number;
  totalChampionshipsFiltered: number;
  champsFetched: number;
  champsFailed: number;
  pagesRequestsIssued: number;
  lastLiveError: string | null;
  lastLineError: string | null;
  mirrorHealth: OneXBetMirrorHealth[];
  sampleChampionships: Array<{ id: number; name: string; gameCount: number }>;
}

interface RawOneXBetEvent {
  T?: number;
  G?: number;
  C?: number;
  P?: number;
}

interface RawOneXBetPeriod {
  Key?: number;
  Value?: {
    S1?: number;
    S2?: number;
    NF?: string;
  };
}

interface RawOneXBetStatValue {
  ID?: number;
  S1?: string;
  S2?: string;
  N?: string;
}

interface RawOneXBetGame {
  I?: number;
  LI?: number;
  CI?: number;
  L?: string;
  LE?: string;
  CN?: string;
  O1?: string;
  O2?: string;
  O1E?: string;
  O2E?: string;
  O1IMG?: string[];
  O2IMG?: string[];
  S?: number;
  SC?: {
    FS?: { S1?: number; S2?: number };
    PS?: RawOneXBetPeriod[];
    CP?: number;
    CPS?: string;
    SLS?: string;
    TS?: number;
    ST?: Array<{ Key?: number; Value?: RawOneXBetStatValue[] }>;
  };
  E?: RawOneXBetEvent[];
}

interface RawOneXBetChamp {
  SI?: number;
  LI?: number;
  CI?: number;
  L?: string;
  LE?: string;
  CN?: string;
  GC?: number;
  CHIMG?: string;
}

interface TrackedLiveEntry {
  match: MatchData;
  lastSeenAt: number;
  maxMinuteSeen: number;
  dateISO: string;
}

const mirrorHealthMap = new Map<string, OneXBetMirrorHealth>();
const trackedLiveMap = new Map<string, TrackedLiveEntry>();
const trackedFinishedTodayMap = new Map<string, MatchData>();

let cachedLive: { matches: MatchData[]; fetchedAt: number; mirror: string | null; ok: boolean; error: string | null } | null = null;
let cachedChamps: { list: OneXBetChampionshipMeta[]; rawCount: number; fetchedAt: number; mirror: string | null } | null = null;
let cachedLine: {
  matches: MatchData[];
  fetchedAt: number;
  mirror: string | null;
  ok: boolean;
  error: string | null;
  champsFetched: number;
  champsFailed: number;
  pagesRequestsIssued: number;
} | null = null;

let inFlightLivePromise: Promise<{ matches: MatchData[]; sourceAvailable: boolean; activeMirror: string | null; error?: string }> | null = null;
let inFlightLinePromise: Promise<{
  matches: MatchData[];
  sourceAvailable: boolean;
  activeMirror: string | null;
  championshipsCount: number;
  champsFetched: number;
  champsFailed: number;
  error?: string;
}> | null = null;

let activeMirrorGlobal: string | null = null;

export function formatAbidjanParts(dateInput?: string | number | Date): { dateISO: string; timeHHMM: string } {
  const dt = dateInput !== undefined && dateInput !== null ? new Date(dateInput) : new Date();
  const safeDt = Number.isNaN(dt.getTime()) ? new Date() : dt;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Abidjan',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(safeDt);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  const hh = String(Number(get('hour')) % 24).padStart(2, '0');
  return {
    dateISO: `${get('year')}-${get('month')}-${get('day')}`,
    timeHHMM: `${hh}:${get('minute')}`,
  };
}

function getOrCreateMirrorHealth(host: string): OneXBetMirrorHealth {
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
    health.circuitOpenUntil = null;
    health.consecutiveFailures = Math.max(0, CIRCUIT_FAILURE_THRESHOLD - 1);
    return false;
  }
  return true;
}

function recordMirrorSuccess(host: string, status: number, latencyMs: number): void {
  const h = getOrCreateMirrorHealth(host);
  h.consecutiveFailures = 0;
  h.circuitOpenUntil = null;
  h.lastStatus = status;
  h.lastError = null;
  h.lastLatencyMs = latencyMs;
  h.lastSuccessAt = new Date().toISOString();
  activeMirrorGlobal = host;
}

function recordMirrorFailure(host: string, status: number | null, latencyMs: number, error: string): void {
  const h = getOrCreateMirrorHealth(host);
  h.consecutiveFailures += 1;
  h.lastStatus = status;
  h.lastLatencyMs = latencyMs;
  h.lastError = error.slice(0, 180);
  if (h.consecutiveFailures >= CIRCUIT_FAILURE_THRESHOLD) {
    h.circuitOpenUntil = Date.now() + CIRCUIT_COOLDOWN_MS;
  }
}

function isLikelyHtmlOrChallenge(body: string, contentType: string): boolean {
  const ct = contentType.toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/xhtml')) return true;
  const head = body.slice(0, 512).toLowerCase().trimStart();
  return head.startsWith('<!doctype') || head.startsWith('<html') || head.includes('cloudflare') || head.includes('captcha');
}

function buildOrderedMirrors(preferred?: string | null): string[] {
  const list = [...ONEXBET_FOOTBALL_MIRRORS] as string[];
  const pick = preferred && list.includes(preferred) ? preferred : activeMirrorGlobal;
  if (!pick || !list.includes(pick)) return list;
  return [pick, ...list.filter((m) => m !== pick)];
}

async function fetchJsonFromHost<T = any>(
  host: string,
  pathAndQuery: string,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<{ ok: boolean; status: number | null; data: T | null; error?: string; latencyMs: number }> {
  if (!(ONEXBET_FOOTBALL_MIRRORS as readonly string[]).includes(host)) {
    return { ok: false, status: null, data: null, error: 'Hôte non autorisé', latencyMs: 0 };
  }
  const url = `https://${host}${pathAndQuery}`;
  let validatedUrl: URL;
  try {
    validatedUrl = await validateExternalSourceUrl(url);
  } catch (err: any) {
    return { ok: false, status: null, data: null, error: err?.message || 'URL refusée', latencyMs: 0 };
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(validatedUrl.toString(), {
      method: 'GET',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json, text/plain, */*',
        'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8',
      },
      signal: controller.signal,
    });
    const latencyMs = Date.now() - startedAt;
    const text = await res.text();
    const contentType = res.headers.get('content-type') || '';

    if (!res.ok) {
      const msg = `HTTP ${res.status}`;
      recordMirrorFailure(host, res.status, latencyMs, msg);
      return { ok: false, status: res.status, data: null, error: msg, latencyMs };
    }
    if (isLikelyHtmlOrChallenge(text, contentType)) {
      const msg = 'Réponse HTML / défi anti-bot reçue';
      recordMirrorFailure(host, res.status, latencyMs, msg);
      return { ok: false, status: res.status, data: null, error: msg, latencyMs };
    }
    let parsed: any;
    try {
      parsed = JSON.parse(text);
    } catch {
      const msg = 'JSON invalide';
      recordMirrorFailure(host, res.status, latencyMs, msg);
      return { ok: false, status: res.status, data: null, error: msg, latencyMs };
    }
    if (parsed && parsed.Success === false) {
      const msg = parsed.Error || 'Flux 1xBet Success=false';
      recordMirrorFailure(host, res.status, latencyMs, msg);
      return { ok: false, status: res.status, data: null, error: msg, latencyMs };
    }

    recordMirrorSuccess(host, res.status, latencyMs);
    return { ok: true, status: res.status, data: parsed as T, latencyMs };
  } catch (err: any) {
    const latencyMs = Date.now() - startedAt;
    const msg = err?.name === 'AbortError' ? `Timeout (${timeoutMs}ms)` : err?.message || 'Erreur réseau';
    recordMirrorFailure(host, null, latencyMs, msg);
    return { ok: false, status: null, data: null, error: msg, latencyMs };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJsonWithMirrorFailover<T = any>(
  pathAndQuery: string,
  preferredHost?: string | null
): Promise<{ ok: boolean; data: T | null; host: string | null; error?: string }> {
  const now = Date.now();
  const mirrors = buildOrderedMirrors(preferredHost);
  let lastError = 'Aucun miroir 1xBet disponible';

  // Essai normal sur miroirs dont le circuit est fermé
  for (const host of mirrors) {
    if (isMirrorCircuitOpen(host, now)) continue;
    const r = await fetchJsonFromHost<T>(host, pathAndQuery);
    if (r.ok && r.data !== null) {
      return { ok: true, data: r.data, host };
    }
    if (r.error) lastError = `${host}: ${r.error}`;
  }

  // Fallback si tous les circuits étaient ouverts : tenter quand même le premier miroir
  const openOnly = mirrors.filter((h) => isMirrorCircuitOpen(h, now));
  if (openOnly.length > 0 && openOnly.length === mirrors.length) {
    const r = await fetchJsonFromHost<T>(openOnly[0], pathAndQuery);
    if (r.ok && r.data !== null) {
      return { ok: true, data: r.data, host: openOnly[0] };
    }
    if (r.error) lastError = `${openOnly[0]}: ${r.error}`;
  }

  return { ok: false, data: null, host: null, error: lastError };
}

function buildTeamLogoUrl(imgArr: string[] | undefined, teamName: string): string | undefined {
  const first = Array.isArray(imgArr) ? imgArr.find((x) => typeof x === 'string' && x.trim().length > 0) : undefined;
  if (first) {
    const cleaned = first.trim().replace(/^\/+/, '');
    if (/^[a-zA-Z0-9._-]+$/.test(cleaned)) {
      return `${TEAM_LOGO_CDN_BASE}/${cleaned}`;
    }
  }
  const fallback = getClubLogo(teamName);
  return fallback || undefined;
}

function extractOdds(events: RawOneXBetEvent[] | undefined): Odds | undefined {
  if (!Array.isArray(events) || events.length === 0) return undefined;
  let v1: number | undefined;
  let vx: number | undefined;
  let v2: number | undefined;
  let dc1x: number | undefined;
  let dc12: number | undefined;
  let dcx2: number | undefined;
  let overTotal: number | undefined;
  let overVal: number | undefined;
  let bestOverDiff = Number.POSITIVE_INFINITY;

  for (const e of events) {
    const odd = typeof e.C === 'number' && Number.isFinite(e.C) && e.C > 1.0 ? e.C : undefined;
    if (!odd) continue;
    if (e.G === 1 || e.G === undefined) {
      if (e.T === 1 && !v1) v1 = odd;
      else if (e.T === 2 && !vx) vx = odd;
      else if (e.T === 3 && !v2) v2 = odd;
    }
    if (e.G === 8 || e.G === undefined) {
      if (e.T === 4 && !dc1x) dc1x = odd;
      else if (e.T === 5 && !dc12) dc12 = odd;
      else if (e.T === 6 && !dcx2) dcx2 = odd;
    }
    if (e.G === 17 && e.T === 9 && typeof e.P === 'number') {
      const diff = Math.abs(e.P - 2.5);
      if (diff < bestOverDiff) {
        bestOverDiff = diff;
        overTotal = e.P;
        overVal = odd;
      }
    }
  }

  if (!v1 && !vx && !v2 && !overVal) return undefined;
  return {
    v1,
    vx,
    v2,
    dc1x,
    dc12,
    dcx2,
    overTotal,
    overVal,
    bookmaker: '1xBet',
    source: '1xBet',
    isRealBookmakerOdds: true,
    updatedAt: new Date().toISOString(),
  };
}

function parseMinuteFromLiveGame(sc: RawOneXBetGame['SC']): number {
  if (!sc) return 0;
  if (typeof sc.TS === 'number' && sc.TS > 0) {
    return Math.floor(sc.TS / 60);
  }
  if (typeof sc.SLS === 'string') {
    const m = sc.SLS.match(/(\d+)/);
    if (m) return parseInt(m[1], 10);
  }
  return 0;
}

function extractCornersArray(sc: RawOneXBetGame['SC']): { t1?: number; t2?: number } {
  const list = sc?.ST?.[0]?.Value;
  if (!Array.isArray(list)) return {};
  const cornerItem = list.find((s) => s.ID === 70 || /corner/i.test(s.N || ''));
  if (!cornerItem) return {};
  const c1 = Number(cornerItem.S1);
  const c2 = Number(cornerItem.S2);
  return {
    t1: Number.isFinite(c1) ? c1 : undefined,
    t2: Number.isFinite(c2) ? c2 : undefined,
  };
}

function isFinishedPeriodText(text: string): boolean {
  return /\b(fini|termin[eé]|match termin[eé]|full\s*time|finished|ended|ft)\b/i.test(text);
}

function parseOneXBetGame(
  game: RawOneXBetGame,
  mode: 'LIVE' | 'LINE',
  activeMirror: string
): MatchData | null {
  if (!game || typeof game.I !== 'number' || !game.O1 || !game.O2) return null;
  const rawLeague = (game.L || game.LE || 'Football').trim();
  const rawLeagueEn = (game.LE || '').trim();
  if (NON_MATCH_CHAMP_REGEX.test(rawLeague) || (rawLeagueEn && NON_MATCH_CHAMP_REGEX.test(rawLeagueEn))) return null;

  const team1Raw = String(game.O1).trim();
  const team2Raw = String(game.O2).trim();
  if (!team1Raw || !team2Raw) return null;

  // Ignorer les paris synthétiques ("Domicile (Paris spéciaux)", "à domicile", "Équipe vs joueur", etc.)
  if (SYNTHETIC_TEAM_REGEX.test(team1Raw) || SYNTHETIC_TEAM_REGEX.test(team2Raw)) {
    return null;
  }

  const team1 = getCanonicalTeamName(team1Raw);
  const team2 = getCanonicalTeamName(team2Raw);
  const kickoffMs = typeof game.S === 'number' && game.S > 0 ? game.S * 1000 : Date.now();
  const { dateISO, timeHHMM } = formatAbidjanParts(kickoffMs);

  const cps = String(game.SC?.CPS || '').trim();
  const sls = String(game.SC?.SLS || '').trim();
  const isFinished = isFinishedPeriodText(cps) || isFinishedPeriodText(sls);
  const status: MatchData['status'] = isFinished ? 'FINISHED' : mode === 'LIVE' ? 'LIVE' : 'UPCOMING';

  let score: MatchData['score'] | undefined;
  if (mode === 'LIVE' || game.SC?.FS) {
    const s1 = Number(game.SC?.FS?.S1 ?? 0);
    const s2 = Number(game.SC?.FS?.S2 ?? 0);
    const htPeriod = Array.isArray(game.SC?.PS)
      ? game.SC?.PS.find((p) => p.Key === 1)?.Value
      : undefined;
    const periodLabel = [cps, sls].filter(Boolean).join(' · ') || (status === 'LIVE' ? 'EN DIRECT' : status === 'FINISHED' ? 'Terminé' : undefined);
    score = {
      t1: Number.isFinite(s1) ? s1 : 0,
      t2: Number.isFinite(s2) ? s2 : 0,
      ht1: typeof htPeriod?.S1 === 'number' ? htPeriod.S1 : undefined,
      ht2: typeof htPeriod?.S2 === 'number' ? htPeriod.S2 : undefined,
      period: periodLabel,
    };
  }

  const odds = extractOdds(game.E);
  const cornersObj = extractCornersArray(game.SC);

  const mathAnalysis = computeDENJXZ12BetPrediction(
    team1,
    team2,
    odds?.v1 || 2.15,
    odds?.vx || 3.25,
    odds?.v2 || 2.85,
    odds?.overTotal || 2.5,
    cornersObj.t1 !== undefined ? [cornersObj.t1] : undefined,
    cornersObj.t2 !== undefined ? [cornersObj.t2] : undefined,
    {
      league: rawLeague,
    }
  );

  const countryLabel = (game.CN || '').trim() || rawLeague.split('.')[0]?.trim() || 'Monde';
  const matchId = `1xb-${game.I}`;

  return {
    id: matchId,
    league: rawLeague,
    leagueCategory: countryLabel,
    team1,
    team2,
    team1Logo: buildTeamLogoUrl(game.O1IMG, team1),
    team2Logo: buildTeamLogoUrl(game.O2IMG, team2),
    startTime: timeHHMM,
    startDate: dateISO,
    startTimestamp: kickoffMs,
    status,
    rawStatus: cps || sls || (status === 'LIVE' ? 'LIVE' : status === 'FINISHED' ? 'FT' : 'NS'),
    sportType: 'football',
    source: `1xBet (${activeMirror})`,
    score,
    isLive: status === 'LIVE',
    isFinished: status === 'FINISHED',
    odds,
    isVerified: true,
    prediction: {
      badge: mathAnalysis.recommendedBet,
      confidence: mathAnalysis.confidencePercent,
      riskLevel: mathAnalysis.riskLevel,
      explanation: mathAnalysis.mathFormulaExplanation,
      reliabilityScore: mathAnalysis.reliabilityScore,
      reliabilityTier: mathAnalysis.reliabilityTier,
      reliabilityBadge: mathAnalysis.reliabilityBadge,
      reliabilityLabel: mathAnalysis.reliabilityLabel,
      predictedHalfTime: mathAnalysis.predictedHalfTime,
      predictedFullTime: mathAnalysis.predictedFullTime,
      secondaryBet: mathAnalysis.secondaryBet,
      keyFactors: mathAnalysis.keyFactors,
      xGDifferential: mathAnalysis.xGDifferential,
      safeAlternative: mathAnalysis.safeAlternative,
      safetyBet: mathAnalysis.safetyBet,
      safetyOdd: mathAnalysis.safetyOdd,
      safetyConfidence: mathAnalysis.safetyConfidence,
      isValueBet: mathAnalysis.isValueBet,
      expectedValue: mathAnalysis.expectedValue,
      primaryBetOdd: mathAnalysis.primaryBetOdd,
      expertPick: mathAnalysis.expertPick,
      winProbability: mathAnalysis.winProbability,
      probableScores: mathAnalysis.probableScores,
      topExactScore: mathAnalysis.topExactScore,
      overUnder: mathAnalysis.overUnder,
      btts: mathAnalysis.btts,
      corners: mathAnalysis.corners,
      penaltyPrediction: mathAnalysis.penaltyPrediction,
      isAiCertified: mathAnalysis.isAiCertified,
      certificationReason: mathAnalysis.certificationReason,
    },
    stats: {
      probT1: mathAnalysis.winProbability?.probT1,
      probDraw: mathAnalysis.winProbability?.probDraw,
      probT2: mathAnalysis.winProbability?.probT2,
      over25Prob: mathAnalysis.overUnder?.over25Prob,
      expertPick: mathAnalysis.expertPick,
      winProbability: mathAnalysis.winProbability,
      probableScores: mathAnalysis.probableScores,
      topExactScore: mathAnalysis.topExactScore,
      overUnder: mathAnalysis.overUnder,
      btts: mathAnalysis.btts,
      corners: mathAnalysis.corners,
      penaltyPrediction: mathAnalysis.penaltyPrediction,
    },
  };
}

function pruneOldFinishedTracked(todayISO: string): void {
  for (const [id, m] of trackedFinishedTodayMap.entries()) {
    if (m.startDate !== todayISO) {
      trackedFinishedTodayMap.delete(id);
    }
  }
}

/**
 * Récupère tous les matchs EN DIRECT de football sur 1xBet (cache 15 secondes).
 */
export async function fetchOneXBetLiveFootball(forceRefresh = false): Promise<{
  matches: MatchData[];
  sourceAvailable: boolean;
  activeMirror: string | null;
  error?: string;
}> {
  const now = Date.now();
  if (!forceRefresh && cachedLive && now - cachedLive.fetchedAt < LIVE_CACHE_TTL_MS) {
    return {
      matches: cachedLive.matches,
      sourceAvailable: cachedLive.ok,
      activeMirror: cachedLive.mirror,
      error: cachedLive.error || undefined,
    };
  }
  if (inFlightLivePromise) return inFlightLivePromise;

  inFlightLivePromise = (async () => {
    const todayISO = formatAbidjanParts(Date.now()).dateISO;
    pruneOldFinishedTracked(todayISO);

    // 1. Récupérer la liste de tous les championnats en direct (évite la troncature du flux global)
    const champsRes = await fetchJsonWithMirrorFailover<{ Value?: RawOneXBetChamp[] }>(
      `/service-api/LiveFeed/GetChampsZip?sport=${SPORT_ID_FOOTBALL}&lng=fr&country=96`
    );

    const activeHost = champsRes.host || activeMirrorGlobal || ONEXBET_FOOTBALL_MIRRORS[0];
    const liveChamps = Array.isArray(champsRes.data?.Value)
      ? champsRes.data!.Value!.filter(
          (c) => typeof c.LI === 'number' && c.L && !NON_MATCH_CHAMP_REGEX.test(String(c.L))
        )
      : [];

    const rawGames: RawOneXBetGame[] = [];
    let anyFetchOk = champsRes.ok;

    if (liveChamps.length > 0) {
      for (let i = 0; i < liveChamps.length; i += CHAMPS_BATCH_CONCURRENCY) {
        const batch = liveChamps.slice(i, i + CHAMPS_BATCH_CONCURRENCY);
        const batchResults = await Promise.all(
          batch.map((champ) =>
            fetchJsonWithMirrorFailover<{ Value?: RawOneXBetGame[] }>(
              `/service-api/LiveFeed/Get1x2_VZip?sports=${SPORT_ID_FOOTBALL}&champs=${champ.LI}&count=50&lng=fr&mode=4&country=96`,
              activeHost
            )
          )
        );
        for (const br of batchResults) {
          if (br.ok && Array.isArray(br.data?.Value)) {
            anyFetchOk = true;
            for (const g of br.data!.Value!) rawGames.push(g);
          }
        }
      }
    } else {
      // Fallback sur le flux global si GetChampsZip ne répond pas
      const globalRes = await fetchJsonWithMirrorFailover<{ Value?: RawOneXBetGame[] }>(
        `/service-api/LiveFeed/Get1x2_VZip?sports=${SPORT_ID_FOOTBALL}&count=200&lng=fr&mode=4&country=96&getEmpty=true`,
        activeHost
      );
      if (globalRes.ok && Array.isArray(globalRes.data?.Value)) {
        anyFetchOk = true;
        for (const g of globalRes.data!.Value!) rawGames.push(g);
      }
    }

    if (!anyFetchOk) {
      const err = champsRes.error || 'Flux LiveFeed 1xBet indisponible';
      cachedLive = {
        matches: cachedLive?.matches || [],
        fetchedAt: Date.now(),
        mirror: champsRes.host || activeMirrorGlobal,
        ok: false,
        error: err,
      };
      return {
        matches: [],
        sourceAvailable: false,
        activeMirror: champsRes.host,
        error: err,
      };
    }

    const seenIds = new Set<string>();
    const liveMatches: MatchData[] = [];

    for (const raw of rawGames) {
      const parsed = parseOneXBetGame(raw, 'LIVE', activeHost);
      if (!parsed || seenIds.has(parsed.id)) continue;
      seenIds.add(parsed.id);

      const minute = parseMinuteFromLiveGame(raw.SC);
      if (parsed.status === 'FINISHED') {
        if (parsed.startDate === todayISO) {
          trackedFinishedTodayMap.set(parsed.id, parsed);
        }
        trackedLiveMap.delete(parsed.id);
      } else {
        liveMatches.push(parsed);
        trackedLiveMap.set(parsed.id, {
          match: parsed,
          lastSeenAt: Date.now(),
          maxMinuteSeen: Math.max(minute, trackedLiveMap.get(parsed.id)?.maxMinuteSeen || 0),
          dateISO: parsed.startDate,
        });
      }
    }

    // Détection automatique des transitions LIVE -> TERMINÉ (match disparu du LiveFeed après >= 80 min)
    for (const [id, entry] of trackedLiveMap.entries()) {
      if (!seenIds.has(id)) {
        const ageMs = Date.now() - entry.lastSeenAt;
        if (entry.maxMinuteSeen >= 80 && entry.dateISO === todayISO) {
          const finishedCopy: MatchData = {
            ...entry.match,
            status: 'FINISHED',
            isLive: false,
            isFinished: true,
            rawStatus: 'FT',
            score: entry.match.score
              ? { ...entry.match.score, period: 'Terminé' }
              : { t1: 0, t2: 0, period: 'Terminé' },
          };
          trackedFinishedTodayMap.set(id, finishedCopy);
          trackedLiveMap.delete(id);
        } else if (ageMs > 30 * 60_000) {
          trackedLiveMap.delete(id);
        }
      }
    }

    const deduped = deduplicateMatchList(liveMatches);
    cachedLive = {
      matches: deduped,
      fetchedAt: Date.now(),
      mirror: activeHost,
      ok: true,
      error: null,
    };

    return {
      matches: deduped,
      sourceAvailable: true,
      activeMirror: activeHost,
    };
  })().finally(() => {
    inFlightLivePromise = null;
  });

  return inFlightLivePromise;
}

/**
 * Récupère TOUS les championnats de football disponibles sur 1xBet (LineFeed + LiveFeed, cache 5 min).
 */
export async function fetchOneXBetFootballChampionships(forceRefresh = false): Promise<{
  championships: OneXBetChampionshipMeta[];
  rawCount: number;
  activeMirror: string | null;
}> {
  const now = Date.now();
  if (!forceRefresh && cachedChamps && now - cachedChamps.fetchedAt < CHAMPS_CACHE_TTL_MS) {
    return {
      championships: cachedChamps.list,
      rawCount: cachedChamps.rawCount,
      activeMirror: cachedChamps.mirror,
    };
  }

  const [lineRes, liveRes] = await Promise.all([
    fetchJsonWithMirrorFailover<{ Value?: RawOneXBetChamp[] }>(
      `/service-api/LineFeed/GetChampsZip?sport=${SPORT_ID_FOOTBALL}&lng=fr&country=96`
    ),
    fetchJsonWithMirrorFailover<{ Value?: RawOneXBetChamp[] }>(
      `/service-api/LiveFeed/GetChampsZip?sport=${SPORT_ID_FOOTBALL}&lng=fr&country=96`
    ),
  ]);

  const rawLine = Array.isArray(lineRes.data?.Value) ? lineRes.data!.Value! : [];
  const rawLive = Array.isArray(liveRes.data?.Value) ? liveRes.data!.Value! : [];
  const rawCount = rawLine.length + rawLive.length;
  const byId = new Map<number, OneXBetChampionshipMeta>();

  for (const c of rawLine) {
    if (typeof c.LI !== 'number' || !c.L) continue;
    const name = String(c.L).trim();
    if (NON_MATCH_CHAMP_REGEX.test(name)) continue;
    byId.set(c.LI, {
      id: c.LI,
      name,
      nameEn: c.LE ? String(c.LE).trim() : undefined,
      countryName: c.CN ? String(c.CN).trim() : name.split('.')[0]?.trim(),
      countryId: typeof c.CI === 'number' ? c.CI : undefined,
      gameCount: typeof c.GC === 'number' ? c.GC : 0,
      image: c.CHIMG ? `${TEAM_LOGO_CDN_BASE}/${c.CHIMG}` : undefined,
      source: 'LINE',
    });
  }

  for (const c of rawLive) {
    if (typeof c.LI !== 'number' || !c.L) continue;
    const name = String(c.L).trim();
    if (NON_MATCH_CHAMP_REGEX.test(name)) continue;
    const existing = byId.get(c.LI);
    if (existing) {
      existing.source = 'BOTH';
      existing.gameCount = Math.max(existing.gameCount, typeof c.GC === 'number' ? c.GC : 0);
    } else {
      byId.set(c.LI, {
        id: c.LI,
        name,
        nameEn: c.LE ? String(c.LE).trim() : undefined,
        countryName: c.CN ? String(c.CN).trim() : name.split('.')[0]?.trim(),
        countryId: typeof c.CI === 'number' ? c.CI : undefined,
        gameCount: typeof c.GC === 'number' ? c.GC : 0,
        image: c.CHIMG ? `${TEAM_LOGO_CDN_BASE}/${c.CHIMG}` : undefined,
        source: 'LIVE',
      });
    }
  }

  const list = Array.from(byId.values()).sort((a, b) => b.gameCount - a.gameCount);
  const mirror = lineRes.host || liveRes.host || activeMirrorGlobal;

  if (list.length > 0) {
    cachedChamps = {
      list,
      rawCount,
      fetchedAt: Date.now(),
      mirror,
    };
  }

  return {
    championships: cachedChamps?.list || list,
    rawCount: cachedChamps?.rawCount || rawCount,
    activeMirror: mirror,
  };
}

/**
 * Paginé par championnat sur LineFeed/Get1x2_VZip (sans getEmpty=true avec champs=<LI> pour éviter HTTP 406!).
 * Récupère TOUS les matchs avant-match disponibles (1ère/2ème div., coupes, féminin, jeunes, international).
 */
export async function fetchOneXBetLineFootballPaginated(options?: {
  forceRefresh?: boolean;
  maxChamps?: number;
}): Promise<{
  matches: MatchData[];
  sourceAvailable: boolean;
  activeMirror: string | null;
  championshipsCount: number;
  champsFetched: number;
  champsFailed: number;
  error?: string;
}> {
  const forceRefresh = Boolean(options?.forceRefresh);
  const maxChamps = options?.maxChamps || MAX_LINE_CHAMPS_PER_CYCLE;
  const now = Date.now();

  if (!forceRefresh && cachedLine && now - cachedLine.fetchedAt < LINE_CACHE_TTL_MS) {
    return {
      matches: cachedLine.matches,
      sourceAvailable: cachedLine.ok,
      activeMirror: cachedLine.mirror,
      championshipsCount: cachedChamps?.list.length || 0,
      champsFetched: cachedLine.champsFetched,
      champsFailed: cachedLine.champsFailed,
      error: cachedLine.error || undefined,
    };
  }
  if (inFlightLinePromise) return inFlightLinePromise;

  inFlightLinePromise = (async () => {
    const { championships, activeMirror } = await fetchOneXBetFootballChampionships(forceRefresh);
    const lineChamps = championships
      .filter((c) => c.source === 'LINE' || c.source === 'BOTH')
      .slice(0, maxChamps);

    if (lineChamps.length === 0) {
      const err = 'Impossible de récupérer la liste des championnats 1xBet (LineFeed)';
      cachedLine = {
        matches: cachedLine?.matches || [],
        fetchedAt: Date.now(),
        mirror: activeMirror,
        ok: false,
        error: err,
        champsFetched: 0,
        champsFailed: 0,
        pagesRequestsIssued: 0,
      };
      return {
        matches: [],
        sourceAvailable: false,
        activeMirror,
        championshipsCount: 0,
        champsFetched: 0,
        champsFailed: 0,
        error: err,
      };
    }

    const hostToUse = activeMirror || ONEXBET_FOOTBALL_MIRRORS[0];
    const allGames: MatchData[] = [];
    const seenIds = new Set<string>();
    let champsFetched = 0;
    let champsFailed = 0;
    let pagesRequestsIssued = 0;

    for (let i = 0; i < lineChamps.length; i += CHAMPS_BATCH_CONCURRENCY) {
      const batch = lineChamps.slice(i, i + CHAMPS_BATCH_CONCURRENCY);
      const results = await Promise.all(
        batch.map(async (champ) => {
          pagesRequestsIssued += 1;
          const query = `/service-api/LineFeed/Get1x2_VZip?sports=${SPORT_ID_FOOTBALL}&champs=${champ.id}&count=50&lng=fr&mode=4&country=96`;
          const r = await fetchJsonWithMirrorFailover<{ Value?: RawOneXBetGame[] }>(query, hostToUse);
          if (!r.ok || !r.data) {
            return { ok: false as const, games: [] as MatchData[], host: hostToUse };
          }
          const rows = Array.isArray(r.data.Value) ? r.data.Value : [];
          const parsedGames: MatchData[] = [];
          for (const g of rows) {
            const p = parseOneXBetGame(g, 'LINE', r.host || hostToUse);
            if (p) parsedGames.push(p);
          }
          return { ok: true as const, games: parsedGames, host: r.host || hostToUse };
        })
      );

      for (const res of results) {
        if (res.ok) {
          champsFetched += 1;
          for (const m of res.games) {
            if (!seenIds.has(m.id)) {
              seenIds.add(m.id);
              allGames.push(m);
            }
          }
        } else {
          champsFailed += 1;
        }
      }
    }

    const deduped = deduplicateMatchList(allGames);
    const ok = champsFetched > 0;
    cachedLine = {
      matches: deduped,
      fetchedAt: Date.now(),
      mirror: hostToUse,
      ok,
      error: ok ? null : 'Échec de pagination LineFeed 1xBet sur tous les championnats',
      champsFetched,
      champsFailed,
      pagesRequestsIssued,
    };

    return {
      matches: deduped,
      sourceAvailable: ok,
      activeMirror: hostToUse,
      championshipsCount: championships.length,
      champsFetched,
      champsFailed,
      error: ok ? undefined : cachedLine.error || undefined,
    };
  })().finally(() => {
    inFlightLinePromise = null;
  });

  return inFlightLinePromise;
}

export function getOneXBetTrackedFinishedToday(): MatchData[] {
  const todayISO = formatAbidjanParts(Date.now()).dateISO;
  pruneOldFinishedTracked(todayISO);
  return Array.from(trackedFinishedTodayMap.values());
}

/**
 * Récupère en parallèle le flux LiveFeed (cache 15s) + LineFeed paginé (cache 60s) + matchs terminés suivis.
 */
export async function fetchAllOneXBetFootballData(options?: {
  forceLive?: boolean;
  forceLine?: boolean;
}): Promise<{
  matches: MatchData[];
  liveMatches: MatchData[];
  upcomingMatches: MatchData[];
  finishedMatches: MatchData[];
  sourceAvailable: boolean;
  activeMirror: string | null;
  championshipsCount: number;
  champsFetched: number;
  champsFailed: number;
  error?: string;
}> {
  const [liveRes, lineRes] = await Promise.all([
    fetchOneXBetLiveFootball(Boolean(options?.forceLive)),
    fetchOneXBetLineFootballPaginated({ forceRefresh: Boolean(options?.forceLine) }),
  ]);

  const finishedMatches = getOneXBetTrackedFinishedToday();
  const sourceAvailable = liveRes.sourceAvailable || lineRes.sourceAvailable;

  if (!sourceAvailable) {
    return {
      matches: [],
      liveMatches: [],
      upcomingMatches: [],
      finishedMatches: [],
      sourceAvailable: false,
      activeMirror: liveRes.activeMirror || lineRes.activeMirror,
      championshipsCount: lineRes.championshipsCount,
      champsFetched: lineRes.champsFetched,
      champsFailed: lineRes.champsFailed,
      error: liveRes.error || lineRes.error || 'Flux officiel 1xBet temporairement indisponible.',
    };
  }

  // Priorité stricte aux matchs EN DIRECT (scores + horloge réels) lors de la déduplication
  const byId = new Map<string, MatchData>();
  for (const m of liveRes.matches) byId.set(m.id, m);
  for (const m of lineRes.matches) {
    if (!byId.has(m.id)) byId.set(m.id, m);
  }
  for (const m of finishedMatches) {
    if (!byId.has(m.id)) byId.set(m.id, m);
  }

  const combined = deduplicateMatchList(Array.from(byId.values()));

  return {
    matches: combined,
    liveMatches: liveRes.matches,
    upcomingMatches: lineRes.matches,
    finishedMatches,
    sourceAvailable: true,
    activeMirror: liveRes.activeMirror || lineRes.activeMirror,
    championshipsCount: lineRes.championshipsCount,
    champsFetched: lineRes.champsFetched,
    champsFailed: lineRes.champsFailed,
  };
}

export function getOneXBetFootballDiagnostics(): OneXBetFootballDiagnostics {
  const todayISO = formatAbidjanParts(Date.now()).dateISO;
  pruneOldFinishedTracked(todayISO);
  return {
    activeMirror: activeMirrorGlobal,
    liveSourceOk: Boolean(cachedLive?.ok),
    lineSourceOk: Boolean(cachedLine?.ok),
    lastLiveSyncAt: cachedLive ? new Date(cachedLive.fetchedAt).toISOString() : null,
    lastLineSyncAt: cachedLine ? new Date(cachedLine.fetchedAt).toISOString() : null,
    lastChampsSyncAt: cachedChamps ? new Date(cachedChamps.fetchedAt).toISOString() : null,
    liveCount: cachedLive?.matches.length || 0,
    lineCount: cachedLine?.matches.length || 0,
    finishedTrackedTodayCount: trackedFinishedTodayMap.size,
    totalChampionshipsRaw: cachedChamps?.rawCount || 0,
    totalChampionshipsFiltered: cachedChamps?.list.length || 0,
    champsFetched: cachedLine?.champsFetched || 0,
    champsFailed: cachedLine?.champsFailed || 0,
    pagesRequestsIssued: cachedLine?.pagesRequestsIssued || 0,
    lastLiveError: cachedLive?.error || null,
    lastLineError: cachedLine?.error || null,
    mirrorHealth: ONEXBET_FOOTBALL_MIRRORS.map((host) => getOrCreateMirrorHealth(host)),
    sampleChampionships: (cachedChamps?.list || [])
      .slice(0, 12)
      .map((c) => ({ id: c.id, name: c.name, gameCount: c.gameCount })),
  };
}
