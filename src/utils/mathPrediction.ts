// Moteur Statistique & Algorithme Probabiliste DENJXZ12 BET — Poisson v6.5 Pro
// - Dé-margeage itératif par ensemble Shin + Power (élimine le biais favori-outsider)
// - Calibration dynamique xG (λ₁, λ₂) par ligue, profil attaque/défense, tempo, forme exponentielle, H2H et ligne Over/Under
// - Modèle Bivarié de Dixon-Coles 8×8 (0..7 buts) avec ajustement Zero-Inflated & corrélation ρ adaptative
// - Distribution Mi-Temps conditionnelle (MT ≤ FT) & Corners à surdispersion Gamma-Poisson

import { ExactScoreProb, OverUnderMarket, BTTSMarket, WinProbabilityData, CornerAnalysis, HeadToHeadMatch, PoissonAdvancedConfig, PenaltyPrediction, Odds, OddsVolatilityInfo } from '../types';
import { getTeamProfile, generateIndividualCorners } from './teamAnalytics';

export const POISSON_ENGINE_VERSION = 'Poisson v6.5';
export const POISSON_CONFIG_STORAGE_KEY = 'denjxz12_poisson_advanced_config';

export const DEFAULT_POISSON_CONFIG: PoissonAdvancedConfig = {
  shotsOnTargetWeight: 1.25,
  foulsWeight: 1.15,
  penaltySensitivity: 1.10,
  boxDominanceBoost: 0.85,
};

function clampConfigVal(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return parseFloat(Math.max(min, Math.min(max, num)).toFixed(2));
}

export function sanitizePoissonConfig(raw?: Partial<PoissonAdvancedConfig> | null): PoissonAdvancedConfig {
  const src = raw || {};
  return {
    shotsOnTargetWeight: clampConfigVal(src.shotsOnTargetWeight, 0, 2.5, DEFAULT_POISSON_CONFIG.shotsOnTargetWeight),
    foulsWeight: clampConfigVal(src.foulsWeight, 0, 2.5, DEFAULT_POISSON_CONFIG.foulsWeight),
    penaltySensitivity: clampConfigVal(src.penaltySensitivity, 0.5, 2.0, DEFAULT_POISSON_CONFIG.penaltySensitivity),
    boxDominanceBoost: clampConfigVal(src.boxDominanceBoost, 0, 1.5, DEFAULT_POISSON_CONFIG.boxDominanceBoost),
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : undefined,
  };
}

let activePoissonConfig: PoissonAdvancedConfig = (() => {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(POISSON_CONFIG_STORAGE_KEY);
      if (saved) {
        return sanitizePoissonConfig(JSON.parse(saved));
      }
    } catch {
      // Ignore storage read errors
    }
  }
  return { ...DEFAULT_POISSON_CONFIG };
})();

export function getGlobalPoissonConfig(): PoissonAdvancedConfig {
  return { ...activePoissonConfig };
}

export function setGlobalPoissonConfig(
  next: Partial<PoissonAdvancedConfig>,
  options: { persistLocal?: boolean; emitEvent?: boolean } = {}
): PoissonAdvancedConfig {
  const { persistLocal = true, emitEvent = true } = options;
  activePoissonConfig = sanitizePoissonConfig({
    ...activePoissonConfig,
    ...next,
    updatedAt: next.updatedAt || new Date().toISOString(),
  });
  if (typeof window !== 'undefined') {
    if (persistLocal) {
      try {
        window.localStorage.setItem(POISSON_CONFIG_STORAGE_KEY, JSON.stringify(activePoissonConfig));
      } catch {
        // Ignore storage write errors
      }
    }
    if (emitEvent) {
      window.dispatchEvent(new CustomEvent('denjxz_poisson_updated', { detail: activePoissonConfig }));
    }
  }
  return { ...activePoissonConfig };
}

export function resetGlobalPoissonConfig(): PoissonAdvancedConfig {
  return setGlobalPoissonConfig({ ...DEFAULT_POISSON_CONFIG, updatedAt: new Date().toISOString() });
}

export interface ScoreMatrixCell {
  score: string;
  s1: number;
  s2: number;
  probability: number; // 0..1
  probPercent: number; // ex: 11.4
  odd: number;
  outcome: '1' | 'X' | '2';
}

export interface PoissonMatchContext {
  league?: string;
  last5ResultsT1?: string[];
  last5ResultsT2?: string[];
  headToHead?: Pick<HeadToHeadMatch, 'homeScore' | 'awayScore' | 'homeTeam' | 'awayTeam'>[];
  shotsOnTargetT1?: number;
  shotsOnTargetT2?: number;
  foulsT1?: number;
  foulsT2?: number;
  advancedConfig?: Partial<PoissonAdvancedConfig>;
  hasRealOdds?: boolean;
  hasRealCorners?: boolean;
  hasRealForm?: boolean;
  hasRealH2H?: boolean;
  hasRealInjuries?: boolean;
}

export type MarketFamily =
  | '1X2'
  | 'DOUBLE_CHANCE'
  | 'OVER_UNDER'
  | 'BTTS'
  | 'EXACT_SCORE'
  | 'HALF_TIME'
  | 'CORNERS';

export interface MarketComparisonItem {
  family: MarketFamily;
  label: string;
  probabilityPercent: number;
  fairOdd: number;
  marketOdd: number | null;
  expectedValue: number | null;
  isEstimated: boolean;
  score: number;
  rationale: string;
}

export interface HalfTimeMarketsSummary {
  homeWinProb: number;
  drawProb: number;
  awayWinProb: number;
  over05Prob: number;
  under05Prob: number;
  over15Prob: number;
  under15Prob: number;
  bttsYesProb: number;
}

export interface FootballAnalysisResult {
  v1: number;
  vx: number;
  v2: number;
  overTotal?: number;
  poissonVersion: string;
  lambda1: number;
  lambda2: number;
  totalExpectedGoals: number;
  rhoUsed: number;
  marketMarginPercent: number;    // Marge de marché détectée (%)
  bookmakerMarginPercent: number; // Alias rétrocompatible (%)
  rawProb1: number;
  rawProbX: number;
  rawProb2: number;
  realFairProb1: number;          // Probabilité réelle dé-marginée V1 (%)
  realFairProbX: number;          // Probabilité réelle dé-marginée Nul (%)
  realFairProb2: number;          // Probabilité réelle dé-marginée V2 (%)
  fairOdds1: number;              // Cote équitable sans marge V1
  fairOddsX: number;              // Cote équitable sans marge Nul
  fairOdds2: number;              // Cote équitable sans marge V2
  doubleChance1XProb: number;     // 1X (%)
  doubleChanceX2Prob: number;     // X2 (%)
  doubleChance12Prob: number;     // 12 (%)
  over25ProbPercent: number;      // Estimation +2.5 buts (%)
  recommendedBet: string;         // Recommandation certifiée DENJXZ12 BET
  confidencePercent: number;      // Indice de certitude statistique (%)
  riskLevel: 'PRUDENT' | 'EQUILIBRE' | 'RISQUE';
  mathFormulaExplanation: string; // Explication algorithmique détaillée

  // Modules de Haute Fiabilité et Value Bet
  reliabilityScore: number;       // Indice composite de fiabilité (72-96%)
  reliabilityTier: 'ULTRA_FIABLE' | 'HAUTE_FIABILITE' | 'FIABLE' | 'VALUE_BET';
  reliabilityBadge: string;       // ex: '🛡️ ULTRA FIABLE (92%)'
  reliabilityLabel: string;       // 'Ultra Fiable' | 'Très Fiable' | 'Fiable'
  predictedHalfTime: string;      // ex: '1-0'
  predictedFullTime: string;      // ex: '2-1'
  secondaryBet: {
    label: string;
    odd: number;
    confidence: number;
    reliabilityLabel: string;
  };
  keyFactors: string[];           // 3 points clés statistiques justifiant la fiabilité
  xGDifferential: number;         // Différentiel xG (espérance de buts)
  safeAlternative: {
    bet: string;
    odd: number;
    confidence: number;
    label: string;
  };
  safetyBet: string;              // Pari haute sécurité pour combiné (Double Chance, BTTS ou Total Buts)
  safetyOdd: number;              // Cote du pari sécurité
  safetyConfidence: number;       // % de réussite certifié du pari sécurité
  isValueBet: boolean;            // Détection de Value Bet (+EV)
  expectedValue: number;          // Valeur espérée (+EV %)
  primaryBetOdd: number;          // Cote du pari principal
  expertPick?: {
    bet: string;
    odd: number;
    winProbability: number;
    category: string;
    reasoning: string;
  };

  winProbability: WinProbabilityData;
  probableScores: ExactScoreProb[];
  scoreMatrix: ScoreMatrixCell[];
  topExactScore: ExactScoreProb;
  exactScoreDetails: ExactScoreDetails;
  overUnder: OverUnderMarket;
  btts: BTTSMarket;
  corners: CornerAnalysis;
  penaltyPrediction: PenaltyPrediction;
  isAiCertified: boolean;
  certificationReason: string;
  victoireWinner: {
    predicted: string;
    probPercent: number;
    fairOdd: number;
  };
  insufficientData?: boolean;
  dataSufficiencyLabel?: string;
  halfTimeMarkets?: HalfTimeMarketsSummary;
  marketComparisons?: MarketComparisonItem[];
  diversityNote?: string;
}

export interface ExactScoreDetails {
  topScore: ExactScoreProb & { outcome: '1' | 'X' | '2' };
  halfTimeScore: { score: string; probPercent: number; odd: number };
  secondHalfScore: string;
  halfTimeFullTime: { label: string; probPercent: number; odd: number };
  goalDiffLabel: string;
  dominantGoalBand: { label: string; key: '0-1' | '2-3' | '4+'; probPercent: number };
  goalBands: Array<{ label: string; key: '0-1' | '2-3' | '4+'; probPercent: number }>;
  top3CombinedProb: number;
  top5CombinedProb: number;
  precisionTier: 'TRÈS PRÉCIS' | 'PRÉCIS' | 'MODÉRÉ' | 'OUVERT';
  outcomeTopScores: {
    home: (ExactScoreProb & { outcome: '1' }) | null;
    draw: (ExactScoreProb & { outcome: 'X' }) | null;
    away: (ExactScoreProb & { outcome: '2' }) | null;
  };
  matrix5x5: Array<{
    s1: number;
    s2: number;
    score: string;
    probPercent: number;
    odd: number;
    outcome: '1' | 'X' | '2';
  }>;
  precisionFactors: string[];
}

export type Football3WayAnalysisResult = FootballAnalysisResult;

const FACTORIAL_CACHE: number[] = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800, 39916800, 479001600];

function factorial(n: number): number {
  if (n <= 1) return 1;
  if (n < FACTORIAL_CACHE.length) return FACTORIAL_CACHE[n];
  let res = FACTORIAL_CACHE[FACTORIAL_CACHE.length - 1];
  for (let i = FACTORIAL_CACHE.length; i <= n; i++) res *= i;
  return res;
}

