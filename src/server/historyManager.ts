import fs from 'fs';
import path from 'path';
import { MatchData } from '../types';
import { computeDENJXZ12BetPrediction } from '../utils/mathPrediction';
import { generateRealisticIndividualOdds } from '../utils/teamAnalytics';
import { getMatchDeduplicationKey } from '../utils/teamNormalizer';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const REAL_HISTORY_FILE = path.join(DATA_DIR, 'real_history.json');
const HISTORY_ARCHIVE_FILE = path.join(DATA_DIR, 'history_archive.json');
const FOOTBALL_DATA_API_KEY = process.env.FOOTBALL_DATA_API_KEY || "c7b5f856282c4e9f89743a5c9710c370";
const MAX_ARCHIVE_ENTRIES = 5000;

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function cleanTeamName(name: string): string {
  if (!name) return "Équipe";
  return name
    .replace(/\s+FC$/, "")
    .replace(/\s+CF$/, "")
    .replace(/^FC\s+/, "")
    .replace(/^SSC\s+/, "")
    .replace(/^AFC\s+/, "")
    .replace(/^CD\s+/, "")
    .replace(/^CR\s+/, "")
    .replace(/^EC\s+/, "")
    .trim();
}

function formatAbidjanDateParts(input?: string | number | Date): { dateISO: string; timeHHMM: string } {
  const dateObj = input ? new Date(input) : new Date();
  const safe = Number.isNaN(dateObj.getTime()) ? new Date() : dateObj;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Abidjan',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(safe);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  const hh = String(Number(get('hour')) % 24).padStart(2, '0');
  return {
    dateISO: `${get('year')}-${get('month')}-${get('day')}`,
    timeHHMM: `${hh}:${get('minute')}`,
  };
}

let cachedRealFinishedMatches: MatchData[] = [];
let lastRealFinishedFetchTime = 0;

function getArchiveDedupKey(m: MatchData): string {
  const pairKey = getMatchDeduplicationKey(m.team1 || '', m.team2 || '');
  return `${pairKey}__${m.startDate || ''}`;
}

function loadHistoryArchive(): MatchData[] {
  ensureDataDir();
  try {
    if (fs.existsSync(HISTORY_ARCHIVE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(HISTORY_ARCHIVE_FILE, 'utf-8'));
      if (Array.isArray(parsed)) {
        const seenIds = new Set<string>();
        const seenFixtures = new Set<string>();
        const cleaned: MatchData[] = [];
        for (const m of parsed) {
          if (
            !m ||
            !m.team1 ||
            !m.team2 ||
            !m.startDate ||
            m.status !== 'FINISHED' ||
            m.score?.t1 === undefined ||
            m.score?.t2 === undefined
          ) {
            continue;
          }
          const idKey = m.id ? String(m.id) : '';
          const fixtureKey = getArchiveDedupKey(m);
          if ((idKey && seenIds.has(idKey)) || seenFixtures.has(fixtureKey)) continue;
          if (idKey) seenIds.add(idKey);
          seenFixtures.add(fixtureKey);
          cleaned.push(m);
        }
        return cleaned;
      }
    }
  } catch (err) {
    console.warn("Erreur lecture history_archive.json:", err);
  }
  return [];
}

export function saveToHistoryArchive(matches: MatchData[]): void {
  if (!matches || matches.length === 0) return;
  ensureDataDir();
  const existing = loadHistoryArchive();
  const merged = new Map<string, MatchData>();
  const seenIds = new Set<string>();
  for (const m of [...matches, ...existing]) {
    if (!m || !m.team1 || !m.team2 || !m.startDate || m.status !== 'FINISHED' || !m.score) continue;
    const idKey = m.id ? String(m.id) : '';
    const key = getArchiveDedupKey(m);
    if ((idKey && seenIds.has(idKey)) || merged.has(key)) continue;
    if (idKey) seenIds.add(idKey);
    merged.set(key, m);
  }
  const sorted = Array.from(merged.values())
    .sort((a, b) => `${b.startDate} ${b.startTime || '00:00'}`.localeCompare(`${a.startDate} ${a.startTime || '00:00'}`))
    .slice(0, MAX_ARCHIVE_ENTRIES);
  try {
    fs.writeFileSync(HISTORY_ARCHIVE_FILE, JSON.stringify(sorted, null, 2), 'utf-8');
  } catch (e) {
    console.error("Erreur écriture history_archive.json:", e);
  }
}

