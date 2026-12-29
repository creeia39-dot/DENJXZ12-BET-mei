import { MatchData, GeneratedCoupon, CouponItem, RiskLevel } from '../types';
import { deduplicateMatchList, getMatchDeduplicationKey } from './teamNormalizer';
import { formatCouponExactText } from './couponFormatter';
import {
  computeExactCombinedOdds,
  getRealBookmakerOddForMarket,
  hasVerifiedBookmakerOdds,
  UNAVAILABLE_ODD_LABEL,
} from './oddsVerifier';

const ONEXBET_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Génère un code de réservation alphanumérique de 5 caractères.
 */
export function generateOneXBetBookingCode(seedStr?: string): string {
  if (seedStr) {
    let hash = 0;
    for (let i = 0; i < seedStr.length; i++) {
      hash = (hash << 5) - hash + seedStr.charCodeAt(i);
      hash |= 0;
    }
    hash = Math.abs(hash);
    let code = '';
    for (let i = 0; i < 5; i++) {
      const idx = (hash + i * 7) % ONEXBET_CHARS.length;
      code += ONEXBET_CHARS[idx];
    }
    return code;
  }

  let code = '';
  for (let i = 0; i < 5; i++) {
    const idx = Math.floor(Math.random() * ONEXBET_CHARS.length);
    code += ONEXBET_CHARS[idx];
  }
  return code;
}

/**
 * Génère un numéro de ticket unique DENJXZ12 BET (ex: DXZ-2612-8492)
 */
export function generateUniqueTicketNumber(seed?: string): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');

  if (seed) {
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      hash = (hash << 5) - hash + seed.charCodeAt(i);
      hash |= 0;
    }
    const suffix = String(Math.abs(hash) % 9000 + 1000);
    return `DXZ-${yy}${mm}${dd}-${suffix}`;
  }

  const rand = Math.floor(1000 + Math.random() * 9000);
  const tag =
    ONEXBET_CHARS[Math.floor(Math.random() * ONEXBET_CHARS.length)] +
    ONEXBET_CHARS[Math.floor(Math.random() * ONEXBET_CHARS.length)];
  return `DXZ-${mm}${dd}-${rand}${tag}`;
}

export interface MatchBettingOption {
  label: string;
  odd: number | null;
  marketDescription: string;
  bookmaker?: string;
  oddsSource?: string;
  isRealOddVerified?: boolean;
}

/**
 * Retourne UNIQUEMENT les options de pronostic disposant de vraies cotes bookmaker vérifiées.
 * Aucune cote estimée, dérivée ou inventée n'est jamais ajoutée.
 */
export function getMatchBettingOptions(match: MatchData): MatchBettingOption[] {
  const options: MatchBettingOption[] = [];

  const dc1x = getRealBookmakerOddForMarket(match, 'DC1X');
  if (dc1x) {
    options.push({
      label: `${match.team1} ou Nul (1X)`,
      odd: dc1x.odd,
      marketDescription: `Double Chance 1X (${match.team1} ne perd pas) · ${dc1x.bookmaker}`,
      bookmaker: dc1x.bookmaker,
      oddsSource: dc1x.source,
      isRealOddVerified: true,
    });
  }

  const dcx2 = getRealBookmakerOddForMarket(match, 'DCX2');
  if (dcx2) {
    options.push({
      label: `Nul ou ${match.team2} (X2)`,
      odd: dcx2.odd,
      marketDescription: `Double Chance X2 (${match.team2} ne perd pas) · ${dcx2.bookmaker}`,
      bookmaker: dcx2.bookmaker,
      oddsSource: dcx2.source,
      isRealOddVerified: true,
    });
  }

  const dc12 = getRealBookmakerOddForMarket(match, 'DC12');
  if (dc12) {
    options.push({
      label: `${match.team1} ou ${match.team2} (12)`,
      odd: dc12.odd,
      marketDescription: `Double Chance 12 (Pas de match nul) · ${dc12.bookmaker}`,
      bookmaker: dc12.bookmaker,
      oddsSource: dc12.source,
      isRealOddVerified: true,
    });
  }

  const v1 = getRealBookmakerOddForMarket(match, 'V1');
  if (v1) {
    options.push({
      label: `Victoire ${match.team1} (V1)`,
      odd: v1.odd,
      marketDescription: `1X2 Temps Règlementaire - Victoire ${match.team1} · ${v1.bookmaker}`,
      bookmaker: v1.bookmaker,
      oddsSource: v1.source,
      isRealOddVerified: true,
    });
  }

  const vx = getRealBookmakerOddForMarket(match, 'VX');
  if (vx) {
    options.push({
      label: 'Match Nul (X)',
      odd: vx.odd,
      marketDescription: `1X2 Temps Règlementaire - Match Nul · ${vx.bookmaker}`,
      bookmaker: vx.bookmaker,
      oddsSource: vx.source,
      isRealOddVerified: true,
    });
  }

  const v2 = getRealBookmakerOddForMarket(match, 'V2');
  if (v2) {
    options.push({
      label: `Victoire ${match.team2} (V2)`,
      odd: v2.odd,
      marketDescription: `1X2 Temps Règlementaire - Victoire ${match.team2} · ${v2.bookmaker}`,
      bookmaker: v2.bookmaker,
      oddsSource: v2.source,
      isRealOddVerified: true,
    });
  }

  const over = getRealBookmakerOddForMarket(match, 'OVER');
  if (over && typeof match.odds?.overTotal === 'number' && match.odds.overTotal > 0) {
    options.push({
      label: `Total Plus de ${match.odds.overTotal} Buts`,
      odd: over.odd,
      marketDescription: `Total Plus de (${match.odds.overTotal}) buts · ${over.bookmaker}`,
      bookmaker: over.bookmaker,
      oddsSource: over.source,
      isRealOddVerified: true,
    });
  }

  return options;
}