function logGamma(z: number): number {
  const g = 7;
  const p = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  z -= 1;
  let x = p[0];
  for (let i = 1; i < g + 2; i++) {
    x += p[i] / (z + i);
  }
  const t = z + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

export function poissonPMF(k: number, lambda: number): number {
  if (lambda <= 0) return k === 0 ? 1 : 0;
  return (Math.pow(lambda, k) * Math.exp(-lambda)) / factorial(k);
}

/**
 * Mélange Gamma-Poisson (Loi Binomiale Négative) pour événements à surdispersion (corners)
 */
function negativeBinomialPMF(k: number, mean: number, dispersionR: number): number {
  if (mean <= 0) return k === 0 ? 1 : 0;
  const p = dispersionR / (dispersionR + mean);
  const logCoeff = logGamma(k + dispersionR) - logGamma(dispersionR) - logGamma(k + 1);
  const logProb = logCoeff + dispersionR * Math.log(p) + k * Math.log(1 - p);
  return Math.exp(logProb);
}

/**
 * Dé-margeage analytique par modèle de Shin (1993) :
 * Résout Σ p_i(z) = 1 pour modéliser le biais favori-outsider sur les cotes 1X2.
 */
function devigOddsShin(v1: number, vx: number, v2: number): { p1: number; px: number; p2: number; z: number } {
  const q1 = 1 / v1;
  const qx = 1 / vx;
  const q2 = 1 / v2;
  const sumRaw = q1 + qx + q2;

  if (Math.abs(sumRaw - 1) < 1e-4) {
    return { p1: q1, px: qx, p2: q2, z: 0 };
  }

  const evalShin = (z: number): [number, number, number] => {
    const denom = 2 * Math.max(1e-6, 1 - z);
    const calc = (q: number) => (Math.sqrt(z * z + (4 * (1 - z) * q * q) / sumRaw) - z) / denom;
    return [calc(q1), calc(qx), calc(q2)];
  };

  let low = 0;
  let high = 0.45;
  for (let iter = 0; iter < 34; iter++) {
    const mid = (low + high) / 2;
    const [s1, sx, s2] = evalShin(mid);
    if (s1 + sx + s2 > 1) {
      low = mid;
    } else {
      high = mid;
    }
  }
  const z = (low + high) / 2;
  const [p1, px, p2] = evalShin(z);
  const norm = p1 + px + p2 || 1;
  return { p1: p1 / norm, px: px / norm, p2: p2 / norm, z };
}

/**
 * Ensemble Shin (55%) + Power (45%) pour dé-margeage haute précision 1X2 & Scores Exacts
 */
function devigOddsPower(v1: number, vx: number, v2: number): { p1: number; px: number; p2: number; marginPct: number } {
  const q1 = 1 / v1;
  const qx = 1 / vx;
  const q2 = 1 / v2;
  const sumRaw = q1 + qx + q2;
  const marginPct = Math.max(0, (sumRaw - 1) * 100);

  if (Math.abs(sumRaw - 1) < 1e-4) {
    return { p1: q1, px: qx, p2: q2, marginPct };
  }

  let low = 0.4;
  let high = 2.6;
  for (let iter = 0; iter < 34; iter++) {
    const mid = (low + high) / 2;
    const sum = Math.pow(q1, mid) + Math.pow(qx, mid) + Math.pow(q2, mid);
    if (sum > 1) {
      low = mid;
    } else {
      high = mid;
    }
  }
  const k = (low + high) / 2;
  const pk1 = Math.pow(q1, k);
  const pkx = Math.pow(qx, k);
  const pk2 = Math.pow(q2, k);
  const normPow = pk1 + pkx + pk2 || 1;

  const powP1 = pk1 / normPow;
  const powPX = pkx / normPow;
  const powP2 = pk2 / normPow;

  const shin = devigOddsShin(v1, vx, v2);
  const b1 = 0.55 * shin.p1 + 0.45 * powP1;
  const bx = 0.55 * shin.px + 0.45 * powPX;
  const b2 = 0.55 * shin.p2 + 0.45 * powP2;
  const norm = b1 + bx + b2 || 1;

  return {
    p1: b1 / norm,
    px: bx / norm,
    p2: b2 / norm,
    marginPct,
  };
}

interface LeagueGoalProfile {
  avgGoals: number;
  homeEdge: number;
}

function getLeagueModelProfile(league: string = ''): LeagueGoalProfile {
  const l = league.toLowerCase();
  if (/eredivisie|pays-bas|netherlands/.test(l)) return { avgGoals: 3.10, homeEdge: 0.24 };
  if (/bundesliga|allemagne|germany/.test(l)) return { avgGoals: 3.06, homeEdge: 0.23 };
  if (/mls|austria|switzerland|suisse|norway|norvege|sweden|suede|saudi/.test(l)) return { avgGoals: 3.02, homeEdge: 0.22 };
  if (/champions|ucl|ligue des champions/.test(l)) return { avgGoals: 2.96, homeEdge: 0.21 };
  if (/premier league|england|angleterre/.test(l)) return { avgGoals: 2.90, homeEdge: 0.22 };
  if (/europa|conference/.test(l)) return { avgGoals: 2.82, homeEdge: 0.20 };
  if (/ligue 1|france/.test(l)) return { avgGoals: 2.65, homeEdge: 0.20 };
  if (/serie a|italie|italy/.test(l)) return { avgGoals: 2.58, homeEdge: 0.19 };
  if (/la liga|espagne|spain|primeira|portugal/.test(l)) return { avgGoals: 2.56, homeEdge: 0.21 };
  if (/championship|segunda|serie b/.test(l)) return { avgGoals: 2.54, homeEdge: 0.19 };
  if (/brazil|bresil|argentina|argentine|libertadores/.test(l)) return { avgGoals: 2.46, homeEdge: 0.24 };
  return { avgGoals: 2.72, homeEdge: 0.21 };
}

/**
 * Momentum de forme pondéré par décroissance exponentielle temporelle (Dixon-Coles decay ξ=0.28)
 */
function computeFormMomentum(results?: string[]): number {
  if (!results || results.length === 0) return 0;
  const slice = results.slice(-5).map((r) => String(r).toUpperCase().trim());
  const isFrenchNotation = slice.some((r) => r === 'V' || r === 'N');
  let weighted = 0;
  let totalWeight = 0;
  const len = slice.length;
  slice.forEach((res, idx) => {
    const age = len - 1 - idx; // 0 pour le match le plus récent
    const w = Math.exp(-0.28 * age);
    totalWeight += w;
    if (res === 'W' || res === 'V') {
      weighted += 1.0 * w;
    } else if (res === 'N' || (!isFrenchNotation && res === 'D')) {
      weighted += 0.12 * w;
    } else {
      weighted -= 0.92 * w;
    }
  });
  return totalWeight > 0 ? weighted / totalWeight : 0; // [-0.92 .. +1.0]
}

/**
 * Calcule la matrice Bivariée complète 8x8 (0..7 buts) selon Dixon-Coles + ajustement Zero-Inflated
 */
export function computeBivariateDixonColesMatrix(
  lambda1: number,
  lambda2: number,
  rho: number = -0.12,
  maxGoals: number = 7,
  zeroInflationWeight: number = 0
): {
  cells: ScoreMatrixCell[];
  prob1: number;
  probX: number;
  prob2: number;
  over05: number;
  over15: number;
  over25: number;
  over35: number;
  over45: number;
  bttsYes: number;
} {
  const rawCells: { s1: number; s2: number; rawP: number; outcome: '1' | 'X' | '2' }[] = [];
  let sumP = 0;
  const zip = Math.max(0, Math.min(0.055, zeroInflationWeight));

  for (let s1 = 0; s1 <= maxGoals; s1++) {
    const pHome = poissonPMF(s1, lambda1);
    for (let s2 = 0; s2 <= maxGoals; s2++) {
      let tau = 1.0;
      if (s1 === 0 && s2 === 0) {
        tau = Math.max(0.45, 1 - lambda1 * lambda2 * rho);
      } else if (s1 === 0 && s2 === 1) {
        tau = Math.max(0.45, 1 + lambda1 * rho);
      } else if (s1 === 1 && s2 === 0) {
        tau = Math.max(0.45, 1 + lambda2 * rho);
      } else if (s1 === 1 && s2 === 1) {
        tau = Math.max(0.45, 1 - rho);
      }

      let rawP = Math.max(1e-9, pHome * poissonPMF(s2, lambda2) * tau);
      // Extension Zero-Inflated légère sur 0-0 / 1-0 / 0-1 pour les matchs fermés
      if (zip > 0 && s1 === 0 && s2 === 0) {
        rawP = rawP * (1 - zip) + zip;
      } else if (zip > 0) {
        rawP = rawP * (1 - zip);
      }

      sumP += rawP;
      const outcome: '1' | 'X' | '2' = s1 > s2 ? '1' : s1 < s2 ? '2' : 'X';
      rawCells.push({ s1, s2, rawP, outcome });
    }
  }

  let prob1 = 0;
  let probX = 0;
  let prob2 = 0;
  let over05 = 0;
  let over15 = 0;
  let over25 = 0;
  let over35 = 0;
  let over45 = 0;
  let bttsYes = 0;

  const cells: ScoreMatrixCell[] = rawCells.map((item) => {
    const p = item.rawP / sumP;
    if (item.outcome === '1') prob1 += p;
    else if (item.outcome === 'X') probX += p;
    else prob2 += p;

    const total = item.s1 + item.s2;
    if (total > 0.5) over05 += p;
    if (total > 1.5) over15 += p;
    if (total > 2.5) over25 += p;
    if (total > 3.5) over35 += p;
    if (total > 4.5) over45 += p;
    if (item.s1 > 0 && item.s2 > 0) bttsYes += p;

    const probPercent = parseFloat((p * 100).toFixed(1));
    const fairOdd = Math.max(4.8, Math.min(95, parseFloat(((1 / Math.max(0.01, p)) * 1.06).toFixed(2))));

    return {
      score: `${item.s1} - ${item.s2}`,
      s1: item.s1,
      s2: item.s2,
      probability: p,
      probPercent,
      odd: fairOdd,
      outcome: item.outcome,
    };
  });

  cells.sort((a, b) => b.probability - a.probability);

  return {
    cells,
    prob1,
    probX,
    prob2,
    over05,
    over15,
    over25,
    over35,
    over45,
    bttsYes,
  };
}

/**
 * Calibre itérativement (λ₁, λ₂) par Dixon-Coles & Zero-Inflation afin d'aligner la distribution de Poisson
 * avec les probabilités de marché dé-margées Shin+Power et le profil offensif/défensif des clubs.
 */
function calibrateDixonColesLambdas(
  initL1: number,
  initL2: number,
  targetP1: number,
  targetPX: number,
  targetP2: number,
  rho: number,
  zeroInflationWeight: number = 0
): { lambda1: number; lambda2: number } {
  const initTotal = Math.max(1.2, initL1 + initL2);
  let l1 = Math.max(0.40, Math.min(3.90, initL1));
  let l2 = Math.max(0.32, Math.min(3.50, initL2));
  const targetDiff = targetP1 - targetP2;

  for (let step = 0; step < 24; step++) {
    const sim = computeBivariateDixonColesMatrix(l1, l2, rho, 7, zeroInflationWeight);
    const simDiff = sim.prob1 - sim.prob2;
    const errDiff = targetDiff - simDiff;
    const drawErr = targetPX - sim.probX;

    if (Math.abs(errDiff) < 0.0025 && Math.abs(drawErr) < 0.005) break;

    const delta = Math.max(-0.20, Math.min(0.20, errDiff * 0.78));
    l1 = Math.max(0.40, Math.min(3.90, l1 + delta));
    l2 = Math.max(0.32, Math.min(3.50, l2 - delta));

    // Recalibrage doux de l'intensité totale borné à ±12% autour du prior xG pour garder des scores exacts réalistes
    if (Math.abs(drawErr) > 0.008) {
      const scale = Math.max(0.95, Math.min(1.05, 1 - drawErr * 0.34));
      const nextTotal = (l1 + l2) * scale;
      if (nextTotal >= initTotal * 0.88 && nextTotal <= initTotal * 1.12) {
        l1 = Math.max(0.40, Math.min(3.90, l1 * scale));
        l2 = Math.max(0.32, Math.min(3.50, l2 * scale));
      }
    }
  }

  return {
    lambda1: parseFloat(l1.toFixed(2)),
    lambda2: parseFloat(l2.toFixed(2)),
  };
}

/**
 * Analyse statistique des corners par modèle Gamma-Poisson (Binomiale Négative surdispersée)
 * intégrant le tempo offensif du match (λ₁ + λ₂) et la pression territoriale (|λ₁ - λ₂|).
 */
export function computeCornerAnalysis(
  team1: string,
  team2: string,
  v1: number,
  v2: number,
  overTotal: number = 2.5,
  customLast5CornersT1?: number[],
  customLast5CornersT2?: number[],
  expectedGoalsContext?: { lambda1: number; lambda2: number; league?: string }
): CornerAnalysis {
  const profile1 = getTeamProfile(team1, expectedGoalsContext?.league);
  const profile2 = getTeamProfile(team2, expectedGoalsContext?.league);

  const cornersT1 = customLast5CornersT1 && customLast5CornersT1.length === 5
    ? customLast5CornersT1
    : generateIndividualCorners(team1, profile1.attack, true);

  const cornersT2 = customLast5CornersT2 && customLast5CornersT2.length === 5
    ? customLast5CornersT2
    : generateIndividualCorners(team2, profile2.attack, false);

  const sumT1 = cornersT1.reduce((a, b) => a + b, 0);
  const sumT2 = cornersT2.reduce((a, b) => a + b, 0);
  const baseAvgT1 = sumT1 / 5;
  const baseAvgT2 = sumT2 / 5;

  // Pondération de pression offensive issue du moteur Poisson xG
  const totalXG = expectedGoalsContext ? expectedGoalsContext.lambda1 + expectedGoalsContext.lambda2 : 2.7;
  const dominanceGap = expectedGoalsContext ? Math.abs(expectedGoalsContext.lambda1 - expectedGoalsContext.lambda2) : 0.4;
  const xgTempoBoost = 1 + (totalXG - 2.7) * 0.045 + dominanceGap * 0.03;

  const avgCornersT1 = parseFloat((baseAvgT1 * xgTempoBoost).toFixed(1));
  const avgCornersT2 = parseFloat((baseAvgT2 * xgTempoBoost).toFixed(1));
  const totalExpectedCorners = parseFloat((avgCornersT1 + avgCornersT2).toFixed(1));

  // Mélange 65% Poisson + 35% Binomiale Négative (surdispersion r = 16) pour modéliser P(Total >= 10)
  let pUnder10 = 0;
  for (let k = 0; k < 10; k++) {
    const pPois = poissonPMF(k, totalExpectedCorners);
    const pNB = negativeBinomialPMF(k, totalExpectedCorners, 16);
    pUnder10 += 0.65 * pPois + 0.35 * pNB;
  }

  const over95Prob = Math.min(89, Math.max(16, Math.round((1 - pUnder10) * 100)));
  const under95Prob = 100 - over95Prob;

  const isOver = over95Prob >= 50 || totalExpectedCorners >= 9.6;
  const recommendation: 'PLUS DE 9.5 CORNERS' | 'MOINS DE 9.5 CORNERS' = isOver
    ? 'PLUS DE 9.5 CORNERS'
    : 'MOINS DE 9.5 CORNERS';
  const trend: 'OVER_9_5' | 'UNDER_9_5' = isOver ? 'OVER_9_5' : 'UNDER_9_5';
  const confidencePercent = isOver ? over95Prob : under95Prob;

  const summary = isOver
    ? `Projection Gamma-Poisson de ${totalExpectedCorners} corners (pression xG ${totalXG.toFixed(1)} · dépasse le seuil de 9.5 corners).`
    : `Projection Gamma-Poisson de ${totalExpectedCorners} corners (rythme modéré · inférieur au seuil de 9.5 corners).`;

  return {
    last5CornersT1: cornersT1,
    last5CornersT2: cornersT2,
    avgCornersT1,
    avgCornersT2,
    totalExpectedCorners,
    recommendation,
    trend,
    over95Prob,
    under95Prob,
    confidencePercent,
    summary,
  };
}

export function analyzeOddsVolatility(odds?: Odds, isLive: boolean = false): OddsVolatilityInfo {
  if (!odds) {
    return {
      hasOpeningData: false,
      level: 'STABLE',
      maxShiftPct: 0,
      probShiftPct: 0,
      shiftedOutcome: '1',
      penaltyRiskDelta: 0,
      isPenaltyAlert: false,
      alertTitle: 'Volatilité des Cotes : Stable',
      alertMessage: 'Aucune variation anormale détectée entre l’ouverture et le marché actuel.',
    };
  }

  const pairs: Array<{ outcome: '1' | 'X' | '2'; open?: number; curr?: number }> = [
    { outcome: '1', open: odds.openingV1, curr: odds.v1 },
    { outcome: 'X', open: odds.openingVx, curr: odds.vx },
    { outcome: '2', open: odds.openingV2, curr: odds.v2 },
  ];

  let hasOpeningData = false;
  let maxShiftPct = 0;
  let maxProbShiftPct = 0;
  let shiftedOutcome: '1' | 'X' | '2' = '1';
  let bestOpen: number | undefined;
  let bestCurr: number | undefined;

  for (const p of pairs) {
    if (
      typeof p.open === 'number' &&
      typeof p.curr === 'number' &&
      Number.isFinite(p.open) &&
      Number.isFinite(p.curr) &&
      p.open > 1.01 &&
      p.curr > 1.01
    ) {
      hasOpeningData = true;
      const shiftPct = (Math.abs(p.curr - p.open) / p.open) * 100;
      const probShiftPct = Math.abs(1 / p.curr - 1 / p.open) * 100;
      if (shiftPct > maxShiftPct || (shiftPct === maxShiftPct && probShiftPct > maxProbShiftPct)) {
        maxShiftPct = shiftPct;
        maxProbShiftPct = probShiftPct;
        shiftedOutcome = p.outcome;
        bestOpen = p.open;
        bestCurr = p.curr;
      }
    }
  }

  const roundedShift = parseFloat(maxShiftPct.toFixed(1));
  const roundedProbShift = parseFloat(maxProbShiftPct.toFixed(1));

  if (!hasOpeningData) {
    return {
      hasOpeningData: false,
      level: 'STABLE',
      maxShiftPct: 0,
      probShiftPct: 0,
      shiftedOutcome: '1',
      penaltyRiskDelta: 0,
      isPenaltyAlert: false,
      alertTitle: 'Volatilité des Cotes : Normale',
      alertMessage: 'Cotes d’ouverture alignées avec la cotation courante.',
    };
  }

  const isHigh = isLive
    ? roundedShift >= 8.5 || roundedProbShift >= 4.0
    : roundedShift >= 11.0 || roundedProbShift >= 5.0;
  const isModerate = !isHigh && (roundedShift >= 5.0 || roundedProbShift >= 2.5);

  const level: OddsVolatilityInfo['level'] = isHigh ? 'HIGH' : isModerate ? 'MODERATE' : 'STABLE';
  const penaltyRiskDelta = isHigh
    ? Math.min(18, Math.max(6, Math.round(roundedShift * 0.45)))
    : isModerate
    ? Math.min(5, Math.max(2, Math.round(roundedShift * 0.35)))
    : 0;

  const outcomeLabel = shiftedOutcome === '1' ? 'V1' : shiftedOutcome === '2' ? 'V2' : 'Nul (X)';
  const moveLabel =
    bestOpen !== undefined && bestCurr !== undefined
      ? `${outcomeLabel} : ${bestOpen.toFixed(2)} → ${bestCurr.toFixed(2)}`
      : outcomeLabel;

  const alertTitle = isHigh
    ? `Alerte Volatilité · Écart ${roundedShift}% (${isLive ? 'Ouverture → Direct' : 'Ouverture → Actuel'})`
    : isModerate
    ? `Volatilité Modérée · ${roundedShift}% (${moveLabel})`
    : `Volatilité des Cotes : Stable (${roundedShift}%)`;

  const alertMessage = isHigh
    ? `Forte tension détectée (${moveLabel}, ±${roundedProbShift} pts de probabilité). Risque accru de penalty (+${penaltyRiskDelta}%), fautes tactiques ou fait de jeu majeur.`
    : isModerate
    ? `Mouvement notable sur ${moveLabel} (±${roundedProbShift} pts) : vigilance modérée sur la surface de réparation.`
    : `Marché stable (${moveLabel}) : aucune anomalie entre l’ouverture et la cote actuelle.`;

  return {
    hasOpeningData: true,
    level,
    maxShiftPct: roundedShift,
    probShiftPct: roundedProbShift,
    shiftedOutcome,
    openingOdd: bestOpen,
    currentOdd: bestCurr,
    penaltyRiskDelta,
    isPenaltyAlert: isHigh,
    alertTitle,
    alertMessage,
  };
}

/**
 * Modèle Poisson dédié aux Penaltys :
 * Calcule l'espérance λ_penalty et la probabilité exacte ≥ 1 penalty
 * selon la pondération des tirs cadrés, des fautes, de la sensibilité globale et de la pression dans la surface.
 */
export function computePenaltyPrediction(
  team1: string,
  team2: string,
  lambda1: number,
  lambda2: number,
  context?: {
    league?: string;
    shotsOnTargetT1?: number;
    shotsOnTargetT2?: number;
    foulsT1?: number;
    foulsT2?: number;
    advancedConfig?: Partial<PoissonAdvancedConfig>;
    oddsVolatility?: OddsVolatilityInfo;
  }
): PenaltyPrediction {
  const cfg = context?.advancedConfig
    ? sanitizePoissonConfig({ ...activePoissonConfig, ...context.advancedConfig })
    : getGlobalPoissonConfig();

  const profile1 = getTeamProfile(team1, context?.league);
  const profile2 = getTeamProfile(team2, context?.league);

  const tempoSot1 = profile1.tempo === 'RAPIDE' ? 0.55 : profile1.tempo === 'DEFENSIF' ? -0.35 : 0.05;
  const tempoSot2 = profile2.tempo === 'RAPIDE' ? 0.50 : profile2.tempo === 'DEFENSIF' ? -0.35 : 0.05;

  const projectedShotsOnTargetT1 = typeof context?.shotsOnTargetT1 === 'number' && Number.isFinite(context.shotsOnTargetT1)
    ? parseFloat(Math.max(0.5, context.shotsOnTargetT1).toFixed(1))
    : parseFloat(Math.max(1.8, Math.min(9.5, 2.2 + lambda1 * 1.85 + (profile1.attack - 76) * 0.045 + tempoSot1)).toFixed(1));

  const projectedShotsOnTargetT2 = typeof context?.shotsOnTargetT2 === 'number' && Number.isFinite(context.shotsOnTargetT2)
    ? parseFloat(Math.max(0.5, context.shotsOnTargetT2).toFixed(1))
    : parseFloat(Math.max(1.5, Math.min(9.0, 2.0 + lambda2 * 1.80 + (profile2.attack - 76) * 0.045 + tempoSot2)).toFixed(1));

  const tempoFoul1 = profile1.tempo === 'DEFENSIF' ? 1.4 : profile1.tempo === 'RAPIDE' ? 0.45 : 0.8;
  const tempoFoul2 = profile2.tempo === 'DEFENSIF' ? 1.5 : profile2.tempo === 'RAPIDE' ? 0.45 : 0.8;

  const projectedFoulsT1 = typeof context?.foulsT1 === 'number' && Number.isFinite(context.foulsT1)
    ? parseFloat(Math.max(3, context.foulsT1).toFixed(1))
    : parseFloat(Math.max(6.5, Math.min(18.5, 10.4 + (82 - profile1.defense) * 0.08 + tempoFoul1 + Math.max(0, lambda2 - lambda1) * 0.95)).toFixed(1));

  const projectedFoulsT2 = typeof context?.foulsT2 === 'number' && Number.isFinite(context.foulsT2)
    ? parseFloat(Math.max(3, context.foulsT2).toFixed(1))
    : parseFloat(Math.max(6.5, Math.min(19.0, 10.7 + (82 - profile2.defense) * 0.08 + tempoFoul2 + Math.max(0, lambda1 - lambda2) * 1.10)).toFixed(1));

  const sotPressure = (projectedShotsOnTargetT1 + projectedShotsOnTargetT2) / 9.2;
  const foulsPressure = (projectedFoulsT1 + projectedFoulsT2) / 22.8;
  const boxGap = Math.abs(lambda1 - lambda2) / 2.6;

  const sotContribution = sotPressure * 0.46 * cfg.shotsOnTargetWeight;
  const foulsContribution = foulsPressure * 0.44 * cfg.foulsWeight;
  const boxContribution = boxGap * 0.28 * cfg.boxDominanceBoost;

  const volatilityMultiplier = context?.oddsVolatility?.isPenaltyAlert
    ? 1 + Math.min(0.28, context.oddsVolatility.penaltyRiskDelta * 0.018)
    : 1;

  const combinedFactor = Math.max(0.28, sotContribution + foulsContribution + boxContribution);
  const lambdaPenalty = parseFloat(
    Math.max(0.08, Math.min(1.28, 0.28 * cfg.penaltySensitivity * combinedFactor * volatilityMultiplier)).toFixed(3)
  );

  // Probabilité Poisson exacte d'avoir au moins 1 penalty : P(K >= 1) = 1 - e^(-λ_penalty)
  const penaltyYesProb = Math.min(72, Math.max(8, Math.round((1 - Math.exp(-lambdaPenalty)) * 100)));
  const penaltyNoProb = 100 - penaltyYesProb;
  const fairOddYes = Math.max(1.35, parseFloat(((1 / (penaltyYesProb / 100)) * 1.05).toFixed(2)));

  // Part de penalty obtenue par chaque équipe (tirs cadrés propres × fautes adverses)
  const w1 = Math.max(1, projectedShotsOnTargetT1 * (0.6 + projectedFoulsT2 * 0.1) * (1 + Math.max(0, lambda1 - lambda2) * 0.15));
  const w2 = Math.max(1, projectedShotsOnTargetT2 * (0.6 + projectedFoulsT1 * 0.1) * (1 + Math.max(0, lambda2 - lambda1) * 0.15));
  const team1PenaltyShare = Math.round((w1 / (w1 + w2)) * 100);
  const team2PenaltyShare = 100 - team1PenaltyShare;

  const recommendation: PenaltyPrediction['recommendation'] =
    penaltyYesProb >= 40
      ? 'PENALTY PROBABLE (OUI)'
      : penaltyYesProb >= 28
      ? 'RISQUE MODÉRÉ'
      : 'PENALTY PEU PROBABLE (NON)';

  const confidencePercent = penaltyYesProb >= 40
    ? Math.min(89, 55 + Math.round(penaltyYesProb * 0.55))
    : penaltyYesProb < 28
    ? Math.min(88, penaltyNoProb)
    : 64;

  const volNote = context?.oddsVolatility?.isPenaltyAlert
    ? ` · Volatilité cotes +${context.oddsVolatility.maxShiftPct}% (risque accru)`
    : '';
  const summary = `λ penalty ${lambdaPenalty.toFixed(2)} · Tirs cadrés projetés ${projectedShotsOnTargetT1}/${projectedShotsOnTargetT2} (×${cfg.shotsOnTargetWeight.toFixed(2)}) · Fautes ${projectedFoulsT1}/${projectedFoulsT2} (×${cfg.foulsWeight.toFixed(2)})${volNote}.`;

  return {
    lambdaPenalty,
    penaltyYesProb,
    penaltyNoProb,
    team1PenaltyShare,
    team2PenaltyShare,
    projectedShotsOnTargetT1,
    projectedShotsOnTargetT2,
    projectedFoulsT1,
    projectedFoulsT2,
    recommendation,
    confidencePercent,
    fairOddYes,
    appliedWeights: {
      shotsOnTargetWeight: cfg.shotsOnTargetWeight,
      foulsWeight: cfg.foulsWeight,
      penaltySensitivity: cfg.penaltySensitivity,
      boxDominanceBoost: cfg.boxDominanceBoost,
    },
    summary,
  };
}

/**
 * Calcul algorithmique DENJXZ12 BET — Poisson v6.0 Pro :
 * - Dé-margeage Power/Shin 1X2
 * - Calibration itérative (λ₁, λ₂) par ligue, clubs, tempo, forme et H2H
 * - Matrice Bivariée Dixon-Coles 8×8 à corrélation ρ adaptative
 * - Prédiction Mi-Temps conditionnelle (MT ≤ FT)
 * - Over/Under (+1.5, +2.5, +3.5), BTTS et Corners Gamma-Poisson
 */
export function computeDENJXZ12BetPrediction(
  team1: string,
  team2: string,
  v1Input: number,
  vxInput: number = 3.30,
  v2Input: number = 2.80,
  overTotalInput: number = 2.5,
  last5CornersT1?: number[],
  last5CornersT2?: number[],
  matchContext?: PoissonMatchContext
): FootballAnalysisResult {
  const rawNumV1 = Number(v1Input);
  const rawNumVx = Number(vxInput);
  const rawNumV2 = Number(v2Input);
  const hasValidOddsInput =
    Number.isFinite(rawNumV1) &&
    rawNumV1 > 1.01 &&
    Number.isFinite(rawNumVx) &&
    rawNumVx > 1.01 &&
    Number.isFinite(rawNumV2) &&
    rawNumV2 > 1.01;
  const hasExplicitRealStats = Boolean(
    (matchContext?.last5ResultsT1 && matchContext.last5ResultsT1.length >= 3) ||
      (matchContext?.last5ResultsT2 && matchContext.last5ResultsT2.length >= 3) ||
      (matchContext?.headToHead && matchContext.headToHead.length > 0) ||
      (last5CornersT1 && last5CornersT1.length >= 3) ||
      (last5CornersT2 && last5CornersT2.length >= 3) ||
      typeof matchContext?.shotsOnTargetT1 === 'number' ||
      typeof matchContext?.shotsOnTargetT2 === 'number'
  );

  // Refuser d'inventer un pronostic lorsqu'aucune cote valide ni statistique réelle n'est disponible
  if ((!hasValidOddsInput && !hasExplicitRealStats) || (matchContext?.hasRealOdds === false && !hasExplicitRealStats)) {
    const emptyPenalty = computePenaltyPrediction(team1, team2, 0, 0, {
      league: matchContext?.league,
      advancedConfig: matchContext?.advancedConfig,
    });
    const emptyScore: ExactScoreProb = { score: 'N/D', probPercent: 0, odd: 0, isTop: true };
    const msg =
      'Données insuffisantes : cotes réelles, forme récente et confrontations directes indisponibles pour produire un pronostic fiable.';
    return {
      v1: 0,
      vx: 0,
      v2: 0,
      overTotal: overTotalInput,
      poissonVersion: POISSON_ENGINE_VERSION,
      lambda1: 0,
      lambda2: 0,
      totalExpectedGoals: 0,
      rhoUsed: 0,
      marketMarginPercent: 0,
      bookmakerMarginPercent: 0,
      rawProb1: 0,
      rawProbX: 0,
      rawProb2: 0,
      realFairProb1: 0,
      realFairProbX: 0,
      realFairProb2: 0,
      fairOdds1: 0,
      fairOddsX: 0,
      fairOdds2: 0,
      doubleChance1XProb: 0,
      doubleChanceX2Prob: 0,
      doubleChance12Prob: 0,
      over25ProbPercent: 0,
      recommendedBet: 'Données insuffisantes',
      confidencePercent: 0,
      riskLevel: 'RISQUE',
      mathFormulaExplanation: msg,
      reliabilityScore: 0,
      reliabilityTier: 'FIABLE',
      reliabilityBadge: '⚠️ DONNÉES INSUFFISANTES',
      reliabilityLabel: 'Analyse insuffisante',
      predictedHalfTime: 'N/D',
      predictedFullTime: 'N/D',
      secondaryBet: {
        label: 'Données insuffisantes',
        odd: 0,
        confidence: 0,
        reliabilityLabel: 'Analyse insuffisante',
      },
      keyFactors: [
        'Cotes 1X2 valides indisponibles',
        'Historique récent (5 à 10 matchs) et H2H absents',
        'Aucun pronostic généré pour éviter toute donnée fabriquée',
      ],
      xGDifferential: 0,
      safeAlternative: {
        bet: 'Données insuffisantes',
        odd: 0,
        confidence: 0,
        label: 'Analyse insuffisante',
      },
      safetyBet: 'Données insuffisantes',
      safetyOdd: 0,
      safetyConfidence: 0,
      isValueBet: false,
      expectedValue: 0,
      primaryBetOdd: 0,
      winProbability: {
        favoriteTeam: 'Indéterminé',
        favoriteOutcome: 'X',
        winProbPercent: 0,
        probT1: 0,
        probDraw: 0,
        probT2: 0,
        gaugePercent: 0,
        summary: 'Données insuffisantes pour déterminer un favori.',
      },
      probableScores: [],
      scoreMatrix: [],
      topExactScore: emptyScore,
      exactScoreDetails: {
        topScore: { ...emptyScore, outcome: 'X' },
        halfTimeScore: { score: 'N/D', probPercent: 0, odd: 0 },
        secondHalfScore: 'N/D',
        halfTimeFullTime: { label: 'N/D', probPercent: 0, odd: 0 },
        goalDiffLabel: 'Donnée indisponible',
        dominantGoalBand: { key: '2-3', label: 'Donnée indisponible', probPercent: 0 },
        goalBands: [],
        top3CombinedProb: 0,
        top5CombinedProb: 0,
        precisionTier: 'OUVERT',
        outcomeTopScores: { home: null, draw: null, away: null },
        matrix5x5: [],
        precisionFactors: [msg],
      },
      overUnder: {
        over15Prob: 0,
        under15Prob: 0,
        over25Prob: 0,
        under25Prob: 0,
        over35Prob: 0,
        under35Prob: 0,
        recommended: 'Données insuffisantes',
        recommendedProb: 0,
      },
      btts: {
        yesProb: 0,
        noProb: 0,
        recommendation: 'NON',
        label: 'Données insuffisantes',
        oddYes: 0,
        oddNo: 0,
      },
      corners: {
        last5CornersT1: [],
        last5CornersT2: [],
        avgCornersT1: 0,
        avgCornersT2: 0,
        totalExpectedCorners: 0,
        recommendation: 'MOINS DE 9.5 CORNERS',
        trend: 'UNDER_9_5',
        over95Prob: 0,
        under95Prob: 0,
        confidencePercent: 0,
        summary: 'Données insuffisantes pour estimer le marché des corners.',
      },
      penaltyPrediction: emptyPenalty,
      isAiCertified: false,
      certificationReason: msg,
      victoireWinner: {
        predicted: 'Données insuffisantes',
        probPercent: 0,
        fairOdd: 0,
      },
      insufficientData: true,
      dataSufficiencyLabel: 'Analyse insuffisante — données fiables manquantes',
      marketComparisons: [],
    };
  }

  const v1 = hasValidOddsInput ? rawNumV1 : 2.20;
  const vx = hasValidOddsInput ? rawNumVx : 3.30;
  const v2 = hasValidOddsInput ? rawNumV2 : 3.10;

  // 1. Probabilités implicites brutes & Dé-margeage Power/Shin (sans biais favori/outsider)
  const rawP1 = 1 / v1;
  const rawPX = 1 / vx;
  const rawP2 = 1 / v2;

  const devigged = devigOddsPower(v1, vx, v2);
  const marginFormatted = parseFloat(devigged.marginPct.toFixed(2));

  const realFairProb1 = devigged.p1 * 100;
  const realFairProbX = devigged.px * 100;
  const realFairProb2 = devigged.p2 * 100;

  // 2. Profils clubs, ligue, tempo, forme exponentielle, ligne O/U et H2H pondéré
  const league = matchContext?.league || '';
  const profile1 = getTeamProfile(team1, league);
  const profile2 = getTeamProfile(team2, league);

  const leagueProfile = getLeagueModelProfile(league);
  const leagueBaseline = leagueProfile.avgGoals;
  const tempoFactor = (profile1.tempo === 'RAPIDE' && profile2.tempo === 'RAPIDE') ? 1.13
    : (profile1.tempo === 'RAPIDE' || profile2.tempo === 'RAPIDE') ? 1.05
    : (profile1.tempo === 'DEFENSIF' && profile2.tempo === 'DEFENSIF') ? 0.86
    : (profile1.tempo === 'DEFENSIF' || profile2.tempo === 'DEFENSIF') ? 0.93
    : 1.0;

  // Influence de la forme récente (décroissance exponentielle) et des confrontations directes (H2H)
  const form1 = computeFormMomentum(matchContext?.last5ResultsT1);
  const form2 = computeFormMomentum(matchContext?.last5ResultsT2);
  const formMult1 = 1 + form1 * 0.095;
  const formMult2 = 1 + form2 * 0.095;

  let h2hTotalGoalsAvg = leagueBaseline;
  let h2hTeam1Share = 0.52;
  if (matchContext?.headToHead && matchContext.headToHead.length > 0) {
    let wSum = 0;
    let wTotalGoals = 0;
    let wT1Goals = 0;
    let wT2Goals = 0;
    matchContext.headToHead.forEach((m, idx) => {
      const w = Math.exp(-0.22 * idx);
      const g1 = Math.max(0, Number(m.homeScore) || 0);
      const g2 = Math.max(0, Number(m.awayScore) || 0);
      wSum += w;
      wTotalGoals += (g1 + g2) * w;
      wT1Goals += g1 * w;
      wT2Goals += g2 * w;
    });
    if (wSum > 0) {
      h2hTotalGoalsAvg = wTotalGoals / wSum;
      const totDir = wT1Goals + wT2Goals;
      if (totDir > 0) {
        h2hTeam1Share = wT1Goals / totDir;
      }
    }
  }
  const h2hIntensityBlend = matchContext?.headToHead?.length
    ? (0.82 * leagueBaseline + 0.18 * Math.max(1.4, Math.min(4.2, h2hTotalGoalsAvg)))
    : leagueBaseline;

  // Ancrage sur la ligne Over/Under du marché si disponible et différente de 2.5
  const validOverLine = Number.isFinite(overTotalInput) && overTotalInput >= 1.75 && overTotalInput <= 4.25
    ? overTotalInput
    : 2.5;
  const marketTempoPrior = validOverLine !== 2.5
    ? 0.75 * h2hIntensityBlend + 0.25 * validOverLine
    : h2hIntensityBlend;

  const p1Ratio = (realFairProb1 + 3.5) / (realFairProb2 + 3.5);
  const baseTotalGoals = marketTempoPrior * tempoFactor;
  const h2hEdgeShift = matchContext?.headToHead?.length ? (h2hTeam1Share - 0.5) * 0.14 : 0;

  const baseLambda1 =
    (((p1Ratio / (p1Ratio + 1)) * baseTotalGoals + leagueProfile.homeEdge + h2hEdgeShift) *
      (profile1.attack / 76) *
      (80 / profile2.defense)) *
    formMult1;
  const baseLambda2 =
    (((1 / (p1Ratio + 1)) * baseTotalGoals - 0.08 - h2hEdgeShift) *
      (profile2.attack / 76) *
      (80 / profile1.defense)) *
    formMult2;

  // Pondération dynamique des penaltys selon les tirs cadrés & fautes configurés (impact mesuré sur xG)
  const prelimPenalty = computePenaltyPrediction(team1, team2, baseLambda1, baseLambda2, {
    league,
    shotsOnTargetT1: matchContext?.shotsOnTargetT1,
    shotsOnTargetT2: matchContext?.shotsOnTargetT2,
    foulsT1: matchContext?.foulsT1,
    foulsT2: matchContext?.foulsT2,
    advancedConfig: matchContext?.advancedConfig,
  });
  const penaltyXgDelta = (prelimPenalty.lambdaPenalty - 0.30) * 0.76 * 0.35;
  const rawLambda1 = Math.max(0.35, baseLambda1 + penaltyXgDelta * (prelimPenalty.team1PenaltyShare / 100));
  const rawLambda2 = Math.max(0.30, baseLambda2 + penaltyXgDelta * (prelimPenalty.team2PenaltyShare / 100));

  // Corrélation adaptative de Dixon-Coles ρ & Zero-Inflation pour matchs fermés/équilibrés
  const prelimTotal = rawLambda1 + rawLambda2;
  const rhoUsed = parseFloat(Math.max(-0.165, Math.min(-0.065, -0.145 + (prelimTotal - 2.5) * 0.032)).toFixed(3));
  const zipWeight =
    prelimTotal < 2.35 && (tempoFactor <= 0.95 || devigged.px >= 0.29)
      ? parseFloat(Math.min(0.042, Math.max(0.01, (2.40 - prelimTotal) * 0.045)).toFixed(4))
      : 0;

  // Calibration itérative (λ₁, λ₂) synchronisée avec le modèle Dixon-Coles et les probabilités dé-margées Shin+Power
  const calibrated = calibrateDixonColesLambdas(
    rawLambda1,
    rawLambda2,
    devigged.p1,
    devigged.px,
    devigged.p2,
    rhoUsed,
    zipWeight
  );
  const lambda1 = calibrated.lambda1;
  const lambda2 = calibrated.lambda2;
  const expectedTotalGoals = parseFloat((lambda1 + lambda2).toFixed(2));

  const penaltyPrediction = computePenaltyPrediction(team1, team2, lambda1, lambda2, {
    league,
    shotsOnTargetT1: matchContext?.shotsOnTargetT1,
    shotsOnTargetT2: matchContext?.shotsOnTargetT2,
    foulsT1: matchContext?.foulsT1,
    foulsT2: matchContext?.foulsT2,
    advancedConfig: matchContext?.advancedConfig,
  });

  // 3. Matrice Bivariée complète 8×8 (0..7 buts) avec Zero-Inflation adaptative
  const matrixResult = computeBivariateDixonColesMatrix(lambda1, lambda2, rhoUsed, 7, zipWeight);

  // Fusion bayésienne pondérée (72% marché dé-margé Shin/Power + 28% modèle Dixon-Coles 8×8)
  const blendedP1 = 0.72 * devigged.p1 + 0.28 * matrixResult.prob1;
  const blendedPX = 0.72 * devigged.px + 0.28 * matrixResult.probX;
  const blendedP2 = 0.72 * devigged.p2 + 0.28 * matrixResult.prob2;
  const normBlend = blendedP1 + blendedPX + blendedP2 || 1;

  const finalP1 = blendedP1 / normBlend;
  const finalPX = blendedPX / normBlend;
  const finalP2 = blendedP2 / normBlend;

  const fairProb1Round = Math.round(finalP1 * 100);
  const fairProbXRound = Math.round(finalPX * 100);
  const fairProb2Round = Math.max(1, 100 - fairProb1Round - fairProbXRound);

  // Cotes équitables pures sans marge
  const fairOdds1 = parseFloat((1 / Math.max(0.02, finalP1)).toFixed(2));
  const fairOddsX = parseFloat((1 / Math.max(0.02, finalPX)).toFixed(2));
  const fairOdds2 = parseFloat((1 / Math.max(0.02, finalP2)).toFixed(2));

  // Doubles Chances réelles
  const dc1X = Math.min(97, Math.round((finalP1 + finalPX) * 100));
  const dcX2 = Math.min(97, Math.round((finalPX + finalP2) * 100));
  const dc12 = Math.min(97, Math.round((finalP1 + finalP2) * 100));

  // 4. Scores exacts probables haute précision calibrés depuis la matrice 8×8
  // Si un favori domine nettement (>= 50% ou écart xG >= 0.55) et que deux scores sont proches (<= 1.2%), aligner le score favori
  const dominantOutcome: '1' | '2' | null =
    finalP1 >= 0.50 || lambda1 - lambda2 >= 0.55
      ? '1'
      : finalP2 >= 0.50 || lambda2 - lambda1 >= 0.55
      ? '2'
      : null;
  const sortedForTop = [...matrixResult.cells];
  if (dominantOutcome && sortedForTop.length > 1 && sortedForTop[0].outcome !== dominantOutcome) {
    const altIdx = sortedForTop.findIndex(
      (c) =>
        c.outcome === dominantOutcome &&
        sortedForTop[0].probability - c.probability <= 0.012
    );
    if (altIdx > 0) {
      const [promoted] = sortedForTop.splice(altIdx, 1);
      sortedForTop.unshift(promoted);
    }
  }

  const probableScores: ExactScoreProb[] = sortedForTop.slice(0, 8).map((cell, idx) => ({
    score: cell.score,
    probPercent: parseFloat(cell.probPercent.toFixed(1)),
    odd: cell.odd,
    isTop: idx === 0,
  }));

  const topExactCell = sortedForTop[0] || {
    score: '1 - 0',
    s1: 1,
    s2: 0,
    probability: 0.125,
    probPercent: 12.5,
    odd: 7.4,
    outcome: '1' as const,
  };
  const topExactScore: ExactScoreProb = probableScores[0] || {
    score: '1 - 0',
    probPercent: 12.5,
    odd: 7.4,
    isTop: true,
  };

  // 5. Over / Under Buts exacts issus de la matrice 8×8 (aucune inflation artificielle)
  const over15Prob = Math.min(99, Math.max(1, Math.round(matrixResult.over15 * 100)));
  const under15Prob = 100 - over15Prob;

  const over25Prob = Math.min(99, Math.max(1, Math.round(matrixResult.over25 * 100)));
  const under25Prob = 100 - over25Prob;

  const over35Prob = Math.min(99, Math.max(1, Math.round(matrixResult.over35 * 100)));
  const under35Prob = 100 - over35Prob;

  // Sélection Over/Under neutre basée sur la probabilité exacte et l'écart à 50%
  const ouChoices: Array<{ label: string; prob: number }> = [
    { label: 'Plus de 3.5 Buts', prob: over35Prob },
    { label: 'Plus de 2.5 Buts', prob: over25Prob },
    { label: 'Moins de 2.5 Buts', prob: under25Prob },
    { label: 'Moins de 3.5 Buts', prob: under35Prob },
  ];
  const strongOuChoice = [...ouChoices].sort((a, b) => {
    const scoreA = a.prob >= 54 ? a.prob - (a.label === 'Moins de 3.5 Buts' && a.prob > 82 ? 12 : 0) : a.prob - 20;
    const scoreB = b.prob >= 54 ? b.prob - (b.label === 'Moins de 3.5 Buts' && b.prob > 82 ? 12 : 0) : b.prob - 20;
    return scoreB - scoreA;
  })[0];
  const recOverUnder = strongOuChoice.label;
  const recOverUnderProb = strongOuChoice.prob;

  const overUnder: OverUnderMarket = {
    over15Prob,
    under15Prob,
    over25Prob,
    under25Prob,
    over35Prob,
    under35Prob,
    recommended: recOverUnder,
    recommendedProb: recOverUnderProb,
  };

  // 6. Deux Équipes Marquent (BTTS) exactement dérivé de la matrice 8×8 (sans biais ni plafond trompeur)
  const bttsYesProb = Math.min(99, Math.max(1, Math.round(matrixResult.bttsYes * 100)));
  const bttsNoProb = 100 - bttsYesProb;
  const bttsRecommendation: 'OUI' | 'NON' = bttsYesProb >= 50 ? 'OUI' : 'NON';
  const bttsOddYes = parseFloat((1 / Math.max(0.05, (bttsYesProb / 100) * 1.05)).toFixed(2));
  const bttsOddNo = parseFloat((1 / Math.max(0.05, (bttsNoProb / 100) * 1.05)).toFixed(2));

  const btts: BTTSMarket = {
    yesProb: bttsYesProb,
    noProb: bttsNoProb,
    recommendation: bttsRecommendation,
    label: `Les 2 équipes marquent : ${bttsRecommendation}`,
    oddYes: Math.max(1.08, bttsOddYes),
    oddNo: Math.max(1.08, bttsOddNo),
  };

  // 7. Win Probability & Favori
  let favoriteTeam = team1;
  let favoriteOutcome: '1' | 'X' | '2' = '1';
  let winProbPercent = fairProb1Round;

  if (fairProb1Round >= fairProb2Round && fairProb1Round >= fairProbXRound) {
    favoriteTeam = team1;
    favoriteOutcome = '1';
    winProbPercent = fairProb1Round;
  } else if (fairProb2Round >= fairProb1Round && fairProb2Round >= fairProbXRound) {
    favoriteTeam = team2;
    favoriteOutcome = '2';
    winProbPercent = fairProb2Round;
  } else {
    favoriteTeam = 'Match Nul';
    favoriteOutcome = 'X';
    winProbPercent = fairProbXRound;
  }

  const winProbability: WinProbabilityData = {
    favoriteTeam,
    favoriteOutcome,
    winProbPercent,
    probT1: fairProb1Round,
    probDraw: fairProbXRound,
    probT2: fairProb2Round,
    gaugePercent: winProbPercent,
    summary: `${favoriteTeam} favori (${winProbPercent}% de chances de victoire)`,
  };

  const victoireWinner = {
    predicted: favoriteOutcome === '1' ? `Victoire ${team1}` : favoriteOutcome === '2' ? `Victoire ${team2}` : 'Match Nul',
    probPercent: winProbPercent,
    fairOdd: favoriteOutcome === '1' ? fairOdds1 : favoriteOutcome === '2' ? fairOdds2 : fairOddsX,
  };

  // 8. Score Mi-Temps (MT), 2ème Mi-Temps & Scénario MT/FT haute précision
  const ftParts = (topExactScore.score || '2 - 1').split('-').map((s) => parseInt(s.trim(), 10));
  const ftT1 = isNaN(ftParts[0]) ? 1 : ftParts[0];
  const ftT2 = isNaN(ftParts[1]) ? 0 : ftParts[1];
  const predictedFullTime = `${ftT1}-${ftT2}`;

  const htShare = expectedTotalGoals >= 2.8 ? 0.445 : 0.415;
  const htLambda1 = lambda1 * htShare;
  const htLambda2 = lambda2 * htShare;
  const shLambda1 = Math.max(0.18, lambda1 - htLambda1);
  const shLambda2 = Math.max(0.18, lambda2 - htLambda2);

  let htSumNorm = 0;
  for (let h1 = 0; h1 <= 5; h1++) {
    for (let h2 = 0; h2 <= 5; h2++) {
      htSumNorm += poissonPMF(h1, htLambda1) * poissonPMF(h2, htLambda2);
    }
  }
  const htNormSafe = htSumNorm || 1;

  let bestHt1 = 0;
  let bestHt2 = 0;
  let bestHtJointProb = -1;
  let bestHtMarginalProb = 0;

  for (let h1 = 0; h1 <= ftT1; h1++) {
    for (let h2 = 0; h2 <= ftT2; h2++) {
      const pHT = (poissonPMF(h1, htLambda1) * poissonPMF(h2, htLambda2)) / htNormSafe;
      const pSH = poissonPMF(ftT1 - h1, shLambda1) * poissonPMF(ftT2 - h2, shLambda2);
      const joint = pHT * pSH;
      if (joint > bestHtJointProb) {
        bestHtJointProb = joint;
        bestHtMarginalProb = pHT;
        bestHt1 = h1;
        bestHt2 = h2;
      }
    }
  }
  const predictedHalfTime = `${bestHt1}-${bestHt2}`;
  const secondHalfScore = `${Math.max(0, ftT1 - bestHt1)}-${Math.max(0, ftT2 - bestHt2)}`;
  const htProbPercent = parseFloat(Math.max(4, Math.min(62, bestHtMarginalProb * 100)).toFixed(1));
  const htFairOdd = parseFloat(Math.max(2.1, Math.min(18, (1 / Math.max(0.05, bestHtMarginalProb)) * 1.05)).toFixed(2));

  // Probabilité conjointe MT/FT la plus cohérente
  const htFtCondProb = Math.min(
    topExactCell.probability,
    Math.max(0.015, topExactCell.probability * Math.max(0.32, Math.min(0.68, bestHtMarginalProb * 1.65)))
  );
  const htFtProbPercent = parseFloat((htFtCondProb * 100).toFixed(1));
  const htFtFairOdd = parseFloat(Math.max(4.5, Math.min(65, (1 / Math.max(0.015, htFtCondProb)) * 1.06)).toFixed(2));

  // Tranches de buts exactes depuis la matrice 8×8
  let pGoals01 = 0;
  let pGoals23 = 0;
  let pGoals4p = 0;
  for (const cell of matrixResult.cells) {
    const tot = cell.s1 + cell.s2;
    if (tot <= 1) pGoals01 += cell.probability;
    else if (tot <= 3) pGoals23 += cell.probability;
    else pGoals4p += cell.probability;
  }
  const band01Pct = Math.round(pGoals01 * 100);
  const band23Pct = Math.round(pGoals23 * 100);
  const band4pPct = Math.max(1, 100 - band01Pct - band23Pct);
  const goalBands: ExactScoreDetails['goalBands'] = [
    { key: '0-1', label: '0 - 1 but', probPercent: band01Pct },
    { key: '2-3', label: '2 - 3 buts', probPercent: band23Pct },
    { key: '4+', label: '4+ buts', probPercent: band4pPct },
  ];
  const dominantGoalBand = [...goalBands].sort((a, b) => b.probPercent - a.probPercent)[0];

  const topHomeCell = sortedForTop.find((c) => c.outcome === '1') || null;
  const topDrawCell = sortedForTop.find((c) => c.outcome === 'X') || null;
  const topAwayCell = sortedForTop.find((c) => c.outcome === '2') || null;

  const top3CombinedProb = parseFloat(
    sortedForTop.slice(0, 3).reduce((acc, c) => acc + c.probPercent, 0).toFixed(1)
  );
  const top5CombinedProb = parseFloat(
    sortedForTop.slice(0, 5).reduce((acc, c) => acc + c.probPercent, 0).toFixed(1)
  );

  const precisionTier: ExactScoreDetails['precisionTier'] =
    top3CombinedProb >= 37
      ? 'TRÈS PRÉCIS'
      : top3CombinedProb >= 31
      ? 'PRÉCIS'
      : top3CombinedProb >= 25
      ? 'MODÉRÉ'
      : 'OUVERT';

  const scoreDiff = ftT1 - ftT2;
  const goalDiffLabel =
    scoreDiff > 0
      ? `+${scoreDiff} but${scoreDiff > 1 ? 's' : ''} ${team1}`
      : scoreDiff < 0
      ? `+${Math.abs(scoreDiff)} but${Math.abs(scoreDiff) > 1 ? 's' : ''} ${team2}`
      : 'Score de parité (Match nul)';

  const matrix5x5: ExactScoreDetails['matrix5x5'] = [];
  for (let s1 = 0; s1 <= 4; s1++) {
    for (let s2 = 0; s2 <= 4; s2++) {
      const found = matrixResult.cells.find((c) => c.s1 === s1 && c.s2 === s2);
      if (found) {
        matrix5x5.push({
          s1,
          s2,
          score: found.score,
          probPercent: found.probPercent,
          odd: found.odd,
          outcome: found.outcome,
        });
      }
    }
  }

  const precisionFactors: string[] = [
    `xG calibrés Dixon-Coles : ${team1} ${lambda1} vs ${team2} ${lambda2} (Total ${expectedTotalGoals} buts)`,
    `Concentration du Top 3 scores : ${top3CombinedProb}% · Top 5 : ${top5CombinedProb}% (${precisionTier})`,
    `Tranche dominante : ${dominantGoalBand.label} (${dominantGoalBand.probPercent}%) · Corrélation ρ = ${rhoUsed}${zipWeight > 0 ? ` · Zero-Inflated +${(zipWeight * 100).toFixed(1)}%` : ''}`,
  ];
  if (matchContext?.headToHead?.length) {
    precisionFactors.push(
      `Ajustement H2H réel : moyenne observée de ${h2hTotalGoalsAvg.toFixed(1)} buts/match sur ${matchContext.headToHead.length} confrontation(s)`
    );
  }

  const exactScoreDetails: ExactScoreDetails = {
    topScore: {
      score: topExactCell.score,
      probPercent: parseFloat(topExactCell.probPercent.toFixed(1)),
      odd: topExactCell.odd,
      isTop: true,
      outcome: topExactCell.outcome,
    },
    halfTimeScore: {
      score: predictedHalfTime,
      probPercent: htProbPercent,
      odd: htFairOdd,
    },
    secondHalfScore,
    halfTimeFullTime: {
      label: `${predictedHalfTime} / ${predictedFullTime}`,
      probPercent: htFtProbPercent,
      odd: htFtFairOdd,
    },
    goalDiffLabel,
    dominantGoalBand,
    goalBands,
    top3CombinedProb,
    top5CombinedProb,
    precisionTier,
    outcomeTopScores: {
      home: topHomeCell
        ? { score: topHomeCell.score, probPercent: topHomeCell.probPercent, odd: topHomeCell.odd, outcome: '1' }
        : null,
      draw: topDrawCell
        ? { score: topDrawCell.score, probPercent: topDrawCell.probPercent, odd: topDrawCell.odd, outcome: 'X' }
        : null,
      away: topAwayCell
        ? { score: topAwayCell.score, probPercent: topAwayCell.probPercent, odd: topAwayCell.odd, outcome: '2' }
        : null,
    },
    matrix5x5,
    precisionFactors,
  };

  // Cotes estimées (avec marge bookmaker réelle / 1.05 — jamais de faux +EV positif)
  const bookmakerMargin = 1.05;
  const odd1X = Math.max(1.04, parseFloat((1 / Math.max(0.05, (finalP1 + finalPX) * bookmakerMargin)).toFixed(2)));
  const oddX2 = Math.max(1.04, parseFloat((1 / Math.max(0.05, (finalP2 + finalPX) * bookmakerMargin)).toFixed(2)));
  const odd12 = Math.max(1.06, parseFloat((1 / Math.max(0.05, (finalP1 + finalP2) * bookmakerMargin)).toFixed(2)));
  const oddOver25 = Math.max(1.12, parseFloat((1 / Math.max(0.05, (over25Prob / 100) * bookmakerMargin)).toFixed(2)));
  const oddUnder25 = Math.max(1.12, parseFloat((1 / Math.max(0.05, (under25Prob / 100) * bookmakerMargin)).toFixed(2)));
  const oddOver35 = Math.max(1.25, parseFloat((1 / Math.max(0.05, ((over35Prob / 100) || 0.35) * bookmakerMargin)).toFixed(2)));
  const oddUnder35 = Math.max(1.06, parseFloat((1 / Math.max(0.05, ((under35Prob / 100) || 0.7) * bookmakerMargin)).toFixed(2)));

  const xGDifferential = parseFloat((lambda1 - lambda2).toFixed(2));

  // Convergence croisée : Marché Power/Shin vs Matrice Dixon-Coles 8×8 vs Forme & H2H
  const modelMarketDivergence =
    (Math.abs(devigged.p1 - matrixResult.prob1) +
      Math.abs(devigged.px - matrixResult.probX) +
      Math.abs(devigged.p2 - matrixResult.prob2)) /
    2;

  const formDiff = form1 - form2;
  const favIsHome = finalP1 > finalP2 + 0.10;
  const favIsAway = finalP2 > finalP1 + 0.10;
  const isFormTrap =
    (favIsHome && formDiff < -0.35) || (favIsAway && formDiff > 0.35);
  const isFormAligned =
    (favIsHome && formDiff >= 0.18) || (favIsAway && formDiff <= -0.18);

  const isH2HAligned = Boolean(
    matchContext?.headToHead?.length &&
      Math.abs(h2hTotalGoalsAvg - expectedTotalGoals) <= 0.85
  );

  // 9. Distribution exacte des marchés Mi-Temps (depuis htLambda1, htLambda2)
  let htProb1Raw = 0;
  let htProbXRaw = 0;
  let htProb2Raw = 0;
  let htOver05Raw = 0;
  let htOver15Raw = 0;
  let htBttsYesRaw = 0;
  for (let h1 = 0; h1 <= 5; h1++) {
    for (let h2 = 0; h2 <= 5; h2++) {
      const pHT = (poissonPMF(h1, htLambda1) * poissonPMF(h2, htLambda2)) / htNormSafe;
      if (h1 > h2) htProb1Raw += pHT;
      else if (h1 === h2) htProbXRaw += pHT;
      else htProb2Raw += pHT;
      if (h1 + h2 >= 1) htOver05Raw += pHT;
      if (h1 + h2 >= 2) htOver15Raw += pHT;
      if (h1 >= 1 && h2 >= 1) htBttsYesRaw += pHT;
    }
  }
  const htHomeWinProb = Math.round(htProb1Raw * 100);
  const htDrawProb = Math.round(htProbXRaw * 100);
  const htAwayWinProb = Math.max(1, 100 - htHomeWinProb - htDrawProb);
  const htOver05Prob = Math.min(99, Math.max(1, Math.round(htOver05Raw * 100)));
  const htUnder05Prob = 100 - htOver05Prob;
  const htOver15Prob = Math.min(99, Math.max(1, Math.round(htOver15Raw * 100)));
  const htUnder15Prob = 100 - htOver15Prob;
  const htBttsYesProb = Math.min(99, Math.max(1, Math.round(htBttsYesRaw * 100)));

  const halfTimeMarkets: HalfTimeMarketsSummary = {
    homeWinProb: htHomeWinProb,
    drawProb: htDrawProb,
    awayWinProb: htAwayWinProb,
    over05Prob: htOver05Prob,
    under05Prob: htUnder05Prob,
    over15Prob: htOver15Prob,
    under15Prob: htUnder15Prob,
    bttsYesProb: htBttsYesProb,
  };

  // Corners calculés en amont afin d'intégrer exactement la même donnée dans le comparatif multi-marchés
  const hasRealCornersData = Boolean(
    matchContext?.hasRealCorners ||
      (last5CornersT1 && last5CornersT1.length >= 5 && last5CornersT2 && last5CornersT2.length >= 5)
  );
  const corners = computeCornerAnalysis(
    team1,
    team2,
    v1,
    v2,
    overTotalInput,
    last5CornersT1,
    last5CornersT2,
    { lambda1, lambda2, league }
  );

  // Probabilités exactes (AUCUNE inflation +2/+3/+4/+5, AUCUN plancher artificiel 66%)
  const exactDC1XProb = Math.min(99, fairProb1Round + fairProbXRound);
  const exactDCX2Prob = Math.min(99, fairProbXRound + fairProb2Round);
  const exactDC12Prob = Math.min(99, fairProb1Round + fairProb2Round);
  const exactDnb1Prob = Math.round((finalP1 / Math.max(0.01, finalP1 + finalP2)) * 100);
  const exactDnb2Prob = 100 - exactDnb1Prob;

  const oddDnb1 = Math.max(1.04, parseFloat((1 / Math.max(0.05, (exactDnb1Prob / 100) * bookmakerMargin)).toFixed(2)));
  const oddDnb2 = Math.max(1.04, parseFloat((1 / Math.max(0.05, (exactDnb2Prob / 100) * bookmakerMargin)).toFixed(2)));
  const oddHtOver05 = Math.max(1.06, parseFloat((1 / Math.max(0.05, (htOver05Prob / 100) * bookmakerMargin)).toFixed(2)));
  const oddHtUnder15 = Math.max(1.06, parseFloat((1 / Math.max(0.05, (htUnder15Prob / 100) * bookmakerMargin)).toFixed(2)));
  const oddHt1 = Math.max(1.12, parseFloat((1 / Math.max(0.05, (htHomeWinProb / 100) * bookmakerMargin)).toFixed(2)));
  const oddHt2 = Math.max(1.12, parseFloat((1 / Math.max(0.05, (htAwayWinProb / 100) * bookmakerMargin)).toFixed(2)));
  const oddHtX = Math.max(1.20, parseFloat((1 / Math.max(0.05, (htDrawProb / 100) * bookmakerMargin)).toFixed(2)));
  const oddCornersOver = Math.max(1.12, parseFloat((1 / Math.max(0.05, (corners.over95Prob / 100) * bookmakerMargin)).toFixed(2)));
  const oddCornersUnder = Math.max(1.12, parseFloat((1 / Math.max(0.05, (corners.under95Prob / 100) * bookmakerMargin)).toFixed(2)));
  const oddOver15 = Math.max(1.04, parseFloat((1 / Math.max(0.05, (over15Prob / 100) * bookmakerMargin)).toFixed(2)));
  const oddUnder15 = Math.max(1.18, parseFloat((1 / Math.max(0.05, (under15Prob / 100) * bookmakerMargin)).toFixed(2)));

  const buildEv = (probPct: number, marketOdd: number | null): number | null => {
    if (!marketOdd || !Number.isFinite(marketOdd) || marketOdd <= 1.01) return null;
    return parseFloat((((probPct / 100) * marketOdd - 1) * 100).toFixed(1));
  };

  // Fonction de notation objective et SYMÉTRIQUE sur tous les marchés (ZÉRO privilège pour BTTS)
  const scoreMarketCandidate = (
    family: MarketFamily,
    label: string,
    probPct: number,
    marketOdd: number | null,
    isEstimated: boolean
  ): number => {
    // 1. Base : probabilité exacte du marché (0..100)
    let score = probPct;
    // 2. Pénalité symétrique si marché binaire trop proche du pile ou face (42%..57%)
    const isBinary = family === 'OVER_UNDER' || family === 'BTTS' || family === 'CORNERS' || family === 'HALF_TIME';
    if (isBinary && probPct < 58) {
      score -= (58 - probPct) * 1.4;
    }
    // 3. Pénalité légère sur cotes ultra-faibles (< 1.20) pour favoriser un choix informatif plutôt que trivial
    const effOdd = marketOdd ?? (probPct > 0 ? 100 / probPct : 0);
    if (effOdd > 1 && effOdd < 1.20) {
      score -= 10;
    } else if (effOdd >= 1.25 && effOdd <= 2.35) {
      score += 3.5;
    }
    // 4. Pénalité honnête si le marché dépend d'une estimation (ex: corners sans historique réel)
    if (isEstimated) {
      score -= 14;
    }
    // 5. Éviter de recommander un "12" (Équipe A ou Équipe B) lorsqu'une équipe est nettement favorite
    if (label.endsWith('(12)') && Math.min(fairProb1Round, fairProb2Round) < 22) {
      score -= 12;
    }
    // 6. Valoriser un 1X2 solide non piégé par la forme
    if (family === '1X2' && probPct >= 52 && !isFormTrap) {
      score += 6;
    }
    if (family === 'EXACT_SCORE') {
      // Un score exact reste dans le comparatif mais ne remplace pas un pari principal haute probabilité
      score = probPct;
    }
    // 7. Éviter d'inonder les recommandations principales avec "+1.5 buts" trivial
    if (family === 'OVER_UNDER' && probPct >= 80 && effOdd < 1.24) {
      score -= 6;
    }
    return parseFloat(score.toFixed(2));
  };

  const candidates: MarketComparisonItem[] = [];
  const pushCandidate = (
    family: MarketFamily,
    label: string,
    probPct: number,
    marketOdd: number | null,
    isEstimated: boolean,
    rationale: string,
    hasRealMarketOdd: boolean = false
  ) => {
    const cleanProb = Math.max(0, Math.min(99, Math.round(probPct)));
    const fairOdd = cleanProb > 0 ? parseFloat((100 / cleanProb).toFixed(2)) : 0;
    const verifiedMarketOdd = hasValidOddsInput && hasRealMarketOdd ? marketOdd : null;
    candidates.push({
      family,
      label,
      probabilityPercent: cleanProb,
      fairOdd,
      marketOdd: hasValidOddsInput ? marketOdd : null,
      expectedValue: verifiedMarketOdd ? buildEv(cleanProb, verifiedMarketOdd) : null,
      isEstimated,
      score: scoreMarketCandidate(family, label, cleanProb, marketOdd, isEstimated),
      rationale,
    });
  };

  // --- Famille 1 : 1X2 (cotes bookmaker réelles lorsque disponibles) ---
  pushCandidate(
    '1X2',
    `Victoire ${team1} (1)`,
    fairProb1Round,
    parseFloat(v1.toFixed(2)),
    false,
    `${team1} obtient ${fairProb1Round}% de probabilité réelle (xG ${lambda1} vs ${lambda2}${isFormAligned && favIsHome ? ', forme favorable' : isFormTrap && favIsHome ? ', forme prudente' : ''}).`,
    true
  );
  pushCandidate(
    '1X2',
    'Match Nul (X)',
    fairProbXRound,
    parseFloat(vx.toFixed(2)),
    false,
    `Équilibre statistique à ${fairProbXRound}% avec un total attendu de ${expectedTotalGoals} buts (corrélation ρ = ${rhoUsed}).`,
    true
  );
  pushCandidate(
    '1X2',
    `Victoire ${team2} (2)`,
    fairProb2Round,
    parseFloat(v2.toFixed(2)),
    false,
    `${team2} obtient ${fairProb2Round}% de probabilité réelle (xG ${lambda2} vs ${lambda1}${isFormAligned && favIsAway ? ', forme favorable' : isFormTrap && favIsAway ? ', forme prudente' : ''}).`,
    true
  );

  // --- Famille 2 : Double Chance & DNB ---
  pushCandidate(
    'DOUBLE_CHANCE',
    `${team1} ou Nul (1X)`,
    exactDC1XProb,
    odd1X,
    false,
    `Somme exacte P(1) + P(X) = ${fairProb1Round}% + ${fairProbXRound}% = ${exactDC1XProb}%.`
  );
  pushCandidate(
    'DOUBLE_CHANCE',
    `Nul ou ${team2} (X2)`,
    exactDCX2Prob,
    oddX2,
    false,
    `Somme exacte P(X) + P(2) = ${fairProbXRound}% + ${fairProb2Round}% = ${exactDCX2Prob}%.`
  );
  pushCandidate(
    'DOUBLE_CHANCE',
    `${team1} ou ${team2} (12)`,
    exactDC12Prob,
    odd12,
    false,
    `Probabilité d'éviter le match nul : ${fairProb1Round}% + ${fairProb2Round}% = ${exactDC12Prob}%.`
  );
  pushCandidate(
    'DOUBLE_CHANCE',
    `${team1} remboursé si Nul (DNB)`,
    exactDnb1Prob,
    oddDnb1,
    false,
    `Probabilité hors nul P(1)/(P(1)+P(2)) = ${exactDnb1Prob}% pour ${team1}.`
  );
  pushCandidate(
    'DOUBLE_CHANCE',
    `${team2} remboursé si Nul (DNB)`,
    exactDnb2Prob,
    oddDnb2,
    false,
    `Probabilité hors nul P(2)/(P(1)+P(2)) = ${exactDnb2Prob}% pour ${team2}.`
  );

  // --- Famille 3 : Over / Under (toutes les lignes évaluées honnêtement) ---
  pushCandidate(
    'OVER_UNDER',
    'Plus de 2.5 buts',
    over25Prob,
    oddOver25,
    false,
    `Projection de ${expectedTotalGoals} buts au total (${over25Prob}% de probabilité de dépasser 2.5 buts).`
  );
  pushCandidate(
    'OVER_UNDER',
    'Moins de 2.5 buts',
    under25Prob,
    oddUnder25,
    false,
    `Rythme projeté modéré (${expectedTotalGoals} buts) avec ${under25Prob}% sous la barre des 2.5 buts.`
  );
  pushCandidate(
    'OVER_UNDER',
    'Plus de 3.5 buts',
    over35Prob,
    oddOver35,
    false,
    `Scénario très ouvert (${expectedTotalGoals} buts attendus) : ${over35Prob}% de voir au moins 4 buts.`
  );
  pushCandidate(
    'OVER_UNDER',
    'Moins de 3.5 buts',
    under35Prob,
    oddUnder35,
    false,
    `${under35Prob}% des scénarios de la matrice 8×8 restent à 3 buts ou moins.`
  );
  if (under15Prob >= 38) {
    pushCandidate(
      'OVER_UNDER',
      'Moins de 1.5 buts',
      under15Prob,
      oddUnder15,
      false,
      `Match potentiellement fermé (${expectedTotalGoals} buts attendus) : ${under15Prob}% à 0 ou 1 but.`
    );
  }
  pushCandidate(
    'OVER_UNDER',
    'Plus de 1.5 buts',
    over15Prob,
    oddOver15,
    false,
    `${over15Prob}% de probabilité d'avoir au moins 2 buts (xG total ${expectedTotalGoals}).`
  );

  // --- Famille 4 : BTTS (évalué strictement à égalité avec les autres marchés, zéro bonus) ---
  pushCandidate(
    'BTTS',
    'Les 2 équipes marquent : OUI',
    bttsYesProb,
    btts.oddYes,
    false,
    `Probabilité exacte matrice 8×8 : ${bttsYesProb}% (xG ${team1} ${lambda1} · ${team2} ${lambda2}).`
  );
  pushCandidate(
    'BTTS',
    'Les 2 équipes marquent : NON',
    bttsNoProb,
    btts.oddNo,
    false,
    `Probabilité exacte qu'au moins une équipe reste muette : ${bttsNoProb}% (xG ${team1} ${lambda1} · ${team2} ${lambda2}).`
  );

  // --- Famille 5 : Mi-Temps ---
  pushCandidate(
    'HALF_TIME',
    'Plus de 0.5 but (Mi-temps)',
    htOver05Prob,
    oddHtOver05,
    false,
    `Modèle 1re période (λ MT ${(htLambda1 + htLambda2).toFixed(2)}) : ${htOver05Prob}% d'au moins 1 but avant la pause.`
  );
  pushCandidate(
    'HALF_TIME',
    'Moins de 1.5 buts (Mi-temps)',
    htUnder15Prob,
    oddHtUnder15,
    false,
    `${htUnder15Prob}% de rester à 0 ou 1 but à la pause (score MT le plus probable : ${predictedHalfTime}).`
  );
  pushCandidate(
    'HALF_TIME',
    `${team1} mène à la mi-temps (1 MT)`,
    htHomeWinProb,
    oddHt1,
    false,
    `Distribution 1re mi-temps : ${team1} mène dans ${htHomeWinProb}% des simulations (Nul ${htDrawProb}%, ${team2} ${htAwayWinProb}%).`
  );
  pushCandidate(
    'HALF_TIME',
    `Match nul à la mi-temps (X MT)`,
    htDrawProb,
    oddHtX,
    false,
    `Parité à la pause dans ${htDrawProb}% des scénarios (λ MT ${htLambda1.toFixed(2)} vs ${htLambda2.toFixed(2)}).`
  );
  pushCandidate(
    'HALF_TIME',
    `${team2} mène à la mi-temps (2 MT)`,
    htAwayWinProb,
    oddHt2,
    false,
    `Distribution 1re mi-temps : ${team2} mène dans ${htAwayWinProb}% des simulations.`
  );

  // --- Famille 6 : Corners (identifiés clairement si estimés sans historique réel) ---
  pushCandidate(
    'CORNERS',
    corners.recommendation === 'PLUS DE 9.5 CORNERS' ? 'Plus de 9.5 corners' : 'Moins de 9.5 corners',
    corners.confidencePercent,
    corners.recommendation === 'PLUS DE 9.5 CORNERS' ? oddCornersOver : oddCornersUnder,
    !hasRealCornersData,
    hasRealCornersData
      ? `Basé sur les corners réels (${corners.totalExpectedCorners} attendus, ${corners.confidencePercent}%).`
      : `Estimation modélisée (${corners.totalExpectedCorners} corners attendus) — historique réel de corners non fourni.`
  );

  // --- Famille 7 : Score exact ---
  pushCandidate(
    'EXACT_SCORE',
    `Score exact : ${topExactScore.score}`,
    Math.round(topExactScore.probPercent),
    topExactScore.odd,
    false,
    `Score individuel le plus fréquent de la matrice 8×8 (${topExactScore.probPercent}% · Top 3 cumulé ${top3CombinedProb}%).`
  );

  // Classement comparatif global : 1 représentant leader par famille pour le tableau, trié par pertinence objective
  const rankedAll = [...candidates].sort((a, b) => b.score - a.score);
  const marketComparisons: MarketComparisonItem[] = [];
  const seenFamilies = new Set<MarketFamily>();
  for (const cand of rankedAll) {
    if (!seenFamilies.has(cand.family)) {
      seenFamilies.add(cand.family);
      marketComparisons.push(cand);
    }
  }

  // Filtrage strict pour les recommandations principales (hors Score Exact isolé qui reste affiché séparément)
  const mainPool = rankedAll.filter(
    (c) =>
      c.family !== 'EXACT_SCORE' &&
      c.probabilityPercent >= 46 &&
      !(c.family === 'OVER_UNDER' && c.label === 'Plus de 1.5 buts')
  );

  const fallbackPool = mainPool.length > 0 ? mainPool : rankedAll.filter((c) => c.family !== 'EXACT_SCORE');
  const primaryCandidate = fallbackPool[0];

  // Sélectionner un 2e pronostic provenant OBLIGATOIREMENT d'une autre famille de marché (vraie diversité)
  const secondaryCandidate =
    fallbackPool.find((c) => c.family !== primaryCandidate.family && c.probabilityPercent >= 52) ||
    fallbackPool.find((c) => c.family !== primaryCandidate.family) ||
    rankedAll.find((c) => c.label !== primaryCandidate.label) ||
    primaryCandidate;

  // Pari sécurité : probabilité exacte la plus élevée parmi les marchés non estimés (hors +1.5 trivial sauf si rien d'autre)
  const safetyPool = rankedAll.filter(
    (c) =>
      !c.isEstimated &&
      c.family !== 'EXACT_SCORE' &&
      !(c.family === 'OVER_UNDER' && c.label === 'Plus de 1.5 buts')
  );
  const safetyCandidate =
    [...safetyPool].sort((a, b) => b.probabilityPercent - a.probabilityPercent)[0] || primaryCandidate;

  const recommendedBet = primaryCandidate.label;
  // Cohérence ABSOLUE : confidencePercent = probabilité exacte du marché sélectionné !
  const confidencePercent = primaryCandidate.probabilityPercent;
  const primaryBetOdd = primaryCandidate.marketOdd ?? primaryCandidate.fairOdd;
  const riskLevel: 'PRUDENT' | 'EQUILIBRE' | 'RISQUE' =
    confidencePercent >= 70 ? 'PRUDENT' : confidencePercent >= 52 ? 'EQUILIBRE' : 'RISQUE';

  const getReliabilityLabel = (score: number): string => {
    if (score >= 82) return 'Très Fiable';
    if (score >= 68) return 'Fiable';
    if (score >= 55) return 'Modéré';
    return 'Prudent';
  };

  const secondaryBet = {
    label: secondaryCandidate.label,
    odd: secondaryCandidate.marketOdd ?? secondaryCandidate.fairOdd,
    confidence: secondaryCandidate.probabilityPercent,
    reliabilityLabel: getReliabilityLabel(secondaryCandidate.probabilityPercent),
  };

  const safetyBet = safetyCandidate.label;
  const safetyOdd = safetyCandidate.marketOdd ?? safetyCandidate.fairOdd;
  const safetyConfidence = safetyCandidate.probabilityPercent;

  // Value Bet (+EV) strictement réel : calculé uniquement sur cote bookmaker réelle (jamais sur cote dérivée inventée)
  const expectedValue = primaryCandidate.expectedValue ?? 0;
  const isValueBet =
    hasValidOddsInput &&
    primaryCandidate.expectedValue !== null &&
    primaryCandidate.expectedValue > 1.5;

  // Indice de fiabilité composite réaliste (basé sur probabilité exacte, convergence modèle/marché et données)
  const consensusBonus = Math.round((1 - Math.min(0.24, modelMarketDivergence) / 0.24) * 5);
  const contextBonus =
    (isFormAligned ? 2 : isFormTrap ? -5 : 0) +
    (isH2HAligned ? 1 : 0) +
    (hasRealCornersData ? 2 : 0) +
    (devigged.marginPct <= 6.2 ? 1 : devigged.marginPct > 9.5 ? -2 : 0);

  const avgPickProb = primaryCandidate.probabilityPercent * 0.6 + secondaryCandidate.probabilityPercent * 0.4;
  const reliabilityScore = Math.min(
    90,
    Math.max(35, Math.round(avgPickProb + consensusBonus + contextBonus))
  );
  const reliabilityLabel = getReliabilityLabel(reliabilityScore);
  const isAiCertified = reliabilityScore >= 82 && !isFormTrap && modelMarketDivergence <= 0.14;

  const reliabilityTier: 'ULTRA_FIABLE' | 'HAUTE_FIABILITE' | 'FIABLE' | 'VALUE_BET' =
    reliabilityScore >= 82 ? 'ULTRA_FIABLE' : reliabilityScore >= 70 ? 'HAUTE_FIABILITE' : 'FIABLE';
  const reliabilityBadge = isAiCertified
    ? `🛡️ TRÈS FIABLE (${reliabilityScore}%)`
    : reliabilityScore >= 68
    ? `✅ FIABLE (${reliabilityScore}%)`
    : `ℹ️ MODÉRÉ (${reliabilityScore}%)`;

  const certificationReason = `Sélection multi-marchés (${marketComparisons.length} familles comparées : 1X2, Double Chance, Over/Under, BTTS, Mi-Temps, Corners, Score exact). Meilleur choix objectif : ${recommendedBet} (${confidencePercent}%), complété par ${secondaryBet.label} (${secondaryBet.confidence}%).`;

  const diversityNote =
    primaryCandidate.family !== 'BTTS'
      ? `Marché prioritaire : ${primaryCandidate.family} (${recommendedBet} à ${confidencePercent}%), préféré au BTTS (${btts.recommendation} à ${bttsRecommendation === 'OUI' ? bttsYesProb : bttsNoProb}%) selon les données du match.`
      : `BTTS retenu car sa probabilité (${confidencePercent}%) et son écart au hasard surpassent objectivement les autres marchés comparés.`;

  // Points clés factuels alignés avec les probabilités exactes
  const keyFactors: string[] = [
    xGDifferential > 0.35
      ? `xG Domicile supérieur : ${team1} ${lambda1} vs ${team2} ${lambda2}`
      : xGDifferential < -0.35
      ? `xG Extérieur supérieur : ${team2} ${lambda2} vs ${team1} ${lambda1}`
      : `Équilibre xG : ${team1} ${lambda1} vs ${team2} ${lambda2} (Total ${expectedTotalGoals})`,
    `Meilleur marché : ${recommendedBet} (${confidencePercent}%) · Alternative : ${secondaryBet.label} (${secondaryBet.confidence}%)`,
    `Buts & BTTS : +2.5 buts ${over25Prob}% / -2.5 buts ${under25Prob}% · BTTS OUI ${bttsYesProb}% / NON ${bttsNoProb}%`,
    `Score projeté : MT ${predictedHalfTime} / FT ${predictedFullTime} (${topExactScore.probPercent}%) · Mi-temps +0.5 but ${htOver05Prob}%`,
  ];

  const safeAlternative = {
    bet: secondaryCandidate.label,
    odd: secondaryBet.odd,
    confidence: secondaryBet.confidence,
    label: `Alternative ${secondaryCandidate.family.replace('_', ' ')}`,
  };

  const expertPick = {
    bet: primaryCandidate.label,
    odd: primaryBetOdd,
    winProbability: primaryCandidate.probabilityPercent,
    category: primaryCandidate.family.replace('_', ' '),
    reasoning: primaryCandidate.rationale,
  };

  const mathFormulaExplanation = `Analyse multi-marchés DENJXZ12 IA (${marketComparisons.length} familles évaluées : 1X2, Double Chance, Over/Under, BTTS, Mi-Temps, Corners, Score exact) : potentiel offensif ${lambda1} vs ${lambda2}. 1X2 pur : ${team1} ${fairProb1Round}%, Nul ${fairProbXRound}%, ${team2} ${fairProb2Round}%. Over/Under 2.5 : ${over25Prob}% / ${under25Prob}%. BTTS : OUI ${bttsYesProb}% / NON ${bttsNoProb}%. Choix 1 : ${recommendedBet} (${confidencePercent}%). Choix 2 : ${secondaryBet.label} (${secondaryBet.confidence}%). Score projeté : MT ${predictedHalfTime} · FT ${predictedFullTime} (${topExactScore.probPercent}%).`;

  return {
    v1,
    vx,
    v2,
    overTotal: overTotalInput,
    poissonVersion: POISSON_ENGINE_VERSION,
    lambda1,
    lambda2,
    totalExpectedGoals: expectedTotalGoals,
    rhoUsed,
    marketMarginPercent: marginFormatted,
    bookmakerMarginPercent: marginFormatted,
    rawProb1: Math.round(rawP1 * 100),
    rawProbX: Math.round(rawPX * 100),
    rawProb2: Math.round(rawP2 * 100),
    realFairProb1: fairProb1Round,
    realFairProbX: fairProbXRound,
    realFairProb2: fairProb2Round,
    fairOdds1,
    fairOddsX,
    fairOdds2,
    doubleChance1XProb: exactDC1XProb,
    doubleChanceX2Prob: exactDCX2Prob,
    doubleChance12Prob: exactDC12Prob,
    over25ProbPercent: over25Prob,
    recommendedBet,
    confidencePercent,
    riskLevel,
    mathFormulaExplanation,
    reliabilityScore,
    reliabilityTier,
    reliabilityBadge,
    reliabilityLabel,
    predictedHalfTime,
    predictedFullTime,
    secondaryBet,
    keyFactors,
    xGDifferential,
    safeAlternative,
    safetyBet,
    safetyOdd,
    safetyConfidence,
    isValueBet,
    expectedValue,
    primaryBetOdd,
    expertPick,
    winProbability,
    probableScores,
    scoreMatrix: matrixResult.cells.slice(0, 36),
    topExactScore,
    exactScoreDetails,
    overUnder,
    btts,
    corners,
    penaltyPrediction,
    isAiCertified,
    certificationReason,
    victoireWinner,
    insufficientData: false,
    dataSufficiencyLabel: hasValidOddsInput
      ? 'Analyse multi-marchés calibrée sur cotes et statistiques disponibles'
      : 'Analyse partielle basée sur historique disponible (cotes absentes)',
    halfTimeMarkets,
    marketComparisons,
    diversityNote,
  };
}

// Alias pour compatibilité
export const computeStrictFootball3WayPrediction = computeDENJXZ12BetPrediction;

export function computeStrictMathPrediction(
  team1: string,
  team2: string,
  v1Input: number,
  v2Input: number
) {
  return computeDENJXZ12BetPrediction(team1, team2, v1Input, 3.20, v2Input);
}