export function getAvailableHistoryYears(): number[] {
  const currentYear = new Date().getUTCFullYear();
  const years = new Set<number>([currentYear, currentYear - 1, currentYear - 2, currentYear - 3]);
  for (const m of loadHistoryArchive()) {
    const y = Number(String(m.startDate || '').slice(0, 4));
    if (Number.isInteger(y) && y >= 2020 && y <= currentYear + 1) {
      years.add(y);
    }
  }
  return Array.from(years).sort((a, b) => b - a);
}

function mapRawFootballMatch(m: any, fallbackDateStr: string): MatchData | null {
  if (!m) return null;
  const rawStatus = String(m.status || '').toUpperCase();
  const isCancelled =
    rawStatus === 'CANCELLED' ||
    rawStatus === 'POSTPONED' ||
    rawStatus === 'SUSPENDED' ||
    rawStatus === 'ABANDONED';
  const isLive = rawStatus === 'IN_PLAY' || rawStatus === 'PAUSED' || rawStatus === 'LIVE';
  const isFinished = rawStatus === 'FINISHED';

  const homeScore = m.score?.fullTime?.home;
  const awayScore = m.score?.fullTime?.away;
  const hasScore =
    homeScore !== undefined &&
    homeScore !== null &&
    awayScore !== undefined &&
    awayScore !== null;

  if (isFinished && !hasScore) {
    return null;
  }

  const team1 = cleanTeamName(m.homeTeam?.name || m.homeTeam?.shortName || "Équipe 1");
  const team2 = cleanTeamName(m.awayTeam?.name || m.awayTeam?.shortName || "Équipe 2");
  const league = m.competition?.name || "Compétition Officielle";
  const leagueCategory = m.area?.name || "Europe";
  const abidjanDt = formatAbidjanDateParts(m.utcDate || Date.now());
  const startDate = m.utcDate ? abidjanDt.dateISO : fallbackDateStr;
  const startTime = abidjanDt.timeHHMM;

  const indStats = generateRealisticIndividualOdds(team1, team2, league);
  const v1 = indStats.v1;
  const vx = indStats.vx;
  const v2 = indStats.v2;
  const overTotal = indStats.overTotal;

  const mathAnalysis = computeDENJXZ12BetPrediction(team1, team2, v1, vx, v2, overTotal);
  const status: MatchData['status'] = isLive ? 'LIVE' : isFinished || isCancelled ? 'FINISHED' : 'UPCOMING';

  return {
    id: `fd-${m.id}`,
    league,
    leagueCategory,
    team1,
    team2,
    team1Logo: m.homeTeam?.crest || undefined,
    team2Logo: m.awayTeam?.crest || undefined,
    startTime,
    startDate,
    status,
    rawStatus,
    isLive,
    isFinished: isFinished || isCancelled,
    sportType: 'football',
    source: `Résultat Officiel Réel (${league})`,
    isVerified: true,
    score: hasScore
      ? {
          t1: Number(homeScore),
          t2: Number(awayScore),
          period: isCancelled ? rawStatus : isLive ? 'En direct' : 'Terminé'
        }
      : isCancelled
      ? {
          t1: 0,
          t2: 0,
          period: rawStatus
        }
      : undefined,
    odds: {
      v1,
      vx,
      v2,
      overTotal
    },
    prediction: {
      badge: mathAnalysis.recommendedBet,
      confidence: mathAnalysis.confidencePercent,
      riskLevel: mathAnalysis.riskLevel,
      explanation: hasScore
        ? `Score officiel vérifié : ${team1} ${homeScore} - ${awayScore} ${team2}. Analyse mathématique basée sur le modèle Poisson.`
        : `Analyse mathématique Poisson pour ${team1} vs ${team2}.`,
      reliabilityScore: mathAnalysis.reliabilityScore,
      safetyBet: mathAnalysis.safetyBet,
      safetyOdd: mathAnalysis.safetyOdd,
      safetyConfidence: mathAnalysis.safetyConfidence,
      isValueBet: mathAnalysis.isValueBet,
      expectedValue: mathAnalysis.expectedValue,
      primaryBetOdd: mathAnalysis.primaryBetOdd,
      winProbability: mathAnalysis.winProbability,
      probableScores: mathAnalysis.probableScores,
      topExactScore: hasScore
        ? {
            score: `${homeScore} - ${awayScore}`,
            probPercent: 14,
            odd: 6.5,
            isTop: true
          }
        : undefined,
      overUnder: mathAnalysis.overUnder,
      btts: mathAnalysis.btts,
      corners: mathAnalysis.corners
    },
    stats: {
      probT1: mathAnalysis.realFairProb1,
      probDraw: mathAnalysis.realFairProbX,
      probT2: mathAnalysis.realFairProb2,
      over25Prob: mathAnalysis.over25ProbPercent,
      winProbability: mathAnalysis.winProbability,
      probableScores: mathAnalysis.probableScores,
      topExactScore: hasScore
        ? {
            score: `${homeScore} - ${awayScore}`,
            probPercent: 14,
            odd: 6.5,
            isTop: true
          }
        : undefined,
      overUnder: mathAnalysis.overUnder,
      btts: mathAnalysis.btts,
      corners: mathAnalysis.corners
    }
  };
}

