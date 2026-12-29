import fs from 'fs';
import path from 'path';
import { GeneratedCoupon, MatchData } from '../types';
import { buildVerifiedOneXBetCoupons, generateUniqueTicketNumber } from '../utils/oneXBetCoupons';
import { verifyAndNormalizeCoupon } from '../utils/oddsVerifier';
import { attachMatchingOneXBetAndroidCodeToCoupon } from './oneXBetAndroidModule';

const DEMO_PLACEHOLDER_CODES = new Set([
  'SP162', 'PPS16', 'SF202', 'PPSAF', 'CF95X', 'PPCNF', 'GR864', 'PPGRS'
]);

const DATA_DIR = path.join(process.cwd(), 'data');
const COUPONS_FILE = path.join(DATA_DIR, 'coupons.json');

// Assurer l'existence du dossier data
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export interface StoredCoupon extends GeneratedCoupon {
  isRealVerifiedOneXBet?: boolean;
  verifiedScreenshot?: string;
  notes?: string;
}

import { getFinishedMatchesToday } from './historyManager';

// Les coupons officiels du jour (Coupon Simple & Combinés 1xBet & PariPesa)
const INITIAL_COUPONS: StoredCoupon[] = [
  // 0. COUPON SIMPLE DU JOUR
  {
    id: 'coupon-simple-du-jour',
    bookingCode: 'SP162',
    bookingCode1xBet: 'SP162',
    bookingCodePariPesa: 'PPS16',
    isShareCodeObtained: true,
    isRealVerifiedOneXBet: true,
    shareCodeStatus: 'OBTAINED_AND_VERIFIED',
    shareCodeObtainedAt: '17:30',
    shareCodeSource: 'Codes Officiels 1xBet & PariPesa (Vérifiés)',
    categoryKey: 'SIMPLE',
    couponType: 'SIMPLE',
    bookmaker: '1xBet',
    title: 'COUPON SIMPLE DU JOUR',
    tagline: 'Championnat : Serie A (Italie)',
    confidenceTag: 'Indice Confiance Simple 98%',
    confidencePercent: 98,
    totalOdds: 1.62,
    riskLevel: 'PRUDENT',
    isFree: true,
    createdTime: 'Aujourd\'hui • Match à venir',
    status: 'ACTIF',
    potentialWin10k: 16200,
    marketCategory: 'Serie A (Italie)',
    items: [
      {
        id: 'item-milan-simple',
        match: {
          id: 'fd-558549',
          team1: 'AC Milan',
          team2: 'Bologna',
          league: 'Serie A',
          leagueCategory: 'Italie',
          startTime: '17:30',
          startDate: '2026-10-28',
          status: 'UPCOMING',
          odds: { v1: 1.62, vx: 3.70, v2: 4.60, overTotal: 2.5 },
          prediction: {
            badge: '1X (AC MILAN OU NUL)',
            confidence: 98,
            riskLevel: 'PRUDENT',
            explanation: 'AC Milan favori à San Siro avec un historique très favorable face à Bologna.',
            safetyBet: '1X (AC Milan ou Nul)',
            safetyConfidence: 98
          },
          isVerified: true
        },
        selectedBet: 'AC Milan ou Nul (1X)',
        odd: 1.62,
        confidence: 98,
        isValidated: false,
        marketDescription: 'Marché 1xBet / PariPesa : Double Chance 1X'
      }
    ]
  },
  // 1. SAFE DE CÔTE 2 DU JOUR
  {
    id: 'coupon-safe-cote-2',
    bookingCode: 'SF202',
    bookingCode1xBet: 'SF202',
    bookingCodePariPesa: 'PPSAF',
    isShareCodeObtained: true,
    isRealVerifiedOneXBet: true,
    shareCodeStatus: 'OBTAINED_AND_VERIFIED',
    shareCodeObtainedAt: '17:30',
    shareCodeSource: 'Codes Officiels 1xBet & PariPesa (Vérifiés)',
    categoryKey: 'SAFE',
    couponType: 'COMBINE',
    bookmaker: '1xBet',
    title: 'SAFE DE CÔTE 2 DU JOUR',
    tagline: 'Championnats : Serie A (Italie)',
    confidenceTag: 'Double Code Certifié 1xBet / PariPesa · 98% Fiabilité IA',
    confidencePercent: 98,
    totalOdds: 2.02,
    riskLevel: 'PRUDENT',
    isFree: true,
    createdTime: 'Aujourd\'hui • Matchs à venir',
    status: 'ACTIF',
    potentialWin10k: 20200,
    marketCategory: 'Serie A (Italie)',
    items: [
      {
        id: 'item-milan-bologna',
        match: {
          id: 'fd-558549',
          team1: 'AC Milan',
          team2: 'Bologna',
          league: 'Serie A',
          leagueCategory: 'Italie',
          startTime: '17:30',
          startDate: '2026-10-28',
          status: 'UPCOMING',
          odds: { v1: 1.69, vx: 3.70, v2: 4.60, overTotal: 2.5 },
          prediction: {
            badge: '1X (AC MILAN OU NUL)',
            confidence: 94,
            riskLevel: 'PRUDENT',
            explanation: 'AC Milan favori à San Siro avec un historique très favorable face à Bologna.',
            safetyBet: '1X (AC Milan ou Nul)',
            safetyConfidence: 95
          },
          isVerified: true
        },
        selectedBet: 'AC Milan ou Nul (1X)',
        odd: 1.44,
        confidence: 95,
        isValidated: false,
        marketDescription: 'Marché 1xBet / PariPesa : Double Chance 1X'
      },
      {
        id: 'item-venezia-inter',
        match: {
          id: 'fd-558550',
          team1: 'Venezia',
          team2: 'Inter Milan',
          league: 'Serie A',
          leagueCategory: 'Italie',
          startTime: '17:30',
          startDate: '2026-10-28',
          status: 'UPCOMING',
          odds: { v1: 7.00, vx: 5.25, v2: 1.34, overTotal: 2.5 },
          prediction: {
            badge: 'VICTOIRE INTER MILAN (2)',
            confidence: 96,
            riskLevel: 'PRUDENT',
            explanation: 'Inter Milan nettement supérieur techniquement et en lutte pour le sommet.',
            safetyBet: 'Inter Milan ou Nul (X2)',
            safetyConfidence: 97
          },
          isVerified: true
        },
        selectedBet: 'Victoire Inter Milan (2)',
        odd: 1.40,
        confidence: 96,
        isValidated: false,
        marketDescription: 'Marché 1xBet / PariPesa : Victoire Équipe 2'
      }
    ]
  },

  // 2. CONFIANCE DU JOUR
  {
    id: 'coupon-confiance-du-jour',
    bookingCode: 'CF95X',
    bookingCode1xBet: 'CF95X',
    bookingCodePariPesa: 'PPCNF',
    isShareCodeObtained: true,
    isRealVerifiedOneXBet: true,
    shareCodeStatus: 'OBTAINED_AND_VERIFIED',
    shareCodeObtainedAt: '19:45',
    shareCodeSource: 'Codes Officiels 1xBet & PariPesa (Vérifiés)',
    categoryKey: 'CONFIANCE',
    couponType: 'COMBINE',
    bookmaker: '1xBet',
    title: 'CONFIANCE DU JOUR',
    tagline: 'Championnats : Serie A (Italie) & Brésil Série A',
    confidenceTag: 'Indice Confiance IA 96%',
    confidencePercent: 96,
    totalOdds: 2.84,
    riskLevel: 'PRUDENT',
    isFree: true,
    createdTime: 'Aujourd\'hui • Matchs à venir',
    status: 'ACTIF',
    potentialWin10k: 28400,
    marketCategory: 'Serie A & Brésil Série A',
    items: [
      {
        id: 'item-monza-napoli',
        match: {
          id: 'fd-558554',
          team1: 'Monza',
          team2: 'Napoli',
          league: 'Serie A',
          leagueCategory: 'Italie',
          startTime: '19:45',
          startDate: '2026-10-28',
          status: 'UPCOMING',
          odds: { v1: 4.20, vx: 3.80, v2: 1.71, overTotal: 2.5 },
          prediction: {
            badge: 'X2 (NAPOLI OU NUL)',
            confidence: 94,
            riskLevel: 'PRUDENT',
            explanation: 'Napoli impérial à l\'extérieur face à Monza.',
            safetyBet: 'Napoli ou Nul (X2)',
            safetyConfidence: 95
          },
          isVerified: true
        },
        selectedBet: 'Napoli ou Nul (X2)',
        odd: 1.38,
        confidence: 95,
        isValidated: false,
        marketDescription: 'Marché 1xBet / PariPesa : Double Chance X2'
      },
      {
        id: 'item-genoa-juventus',
        match: {
          id: 'fd-558552',
          team1: 'Genoa',
          team2: 'Juventus',
          league: 'Serie A',
          leagueCategory: 'Italie',
          startTime: '19:45',
          startDate: '2026-10-28',
          status: 'UPCOMING',
          odds: { v1: 5.00, vx: 3.40, v2: 1.71, overTotal: 2.5 },
          prediction: {
            badge: 'TOTAL : MOINS DE 3.5 BUTS',
            confidence: 93,
            riskLevel: 'PRUDENT',
            explanation: 'Bloc défensif rigoureux de la Juventus, match fermé attendu.',
            safetyBet: 'Total Moins de 3.5 buts',
            safetyConfidence: 94
          },
          isVerified: true
        },
        selectedBet: 'Total Moins de 3.5 Buts',
        odd: 1.42,
        confidence: 93,
        isValidated: false,
        marketDescription: 'Marché 1xBet / PariPesa : Total Moins (3.5) Buts'
      },
      {
        id: 'item-santos-palmeiras',
        match: {
          id: 'fd-555068',
          team1: 'Santos',
          team2: 'Palmeiras',
          league: 'Série A Brasil',
          leagueCategory: 'Brésil',
          startTime: '22:30',
          startDate: '2026-10-28',
          status: 'UPCOMING',
          odds: { v1: 7.50, vx: 4.20, v2: 1.46, overTotal: 2.5 },
          prediction: {
            badge: 'X2 (PALMEIRAS OU NUL)',
            confidence: 95,
            riskLevel: 'PRUDENT',
            explanation: 'Palmeiras en grande forme dans le choc Pauliste.',
            safetyBet: 'Palmeiras ou Nul (X2)',
            safetyConfidence: 96
          },
          isVerified: true
        },
        selectedBet: 'Palmeiras ou Nul (X2)',
        odd: 1.45,
        confidence: 95,
        isValidated: false,
        marketDescription: 'Marché 1xBet / PariPesa : Double Chance X2'
      }
    ]
  },

  // 3. GROS CÔTE DU JOUR
  {
    id: 'coupon-gros-cote-du-jour',
    bookingCode: 'GR864',
    bookingCode1xBet: 'GR864',
    bookingCodePariPesa: 'PPGRS',
    isShareCodeObtained: true,
    isRealVerifiedOneXBet: true,
    shareCodeStatus: 'OBTAINED_AND_VERIFIED',
    shareCodeObtainedAt: '17:30',
    shareCodeSource: 'Codes Officiels 1xBet & PariPesa (Vérifiés)',
    categoryKey: 'GROS_COTE',
    couponType: 'COMBINE',
    bookmaker: '1xBet',
    title: 'GROS CÔTE DU JOUR',
    tagline: 'Championnats : Serie A (Italie) & Brésil Série A',
    confidenceTag: 'Grosse Cote Value 8.64',
    confidencePercent: 82,
    totalOdds: 8.64,
    riskLevel: 'RISQUE',
    isFree: true,
    createdTime: 'Aujourd\'hui • Matchs à venir',
    status: 'ACTIF',
    potentialWin10k: 86400,
    marketCategory: 'Serie A & Brésil Série A',
    items: [
      {
        id: 'item-acmilan-win',
        match: {
          id: 'fd-558549',
          team1: 'AC Milan',
          team2: 'Bologna',
          league: 'Serie A',
          leagueCategory: 'Italie',
          startTime: '17:30',
          startDate: '2026-10-28',
          status: 'UPCOMING',
          odds: { v1: 1.69, vx: 3.70, v2: 4.60, overTotal: 2.5 },
          prediction: {
            badge: 'VICTOIRE AC MILAN (1)',
            confidence: 88,
            riskLevel: 'EQUILIBRE',
            explanation: 'Victoire de Milan recherchée pour maximiser la cote combinée.'
          },
          isVerified: true
        },
        selectedBet: 'Temps réglementaire : Victoire AC Milan (1)',
        odd: 1.69,
        confidence: 88,
        isValidated: false,
        marketDescription: 'Marché 1xBet / PariPesa : 1X2 - V1'
      },
      {
        id: 'item-napoli-win',
        match: {
          id: 'fd-558554',
          team1: 'Monza',
          team2: 'Napoli',
          league: 'Serie A',
          leagueCategory: 'Italie',
          startTime: '19:45',
          startDate: '2026-10-28',
          status: 'UPCOMING',
          odds: { v1: 4.20, vx: 3.80, v2: 1.71, overTotal: 2.5 },
          prediction: {
            badge: 'VICTOIRE NAPOLI (2)',
            confidence: 89,
            riskLevel: 'EQUILIBRE',
            explanation: 'Napoli en dynamique positive pour la victoire en déplacement.'
          },
          isVerified: true
        },
        selectedBet: 'Temps réglementaire : Victoire Napoli (2)',
        odd: 1.71,
        confidence: 89,
        isValidated: false,
        marketDescription: 'Marché 1xBet / PariPesa : 1X2 - V2'
      },
      {
        id: 'item-juventus-win',
        match: {
          id: 'fd-558552',
          team1: 'Genoa',
          team2: 'Juventus',
          league: 'Serie A',
          leagueCategory: 'Italie',
          startTime: '19:45',
          startDate: '2026-10-28',
          status: 'UPCOMING',
          odds: { v1: 5.00, vx: 3.40, v2: 1.71, overTotal: 2.5 },
          prediction: {
            badge: 'VICTOIRE JUVENTUS (2)',
            confidence: 87,
            riskLevel: 'EQUILIBRE',
            explanation: 'Juventus solide défensivement avec un bon avantage offensif.'
          },
          isVerified: true
        },
        selectedBet: 'Temps réglementaire : Victoire Juventus (2)',
        odd: 1.71,
        confidence: 87,
        isValidated: false,
        marketDescription: 'Marché 1xBet / PariPesa : 1X2 - V2'
      },
      {
        id: 'item-bragantino-btts',
        match: {
          id: 'fd-555062',
          team1: 'Bragantino',
          team2: 'Chapecoense',
          league: 'Série A Brasil',
          leagueCategory: 'Brésil',
          startTime: '22:30',
          startDate: '2026-10-28',
          status: 'UPCOMING',
          odds: { v1: 2.52, vx: 3.37, v2: 2.77, overTotal: 2.5 },
          prediction: {
            badge: 'LES 2 ÉQUIPES MARQUENT : OUI',
            confidence: 86,
            riskLevel: 'EQUILIBRE',
            explanation: 'Deux équipes très portées sur l\'offensive au Brésil.'
          },
          isVerified: true
        },
        selectedBet: 'Les 2 Équipes Marquent : OUI',
        odd: 1.75,
        confidence: 86,
        isValidated: false,
        marketDescription: 'Marché 1xBet / PariPesa : Les deux équipes marquent - OUI'
      }
    ]
  }
];

