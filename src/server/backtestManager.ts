import { BacktestPastMatch } from '../types';
import {
  generateRealisticIndividualOdds,
  generateIndividualRecentForm,
} from '../utils/teamAnalytics';
import { getCanonicalTeamName, getMatchDeduplicationKey } from '../utils/teamNormalizer';
import { getFinishedMatchesToday } from './historyManager';

const FOOTBALL_DATA_API_KEY =
  process.env.FOOTBALL_DATA_API_KEY || 'c7b5f856282c4e9f89743a5c9710c370';

const ESPN_BACKTEST_LEAGUES = [
  { slug: 'uefa.champions', name: 'Ligue des Champions' },
  { slug: 'eng.1', name: 'Premier League' },
  { slug: 'esp.1', name: 'La Liga' },
  { slug: 'ita.1', name: 'Serie A' },
  { slug: 'ger.1', name: 'Bundesliga' },
  { slug: 'fra.1', name: 'Ligue 1' },
];

const FD_COMP_LABELS: Record<string, string> = {
  PL: 'Premier League',
  CL: 'Ligue des Champions',
  FL1: 'Ligue 1',
  PD: 'La Liga',
  SA: 'Serie A',
  BL1: 'Bundesliga',
  ELC: 'Championship',
  DED: 'Eredivisie',
  PPL: 'Primeira Liga',
  BSA: 'Série A Brasil',
  CLI: 'Copa Libertadores',
  UNL: 'Ligue des Nations UEFA',
};

function cleanTeamName(name: string): string {
  if (!name) return 'Équipe';
  return name
    .replace(/\s+FC$/, '')
    .replace(/\s+CF$/, '')
    .replace(/^FC\s+/, '')
    .replace(/^SSC\s+/, '')
    .replace(/^AFC\s+/, '')
    .replace(/^CD\s+/, '')
    .replace(/^CR\s+/, '')
    .replace(/^EC\s+/, '')
    .trim();
}

function parseOdd(val: unknown): number | undefined {
  if (val === undefined || val === null) return undefined;
  const s = String(val).trim();
  const n = parseFloat(s.replace('+', ''));
  if (isNaN(n)) return undefined;
  if (n > 0) return parseFloat((1 + n / 100).toFixed(2));
  if (n < 0) return parseFloat((1 + 100 / Math.abs(n)).toFixed(2));
  return undefined;
}

function readEspnStat(competitor: any, statName: string): number | undefined {
  const stats = competitor?.statistics;
  if (!Array.isArray(stats)) return undefined;
  const entry = stats.find((s: any) => s?.name === statName);
  if (!entry) return undefined;
  const num = Number(entry.value ?? entry.displayValue);
  return Number.isFinite(num) ? num : undefined;
}

const backtestCache = new Map<number, { matches: BacktestPastMatch[]; fetchedAt: number }>();
const CACHE_TTL_MS = 15 * 60 * 1000;

async function fetchFootballDataPastMatches(days: number): Promise<BacktestPastMatch[]> {
  try {
    const dTo = new Date().toISOString().split('T')[0];
    const dFrom = new Date(Date.now() - days * 86400000).toISOString().split('T')[0];
    const url = `https://api.football-data.org/v4/matches?dateFrom=${dFrom}&dateTo=${dTo}&status=FINISHED`;

    const res = await fetch(url, {
      headers: {
        'X-Auth-Token': FOOTBALL_DATA_API_KEY,
        'User-Agent': 'DENJXZ12BET/1.0',
      },
      signal: AbortSignal.timeout(7000),
    });

    if (!res.ok) return [];
    const data = await res.json();
    const rawMatches = Array.isArray(data?.matches) ? data.matches : [];
    const list: BacktestPastMatch[] = [];

    for (const m of rawMatches) {
      const homeScore = m.score?.fullTime?.home;
      const awayScore = m.score?.fullTime?.away;
      if (homeScore === undefined || homeScore === null || awayScore === undefined || awayScore === null) {
        continue;
      }

      const team1 = getCanonicalTeamName(cleanTeamName(m.homeTeam?.shortName || m.homeTeam?.name || 'Équipe 1'));
      const team2 = getCanonicalTeamName(cleanTeamName(m.awayTeam?.shortName || m.awayTeam?.name || 'Équipe 2'));
      const league = FD_COMP_LABELS[m.competition?.code] || m.competition?.name || 'Football Pro';
      const startDate = m.utcDate ? String(m.utcDate).split('T')[0] : dTo;
      const dateObj = new Date(m.utcDate || Date.now());
      const startTime = `${String(dateObj.getHours()).padStart(2, '0')}:${String(dateObj.getMinutes()).padStart(2, '0')}`;

      const indStats = generateRealisticIndividualOdds(team1, team2, league);
      const last5ResultsT1 = generateIndividualRecentForm(team1, indStats.profile1.rating);
      const last5ResultsT2 = generateIndividualRecentForm(team2, indStats.profile2.rating);

      list.push({
        id: `bt-fd-${m.id}`,
        league,
        startDate,
        startTime,
        team1,
        team2,
        team1Logo: m.homeTeam?.crest || undefined,
        team2Logo: m.awayTeam?.crest || undefined,
        score: {
          t1: Number(homeScore),
          t2: Number(awayScore),
          halfTimeT1: typeof m.score?.halfTime?.home === 'number' ? m.score.halfTime.home : undefined,
          halfTimeT2: typeof m.score?.halfTime?.away === 'number' ? m.score.halfTime.away : undefined,
        },
        odds: {
          v1: indStats.v1,
          vx: indStats.vx,
          v2: indStats.v2,
          overTotal: indStats.overTotal,
        },
        stats: {
          hasRealMatchStats: false,
          actualPenaltyOccurred: null,
        },
        last5ResultsT1,
        last5ResultsT2,
        source: 'Football-Data.org (Officiel)',
      });
    }

    return list;
  } catch {
    return [];
  }
}