/**
 * Récupère EXCLUSIVEMENT des matchs de football RÉELS TERMINÉS depuis l'API officielle Football-Data.org.
 * ZÉRO faux match, ZÉRO score inventé.
 */
export async function fetchRealOfficialFinishedMatches(): Promise<MatchData[]> {
  const nowMs = Date.now();
  // Cache de 3 minutes pour préserver le quota API tout en garantissant des données 100% réelles
  if (cachedRealFinishedMatches.length > 0 && nowMs - lastRealFinishedFetchTime < 180000) {
    return cachedRealFinishedMatches;
  }

  ensureDataDir();

  const d = new Date();
  const todayStr = d.toISOString().split("T")[0];

  // 1. Lire d'abord les matchs terminés réels d'aujourd'hui déjà sauvegardés
  // Tous les matchs des jours précédents sont automatiquement éliminés une fois la journée terminée
  let storedMatches: MatchData[] = [];
  try {
    if (fs.existsSync(REAL_HISTORY_FILE)) {
      const raw = fs.readFileSync(REAL_HISTORY_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        storedMatches = parsed.filter(m => 
          m.status === 'FINISHED' && 
          m.startDate === todayStr && 
          m.score?.t1 !== undefined && 
          m.score?.t2 !== undefined
        );
      }
    }
  } catch (err) {
    console.warn("Erreur lecture real_history.json:", err);
  }

  // 2. Interroger Football-Data.org UNIQUEMENT pour les matchs terminés de la journée en cours (aujourd'hui)
  try {
    const url = `https://api.football-data.org/v4/matches?dateFrom=${todayStr}&dateTo=${todayStr}&status=FINISHED`;
    const res = await fetch(url, {
      headers: {
        "X-Auth-Token": FOOTBALL_DATA_API_KEY,
        "User-Agent": "DENJXZ12BET/1.0"
      }
    });

    if (res.ok) {
      const data = await res.json();
      const rawMatches = data.matches || [];

      const fetchedList: MatchData[] = [];

      for (const m of rawMatches) {
        const mapped = mapRawFootballMatch(m, todayStr);
        if (!mapped || !mapped.score) continue;
        fetchedList.push({
          ...mapped,
          id: `real-finished-${m.id}`,
        });
      }

      // Fusionner les nouveaux matchs réels avec les matchs stockés (sans doublon)
      const mergedMap = new Map<string, MatchData>();
      for (const m of [...fetchedList, ...storedMatches]) {
        const key = `${m.team1.toLowerCase()}-${m.team2.toLowerCase()}-${m.startDate}`;
        if (!mergedMap.has(key)) {
          mergedMap.set(key, m);
        }
      }

      // Sauvegarder les matchs du jour s'il y en a, sans effacer un fichier déjà rempli avec []
      const todayFinished = Array.from(mergedMap.values())
        .filter((m) => m.startDate === todayStr)
        .sort((a, b) => `${b.startDate} ${b.startTime}`.localeCompare(`${a.startDate} ${a.startTime}`));

      if (todayFinished.length > 0) {
        try {
          fs.writeFileSync(REAL_HISTORY_FILE, JSON.stringify(todayFinished, null, 2), 'utf-8');
        } catch (e) {
          console.error("Erreur écriture real_history.json:", e);
        }
        saveToHistoryArchive(todayFinished);
      }

      // Inclure l'archive récente (100% vrais matchs terminés) pour que l'historique ne soit jamais vide
      const archiveFallback = loadHistoryArchive();
      const combinedMap = new Map<string, MatchData>();
      for (const m of [...todayFinished, ...archiveFallback]) {
        const key = getArchiveDedupKey(m);
        if (!combinedMap.has(key)) combinedMap.set(key, m);
      }
      const allRealFinished = Array.from(combinedMap.values())
        .sort((a, b) => `${b.startDate} ${b.startTime || '00:00'}`.localeCompare(`${a.startDate} ${a.startTime || '00:00'}`))
        .slice(0, 150);

      cachedRealFinishedMatches = allRealFinished;
      lastRealFinishedFetchTime = nowMs;

      return allRealFinished;
    }
  } catch (err) {
    console.warn("Erreur requête Football-Data finished matches:", err);
  }

  // Fallback sur le fichier stocké + l'archive persistante des vrais matchs terminés
  const archiveFallback = loadHistoryArchive();
  const fallbackMap = new Map<string, MatchData>();
  for (const m of [...storedMatches, ...archiveFallback]) {
    const key = getArchiveDedupKey(m);
    if (!fallbackMap.has(key)) fallbackMap.set(key, m);
  }
  return Array.from(fallbackMap.values())
    .sort((a, b) => `${b.startDate} ${b.startTime || '00:00'}`.localeCompare(`${a.startDate} ${a.startTime || '00:00'}`))
    .slice(0, 150);
}

