import { CouponItem } from '../types';

const MBC_API_BASE_URL = 'https://api.managebetcodes.app/v1';

export type SupportedBookmakerTarget = '1xBet' | 'PariPesa';
export type OfficialBookmakerKey = 'onexbet' | 'paripesa';
export type BookmakerCodeStatus = 'VERIFIED' | 'PENDING' | 'FAILED';

export const BOOKMAKER_KEY_MAP: Record<SupportedBookmakerTarget, OfficialBookmakerKey> = {
  '1xBet': 'onexbet',
  PariPesa: 'paripesa',
};

const VALID_CODE_REGEX = /^[A-Z0-9]{4,14}$/;
const DEMO_PLACEHOLDER_CODES = new Set([
  'SP162',
  'PPS16',
  'SF202',
  'PPSAF',
  'CF95X',
  'PPCNF',
  'GR864',
  'PPGRS',
  'TEST',
  'DEMO',
  'FAKE',
  'NONE',
  'NULL',
]);

export type ManageBetCodesErrorCode =
  | 'NOT_CONFIGURED'
  | 'INSUFFICIENT_CREDITS'
  | 'EVENTS_NOT_FOUND'
  | 'MARKETS_UNAVAILABLE'
  | 'BOOK_FAILED'
  | 'RATE_LIMITED'
  | 'AUTH_ERROR'
  | 'NETWORK_ERROR';

export interface ManageBetCodesUsageInfo {
  configured: boolean;
  reachable: boolean;
  authVerified: boolean;
  planName: string;
  remainingCredits: number;
  regularRemaining: number;
  apiCreditsRemaining: number;
  rateLimitDayRemaining?: number;
  error?: string;
}

export interface BookmakerBookingResult {
  bookmaker: SupportedBookmakerTarget;
  bookmakerKey: OfficialBookmakerKey;
  status: BookmakerCodeStatus;
  code?: string;
  matchedEventsCount: number;
  resolvedPicksCount: number;
  totalRequestedCount: number;
  warnings?: string[];
  errorCode?: ManageBetCodesErrorCode;
  error?: string;
}

export interface ManageBetCodesGenerateResult {
  success: boolean;
  bookingCode1xBet?: string;
  bookingCodePariPesa?: string;
  remainingCredits?: number;
  matchedEventsCount?: number;
  totalRequestedCount?: number;
  bookmakerResults: Partial<Record<SupportedBookmakerTarget, BookmakerBookingResult>>;
  warnings?: string[];
  errorCode?: ManageBetCodesErrorCode;
  error?: string;
}

function getApiKey(): string {
  return (process.env.MANAGE_BET_CODES_API_KEY || '').trim();
}

export function isManageBetCodesConfigured(): boolean {
  return getApiKey().length >= 8;
}

