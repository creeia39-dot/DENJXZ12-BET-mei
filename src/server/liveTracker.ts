import {
  FifaMatch,
  MatchData,
  MatchTrackerData,
  MatchTrackerVideo,
  PitchEventType,
  PitchMatchEvent,
  TrackerPlayerStat,
  TrackerTeamStats,
} from '../types';
import { fetchRealSegaMatchLiveDetail } from './segaManager';

interface TrackerSources {
  getRealMatches: () => Promise<{ matches: MatchData[]; error?: string }>;
  getFifaMatches?: () => Promise<{ allMatches: FifaMatch[] }>;
}

const trackerCache = new Map<string, { data: MatchTrackerData; fetchedAt: number }>();
const TRACKER_CACHE_MS = 3500;

function inferEventType(typeRaw: string, text: string, scoringPlay?: boolean): PitchEventType {
  const lower = `${typeRaw} ${text}`.toLowerCase();
  if (scoringPlay || lower.includes('goal!') || typeRaw.includes('goal')) return 'GOAL';
  if (lower.includes('yellow card') || lower.includes('red card') || typeRaw.includes('card')) return 'CARD';
  if (lower.includes('corner') || typeRaw.includes('corner')) return 'CORNER';
  if (
    lower.includes('attempt saved') ||
    lower.includes('shot') ||
    lower.includes('save') ||
    lower.includes('post') ||
    lower.includes('crossbar') ||
    lower.includes('missed')
  ) {
    return 'SHOT_ON_TARGET';
  }
  if (lower.includes('kickoff') || lower.includes('half begins') || lower.includes('match begins')) {
    return 'KICKOFF';
  }
  if (
    lower.includes('free kick') ||
    lower.includes('foul') ||
    lower.includes('offside') ||
    lower.includes('hand ball') ||
    lower.includes('penalty')
  ) {
    return 'ATTACK';
  }
  return 'INFO';
}

function resolveEspnTeamSide(
  teamObj: any,
  text: string,
  team1Name: string,
  team2Name: string,
  homeTeamId?: string
): 'HOME' | 'AWAY' | 'NEUTRAL' {
  if (teamObj?.id && homeTeamId) {
    return String(teamObj.id) === String(homeTeamId) ? 'HOME' : 'AWAY';
  }
  const dName = String(teamObj?.displayName || '').toLowerCase().trim();
  const t1Low = team1Name.toLowerCase().trim();
  const t2Low = team2Name.toLowerCase().trim();
  if (dName) {
    if (dName.includes(t1Low) || t1Low.includes(dName)) return 'HOME';
    if (dName.includes(t2Low) || t2Low.includes(dName)) return 'AWAY';
  }
  const txtLow = text.toLowerCase();
  if (txtLow.includes(`(${t1Low})`)) return 'HOME';
  if (txtLow.includes(`(${t2Low})`)) return 'AWAY';
  return 'NEUTRAL';
}

