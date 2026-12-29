import fs from 'fs';
import path from 'path';
import { SegaHistoryEntry, SegaMatch, SegaMatchStatus } from '../types';
import {
  analyzeSegaMatch,
  buildSegaHistoryEntry,
  getSegaCountryFlag,
  parseSegaLiveFeed,
  reconcileSegaHistoryEntry,
} from '../utils/segaFootball';
import { getMatchDeduplicationKey } from '../utils/teamNormalizer';

function deduplicateSegaMatches(list: SegaMatch[]): SegaMatch[] {
  const byKey = new Map<string, SegaMatch>();
  const rankStatus = (s: SegaMatchStatus) => (s === 'LIVE' ? 3 : s === 'UPCOMING' ? 2 : 1);
  for (const m of list) {
    if (!m || !m.team1 || !m.team2) continue;
    const pairKey = getMatchDeduplicationKey(m.team1, m.team2);
    const existing = byKey.get(pairKey);
    if (!existing) {
      byKey.set(pairKey, m);
    } else {
      const mBetter =
        rankStatus(m.status) > rankStatus(existing.status) ||
        (rankStatus(m.status) === rankStatus(existing.status) && Boolean(m.score) && !existing.score);
      if (mBetter) {
        byKey.set(pairKey, m);
      }
    }
  }
  return Array.from(byKey.values());
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SEGA_MANUAL_FILE = path.join(DATA_DIR, 'sega_manual_matches.json');
const SEGA_HISTORY_FILE = path.join(DATA_DIR, 'sega_history.json');
const SEGA_DELETED_HISTORY_FILE = path.join(DATA_DIR, 'sega_deleted_history.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readDeletedHistoryIds(): Set<string> {
  ensureDataDir();
  try {
    if (fs.existsSync(SEGA_DELETED_HISTORY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SEGA_DELETED_HISTORY_FILE, 'utf-8'));
      if (Array.isArray(parsed)) return new Set(parsed.map(String));
    }
  } catch {
    // ignore
  }
  return new Set();
}

function writeDeletedHistoryIds(ids: Set<string>) {
  ensureDataDir();
  try {
    fs.writeFileSync(
      SEGA_DELETED_HISTORY_FILE,
      JSON.stringify(Array.from(ids).slice(-250), null, 2),
      'utf-8'
    );
  } catch {
    // ignore
  }
}

export function readSegaHistory(): SegaHistoryEntry[] {
  ensureDataDir();
  try {
    if (fs.existsSync(SEGA_HISTORY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SEGA_HISTORY_FILE, 'utf-8'));
      if (!Array.isArray(parsed)) return [];
      const now = Date.now();
      let changed = false;
      const list = parsed.map((entry: SegaHistoryEntry) => {
        const ts = Date.parse(entry.savedAt || '');
        // Clôturer automatiquement tout match LIVE vieux de plus de 30 min (un match SEGA dure ~12 min)
        if (entry.status === 'LIVE' && Number.isFinite(ts) && now - ts > 30 * 60 * 1000) {
          changed = true;
          return reconcileSegaHistoryEntry({ ...entry, status: 'FINISHED' }, 'Terminé');
        }
        return reconcileSegaHistoryEntry(entry);
      });
      if (changed) {
        writeSegaHistory(list);
      }
      return list;
    }
  } catch {
    // Ignore read/parse error
  }
  return [];
}

function writeSegaHistory(entries: SegaHistoryEntry[]) {
  ensureDataDir();
  try {
    fs.writeFileSync(SEGA_HISTORY_FILE, JSON.stringify(entries.slice(0, 120), null, 2), 'utf-8');
  } catch (err) {
    console.error('Erreur sauvegarde sega_history.json:', err);
  }
}