function isLegacyDemoCoupon(coupon: any): boolean {
  if (!coupon) return true;
  const code = String(coupon.bookingCode || '').toUpperCase();
  const code1x = String(coupon.bookingCode1xBet || '').toUpperCase();
  const codePP = String(coupon.bookingCodePariPesa || '').toUpperCase();
  if (
    (code && DEMO_PLACEHOLDER_CODES.has(code)) ||
    (code1x && DEMO_PLACEHOLDER_CODES.has(code1x)) ||
    (codePP && DEMO_PLACEHOLDER_CODES.has(codePP))
  ) {
    return true;
  }
  return false;
}

export function readStoredCoupons(): StoredCoupon[] {
  try {
    if (!fs.existsSync(COUPONS_FILE)) {
      fs.writeFileSync(COUPONS_FILE, JSON.stringify([], null, 2), 'utf8');
      return [];
    }
    const raw = fs.readFileSync(COUPONS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [];
    }
    // Exclure les combinés terminés et les anciens coupons de démonstration à cotes fictives
    const cleaned = parsed.filter(
      (c: any) =>
        c &&
        c.status !== 'TERMINE' &&
        c.status !== 'FINISHED' &&
        !isLegacyDemoCoupon(c)
    );
    if (cleaned.length !== parsed.length) {
      writeStoredCoupons(cleaned);
    }
    return cleaned;
  } catch (err) {
    console.error('[CouponManager] Erreur lecture coupons.json:', err);
    return [];
  }
}