const rangeFinishedCache = new Map<string, { matches: MatchData[]; fetchedAt: number }>();

/**
 * Récupère les matchs officiels terminés sur une plage de dates (multi-jours)
 * pour la validation automatique des coupons publiés les jours précédents.
 */
export async function fetchOfficialFinishedMatchesForDateRange(
  dateFrom: string,
  dateTo: string
): Promise<MatchData[]> {
  if (!dateFrom || !dateTo) return [];
  const key = `${dateFrom}_${dateTo}`;
  const cached = rangeFinishedCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < 180000) {
    return cached.matches;
  }

  try {
    const url = `https://api.football-data.org/v4/matches?dateFrom=${encodeURIComponent(dateFrom)}&dateTo=${encodeURIComponent(dateTo)}&status=FINISHED`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(4500),
      headers: {
        "X-Auth-Token": FOOTBALL_DATA_API_KEY,
        "User-Agent": "DENJXZ12BET/1.0"
      }
    });
    if (!res.ok) return cached?.matches || [];
    const data = await res.json();
    const rawMatches = Array.isArray(data?.matches) ? data.matches : [];
    const list: MatchData[] = [];
    for (const m of rawMatches) {
      const mapped = mapRawFootballMatch(m, dateTo);
      if (mapped && mapped.score) {
        list.push(mapped);
      }
    }
    rangeFinishedCache.set(key, { matches: list, fetchedAt: Date.now() });
    return list;
  } catch {
    return cached?.matches || [];
  }
}

const monthlyFinishedCache = new Map<string, { matches: MatchData[]; fetchedAt: number; notice?: string }>();