function normalizeTeamName(name: string): string {
  return (name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(fc|cf|sc|ac|as|afc|ssc|cd|ud|rc|rcd|fk|nk|bk|if|sk|sv)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreTeamMatch(queryTeam: string, candidateTeam: string): number {
  const q = normalizeTeamName(queryTeam);
  const c = normalizeTeamName(candidateTeam);
  if (!q || !c) return 0;
  if (q === c) return 1.0;
  if (q.includes(c) || c.includes(q)) return 0.88;
  const qTokens = q.split(' ').filter((w) => w.length >= 3);
  const cTokens = c.split(' ').filter((w) => w.length >= 3);
  if (qTokens.length === 0 || cTokens.length === 0) return 0;
  const hits = qTokens.filter((t) =>
    cTokens.some((ct) => ct === t || ct.includes(t) || t.includes(ct))
  );
  return hits.length / Math.max(qTokens.length, cTokens.length);
}

interface CanonicalMarketPick {
  key: string;
  outcome: string;
  line?: number;
}

/**
 * Traduit un pronostic texte DENJXZ12 BET vers le format de marché canonique Manage Bet Codes.
 */
export function mapSelectionToCanonicalMarket(
  selectedBet: string,
  team1: string,
  team2: string
): CanonicalMarketPick {
  const raw = (selectedBet || '').trim();
  const low = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  // 1. Score exact (ex: "Score exact 2:1" ou "2-1")
  const csMatch = raw.match(/\b([0-4])\s*[:\-]\s*([0-4])\b/);
  if (csMatch && (low.includes('score') || /^\s*[0-4]\s*[:\-]\s*[0-4]\s*$/.test(low))) {
    return {
      key: 'football:full:goals:correct_score:any',
      outcome: `${csMatch[1]}:${csMatch[2]}`,
    };
  }

  // 2. Double chance (1X, X2, 12) — Note: Manage Bet Codes utilise '2X' (et non 'X2')
  if (
    /\b1x\b/.test(low) ||
    low.includes('domicile ou nul') ||
    (team1 && low.includes(team1.toLowerCase()) && low.includes('ou nul'))
  ) {
    return {
      key: 'football:full:goals:double_chance:any',
      outcome: '1X',
    };
  }
  if (
    /\bx2\b|\b2x\b/.test(low) ||
    low.includes('nul ou ext') ||
    (team2 && low.includes(team2.toLowerCase()) && low.includes('ou nul'))
  ) {
    return {
      key: 'football:full:goals:double_chance:any',
      outcome: '2X',
    };
  }
  if (/\b12\b/.test(low) || low.includes('pas de nul')) {
    return {
      key: 'football:full:goals:double_chance:any',
      outcome: '12',
    };
  }

  // 3. Plus / Moins de buts (Over / Under)
  const overMatch = low.match(/(?:plus de|over|\+)\s*([0-9]+(?:[.,][0-9]+)?)/i);
  if (overMatch) {
    const lineVal = parseFloat(overMatch[1].replace(',', '.'));
    return {
      key: 'football:full:goals:total:any',
      outcome: 'over',
      line: Number.isFinite(lineVal) ? lineVal : 1.5,
    };
  }
  const underMatch = low.match(/(?:moins de|under|-)\s*([0-9]+(?:[.,][0-9]+)?)/i);
  if (underMatch) {
    const lineVal = parseFloat(underMatch[1].replace(',', '.'));
    return {
      key: 'football:full:goals:total:any',
      outcome: 'under',
      line: Number.isFinite(lineVal) ? lineVal : 3.5,
    };
  }

  // 4. Les 2 équipes marquent (BTTS)
  if (
    low.includes('btts') ||
    low.includes('2 equipes marquent') ||
    low.includes('deux equipes marquent') ||
    /\bgg\b|\bng\b/.test(low)
  ) {
    const isNo = low.includes('non') || /\bno\b|\bng\b/.test(low);
    return {
      key: 'football:full:goals:btts:any',
      outcome: isNo ? 'no' : 'yes',
    };
  }

  // 5. Remboursé si nul (Draw No Bet)
  if (low.includes('dnb') || low.includes('rembourse si nul')) {
    const isAway = /\b2\b/.test(low) || (team2 && low.includes(normalizeTeamName(team2)));
    return {
      key: 'football:full:goals:draw_no_bet:any',
      outcome: isAway ? 'away' : 'home',
    };
  }

  // 6. Résultat 1X2
  if (low === 'x' || low.includes('match nul') || /\bnul\b/.test(low)) {
    return {
      key: 'football:full:goals:result_3way:any',
      outcome: 'draw',
    };
  }

  const normT1 = normalizeTeamName(team1);
  const normT2 = normalizeTeamName(team2);
  if (
    /\bvictoire\s*2\b/.test(low) ||
    low === '2' ||
    (normT2 && normT2.length >= 3 && normalizeTeamName(low).includes(normT2))
  ) {
    return {
      key: 'football:full:goals:result_3way:any',
      outcome: 'away',
    };
  }
  if (
    /\bvictoire\s*1\b/.test(low) ||
    low === '1' ||
    (normT1 && normT1.length >= 3 && normalizeTeamName(low).includes(normT1))
  ) {
    return {
      key: 'football:full:goals:result_3way:any',
      outcome: 'home',
    };
  }

  // Fallback sûr par défaut : Double chance 1X
  return {
    key: 'football:full:goals:double_chance:any',
    outcome: '1X',
  };
}

async function mbcRequest<T = any>(
  endpoint: string,
  options: { method?: 'GET' | 'POST'; body?: unknown; timeoutMs?: number } = {}
): Promise<{ ok: boolean; status: number; data: T | null; rawText: string }> {
  const apiKey = getApiKey();
  const res = await fetch(`${MBC_API_BASE_URL}${endpoint}`, {
    method: options.method || 'GET',
    signal: AbortSignal.timeout(options.timeoutMs ?? 15000),
    headers: {
      'X-API-Key': apiKey,
      Accept: 'application/json',
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  const rawText = await res.text().catch(() => '');
  let data: T | null = null;
  try {
    data = rawText ? (JSON.parse(rawText) as T) : null;
  } catch {
    data = null;
  }
  return { ok: res.ok, status: res.status, data, rawText };
}

function isAuthenticBookmakerCode(val: unknown): string | undefined {
  const clean = String(val || '')
    .trim()
    .toUpperCase();
  if (!VALID_CODE_REGEX.test(clean)) return undefined;
  if (DEMO_PLACEHOLDER_CODES.has(clean)) return undefined;
  return clean;
}

function extractBookCodeFromSingleResponse(
  payload: any,
  expectedBookmakerKey: OfficialBookmakerKey
): string | undefined {
  if (!payload || typeof payload !== 'object') return undefined;

  const direct = isAuthenticBookmakerCode(
    payload.code || payload.booking_code || payload.share_code || payload.result?.code
  );
  if (direct) {
    const respBm = String(payload.bookmaker || payload.bookmaker_key || '').toLowerCase();
    if (!respBm || respBm === expectedBookmakerKey || respBm.includes(expectedBookmakerKey)) {
      return direct;
    }
  }

  const containers = [payload.results, payload.targets, payload.conversions];
  for (const entries of containers) {
    if (!entries) continue;
    if (Array.isArray(entries)) {
      for (const entry of entries) {
        const bm = String(entry?.bookmaker || entry?.target || entry?.key || '').toLowerCase();
        if (bm === expectedBookmakerKey || bm.includes(expectedBookmakerKey)) {
          const code = isAuthenticBookmakerCode(
            entry?.code || entry?.booking_code || entry?.share_code
          );
          if (code) return code;
        }
      }
    } else if (typeof entries === 'object') {
      for (const [k, v] of Object.entries<any>(entries)) {
        const bm = k.toLowerCase();
        if (bm === expectedBookmakerKey || bm.includes(expectedBookmakerKey)) {
          const code = isAuthenticBookmakerCode(
            typeof v === 'string' ? v : v?.code || v?.booking_code
          );
          if (code) return code;
        }
      }
    }
  }

  return direct;
}

function extractRemainingCreditsFromUsage(usageData: any): number {
  if (!usageData || typeof usageData !== 'object') return 0;
  const apiRem = Number(usageData?.api_credits?.total_remaining ?? 0);
  const regRem = Number(usageData?.regular_credits?.remaining ?? 0);
  return Math.max(0, (Number.isFinite(apiRem) ? apiRem : 0) + (Number.isFinite(regRem) ? regRem : 0));
}

/**
 * Récupère l'état du compte et les crédits restants Manage Bet Codes (0 crédit consommé).
 */
export async function getManageBetCodesUsage(): Promise<ManageBetCodesUsageInfo> {
  if (!isManageBetCodesConfigured()) {
    return {
      configured: false,
      reachable: false,
      authVerified: false,
      planName: 'Non configuré',
      remainingCredits: 0,
      regularRemaining: 0,
      apiCreditsRemaining: 0,
      error: 'Variable secrète MANAGE_BET_CODES_API_KEY absente côté serveur.',
    };
  }

  try {
    const res = await mbcRequest<any>('/usage', { method: 'GET', timeoutMs: 8000 });
    if (!res.ok || !res.data) {
      return {
        configured: true,
        reachable: false,
        authVerified: false,
        planName: res.status === 401 || res.status === 403 ? 'Clé invalide' : 'Erreur API',
        remainingCredits: 0,
        regularRemaining: 0,
        apiCreditsRemaining: 0,
        error:
          res.status === 401 || res.status === 403
            ? 'Authentification Manage Bet Codes refusée (HTTP 401/403).'
            : `Statut HTTP ${res.status} lors de la vérification Manage Bet Codes.`,
      };
    }

    const apiCreditsRemaining = Number(res.data?.api_credits?.total_remaining ?? 0) || 0;
    const regularRemaining = Number(res.data?.regular_credits?.remaining ?? 0) || 0;
    const remainingCredits = extractRemainingCreditsFromUsage(res.data);
    const rateDay = res.data?.rate_limits?.day;
    const rateLimitDayRemaining =
      rateDay && typeof rateDay.limit === 'number' && typeof rateDay.used === 'number'
        ? Math.max(0, rateDay.limit - rateDay.used)
        : undefined;

    return {
      configured: true,
      reachable: true,
      authVerified: true,
      planName: String(res.data?.plan?.name || 'Free'),
      remainingCredits,
      regularRemaining,
      apiCreditsRemaining,
      rateLimitDayRemaining,
    };
  } catch (err: any) {
    return {
      configured: true,
      reachable: false,
      authVerified: false,
      planName: 'Hors ligne',
      remainingCredits: 0,
      regularRemaining: 0,
      apiCreditsRemaining: 0,
      error: err?.message || 'Impossible de joindre api.managebetcodes.app',
    };
  }
}

function mapApiError(
  status: number,
  data: any,
  usage?: ManageBetCodesUsageInfo
): {
  errorCode: ManageBetCodesErrorCode;
  error: string;
} {
  const detail =
    typeof data?.detail === 'string'
      ? data.detail
      : typeof data?.error?.message === 'string'
      ? data.error.message
      : typeof data?.message === 'string'
      ? data.message
      : '';
  const codeStr = String(data?.error?.code || data?.code || '').toLowerCase();

  if (status === 401 || status === 403) {
    return {
      errorCode: 'AUTH_ERROR',
      error: 'Authentification Manage Bet Codes refusée ou expirée.',
    };
  }
  if (
    status === 402 ||
    codeStr.includes('credit') ||
    detail.toLowerCase().includes('credit') ||
    (usage && usage.reachable && usage.remainingCredits <= 0)
  ) {
    return {
      errorCode: 'INSUFFICIENT_CREDITS',
      error:
        'Crédits Manage Bet Codes insuffisants (0 crédit restant). Rechargez votre compte pour générer de nouveaux codes.',
    };
  }
  if (status === 429) {
    return {
      errorCode: 'RATE_LIMITED',
      error:
        'Limite de requêtes Manage Bet Codes atteinte momentanément. Réessayez dans quelques secondes.',
    };
  }
  if (status === 400 || status === 422) {
    return {
      errorCode: 'EVENTS_NOT_FOUND',
      error:
        detail ||
        'Certains matchs ou marchés de ce ticket ne sont pas disponibles chez ce bookmaker.',
    };
  }
  return {
    errorCode: 'BOOK_FAILED',
    error: detail || `Erreur Manage Bet Codes (HTTP ${status}).`,
  };
}

async function searchEventsForBookmaker(
  bookmakerKey: OfficialBookmakerKey,
  items: CouponItem[]
) {
  const limitedItems = items.slice(0, 20);
  const queries = limitedItems.map((it) => ({
    q: `${it.match.team1} vs ${it.match.team2}`,
    state: 'all',
    limit: 5,
  }));

  const searchRes = await mbcRequest<any>('/events/search', {
    method: 'POST',
    body: {
      bookmaker: bookmakerKey,
      sport: 'football',
      queries,
      include_markets: true,
      detail: 'compact',
    },
    timeoutMs: 14000,
  });

  if (!searchRes.ok || !searchRes.data) {
    return {
      ok: false as const,
      status: searchRes.status,
      data: searchRes.data,
      picks: [] as any[],
      matchedCount: 0,
      unmatchedTeams: [] as string[],
    };
  }

  const queryResults: any[] = Array.isArray(searchRes.data?.results)
    ? searchRes.data.results
    : Array.isArray(searchRes.data?.queries)
    ? searchRes.data.queries
    : Array.isArray(searchRes.data?.events)
    ? [{ events: searchRes.data.events }]
    : [];

  const flatFallbackEvents: any[] = Array.isArray(searchRes.data?.events)
    ? searchRes.data.events
    : [];

  const picks: any[] = [];
  const unmatchedTeams: string[] = [];

  for (let i = 0; i < limitedItems.length; i++) {
    const item = limitedItems[i];
    const bucket = queryResults[i];
    const candidates: any[] = Array.isArray(bucket?.events)
      ? bucket.events
      : Array.isArray(bucket?.matches)
      ? bucket.matches
      : Array.isArray(bucket?.items)
      ? bucket.items
      : flatFallbackEvents;

    let bestEv: any = null;
    let bestScore = 0;

    for (const ev of candidates) {
      const h = String(ev?.home_team || ev?.home || ev?.team1 || '');
      const a = String(ev?.away_team || ev?.away || ev?.team2 || '');
      const directScore =
        (scoreTeamMatch(item.match.team1, h) + scoreTeamMatch(item.match.team2, a)) / 2;
      if (directScore > bestScore) {
        bestScore = directScore;
        bestEv = ev;
      }
    }

    const market = mapSelectionToCanonicalMarket(
      item.selectedBet,
      item.match.team1,
      item.match.team2
    );

    if (bestEv && bestScore >= 0.45) {
      picks.push({
        ...(bestEv.event_id !== undefined ? { event_id: bestEv.event_id } : {}),
        ...(bestEv.fixture_id ? { fixture_id: bestEv.fixture_id } : {}),
        home_team: bestEv.home_team || bestEv.home || item.match.team1,
        away_team: bestEv.away_team || bestEv.away || item.match.team2,
        league: bestEv.league || item.match.league,
        ...(bestEv.kickoff ? { kickoff: bestEv.kickoff } : {}),
        sport: 'football',
        key: market.key,
        outcome: market.outcome,
        ...(market.line !== undefined ? { line: market.line } : {}),
        odds: Number(item.odd) || undefined,
      });
    } else {
      unmatchedTeams.push(`${item.match.team1} vs ${item.match.team2}`);
      picks.push({
        home_team: item.match.team1,
        away_team: item.match.team2,
        league: item.match.league,
        sport: 'football',
        key: market.key,
        outcome: market.outcome,
        ...(market.line !== undefined ? { line: market.line } : {}),
        odds: Number(item.odd) || undefined,
      });
    }
  }

  return {
    ok: true as const,
    status: searchRes.status,
    data: searchRes.data,
    picks,
    matchedCount: limitedItems.length - unmatchedTeams.length,
    unmatchedTeams,
  };
}

async function resolveMarketsForBookmaker(
  bookmakerKey: OfficialBookmakerKey,
  picks: any[]
) {
  const res = await mbcRequest<any>('/resolve', {
    method: 'POST',
    body: {
      bookmaker: bookmakerKey,
      picks,
      strict: false,
      accept_odds_change: true,
      detail: 'compact',
    },
    timeoutMs: 14000,
  });

  if (!res.ok || !res.data) {
    return {
      ok: false as const,
      status: res.status,
      data: res.data,
      planId: undefined as string | undefined,
      resolvedCount: 0,
    };
  }

  const planId =
    typeof res.data?.plan_id === 'string' && res.data.plan_id.trim()
      ? res.data.plan_id.trim()
      : undefined;

  const resolvedList: any[] = Array.isArray(res.data?.picks)
    ? res.data.picks.filter(
        (p: any) => p?.status === 'resolved' && p?.bookable !== false && !p?.error
      )
    : Array.isArray(res.data?.resolved)
    ? res.data.resolved
    : [];

  const summaryResolved = Number(res.data?.summary?.resolved);
  const resolvedCount = Number.isFinite(summaryResolved)
    ? summaryResolved
    : resolvedList.length > 0
    ? resolvedList.length
    : planId && res.data?.status === 'ready'
    ? picks.length
    : 0;

  return {
    ok: true as const,
    status: res.status,
    data: res.data,
    planId,
    resolvedCount,
  };
}

/**
 * Exécute la chaîne complète officielle Manage Bet Codes pour UN bookmaker donné :
 * 1. /v1/events/search (vérification disponibilité événements)
 * 2. /v1/resolve (vérification marchés & sélections)
 * 3. /v1/book (création du code de réservation réel)
 */
async function bookSingleBookmaker(
  target: SupportedBookmakerTarget,
  items: CouponItem[],
  usage: ManageBetCodesUsageInfo
): Promise<BookmakerBookingResult> {
  const bookmakerKey = BOOKMAKER_KEY_MAP[target];
  const warnings: string[] = [];

  // 1 & 2. Vérifier la disponibilité des événements sur ce bookmaker
  const searchOutcome = await searchEventsForBookmaker(bookmakerKey, items);
  if (!searchOutcome.ok) {
    const mapped = mapApiError(searchOutcome.status, searchOutcome.data, usage);
    return {
      bookmaker: target,
      bookmakerKey,
      status: 'FAILED',
      matchedEventsCount: 0,
      resolvedPicksCount: 0,
      totalRequestedCount: items.length,
      ...mapped,
    };
  }

  if (searchOutcome.matchedCount === 0) {
    return {
      bookmaker: target,
      bookmakerKey,
      status: 'FAILED',
      matchedEventsCount: 0,
      resolvedPicksCount: 0,
      totalRequestedCount: items.length,
      errorCode: 'EVENTS_NOT_FOUND',
      error: `Aucun match de ce ticket n’est actuellement disponible sur ${target} (${bookmakerKey}).`,
    };
  }

  if (searchOutcome.unmatchedTeams.length > 0) {
    warnings.push(
      `${target} : ${searchOutcome.unmatchedTeams.length} match(s) non trouvés exactement (${searchOutcome.unmatchedTeams[0]}).`
    );
  }

  // 3. Vérifier les marchés et sélections via POST /v1/resolve (0 crédit)
  const resolveOutcome = await resolveMarketsForBookmaker(bookmakerKey, searchOutcome.picks);
  if (!resolveOutcome.ok) {
    const mapped = mapApiError(resolveOutcome.status, resolveOutcome.data, usage);
    return {
      bookmaker: target,
      bookmakerKey,
      status: 'FAILED',
      matchedEventsCount: searchOutcome.matchedCount,
      resolvedPicksCount: 0,
      totalRequestedCount: items.length,
      warnings: warnings.length > 0 ? warnings : undefined,
      ...mapped,
    };
  }

  if (resolveOutcome.resolvedCount === 0) {
    return {
      bookmaker: target,
      bookmakerKey,
      status: 'FAILED',
      matchedEventsCount: searchOutcome.matchedCount,
      resolvedPicksCount: 0,
      totalRequestedCount: items.length,
      warnings: warnings.length > 0 ? warnings : undefined,
      errorCode: 'MARKETS_UNAVAILABLE',
      error: `Les marchés ou sélections sélectionnés ne sont pas disponibles sur ${target} (${bookmakerKey}).`,
    };
  }

  // Vérifier si le solde Manage Bet Codes permet d'émettre le code final (/v1/book consomme 1 crédit)
  if (usage.remainingCredits <= 0) {
    return {
      bookmaker: target,
      bookmakerKey,
      status: 'FAILED',
      matchedEventsCount: searchOutcome.matchedCount,
      resolvedPicksCount: resolveOutcome.resolvedCount,
      totalRequestedCount: items.length,
      warnings: warnings.length > 0 ? warnings : undefined,
      errorCode: 'INSUFFICIENT_CREDITS',
      error: `${resolveOutcome.resolvedCount}/${items.length} sélection(s) vérifiées sur ${target} — crédits Manage Bet Codes épuisés (0 restant) pour émettre le code.`,
    };
  }

  // 4/5. Créer le code de réservation pour ce bookmaker via POST /v1/book
  const bookBody: Record<string, unknown> = resolveOutcome.planId
    ? {
        bookmaker: bookmakerKey,
        plan_id: resolveOutcome.planId,
        strict: false,
        accept_odds_change: true,
      }
    : {
        bookmaker: bookmakerKey,
        picks: searchOutcome.picks,
        strict: false,
        accept_odds_change: true,
      };

  const bookRes = await mbcRequest<any>('/book', {
    method: 'POST',
    body: bookBody,
    timeoutMs: 22000,
  });

  if (!bookRes.ok || !bookRes.data) {
    const mapped = mapApiError(bookRes.status, bookRes.data, usage);
    return {
      bookmaker: target,
      bookmakerKey,
      status: 'FAILED',
      matchedEventsCount: searchOutcome.matchedCount,
      resolvedPicksCount: resolveOutcome.resolvedCount,
      totalRequestedCount: items.length,
      warnings: warnings.length > 0 ? warnings : undefined,
      ...mapped,
    };
  }

  // 6. Vérifier la réponse du service et refuser tout code factice / statut rejeté
  const serviceStatus = String(bookRes.data?.status || '').toLowerCase();
  if (serviceStatus === 'failed' || serviceStatus === 'rejected' || serviceStatus === 'error') {
    return {
      bookmaker: target,
      bookmakerKey,
      status: 'FAILED',
      matchedEventsCount: searchOutcome.matchedCount,
      resolvedPicksCount: resolveOutcome.resolvedCount,
      totalRequestedCount: items.length,
      warnings: warnings.length > 0 ? warnings : undefined,
      errorCode: 'BOOK_FAILED',
      error:
        bookRes.data?.message ||
        `Le bookmaker ${target} (${bookmakerKey}) n’a pas accepté ce coupon.`,
    };
  }

  const generatedCode = extractBookCodeFromSingleResponse(bookRes.data, bookmakerKey);
  if (!generatedCode) {
    return {
      bookmaker: target,
      bookmakerKey,
      status: 'FAILED',
      matchedEventsCount: searchOutcome.matchedCount,
      resolvedPicksCount: resolveOutcome.resolvedCount,
      totalRequestedCount: items.length,
      warnings: warnings.length > 0 ? warnings : undefined,
      errorCode: 'BOOK_FAILED',
      error: `${target} (${bookmakerKey}) n’a retourné aucun code de réservation valide.`,
    };
  }

  return {
    bookmaker: target,
    bookmakerKey,
    status: 'VERIFIED',
    code: generatedCode,
    matchedEventsCount: searchOutcome.matchedCount,
    resolvedPicksCount: resolveOutcome.resolvedCount,
    totalRequestedCount: items.length,
    warnings: warnings.length > 0 ? warnings : undefined,
  };
}

/**
 * Génère séparément de vrais codes de réservation 1xBet (onexbet) et PariPesa (paripesa)
 * via la documentation officielle Manage Bet Codes (/v1/events/search -> /v1/resolve -> /v1/book).
 */
export async function generateBookingCodesWithManageBetCodes(params: {
  items: CouponItem[];
  bookmakers?: SupportedBookmakerTarget[];
  existing1xBetCode?: string;
  existingPariPesaCode?: string;
}): Promise<ManageBetCodesGenerateResult> {
  if (!isManageBetCodesConfigured()) {
    return {
      success: false,
      bookmakerResults: {},
      errorCode: 'NOT_CONFIGURED',
      error:
        'Clé API Manage Bet Codes non configurée côté serveur (variable MANAGE_BET_CODES_API_KEY).',
    };
  }

  const targets: SupportedBookmakerTarget[] =
    params.bookmakers && params.bookmakers.length > 0
      ? params.bookmakers
      : ['1xBet', 'PariPesa'];

  const items = Array.isArray(params.items)
    ? params.items.filter((it) => it?.match?.team1 && it?.match?.team2)
    : [];
  if (items.length === 0) {
    return {
      success: false,
      bookmakerResults: {},
      errorCode: 'EVENTS_NOT_FOUND',
      error: 'Aucune sélection valide dans ce coupon.',
    };
  }

  try {
    // Vérifier d'abord l'authentification et le quota (0 crédit)
    const usage = await getManageBetCodesUsage();
    if (!usage.reachable || !usage.authVerified) {
      return {
        success: false,
        bookmakerResults: {},
        errorCode: usage.error?.includes('401') || usage.error?.includes('403')
          ? 'AUTH_ERROR'
          : 'NETWORK_ERROR',
        error: usage.error || 'Impossible de s’authentifier auprès de Manage Bet Codes.',
      };
    }

    const existing1x = isAuthenticBookmakerCode(params.existing1xBetCode);
    const existingPP = isAuthenticBookmakerCode(params.existingPariPesaCode);

    const bookmakerResults: Partial<Record<SupportedBookmakerTarget, BookmakerBookingResult>> = {};
    const warnings: string[] = [];

    // 1. Demander la création du code 1xBet (onexbet) séparément
    let code1xBet = existing1x;
    if (targets.includes('1xBet')) {
      if (existing1x) {
        bookmakerResults['1xBet'] = {
          bookmaker: '1xBet',
          bookmakerKey: 'onexbet',
          status: 'VERIFIED',
          code: existing1x,
          matchedEventsCount: items.length,
          resolvedPicksCount: items.length,
          totalRequestedCount: items.length,
        };
      } else {
        const res1x = await bookSingleBookmaker('1xBet', items, usage);
        bookmakerResults['1xBet'] = res1x;
        if (res1x.status === 'VERIFIED' && res1x.code) {
          code1xBet = res1x.code;
        }
        if (res1x.warnings) warnings.push(...res1x.warnings);
      }
    }

    // 2. Demander la création du code Paripesa (paripesa) séparément
    let codePariPesa = existingPP;
    if (targets.includes('PariPesa')) {
      if (existingPP) {
        bookmakerResults.PariPesa = {
          bookmaker: 'PariPesa',
          bookmakerKey: 'paripesa',
          status: 'VERIFIED',
          code: existingPP,
          matchedEventsCount: items.length,
          resolvedPicksCount: items.length,
          totalRequestedCount: items.length,
        };
      } else {
        const resPP = await bookSingleBookmaker('PariPesa', items, usage);
        bookmakerResults.PariPesa = resPP;
        if (resPP.status === 'VERIFIED' && resPP.code) {
          codePariPesa = resPP.code;
        }
        if (resPP.warnings) warnings.push(...resPP.warnings);
      }
    }

    const updatedUsage = await getManageBetCodesUsage();
    const finalCredits = updatedUsage.reachable
      ? updatedUsage.remainingCredits
      : usage.remainingCredits;

    const hasAnyCode = Boolean(code1xBet || codePariPesa);
    const failedBookmakers = Object.values(bookmakerResults).filter(
      (r): r is BookmakerBookingResult => Boolean(r && r.status === 'FAILED')
    );

    if (!hasAnyCode) {
      const primaryFailure = failedBookmakers[0];
      return {
        success: false,
        remainingCredits: finalCredits,
        matchedEventsCount: primaryFailure?.matchedEventsCount ?? 0,
        totalRequestedCount: items.length,
        bookmakerResults,
        warnings: warnings.length > 0 ? warnings : undefined,
        errorCode: primaryFailure?.errorCode || 'BOOK_FAILED',
        error:
          primaryFailure?.error ||
          'Aucun code de réservation n’a pu être généré sur 1xBet ou Paripesa.',
      };
    }

    for (const fail of failedBookmakers) {
      if (fail.error) warnings.push(`${fail.bookmaker} : ${fail.error}`);
    }

    const matchedEventsCount = Math.max(
      bookmakerResults['1xBet']?.matchedEventsCount ?? 0,
      bookmakerResults.PariPesa?.matchedEventsCount ?? 0
    );

    return {
      success: true,
      bookingCode1xBet: code1xBet,
      bookingCodePariPesa: codePariPesa,
      remainingCredits: finalCredits,
      matchedEventsCount,
      totalRequestedCount: items.length,
      bookmakerResults,
      warnings: warnings.length > 0 ? warnings : undefined,
    };
  } catch (err: any) {
    return {
      success: false,
      bookmakerResults: {},
      errorCode: 'NETWORK_ERROR',
      error: err?.message || 'Erreur réseau lors de la connexion à Manage Bet Codes.',
    };
  }
}