function mapEspnCommentaryToPitch(
  item: any,
  matchId: string,
  team1Name: string,
  team2Name: string,
  homeTeamId?: string
): PitchMatchEvent {
  const play = item?.play || {};
  const text = String(item?.text || play?.text || 'Action de jeu').trim();
  const typeRaw = String(play?.type?.type || play?.type?.text || '').toLowerCase();
  const clockDisplay = String(item?.time?.displayValue || play?.clock?.displayValue || '').trim();
  const parsedMin = parseInt(clockDisplay.replace(/[^0-9]/g, ''), 10);
  const clockSec = typeof item?.time?.value === 'number' ? item.time.value : play?.clock?.value;
  const minute = Number.isFinite(parsedMin)
    ? parsedMin
    : typeof clockSec === 'number'
    ? Math.max(0, Math.round(clockSec / 60))
    : 0;

  let team = resolveEspnTeamSide(play?.team, text, team1Name, team2Name, homeTeamId);

  // Déterminer l'équipe qui mène l'action si le texte indique "(Équipe) wins a free kick / attempt"
  const parenMatch = text.match(/\(([^)]+)\)/);
  if (parenMatch) {
    const mentioned = parenMatch[1].toLowerCase().trim();
    if (team1Name.toLowerCase().includes(mentioned) || mentioned.includes(team1Name.toLowerCase())) {
      team = 'HOME';
    } else if (team2Name.toLowerCase().includes(mentioned) || mentioned.includes(team2Name.toLowerCase())) {
      team = 'AWAY';
    }
  }

  const eventType = inferEventType(typeRaw, text, Boolean(play?.scoringPlay));

  const playerName =
    String(play?.participants?.[0]?.athlete?.displayName || '').trim() ||
    String(play?.team?.displayName || '').trim() ||
    'Action de match';

  // Coordonnées réelles ESPN (`fieldPositionX` / `fieldPositionY` 0..100)
  const rawX = typeof play?.fieldPositionX === 'number' ? play.fieldPositionX : undefined;
  const rawY = typeof play?.fieldPositionY === 'number' ? play.fieldPositionY : undefined;

  let posX = 50;
  let posY = 50;

  if (rawX !== undefined && rawY !== undefined && Number.isFinite(rawX) && Number.isFinite(rawY)) {
    // Dans le flux ESPN soccer, fieldPositionX mesure l'éloignement depuis le but adverse pour l'équipe associée au play
    const playTeamSide = resolveEspnTeamSide(play?.team, '', team1Name, team2Name, homeTeamId);
    const isAttackingHalf = text.toLowerCase().includes('attacking half');
    const isDefensiveHalf = text.toLowerCase().includes('defensive half');

    if (playTeamSide === 'HOME') {
      posX = Math.max(3, Math.min(97, 100 - rawX));
    } else if (playTeamSide === 'AWAY') {
      posX = Math.max(3, Math.min(97, rawX));
    } else if (isAttackingHalf && team === 'HOME') {
      posX = Math.max(52, Math.min(96, 100 - rawX));
    } else if (isDefensiveHalf && team === 'HOME') {
      posX = Math.max(4, Math.min(48, 100 - rawX));
    } else {
      posX = Math.max(3, Math.min(97, rawX));
    }
    posY = Math.max(5, Math.min(95, rawY));
  } else {
    const seed = Math.abs(
      Array.from(String(play?.id || text)).reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7)
    );
    if (eventType === 'GOAL') {
      posX = team === 'HOME' ? 94 : 6;
      posY = 44 + (seed % 12);
    } else if (eventType === 'SHOT_ON_TARGET') {
      posX = team === 'HOME' ? 86 : 14;
      posY = 34 + (seed % 32);
    } else if (eventType === 'CORNER') {
      posX = team === 'HOME' ? 97 : 3;
      posY = seed % 2 === 0 ? 6 : 94;
    } else if (team !== 'NEUTRAL') {
      posX = team === 'HOME' ? 66 : 34;
      posY = 20 + (seed % 60);
    }
  }

  return {
    id: String(play?.id ? `cm-${play.id}-${item?.sequence ?? 0}` : `cm-${item?.sequence ?? minute}-${text.slice(0, 12)}`),
    matchId,
    category: 'REAL_FOOTBALL',
    minute,
    clockLabel: clockDisplay || `${minute}'`,
    eventType,
    playerName,
    detail: text,
    team,
    posX: Number(posX.toFixed(1)),
    posY: Number(posY.toFixed(1)),
  };
}

