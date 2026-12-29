import { Type } from '@google/genai';
import {
  HeadToHeadMatch,
  MatchAiCardSummary,
  MatchAiDetailedAnalysis,
  MatchAiRealDossier,
  MatchAiTeamInjury,
  MatchData,
} from '../types';
import { computeDENJXZ12BetPrediction } from '../utils/mathPrediction';
import {
  GEMINI_TEXT_MODELS,
  GeminiResilientError,
  classifyGeminiError,
  executeGeminiWithRetryAndFallback,
  getThinkingLevelForModel,
} from './geminiResilientClient';

export class MatchAiApiError extends Error {
  statusCode: number;
  retryable: boolean;
  code: string;

  constructor(
    message: string,
    statusCode = 500,
    retryable = statusCode >= 500 || statusCode === 429,
    code = 'MATCH_AI_ERROR'
  ) {
    super(message);
    this.statusCode = statusCode;
    this.retryable = retryable;
    this.code = code;
  }
}

function toMatchAiApiError(err: any): MatchAiApiError {
  if (err instanceof MatchAiApiError) return err;
  if (err instanceof GeminiResilientError) {
    return new MatchAiApiError(err.message, err.statusCode, err.retryable, err.code);
  }
  const classified = classifyGeminiError(err);
  return new MatchAiApiError(
    classified.userMessage,
    classified.statusCode,
    classified.retryable,
    classified.code
  );
}

const analysisCache = new Map<string, { data: MatchAiDetailedAnalysis; cachedAt: number }>();
const realDossierCache = new Map<string, { dossier: MatchAiRealDossier; cachedAt: number }>();
const inFlightAnalyses = new Map<string, Promise<MatchAiDetailedAnalysis>>();

function getCacheTtlMs(status: MatchData['status']): number {
  if (status === 'LIVE') return 3 * 60 * 1000;
  if (status === 'FINISHED') return 6 * 60 * 60 * 1000;
  return 25 * 60 * 1000;
}

export function getCachedMatchAiAnalysis(matchId: string): MatchAiDetailedAnalysis | null {
  const existing = analysisCache.get(matchId);
  if (!existing) return null;
  const ttl = getCacheTtlMs(existing.data.status);
  if (Date.now() - existing.cachedAt < ttl) {
    return existing.data;
  }
  return null;
}

function normalizeFormString(rawForm?: string | null): string[] | null {
  if (!rawForm || typeof rawForm !== 'string') return null;
  const cleaned = rawForm.trim().toUpperCase().replace(/[^WDLVN]/g, '');
  if (!cleaned) return null;
  const mapChar = (ch: string): string => {
    if (ch === 'W' || ch === 'V') return 'V';
    if (ch === 'D' || ch === 'N') return 'N';
    return 'D';
  };
  return Array.from(cleaned).slice(-5).map(mapChar);
}

