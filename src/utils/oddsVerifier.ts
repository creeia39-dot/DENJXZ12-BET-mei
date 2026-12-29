import { CouponItem, GeneratedCoupon, MatchData, Odds } from '../types';

export const UNAVAILABLE_ODD_LABEL = 'Cote indisponible';

/**
 * Vérifie strictement qu'une cote est un nombre réel, fini et supérieur à 1.00.
 */
export function isValidRealOdd(value: unknown): value is number {
  if (typeof value !== 'number' && typeof value !== 'string') return false;
  if (typeof value === 'string' && value.trim() === '') return false;
  const num = Number(value);
  return Number.isFinite(num) && num > 1.0 && num <= 1000;
}

/**
 * Normalise une cote réelle à 2 décimales sans jamais inventer ni gonfler de valeur.
 */
export function normalizeRealOdd(value: unknown): number | null {
  if (!isValidRealOdd(value)) return null;
  const num = Number(value);
  const rounded = Math.round(num * 100) / 100;
  return rounded > 1.0 ? rounded : null;
}

/**
 * Vérifie qu'un objet Odds provient réellement d'un bookmaker vérifié (et non d'une estimation).
 */
export function hasVerifiedBookmakerOdds(odds?: Odds | null): boolean {
  if (!odds || odds.isRealBookmakerOdds !== true) return false;
  return isValidRealOdd(odds.v1) || isValidRealOdd(odds.vx) || isValidRealOdd(odds.v2);
}

/**
 * Retourne le libellé bookmaker / source d'un match uniquement si les cotes sont réelles.
 */
export function getOddsSourceLabel(odds?: Odds | null): string | null {
  if (!odds || odds.isRealBookmakerOdds !== true) return null;
  const bookmaker = (odds.bookmaker || '').trim();
  const source = (odds.source || '').trim();
  if (bookmaker && source && bookmaker.toLowerCase() !== source.toLowerCase()) {
    return `${bookmaker} · ${source}`;
  }
  return bookmaker || source || null;
}

/**
 * Formate une cote réelle pour l'affichage, ou retourne strictement « Cote indisponible ».
 */
export function formatRealOddDisplay(value: unknown, odds?: Odds | null): string {
  if (odds && odds.isRealBookmakerOdds !== true) return UNAVAILABLE_ODD_LABEL;
  const norm = normalizeRealOdd(value);
  return norm !== null ? norm.toFixed(2) : UNAVAILABLE_ODD_LABEL;
}

/**
 * Extrait uniquement une vraie cote bookmaker correspondant à un marché précis.
 * Retourne null si la cote réelle n'est pas disponible (jamais d'estimation mathématique).
 */
export function getRealBookmakerOddForMarket(
  match: MatchData | null | undefined,
  market: 'V1' | 'VX' | 'V2' | 'DC1X' | 'DC12' | 'DCX2' | 'OVER'
): { odd: number; bookmaker: string; source: string } | null {
  const odds = match?.odds;
  if (!odds || odds.isRealBookmakerOdds !== true) return null;

  let raw: unknown;
  switch (market) {
    case 'V1':
      raw = odds.v1;
      break;
    case 'VX':
      raw = odds.vx;
      break;
    case 'V2':
      raw = odds.v2;
      break;
    case 'DC1X':
      raw = odds.dc1x;
      break;
    case 'DC12':
      raw = odds.dc12;
      break;
    case 'DCX2':
      raw = odds.dcx2;
      break;
    case 'OVER':
      raw = odds.overVal;
      break;
  }

  const odd = normalizeRealOdd(raw);
  if (odd === null) return null;

  const bookmaker = (odds.bookmaker || 'Bookmaker officiel').trim();
  const source = (odds.source || bookmaker).trim();
  return { odd, bookmaker, source };
}

export interface ExactCombinedOddsResult {
  valid: boolean;
  totalOdds: number | null;
  rawProduct: number | null;
  formatted: string;
  formula: string | null;
  verifiedLegCount: number;
  missingLegCount: number;
  mismatchCorrected: boolean;
}

/**
 * Vérifie individuellement chaque sélection puis calcule exactement :
 * Cote combinée = Cote 1 × Cote 2 × Cote 3 × ...
 * Aucun arrondi intermédiaire, aucune cote inventée ni majorée.
 * Si une seule cote est manquante ou invalide, la cote combinée est marquée indisponible.
 */