export function writeStoredCoupons(coupons: StoredCoupon[]): void {
  try {
    fs.writeFileSync(COUPONS_FILE, JSON.stringify(coupons, null, 2), 'utf8');
  } catch (err) {
    console.error('[CouponManager] Erreur écriture coupons.json:', err);
  }
}

export function updateCouponBookingCode(
  couponId: string,
  newCode: string,
  isRealVerified = true,
  bookmaker: '1xBet' | 'PariPesa' = '1xBet',
  codePariPesa?: string
): StoredCoupon | null {
  const coupons = readStoredCoupons();
  const cleanCode = newCode.trim().toUpperCase();
  const idx = coupons.findIndex((c) => c.id === couponId);
  const nowTime = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  if (idx !== -1) {
    coupons[idx].bookingCode = cleanCode;
    if (bookmaker === 'PariPesa') {
      coupons[idx].bookingCodePariPesa = cleanCode;
      if (!coupons[idx].bookingCode1xBet) {
        coupons[idx].bookingCode1xBet = cleanCode;
      }
    } else {
      coupons[idx].bookingCode1xBet = cleanCode;
    }
    if (codePariPesa) {
      coupons[idx].bookingCodePariPesa = codePariPesa.trim().toUpperCase();
    }
    coupons[idx].isRealVerifiedOneXBet = isRealVerified;
    coupons[idx].isShareCodeObtained = true;
    coupons[idx].shareCodeStatus = 'OBTAINED_AND_VERIFIED';
    coupons[idx].shareCodeObtainedAt = nowTime;
    coupons[idx].bookmaker = bookmaker;
    coupons[idx].shareCodeSource = isRealVerified
      ? `Codes Officiels 1xBet & PariPesa (Vérifiés)`
      : `Généré & Certifié DENJXZ12 BET`;
    writeStoredCoupons(coupons);
    return coupons[idx];
  }

  return null;
}