interface RealSelectionResult {
  bet: string;
  odd: number;
  marketDescription: string;
  bookmaker: string;
  oddsSource: string;
  isRealOddVerified: true;
}

/**
 * Sélectionne UNIQUEMENT un marché disposant d'une vraie cote bookmaker vérifiée.
 * Retourne null si aucune cote réelle n'est disponible pour ce match.
 */
function extractRealMarketSelection(
  match: MatchData,
  preferredType?: 'SAFE' | 'VALUE'
): RealSelectionResult | null {
  if (!hasVerifiedBookmakerOdds(match.odds)) return null;

  const badge = String(match.prediction?.badge || '').toUpperCase();
  const v1 = getRealBookmakerOddForMarket(match, 'V1');
  const vx = getRealBookmakerOddForMarket(match, 'VX');
  const v2 = getRealBookmakerOddForMarket(match, 'V2');
  const dc1x = getRealBookmakerOddForMarket(match, 'DC1X');
  const dcx2 = getRealBookmakerOddForMarket(match, 'DCX2');
  const dc12 = getRealBookmakerOddForMarket(match, 'DC12');
  const over = getRealBookmakerOddForMarket(match, 'OVER');

  const homeFav = Boolean(v1 && v2 && v1.odd <= v2.odd);

  if (preferredType === 'SAFE') {
    if (badge.includes('1X') && dc1x) {
      return {
        bet: `${match.team1} ou Nul (1X)`,
        odd: dc1x.odd,
        marketDescription: `Double Chance 1X · Source : ${dc1x.bookmaker}`,
        bookmaker: dc1x.bookmaker,
        oddsSource: dc1x.source,
        isRealOddVerified: true,
      };
    }
    if (badge.includes('X2') && dcx2) {
      return {
        bet: `Nul ou ${match.team2} (X2)`,
        odd: dcx2.odd,
        marketDescription: `Double Chance X2 · Source : ${dcx2.bookmaker}`,
        bookmaker: dcx2.bookmaker,
        oddsSource: dcx2.source,
        isRealOddVerified: true,
      };
    }
    if (homeFav && dc1x) {
      return {
        bet: `${match.team1} ou Nul (1X)`,
        odd: dc1x.odd,
        marketDescription: `Double Chance 1X · Source : ${dc1x.bookmaker}`,
        bookmaker: dc1x.bookmaker,
        oddsSource: dc1x.source,
        isRealOddVerified: true,
      };
    }
    if (!homeFav && dcx2) {
      return {
        bet: `Nul ou ${match.team2} (X2)`,
        odd: dcx2.odd,
        marketDescription: `Double Chance X2 · Source : ${dcx2.bookmaker}`,
        bookmaker: dcx2.bookmaker,
        oddsSource: dcx2.source,
        isRealOddVerified: true,
      };
    }
    if (dc1x) {
      return {
        bet: `${match.team1} ou Nul (1X)`,
        odd: dc1x.odd,
        marketDescription: `Double Chance 1X · Source : ${dc1x.bookmaker}`,
        bookmaker: dc1x.bookmaker,
        oddsSource: dc1x.source,
        isRealOddVerified: true,
      };
    }
    if (dcx2) {
      return {
        bet: `Nul ou ${match.team2} (X2)`,
        odd: dcx2.odd,
        marketDescription: `Double Chance X2 · Source : ${dcx2.bookmaker}`,
        bookmaker: dcx2.bookmaker,
        oddsSource: dcx2.source,
        isRealOddVerified: true,
      };
    }
    if (dc12) {
      return {
        bet: `${match.team1} ou ${match.team2} (12)`,
        odd: dc12.odd,
        marketDescription: `Double Chance 12 · Source : ${dc12.bookmaker}`,
        bookmaker: dc12.bookmaker,
        oddsSource: dc12.source,
        isRealOddVerified: true,
      };
    }
  }

  if (preferredType === 'VALUE') {
    if ((badge.includes('V1') || badge.includes('(1)')) && v1) {
      return {
        bet: `Victoire ${match.team1} (V1)`,
        odd: v1.odd,
        marketDescription: `1X2 Temps Règlementaire (1) · Source : ${v1.bookmaker}`,
        bookmaker: v1.bookmaker,
        oddsSource: v1.source,
        isRealOddVerified: true,
      };
    }
    if ((badge.includes('V2') || badge.includes('(2)')) && v2) {
      return {
        bet: `Victoire ${match.team2} (V2)`,
        odd: v2.odd,
        marketDescription: `1X2 Temps Règlementaire (2) · Source : ${v2.bookmaker}`,
        bookmaker: v2.bookmaker,
        oddsSource: v2.source,
        isRealOddVerified: true,
      };
    }
    if (over && typeof match.odds?.overTotal === 'number') {
      return {
        bet: `Total Plus de ${match.odds.overTotal} Buts`,
        odd: over.odd,
        marketDescription: `Total Plus (${match.odds.overTotal}) · Source : ${over.bookmaker}`,
        bookmaker: over.bookmaker,
        oddsSource: over.source,
        isRealOddVerified: true,
      };
    }
    if (v1 && v2) {
      const pick = v1.odd <= v2.odd ? v1 : v2;
      const isHome = v1.odd <= v2.odd;
      return {
        bet: isHome ? `Victoire ${match.team1} (V1)` : `Victoire ${match.team2} (V2)`,
        odd: pick.odd,
        marketDescription: `1X2 Temps Règlementaire · Source : ${pick.bookmaker}`,
        bookmaker: pick.bookmaker,
        oddsSource: pick.source,
        isRealOddVerified: true,
      };
    }
  }

  // Fallback strict : uniquement les cotes bookmaker réellement disponibles
  if (v1 && (!v2 || v1.odd <= v2.odd)) {
    return {
      bet: `Victoire ${match.team1} (V1)`,
      odd: v1.odd,
      marketDescription: `1X2 Temps Règlementaire (1) · Source : ${v1.bookmaker}`,
      bookmaker: v1.bookmaker,
      oddsSource: v1.source,
      isRealOddVerified: true,
    };
  }
  if (v2) {
    return {
      bet: `Victoire ${match.team2} (V2)`,
      odd: v2.odd,
      marketDescription: `1X2 Temps Règlementaire (2) · Source : ${v2.bookmaker}`,
      bookmaker: v2.bookmaker,
      oddsSource: v2.source,
      isRealOddVerified: true,
    };
  }
  if (dc1x) {
    return {
      bet: `${match.team1} ou Nul (1X)`,
      odd: dc1x.odd,
      marketDescription: `Double Chance 1X · Source : ${dc1x.bookmaker}`,
      bookmaker: dc1x.bookmaker,
      oddsSource: dc1x.source,
      isRealOddVerified: true,
    };
  }
  if (dcx2) {
    return {
      bet: `Nul ou ${match.team2} (X2)`,
      odd: dcx2.odd,
      marketDescription: `Double Chance X2 · Source : ${dcx2.bookmaker}`,
      bookmaker: dcx2.bookmaker,
      oddsSource: dcx2.source,
      isRealOddVerified: true,
    };
  }
  if (vx) {
    return {
      bet: 'Match Nul (X)',
      odd: vx.odd,
      marketDescription: `1X2 Temps Règlementaire (X) · Source : ${vx.bookmaker}`,
      bookmaker: vx.bookmaker,
      oddsSource: vx.source,
      isRealOddVerified: true,
    };
  }
  if (over && typeof match.odds?.overTotal === 'number') {
    return {
      bet: `Total Plus de ${match.odds.overTotal} Buts`,
      odd: over.odd,
      marketDescription: `Total Plus (${match.odds.overTotal}) · Source : ${over.bookmaker}`,
      bookmaker: over.bookmaker,
      oddsSource: over.source,
      isRealOddVerified: true,
    };
  }

  return null;
}