function mapEspnKeyEventToPitch(
  ev: any,
  matchId: string,
  team1Name: string,
  team2Name: string,
  homeTeamId?: string
): PitchMatchEvent {
  const typeRaw = String(ev?.type?.type || ev?.type?.text || '').toLowerCase();
  const text = String(ev?.text || ev?.shortText || 'Action de jeu').trim();
  const clockDisplay = String(ev?.clock?.displayValue || '').trim();
  const parsedMin = parseInt(clockDisplay.replace(/[^0-9]/g, ''), 10);
  const minute = Number.isFinite(parsedMin)
    ? parsedMin
    : typeof ev?.clock?.value === 'number'
    ? Math.max(0, Math.round(ev.clock.value / 60))
    : 0;

  const team = resolveEspnTeamSide(ev?.team, text, team1Name, team2Name, homeTeamId);
  const eventType = inferEventType(typeRaw, text, Boolean(ev?.scoringPlay));

  const playerName =
    String(ev?.participants?.[0]?.athlete?.displayName || '').trim() ||
    String(ev?.team?.displayName || '').trim() ||
    'Arbitre / Jeu';

  const seed = Math.abs(
    Array.from(String(ev?.id || text)).reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7)
  );

  let posX = 50;
  let posY = 50;
  if (eventType === 'GOAL') {
    posX = team === 'HOME' ? 95 : 5;
    posY = 46 + (seed % 8);
  } else if (eventType === 'SHOT_ON_TARGET') {
    posX = team === 'HOME' ? 85 : 15;
    posY = 34 + (seed % 32);
  } else if (eventType === 'CORNER') {
    posX = team === 'HOME' ? 97 : 3;
    posY = seed % 2 === 0 ? 6 : 94;
  } else if (eventType === 'CARD') {
    posX = team === 'HOME' ? 42 + (seed % 16) : 58 - (seed % 16);
    posY = 20 + (seed % 60);
  } else if (team !== 'NEUTRAL') {
    posX = team === 'HOME' ? 68 : 32;
    posY = 20 + (seed % 60);
  }

  return {
    id: String(ev?.id || `ev-${minute}-${seed}`),
    matchId,
    category: 'REAL_FOOTBALL',
    minute,
    clockLabel: clockDisplay || `${minute}'`,
    eventType,
    playerName,
    detail: text,
    team,
    posX,
    posY,
  };
}

function parseTeamStatsFromEspnBoxscore(boxscore: any): TrackerTeamStats {
  const teams = Array.isArray(boxscore?.teams) ? boxscore.teams : [];
  if (teams.length < 2) return {};

  const t1Obj = teams.find((t: any) => t?.homeAway === 'home') || teams[0];
  const t2Obj = teams.find((t: any) => t?.homeAway === 'away') || teams[1];

  const getStat = (teamObj: any, statName: string): number | undefined => {
    const arr = Array.isArray(teamObj?.statistics) ? teamObj.statistics : [];
    const found = arr.find((s: any) => s?.name === statName);
    if (!found) return undefined;
    const val = parseFloat(String(found.displayValue ?? found.value ?? ''));
    return Number.isFinite(val) ? Math.round(val) : undefined;
  };

  return {
    possessionT1: getStat(t1Obj, 'possessionPct'),
    possessionT2: getStat(t2Obj, 'possessionPct'),
    shotsT1: getStat(t1Obj, 'totalShots'),
    shotsT2: getStat(t2Obj, 'totalShots'),
    shotsOnTargetT1: getStat(t1Obj, 'shotsOnTarget'),
    shotsOnTargetT2: getStat(t2Obj, 'shotsOnTarget'),
    cornersT1: getStat(t1Obj, 'wonCorners'),
    cornersT2: getStat(t2Obj, 'wonCorners'),
    foulsT1: getStat(t1Obj, 'foulsCommitted'),
    foulsT2: getStat(t2Obj, 'foulsCommitted'),
    yellowCardsT1: getStat(t1Obj, 'yellowCards'),
    yellowCardsT2: getStat(t2Obj, 'yellowCards'),
    savesT1: getStat(t1Obj, 'saves'),
    savesT2: getStat(t2Obj, 'saves'),
  };
}

function parsePlayersFromEspnRosters(rosters: any[]): TrackerPlayerStat[] {
  if (!Array.isArray(rosters) || rosters.length === 0) return [];
  const out: TrackerPlayerStat[] = [];

  for (const r of rosters) {
    const side: 'HOME' | 'AWAY' = r?.homeAway === 'away' ? 'AWAY' : 'HOME';
    const athletes = Array.isArray(r?.roster) ? r.roster : [];
    for (const p of athletes) {
      const statsArr = Array.isArray(p?.stats) ? p.stats : [];
      const getVal = (name: string) => {
        const s = statsArr.find((st: any) => st?.name === name);
        const v = Number(s?.value ?? s?.displayValue ?? 0);
        return Number.isFinite(v) ? v : 0;
      };
      const formPlace = parseInt(String(p?.formationPlace || ''), 10);
      out.push({
        id: String(p?.athlete?.id || `${side}-${p?.jersey || out.length}`),
        name: String(p?.athlete?.shortName || p?.athlete?.displayName || 'Joueur'),
        jersey: String(p?.jersey || '-'),
        position: String(p?.position?.abbreviation || p?.position?.displayName || '-'),
        team: side,
        starter: Boolean(p?.starter),
        formationPlace: Number.isFinite(formPlace) ? formPlace : undefined,
        goals: getVal('totalGoals'),
        assists: getVal('goalAssists'),
        shots: getVal('totalShots'),
        shotsOnTarget: getVal('shotsOnTarget'),
        yellowCards: getVal('yellowCards'),
        redCards: getVal('redCards'),
        saves: getVal('saves'),
      });
    }
  }
  return out;
}