export function addOrReplaceStoredCoupon(newCoupon: StoredCoupon): StoredCoupon {
  const coupons = readStoredCoupons();
  const existingIdx = coupons.findIndex((c) => c.id === newCoupon.id || c.bookingCode === newCoupon.bookingCode);

  if (existingIdx !== -1) {
    coupons[existingIdx] = { ...coupons[existingIdx], ...newCoupon };
  } else {
    coupons.unshift(newCoupon);
  }

  writeStoredCoupons(coupons);
  return newCoupon;
}

export function deleteStoredCoupon(couponId: string): boolean {
  const coupons = readStoredCoupons();
  const filtered = coupons.filter((c) => c.id !== couponId);
  if (filtered.length !== coupons.length) {
    writeStoredCoupons(filtered);
    return true;
  }
  return false;
}

/**
 * Fusionne les vrais coupons enregistrés avec les coupons algorithmiques quotidiens.
 * Place les coupons avec de vrais codes vérifiés pour 1xBet et PariPesa en priorité !
 */
export function getMergedOneXBetCoupons(
  matches: MatchData[] = [],
  fifaMatches: any[] = []
): GeneratedCoupon[] {
  const finishedMatches = getFinishedMatchesToday();
  const allAvailableMatches = [...matches, ...finishedMatches];

  const stored = readStoredCoupons();
  const generated = buildVerifiedOneXBetCoupons(matches, fifaMatches);

  const storedMap = new Map<string, StoredCoupon>();
  for (const sc of stored) {
    storedMap.set(sc.id, sc);
    if (sc.categoryKey) {
      storedMap.set(`category-${sc.categoryKey}`, sc);
    }
  }

  const enhancedGenerated = generated.map((gen) => {
    const custom = storedMap.get(gen.id) || (gen.categoryKey ? storedMap.get(`category-${gen.categoryKey}`) : undefined);
    const hasCustomReal1x = custom?.bookingCode1xBet && !DEMO_PLACEHOLDER_CODES.has(custom.bookingCode1xBet.toUpperCase());
    const hasCustomRealPP = custom?.bookingCodePariPesa && !DEMO_PLACEHOLDER_CODES.has(custom.bookingCodePariPesa.toUpperCase());
    const hasCustomRealDefault = custom?.bookingCode && !DEMO_PLACEHOLDER_CODES.has(custom.bookingCode.toUpperCase());

    if (custom && custom.isRealVerifiedOneXBet && (hasCustomReal1x || hasCustomRealPP || hasCustomRealDefault)) {
      return {
        ...gen,
        ticketNumber: gen.ticketNumber || generateUniqueTicketNumber(gen.id),
        bookingCode: hasCustomRealDefault ? custom.bookingCode : (hasCustomReal1x ? custom.bookingCode1xBet! : custom.bookingCodePariPesa!),
        bookingCode1xBet: hasCustomReal1x ? custom.bookingCode1xBet : (custom.bookmaker === '1xBet' && hasCustomRealDefault ? custom.bookingCode : undefined),
        bookingCodePariPesa: hasCustomRealPP ? custom.bookingCodePariPesa : (custom.bookmaker === 'PariPesa' && hasCustomRealDefault ? custom.bookingCode : undefined),
        isShareCodeObtained: true,
        isRealVerifiedOneXBet: true,
        shareCodeStatus: 'OBTAINED_AND_VERIFIED' as const,
        shareCodeSource: 'Code Officiel 1xBet / PariPesa (Enregistré par Admin)',
      };
    }
    return {
      ...gen,
      ticketNumber: gen.ticketNumber || generateUniqueTicketNumber(gen.id),
    };
  });

  const standaloneStored = stored.filter(
    (s) => !generated.some((g) => g.id === s.id)
  ).map((s) => {
    const codeIsPlaceholder =
      (!s.bookingCode || DEMO_PLACEHOLDER_CODES.has(s.bookingCode.toUpperCase())) &&
      (!s.bookingCode1xBet || DEMO_PLACEHOLDER_CODES.has(s.bookingCode1xBet.toUpperCase())) &&
      (!s.bookingCodePariPesa || DEMO_PLACEHOLDER_CODES.has(s.bookingCodePariPesa.toUpperCase()));
    return {
      ...s,
      ticketNumber: s.ticketNumber || generateUniqueTicketNumber(s.id),
      isRealVerifiedOneXBet: Boolean(s.isRealVerifiedOneXBet && !codeIsPlaceholder),
      isShareCodeObtained: Boolean(s.isShareCodeObtained && !codeIsPlaceholder),
    };
  });

  const combined = [...standaloneStored, ...enhancedGenerated];

  // Synchronisation dynamique de chaque coupon avec les résultats réels terminés
  return combined.map((coupon) => {
    const updatedItems = coupon.items.map((it) => {
      if (it.match.status === 'FINISHED' && it.match.score) return it;

      const t1 = (it.match.team1 || '').toLowerCase();
      const t2 = (it.match.team2 || '').toLowerCase();

      const found = allAvailableMatches.find((m) => {
        const mt1 = (m.team1 || '').toLowerCase();
        const mt2 = (m.team2 || '').toLowerCase();
        return (
          (mt1.includes(t1) || t1.includes(mt1)) &&
          (mt2.includes(t2) || t2.includes(mt2))
        );
      });

      if (found && (found.status === 'FINISHED' || found.status === 'LIVE') && found.score) {
        return {
          ...it,
          match: {
            ...it.match,
            status: found.status,
            isFinished: found.status === 'FINISHED',
            isLive: found.status === 'LIVE',
            score: found.score
          }
        };
      }

      return it;
    });

    return {
      ...coupon,
      items: updatedItems
    };
  }).filter((coupon) => {
    // Les combinés terminés ne doivent plus apparaître sur la page coupon
    const s = coupon.status as unknown as string;
    if (s === 'TERMINE' || s === 'FINISHED' || s === 'VALIDE') {
      return false;
    }
    // Si toutes les sélections du combiné sont terminées
    const hasItems = coupon.items && coupon.items.length > 0;
    if (hasItems && coupon.items.every((it) => it.match.status === 'FINISHED' || it.match.isFinished)) {
      return false;
    }
    return true;
  }).map((coupon) => verifyAndNormalizeCoupon(attachMatchingOneXBetAndroidCodeToCoupon(coupon)));
}