/**
 * Construit les coupons du jour UNIQUEMENT à partir de matchs disposant de vraies cotes bookmaker.
 * Zéro cote inventée. Cote combinée = Cote 1 × Cote 2 × Cote 3 × ... (calcul exact).
 */
export function buildVerifiedOneXBetCoupons(
  matches: MatchData[],
  _fifaMatches: any[] = []
): GeneratedCoupon[] {
  if (!matches || matches.length === 0) return [];

  const now = new Date();
  const formattedTime = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const deduplicatedMatches = deduplicateMatchList(matches);

  // Conserver STRICTEMENT les matchs non terminés disposant de vraies cotes bookmaker
  const pool = deduplicatedMatches.filter((m) => {
    if (m.status === 'FINISHED' || (m as any).isFinished) return false;
    return hasVerifiedBookmakerOdds(m.odds);
  });

  if (pool.length === 0) return [];

  const coupons: GeneratedCoupon[] = [];
  const usedAcrossCoupons = new Set<string>();

  const pickDistinctPoolMatches = (orderedCandidates: MatchData[], count: number): MatchData[] => {
    const picked: MatchData[] = [];
    const seenLocal = new Set<string>();

    for (const m of orderedCandidates) {
      if (picked.length >= count) break;
      const key = getMatchDeduplicationKey(m.team1, m.team2, m.startDate);
      if (seenLocal.has(key) || usedAcrossCoupons.has(key)) continue;
      seenLocal.add(key);
      picked.push(m);
    }

    if (picked.length < count) {
      for (const m of orderedCandidates) {
        if (picked.length >= count) break;
        const key = getMatchDeduplicationKey(m.team1, m.team2, m.startDate);
        if (seenLocal.has(key)) continue;
        seenLocal.add(key);
        picked.push(m);
      }
    }

    for (const m of picked) {
      usedAcrossCoupons.add(getMatchDeduplicationKey(m.team1, m.team2, m.startDate));
    }
    return picked;
  };

  const buildItemsWithRealOdds = (
    selected: MatchData[],
    preferredType: 'SAFE' | 'VALUE',
    suffix: string
  ): CouponItem[] => {
    const items: CouponItem[] = [];
    for (const m of selected) {
      const sel = extractRealMarketSelection(m, preferredType);
      if (!sel) continue;
      items.push({
        id: `item-${m.id}-${suffix}`,
        match: m,
        selectedBet: sel.bet,
        odd: sel.odd,
        confidence: Math.round(Number(m.prediction?.reliabilityScore || m.prediction?.confidence || 0)),
        isValidated: false,
        marketDescription: sel.marketDescription,
        bookmaker: sel.bookmaker,
        oddsSource: sel.oddsSource,
        isRealOddVerified: true,
      });
    }
    return items;
  };

  const avgConf = (items: CouponItem[]): number => {
    if (items.length === 0) return 0;
    const sum = items.reduce((acc, it) => acc + (Number(it.confidence) || 0), 0);
    return Math.round(sum / items.length);
  };

  const sortedByReliability = [...pool].sort((a, b) => {
    const relA = a.prediction?.reliabilityScore || a.prediction?.confidence || 50;
    const relB = b.prediction?.reliabilityScore || b.prediction?.confidence || 50;
    return relB - relA;
  });

  // 0. COUPON SIMPLE DU JOUR
  const topSimpleMatch = pickDistinctPoolMatches(sortedByReliability, 1);
  const simpleItems = buildItemsWithRealOdds(topSimpleMatch, 'SAFE', 'simple');
  if (simpleItems.length === 1) {
    const combined = computeExactCombinedOdds(simpleItems);
    if (combined.valid && combined.totalOdds !== null) {
      const bookmakerLabel = simpleItems[0].bookmaker || '1xBet';
      const conf = avgConf(simpleItems);
      coupons.push({
        id: 'coupon-simple-du-jour',
        ticketNumber: generateUniqueTicketNumber('coupon-simple-du-jour'),
        bookingCode: '',
        isShareCodeObtained: false,
        isRealVerifiedOneXBet: false,
        shareCodeStatus: 'GENERATED_LOCAL',
        shareCodeObtainedAt: formattedTime,
        shareCodeSource: `Cote réelle vérifiée · ${bookmakerLabel}`,
        categoryKey: 'SIMPLE',
        couponType: 'SIMPLE',
        bookmaker: bookmakerLabel,
        title: 'COUPON SIMPLE DU JOUR',
        tagline: `Pari Unique · ${simpleItems[0].match.league}`,
        confidenceTag: `Confiance ${conf}% · ${bookmakerLabel}`,
        confidencePercent: conf,
        totalOdds: combined.totalOdds,
        isCombinedOddsVerified: true,
        combinedOddsFormula: combined.formula || undefined,
        riskLevel: 'PRUDENT',
        isFree: true,
        items: simpleItems,
        createdTime: "Aujourd'hui • Match à venir",
        status: 'ACTIF',
        potentialWin10k: Math.round(10000 * combined.totalOdds),
        marketCategory: simpleItems[0].match.league,
      });
    }
  }

  // 1. COMBINÉ PRUDENT (2 matchs)
  const safeMatches = pickDistinctPoolMatches(sortedByReliability, Math.min(2, pool.length));
  const safeItems = buildItemsWithRealOdds(safeMatches, 'SAFE', 'safe');
  if (safeItems.length >= 2) {
    const combined = computeExactCombinedOdds(safeItems);
    if (combined.valid && combined.totalOdds !== null) {
      const leagueNames = Array.from(new Set(safeItems.map((i) => i.match.league))).join(' & ');
      const bookmakers = Array.from(new Set(safeItems.map((i) => i.bookmaker).filter(Boolean))).join(' / ') || '1xBet';
      const conf = avgConf(safeItems);
      coupons.push({
        id: 'coupon-safe-cote-2',
        ticketNumber: generateUniqueTicketNumber('coupon-safe-cote-2'),
        bookingCode: '',
        isShareCodeObtained: false,
        isRealVerifiedOneXBet: false,
        shareCodeStatus: 'GENERATED_LOCAL',
        shareCodeObtainedAt: formattedTime,
        shareCodeSource: `Cotes réelles vérifiées · ${bookmakers}`,
        categoryKey: 'SAFE',
        couponType: 'COMBINE',
        bookmaker: bookmakers,
        title: 'COMBINÉ PRUDENT DU JOUR',
        tagline: `Championnats : ${leagueNames || 'Football'}`,
        confidenceTag: `Cote exacte ${combined.totalOdds.toFixed(2)} · ${bookmakers}`,
        confidencePercent: conf,
        totalOdds: combined.totalOdds,
        isCombinedOddsVerified: true,
        combinedOddsFormula: combined.formula || undefined,
        riskLevel: 'PRUDENT',
        isFree: true,
        items: safeItems,
        createdTime: "Aujourd'hui • Matchs à venir",
        status: 'ACTIF',
        potentialWin10k: Math.round(10000 * combined.totalOdds),
        marketCategory: leagueNames || 'Football',
      });
    }
  }

  // 2. CONFIANCE DU JOUR (jusqu'à 3 matchs)
  const confianceMatches = pickDistinctPoolMatches(sortedByReliability, Math.min(3, pool.length));
  const confianceItems = buildItemsWithRealOdds(confianceMatches, 'SAFE', 'confiance');
  if (confianceItems.length >= 2) {
    const combined = computeExactCombinedOdds(confianceItems);
    if (combined.valid && combined.totalOdds !== null) {
      const leagueNames = Array.from(new Set(confianceItems.map((i) => i.match.league))).join(' & ');
      const bookmakers = Array.from(new Set(confianceItems.map((i) => i.bookmaker).filter(Boolean))).join(' / ') || '1xBet';
      const conf = avgConf(confianceItems);
      coupons.push({
        id: 'coupon-confiance-du-jour',
        ticketNumber: generateUniqueTicketNumber('coupon-confiance-du-jour'),
        bookingCode: '',
        isShareCodeObtained: false,
        isRealVerifiedOneXBet: false,
        shareCodeStatus: 'GENERATED_LOCAL',
        shareCodeObtainedAt: formattedTime,
        shareCodeSource: `Cotes réelles vérifiées · ${bookmakers}`,
        categoryKey: 'CONFIANCE',
        couponType: 'COMBINE',
        bookmaker: bookmakers,
        title: 'CONFIANCE DU JOUR',
        tagline: `Championnats : ${leagueNames || 'Football'}`,
        confidenceTag: `Confiance ${conf}% · ${bookmakers}`,
        confidencePercent: conf,
        totalOdds: combined.totalOdds,
        isCombinedOddsVerified: true,
        combinedOddsFormula: combined.formula || undefined,
        riskLevel: 'PRUDENT',
        isFree: true,
        items: confianceItems,
        createdTime: "Aujourd'hui • Matchs à venir",
        status: 'ACTIF',
        potentialWin10k: Math.round(10000 * combined.totalOdds),
        marketCategory: leagueNames || 'Football',
      });
    }
  }

  // 3. COMBINÉ VALUE / GROSSE COTE (jusqu'à 4 matchs)
  const grosCoteMatches = pickDistinctPoolMatches(pool, Math.min(4, pool.length));
  const grosCoteItems = buildItemsWithRealOdds(grosCoteMatches, 'VALUE', 'gros');
  if (grosCoteItems.length >= 2) {
    const combined = computeExactCombinedOdds(grosCoteItems);
    if (combined.valid && combined.totalOdds !== null) {
      const leagueNames = Array.from(new Set(grosCoteItems.map((i) => i.match.league))).join(' & ');
      const bookmakers = Array.from(new Set(grosCoteItems.map((i) => i.bookmaker).filter(Boolean))).join(' / ') || '1xBet';
      const conf = avgConf(grosCoteItems);
      coupons.push({
        id: 'coupon-gros-cote-du-jour',
        ticketNumber: generateUniqueTicketNumber('coupon-gros-cote-du-jour'),
        bookingCode: '',
        isShareCodeObtained: false,
        isRealVerifiedOneXBet: false,
        shareCodeStatus: 'GENERATED_LOCAL',
        shareCodeObtainedAt: formattedTime,
        shareCodeSource: `Cotes réelles vérifiées · ${bookmakers}`,
        categoryKey: 'GROS_COTE',
        couponType: 'COMBINE',
        bookmaker: bookmakers,
        title: 'COMBINÉ VALUE DU JOUR',
        tagline: `Championnats : ${leagueNames || 'Multi-Championnats'}`,
        confidenceTag: `Cote exacte ${combined.totalOdds.toFixed(2)} · ${bookmakers}`,
        confidencePercent: conf,
        totalOdds: combined.totalOdds,
        isCombinedOddsVerified: true,
        combinedOddsFormula: combined.formula || undefined,
        riskLevel: 'RISQUE',
        isFree: true,
        items: grosCoteItems,
        createdTime: "Aujourd'hui • Matchs à venir",
        status: 'ACTIF',
        potentialWin10k: Math.round(10000 * combined.totalOdds),
        marketCategory: leagueNames || 'Multi-Championnats',
      });
    }
  }

  return coupons;
}