function parseEspnBroadcasts(broadcasts: any[]): string[] {
  if (!Array.isArray(broadcasts)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const b of broadcasts) {
    const name = String(b?.media?.shortName || b?.media?.name || b?.media?.callLetters || '').trim();
    if (name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      out.push(name);
    }
  }
  return out;
}

function parseEspnVideos(videos: any[]): MatchTrackerVideo[] {
  if (!Array.isArray(videos)) return [];
  return videos
    .slice(0, 6)
    .map((v: any, idx: number) => ({
      id: String(v?.id || `vid-${idx}`),
      headline: String(v?.headline || v?.title || 'Résumé & temps forts'),
      thumbnail: typeof v?.thumbnail === 'string' ? v.thumbnail : undefined,
      videoUrl:
        v?.links?.source?.HD?.href ||
        v?.links?.source?.mezzanine?.href ||
        v?.links?.source?.mp4?.href ||
        v?.links?.source?.href ||
        undefined,
      webUrl: v?.links?.web?.href || undefined,
    }))
    .filter((v) => Boolean(v.videoUrl || v.webUrl));
}

function deriveBallPosition(
  status: 'LIVE' | 'UPCOMING' | 'FINISHED',
  events: PitchMatchEvent[],
  stats: TrackerTeamStats,
  team1: string,
  team2: string
): MatchTrackerData['ballPos'] {
  if (status === 'UPCOMING') {
    return {
      x: 50,
      y: 50,
      activeTeam: 'NEUTRAL',
      zoneLabel: 'Coup d’envoi au centre',
    };
  }

  // Construire la trajectoire réelle sur les dernières actions localisées
  const trajectory = events
    .slice(0, 8)
    .reverse()
    .map((e) => ({ x: e.posX, y: e.posY }));

  const latest = events[0];
  if (latest) {
    const sideLabel =
      latest.team === 'HOME' ? team1 : latest.team === 'AWAY' ? team2 : '';
    const actionLabel =
      latest.eventType === 'GOAL'
        ? `But ! ${sideLabel ? `(${sideLabel})` : ''}`
        : latest.eventType === 'SHOT_ON_TARGET'
        ? `Occasion / Tir ${sideLabel ? `(${sideLabel})` : ''}`
        : latest.eventType === 'CORNER'
        ? `Corner ${sideLabel ? `(${sideLabel})` : ''}`
        : latest.eventType === 'CARD'
        ? `Carton ${sideLabel ? `(${sideLabel})` : ''}`
        : sideLabel
        ? `Action ${sideLabel} · ${latest.clockLabel}`
        : `Jeu en direct · ${latest.clockLabel}`;

    return {
      x: latest.posX,
      y: latest.posY,
      activeTeam: latest.team,
      zoneLabel: actionLabel.trim(),
      trajectory,
    };
  }

  const p1 = stats.possessionT1 ?? 50;
  const p2 = stats.possessionT2 ?? 50;
  if (p1 >= p2 + 4) {
    return {
      x: 64,
      y: 48,
      activeTeam: 'HOME',
      zoneLabel: `Contrôle du jeu (${team1} ${p1}%)`,
    };
  }
  if (p2 >= p1 + 4) {
    return {
      x: 36,
      y: 52,
      activeTeam: 'AWAY',
      zoneLabel: `Contrôle du jeu (${team2} ${p2}%)`,
    };
  }

  return {
    x: 50,
    y: 50,
    activeTeam: 'NEUTRAL',
    zoneLabel: status === 'FINISHED' ? 'Match terminé' : 'Bataille au milieu de terrain',
  };
}