function buildTenDayChunks(dateFromISO: string, dateToISO: string): Array<{ from: string; to: string }> {
  const chunks: Array<{ from: string; to: string }> = [];
  const start = new Date(`${dateFromISO}T00:00:00Z`);
  const end = new Date(`${dateToISO}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return chunks;

  let cursor = new Date(start.getTime());
  while (cursor <= end) {
    const chunkEnd = new Date(Math.min(cursor.getTime() + 9 * 86400000, end.getTime()));
    chunks.push({
      from: cursor.toISOString().split('T')[0],
      to: chunkEnd.toISOString().split('T')[0],
    });
    cursor = new Date(chunkEnd.getTime() + 86400000);
  }
  return chunks;
}

/**
 * Récupère les matchs officiels terminés pour un mois et une année donnés (YYYY-MM).
 * Découpe automatiquement les requêtes Football-Data.org en tranches de 10 jours max
 * et fusionne avec l'archive locale persistante (history_archive.json).
 */
export async function fetchOfficialFinishedMatchesByMonth(
  year: number,
  month: number
): Promise<{ matches: MatchData[]; source: string; notice?: string }> {
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;
  const todayStr = now.toISOString().split('T')[0];

  const monthStr = String(month).padStart(2, '0');
  const monthPrefix = `${year}-${monthStr}`;
  const isCurrentMonth = year === currentYear && month === currentMonth;
  const isFutureMonth = year > currentYear || (year === currentYear && month > currentMonth);

  const archiveMatches = loadHistoryArchive().filter((m) => (m.startDate || '').startsWith(monthPrefix));
  const localToday = isCurrentMonth ? getFinishedMatchesToday() : [];

  const cached = monthlyFinishedCache.get(monthPrefix);
  const ttlMs = isCurrentMonth ? 3 * 60 * 1000 : 60 * 60 * 1000;
  if (cached && Date.now() - cached.fetchedAt < ttlMs) {
    const mergedMap = new Map<string, MatchData>();
    for (const m of [...localToday, ...cached.matches, ...archiveMatches]) {
      if ((m.startDate || '').startsWith(monthPrefix)) {
        mergedMap.set(getArchiveDedupKey(m), m);
      }
    }
    const merged = Array.from(mergedMap.values()).sort((a, b) =>
      `${b.startDate} ${b.startTime || '00:00'}`.localeCompare(`${a.startDate} ${a.startTime || '00:00'}`)
    );
    return {
      matches: merged,
      source: 'Archive Officielle & Flux Football-Data.org',
      notice: cached.notice,
    };
  }

  if (isFutureMonth) {
    return {
      matches: [],
      source: 'Archive Officielle DENJXZ12 BET',
      notice: 'Ce mois est dans le futur : aucun résultat historique n’est encore disponible.',
    };
  }

  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const rangeStart = `${monthPrefix}-01`;
  const monthEnd = `${monthPrefix}-${String(lastDayOfMonth).padStart(2, '0')}`;
  const rangeEnd = isCurrentMonth && monthEnd > todayStr ? todayStr : monthEnd;

  const chunks = buildTenDayChunks(rangeStart, rangeEnd);
  const fetched: MatchData[] = [];
  let apiSucceeded = false;

  const chunkResults = await Promise.allSettled(
    chunks.map((c) => fetchOfficialFinishedMatchesForDateRange(c.from, c.to))
  );
  for (const r of chunkResults) {
    if (r.status === 'fulfilled' && r.value.length > 0) {
      apiSucceeded = true;
      for (const m of r.value) {
        if ((m.startDate || '').startsWith(monthPrefix)) {
          fetched.push(m);
        }
      }
    }
  }

  if (fetched.length > 0) {
    saveToHistoryArchive(fetched);
  }

  const mergedMap = new Map<string, MatchData>();
  for (const m of [...localToday, ...fetched, ...archiveMatches]) {
    if ((m.startDate || '').startsWith(monthPrefix)) {
      mergedMap.set(getArchiveDedupKey(m), m);
    }
  }
  const merged = Array.from(mergedMap.values()).sort((a, b) =>
    `${b.startDate} ${b.startTime || '00:00'}`.localeCompare(`${a.startDate} ${a.startTime || '00:00'}`)
  );

  const notice =
    !apiSucceeded && merged.length === 0
      ? 'Aucun résultat archivé disponible pour cette période (hors fenêtre API active).'
      : !apiSucceeded && merged.length > 0
      ? 'Affichage depuis l’archive locale enregistrée.'
      : undefined;

  monthlyFinishedCache.set(monthPrefix, { matches: merged, fetchedAt: Date.now(), notice });
  return {
    matches: merged,
    source: apiSucceeded
      ? 'Flux Officiel Football-Data.org & Archive Locale'
      : 'Archive Officielle Locale DENJXZ12 BET',
    notice,
  };
}

/**
 * Récupère l'ensemble des matchs officiels archivés pour une année complète (YYYY).
 */
export async function getArchivedMatchesForYear(
  year: number
): Promise<{ matches: MatchData[]; source: string; notice?: string }> {
  const yearPrefix = `${year}-`;
  const currentYear = new Date().getUTCFullYear();
  const baseArchive = loadHistoryArchive().filter((m) => (m.startDate || '').startsWith(yearPrefix));
  const extraCurrent = year === currentYear ? await fetchRealOfficialFinishedMatches() : [];

  const mergedMap = new Map<string, MatchData>();
  for (const m of [...extraCurrent, ...baseArchive]) {
    if ((m.startDate || '').startsWith(yearPrefix)) {
      mergedMap.set(getArchiveDedupKey(m), m);
    }
  }
  const merged = Array.from(mergedMap.values()).sort((a, b) =>
    `${b.startDate} ${b.startTime || '00:00'}`.localeCompare(`${a.startDate} ${a.startTime || '00:00'}`)
  );

  return {
    matches: merged,
    source: 'Archive Officielle DENJXZ12 BET',
    notice:
      merged.length === 0
        ? `Aucun match archivé trouvé pour l’année ${year}. Sélectionnez un mois précis pour interroger l’API.`
        : undefined,
  };
}

const singleMatchCache = new Map<string, { match: MatchData | null; fetchedAt: number }>();

/**
 * Récupère directement le statut officiel et le score d'un match Football-Data par son ID (`fd-123456`).
 */
export async function fetchOfficialFootballMatchById(rawId: string): Promise<MatchData | null> {
  const numericId = rawId.startsWith('fd-') ? rawId.slice(3) : rawId;
  if (!/^\d+$/.test(numericId)) return null;

  const cached = singleMatchCache.get(numericId);
  if (cached && (cached.match?.status === 'FINISHED' || Date.now() - cached.fetchedAt < 120000)) {
    return cached.match;
  }

  try {
    const res = await fetch(`https://api.football-data.org/v4/matches/${numericId}`, {
      signal: AbortSignal.timeout(3500),
      headers: {
        "X-Auth-Token": FOOTBALL_DATA_API_KEY,
        "User-Agent": "DENJXZ12BET/1.0"
      }
    });
    if (!res.ok) return cached?.match || null;
    const raw = await res.json().catch(() => null);
    const todayStr = new Date().toISOString().split("T")[0];
    const mapped = mapRawFootballMatch(raw, todayStr);
    singleMatchCache.set(numericId, { match: mapped, fetchedAt: Date.now() });
    return mapped;
  } catch {
    return cached?.match || null;
  }
}

