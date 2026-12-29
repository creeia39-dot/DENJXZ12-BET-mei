import { getCanonicalTeamName, deduplicateMatchList } from './teamNormalizer';
import { MatchSelectionMeta } from '../types';

/**
 * Règle absolue DENJXZ12 BET : maximum 20 matchs dans la sélection finale.
 */
export const MAX_SELECTED_MATCHES = 20;

/**
 * Liste officielle prioritaire des 19 grands clubs européens définis par DENJXZ12 BET.
 * Les libellés correspondent exactement aux noms canoniques de teamNormalizer.ts.
 */
export const BIG_CLUBS_PRIORITY_LIST = [
  'Manchester United',
  'Manchester City',
  'Liverpool',
  'Arsenal',
  'Chelsea',
  'Real Madrid',
  'FC Barcelone',
  'Atlético Madrid',
  'Bayern Munich',
  'Borussia Dortmund',
  'Paris Saint-Germain',
  'Olympique de Marseille',
  'Juventus',
  'Inter Milan',
  'AC Milan',
  'Napoli',
  'Benfica',
  'FC Porto',
  'Ajax Amsterdam',
] as const;

const BIG_CLUBS_CANONICAL_SET = new Set<string>(BIG_CLUBS_PRIORITY_LIST);

const NON_SENIOR_OR_VIRTUAL_REGEX =
  /\b(u15|u16|u17|u18|u19|u20|u21|u22|u23|women|woman|feminin|feminine|femenino|frauen|ladies|girls|reserves?|castilla|jong|youth|academy|juvenil|sub\s*\d+|primavera|esports?|e-?sports?|cyber|fifa|fc\s*2[456]|virtual|virtuel|sega|simulated|penalty)\b/i;

const SECOND_TEAM_SUFFIX_REGEX =
  /\b(ii|iii|iv|b|c)\s*$/i;

const WOMEN_PAREN_REGEX =
  /\(\s*(w|f|fem|women|fém|féminin)\s*\)/i;

const EXCLUDED_SPECIAL_LEAGUE_REGEX =
  /[eé]quipe\s*vs\.?\s*joueur|joueur\s*vs\.?\s*[eé]quipe|joueur\s*vs\.?\s*joueur|team\s*vs\.?\s*player|player\s*vs\.?\s*team|player\s*vs\.?\s*player|\bvs\.?\s*joueur\b|\bvs\.?\s*player\b|\bduel(s)?\s+de\s+joueurs?\b|statistiques?\s+(des?\s+)?joueurs?|player\s+(stats?|specials?|props?|duels?)|paris\s+sp[eé]ciaux|special\s+bets?/i;