export async function buildLiveTrackerData(
  matchId: string,
  sources: TrackerSources
): Promise<MatchTrackerData | null> {
  const now = Date.now();
  const cached = trackerCache.get(matchId);
  if (cached && now - cached.fetchedAt < TRACKER_CACHE_MS) {
    return cached.data;
  }

  // 1. Cas SEGA Football
  if (matchId.startsWith('sega-')) {
    const segaMatch = await fetchRealSegaMatchLiveDetail(matchId);
    if (!segaMatch) return null;

    const findStat = (needle: string): { t1?: number; t2?: number } => {
      const found = (segaMatch.liveStats || []).find((s) =>
        s.label.toLowerCase().includes(needle)
      );
      if (!found) return {};
      const n1 = parseFloat(found.t1);
      const n2 = parseFloat(found.t2);
      return {
        t1: Number.isFinite(n1) ? Math.round(n1) : undefined,
        t2: Number.isFinite(n2) ? Math.round(n2) : undefined,
      };
    };

    const poss = findStat('poss');
    const shots = findStat('tir');
    const shotsOn = findStat('cadr');
    const corners = findStat('corner');
    const teamStats: TrackerTeamStats = {
      possessionT1: poss.t1,
      possessionT2: poss.t2,
      shotsT1: shots.t1,
      shotsT2: shots.t2,
      shotsOnTargetT1: shotsOn.t1,
      shotsOnTargetT2: shotsOn.t2,
      cornersT1: corners.t1,
      cornersT2: corners.t2,
    };

    const minute = Math.floor((segaMatch.elapsedSeconds ?? 0) / 60);
    const events: PitchMatchEvent[] = [];
    if (segaMatch.score && (segaMatch.score.t1 > 0 || segaMatch.score.t2 > 0)) {
      events.push({
        id: `sega-score-${segaMatch.id}-${segaMatch.score.t1}-${segaMatch.score.t2}`,
        matchId: segaMatch.id,
        category: 'SEGA_VIRTUAL',
        minute,
        clockLabel: segaMatch.clockLabel,
        eventType: 'ATTACK',
        playerName: `${segaMatch.team1} ${segaMatch.score.t1} - ${segaMatch.score.t2} ${segaMatch.team2}`,
        detail: `${segaMatch.periodLabel || 'Direct'} · Score actuel ${segaMatch.score.t1}-${segaMatch.score.t2}`,
        team:
          segaMatch.score.t1 > segaMatch.score.t2
            ? 'HOME'
            : segaMatch.score.t2 > segaMatch.score.t1
            ? 'AWAY'
            : 'NEUTRAL',
        posX:
          segaMatch.score.t1 > segaMatch.score.t2
            ? 72
            : segaMatch.score.t2 > segaMatch.score.t1
            ? 28
            : 50,
        posY: 50,
      });
    }

    const ballPos = deriveBallPosition(
      segaMatch.status,
      events,
      teamStats,
      segaMatch.team1,
      segaMatch.team2
    );

    const payload: MatchTrackerData = {
      matchId: segaMatch.id,
      category: 'SEGA_VIRTUAL',
      leagueName: segaMatch.leagueName,
      team1: segaMatch.team1,
      team2: segaMatch.team2,
      team1Logo: segaMatch.team1Img,
      team2Logo: segaMatch.team2Img,
      status: segaMatch.status,
      clockLabel: segaMatch.clockLabel,
      periodLabel: segaMatch.periodLabel || 'En direct',
      minute,
      score: {
        t1: segaMatch.score?.t1 ?? 0,
        t2: segaMatch.score?.t2 ?? 0,
        ht1: segaMatch.score?.ht1,
        ht2: segaMatch.score?.ht2,
      },
      ballPos,
      activeEvent: events[0] || null,
      events,
      teamStats,
      players: [],
      sourceLabel: segaMatch.sourceLabel,
      fetchedAt: new Date().toLocaleTimeString('fr-FR'),
    };
    trackerCache.set(matchId, { data: payload, fetchedAt: now });
    return payload;
  }

  // 2. Cas FIFA Virtuel
  if (matchId.startsWith('fifa-') && sources.getFifaMatches) {
    const fifaData = await sources.getFifaMatches();
    const fifaMatch = fifaData.allMatches.find((m) => m.id === matchId);
    if (fifaMatch) {
      const minute = parseInt(String(fifaMatch.elapsedTime || '').replace(/[^0-9]/g, ''), 10) || 0;
      const events: PitchMatchEvent[] = fifaMatch.score
        ? [
            {
              id: `fifa-${fifaMatch.id}-${fifaMatch.score.t1}-${fifaMatch.score.t2}`,
              matchId: fifaMatch.id,
              category: 'FIFA_VIRTUAL',
              minute,
              clockLabel: fifaMatch.elapsedTime || fifaMatch.startTime,
              eventType: 'ATTACK',
              playerName: `${fifaMatch.team1} vs ${fifaMatch.team2}`,
              detail: `Score en direct ${fifaMatch.score.t1} - ${fifaMatch.score.t2}`,
              team:
                fifaMatch.score.t1 > fifaMatch.score.t2
                  ? 'HOME'
                  : fifaMatch.score.t2 > fifaMatch.score.t1
                  ? 'AWAY'
                  : 'NEUTRAL',
              posX:
                fifaMatch.score.t1 > fifaMatch.score.t2
                  ? 70
                  : fifaMatch.score.t2 > fifaMatch.score.t1
                  ? 30
                  : 50,
              posY: 50,
            },
          ]
        : [];
      const payload: MatchTrackerData = {
        matchId: fifaMatch.id,
        category: 'FIFA_VIRTUAL',
        leagueName: fifaMatch.leagueName,
        team1: fifaMatch.team1,
        team2: fifaMatch.team2,
        team1Logo: fifaMatch.team1Logo,
        team2Logo: fifaMatch.team2Logo,
        status: fifaMatch.status,
        clockLabel: fifaMatch.elapsedTime || fifaMatch.startTime,
        periodLabel:
          fifaMatch.status === 'LIVE'
            ? 'En direct'
            : fifaMatch.status === 'FINISHED'
            ? 'Terminé'
            : 'À venir',
        minute,
        score: {
          t1: fifaMatch.score?.t1 ?? 0,
          t2: fifaMatch.score?.t2 ?? 0,
        },
        ballPos: deriveBallPosition(
          fifaMatch.status,
          events,
          {},
          fifaMatch.team1,
          fifaMatch.team2
        ),
        activeEvent: events[0] || null,
        events,
        teamStats: {},
        players: [],
        sourceLabel: 'Flux Officiel FIFA Virtuel',
        fetchedAt: new Date().toLocaleTimeString('fr-FR'),
      };
      trackerCache.set(matchId, { data: payload, fetchedAt: now });
      return payload;
    }
  }

  // 3. Cas Football Réel (ESPN Live Play-by-Play Commentary + Coordonnées + KeyEvents + Videos + Broadcasts)
  const { matches } = await sources.getRealMatches();
  const realMatch = matches.find((m) => m.id === matchId);
  const espnId = matchId.startsWith('espn-') ? matchId.slice(5) : undefined;

  let espnSummary: any = null;
  if (espnId && /^\d+$/.test(espnId)) {
    try {
      const res = await fetch(
        `https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary?event=${espnId}`,
        {
          signal: AbortSignal.timeout(4500),
          headers: { 'User-Agent': 'DENJXZ12BET/1.0' },
        }
      );
      if (res.ok) {
        espnSummary = await res.json();
      }
    } catch {
      // fallback gracieux vers MatchData
    }
  }

  if (!realMatch && !espnSummary) return null;

  const comp = espnSummary?.header?.competitions?.[0];
  const competitors = Array.isArray(comp?.competitors) ? comp.competitors : [];
  const homeComp = competitors.find((c: any) => c.homeAway === 'home') || competitors[0];
  const awayComp = competitors.find((c: any) => c.homeAway === 'away') || competitors[1];

  const team1 = realMatch?.team1 || String(homeComp?.team?.displayName || 'Équipe 1');
  const team2 = realMatch?.team2 || String(awayComp?.team?.displayName || 'Équipe 2');
  const team1Logo = realMatch?.team1Logo || homeComp?.team?.logo;
  const team2Logo = realMatch?.team2Logo || awayComp?.team?.logo;
  const homeTeamId = homeComp?.id || homeComp?.team?.id;

  const espnState = comp?.status?.type?.state;
  const status: 'LIVE' | 'UPCOMING' | 'FINISHED' =
    espnState === 'in'
      ? 'LIVE'
      : espnState === 'post'
      ? 'FINISHED'
      : realMatch?.status || 'UPCOMING';

  const clockLabel = String(
    comp?.status?.displayClock ||
      comp?.status?.type?.shortDetail ||
      realMatch?.score?.period ||
      realMatch?.startTime ||
      'Avant-match'
  );
  const periodLabel = String(
    comp?.status?.type?.detail ||
      (status === 'LIVE' ? 'En direct' : status === 'FINISHED' ? 'Terminé' : 'À venir')
  );
  const minute = parseInt(clockLabel.replace(/[^0-9]/g, ''), 10) || 0;

  const scoreT1 =
    homeComp?.score !== undefined && homeComp?.score !== ''
      ? Number(homeComp.score)
      : realMatch?.score?.t1 ?? 0;
  const scoreT2 =
    awayComp?.score !== undefined && awayComp?.score !== ''
      ? Number(awayComp.score)
      : realMatch?.score?.t2 ?? 0;

  // Source riche minute par minute ESPN (`commentary` avec fieldPositionX/Y réels + fallback `keyEvents`)
  const rawCommentary = Array.isArray(espnSummary?.commentary) ? espnSummary.commentary : [];
  const rawKeyEvents = Array.isArray(espnSummary?.keyEvents) ? espnSummary.keyEvents : [];

  const commentaryEvents: PitchMatchEvent[] = rawCommentary
    .map((item: any) => mapEspnCommentaryToPitch(item, matchId, team1, team2, homeTeamId))
    .reverse();

  const keyEvents: PitchMatchEvent[] = rawKeyEvents
    .map((ev: any) => mapEspnKeyEventToPitch(ev, matchId, team1, team2, homeTeamId))
    .reverse();

  // Fusion intelligente : privilégier `commentary` (qui contient les coordonnées X/Y réelles), complété par les événements clés uniques
  const seenTexts = new Set(commentaryEvents.map((e) => `${e.clockLabel}-${e.detail.toLowerCase()}`));
  const mergedEvents = [...commentaryEvents];
  for (const kev of keyEvents) {
    const k = `${kev.clockLabel}-${kev.detail.toLowerCase()}`;
    if (!seenTexts.has(k)) {
      mergedEvents.push(kev);
    }
  }
  mergedEvents.sort((a, b) => b.minute - a.minute);

  const teamStats = parseTeamStatsFromEspnBoxscore(espnSummary?.boxscore);
  const players = parsePlayersFromEspnRosters(espnSummary?.rosters);
  const broadcasts = parseEspnBroadcasts(espnSummary?.broadcasts);
  const videos = parseEspnVideos(espnSummary?.videos);
  const ballPos = deriveBallPosition(status, mergedEvents, teamStats, team1, team2);

  const payload: MatchTrackerData = {
    matchId,
    category: 'REAL_FOOTBALL',
    leagueName:
      realMatch?.league ||
      String(espnSummary?.header?.league?.name || 'Football Officiel'),
    team1,
    team2,
    team1Logo,
    team2Logo,
    status,
    clockLabel,
    periodLabel,
    minute,
    score: {
      t1: Number.isFinite(scoreT1) ? scoreT1 : 0,
      t2: Number.isFinite(scoreT2) ? scoreT2 : 0,
    },
    ballPos,
    activeEvent: mergedEvents[0] || null,
    events: mergedEvents,
    teamStats,
    players,
    broadcasts,
    videos,
    sourceLabel: espnSummary
      ? 'Flux Direct ESPN (Actions X/Y, Joueurs & Statistiques)'
      : realMatch?.source || 'Flux Officiel Football',
    fetchedAt: new Date().toLocaleTimeString('fr-FR'),
  };

  trackerCache.set(matchId, { data: payload, fetchedAt: now });
  return payload;
}