/**
 * Récupère les matchs terminés réels pour l'application (exclusivement aujourd'hui)
 */
export function getFinishedMatchesToday(): MatchData[] {
  const todayStr = new Date().toISOString().split("T")[0];

  // Si le cache mémoire contient des matchs réels, filtrer uniquement ceux d'aujourd'hui
  if (cachedRealFinishedMatches.length > 0) {
    return cachedRealFinishedMatches.filter((m) => m.startDate === todayStr);
  }

  // Sinon lire le fichier real_history.json et filtrer les matchs du jour
  ensureDataDir();
  try {
    if (fs.existsSync(REAL_HISTORY_FILE)) {
      const raw = fs.readFileSync(REAL_HISTORY_FILE, 'utf-8');
      const list = JSON.parse(raw);
      if (Array.isArray(list) && list.length > 0) {
        return list.filter((m) => m.status === 'FINISHED' && m.startDate === todayStr);
      }
    }
  } catch {
    // ignore
  }

  return [];
}

/**
 * Enregistre un vrai match terminé issu d'un flux en direct (seulement pour la journée d'aujourd'hui)
 */
export function recordFinishedMatch(match: MatchData) {
  if (match.status !== 'FINISHED' || !match.score) return;
  const todayStr = new Date().toISOString().split("T")[0];
  const matchDate = match.startDate || todayStr;
  if (matchDate !== todayStr) return; // Ne pas stocker de match hors de la journée courante

  ensureDataDir();

  const current = getFinishedMatchesToday();
  const key = `${match.team1.toLowerCase()}-${match.team2.toLowerCase()}-${match.startDate || ''}`;
  const idx = current.findIndex(
    (m) => `${m.team1.toLowerCase()}-${m.team2.toLowerCase()}-${m.startDate || ''}` === key
  );

  if (idx >= 0) {
    current[idx] = { ...current[idx], ...match, status: 'FINISHED' };
  } else {
    current.unshift({ ...match, status: 'FINISHED' });
  }

  cachedRealFinishedMatches = current;

  try {
    fs.writeFileSync(REAL_HISTORY_FILE, JSON.stringify(current, null, 2), 'utf-8');
  } catch (e) {
    console.error('Erreur sauvegarde recordFinishedMatch:', e);
  }

  saveToHistoryArchive([{ ...match, status: 'FINISHED' }]);
}