export function computeExactCombinedOdds(
  items: ReadonlyArray<Pick<CouponItem, 'odd'> & { isRealOddVerified?: boolean; match?: MatchData }>,
  displayedTotalOdds?: number | null
): ExactCombinedOddsResult {
  if (!Array.isArray(items) || items.length === 0) {
    return {
      valid: false,
      totalOdds: null,
      rawProduct: null,
      formatted: UNAVAILABLE_ODD_LABEL,
      formula: null,
      verifiedLegCount: 0,
      missingLegCount: 0,
      mismatchCorrected: false,
    };
  }

  let product = 1;
  let verifiedLegCount = 0;
  let missingLegCount = 0;
  const factors: string[] = [];

  for (const item of items) {
    const explicitlyUnverified = item.isRealOddVerified === false;
    const matchHasUnverifiedOdds =
      item.isRealOddVerified === undefined &&
      item.match?.odds !== undefined &&
      item.match.odds !== null &&
      item.match.odds.isRealBookmakerOdds === false;

    const odd = explicitlyUnverified || matchHasUnverifiedOdds ? null : normalizeRealOdd(item.odd);
    if (odd === null) {
      missingLegCount += 1;
    } else {
      verifiedLegCount += 1;
      product *= odd;
      factors.push(odd.toFixed(2));
    }
  }

  if (missingLegCount > 0 || verifiedLegCount !== items.length) {
    return {
      valid: false,
      totalOdds: null,
      rawProduct: null,
      formatted: UNAVAILABLE_ODD_LABEL,
      formula: null,
      verifiedLegCount,
      missingLegCount,
      mismatchCorrected: typeof displayedTotalOdds === 'number' && displayedTotalOdds > 1,
    };
  }

  const exactRounded = Math.round(product * 100) / 100;
  const mismatchCorrected =
    typeof displayedTotalOdds === 'number' &&
    Number.isFinite(displayedTotalOdds) &&
    Math.abs(displayedTotalOdds - exactRounded) > 0.005;

  return {
    valid: true,
    totalOdds: exactRounded,
    rawProduct: product,
    formatted: exactRounded.toFixed(2),
    formula: factors.length >= 2 ? `${factors.join(' × ')} = ${exactRounded.toFixed(2)}` : null,
    verifiedLegCount,
    missingLegCount: 0,
    mismatchCorrected,
  };
}

/**
 * Vérifie chaque cote d'un coupon et recalcule automatiquement sa cote combinée exacte.
 */
export function verifyAndNormalizeCoupon<T extends GeneratedCoupon>(coupon: T): T {
  const items = Array.isArray(coupon.items) ? coupon.items : [];
  const normalizedItems = items.map((item) => {
    const matchOddsVerified = item.match?.odds?.isRealBookmakerOdds === true;
    const itemExplicitlyVerified = item.isRealOddVerified;
    const validOdd = normalizeRealOdd(item.odd);
    const hasVerifiedOdd =
      validOdd !== null &&
      (itemExplicitlyVerified === true ||
        (itemExplicitlyVerified === undefined &&
          (matchOddsVerified || Boolean(item.bookmaker && item.oddsSource))));

    const bookmaker = hasVerifiedOdd
      ? item.bookmaker || item.match?.odds?.bookmaker || coupon.bookmaker || undefined
      : undefined;
    const oddsSource = hasVerifiedOdd
      ? item.oddsSource || item.match?.odds?.source || bookmaker || undefined
      : undefined;

    return {
      ...item,
      odd: hasVerifiedOdd ? validOdd : null,
      isRealOddVerified: hasVerifiedOdd,
      bookmaker,
      oddsSource,
    };
  });

  const combined = computeExactCombinedOdds(normalizedItems, coupon.totalOdds);
  const totalOdds = combined.valid && combined.totalOdds !== null ? combined.totalOdds : null;

  return {
    ...coupon,
    items: normalizedItems,
    totalOdds,
    isCombinedOddsVerified: combined.valid,
    combinedOddsFormula: combined.formula || undefined,
    potentialWin10k: totalOdds !== null ? Math.round(10000 * totalOdds) : 0,
  };
}