/**
 * Générateur à la demande d'un combiné personnalisé.
 * Utilise strictement les vraies cotes bookmaker ; si une cote manque, affiche « Cote indisponible ».
 */
export function createCustomOneXBetCoupon(
  selectedMatches: MatchData[],
  targetRisk: RiskLevel = 'EQUILIBRE'
): GeneratedCoupon {
  const preferred = targetRisk === 'PRUDENT' ? 'SAFE' : targetRisk === 'RISQUE' ? 'VALUE' : undefined;
  const items: CouponItem[] = selectedMatches.map((m) => {
    const sel = extractRealMarketSelection(m, preferred);
    if (!sel) {
      return {
        id: `custom-item-${m.id}-${Date.now()}`,
        match: m,
        selectedBet: m.prediction?.badge || UNAVAILABLE_ODD_LABEL,
        odd: null,
        confidence: Math.round(Number(m.prediction?.confidence || 0)),
        isValidated: false,
        marketDescription: UNAVAILABLE_ODD_LABEL,
        isRealOddVerified: false,
      };
    }
    return {
      id: `custom-item-${m.id}-${Date.now()}`,
      match: m,
      selectedBet: sel.bet,
      odd: sel.odd,
      confidence: Math.round(Number(m.prediction?.confidence || 0)),
      isValidated: true,
      marketDescription: sel.marketDescription,
      bookmaker: sel.bookmaker,
      oddsSource: sel.oddsSource,
      isRealOddVerified: true,
    };
  });

  const combined = computeExactCombinedOdds(items);
  const ticketNumber = generateUniqueTicketNumber();
  const formattedTime = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const bookmakers = Array.from(new Set(items.map((i) => i.bookmaker).filter(Boolean))).join(' / ') || 'Bookmaker officiel';

  return {
    id: `custom-1xbet-${Date.now()}`,
    ticketNumber,
    bookingCode: '',
    isShareCodeObtained: false,
    isRealVerifiedOneXBet: false,
    shareCodeStatus: 'GENERATED_LOCAL',
    shareCodeObtainedAt: formattedTime,
    shareCodeSource: combined.valid ? `Cotes réelles vérifiées · ${bookmakers}` : UNAVAILABLE_ODD_LABEL,
    categoryKey: 'EQUILIBRE',
    couponType: selectedMatches.length === 1 ? 'SIMPLE' : 'COMBINE',
    bookmaker: bookmakers,
    title: `Combiné Personnalisé (${selectedMatches.length} Matchs)`,
    tagline: `Ticket N° ${ticketNumber} · Calcul exact vérifié`,
    confidenceTag: combined.valid && combined.totalOdds !== null
      ? `Cote combinée exacte : ${combined.totalOdds.toFixed(2)}`
      : UNAVAILABLE_ODD_LABEL,
    confidencePercent:
      items.length > 0
        ? Math.round(items.reduce((acc, it) => acc + (Number(it.confidence) || 0), 0) / items.length)
        : 0,
    totalOdds: combined.totalOdds,
    isCombinedOddsVerified: combined.valid,
    combinedOddsFormula: combined.formula || undefined,
    riskLevel: targetRisk,
    isFree: true,
    items,
    createdTime: formattedTime,
    status: 'ACTIF',
    potentialWin10k: combined.totalOdds !== null ? Math.round(10000 * combined.totalOdds) : 0,
    marketCategory: 'Combiné Personnalisé',
  };
}