export function readManualSegaMatches(): SegaMatch[] {
  ensureDataDir();
  try {
    if (fs.existsSync(SEGA_MANUAL_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SEGA_MANUAL_FILE, 'utf-8'));
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {
    // Ignore read/parse error
  }
  return [];
}

function writeManualSegaMatches(matches: SegaMatch[]) {
  ensureDataDir();
  try {
    fs.writeFileSync(SEGA_MANUAL_FILE, JSON.stringify(matches.slice(0, 60), null, 2), 'utf-8');
  } catch (err) {
    console.error('Erreur sauvegarde sega_manual_matches.json:', err);
  }
}

export function upsertSegaHistoryEntry(
  entry: SegaHistoryEntry,
  options?: { allowDeletedRestore?: boolean }
): SegaHistoryEntry[] {
  const deletedSet = readDeletedHistoryIds();
  const isDeleted = deletedSet.has(entry.id) || (entry.matchId ? deletedSet.has(entry.matchId) : false);
  if (isDeleted && !options?.allowDeletedRestore) {
    return readSegaHistory();
  }
  if (isDeleted && options?.allowDeletedRestore) {
    deletedSet.delete(entry.id);
    if (entry.matchId) deletedSet.delete(entry.matchId);
    writeDeletedHistoryIds(deletedSet);
  }

  const reconciled = reconcileSegaHistoryEntry(entry);
  const list = readSegaHistory();
  const idx = list.findIndex((x) => x.matchId === reconciled.matchId || x.id === reconciled.id);
  if (idx >= 0) {
    list[idx] = reconcileSegaHistoryEntry({ ...list[idx], ...reconciled });
  } else {
    list.unshift(reconciled);
  }
  writeSegaHistory(list);
  return list;
}

export function deleteSegaHistoryEntry(id: string): boolean {
  const list = readSegaHistory();
  const removed = list.filter(
    (x) =>
      x.id === id ||
      x.matchId === id ||
      x.id === `segahist-${id}` ||
      `segahist-${x.matchId}` === id
  );
  if (removed.length === 0) return false;
  const next = list.filter((x) => !removed.includes(x));
  writeSegaHistory(next);

  const deletedSet = readDeletedHistoryIds();
  deletedSet.add(id);
  for (const r of removed) {
    if (r.id) deletedSet.add(r.id);
    if (r.matchId) deletedSet.add(r.matchId);
  }
  writeDeletedHistoryIds(deletedSet);
  return true;
}

export function createManualSegaMatch(input: {
  team1: string;
  team2: string;
  leagueName?: string;
  status?: SegaMatchStatus;
  clockLabel?: string;
  periodLabel?: string;
  scoreT1?: number;
  scoreT2?: number;
  ht1?: number;
  ht2?: number;
  v1?: number;
  vx?: number;
  v2?: number;
  totalLine?: number;
  totalOver?: number;
  totalUnder?: number;
  saveToHistory?: boolean;
}): SegaMatch {
  const team1 = String(input.team1 || '').trim();
  const team2 = String(input.team2 || '').trim();
  const status: SegaMatchStatus =
    input.status === 'LIVE' || input.status === 'FINISHED' ? input.status : 'UPCOMING';
  const now = new Date();
  const startTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const startDate = now.toISOString().split('T')[0];

  const history = readSegaHistory();
  const analysis = analyzeSegaMatch(
    team1,
    team2,
    {
      v1: input.v1,
      vx: input.vx,
      v2: input.v2,
      totalLine: input.totalLine,
      totalOver: input.totalOver,
      totalUnder: input.totalUnder,
    },
    history
  );

  const hasScore =
    status !== 'UPCOMING' ||
    (typeof input.scoreT1 === 'number' && typeof input.scoreT2 === 'number');

  const match: SegaMatch = {
    id: `sega-manual-${Date.now()}`,
    leagueName: (input.leagueName || 'SEGA Soccer League (Saisie Manuelle)').trim(),
    sourceType: 'MANUAL_ENTRY',
    sourceLabel: 'Saisie Manuelle Utilisateur',
    team1,
    team2,
    team1Flag: getSegaCountryFlag(team1),
    team2Flag: getSegaCountryFlag(team2),
    startTime,
    startDate,
    status,
    clockLabel:
      (input.clockLabel || '').trim() ||
      (status === 'LIVE' ? 'En direct' : status === 'FINISHED' ? 'Terminé' : `Saisi à ${startTime}`),
    periodLabel:
      (input.periodLabel || '').trim() ||
      (status === 'LIVE' ? '1ère mi-temps' : status === 'FINISHED' ? 'Terminé' : 'Avant-match'),
    score: hasScore
      ? {
          t1: Number(input.scoreT1 ?? 0),
          t2: Number(input.scoreT2 ?? 0),
          ht1: typeof input.ht1 === 'number' && Number.isFinite(input.ht1) ? input.ht1 : undefined,
          ht2: typeof input.ht2 === 'number' && Number.isFinite(input.ht2) ? input.ht2 : undefined,
        }
      : undefined,
    odds: {
      v1: input.v1,
      vx: input.vx,
      v2: input.v2,
      totalLine: input.totalLine,
      totalOver: input.totalOver,
      totalUnder: input.totalUnder,
    },
    analysis,
    analyzedAt: now.toISOString(),
  };

  const currentManual = readManualSegaMatches();
  currentManual.unshift(match);
  writeManualSegaMatches(currentManual);

  if (input.saveToHistory !== false) {
    upsertSegaHistoryEntry(buildSegaHistoryEntry(match));
  }

  return match;
}

export function updateManualSegaMatch(
  id: string,
  patch: {
    status?: SegaMatchStatus;
    scoreT1?: number;
    scoreT2?: number;
    ht1?: number;
    ht2?: number;
    clockLabel?: string;
    periodLabel?: string;
  }
): SegaMatch | null {
  const list = readManualSegaMatches();
  const idx = list.findIndex((m) => m.id === id);
  if (idx < 0) return null;

  const existing = list[idx];
  const nextStatus: SegaMatchStatus = patch.status || existing.status;
  const nextMatch: SegaMatch = {
    ...existing,
    status: nextStatus,
    clockLabel:
      patch.clockLabel ??
      (nextStatus === 'FINISHED' ? 'Terminé' : nextStatus === 'LIVE' ? 'En direct' : existing.clockLabel),
    periodLabel:
      patch.periodLabel ??
      (nextStatus === 'FINISHED' ? 'Terminé' : nextStatus === 'LIVE' ? existing.periodLabel || '2ème mi-temps' : 'Avant-match'),
    score:
      typeof patch.scoreT1 === 'number' && typeof patch.scoreT2 === 'number'
        ? {
            t1: patch.scoreT1,
            t2: patch.scoreT2,
            ht1: typeof patch.ht1 === 'number' ? patch.ht1 : existing.score?.ht1,
            ht2: typeof patch.ht2 === 'number' ? patch.ht2 : existing.score?.ht2,
          }
        : existing.score,
  };

  list[idx] = nextMatch;
  writeManualSegaMatches(list);
  upsertSegaHistoryEntry(buildSegaHistoryEntry(nextMatch));
  return nextMatch;
}

export function deleteManualSegaMatch(id: string): boolean {
  const list = readManualSegaMatches();
  const next = list.filter((m) => m.id !== id);
  if (next.length === list.length) return false;
  writeManualSegaMatches(next);
  return true;
}

let cachedSegaApiData: {
  matches: SegaMatch[];
  apiAvailable: boolean;
  sourceName: string;
  fetchedAt: number;
  error?: string;
} | null = null;
const lastLiveSeenMap = new Map<string, SegaMatch>();
const SEGA_CACHE_TTL_MS = 4000;

export async function fetchRealSegaMatchLiveDetail(matchId: string): Promise<SegaMatch | null> {
  const manualList = readManualSegaMatches();
  const manualFound = manualList.find((m) => m.id === matchId);
  if (manualFound) return manualFound;

  const rawGameId = matchId.startsWith('sega-') ? matchId.slice(5) : matchId;
  if (!/^\d+$/.test(rawGameId)) {
    return lastLiveSeenMap.get(matchId) || null;
  }

  try {
    const history = readSegaHistory();
    const res = await fetch(`https://22bet.com/LiveFeed/GetGameZip?id=${rawGameId}&lng=fr`, {
      signal: AbortSignal.timeout(3500),
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      },
    });
    if (!res.ok) return lastLiveSeenMap.get(matchId) || null;
    const data = await res.json().catch(() => null);
    if (!data?.Value) return lastLiveSeenMap.get(matchId) || null;

    const parsed = parseSegaLiveFeed([data.Value], history);
    const liveMatch = parsed[0] || null;
    if (liveMatch) {
      if (liveMatch.status === 'LIVE') {
        lastLiveSeenMap.set(liveMatch.id, liveMatch);
      }
      if (liveMatch.status === 'LIVE' || liveMatch.status === 'FINISHED') {
        upsertSegaHistoryEntry(buildSegaHistoryEntry(liveMatch));
      }
    }
    return liveMatch;
  } catch {
    return lastLiveSeenMap.get(matchId) || null;
  }
}