const EXCLUDED_SYNTHETIC_TEAM_REGEX =
  /^(home|away|total|sp[eé]cial|joueur|player|domicile|ext[eé]rieur|[aà]\s+domicile|[aà]\s+l['’]?ext[eé]rieur)\b|\(\s*(paris\s+sp[eé]ciaux|special\s+bets?|buts|goals|corners|cartons|cards|tirs|shots|fautes|fouls)\s*\)/i;

/**
 * Détecte et exclut les faux matchs de type "Équipe vs joueur", "Domicile (Paris spéciaux)"
 * ou autres marchés spéciaux non-matchs.
 */
export function isExcludedSpecialFixture(match: Pick<SelectableMatchLike, 'team1' | 'team2' | 'league'>): boolean {
  const league = String(match.league || '').trim();
  const team1 = String(match.team1 || '').trim();
  const team2 = String(match.team2 || '').trim();
  if (league && EXCLUDED_SPECIAL_LEAGUE_REGEX.test(league)) return true;
  if (EXCLUDED_SYNTHETIC_TEAM_REGEX.test(team1) || EXCLUDED_SYNTHETIC_TEAM_REGEX.test(team2)) return true;
  return false;
}

const NAMESAKE_FALSE_POSITIVES = [
  'arsenal tula',
  'arsenal sarandi',
  'arsenal kyiv',
  'arsenal kiev',
  'liverpool montevideo',
  'liverpool fc montevideo',
  'barcelona sc',
  'barcelona guayaquil',
  'barcelona de guayaquil',
  'porto velho',
  'porto b',
  'porto vitoria',
  'ajax cape town',
  'ajax tbilisi',
  'juventus sp',
  'juventus de managua',
  'chelsea b',
  'napoli united',
  'inter miami',
  'inter turku',
  'inter escaldes',
  'inter club',
  'inter zapresic',
  'milan futuro',
  'benfica castelo branco',
  'benfica macau',
  'benfica luanda',
];

function stripAccentsLower(str: string): string {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface SelectableMatchLike {
  id: string;
  team1: string;
  team2: string;
  league?: string;
  leagueCategory?: string;
  startDate?: string;
  startTime?: string;
  startTimestamp?: number;
  status?: string;
  score?: any;
  odds?: {
    v1?: number;
    vx?: number;
    v2?: number;
    [key: string]: any;
  };
  stats?: any;
  headToHead?: any[];
  team1Logo?: string;
  team2Logo?: string;
  prediction?: {
    confidence?: number;
    reliabilityScore?: number;
    [key: string]: any;
  };
  isBigClubMatch?: boolean;
  bigClubNames?: string[];
  selectionReason?: 'BIG_CLUB' | 'COMPLEMENT';
  selectionRank?: number;
}

/**
 * Retourne le nom canonique du grand club si l'équipe fait partie de la liste prioritaire,
 * en filtrant strictement les réserves, équipes jeunes, féminines, virtuelles et homonymes.
 */
export function resolveBigClubCanonical(teamName: string, leagueName?: string): string | null {
  if (!teamName) return null;
  const rawTeam = stripAccentsLower(teamName);
  const rawLeague = stripAccentsLower(leagueName || '');

  // Exclure équipes jeunes, réserves, féminines et virtuelles
  if (
    NON_SENIOR_OR_VIRTUAL_REGEX.test(rawTeam) ||
    WOMEN_PAREN_REGEX.test(teamName) ||
    SECOND_TEAM_SUFFIX_REGEX.test(rawTeam)
  ) {
    return null;
  }

  if (rawLeague && NON_SENIOR_OR_VIRTUAL_REGEX.test(rawLeague)) {
    return null;
  }

  // Exclure homonymes connus d'autres pays / clubs secondaires
  for (let i = 0; i < NAMESAKE_FALSE_POSITIVES.length; i++) {
    if (rawTeam.includes(NAMESAKE_FALSE_POSITIVES[i])) {
      return null;
    }
  }

  const canonical = getCanonicalTeamName(teamName);
  if (!BIG_CLUBS_CANONICAL_SET.has(canonical)) {
    return null;
  }

  // Vérification supplémentaire pour "Atlético Madrid" / "Marseille" / "Inter" / "FC Barcelone" (hors Amérique du Sud)
  if (canonical === 'Inter Milan' && !rawTeam.includes('milan') && !rawTeam.includes('internazionale') && rawTeam !== 'inter') {
    return null;
  }
  if (canonical === 'FC Barcelone' && /sudamericana|libertadores|ecuador|equateur|ligapro/i.test(rawLeague)) {
    return null;
  }

  return canonical;
}

export function getMatchBigClubs(match: Pick<SelectableMatchLike, 'team1' | 'team2' | 'league'>): string[] {
  const found: string[] = [];
  const c1 = resolveBigClubCanonical(match.team1, match.league);
  const c2 = resolveBigClubCanonical(match.team2, match.league);
  if (c1) found.push(c1);
  if (c2 && c2 !== c1) found.push(c2);
  return found;
}

export function isBigClubMatch(match: Pick<SelectableMatchLike, 'team1' | 'team2' | 'league'>): boolean {
  return getMatchBigClubs(match).length > 0;
}

function getLeaguePrestigeScore(league?: string, category?: string): number {
  const l = stripAccentsLower(`${league || ''} ${category || ''}`);
  if (!l) return 5;

  // Pénalités pour matchs amicaux, divisions inférieures ou réserves
  if (/\b(friendly|amical|amicaux|club friendlies|u\d+|reserve|youth|women|feminin|amateur|regional)\b/.test(l)) {
    return -15;
  }

  if (/champions league|ligue des champions/.test(l) && !/asia|africa|concacaf|afc|caf/.test(l)) {
    return 45;
  }
  if (/world cup|coupe du monde|euro \d{4}|uefa euro|copa america|can |afcon|africa cup of nations|coupe d'afrique/.test(l)) {
    return 40;
  }
  if (/premier league/.test(l) && !/russia|ukraine|egypt|israel|armenia|kazakh|canada|singapore|scotland|wales|ireland|jamaica|kenya|uganda|nigeria|ghana|tanzania|south africa|ethiopia/.test(l)) {
    return 38;
  }
  if (/\bla liga\b|laliga|primera division/.test(l) && !/hypermotion|2|segunda|costa rica|salvador|bolivia|panama|argentina|chile|uruguay|paraguay|venezuela/.test(l)) {
    return 36;
  }
  if (/europa league|ligue europa/.test(l) && !/conference/.test(l)) {
    return 35;
  }
  if (/serie a/.test(l) && !/brazil|brasil|braz|ecuador|femminile|b\b/.test(l)) {
    return 34;
  }
  if (/bundesliga/.test(l) && !/2\.|austria|frauen|u19/.test(l)) {
    return 34;
  }
  if (/ligue 1/.test(l) && !/tunisia|algeria|morocco|senegal|ivory|cote|mali|cameroon|guinea|congo|burkina/.test(l)) {
    return 32;
  }
  if (/conference league|ligue conference|nations league|ligue des nations/.test(l)) {
    return 30;
  }
  if (/fa cup|copa del rey|coupe de france|coppa italia|dfb[\s-]?pokal|carabao|efl cup|super cup|supercoupe|community shield/.test(l)) {
    return 28;
  }
  if (/primeira liga|liga portugal|eredivisie|copa libertadores|club world cup/.test(l)) {
    return 24;
  }
  if (/championship|super lig|pro league|jupiler|saudi|brasileir|serie a.*brasil|liga mx|mls|scottish premiership|caf champions|afc champions/.test(l)) {
    return 18;
  }
  if (/ligue 2|segunda|serie b|2\. bundesliga|liga profesional|argentin/.test(l)) {
    return 12;
  }
  return 6;
}

function getStatusPriority(status?: string): number {
  if (status === 'LIVE') return 3;
  if (status === 'UPCOMING') return 2;
  return 1;
}

function getTimestampOrInf(m: SelectableMatchLike): number {
  if (typeof m.startTimestamp === 'number' && Number.isFinite(m.startTimestamp) && m.startTimestamp > 0) {
    return m.startTimestamp;
  }
  if (m.startDate && m.startTime && /^\d{1,2}:\d{2}/.test(m.startTime)) {
    const parsed = Date.parse(`${m.startDate}T${m.startTime.slice(0, 5)}:00Z`);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Number.MAX_SAFE_INTEGER;
}

function getDayOffsetBonus(startDate?: string, todayDate?: string): number {
  if (!startDate || !todayDate) return 0;
  if (startDate === todayDate) return 35;
  const t0 = Date.parse(`${todayDate}T00:00:00Z`);
  const t1 = Date.parse(`${startDate}T00:00:00Z`);
  if (!Number.isFinite(t0) || !Number.isFinite(t1)) return 0;
  const diffDays = Math.round((t1 - t0) / 86400000);
  if (diffDays === 1) return 18;
  if (diffDays === 2 || diffDays === 3) return 8;
  return 0;
}

export function computeMatchInterestScore(match: SelectableMatchLike, todayDate?: string): number {
  let score = 0;

  // Prestige de la compétition
  score += getLeaguePrestigeScore(match.league, match.leagueCategory);

  // Statut (direct > à venir > terminé)
  if (match.status === 'LIVE') score += 40;
  else if (match.status === 'UPCOMING') score += 25;

  // Proximité temporelle
  score += getDayOffsetBonus(match.startDate, todayDate);

  // Qualité des données disponibles (cotes réelles, H2H, stats, logos)
  const hasRealOdds = Boolean(
    match.odds &&
      typeof match.odds.v1 === 'number' &&
      typeof match.odds.vx === 'number' &&
      typeof match.odds.v2 === 'number' &&
      match.odds.v1 > 1.01 &&
      match.odds.vx > 1.01 &&
      match.odds.v2 > 1.01
  );
  if (hasRealOdds) score += 15;
  if (match.headToHead && match.headToHead.length > 0) score += 5;
  if (match.stats) score += 3;
  if (match.team1Logo && match.team2Logo) score += 2;

  // Confiance / fiabilité (faible poids pour ne jamais écraser le prestige ou les grands clubs)
  const conf = Number(match.prediction?.reliabilityScore || match.prediction?.confidence || 0);
  if (conf > 50) {
    score += Math.min(10, Math.round((conf - 50) / 5));
  }

  return score;
}

function compareBigClubMatches(
  a: { match: SelectableMatchLike; clubs: string[]; interest: number },
  b: { match: SelectableMatchLike; clubs: string[]; interest: number }
): number {
  // 1. Affiche entre 2 grands clubs en tête
  if (a.clubs.length !== b.clubs.length) return b.clubs.length - a.clubs.length;
  // 2. LIVE > UPCOMING > FINISHED
  const statusDiff = getStatusPriority(b.match.status) - getStatusPriority(a.match.status);
  if (statusDiff !== 0) return statusDiff;
  // 3. Coup d'envoi le plus proche
  const tsDiff = getTimestampOrInf(a.match) - getTimestampOrInf(b.match);
  if (tsDiff !== 0) return tsDiff;
  // 4. Score d'intérêt décroissant
  return b.interest - a.interest;
}

function compareOtherMatches(
  a: { match: SelectableMatchLike; interest: number },
  b: { match: SelectableMatchLike; interest: number }
): number {
  // 1. Score d'intérêt décroissant (prestige, direct, cotes, proximité)
  if (b.interest !== a.interest) return b.interest - a.interest;
  // 2. LIVE > UPCOMING > FINISHED
  const statusDiff = getStatusPriority(b.match.status) - getStatusPriority(a.match.status);
  if (statusDiff !== 0) return statusDiff;
  // 3. Coup d'envoi le plus proche
  return getTimestampOrInf(a.match) - getTimestampOrInf(b.match);
}

function pickFromBucket<T extends SelectableMatchLike>(
  bucket: T[],
  limit: number,
  todayDate?: string
): {
  pickedBig: Array<{ match: T; clubs: string[] }>;
  pickedOther: Array<{ match: T; clubs: string[] }>;
  totalBigInBucket: number;
} {
  if (limit <= 0 || bucket.length === 0) {
    return { pickedBig: [], pickedOther: [], totalBigInBucket: 0 };
  }

  const bigEntries: Array<{ match: T; clubs: string[]; interest: number }> = [];
  const otherEntries: Array<{ match: T; clubs: string[]; interest: number }> = [];

  for (let i = 0; i < bucket.length; i++) {
    const match = bucket[i];
    const clubs = getMatchBigClubs(match);
    const interest = computeMatchInterestScore(match, todayDate);
    if (clubs.length > 0) {
      bigEntries.push({ match, clubs, interest });
    } else {
      otherEntries.push({ match, clubs: [], interest });
    }
  }

  bigEntries.sort(compareBigClubMatches);
  otherEntries.sort(compareOtherMatches);

  const selectedBig = bigEntries.slice(0, limit).map(({ match, clubs }) => ({ match, clubs }));
  const remainingSlots = Math.max(0, limit - selectedBig.length);
  const selectedOther = otherEntries.slice(0, remainingSlots).map(({ match, clubs }) => ({ match, clubs }));

  return {
    pickedBig: selectedBig,
    pickedOther: selectedOther,
    totalBigInBucket: bigEntries.length,
  };
}

export interface PrioritySelectionOptions {
  maxMatches?: number;
  todayDate?: string;
  prioritizeTodayPool?: boolean;
}

export interface PrioritySelectionResult<T extends SelectableMatchLike> {
  selected: T[];
  meta: MatchSelectionMeta;
}

/**
 * Sélection intelligente déterministe des 20 matchs DENJXZ12 BET.
 * 1. Déduplique intégralement les matchs.
 * 2. Sélectionne en priorité TOUS les matchs des 19 grands clubs (sans jamais en supprimer un pour un petit match).
 * 3. Calcule le nombre de places restantes (20 - nb grands clubs).
 * 4. Complète avec les meilleurs autres matchs disponibles.
 * 5. Garantit de façon absolue que la liste finale ne dépasse JAMAIS 20 matchs.
 */
export function selectPriorityMatches<T extends SelectableMatchLike>(
  matches: T[],
  options: PrioritySelectionOptions = {}
): PrioritySelectionResult<T> {
  const maxMatches = Math.min(
    MAX_SELECTED_MATCHES,
    Math.max(0, Math.floor(options.maxMatches ?? MAX_SELECTED_MATCHES))
  );
  const todayDate = options.todayDate;
  const prioritizeTodayPool = options.prioritizeTodayPool !== false;

  const rawValid = (Array.isArray(matches) ? matches : []).filter((m) => !isExcludedSpecialFixture(m));
  const deduped = deduplicateMatchList(rawValid);
  const totalAvailable = deduped.length;
  const totalBigAvailableAll = deduped.filter((m) => isBigClubMatch(m)).length;

  const finalBig: Array<{ match: T; clubs: string[] }> = [];
  const finalOther: Array<{ match: T; clubs: string[] }> = [];

  if (prioritizeTodayPool && todayDate) {
    const todayAndLive: T[] = [];
    const future: T[] = [];

    for (let i = 0; i < deduped.length; i++) {
      const m = deduped[i];
      if (m.status === 'LIVE' || m.startDate === todayDate) {
        todayAndLive.push(m);
      } else if (!m.startDate || m.startDate > todayDate) {
        future.push(m);
      }
    }

    if (todayAndLive.length > 0) {
      const todayPick = pickFromBucket(todayAndLive, maxMatches, todayDate);
      finalBig.push(...todayPick.pickedBig);
      finalOther.push(...todayPick.pickedOther);

      // Si aujourd'hui compte moins de 20 matchs au total, compléter avec les prochains matchs (grands clubs d'abord)
      const stillNeeded = Math.max(0, maxMatches - (finalBig.length + finalOther.length));
      if (stillNeeded > 0 && future.length > 0) {
        const futurePick = pickFromBucket(future, stillNeeded, todayDate);
        finalBig.push(...futurePick.pickedBig);
        finalOther.push(...futurePick.pickedOther);
      }
    } else {
      const fallbackPick = pickFromBucket(future.length > 0 ? future : deduped, maxMatches, todayDate);
      finalBig.push(...fallbackPick.pickedBig);
      finalOther.push(...fallbackPick.pickedOther);
    }
  } else {
    const pick = pickFromBucket(deduped, maxMatches, todayDate);
    finalBig.push(...pick.pickedBig);
    finalOther.push(...pick.pickedOther);
  }

  // Application stricte de la règle absolue <= 20 matchs (grands clubs d'abord)
  const cappedBig = finalBig.slice(0, maxMatches);
  const cappedOther = finalOther.slice(0, Math.max(0, maxMatches - cappedBig.length));

  const bigClubsSet = new Set<string>();
  const annotatedBig: T[] = cappedBig.map(({ match, clubs }, idx) => {
    clubs.forEach((c) => bigClubsSet.add(c));
    return {
      ...match,
      isBigClubMatch: true,
      bigClubNames: clubs,
      selectionReason: 'BIG_CLUB' as const,
      selectionRank: idx + 1,
    };
  });

  const annotatedOther: T[] = cappedOther.map(({ match }, idx) => ({
    ...match,
    isBigClubMatch: false,
    bigClubNames: [],
    selectionReason: 'COMPLEMENT' as const,
    selectionRank: annotatedBig.length + idx + 1,
  }));

  const selected = [...annotatedBig, ...annotatedOther].slice(0, maxMatches);

  const meta: MatchSelectionMeta = {
    limit: maxMatches,
    totalAvailable,
    totalSelected: selected.length,
    bigClubTotalAvailable: totalBigAvailableAll,
    bigClubSelectedCount: annotatedBig.length,
    complementSelectedCount: annotatedOther.length,
    bigClubsPlaying: Array.from(bigClubsSet),
    ruleSummary:
      annotatedBig.length > 0
        ? `${annotatedBig.length} match${annotatedBig.length > 1 ? 's' : ''} de grands clubs + ${annotatedOther.length} complément${annotatedOther.length > 1 ? 's' : ''} (${selected.length}/${maxMatches} max)`
        : `${selected.length} meilleur${selected.length > 1 ? 's' : ''} match${selected.length > 1 ? 's' : ''} disponible${selected.length > 1 ? 's' : ''} (${selected.length}/${maxMatches} max)`,
    updatedAt: new Date().toISOString(),
  };

  return { selected, meta };
}