/**
 * Générateur de pari combiné express en 1 clic.
 * Utilise strictement des matchs actifs disposant de vraies cotes bookmaker vérifiées.
 */
export function generateOneClickExpressCoupon(
  matches: MatchData[],
  options?: {
    bookmaker?: '1xBet' | 'PariPesa';
    maxLegs?: number;
    stake?: number;
  }
): { coupon: GeneratedCoupon | null; reason?: string } {
  if (!matches || matches.length === 0) {
    return {
      coupon: null,
      reason: "Aucun match réel n'est disponible pour générer le combiné express.",
    };
  }

  const todayStr = new Date().toISOString().split('T')[0];
  const deduplicated = deduplicateMatchList(matches);

  const eligible = deduplicated.filter((m) => {
    if (m.status === 'FINISHED' || (m as any).isFinished) return false;
    return Boolean(m.team1 && m.team2 && m.prediction && hasVerifiedBookmakerOdds(m.odds));
  });

  if (eligible.length === 0) {
    return {
      coupon: null,
      reason: 'Aucun match actif avec cotes bookmaker réelles vérifiées n’est disponible actuellement.',
    };
  }

  const todayFirst = eligible.filter((m) => m.status === 'LIVE' || !m.startDate || m.startDate === todayStr);
  const pool = todayFirst.length > 0 ? todayFirst : eligible;

  const scoreMatchConfidence = (m: MatchData): number => {
    const reliability = Number(m.prediction?.reliabilityScore ?? m.prediction?.confidence ?? 50);
    const baseConf = Number(m.prediction?.confidence ?? 50);
    const safetyConf = Number(m.prediction?.safetyConfidence ?? baseConf);
    const certifiedBonus = m.prediction?.isAiCertified ? 4 : 0;
    const upcomingBonus = m.status === 'UPCOMING' ? 2 : 0;
    return reliability * 0.45 + safetyConf * 0.35 + baseConf * 0.2 + certifiedBonus + upcomingBonus;
  };

  const sorted = [...pool].sort((a, b) => scoreMatchConfidence(b) - scoreMatchConfidence(a));
  const maxLegs = Math.max(1, Math.min(5, options?.maxLegs ?? 3));

  const items: CouponItem[] = [];
  let confidenceSum = 0;

  for (const m of sorted) {
    if (items.length >= maxLegs) break;
    const sel = extractRealMarketSelection(m, 'SAFE');
    if (!sel) continue;
    const itemConf = Math.min(
      99,
      Math.round(
        Number(m.prediction?.safetyConfidence ?? m.prediction?.reliabilityScore ?? m.prediction?.confidence ?? 0)
      )
    );
    confidenceSum += itemConf;
    items.push({
      id: `express-item-${m.id}-${Date.now()}-${items.length}`,
      match: m,
      selectedBet: sel.bet,
      odd: sel.odd,
      confidence: itemConf,
      isValidated: true,
      marketDescription: sel.marketDescription,
      bookmaker: sel.bookmaker,
      oddsSource: sel.oddsSource,
      isRealOddVerified: true,
    });
  }

  if (items.length === 0) {
    return {
      coupon: null,
      reason: 'Aucune cote bookmaker réelle vérifiée disponible pour les sélections du jour.',
    };
  }

  const combined = computeExactCombinedOdds(items);
  if (!combined.valid || combined.totalOdds === null) {
    return {
      coupon: null,
      reason: 'Cotes réelles incomplètes : impossible de calculer une cote combinée vérifiée.',
    };
  }

  const avgConfidence = Math.round(confidenceSum / items.length);
  const bookmakers = Array.from(new Set(items.map((i) => i.bookmaker).filter(Boolean))).join(' / ') || (options?.bookmaker || '1xBet');
  const stake = options?.stake || 10000;
  const formattedTime = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const rawTicket = generateUniqueTicketNumber();
  const ticketNumber = rawTicket.replace(/^DXZ-/, 'DXZ-EXP-');
  const leagues = Array.from(new Set(items.map((i) => i.match.league).filter(Boolean))).slice(0, 3).join(' · ');

  return {
    coupon: {
      id: `express-1click-${Date.now()}`,
      ticketNumber,
      bookingCode: '',
      isShareCodeObtained: false,
      isRealVerifiedOneXBet: false,
      shareCodeStatus: 'GENERATED_LOCAL',
      shareCodeObtainedAt: formattedTime,
      shareCodeSource: `Cotes réelles vérifiées · ${bookmakers}`,
      categoryKey: 'CONFIANCE',
      couponType: items.length === 1 ? 'SIMPLE' : 'COMBINE',
      bookmaker: bookmakers,
      title: 'COMBINÉ EXPRESS · COTES RÉELLES VÉRIFIÉES',
      tagline: `Ticket N° ${ticketNumber} · ${leagues || 'Sélections vérifiées'}`,
      confidenceTag: `Confiance ${avgConfidence}% · ${bookmakers}`,
      confidencePercent: avgConfidence,
      totalOdds: combined.totalOdds,
      isCombinedOddsVerified: true,
      combinedOddsFormula: combined.formula || undefined,
      riskLevel: 'PRUDENT',
      isFree: true,
      items,
      createdTime: `Express généré à ${formattedTime}`,
      status: 'ACTIF',
      potentialWin10k: Math.round(stake * combined.totalOdds),
      marketCategory: leagues || 'Cotes Réelles Vérifiées',
    },
  };
}