export async function fetchRealSegaFeed(forceRefresh: boolean = false): Promise<{
  apiMatches: SegaMatch[];
  manualMatches: SegaMatch[];
  matches: SegaMatch[];
  history: SegaHistoryEntry[];
  apiAvailable: boolean;
  sourceName: string;
  lastUpdated: string;
  error?: string;
}> {
  const now = Date.now();
  const history = readSegaHistory();
  const manualMatches = readManualSegaMatches();

  if (!forceRefresh && cachedSegaApiData && now - cachedSegaApiData.fetchedAt < SEGA_CACHE_TTL_MS) {
    return {
      apiMatches: cachedSegaApiData.matches,
      manualMatches,
      matches: deduplicateSegaMatches([...cachedSegaApiData.matches, ...manualMatches]),
      history,
      apiAvailable: cachedSegaApiData.apiAvailable,
      sourceName: cachedSegaApiData.sourceName,
      lastUpdated: new Date(cachedSegaApiData.fetchedAt).toLocaleTimeString('fr-FR'),
      error: cachedSegaApiData.error,
    };
  }

  let apiMatches: SegaMatch[] = [];
  let apiAvailable = false;
  let errorMsg: string | undefined;

  try {
    const [liveRes, lineRes] = await Promise.allSettled([
      fetch('https://22bet.com/LiveFeed/Get1x2_VZip?sports=276&count=100&lng=fr&mode=4', {
        signal: AbortSignal.timeout(3500),
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        },
      }),
      fetch('https://22bet.com/LineFeed/Get1x2_VZip?sports=276&count=100&lng=fr&mode=4', {
        signal: AbortSignal.timeout(3500),
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        },
      }),
    ]);

    const rawCollected: any[] = [];
    if (liveRes.status === 'fulfilled' && liveRes.value.ok) {
      apiAvailable = true;
      const j = await liveRes.value.json().catch(() => ({}));
      if (Array.isArray(j?.Value)) rawCollected.push(...j.Value);
    }
    if (lineRes.status === 'fulfilled' && lineRes.value.ok) {
      apiAvailable = true;
      const j = await lineRes.value.json().catch(() => ({}));
      if (Array.isArray(j?.Value)) rawCollected.push(...j.Value);
    }

    const parsed = parseSegaLiveFeed(rawCollected, history);
    const dedupById = new Map<string, SegaMatch>();
    for (const m of parsed) {
      if (!dedupById.has(m.id)) dedupById.set(m.id, m);
    }
    apiMatches = deduplicateSegaMatches(Array.from(dedupById.values()));

    // Enregistrer automatiquement les matchs en direct vus & clôturer ceux qui viennent de se terminer
    const activeIds = new Set(apiMatches.map((m) => m.id));
    for (const [prevId, prevMatch] of lastLiveSeenMap.entries()) {
      if (!activeIds.has(prevId)) {
        const finalDetail = await fetchRealSegaMatchLiveDetail(prevId).catch(() => null);
        const sourceToClose = finalDetail || prevMatch;
        if (sourceToClose.score) {
          const finishedCopy: SegaMatch = {
            ...sourceToClose,
            status: 'FINISHED',
            clockLabel: 'Terminé',
            periodLabel: 'Terminé',
          };
          upsertSegaHistoryEntry(buildSegaHistoryEntry(finishedCopy));
        }
        lastLiveSeenMap.delete(prevId);
      }
    }

    for (const m of apiMatches) {
      if (m.status === 'LIVE') {
        lastLiveSeenMap.set(m.id, m);
        upsertSegaHistoryEntry(buildSegaHistoryEntry(m));
      } else if (m.status === 'FINISHED') {
        upsertSegaHistoryEntry(buildSegaHistoryEntry(m));
      }
    }

    // Vérifier aussi les matchs restés LIVE dans l'historique qui ont disparu du flux live actif
    const currentHist = readSegaHistory();
    for (const h of currentHist) {
      if (h.status === 'LIVE' && h.matchId && !activeIds.has(h.matchId)) {
        const finalDetail = await fetchRealSegaMatchLiveDetail(h.matchId).catch(() => null);
        if (finalDetail && finalDetail.status === 'FINISHED') {
          upsertSegaHistoryEntry(buildSegaHistoryEntry(finalDetail));
        } else {
          const ts = Date.parse(h.savedAt || '');
          if (Number.isFinite(ts) && Date.now() - ts > 16 * 60 * 1000) {
            upsertSegaHistoryEntry(
              reconcileSegaHistoryEntry({ ...h, status: 'FINISHED' }, 'Terminé')
            );
          }
        }
      }
    }
  } catch (err: any) {
    apiAvailable = false;
    errorMsg = err?.message || 'Source API SEGA momentanément inaccessible.';
  }

  if (!apiAvailable && !errorMsg) {
    errorMsg = 'Flux externe SEGA indisponible : utilisez la saisie manuelle pour analyser vos matchs.';
  }

  cachedSegaApiData = {
    matches: apiMatches,
    apiAvailable,
    sourceName: apiAvailable
      ? 'Flux Officiel SEGA Football (Sports #276)'
      : 'Saisie Manuelle SEGA Football (API hors ligne)',
    fetchedAt: now,
    error: errorMsg,
  };

  const refreshedHistory = readSegaHistory();
  return {
    apiMatches,
    manualMatches,
    matches: deduplicateSegaMatches([...apiMatches, ...manualMatches]),
    history: refreshedHistory,
    apiAvailable,
    sourceName: cachedSegaApiData.sourceName,
    lastUpdated: new Date(now).toLocaleTimeString('fr-FR'),
    error: errorMsg,
  };
}