function normalizeTeamKey(name: string): string {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(fc|cf|afc|sc|ac|as|ss|ssc|cd|ud|rc|rcd|ec|cr|fk|sk|sv)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function teamsRoughlyMatch(a: string, b: string): boolean {
  const na = normalizeTeamKey(a);
  const nb = normalizeTeamKey(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

function resolveH2HWinner(
  homeName: string,
  awayName: string,
  homeScore: number,
  awayScore: number,
  matchTeam1: string,
  matchTeam2: string
): { winner: 'T1' | 'T2' | 'DRAW'; winnerName: string } {
  if (homeScore === awayScore) {
    return { winner: 'DRAW', winnerName: 'Match nul' };
  }
  const winnerTeamName = homeScore > awayScore ? homeName : awayName;
  if (teamsRoughlyMatch(winnerTeamName, matchTeam1)) {
    return { winner: 'T1', winnerName: winnerTeamName };
  }
  if (teamsRoughlyMatch(winnerTeamName, matchTeam2)) {
    return { winner: 'T2', winnerName: winnerTeamName };
  }
  // Fallback comparing home/away against team1/team2
  const isHomeT1 = teamsRoughlyMatch(homeName, matchTeam1) || teamsRoughlyMatch(awayName, matchTeam2);
  if (isHomeT1) {
    return { winner: homeScore > awayScore ? 'T1' : 'T2', winnerName: winnerTeamName };
  }
  const isHomeT2 = teamsRoughlyMatch(homeName, matchTeam2) || teamsRoughlyMatch(awayName, matchTeam1);
  if (isHomeT2) {
    return { winner: homeScore > awayScore ? 'T2' : 'T1', winnerName: winnerTeamName };
  }
  return { winner: homeScore > awayScore ? 'T1' : 'T2', winnerName: winnerTeamName };
}

async function fetchRealDossierFromEspn(
  espnId: string,
  team1: string,
  team2: string,
  match: MatchData
): Promise<MatchAiRealDossier> {
  const dossier: MatchAiRealDossier = {
    venue: match.stats?.venue || null,
    attendance: null,
    team1Standing: null,
    team2Standing: null,
    team1StatsSummary: null,
    team2StatsSummary: null,
    formT1: null,
    formT2: null,
    injuriesT1: null,
    injuriesT2: null,
    headToHead: [],
    dataSourcesUsed: ['Flux ESPN Matchs Réels'],
  };

  try {
    const res = await fetch(
      `https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary?event=${espnId}`,
      {
        signal: AbortSignal.timeout(2000),
        headers: { 'User-Agent': 'DENJXZ12BET/1.0' },
      }
    );
    if (!res.ok) return dossier;
    const summary: any = await res.json();
    dossier.dataSourcesUsed.push('ESPN Match Summary API');

    // 1. Stade & affluence réels
    const venueObj = summary?.gameInfo?.venue;
    if (venueObj?.fullName) {
      const city = venueObj?.address?.city ? `, ${venueObj.address.city}` : '';
      const country = venueObj?.address?.country ? ` (${venueObj.address.country})` : '';
      dossier.venue = `${venueObj.fullName}${city}${country}`;
    }
    if (typeof summary?.gameInfo?.attendance === 'number' && summary.gameInfo.attendance > 0) {
      dossier.attendance = summary.gameInfo.attendance;
    }

    // 2. Forme & bilan compétition réels depuis header competitors
    const comp = summary?.header?.competitions?.[0];
    const competitors: any[] = Array.isArray(comp?.competitors) ? comp.competitors : [];
    const homeComp = competitors.find((c) => c?.homeAway === 'home') || competitors[0];
    const awayComp = competitors.find((c) => c?.homeAway === 'away') || competitors[1];
    const homeTeamId = String(homeComp?.team?.id || homeComp?.id || '');
    const awayTeamId = String(awayComp?.team?.id || awayComp?.id || '');

    if (homeComp?.form) dossier.formT1 = normalizeFormString(homeComp.form);
    if (awayComp?.form) dossier.formT2 = normalizeFormString(awayComp.form);

    const extractRecordText = (c: any): string | null => {
      const rec = Array.isArray(c?.record) ? c.record[0] : null;
      if (rec?.summary) return `Bilan saison : ${rec.summary}`;
      return null;
    };
    dossier.team1StatsSummary = extractRecordText(homeComp);
    dossier.team2StatsSummary = extractRecordText(awayComp);

    // 3. Classement / statistiques saison depuis standings si fourni
    const standingsGroups = Array.isArray(summary?.standings?.groups)
      ? summary.standings.groups
      : [];
    for (const grp of standingsGroups) {
      const entries = Array.isArray(grp?.standings?.entries) ? grp.standings.entries : [];
      for (const entry of entries) {
        const entryTeamId = String(entry?.team?.id || '');
        const entryName = String(entry?.team?.displayName || entry?.team?.name || '').toLowerCase();
        const stats: any[] = Array.isArray(entry?.stats) ? entry.stats : [];
        const getS = (name: string) => {
          const found = stats.find((s) => s?.name === name || s?.abbreviation === name);
          return found?.displayValue ?? found?.value;
        };
        const rank = getS('rank');
        const pts = getS('points');
        const gf = getS('pointsFor');
        const ga = getS('pointsAgainst');
        const gp = getS('gamesPlayed');
        const parts: string[] = [];
        if (rank !== undefined) parts.push(`${rank}e place`);
        if (pts !== undefined) parts.push(`${pts} pts`);
        if (gp !== undefined) parts.push(`${gp} MJ`);
        if (gf !== undefined && ga !== undefined) parts.push(`${gf} BP / ${ga} BC`);
        const summaryLine = parts.length > 0 ? parts.join(' · ') : null;

        if (summaryLine) {
          if ((homeTeamId && entryTeamId === homeTeamId) || entryName.includes(team1.toLowerCase())) {
            dossier.team1Standing = summaryLine;
          } else if ((awayTeamId && entryTeamId === awayTeamId) || entryName.includes(team2.toLowerCase())) {
            dossier.team2Standing = summaryLine;
          }
        }
      }
    }

    // 4. Absences & blessures officielles ESPN (uniquement si présentes dans l'API)
    const rawInjuries = Array.isArray(summary?.injuries) ? summary.injuries : [];
    const parsedT1: MatchAiTeamInjury[] = [];
    const parsedT2: MatchAiTeamInjury[] = [];

    for (const teamInj of rawInjuries) {
      const tId = String(teamInj?.team?.id || '');
      const tName = String(teamInj?.team?.displayName || teamInj?.team?.name || '').toLowerCase();
      const isHome =
        (homeTeamId && tId === homeTeamId) ||
        tName.includes(team1.toLowerCase()) ||
        team1.toLowerCase().includes(tName);
      const isAway =
        (awayTeamId && tId === awayTeamId) ||
        tName.includes(team2.toLowerCase()) ||
        team2.toLowerCase().includes(tName);

      const items = Array.isArray(teamInj?.injuries) ? teamInj.injuries : [];
      for (const inj of items) {
        const playerName = String(inj?.athlete?.displayName || inj?.athlete?.shortName || '').trim();
        if (!playerName) continue;
        const item: MatchAiTeamInjury = {
          playerName,
          position: inj?.athlete?.position?.abbreviation || undefined,
          status: String(inj?.status || inj?.type?.description || 'Indisponible').trim(),
          reason: String(inj?.details?.type || inj?.shortComment || '').trim() || undefined,
        };
        if (isHome) parsedT1.push(item);
        else if (isAway) parsedT2.push(item);
      }
    }
    if (parsedT1.length > 0) dossier.injuriesT1 = parsedT1;
    if (parsedT2.length > 0) dossier.injuriesT2 = parsedT2;

    // 5. Confrontations directes réelles (headToHeadGames)
    const h2hGroups = Array.isArray(summary?.headToHeadGames) ? summary.headToHeadGames : [];
    const h2hEvents: any[] = [];
    for (const g of h2hGroups) {
      if (Array.isArray(g?.events)) h2hEvents.push(...g.events);
    }
    const parsedH2H: HeadToHeadMatch[] = [];
    for (const ev of h2hEvents.slice(0, 6)) {
      const home = ev?.homeTeam?.team?.displayName || ev?.homeTeam?.name || team1;
      const away = ev?.awayTeam?.team?.displayName || ev?.awayTeam?.name || team2;
      const hScore = Number(ev?.homeTeamScore ?? ev?.homeScore);
      const aScore = Number(ev?.awayTeamScore ?? ev?.awayScore);
      if (!Number.isFinite(hScore) || !Number.isFinite(aScore)) continue;
      const { winner, winnerName } = resolveH2HWinner(
        String(home),
        String(away),
        hScore,
        aScore,
        team1,
        team2
      );
      parsedH2H.push({
        date: ev?.gameDate ? String(ev.gameDate).split('T')[0] : 'Date officielle',
        competition: String(ev?.leagueName || match.league),
        homeTeam: String(home),
        awayTeam: String(away),
        homeScore: hScore,
        awayScore: aScore,
        winner,
        winnerName,
        scoreFormatted: `${hScore} - ${aScore}`,
      });
    }
    if (parsedH2H.length > 0) dossier.headToHead = parsedH2H;

    // 6. Stats match en cours / terminé si boxscore disponible
    const boxTeams = Array.isArray(summary?.boxscore?.teams) ? summary.boxscore.teams : [];
    if (boxTeams.length >= 2) {
      const extractBox = (bt: any) => {
        const statsArr = Array.isArray(bt?.statistics) ? bt.statistics : [];
        const pick = (n: string, lbl: string) => {
          const found = statsArr.find((s: any) => s?.name === n);
          return found?.displayValue ? `${lbl}: ${found.displayValue}` : null;
        };
        const items = [
          pick('possessionPct', 'Possession'),
          pick('totalShots', 'Tirs'),
          pick('shotsOnTarget', 'Cadrés'),
          pick('wonCorners', 'Corners'),
        ].filter(Boolean);
        return items.length > 0 ? items.join(' · ') : null;
      };
      const b1 = boxTeams.find((t: any) => t?.homeAway === 'home') || boxTeams[0];
      const b2 = boxTeams.find((t: any) => t?.homeAway === 'away') || boxTeams[1];
      const sum1 = extractBox(b1);
      const sum2 = extractBox(b2);
      if (sum1) dossier.team1StatsSummary = [dossier.team1StatsSummary, sum1].filter(Boolean).join(' | ');
      if (sum2) dossier.team2StatsSummary = [dossier.team2StatsSummary, sum2].filter(Boolean).join(' | ');
    }
  } catch {
    // Garder les champs indisponibles à null sans rien inventer
  }

  return dossier;
}

async function fetchRealDossierFromFootballData(
  fdId: string,
  match: MatchData,
  fdApiKey: string
): Promise<MatchAiRealDossier> {
  const dossier: MatchAiRealDossier = {
    venue: match.stats?.venue || null,
    attendance: null,
    team1Standing: null,
    team2Standing: null,
    team1StatsSummary: null,
    team2StatsSummary: null,
    formT1: null,
    formT2: null,
    injuriesT1: null,
    injuriesT2: null,
    headToHead: [],
    dataSourcesUsed: ['Flux Football-Data.org v4'],
  };

  if (!fdApiKey) return dossier;
  const headers = {
    'X-Auth-Token': fdApiKey,
    'User-Agent': 'DENJXZ12BET/1.0',
  };

  try {
    const [detailRes, h2hRes] = await Promise.allSettled([
      fetch(`https://api.football-data.org/v4/matches/${fdId}`, {
        signal: AbortSignal.timeout(1800),
        headers,
      }),
      fetch(`https://api.football-data.org/v4/matches/${fdId}/head2head?limit=6`, {
        signal: AbortSignal.timeout(1800),
        headers,
      }),
    ]);

    let homeTeamId: number | null = null;
    let awayTeamId: number | null = null;

    if (detailRes.status === 'fulfilled' && detailRes.value.ok) {
      const mData: any = await detailRes.value.json();
      dossier.dataSourcesUsed.push('Football-Data Match Details');
      if (mData?.venue) dossier.venue = String(mData.venue);
      if (typeof mData?.attendance === 'number' && mData.attendance > 0) {
        dossier.attendance = mData.attendance;
      }
      if (typeof mData?.homeTeam?.id === 'number') homeTeamId = mData.homeTeam.id;
      if (typeof mData?.awayTeam?.id === 'number') awayTeamId = mData.awayTeam.id;
      if (mData?.matchday) {
        dossier.team1Standing = `Journée ${mData.matchday} · ${match.league}`;
        dossier.team2Standing = `Journée ${mData.matchday} · ${match.league}`;
      }
    }

    if (h2hRes.status === 'fulfilled' && h2hRes.value.ok) {
      const hData: any = await h2hRes.value.json();
      dossier.dataSourcesUsed.push('Football-Data H2H');
      const rawMatches = Array.isArray(hData?.matches) ? hData.matches : [];
      const parsed: HeadToHeadMatch[] = [];
      for (const hm of rawMatches) {
        if (hm?.status !== 'FINISHED') continue;
        const hScore = hm?.score?.fullTime?.home;
        const aScore = hm?.score?.fullTime?.away;
        if (typeof hScore !== 'number' || typeof aScore !== 'number') continue;
        const hName = String(hm?.homeTeam?.shortName || hm?.homeTeam?.name || match.team1);
        const aName = String(hm?.awayTeam?.shortName || hm?.awayTeam?.name || match.team2);
        const { winner, winnerName } = resolveH2HWinner(
          hName,
          aName,
          hScore,
          aScore,
          match.team1,
          match.team2
        );
        parsed.push({
          date: hm?.utcDate ? String(hm.utcDate).split('T')[0] : 'Date officielle',
          competition: String(hm?.competition?.name || match.league),
          homeTeam: hName,
          awayTeam: aName,
          homeScore: hScore,
          awayScore: aScore,
          winner,
          winnerName,
          scoreFormatted: `${hScore} - ${aScore}`,
        });
      }
      if (parsed.length > 0) dossier.headToHead = parsed;
    }

    // Forme récente réelle des deux équipes (5 à 10 derniers matchs terminés officiels)
    const fetchTeamRecent = async (teamId: number | null) => {
      if (!teamId) return null;
      try {
        const res = await fetch(
          `https://api.football-data.org/v4/teams/${teamId}/matches?status=FINISHED&limit=10`,
          { signal: AbortSignal.timeout(2200), headers }
        );
        if (!res.ok) return null;
        const json: any = await res.json();
        const list = Array.isArray(json?.matches) ? json.matches : [];
        if (list.length === 0) return null;
        const formArr: string[] = [];
        let gf = 0;
        let ga = 0;
        let homeMatches = 0;
        let homeGf = 0;
        let homeGa = 0;
        let awayMatches = 0;
        let awayGf = 0;
        let awayGa = 0;
        let over25Count = 0;
        let bttsCount = 0;
        for (const item of list.slice(-10)) {
          const hs = item?.score?.fullTime?.home;
          const as = item?.score?.fullTime?.away;
          if (typeof hs !== 'number' || typeof as !== 'number') continue;
          const isHome = item?.homeTeam?.id === teamId;
          const myGoals = isHome ? hs : as;
          const oppGoals = isHome ? as : hs;
          gf += myGoals;
          ga += oppGoals;
          if (isHome) {
            homeMatches += 1;
            homeGf += myGoals;
            homeGa += oppGoals;
          } else {
            awayMatches += 1;
            awayGf += myGoals;
            awayGa += oppGoals;
          }
          if (hs + as >= 3) over25Count += 1;
          if (hs > 0 && as > 0) bttsCount += 1;
          formArr.push(myGoals > oppGoals ? 'V' : myGoals === oppGoals ? 'N' : 'D');
        }
        if (formArr.length === 0) return null;
        const n = formArr.length;
        const splitParts: string[] = [
          `Sur ${n} derniers matchs officiels : ${gf} BP / ${ga} BC (${(gf / n).toFixed(2)} BP/m, ${(ga / n).toFixed(2)} BC/m)`,
        ];
        if (homeMatches > 0) splitParts.push(`Dom (${homeMatches}m) : ${homeGf} BP / ${homeGa} BC`);
        if (awayMatches > 0) splitParts.push(`Ext (${awayMatches}m) : ${awayGf} BP / ${awayGa} BC`);
        splitParts.push(`Tendances réelles : ${over25Count}/${n} +2.5 buts · ${bttsCount}/${n} BTTS`);
        return {
          form: formArr.slice(-5),
          statsText: splitParts.join(' · '),
        };
      } catch {
        return null;
      }
    };

    const [t1Recent, t2Recent] = await Promise.all([
      fetchTeamRecent(homeTeamId),
      fetchTeamRecent(awayTeamId),
    ]);

    if (t1Recent) {
      dossier.formT1 = t1Recent.form;
      dossier.team1StatsSummary = t1Recent.statsText;
    }
    if (t2Recent) {
      dossier.formT2 = t2Recent.form;
      dossier.team2StatsSummary = t2Recent.statsText;
    }
  } catch {
    // Aucune fabrication en cas d'erreur API
  }

  return dossier;
}

function computeCoherentMetrics(match: MatchData, dossier?: MatchAiRealDossier) {
  const hasRealOdds = Boolean(
    match.odds?.v1 &&
      match.odds?.vx &&
      match.odds?.v2 &&
      match.odds.v1 > 1.01 &&
      match.odds.vx > 1.01 &&
      match.odds.v2 > 1.01
  );

  const realFieldsCount = [
    dossier?.venue,
    dossier?.formT1 && dossier.formT1.length >= 3 ? 'form1' : null,
    dossier?.formT2 && dossier.formT2.length >= 3 ? 'form2' : null,
    dossier?.team1StatsSummary,
    dossier?.team2StatsSummary,
    dossier?.headToHead?.length ? 'h2h' : null,
    dossier?.injuriesT1 || dossier?.injuriesT2 ? 'inj' : null,
  ].filter(Boolean).length;

  const hasEnoughStatsWithoutOdds = Boolean(
    (dossier?.formT1 && dossier.formT1.length >= 3) ||
      (dossier?.formT2 && dossier.formT2.length >= 3) ||
      (dossier?.headToHead && dossier.headToHead.length > 0)
  );

  // Ne JAMAIS fabriquer de fausses cotes ni de pronostics si aucune donnée réelle fiable n'est disponible
  const insufficientData = !hasRealOdds && (!hasEnoughStatsWithoutOdds || realFieldsCount < 2);

  if (insufficientData) {
    return {
      hasRealOdds: false,
      insufficientData: true,
      probHome: 0,
      probDraw: 0,
      probAway: 0,
      xGT1: null as number | null,
      xGT2: null as number | null,
      over25Prob: 0,
      under25Prob: 0,
      bttsYesProb: 0,
      bttsNoProb: 0,
      probableScore: 'N/D',
      topExactScores: [],
      recommendedBet: 'Analyse insuffisante',
      safeAlternative: 'Données insuffisantes',
      prediction1: {
        label: 'Analyse insuffisante',
        probabilityPercent: 0,
        odd: null as number | null,
        type: 'Données insuffisantes',
      },
      prediction2: {
        label: 'Données insuffisantes',
        probabilityPercent: 0,
        odd: null as number | null,
        type: 'Données insuffisantes',
      },
      confidencePercent: 0,
      uncertaintyPercent: 100,
      dataCompletenessLabel: 'Analyse insuffisante — statistiques et cotes réelles indisponibles',
      halfTimeMarkets: undefined,
      marketComparisons: [],
      diversityNote: 'Analyse insuffisante : aucune donnée vérifiable ne permet de comparer les marchés.',
    };
  }

  const v1 = hasRealOdds && match.odds?.v1 ? match.odds.v1 : 0;
  const vx = hasRealOdds && match.odds?.vx ? match.odds.vx : 0;
  const v2 = hasRealOdds && match.odds?.v2 ? match.odds.v2 : 0;
  const overTotal = match.odds?.overTotal || 2.5;

  const hasRealCorners = Boolean(
    match.stats?.last5CornersT1 &&
      match.stats.last5CornersT1.length >= 5 &&
      match.stats?.last5CornersT2 &&
      match.stats.last5CornersT2.length >= 5
  );

  const math = computeDENJXZ12BetPrediction(
    match.team1,
    match.team2,
    v1,
    vx,
    v2,
    overTotal,
    hasRealCorners ? match.stats?.last5CornersT1 : undefined,
    hasRealCorners ? match.stats?.last5CornersT2 : undefined,
    {
      league: match.league,
      last5ResultsT1: dossier?.formT1 || undefined,
      last5ResultsT2: dossier?.formT2 || undefined,
      headToHead: dossier?.headToHead.length ? dossier.headToHead : undefined,
      hasRealOdds,
      hasRealCorners,
      hasRealForm: Boolean(dossier?.formT1?.length || dossier?.formT2?.length),
      hasRealH2H: Boolean(dossier?.headToHead?.length),
      hasRealInjuries: Boolean(dossier?.injuriesT1?.length || dossier?.injuriesT2?.length),
    }
  );

  if (math.insufficientData) {
    return {
      hasRealOdds,
      insufficientData: true,
      probHome: 0,
      probDraw: 0,
      probAway: 0,
      xGT1: null as number | null,
      xGT2: null as number | null,
      over25Prob: 0,
      under25Prob: 0,
      bttsYesProb: 0,
      bttsNoProb: 0,
      probableScore: 'N/D',
      topExactScores: [],
      recommendedBet: 'Données insuffisantes',
      safeAlternative: 'Données insuffisantes',
      prediction1: {
        label: 'Données insuffisantes',
        probabilityPercent: 0,
        odd: null as number | null,
        type: 'Données insuffisantes',
      },
      prediction2: {
        label: 'Données insuffisantes',
        probabilityPercent: 0,
        odd: null as number | null,
        type: 'Données insuffisantes',
      },
      confidencePercent: 0,
      uncertaintyPercent: 100,
      dataCompletenessLabel: 'Données insuffisantes — aucune probabilité fabriquée',
      halfTimeMarkets: undefined,
      marketComparisons: [],
      diversityNote: 'Données insuffisantes : aucun marché sélectionné.',
    };
  }

  // Exactitude stricte : les probabilités affichées dans les pronostics correspondent exactement aux stats détaillées !
  const p1 = math.realFairProb1;
  const px = math.realFairProbX;
  const p2 = math.realFairProb2;
  const primaryProbExact = Math.round(math.confidencePercent);
  const secondaryProbExact = Math.round(math.secondaryBet?.confidence || math.safetyConfidence);
  const uncertaintyPercent = Math.max(1, 100 - primaryProbExact);

  const dataCompletenessLabel =
    realFieldsCount >= 5
      ? 'Couverture statistique élevée (sources officielles)'
      : realFieldsCount >= 2
      ? 'Couverture partielle (certaines données indisponibles)'
      : 'Couverture limitée (principalement cotes de marché)';

  return {
    hasRealOdds,
    insufficientData: false,
    probHome: p1,
    probDraw: px,
    probAway: p2,
    xGT1: math.lambda1,
    xGT2: math.lambda2,
    over25Prob: math.overUnder.over25Prob,
    under25Prob: math.overUnder.under25Prob,
    bttsYesProb: math.btts.yesProb,
    bttsNoProb: math.btts.noProb,
    probableScore: (math.topExactScore?.score || 'N/D').replace(/\s*-\s*/g, ' - '),
    topExactScores: math.probableScores.slice(0, 3),
    recommendedBet: math.recommendedBet,
    safeAlternative: math.safetyBet,
    prediction1: {
      label: math.recommendedBet,
      probabilityPercent: primaryProbExact,
      odd: hasRealOdds ? Number(math.primaryBetOdd.toFixed(2)) : null,
      type: 'Pronostic principal (meilleur marché)',
    },
    prediction2: {
      label: math.secondaryBet?.label || math.safetyBet,
      probabilityPercent: secondaryProbExact,
      odd: hasRealOdds ? Number((math.secondaryBet?.odd || math.safetyOdd).toFixed(2)) : null,
      type: 'Alternative issue d’un autre marché',
    },
    confidencePercent: primaryProbExact,
    uncertaintyPercent,
    dataCompletenessLabel,
    halfTimeMarkets: math.halfTimeMarkets,
    marketComparisons: (math.marketComparisons || []).map((c) => ({
      family: c.family,
      label: c.label,
      probabilityPercent: c.probabilityPercent,
      fairOdd: c.fairOdd,
      marketOdd: c.marketOdd,
      expectedValue: c.expectedValue,
      isEstimated: c.isEstimated,
      rationale: c.rationale,
    })),
    diversityNote: math.diversityNote,
  };
}

export function buildMatchAiCardSummaries(matches: MatchData[]): MatchAiCardSummary[] {
  return matches.map((match) => {
    const cached = analysisCache.get(match.id)?.data;
    const cachedDossier = cached?.realDossier || realDossierCache.get(match.id)?.dossier;
    const metrics = cached?.metrics || computeCoherentMetrics(match, cachedDossier);

    const h2hList = cachedDossier?.headToHead || [];
    const h2hSummaryText =
      h2hList.length > 0
        ? `${h2hList.length} confrontation${h2hList.length > 1 ? 's' : ''} récente${h2hList.length > 1 ? 's' : ''} (${h2hList[0].scoreFormatted})`
        : 'Donnée indisponible';

    return {
      matchId: match.id,
      team1: match.team1,
      team2: match.team2,
      team1Logo: match.team1Logo,
      team2Logo: match.team2Logo,
      league: match.league,
      startDate: match.startDate,
      startTime: match.startTime,
      status: match.status,
      liveScore:
        match.score && (match.status === 'LIVE' || match.status === 'FINISHED')
          ? `${match.score.t1} - ${match.score.t2}`
          : null,
      probableScore: metrics.probableScore,
      formT1: cachedDossier?.formT1 ?? null,
      formT2: cachedDossier?.formT2 ?? null,
      h2hCount: h2hList.length,
      h2hSummaryText,
      xGT1: metrics.xGT1,
      xGT2: metrics.xGT2,
      probHome: metrics.probHome,
      probDraw: metrics.probDraw,
      probAway: metrics.probAway,
      recommendedBet: metrics.recommendedBet,
      confidencePercent: metrics.confidencePercent,
      hasRealOdds: cached
        ? cached.odds.hasRealOdds
        : Boolean(
            match.odds?.v1 &&
              match.odds?.vx &&
              match.odds?.v2 &&
              match.odds.v1 > 1.01 &&
              match.odds.v2 > 1.01
          ),
      isBigClubMatch: Boolean(match.isBigClubMatch),
      bigClubNames: Array.isArray(match.bigClubNames) ? match.bigClubNames : [],
      selectionReason: match.selectionReason,
      selectionRank: match.selectionRank,
    };
  });
}



export async function getMatchRealDossierQuick(
  match: MatchData,
  footballDataApiKey: string = ''
): Promise<MatchAiRealDossier> {
  const cachedEntry = realDossierCache.get(match.id);
  if (cachedEntry && Date.now() - cachedEntry.cachedAt < 15 * 60 * 1000) {
    return cachedEntry.dossier;
  }

  const fallback: MatchAiRealDossier = {
    venue: match.stats?.venue || null,
    attendance: null,
    team1Standing: null,
    team2Standing: null,
    team1StatsSummary: null,
    team2StatsSummary: null,
    formT1: match.stats?.last5ResultsT1 || null,
    formT2: match.stats?.last5ResultsT2 || null,
    injuriesT1: null,
    injuriesT2: null,
    headToHead: Array.isArray(match.headToHead)
      ? match.headToHead
      : Array.isArray(match.stats?.headToHead)
      ? match.stats!.headToHead
      : [],
    dataSourcesUsed: [match.source || 'Flux officiel DENJXZ12 BET'],
  };

  try {
    let dossier = fallback;
    if (match.id.startsWith('espn-')) {
      const espnId = match.id.slice(5);
      dossier = await Promise.race([
        fetchRealDossierFromEspn(espnId, match.team1, match.team2, match),
        new Promise<MatchAiRealDossier>((resolve) => setTimeout(() => resolve(fallback), 2200)),
      ]);
    } else if (match.id.startsWith('fd-') && footballDataApiKey) {
      const fdId = match.id.slice(3);
      dossier = await Promise.race([
        fetchRealDossierFromFootballData(fdId, match, footballDataApiKey),
        new Promise<MatchAiRealDossier>((resolve) => setTimeout(() => resolve(fallback), 2400)),
      ]);
    }

    if (!dossier.formT1 && fallback.formT1) dossier.formT1 = fallback.formT1;
    if (!dossier.formT2 && fallback.formT2) dossier.formT2 = fallback.formT2;
    if ((!dossier.headToHead || dossier.headToHead.length === 0) && fallback.headToHead.length > 0) {
      dossier.headToHead = fallback.headToHead;
    }

    realDossierCache.set(match.id, { dossier, cachedAt: Date.now() });
    return dossier;
  } catch {
    return fallback;
  }
}

export async function analyzeMatchWithAi(
  match: MatchData,
  footballDataApiKey: string,
  forceRefresh = false
): Promise<MatchAiDetailedAnalysis> {
  const ttl = getCacheTtlMs(match.status);
  const existing = analysisCache.get(match.id);
  if (!forceRefresh && existing && Date.now() - existing.cachedAt < ttl) {
    return existing.data;
  }

  const cacheKey = `${match.id}:${forceRefresh ? 'force' : 'norm'}`;
  const pending = inFlightAnalyses.get(cacheKey);
  if (pending) return pending;

  const task = (async (): Promise<MatchAiDetailedAnalysis> => {
    const emptyDossier: MatchAiRealDossier = {
      venue: match.stats?.venue || null,
      attendance: null,
      team1Standing: null,
      team2Standing: null,
      team1StatsSummary: null,
      team2StatsSummary: null,
      formT1: null,
      formT2: null,
      injuriesT1: null,
      injuriesT2: null,
      headToHead: Array.isArray(match.headToHead) ? match.headToHead : [],
      dataSourcesUsed: [match.source || 'Flux officiel DENJXZ12 BET'],
    };

    let dossier: MatchAiRealDossier;
    const cachedDossierEntry = realDossierCache.get(match.id);
    if (!forceRefresh && cachedDossierEntry && Date.now() - cachedDossierEntry.cachedAt < 15 * 60 * 1000) {
      dossier = cachedDossierEntry.dossier;
    } else if (match.id.startsWith('espn-')) {
      const espnId = match.id.slice(5);
      dossier = await Promise.race([
        fetchRealDossierFromEspn(espnId, match.team1, match.team2, match),
        new Promise<MatchAiRealDossier>((resolve) => setTimeout(() => resolve(emptyDossier), 2200)),
      ]);
    } else if (match.id.startsWith('fd-')) {
      const fdId = match.id.slice(3);
      dossier = await Promise.race([
        fetchRealDossierFromFootballData(fdId, match, footballDataApiKey),
        new Promise<MatchAiRealDossier>((resolve) => setTimeout(() => resolve(emptyDossier), 2200)),
      ]);
    } else {
      dossier = emptyDossier;
    }

    realDossierCache.set(match.id, { dossier, cachedAt: Date.now() });
    const metrics = computeCoherentMetrics(match, dossier);

    const factualDossierForGemini = {
      match: {
        team1: match.team1,
        team2: match.team2,
        league: match.league,
        startDate: match.startDate,
        startTime: match.startTime,
        status: match.status,
        liveOrFinalScore: match.score ? `${match.score.t1} - ${match.score.t2}` : 'Non démarré',
      },
      odds: {
        v1: match.odds?.v1 ?? 'Donnée indisponible',
        vx: match.odds?.vx ?? 'Donnée indisponible',
        v2: match.odds?.v2 ?? 'Donnée indisponible',
        hasRealOdds: metrics.hasRealOdds,
      },
      computedCoherentProbabilities: {
        insufficientData: metrics.insufficientData,
        probHomePercent: metrics.probHome,
        probDrawPercent: metrics.probDraw,
        probAwayPercent: metrics.probAway,
        xGHome: metrics.xGT1,
        xGAway: metrics.xGT2,
        over25ProbPercent: metrics.over25Prob,
        under25ProbPercent: metrics.under25Prob,
        bttsYesProbPercent: metrics.bttsYesProb,
        bttsNoProbPercent: metrics.bttsNoProb,
        halfTimeMarkets: metrics.halfTimeMarkets || 'Donnée indisponible',
        probableScore: metrics.probableScore,
        topExactScores: metrics.topExactScores.map((s) => `${s.score} (${s.probPercent}%)`),
        marketComparisons: metrics.marketComparisons,
        diversityNote: metrics.diversityNote,
        prediction1: `${metrics.prediction1.label} (${metrics.prediction1.probabilityPercent}%)`,
        prediction2: `${metrics.prediction2.label} (${metrics.prediction2.probabilityPercent}%)`,
        confidencePercent: metrics.confidencePercent,
        uncertaintyPercent: metrics.uncertaintyPercent,
        dataCompletenessLabel: metrics.dataCompletenessLabel,
      },
      realOfficialData: {
        venue: dossier.venue || 'Donnée indisponible',
        attendance: dossier.attendance ?? 'Donnée indisponible',
        team1Standing: dossier.team1Standing || 'Donnée indisponible',
        team2Standing: dossier.team2Standing || 'Donnée indisponible',
        team1StatsSummary: dossier.team1StatsSummary || 'Donnée indisponible',
        team2StatsSummary: dossier.team2StatsSummary || 'Donnée indisponible',
        formT1: dossier.formT1 ? dossier.formT1.join('-') : 'Donnée indisponible',
        formT2: dossier.formT2 ? dossier.formT2.join('-') : 'Donnée indisponible',
        injuriesT1: dossier.injuriesT1
          ? dossier.injuriesT1.map((i) => `${i.playerName} (${i.status})`)
          : 'Donnée indisponible',
        injuriesT2: dossier.injuriesT2
          ? dossier.injuriesT2.map((i) => `${i.playerName} (${i.status})`)
          : 'Donnée indisponible',
        headToHead:
          dossier.headToHead.length > 0
            ? dossier.headToHead.map((h) => `${h.date}: ${h.homeTeam} ${h.scoreFormatted} ${h.awayTeam}`)
            : 'Donnée indisponible',
      },
    };

    let parsedSections: Record<string, any>;
    let finalModelLabel: string;

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        matchPresentation: { type: Type.STRING },
        teamFormAnalysis: { type: Type.STRING },
        offensiveDefensiveStats: { type: Type.STRING },
        headToHeadAnalysis: { type: Type.STRING },
        homeAdvantage: { type: Type.STRING },
        absencesAndInjuries: { type: Type.STRING },
        goalsAnalysis: { type: Type.STRING },
        tacticalAnalysis: { type: Type.STRING },
        aiPrediction: { type: Type.STRING },
        predictionsExplanation: { type: Type.STRING },
        probableScoreRationale: { type: Type.STRING },
        confidenceAndUncertainty: { type: Type.STRING },
      },
      required: [
        'matchPresentation',
        'teamFormAnalysis',
        'offensiveDefensiveStats',
        'headToHeadAnalysis',
        'homeAdvantage',
        'absencesAndInjuries',
        'goalsAnalysis',
        'tacticalAnalysis',
        'aiPrediction',
        'predictionsExplanation',
        'probableScoreRationale',
        'confidenceAndUncertainty',
      ],
    };

    try {
      const aiResult = await executeGeminiWithRetryAndFallback({
        operationName: `MatchAi:${match.id}`,
        models: [
          GEMINI_TEXT_MODELS.PRIMARY_ANALYSIS,
          GEMINI_TEXT_MODELS.FALLBACK_HYDROGEN,
        ],
        queueKind: 'text',
        maxAttemptsPerModel: 2,
        timeoutMs: 9500,
        buildRequest: (model) => ({
          contents: `Analyse ce match officiel en français à partir EXCLUSIVEMENT du JSON ci-dessous.\n${JSON.stringify(factualDossierForGemini)}`,
          config: {
            systemInstruction:
              "Tu es analyste football factuel et impartial. Rédige 1 à 2 phrases concises en français par rubrique à partir EXCLUSIVEMENT du JSON fourni. Règles strictes : (1) Ne privilégie JAMAIS automatiquement « Les deux équipes marquent » (BTTS) — explique pourquoi le marché sélectionné dans prediction1 et prediction2 surpasse objectivement les autres familles comparées (1X2, Double Chance, Over/Under, BTTS, Mi-Temps, Corners, Score exact) selon marketComparisons. (2) Reproduis EXACTEMENT les probabilités fournies dans computedCoherentProbabilities sans en modifier aucune ni en inventer. (3) Si un champ vaut 'Donnée indisponible', écris explicitement « Donnée indisponible ». (4) Si insufficientData vaut true, écris explicitement « Analyse insuffisante » / « Données insuffisantes » dans aiPrediction et predictionsExplanation sans fabriquer de pronostic.",
            thinkingConfig: { thinkingLevel: getThinkingLevelForModel(model) },
            responseMimeType: 'application/json',
            responseSchema,
          },
        }),
        parseResponse: (response) => {
          const rawText = (response.text || '').trim();
          if (!rawText) {
            throw new GeminiResilientError({
              message: "Réponse vide reçue du serveur d'analyse IA.",
              statusCode: 502,
              code: 'EMPTY_AI_RESPONSE',
              retryable: true,
            });
          }

          let parsed: Record<string, any>;
          try {
            parsed = JSON.parse(rawText);
          } catch {
            throw new GeminiResilientError({
              message: "Format de réponse IA invalide.",
              statusCode: 502,
              code: 'EMPTY_AI_RESPONSE',
              retryable: true,
            });
          }

          if (
            !String(parsed?.matchPresentation || '').trim() ||
            !String(parsed?.aiPrediction || '').trim() ||
            !String(parsed?.goalsAnalysis || '').trim()
          ) {
            throw new GeminiResilientError({
              message: "Analyse IA incomplète reçue du serveur.",
              statusCode: 502,
              code: 'EMPTY_AI_RESPONSE',
              retryable: true,
            });
          }

          return parsed;
        },
      });

      parsedSections = aiResult.data;
      finalModelLabel = aiResult.fallbackUsed
        ? `${aiResult.modelUsed} (secours)`
        : aiResult.modelUsed;
    } catch (err: any) {
      // Ne jamais inventer de pronostic ou d'explication IA si le modèle n'a pas répondu
      throw toMatchAiApiError(err);
    }

    const hasInjuriesData = Boolean(dossier.injuriesT1?.length || dossier.injuriesT2?.length);
    const absencesText = hasInjuriesData
      ? String(parsedSections.absencesAndInjuries || 'Donnée indisponible')
      : parsedSections.absencesAndInjuries &&
        String(parsedSections.absencesAndInjuries).toLowerCase().includes('donnée indisponible')
      ? String(parsedSections.absencesAndInjuries)
      : `Donnée indisponible — Aucune liste officielle d'absences ou de blessures n'est transmise pour ${match.team1} vs ${match.team2}.`;

    const result: MatchAiDetailedAnalysis = {
      matchId: match.id,
      team1: match.team1,
      team2: match.team2,
      team1Logo: match.team1Logo,
      team2Logo: match.team2Logo,
      league: match.league,
      startDate: match.startDate,
      startTime: match.startTime,
      status: match.status,
      liveScore:
        match.score && (match.status === 'LIVE' || match.status === 'FINISHED')
          ? `${match.score.t1} - ${match.score.t2}`
          : null,
      odds: {
        v1: metrics.hasRealOdds ? match.odds?.v1 ?? null : null,
        vx: metrics.hasRealOdds ? match.odds?.vx ?? null : null,
        v2: metrics.hasRealOdds ? match.odds?.v2 ?? null : null,
        hasRealOdds: metrics.hasRealOdds,
      },
      metrics: {
        probHome: metrics.probHome,
        probDraw: metrics.probDraw,
        probAway: metrics.probAway,
        xGT1: metrics.xGT1,
        xGT2: metrics.xGT2,
        over25Prob: metrics.over25Prob,
        under25Prob: metrics.under25Prob,
        bttsYesProb: metrics.bttsYesProb,
        bttsNoProb: metrics.bttsNoProb,
        probableScore: metrics.probableScore,
        topExactScores: metrics.topExactScores,
        recommendedBet: metrics.recommendedBet,
        safeAlternative: metrics.safeAlternative,
        prediction1: metrics.prediction1,
        prediction2: metrics.prediction2,
        confidencePercent: metrics.confidencePercent,
        uncertaintyPercent: metrics.uncertaintyPercent,
        dataCompletenessLabel: metrics.dataCompletenessLabel,
        insufficientData: metrics.insufficientData,
        halfTimeMarkets: metrics.halfTimeMarkets,
        marketComparisons: metrics.marketComparisons,
        diversityNote: metrics.diversityNote,
      },
      realDossier: dossier,
      sections: {
        matchPresentation: String(parsedSections.matchPresentation || 'Donnée indisponible'),
        teamFormAnalysis: String(parsedSections.teamFormAnalysis || 'Donnée indisponible'),
        offensiveDefensiveStats: String(parsedSections.offensiveDefensiveStats || 'Donnée indisponible'),
        headToHeadAnalysis: String(parsedSections.headToHeadAnalysis || 'Donnée indisponible'),
        homeAdvantage: String(parsedSections.homeAdvantage || 'Donnée indisponible'),
        absencesAndInjuries: absencesText,
        goalsAnalysis: String(parsedSections.goalsAnalysis || 'Donnée indisponible'),
        tacticalAnalysis: String(parsedSections.tacticalAnalysis || 'Donnée indisponible'),
        aiPrediction: String(parsedSections.aiPrediction || 'Donnée indisponible'),
        predictionsExplanation: String(
          parsedSections.predictionsExplanation || parsedSections.aiPrediction || 'Donnée indisponible'
        ),
        probableScoreRationale: String(parsedSections.probableScoreRationale || 'Donnée indisponible'),
        confidenceAndUncertainty: String(parsedSections.confidenceAndUncertainty || 'Donnée indisponible'),
      },
      generatedAt: new Date().toISOString(),
      modelUsed: finalModelLabel,
    };

    analysisCache.set(match.id, { data: result, cachedAt: Date.now() });
    return result;
  })();

  inFlightAnalyses.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlightAnalyses.delete(cacheKey);
  }
}
