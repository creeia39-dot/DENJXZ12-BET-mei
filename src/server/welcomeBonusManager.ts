import fs from 'fs';
import path from 'path';
import { MatchAiRealDossier, MatchData, UserAccount } from '../types';
import { computeDENJXZ12BetPrediction } from '../utils/mathPrediction';
import { getMatchRealDossierQuick } from './matchAiAnalyzer';

const DATA_DIR = path.join(process.cwd(), 'data');
const WELCOME_BONUS_FILE = path.join(DATA_DIR, 'welcome_bonus.json');

export const WELCOME_BONUS_MIN_ODD = 1.20;
export const WELCOME_BONUS_MAX_ODD = 1.42;
export const WELCOME_BONUS_FORBIDDEN_ODD_THRESHOLD = 2.00;
export const WELCOME_BONUS_UNAVAILABLE_MESSAGE =
  'Aucun pronostic fiable disponible pour le moment';

const NON_GUARANTEE_DISCLAIMER =
  "Estimation statistique indicative basée sur les données réellement disponibles. Aucun pronostic sportif ne garantit un gain et aucun résultat n'est certain.";

export interface WelcomeBonusPrediction {
  matchId: string;
  team1: string;
  team2: string;
  team1Logo?: string;
  team2Logo?: string;
  league: string;
  startDate?: string;
  startTime?: string;
  pickLabel: string;
  marketType: '1X2' | 'DOUBLE_CHANCE';
  realOdd: number;
  oddSource: string;
  estimatedProbability: number;
  reliabilityScore: number;
  exactScoreHint: {
    ft: string;
    mt: string;
    probPercent: number;
  };
  analysis: {
    recentForm: string;
    headToHead: string;
    homeAwayPerformance: string;
    absences: string;
  };
  dataSources: string[];
  selectedAt: string;
  selectionMode?: 'AUTO_SAFE' | 'USER_SELECTED';
  disclaimer: string;
}

export interface WelcomeBonusRecord {
  userId: string;
  email: string;
  grantedAt: string;
  claimed: boolean;
  claimedAt: string | null;
  prediction: WelcomeBonusPrediction | null;
}

interface WelcomeBonusStore {
  byUserId: Record<string, WelcomeBonusRecord>;
  byEmail: Record<string, string>; // normalized email -> userId
}

function ensureStoreFile(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(WELCOME_BONUS_FILE)) {
    const empty: WelcomeBonusStore = { byUserId: {}, byEmail: {} };
    fs.writeFileSync(WELCOME_BONUS_FILE, JSON.stringify(empty, null, 2), 'utf8');
  }
}

function readStore(): WelcomeBonusStore {
  try {
    ensureStoreFile();
    const raw = fs.readFileSync(WELCOME_BONUS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return { byUserId: {}, byEmail: {} };
    }
    return {
      byUserId: parsed.byUserId && typeof parsed.byUserId === 'object' ? parsed.byUserId : {},
      byEmail: parsed.byEmail && typeof parsed.byEmail === 'object' ? parsed.byEmail : {},
    };
  } catch {
    return { byUserId: {}, byEmail: {} };
  }
}