async function fetchEspnPastMatchesWithStats(days: number): Promise<BacktestPastMatch[]> {
  const maxDates = Math.min(5, Math.max(2, Math.floor(days / 2)));
  const dateStrings: string[] = [];
  for (let i = 0; i < maxDates; i++) {
    const dt = new Date(Date.now() - i * 86400000);
    dateStrings.push(dt.toISOString().split('T')[0].replace(/-/g, ''));
  }

  const jobs: Array<Promise<{ leagueName: string; events: any[] }>> = [];
  for (const league of ESPN_BACKTEST_LEAGUES) {
    for (const dateStr of dateStrings) {
      jobs.push(
        fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${league.slug}/scoreboard?dates=${dateStr}`, {
          headers: { 'User-Agent': 'DENJXZ12BET/1.0' },
          signal: AbortSignal.timeout(4500),
        })
          .then(async (r) => {
            if (!r.ok) return { leagueName: league.name, events: [] };
            const d = await r.json();
            return { leagueName: league.name, events: Array.isArray(d?.events) ? d.events : [] };
          })
          .catch(() => ({ leagueName: league.name, events: [] }))
      );
    }
  }

  const settled = await Promise.all(jobs);
  const results: BacktestPastMatch[] = [];

  for (const { leagueName, events } of settled) {
    for (const ev of events) {
      const state = ev?.status?.type?.state;
      if (state !== 'post') continue;
      const comp = ev?.competitions?.[0];
      if (!comp) continue;

      const competitors = comp.competitors || [];
      const t1Obj = competitors.find((c: any) => c.homeAway === 'home') || competitors[0];
      const t2Obj = competitors.find((c: any) => c.homeAway === 'away') || competitors[1];
      if (!t1Obj || !t2Obj) continue;

      const scoreT1 = parseInt(t1Obj.score, 10);
      const scoreT2 = parseInt(t2Obj.score, 10);
      if (isNaN(scoreT1) || isNaN(scoreT2)) continue;

      const team1 = getCanonicalTeamName(cleanTeamName(t1Obj.team?.name || t1Obj.team?.displayName || 'Équipe 1'));
      const team2 = getCanonicalTeamName(cleanTeamName(t2Obj.team?.name || t2Obj.team?.displayName || 'Équipe 2'));

      const o = comp.odds?.[0];
      const closeV1 = parseOdd(o?.moneyline?.home?.current?.odds || o?.moneyline?.home?.close?.odds || o?.moneyline?.home?.open?.odds);
      const closeVx = parseOdd(o?.moneyline?.draw?.current?.odds || o?.moneyline?.draw?.close?.odds || o?.drawOdds?.moneyLine || o?.moneyline?.draw?.open?.odds);
      const closeV2 = parseOdd(o?.moneyline?.away?.current?.odds || o?.moneyline?.away?.close?.odds || o?.moneyline?.away?.open?.odds);

      const openV1 = parseOdd(o?.moneyline?.home?.open?.odds);
      const openVx = parseOdd(o?.moneyline?.draw?.open?.odds);
      const openV2 = parseOdd(o?.moneyline?.away?.open?.odds);

      const indStats = generateRealisticIndividualOdds(team1, team2, leagueName);
      const v1 = closeV1 || indStats.v1;
      const vx = closeVx || indStats.vx;
      const v2 = closeV2 || indStats.v2;
      const overTotal = Number(o?.overUnder) || indStats.overTotal;

      const sot1 = readEspnStat(t1Obj, 'shotsOnTarget');
      const sot2 = readEspnStat(t2Obj, 'shotsOnTarget');
      const fouls1 = readEspnStat(t1Obj, 'foulsCommitted');
      const fouls2 = readEspnStat(t2Obj, 'foulsCommitted');

      const details = Array.isArray(comp.details) ? comp.details : [];
      const penaltyEvents = details.filter(
        (d: any) => d?.penaltyKick === true || String(d?.type?.text || '').toLowerCase().includes('penalty')
      );
      const hasTelemetry =
        typeof sot1 === 'number' || typeof sot2 === 'number' || typeof fouls1 === 'number' || typeof fouls2 === 'number' || details.length > 0;

      const dateObj = new Date(ev.date || Date.now());
      const startDate = ev.date ? String(ev.date).split('T')[0] : dateObj.toISOString().split('T')[0];
      const startTime = `${String(dateObj.getHours()).padStart(2, '0')}:${String(dateObj.getMinutes()).padStart(2, '0')}`;

      results.push({
        id: `bt-espn-${ev.id}`,
        league: leagueName,
        startDate,
        startTime,
        team1,
        team2,
        team1Logo: t1Obj.team?.logo || undefined,
        team2Logo: t2Obj.team?.logo || undefined,
        score: {
          t1: scoreT1,
          t2: scoreT2,
        },
        odds: {
          v1,
          vx,
          v2,
          overTotal,
          openingV1: openV1,
          openingVx: openVx,
          openingV2: openV2,
        },
        stats: {
          shotsOnTargetT1: sot1,
          shotsOnTargetT2: sot2,
          foulsT1: fouls1,
          foulsT2: fouls2,
          hasRealMatchStats: hasTelemetry,
          actualPenaltyOccurred: hasTelemetry ? penaltyEvents.length > 0 : null,
          penaltyCount: penaltyEvents.length,
        },
        last5ResultsT1: generateIndividualRecentForm(team1, indStats.profile1.rating),
        last5ResultsT2: generateIndividualRecentForm(team2, indStats.profile2.rating),
        source: 'ESPN Officiel (Stats & Penaltys réels)',
      });
    }
  }

  return results;
}

export async function getRealPastMatchesForBacktest(
  daysInput: number = 7,
  forceRefresh: boolean = false
): Promise<{ matches: BacktestPastMatch[]; fetchedAt: string; fromCache: boolean }> {
  const days = Math.max(3, Math.min(14, Math.round(Number(daysInput) || 7)));
  const now = Date.now();
  const cached = backtestCache.get(days);

  if (!forceRefresh && cached && now - cached.fetchedAt < CACHE_TTL_MS && cached.matches.length > 0) {
    return {
      matches: cached.matches,
      fetchedAt: new Date(cached.fetchedAt).toISOString(),
      fromCache: true,
    };
  }

  const [espnList, fdList] = await Promise.all([
    fetchEspnPastMatchesWithStats(days),
    fetchFootballDataPastMatches(days),
  ]);

  const localToday = getFinishedMatchesToday()
    .filter((m) => m.status === 'FINISHED' && m.score)
    .map<BacktestPastMatch>((m) => ({
      id: `bt-local-${m.id}`,
      league: m.league,
      startDate: m.startDate,
      startTime: m.startTime,
      team1: getCanonicalTeamName(m.team1),
      team2: getCanonicalTeamName(m.team2),
      team1Logo: m.team1Logo,
      team2Logo: m.team2Logo,
      score: {
        t1: m.score?.t1 ?? 0,
        t2: m.score?.t2 ?? 0,
      },
      odds: {
        v1: m.odds?.v1 || 2.1,
        vx: m.odds?.vx || 3.3,
        v2: m.odds?.v2 || 3.1,
        overTotal: m.odds?.overTotal || 2.5,
        openingV1: m.odds?.openingV1,
        openingVx: m.odds?.openingVx,
        openingV2: m.odds?.openingV2,
      },
      stats: {
        hasRealMatchStats: false,
        actualPenaltyOccurred: null,
      },
      last5ResultsT1: m.stats?.last5ResultsT1,
      last5ResultsT2: m.stats?.last5ResultsT2,
      source: m.source || 'Historique vérifié',
    }));

  // Priorité aux matchs ESPN (qui incluent tirs cadrés, fautes et penaltys réels), puis Football-Data & local
  const merged = new Map<string, BacktestPastMatch>();
  for (const m of [...espnList, ...fdList, ...localToday]) {
    const key = getMatchDeduplicationKey(m.team1, m.team2, m.startDate);
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, m);
    } else {
      // Enrichir avec halfTime score ou logos manquants tout en préservant les stats réelles
      if (existing.score.halfTimeT1 === undefined && m.score.halfTimeT1 !== undefined) {
        existing.score.halfTimeT1 = m.score.halfTimeT1;
        existing.score.halfTimeT2 = m.score.halfTimeT2;
      }
      if (!existing.team1Logo && m.team1Logo) existing.team1Logo = m.team1Logo;
      if (!existing.team2Logo && m.team2Logo) existing.team2Logo = m.team2Logo;
      if (!existing.stats?.hasRealMatchStats && m.stats?.hasRealMatchStats) {
        existing.stats = m.stats;
        existing.source = m.source;
      }
    }
  }

  const finalMatches = Array.from(merged.values())
    .sort((a, b) => {
      const statScoreA = a.stats?.hasRealMatchStats ? 1 : 0;
      const statScoreB = b.stats?.hasRealMatchStats ? 1 : 0;
      if (statScoreB !== statScoreA) return statScoreB - statScoreA;
      return `${b.startDate} ${b.startTime}`.localeCompare(`${a.startDate} ${a.startTime}`);
    })
    .slice(0, 60);

  if (finalMatches.length > 0) {
    backtestCache.set(days, { matches: finalMatches, fetchedAt: now });
  }

  return {
    matches: finalMatches,
    fetchedAt: new Date(now).toISOString(),
    fromCache: false,
  };
}