/**
 * Génère le contenu texte formaté pour téléchargement du coupon
 */
export function generateCouponDownloadText(coupon: GeneratedCoupon, stake = 10000): string {
  const combined = computeExactCombinedOdds(coupon.items, coupon.totalOdds);
  const estimatedWin =
    combined.valid && combined.totalOdds !== null ? Math.round(stake * combined.totalOdds) : null;
  const ticketRef = coupon.ticketNumber || `DXZ-${coupon.id.slice(-6).toUpperCase()}`;
  const code1x = coupon.bookingCode1xBet || (coupon.bookmaker === '1xBet' ? coupon.bookingCode : '');
  const codePP = coupon.bookingCodePariPesa || (coupon.bookmaker === 'PariPesa' ? coupon.bookingCode : '');
  const exactBlock = formatCouponExactText({
    coupon: { ...coupon, totalOdds: combined.totalOdds },
    ticketNumber: ticketRef,
    html: false,
  });

  return `${exactBlock}

-----------------------------------------------------
SIMULATION DE MISE (${stake.toLocaleString('fr-FR')} FCFA)
-----------------------------------------------------
Cote combinée vérifiée : ${combined.formatted}${combined.formula ? ` (${combined.formula})` : ''}
Gain potentiel estimé : ${estimatedWin !== null ? `${estimatedWin.toLocaleString('fr-FR')} FCFA` : UNAVAILABLE_ODD_LABEL}
${
  code1x || codePP
    ? `Code à charger sur ${code1x ? '1xBet' : 'PariPesa'} : ${code1x || codePP}`
    : `Ticket officiel DENJXZ12 BET · Cotes réelles vérifiées.`
}`;
}

/**
 * Déclenche le téléchargement du fichier texte du coupon dans le navigateur
 */
export function downloadCouponAsTextFile(coupon: GeneratedCoupon, stake = 10000): void {
  try {
    const textContent = generateCouponDownloadText(coupon, stake);
    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const ref = coupon.bookingCode || coupon.ticketNumber || coupon.id;
    a.download = `DENJXZ12_Ticket_${ref}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (err) {
    console.error('Erreur téléchargement coupon:', err);
  }
}