function writeStore(store: WelcomeBonusStore): void {
  ensureStoreFile();
  const tmpPath = `${WELCOME_BONUS_FILE}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, WELCOME_BONUS_FILE);
}

function normalizeEmailKey(email?: string): string {
  return String(email || '').trim().toLowerCase();
}

function getRecordForUser(store: WelcomeBonusStore, user: Partial<UserAccount>): WelcomeBonusRecord | null {
  if (user.id && store.byUserId[user.id]) {
    return store.byUserId[user.id];
  }
  const emailKey = normalizeEmailKey(user.email);
  if (emailKey && store.byEmail[emailKey]) {
    const mappedId = store.byEmail[emailKey];
    if (store.byUserId[mappedId]) return store.byUserId[mappedId];
  }
  return null;
}

/**
 * Attribue le bonus de bienvenue UNE SEULE FOIS lors de la création d'un nouveau compte.
 * Si l'utilisateur ou son email possède déjà un enregistrement, ne le renouvelle jamais.
 */
export function grantWelcomeBonusOnSignup(user: Partial<UserAccount>): WelcomeBonusRecord | null {
  if (!user?.id || !user?.email) return null;
  const emailKey = normalizeEmailKey(user.email);
  if (!emailKey) return null;

  const store = readStore();
  const existing = getRecordForUser(store, user);
  if (existing) {
    // Jamais renouvelé en créant plusieurs sessions ou en se réinscrivant avec le même email
    return existing;
  }

  const record: WelcomeBonusRecord = {
    userId: user.id,
    email: emailKey,
    grantedAt: new Date().toISOString(),
    claimed: false,
    claimedAt: null,
    prediction: null,
  };

  store.byUserId[user.id] = record;
  store.byEmail[emailKey] = user.id;
  writeStore(store);
  return record;
}

export interface WelcomeBonusStatusResponse {
  eligible: boolean;
  claimed: boolean;
  grantedAt: string | null;
  claimedAt: string | null;
  minOdd: number;
  maxOdd: number;
  prediction: WelcomeBonusPrediction | null;
  disclaimer: string;
}

export function getWelcomeBonusStatus(user: Partial<UserAccount>): WelcomeBonusStatusResponse {
  const store = readStore();
  const record = getRecordForUser(store, user);
  if (!record) {
    return {
      eligible: false,
      claimed: false,
      grantedAt: null,
      claimedAt: null,
      minOdd: WELCOME_BONUS_MIN_ODD,
      maxOdd: WELCOME_BONUS_MAX_ODD,
      prediction: null,
      disclaimer: NON_GUARANTEE_DISCLAIMER,
    };
  }

  return {
    eligible: true,
    claimed: record.claimed,
    grantedAt: record.grantedAt,
    claimedAt: record.claimedAt,
    minOdd: WELCOME_BONUS_MIN_ODD,
    maxOdd: WELCOME_BONUS_MAX_ODD,
    prediction: record.prediction,
    disclaimer: NON_GUARANTEE_DISCLAIMER,
  };
}

/**
 * Vérification stricte de la fenêtre de cote autorisée : [1.20, 1.42] et < 2.00
 */
export function isWelcomeBonusOddAllowed(odd: number | undefined | null): odd is number {
  if (typeof odd !== 'number' || !Number.isFinite(odd)) return false;
  if (odd >= WELCOME_BONUS_FORBIDDEN_ODD_THRESHOLD) return false;
  return odd >= WELCOME_BONUS_MIN_ODD && odd <= WELCOME_BONUS_MAX_ODD;
}

function scoreRecentForm(form?: string[] | null): { score: number; wins: number; draws: number; losses: number; count: number; text: string } | null {
  if (!Array.isArray(form) || form.length === 0) return null;
  const cleaned = form
    .slice(-5)
    .map((r) => String(r).trim().toUpperCase())
    .filter((r) => ['V', 'W', 'N', 'D', 'L'].includes(r));
  if (cleaned.length < 3) return null;

  let wins = 0;
  let draws = 0;
  let losses = 0;
  for (const r of cleaned) {
    if (r === 'V' || r === 'W') wins++;
    else if (r === 'N') draws++;
    else losses++;
  }
  const score = (wins * 3 + draws) / (cleaned.length * 3); // 0..1
  return {
    score,
    wins,
    draws,
    losses,
    count: cleaned.length,
    text: `${cleaned.map((c) => (c === 'W' ? 'V' : c === 'L' ? 'D' : c)).join('-')} (${wins}V ${draws}N ${losses}D)`,
  };
}

function countSevereAbsences(injuries?: MatchAiRealDossier['injuriesT1']): number {
  if (!Array.isArray(injuries)) return 0;
  return injuries.filter((inj) => {
    const st = `${inj.status || ''} ${inj.reason || ''}`.toLowerCase();
    return /out|absent|forfait|bless|suspend|injured|ruled out|indisponible/.test(st);
  }).length;
}

function isVirtualOrExcludedMatch(m: MatchData): boolean {
  const combined = `${m.league || ''} ${m.team1 || ''} ${m.team2 || ''}`.toLowerCase();
  return /esoccer|fifa|virtual|virtuel|fc 2[456]|srl|short football|volta|cyber|simulated|women u1[67]|u1[567]\b/.test(
    combined
  );
}

interface CandidateWelcomePick {
  qualityScore: number;
  prediction: WelcomeBonusPrediction;
}

/**
 * Sélectionne strictement 1 seul pronostic haute fiabilité respectant TOUTES les règles :
 * - Match réel à venir avec vraies cotes bookmaker
 * - Cote réelle strictement comprise entre 1.20 et 1.42 (jamais >= 2.00)
 * - Données statistiques suffisantes (forme récente, H2H, domicile/extérieur, absences)
 * - Écarte les matchs incertains, pièges de forme ou trop d'absences majeures
 */
export async function selectWelcomeBonusPrediction(
  matches: MatchData[],
  footballDataApiKey: string = ''
): Promise<WelcomeBonusPrediction | null> {
  if (!Array.isArray(matches) || matches.length === 0) return null;

  const upcomingWithRealOdds = matches.filter((m) => {
    if (m.status !== 'UPCOMING') return false;
    if (!m.team1 || !m.team2) return false;
    if (isVirtualOrExcludedMatch(m)) return false;

    const v1 = Number(m.odds?.v1);
    const vx = Number(m.odds?.vx);
    const v2 = Number(m.odds?.v2);
    if (!Number.isFinite(v1) || !Number.isFinite(vx) || !Number.isFinite(v2)) return false;
    if (v1 <= 1.01 || vx <= 1.01 || v2 <= 1.01) return false;

    // Pré-filtre rapide : vérifier qu'au moins une cote réelle (V1, V2, 1X, X2, 12) est dans [1.20, 1.42]
    const dc1x = Number(m.odds?.dc1x);
    const dcx2 = Number(m.odds?.dcx2);
    const dc12 = Number(m.odds?.dc12);
    return (
      isWelcomeBonusOddAllowed(v1) ||
      isWelcomeBonusOddAllowed(v2) ||
      isWelcomeBonusOddAllowed(dc1x) ||
      isWelcomeBonusOddAllowed(dcx2) ||
      isWelcomeBonusOddAllowed(dc12)
    );
  });

  if (upcomingWithRealOdds.length === 0) return null;

  // Prioriser les matchs disposant déjà de cotes explicites 1X/X2/1X2 et de données stats intégrées
  const prioritized = [...upcomingWithRealOdds]
    .sort((a, b) => {
      const aScore =
        (a.odds?.dc1x ? 2 : 0) +
        (a.odds?.dcx2 ? 2 : 0) +
        (a.stats?.last5ResultsT1?.length ? 2 : 0) +
        (a.stats?.headToHead?.length || a.headToHead?.length ? 2 : 0) +
        (a.id.startsWith('espn-') ? 3 : 0);
      const bScore =
        (b.odds?.dc1x ? 2 : 0) +
        (b.odds?.dcx2 ? 2 : 0) +
        (b.stats?.last5ResultsT1?.length ? 2 : 0) +
        (b.stats?.headToHead?.length || b.headToHead?.length ? 2 : 0) +
        (b.id.startsWith('espn-') ? 3 : 0);
      return bScore - aScore;
    })
    .slice(0, 12);

  const candidates: CandidateWelcomePick[] = [];

  // Récupération parallèle contrôlée des dossiers statistiques réels
  const dossiers = await Promise.all(
    prioritized.map((m) => getMatchRealDossierQuick(m, footballDataApiKey))
  );

  for (let i = 0; i < prioritized.length; i++) {
    const m = prioritized[i];
    const dossier = dossiers[i];

    const v1 = Number(m.odds!.v1);
    const vx = Number(m.odds!.vx);
    const v2 = Number(m.odds!.v2);
    const dc1x = Number(m.odds?.dc1x);
    const dcx2 = Number(m.odds?.dcx2);
    const dc12 = Number(m.odds?.dc12);

    const form1 = scoreRecentForm(dossier.formT1 || m.stats?.last5ResultsT1);
    const form2 = scoreRecentForm(dossier.formT2 || m.stats?.last5ResultsT2);
    const h2hList = Array.isArray(dossier.headToHead) && dossier.headToHead.length > 0
      ? dossier.headToHead
      : Array.isArray(m.headToHead)
      ? m.headToHead
      : Array.isArray(m.stats?.headToHead)
      ? m.stats!.headToHead
      : [];

    const hasStandingData = Boolean(dossier.team1Standing || dossier.team2Standing || dossier.team1StatsSummary || dossier.team2StatsSummary);
    const hasFormData = Boolean(form1 && form2);
    const hasH2hData = h2hList.length > 0;
    const hasInjuryReport = Array.isArray(dossier.injuriesT1) || Array.isArray(dossier.injuriesT2);

    // Exigence stricte de données statistiques suffisantes :
    // Au moins 2 piliers statistiques réels doivent être présents (forme récente + H2H ou classements/stats)
    const pillarsCount =
      (hasFormData ? 1 : 0) +
      (hasH2hData ? 1 : 0) +
      (hasStandingData ? 1 : 0) +
      (hasInjuryReport ? 1 : 0);
    if (pillarsCount < 2) continue;

    const absT1 = countSevereAbsences(dossier.injuriesT1);
    const absT2 = countSevereAbsences(dossier.injuriesT2);

    const math = computeDENJXZ12BetPrediction(
      m.team1,
      m.team2,
      v1,
      vx,
      v2,
      m.odds?.overTotal || 2.5,
      m.stats?.last5CornersT1,
      m.stats?.last5CornersT2,
      {
        league: m.league,
        last5ResultsT1: dossier.formT1 || m.stats?.last5ResultsT1,
        last5ResultsT2: dossier.formT2 || m.stats?.last5ResultsT2,
        headToHead: h2hList,
      }
    );

    const oddSource = m.source || 'Flux bookmaker officiel';

    interface RawOption {
      label: string;
      marketType: '1X2' | 'DOUBLE_CHANCE';
      odd: number;
      prob: number;
      side: 'HOME' | 'AWAY' | 'BOTH';
    }

    const rawOptions: RawOption[] = [];
    if (isWelcomeBonusOddAllowed(v1)) {
      rawOptions.push({
        label: `Victoire ${m.team1} (1)`,
        marketType: '1X2',
        odd: parseFloat(v1.toFixed(2)),
        prob: math.realFairProb1,
        side: 'HOME',
      });
    }
    if (isWelcomeBonusOddAllowed(v2)) {
      rawOptions.push({
        label: `Victoire ${m.team2} (2)`,
        marketType: '1X2',
        odd: parseFloat(v2.toFixed(2)),
        prob: math.realFairProb2,
        side: 'AWAY',
      });
    }
    if (isWelcomeBonusOddAllowed(dc1x)) {
      rawOptions.push({
        label: `${m.team1} ou Nul (1X)`,
        marketType: 'DOUBLE_CHANCE',
        odd: parseFloat(dc1x.toFixed(2)),
        prob: math.doubleChance1XProb,
        side: 'HOME',
      });
    }
    if (isWelcomeBonusOddAllowed(dcx2)) {
      rawOptions.push({
        label: `Nul ou ${m.team2} (X2)`,
        marketType: 'DOUBLE_CHANCE',
        odd: parseFloat(dcx2.toFixed(2)),
        prob: math.doubleChanceX2Prob,
        side: 'AWAY',
      });
    }
    if (isWelcomeBonusOddAllowed(dc12)) {
      rawOptions.push({
        label: `${m.team1} ou ${m.team2} (12)`,
        marketType: 'DOUBLE_CHANCE',
        odd: parseFloat(dc12.toFixed(2)),
        prob: math.doubleChance12Prob,
        side: 'BOTH',
      });
    }

    for (const opt of rawOptions) {
      // Double garde-fou : aucune cote >= 2.00 et hors [1.20, 1.42]
      if (!isWelcomeBonusOddAllowed(opt.odd)) continue;

      // Écarter les matchs avec probabilité insuffisante ou trop d'incertitude
      if (opt.prob < 68) continue;
      if (math.reliabilityScore < 76) continue;

      // Vérifier les absences majeures sur l'équipe favorisée
      if (opt.side === 'HOME' && absT1 >= 4) continue;
      if (opt.side === 'AWAY' && absT2 >= 4) continue;

      // Vérifier la forme récente : écarter les pièges évidents (équipe soutenue en grande méforme)
      if (opt.side === 'HOME' && form1 && form2 && form1.score < 0.30 && form2.score > 0.65) continue;
      if (opt.side === 'AWAY' && form1 && form2 && form2.score < 0.30 && form1.score > 0.65) continue;

      // Construction des 4 axes d'analyse réels et factuels
      const formSummary =
        form1 && form2
          ? `${m.team1} : ${form1.text} · ${m.team2} : ${form2.text}`
          : form1
          ? `${m.team1} : ${form1.text} · ${m.team2} : série récente non renseignée`
          : form2
          ? `${m.team1} : série récente non renseignée · ${m.team2} : ${form2.text}`
          : 'Données de forme partiellement indisponibles';

      const h2hWins1 = h2hList.filter((h) => h.winner === 'T1').length;
      const h2hWins2 = h2hList.filter((h) => h.winner === 'T2').length;
      const h2hDraws = h2hList.filter((h) => h.winner === 'DRAW').length;
      const h2hSummary =
        h2hList.length > 0
          ? `${h2hList.length} confrontation(s) récente(s) : ${h2hWins1}V ${m.team1}, ${h2hDraws}N, ${h2hWins2}V ${m.team2}`
          : 'Aucune confrontation directe récente disponible dans le flux officiel';

      const homeAwayParts: string[] = [];
      if (dossier.team1Standing || dossier.team1StatsSummary) {
        homeAwayParts.push(
          `${m.team1} (dom.) : ${[dossier.team1Standing, dossier.team1StatsSummary].filter(Boolean).join(' · ')}`
        );
      } else {
        homeAwayParts.push(`${m.team1} (dom.) : ${math.lambda1} xG modélisé`);
      }
      if (dossier.team2Standing || dossier.team2StatsSummary) {
        homeAwayParts.push(
          `${m.team2} (ext.) : ${[dossier.team2Standing, dossier.team2StatsSummary].filter(Boolean).join(' · ')}`
        );
      } else {
        homeAwayParts.push(`${m.team2} (ext.) : ${math.lambda2} xG modélisé`);
      }
      const homeAwaySummary = homeAwayParts.join(' | ');

      const absencesSummary = hasInjuryReport
        ? `${m.team1} : ${absT1} absence(s) signalée(s) · ${m.team2} : ${absT2} absence(s) signalée(s)`
        : 'Aucun rapport d’absence majeur communiqué par la source officielle';

      const formBonus =
        opt.side === 'HOME' && form1 && form2
          ? (form1.score - form2.score) * 14
          : opt.side === 'AWAY' && form1 && form2
          ? (form2.score - form1.score) * 14
          : 0;
      const absencePenalty =
        opt.side === 'HOME' ? absT1 * 3 : opt.side === 'AWAY' ? absT2 * 3 : (absT1 + absT2) * 1.5;

      const qualityScore =
        opt.prob * 0.65 +
        math.reliabilityScore * 0.35 +
        pillarsCount * 4 +
        formBonus -
        absencePenalty;

      candidates.push({
        qualityScore,
        prediction: {
          matchId: m.id,
          team1: m.team1,
          team2: m.team2,
          team1Logo: m.team1Logo,
          team2Logo: m.team2Logo,
          league: m.league || 'Football Officiel',
          startDate: m.startDate,
          startTime: m.startTime,
          pickLabel: opt.label,
          marketType: opt.marketType,
          realOdd: opt.odd,
          oddSource,
          estimatedProbability: opt.prob,
          reliabilityScore: math.reliabilityScore,
          exactScoreHint: {
            ft: math.topExactScore.score,
            mt: math.predictedHalfTime,
            probPercent: math.topExactScore.probPercent,
          },
          analysis: {
            recentForm: formSummary,
            headToHead: h2hSummary,
            homeAwayPerformance: homeAwaySummary,
            absences: absencesSummary,
          },
          dataSources: dossier.dataSourcesUsed || [oddSource],
          selectedAt: new Date().toISOString(),
          disclaimer: NON_GUARANTEE_DISCLAIMER,
        },
      });
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => b.qualityScore - a.qualityScore);
  const winner = candidates[0].prediction;

  // Vérification finale absolue avant retour
  if (!isWelcomeBonusOddAllowed(winner.realOdd)) {
    return null;
  }

  return winner;
}

export interface WelcomeBonusSelectableMatch {
  id: string;
  team1: string;
  team2: string;
  team1Logo?: string;
  team2Logo?: string;
  league: string;
  startDate?: string;
  startTime?: string;
  status: MatchData['status'];
  odds: {
    v1: number;
    vx: number;
    v2: number;
    dc1x?: number;
    dcx2?: number;
    dc12?: number;
  };
}

function hasValid1X2Odds(m: MatchData): boolean {
  const v1 = Number(m.odds?.v1);
  const vx = Number(m.odds?.vx);
  const v2 = Number(m.odds?.v2);
  return (
    Number.isFinite(v1) &&
    Number.isFinite(vx) &&
    Number.isFinite(v2) &&
    v1 > 1.01 &&
    vx > 1.01 &&
    v2 > 1.01
  );
}

/**
 * Liste les matchs réels à venir (ou en cours) éligibles pour l'analyse gratuite choisie par l'utilisateur.
 */
export function listWelcomeBonusSelectableMatches(
  matches: MatchData[]
): WelcomeBonusSelectableMatch[] {
  if (!Array.isArray(matches) || matches.length === 0) return [];
  const seen = new Set<string>();
  const result: WelcomeBonusSelectableMatch[] = [];

  for (const m of matches) {
    if (!m?.id || seen.has(m.id)) continue;
    if (m.status === 'FINISHED') continue;
    if (!m.team1 || !m.team2) continue;
    if (isVirtualOrExcludedMatch(m)) continue;
    if (!hasValid1X2Odds(m)) continue;

    seen.add(m.id);
    result.push({
      id: m.id,
      team1: m.team1,
      team2: m.team2,
      team1Logo: m.team1Logo,
      team2Logo: m.team2Logo,
      league: m.league || 'Football Officiel',
      startDate: m.startDate,
      startTime: m.startTime,
      status: m.status,
      odds: {
        v1: parseFloat(Number(m.odds!.v1).toFixed(2)),
        vx: parseFloat(Number(m.odds!.vx).toFixed(2)),
        v2: parseFloat(Number(m.odds!.v2).toFixed(2)),
        dc1x: Number.isFinite(Number(m.odds?.dc1x)) && Number(m.odds?.dc1x) > 1.01 ? parseFloat(Number(m.odds!.dc1x).toFixed(2)) : undefined,
        dcx2: Number.isFinite(Number(m.odds?.dcx2)) && Number(m.odds?.dcx2) > 1.01 ? parseFloat(Number(m.odds!.dcx2).toFixed(2)) : undefined,
        dc12: Number.isFinite(Number(m.odds?.dc12)) && Number(m.odds?.dc12) > 1.01 ? parseFloat(Number(m.odds!.dc12).toFixed(2)) : undefined,
      },
    });
  }

  return result.sort((a, b) => {
    if (a.status === 'UPCOMING' && b.status !== 'UPCOMING') return -1;
    if (b.status === 'UPCOMING' && a.status !== 'UPCOMING') return 1;
    const da = `${a.startDate || '9999-99-99'} ${a.startTime || '99:99'}`;
    const db = `${b.startDate || '9999-99-99'} ${b.startTime || '99:99'}`;
    return da.localeCompare(db);
  });
}

/**
 * Construit l'analyse complète gratuite pour le match EXACTEMENT choisi par l'utilisateur.
 * Ne force ni ne remplace jamais le match choisi.
 */
async function analyzeUserSelectedWelcomeMatch(
  m: MatchData,
  footballDataApiKey: string = ''
): Promise<WelcomeBonusPrediction> {
  const dossier = await getMatchRealDossierQuick(m, footballDataApiKey);
  const v1 = Number(m.odds!.v1);
  const vx = Number(m.odds!.vx);
  const v2 = Number(m.odds!.v2);
  const dc1x = Number(m.odds?.dc1x);
  const dcx2 = Number(m.odds?.dcx2);
  const dc12 = Number(m.odds?.dc12);

  const form1 = scoreRecentForm(dossier.formT1 || m.stats?.last5ResultsT1);
  const form2 = scoreRecentForm(dossier.formT2 || m.stats?.last5ResultsT2);
  const h2hList =
    Array.isArray(dossier.headToHead) && dossier.headToHead.length > 0
      ? dossier.headToHead
      : Array.isArray(m.headToHead)
      ? m.headToHead
      : Array.isArray(m.stats?.headToHead)
      ? m.stats!.headToHead
      : [];

  const absT1 = countSevereAbsences(dossier.injuriesT1);
  const absT2 = countSevereAbsences(dossier.injuriesT2);
  const hasInjuryReport = Array.isArray(dossier.injuriesT1) || Array.isArray(dossier.injuriesT2);

  const math = computeDENJXZ12BetPrediction(
    m.team1,
    m.team2,
    v1,
    vx,
    v2,
    m.odds?.overTotal || 2.5,
    m.stats?.last5CornersT1,
    m.stats?.last5CornersT2,
    {
      league: m.league,
      last5ResultsT1: dossier.formT1 || m.stats?.last5ResultsT1,
      last5ResultsT2: dossier.formT2 || m.stats?.last5ResultsT2,
      headToHead: h2hList,
    }
  );

  const oddSource = m.source || 'Flux bookmaker officiel';

  // Sélectionner la meilleure option réelle disponible sur CE match choisi par l'utilisateur
  interface CandidateOpt {
    label: string;
    marketType: '1X2' | 'DOUBLE_CHANCE';
    odd: number;
    prob: number;
  }
  const options: CandidateOpt[] = [
    { label: `Victoire ${m.team1} (1)`, marketType: '1X2', odd: parseFloat(v1.toFixed(2)), prob: math.realFairProb1 },
    { label: `Match Nul (X)`, marketType: '1X2', odd: parseFloat(vx.toFixed(2)), prob: math.realFairProbX },
    { label: `Victoire ${m.team2} (2)`, marketType: '1X2', odd: parseFloat(v2.toFixed(2)), prob: math.realFairProb2 },
  ];
  if (Number.isFinite(dc1x) && dc1x > 1.01) {
    options.push({
      label: `${m.team1} ou Nul (1X)`,
      marketType: 'DOUBLE_CHANCE',
      odd: parseFloat(dc1x.toFixed(2)),
      prob: math.doubleChance1XProb,
    });
  }
  if (Number.isFinite(dcx2) && dcx2 > 1.01) {
    options.push({
      label: `Nul ou ${m.team2} (X2)`,
      marketType: 'DOUBLE_CHANCE',
      odd: parseFloat(dcx2.toFixed(2)),
      prob: math.doubleChanceX2Prob,
    });
  }
  if (Number.isFinite(dc12) && dc12 > 1.01) {
    options.push({
      label: `${m.team1} ou ${m.team2} (12)`,
      marketType: 'DOUBLE_CHANCE',
      odd: parseFloat(dc12.toFixed(2)),
      prob: math.doubleChance12Prob,
    });
  }

  // Privilégier une cote réelle dans [1.20, 1.42] si elle existe sur ce match, sinon l'option la plus probable
  const safeRangeOptions = options
    .filter((o) => isWelcomeBonusOddAllowed(o.odd))
    .sort((a, b) => b.prob - a.prob);

  const chosen =
    safeRangeOptions[0] ||
    [...options].sort((a, b) => b.prob - a.prob)[0];

  const formSummary =
    form1 && form2
      ? `${m.team1} : ${form1.text} · ${m.team2} : ${form2.text}`
      : form1
      ? `${m.team1} : ${form1.text} · ${m.team2} : série récente non renseignée`
      : form2
      ? `${m.team1} : série récente non renseignée · ${m.team2} : ${form2.text}`
      : 'Forme récente détaillée non disponible dans le flux officiel pour ce match';

  const h2hWins1 = h2hList.filter((h) => h.winner === 'T1').length;
  const h2hWins2 = h2hList.filter((h) => h.winner === 'T2').length;
  const h2hDraws = h2hList.filter((h) => h.winner === 'DRAW').length;
  const h2hSummary =
    h2hList.length > 0
      ? `${h2hList.length} confrontation(s) récente(s) : ${h2hWins1}V ${m.team1}, ${h2hDraws}N, ${h2hWins2}V ${m.team2}`
      : 'Aucune confrontation directe récente disponible dans le flux officiel';

  const homeAwayParts: string[] = [];
  if (dossier.team1Standing || dossier.team1StatsSummary) {
    homeAwayParts.push(
      `${m.team1} (dom.) : ${[dossier.team1Standing, dossier.team1StatsSummary].filter(Boolean).join(' · ')}`
    );
  } else {
    homeAwayParts.push(`${m.team1} (dom.) : ${math.lambda1} xG modélisé`);
  }
  if (dossier.team2Standing || dossier.team2StatsSummary) {
    homeAwayParts.push(
      `${m.team2} (ext.) : ${[dossier.team2Standing, dossier.team2StatsSummary].filter(Boolean).join(' · ')}`
    );
  } else {
    homeAwayParts.push(`${m.team2} (ext.) : ${math.lambda2} xG modélisé`);
  }

  const absencesSummary = hasInjuryReport
    ? `${m.team1} : ${absT1} absence(s) signalée(s) · ${m.team2} : ${absT2} absence(s) signalée(s)`
    : 'Aucun rapport d’absence majeur communiqué par la source officielle';

  return {
    matchId: m.id,
    team1: m.team1,
    team2: m.team2,
    team1Logo: m.team1Logo,
    team2Logo: m.team2Logo,
    league: m.league || 'Football Officiel',
    startDate: m.startDate,
    startTime: m.startTime,
    pickLabel: chosen.label,
    marketType: chosen.marketType,
    realOdd: chosen.odd,
    oddSource,
    estimatedProbability: chosen.prob,
    reliabilityScore: math.reliabilityScore,
    exactScoreHint: {
      ft: math.topExactScore.score,
      mt: math.predictedHalfTime,
      probPercent: math.topExactScore.probPercent,
    },
    analysis: {
      recentForm: formSummary,
      headToHead: h2hSummary,
      homeAwayPerformance: homeAwayParts.join(' | '),
      absences: absencesSummary,
    },
    dataSources: dossier.dataSourcesUsed || [oddSource],
    selectedAt: new Date().toISOString(),
    selectionMode: 'USER_SELECTED',
    disclaimer: NON_GUARANTEE_DISCLAIMER,
  };
}

/**
 * Réclame le bonus unique de bienvenue sur le MATCH CHOISI PAR L'UTILISATEUR.
 * Si déjà réclamé, renvoie exactement la même analyse (jamais renouvelé).
 * Si le match choisi est invalide ou introuvable, ne consomme pas le bonus.
 */
export async function claimWelcomeBonus(
  user: Partial<UserAccount>,
  matches: MatchData[],
  footballDataApiKey: string = '',
  requestedMatchId?: string
): Promise<{
  success: boolean;
  eligible: boolean;
  available: boolean;
  alreadyClaimed: boolean;
  message?: string;
  prediction: WelcomeBonusPrediction | null;
  claimedAt: string | null;
  disclaimer: string;
}> {
  if (!user?.id || !user?.email) {
    return {
      success: false,
      eligible: false,
      available: false,
      alreadyClaimed: false,
      message: 'Utilisateur non authentifié.',
      prediction: null,
      claimedAt: null,
      disclaimer: NON_GUARANTEE_DISCLAIMER,
    };
  }

  const store = readStore();
  const record = getRecordForUser(store, user);

  if (!record) {
    return {
      success: false,
      eligible: false,
      available: false,
      alreadyClaimed: false,
      message: "Le bonus de bienvenue est attribué une seule fois à l'inscription des nouveaux utilisateurs.",
      prediction: null,
      claimedAt: null,
      disclaimer: NON_GUARANTEE_DISCLAIMER,
    };
  }

  if (record.claimed && record.prediction) {
    return {
      success: true,
      eligible: true,
      available: true,
      alreadyClaimed: true,
      prediction: record.prediction,
      claimedAt: record.claimedAt,
      disclaimer: NON_GUARANTEE_DISCLAIMER,
    };
  }

  const trimmedId = typeof requestedMatchId === 'string' ? requestedMatchId.trim() : '';
  if (!trimmedId) {
    return {
      success: false,
      eligible: true,
      available: false,
      alreadyClaimed: false,
      message: 'Veuillez d’abord choisir un match dans la liste pour lancer votre analyse gratuite.',
      prediction: null,
      claimedAt: null,
      disclaimer: NON_GUARANTEE_DISCLAIMER,
    };
  }

  const chosenMatch = matches.find((m) => m.id === trimmedId);
  if (!chosenMatch) {
    return {
      success: false,
      eligible: true,
      available: false,
      alreadyClaimed: false,
      message: 'Match introuvable ou expiré. Choisissez un autre match dans la liste.',
      prediction: null,
      claimedAt: null,
      disclaimer: NON_GUARANTEE_DISCLAIMER,
    };
  }

  if (chosenMatch.status === 'FINISHED' || isVirtualOrExcludedMatch(chosenMatch) || !hasValid1X2Odds(chosenMatch)) {
    return {
      success: false,
      eligible: true,
      available: false,
      alreadyClaimed: false,
      message: 'Ce match n’est pas éligible à l’analyse gratuite (match terminé, virtuel ou cotes absentes).',
      prediction: null,
      claimedAt: null,
      disclaimer: NON_GUARANTEE_DISCLAIMER,
    };
  }

  const selected = await analyzeUserSelectedWelcomeMatch(chosenMatch, footballDataApiKey);

  // Re-lecture atomique pour éviter toute course critique (double clic simultané / multi-sessions)
  const freshStore = readStore();
  const freshRecord = getRecordForUser(freshStore, user);
  if (freshRecord && freshRecord.claimed && freshRecord.prediction) {
    return {
      success: true,
      eligible: true,
      available: true,
      alreadyClaimed: true,
      prediction: freshRecord.prediction,
      claimedAt: freshRecord.claimedAt,
      disclaimer: NON_GUARANTEE_DISCLAIMER,
    };
  }

  const nowIso = new Date().toISOString();
  const updated: WelcomeBonusRecord = {
    userId: freshRecord?.userId || record.userId,
    email: freshRecord?.email || record.email,
    grantedAt: freshRecord?.grantedAt || record.grantedAt,
    claimed: true,
    claimedAt: nowIso,
    prediction: selected,
  };
  freshStore.byUserId[updated.userId] = updated;
  freshStore.byEmail[updated.email] = updated.userId;
  writeStore(freshStore);

  return {
    success: true,
    eligible: true,
    available: true,
    alreadyClaimed: false,
    prediction: selected,
    claimedAt: nowIso,
    disclaimer: NON_GUARANTEE_DISCLAIMER,
  };
}
