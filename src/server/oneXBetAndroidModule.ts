import fs from 'fs';
import path from 'path';
import {
  CouponItem,
  FifaMatch,
  GeneratedCoupon,
  MatchData,
  OneXBetAndroidLogEntry,
  OneXBetAndroidRecord,
  OneXBetCodeVerificationResult,
  PredictionSessionCategory,
  SegaHistoryEntry,
  SegaMatch,
} from '../types';
import {
  publishCouponToTelegram,
  sanitizeCouponForSession,
} from './telegramPublisher';
import { generateUniqueTicketNumber } from '../utils/oneXBetCoupons';

const DATA_DIR = path.join(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const ONEXBET_ANDROID_FILE = path.join(DATA_DIR, 'onexbet_android_coupons.json');

interface PersistedOneXBetAndroidState {
  records: OneXBetAndroidRecord[];
  auditLogs: OneXBetAndroidLogEntry[];
}

const FORBIDDEN_PLACEHOLDER_CODES = new Set([
  'TEST',
  'DEMO',
  'FAKE',
  'NONE',
  'NULL',
  'CODE',
  '1XBET',
  'COUPON',
  'TICKET',
  'ADMIN',
  'PASS',
  'PASSWORD',
  'XXXX',
  '0000',
  '1234',
  '12345',
  'ABCDE',
]);

const TEXT_STOPWORDS = new Set([
  'POUR',
  'AVEC',
  'DANS',
  'TOUS',
  'SANS',
  'COUPON',
  'TICKET',
  'CODE',
  'LIEN',
  'PARTAGE',
  '1XBET',
  'ANDROID',
  'HTTPS',
  'HTTP',
  'FIFA',
  'SEGA',
  'FOOT',
  'COTE',
  'MATCH',
  'PRONOSTIC',
  'TOTAL',
]);

const SENSITIVE_INPUT_PATTERN = /(mot\s*de\s*passe|password|passwd|pincode|code\s*secret)/i;

function readState(): PersistedOneXBetAndroidState {
  try {
    if (!fs.existsSync(ONEXBET_ANDROID_FILE)) {
      const initial: PersistedOneXBetAndroidState = { records: [], auditLogs: [] };
      fs.writeFileSync(ONEXBET_ANDROID_FILE, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(ONEXBET_ANDROID_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      records: Array.isArray(parsed.records) ? parsed.records : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    };
  } catch (err) {
    console.error('[1xBetAndroid] Erreur lecture base JSON:', err);
    return { records: [], auditLogs: [] };
  }
}

function writeState(state: PersistedOneXBetAndroidState): void {
  try {
    const trimmed: PersistedOneXBetAndroidState = {
      records: state.records.slice(0, 120),
      auditLogs: state.auditLogs.slice(0, 100),
    };
    fs.writeFileSync(ONEXBET_ANDROID_FILE, JSON.stringify(trimmed, null, 2), 'utf8');
  } catch (err) {
    console.error('[1xBetAndroid] Erreur sauvegarde base JSON:', err);
  }
}

function appendAuditLog(
  state: PersistedOneXBetAndroidState,
  entry: Omit<OneXBetAndroidLogEntry, 'id' | 'timestamp'>
): void {
  state.auditLogs.unshift({
    id: `1xb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  state.auditLogs = state.auditLogs.slice(0, 100);
}

function isPlausibleOneXBetCode(candidate: string): boolean {
  const clean = (candidate || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{4,14}$/.test(clean)) return false;
  if (FORBIDDEN_PLACEHOLDER_CODES.has(clean)) return false;
  if (TEXT_STOPWORDS.has(clean)) return false;
  // Eviter des répétitions triviales comme AAAAA ou 11111
  if (/^([A-Z0-9])\1{3,}$/.test(clean)) return false;
  return true;
}

export function extractOneXBetShareCode(rawInput: string): {
  shareCode: string | null;
  extractedFrom: 'DIRECT_CODE' | 'URL_PARAM' | 'TEXT_LABEL' | 'NONE';
  reason: string;
} {
  const input = (rawInput || '').trim();
  if (!input) {
    return {
      shareCode: null,
      extractedFrom: 'NONE',
      reason: 'Aucun texte ou code 1xBet Android fourni.',
    };
  }

  if (SENSITIVE_INPUT_PATTERN.test(input)) {
    return {
      shareCode: null,
      extractedFrom: 'NONE',
      reason:
        'Entrée rejetée : ne collez jamais un mot de passe 1xBet. Seul le code de partage du coupon est accepté.',
    };
  }

  // 1. Entrée directe (ex: UD3UL, 8KT4M, H9G3K)
  const directCandidate = input.toUpperCase();
  if (/^[A-Z0-9]{4,14}$/.test(directCandidate)) {
    if (isPlausibleOneXBetCode(directCandidate)) {
      return {
        shareCode: directCandidate,
        extractedFrom: 'DIRECT_CODE',
        reason: `Code extrait directement (${directCandidate}).`,
      };
    }
    return {
      shareCode: null,
      extractedFrom: 'NONE',
      reason: `Le code « ${directCandidate} » est invalide ou réservé (mot-clé générique refusé).`,
    };
  }

  // 2. Extraction depuis un lien partagé par 1xBet Android (?code=..., ?coupon=..., /coupon/...)
  const urlParamMatch = /[?&](?:code|coupon|share|ticket|id)=([A-Za-z0-9]{4,14})\b/i.exec(input);
  if (urlParamMatch && isPlausibleOneXBetCode(urlParamMatch[1])) {
    const code = urlParamMatch[1].toUpperCase();
    return {
      shareCode: code,
      extractedFrom: 'URL_PARAM',
      reason: `Code extrait du lien de partage 1xBet (${code}).`,
    };
  }

  const pathMatch = /\/(?:coupon|coupons|share|betslip)\/([A-Za-z0-9]{4,14})\b/i.exec(input);
  if (pathMatch && isPlausibleOneXBetCode(pathMatch[1])) {
    const code = pathMatch[1].toUpperCase();
    return {
      shareCode: code,
      extractedFrom: 'URL_PARAM',
      reason: `Code extrait de l’URL du ticket (${code}).`,
    };
  }

  // 3. Extraction depuis un message partagé 1xBet Android ("Code du coupon: XYZ12", "Coupon #XYZ12", etc.)
  const labelMatch =
    /(?:code(?:\s+(?:du\s+)?(?:coupon|ticket|partage|paris?))?|coupon|ticket|booking\s*code)\s*[:#=-]?\s*([A-Za-z0-9]{4,14})\b/i.exec(
      input
    );
  if (labelMatch && isPlausibleOneXBetCode(labelMatch[1])) {
    const code = labelMatch[1].toUpperCase();
    return {
      shareCode: code,
      extractedFrom: 'TEXT_LABEL',
      reason: `Code extrait du texte partagé Android (${code}).`,
    };
  }

  // 4. Recherche d'un jeton alphanumérique mixte (lettres + chiffres) isolé dans le texte partagé
  const tokens = input.match(/\b[A-Za-z0-9]{4,14}\b/g) || [];
  const mixedTokens = tokens.filter(
    (tk) => /[A-Za-z]/.test(tk) && /\d/.test(tk) && isPlausibleOneXBetCode(tk)
  );
  if (mixedTokens.length === 1) {
    const code = mixedTokens[0].toUpperCase();
    return {
      shareCode: code,
      extractedFrom: 'TEXT_LABEL',
      reason: `Code alphanumérique détecté dans le partage Android (${code}).`,
    };
  }

  return {
    shareCode: null,
    extractedFrom: 'NONE',
    reason:
      'Aucun code de partage 1xBet valide n’a été détecté dans ce texte. Aucun code ne sera inventé.',
  };
}

export async function verifyOneXBetShareCode(
  rawCode: string,
  checkRemote: boolean = true
): Promise<OneXBetCodeVerificationResult> {
  const checkedAt = new Date().toISOString();
  const cleanCode = (rawCode || '').trim().toUpperCase();

  if (!isPlausibleOneXBetCode(cleanCode)) {
    return {
      status: 'INVALID_FORMAT',
      checkedAt,
      message:
        'Format invalide : le code 1xBet doit contenir entre 4 et 14 caractères alphanumériques réels.',
    };
  }

  if (!checkRemote) {
    return {
      status: 'FORMAT_VALID_UNVERIFIED_EXTERNAL',
      checkedAt,
      message:
        'Syntaxe conforme (vérification distante non déclenchée). Vérifiez dans 1xBet Android que le coupon est actif.',
    };
  }

  // Endpoints publics fixes (liste blanche stricte, zéro URL utilisateur)
  const allowlistedEndpoints = [
    `https://1xbet.ci/service-api/LiveFeed/GetCouponByCode?code=${encodeURIComponent(cleanCode)}&lng=fr`,
    `https://1xbet.mobi/service-api/LiveFeed/GetCouponByCode?code=${encodeURIComponent(cleanCode)}&lng=fr`,
    `https://1xbet.com/service-api/LiveFeed/GetCouponByCode?code=${encodeURIComponent(cleanCode)}&lng=fr`,
    `https://1xbet.com/LiveFeed/GetCouponByCode?code=${encodeURIComponent(cleanCode)}&lng=fr`,
  ];

  let lastHttpStatus: number | undefined;

  for (const endpoint of allowlistedEndpoints) {
    try {
      const response = await fetch(endpoint, {
        method: 'GET',
        signal: AbortSignal.timeout(4000),
        headers: {
          Accept: 'application/json, text/plain, */*',
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
        },
      });
      lastHttpStatus = response.status;
      const contentType = response.headers.get('content-type') || '';
      const rawText = await response.text();

      if (!contentType.includes('json') && rawText.trim().startsWith('<')) {
        // Page HTML Cloudflare / anti-bot -> ne jamais prétendre une validation !
        lastHttpStatus = response.status || 403;
        continue;
      }

      let parsed: any = null;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        continue;
      }

      if (parsed && parsed.Success === true && parsed.Value) {
        const eventsArr = Array.isArray(parsed.Value.Events)
          ? parsed.Value.Events
          : Array.isArray(parsed.Value.Coupon)
          ? parsed.Value.Coupon
          : [];
        return {
          status: 'VERIFIED_REMOTE',
          checkedAt,
          httpStatus: response.status,
          endpointUsed: '1xBet GetCouponByCode',
          remoteMatchCount: eventsArr.length || undefined,
          message:
            eventsArr.length > 0
              ? `Code confirmé par 1xBet (${eventsArr.length} sélection(s) trouvée(s)).`
              : 'Code confirmé par le serveur public 1xBet.',
        };
      }

      if (parsed && parsed.Success === false) {
        const errTxt = String(parsed.Error || '').trim();
        const errCode = Number(parsed.ErrorCode || 0);
        // Distinguer un refus explicite ("Coupon introuvable / expiré") d'un blocage d'accès API
        if (
          errTxt &&
          /(not found|introuvable|expir|invalid|ne\s+existe|не\s*найден)/i.test(errTxt)
        ) {
          return {
            status: 'REJECTED_REMOTE',
            checkedAt,
            httpStatus: response.status,
            endpointUsed: '1xBet GetCouponByCode',
            message: `Rejeté par 1xBet : ${errTxt}`,
          };
        }
        if (errCode > 0 && errTxt) {
          return {
            status: 'FORMAT_VALID_UNVERIFIED_EXTERNAL',
            checkedAt,
            httpStatus: response.status,
            endpointUsed: '1xBet GetCouponByCode',
            message: `Vérification distante non concluante (${errTxt}). Confirmez manuellement le coupon dans 1xBet Android.`,
          };
        }
      }
    } catch {
      // Timeout ou blocage réseau -> continuer sur l'endpoint suivant
    }
  }

  return {
    status: 'FORMAT_VALID_UNVERIFIED_EXTERNAL',
    checkedAt,
    httpStatus: lastHttpStatus,
    message:
      'Syntaxe conforme, mais la vérification directe via le serveur 1xBet est techniquement indisponible depuis cet hébergement (protection Cloudflare/accès restreint). Confirmez que le code provient bien de votre ticket 1xBet Android avant publication.',
  };
}

export function getOneXBetAndroidState(): PersistedOneXBetAndroidState {
  return readState();
}

export async function saveOneXBetAndroidRecord(params: {
  sessionCategory: PredictionSessionCategory;
  title?: string;
  items: CouponItem[];
  rawShareInput: string;
  retrievalMethod?: 'MANUAL_PASTE' | 'ANDROID_SHARE_INTENT' | 'CLIPBOARD_EXTRACT';
  checkRemote?: boolean;
}): Promise<{
  success: boolean;
  record?: OneXBetAndroidRecord;
  error?: string;
}> {
  const session: PredictionSessionCategory =
    params.sessionCategory === 'FIFA' || params.sessionCategory === 'SEGA'
      ? params.sessionCategory
      : 'FOOTBALL';

  const state = readState();

  // Vérification sécurité : aucun mot de passe accepté
  if (SENSITIVE_INPUT_PATTERN.test(params.rawShareInput || '')) {
    const errMsg =
      'Sécurité : ne collez jamais un mot de passe 1xBet. Fournissez uniquement le code de partage du coupon.';
    appendAuditLog(state, {
      sessionCategory: session,
      action: 'SAVE',
      level: 'error',
      message: errMsg,
    });
    writeState(state);
    return { success: false, error: errMsg };
  }

  const extracted = extractOneXBetShareCode(params.rawShareInput);
  if (!extracted.shareCode) {
    appendAuditLog(state, {
      sessionCategory: session,
      action: 'EXTRACT',
      level: 'error',
      message: extracted.reason,
    });
    writeState(state);
    return { success: false, error: extracted.reason };
  }

  const draftCoupon: GeneratedCoupon = {
    id: `temp-${session.toLowerCase()}`,
    bookingCode: extracted.shareCode,
    bookingCode1xBet: extracted.shareCode,
    isShareCodeObtained: true,
    shareCodeStatus: 'GENERATED_LOCAL',
    categoryKey: session === 'SEGA' ? 'SEGA' : session === 'FIFA' ? 'FIFA' : 'SAFE',
    sessionCategory: session,
    bookmaker: '1xBet',
    title: params.title?.trim() || `Coupon 1xBet · ${session}`,
    confidenceTag: 'Analyse DENJXZ12 BET',
    confidencePercent: 85,
    totalOdds: 1,
    riskLevel: 'PRUDENT',
    isFree: true,
    items: Array.isArray(params.items) ? params.items : [],
    createdTime: new Date().toISOString(),
    status: 'ACTIF',
  };

  const isolated = sanitizeCouponForSession(draftCoupon, session);
  if (isolated.items.length === 0) {
    const errMsg = `Session ${session} : aucun match analysé valide associé à ce coupon.`;
    appendAuditLog(state, {
      sessionCategory: session,
      action: 'SAVE',
      level: 'error',
      message: errMsg,
      code: extracted.shareCode,
    });
    writeState(state);
    return { success: false, error: errMsg };
  }

  const verification = await verifyOneXBetShareCode(
    extracted.shareCode,
    params.checkRemote !== false
  );

  if (verification.status === 'REJECTED_REMOTE' || verification.status === 'INVALID_FORMAT') {
    appendAuditLog(state, {
      sessionCategory: session,
      action: 'VERIFY',
      level: 'error',
      message: verification.message,
      code: extracted.shareCode,
    });
    writeState(state);
    return { success: false, error: verification.message };
  }

  const totalOdds = parseFloat(
    isolated.items.reduce((acc, it) => acc * Number(it.odd || 1), 1).toFixed(2)
  );
  const avgConfidence = Math.round(
    isolated.items.reduce((acc, it) => acc + Number(it.confidence || 85), 0) /
      isolated.items.length
  );

  const nowIso = new Date().toISOString();
  const existingIdx = state.records.findIndex(
    (r) => r.shareCode === extracted.shareCode && r.sessionCategory === session
  );

  const recordId =
    existingIdx !== -1
      ? state.records[existingIdx].id
      : `1xb-${session.toLowerCase()}-${Date.now()}`;
  const ticketNumber =
    existingIdx !== -1
      ? state.records[existingIdx].ticketNumber
      : generateUniqueTicketNumber(recordId);

  const record: OneXBetAndroidRecord = {
    id: recordId,
    sessionCategory: session,
    ticketNumber,
    title:
      params.title?.trim() ||
      `COUPON 1XBET ${session === 'FOOTBALL' ? 'FOOTBALL RÉEL' : session === 'FIFA' ? 'FIFA FOOTBALL' : 'SEGA FOOTBALL'}`,
    totalOdds,
    confidencePercent: avgConfidence,
    items: isolated.items,
    shareCode: extracted.shareCode,
    rawAndroidShareInput:
      params.rawShareInput.length <= 240 ? params.rawShareInput.trim() : undefined,
    retrievalMethod: params.retrievalMethod || 'MANUAL_PASTE',
    verification,
    telegramPublication:
      existingIdx !== -1
        ? state.records[existingIdx].telegramPublication
        : { published: false },
    createdAt: existingIdx !== -1 ? state.records[existingIdx].createdAt : nowIso,
    updatedAt: nowIso,
  };

  if (existingIdx !== -1) {
    state.records[existingIdx] = record;
  } else {
    state.records.unshift(record);
  }

  appendAuditLog(state, {
    sessionCategory: session,
    action: 'SAVE',
    level: verification.status === 'VERIFIED_REMOTE' ? 'success' : 'info',
    message: `Code réel ${extracted.shareCode} enregistré pour la session ${session} (${isolated.items.length} match(s), cote ${totalOdds.toFixed(2)}). ${verification.message}`,
    code: extracted.shareCode,
  });

  writeState(state);
  return { success: true, record };
}

export async function publishOneXBetAndroidRecordToTelegram(params: {
  recordId: string;
  liveMatches: MatchData[];
  fifaMatches?: FifaMatch[];
  segaMatches?: SegaMatch[];
  segaHistory?: SegaHistoryEntry[];
  force?: boolean;
}): Promise<{
  success: boolean;
  record?: OneXBetAndroidRecord;
  telegramMessageId?: number;
  error?: string;
}> {
  const state = readState();
  const idx = state.records.findIndex((r) => r.id === params.recordId);
  if (idx === -1) {
    return { success: false, error: 'Coupon 1xBet Android introuvable en base de données.' };
  }

  const record = state.records[idx];
  const freshVerif = await verifyOneXBetShareCode(record.shareCode, true);
  record.verification = freshVerif;
  record.updatedAt = new Date().toISOString();

  if (freshVerif.status === 'INVALID_FORMAT' || freshVerif.status === 'REJECTED_REMOTE') {
    record.telegramPublication = {
      published: false,
      error: freshVerif.message,
    };
    state.records[idx] = record;
    appendAuditLog(state, {
      sessionCategory: record.sessionCategory,
      action: 'PUBLISH_TELEGRAM',
      level: 'error',
      message: `Publication bloquée : ${freshVerif.message}`,
      code: record.shareCode,
    });
    writeState(state);
    return { success: false, record, error: freshVerif.message };
  }

  const sessionCoupon: GeneratedCoupon = sanitizeCouponForSession(
    {
      id: `coupon-1xbet-${record.sessionCategory.toLowerCase()}-${record.shareCode.toLowerCase()}`,
      ticketNumber: record.ticketNumber,
      bookingCode: record.shareCode,
      bookingCode1xBet: record.shareCode,
      isShareCodeObtained: true,
      isRealVerifiedOneXBet: freshVerif.status === 'VERIFIED_REMOTE',
      shareCodeStatus:
        freshVerif.status === 'VERIFIED_REMOTE' ? 'OBTAINED_AND_VERIFIED' : 'GENERATED_LOCAL',
      shareCodeObtainedAt: new Date().toLocaleTimeString('fr-FR'),
      shareCodeSource: '1xBet Android (Code de partage réel)',
      categoryKey:
        record.sessionCategory === 'SEGA'
          ? 'SEGA'
          : record.sessionCategory === 'FIFA'
          ? 'FIFA'
          : 'SAFE',
      sessionCategory: record.sessionCategory,
      couponType: record.items.length === 1 ? 'SIMPLE' : 'COMBINE',
      bookmaker: '1xBet',
      title: record.title,
      tagline: `Code 1xBet Android : ${record.shareCode} · ${record.items.length} sélection(s)`,
      confidenceTag: `Indice Confiance IA ${record.confidencePercent}%`,
      confidencePercent: record.confidencePercent,
      totalOdds: record.totalOdds,
      riskLevel: record.confidencePercent >= 84 ? 'PRUDENT' : 'EQUILIBRE',
      isFree: true,
      items: record.items,
      createdTime: record.createdAt,
      status: 'ACTIF',
      potentialWin10k: Math.round(10000 * record.totalOdds),
      marketCategory: `1xBet Android · ${record.sessionCategory}`,
    },
    record.sessionCategory
  );

  const sessionBanner =
    record.sessionCategory === 'FOOTBALL'
      ? `FOOTBALL RÉEL · CODE 1XBET ${record.shareCode}`
      : record.sessionCategory === 'FIFA'
      ? `FIFA FOOTBALL · CODE 1XBET ${record.shareCode}`
      : `SEGA FOOTBALL · CODE 1XBET ${record.shareCode}`;

  const pubRes = await publishCouponToTelegram({
    coupon: sessionCoupon,
    mode: 'COUPON',
    liveMatches: params.liveMatches,
    fifaMatches: record.sessionCategory === 'FIFA' ? params.fifaMatches : undefined,
    segaMatches: record.sessionCategory === 'SEGA' ? params.segaMatches : undefined,
    segaHistory: record.sessionCategory === 'SEGA' ? params.segaHistory : undefined,
    force: Boolean(params.force),
    slotBannerText: sessionBanner,
  });

  if (!pubRes.success) {
    const errMsg = pubRes.error || 'Échec de publication sur Telegram.';
    record.telegramPublication = {
      published: Boolean(record.telegramPublication.published),
      publishedAt: record.telegramPublication.publishedAt,
      messageId: record.telegramPublication.messageId,
      chatId: record.telegramPublication.chatId,
      error: errMsg,
    };
    state.records[idx] = record;
    appendAuditLog(state, {
      sessionCategory: record.sessionCategory,
      action: 'PUBLISH_TELEGRAM',
      level: pubRes.skippedDuplicate ? 'warning' : 'error',
      message: errMsg,
      code: record.shareCode,
    });
    writeState(state);
    return { success: false, record, error: errMsg };
  }

  record.telegramPublication = {
    published: true,
    publishedAt: pubRes.record?.publishedAt || new Date().toISOString(),
    messageId: pubRes.record?.messageId,
    chatId: pubRes.record?.chatId,
  };
  state.records[idx] = record;
  appendAuditLog(state, {
    sessionCategory: record.sessionCategory,
    action: 'PUBLISH_TELEGRAM',
    level: 'success',
    message: `Code 1xBet ${record.shareCode} publié et confirmé sur Telegram (#${pubRes.record?.messageId || 'OK'}) dans la session ${record.sessionCategory}.`,
    code: record.shareCode,
  });
  writeState(state);

  return {
    success: true,
    record,
    telegramMessageId: pubRes.record?.messageId,
  };
}

export function deleteOneXBetAndroidRecord(recordId: string): boolean {
  const state = readState();
  const target = state.records.find((r) => r.id === recordId);
  if (!target) return false;
  state.records = state.records.filter((r) => r.id !== recordId);
  appendAuditLog(state, {
    sessionCategory: target.sessionCategory,
    action: 'DELETE',
    level: 'info',
    message: `Code ${target.shareCode} (${target.sessionCategory}) supprimé de l’historique Android.`,
    code: target.shareCode,
  });
  writeState(state);
  return true;
}

export function listVerifiedOneXBetAndroidCodesBySession(): Record<
  PredictionSessionCategory,
  Array<{
    id: string;
    shareCode: string;
    title: string;
    totalOdds: number;
    matchCount: number;
    verificationStatus: OneXBetCodeVerificationResult['status'];
    publishedToTelegram: boolean;
    updatedAt: string;
  }>
> {
  const state = readState();
  const grouped: Record<
    PredictionSessionCategory,
    Array<{
      id: string;
      shareCode: string;
      title: string;
      totalOdds: number;
      matchCount: number;
      verificationStatus: OneXBetCodeVerificationResult['status'];
      publishedToTelegram: boolean;
      updatedAt: string;
    }>
  > = {
    FOOTBALL: [],
    FIFA: [],
    SEGA: [],
  };

  for (const r of state.records) {
    if (
      r.verification.status === 'INVALID_FORMAT' ||
      r.verification.status === 'REJECTED_REMOTE'
    ) {
      continue;
    }
    grouped[r.sessionCategory].push({
      id: r.id,
      shareCode: r.shareCode,
      title: r.title,
      totalOdds: r.totalOdds,
      matchCount: r.items.length,
      verificationStatus: r.verification.status,
      publishedToTelegram: Boolean(r.telegramPublication.published),
      updatedAt: r.updatedAt,
    });
  }

  return grouped;
}

function normalizeTeamKey(name: string): string {
  return (name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function itemsMatchPair(a: CouponItem, b: CouponItem): boolean {
  if (a.match?.id && b.match?.id && a.match.id === b.match.id) {
    return true;
  }
  const a1 = normalizeTeamKey(a.match?.team1 || '');
  const a2 = normalizeTeamKey(a.match?.team2 || '');
  const b1 = normalizeTeamKey(b.match?.team1 || '');
  const b2 = normalizeTeamKey(b.match?.team2 || '');
  if (!a1 || !a2 || !b1 || !b2) return false;
  return (
    ((a1.includes(b1) || b1.includes(a1)) && (a2.includes(b2) || b2.includes(a2))) ||
    ((a1.includes(b2) || b2.includes(a1)) && (a2.includes(b1) || b1.includes(a2)))
  );
}

/**
 * Recherche un vrai code 1xBet enregistré dans le module 1xBet Android
 * correspondant strictement à la même session (FOOTBALL / FIFA / SEGA)
 * et partageant les sélections du coupon cible.
 */
export function findMatchingOneXBetAndroidRecordForCoupon(
  coupon: GeneratedCoupon,
  session: PredictionSessionCategory
): OneXBetAndroidRecord | null {
  if (!coupon || !Array.isArray(coupon.items) || coupon.items.length === 0) {
    return null;
  }
  const state = readState();
  if (!state.records || state.records.length === 0) {
    return null;
  }

  const nowMs = Date.now();
  const maxAgeMs =
    session === 'SEGA'
      ? 2 * 60 * 60 * 1000
      : session === 'FIFA'
      ? 4 * 60 * 60 * 1000
      : 36 * 60 * 60 * 1000;

  let bestMatch: { record: OneXBetAndroidRecord; score: number; updatedMs: number } | null = null;

  for (const rec of state.records) {
    if (rec.sessionCategory !== session) continue;
    if (
      rec.verification.status === 'INVALID_FORMAT' ||
      rec.verification.status === 'REJECTED_REMOTE'
    ) {
      continue;
    }
    if (!isPlausibleOneXBetCode(rec.shareCode)) continue;

    const updatedMs = new Date(rec.updatedAt || rec.createdAt || 0).getTime();
    if (!Number.isFinite(updatedMs) || nowMs - updatedMs > maxAgeMs) continue;

    let overlapCount = 0;
    for (const cItem of coupon.items) {
      if (rec.items.some((rItem) => itemsMatchPair(cItem, rItem))) {
        overlapCount += 1;
      }
    }

    if (overlapCount === 0) continue;

    const exactCountMatch = rec.items.length === coupon.items.length && overlapCount === coupon.items.length;
    const score = overlapCount * 10 + (exactCountMatch ? 50 : 0);

    if (
      !bestMatch ||
      score > bestMatch.score ||
      (score === bestMatch.score && updatedMs > bestMatch.updatedMs)
    ) {
      bestMatch = { record: rec, score, updatedMs };
    }
  }

  return bestMatch ? bestMatch.record : null;
}

/**
 * Attache automatiquement un vrai code 1xBet Android enregistré au coupon
 * s'il n'en possède pas encore, sans jamais inventer de code ni mélanger les sessions.
 */
export function attachMatchingOneXBetAndroidCodeToCoupon(
  coupon: GeneratedCoupon,
  sessionOverride?: PredictionSessionCategory
): GeneratedCoupon {
  const existing1x = (coupon.bookingCode1xBet || (coupon.bookmaker === '1xBet' ? coupon.bookingCode : '') || '').trim();
  if (existing1x && isPlausibleOneXBetCode(existing1x)) {
    return coupon;
  }

  const session: PredictionSessionCategory =
    sessionOverride ||
    coupon.sessionCategory ||
    (coupon.categoryKey === 'FIFA' || coupon.id.startsWith('coupon-fifa-')
      ? 'FIFA'
      : coupon.categoryKey === 'SEGA' || coupon.id.startsWith('coupon-sega-')
      ? 'SEGA'
      : 'FOOTBALL');

  const matched = findMatchingOneXBetAndroidRecordForCoupon(coupon, session);
  if (!matched) {
    return coupon;
  }

  return {
    ...coupon,
    bookingCode: matched.shareCode,
    bookingCode1xBet: matched.shareCode,
    isShareCodeObtained: true,
    isRealVerifiedOneXBet: matched.verification.status === 'VERIFIED_REMOTE',
    shareCodeStatus:
      matched.verification.status === 'VERIFIED_REMOTE'
        ? 'OBTAINED_AND_VERIFIED'
        : 'GENERATED_LOCAL',
    shareCodeObtainedAt: new Date(matched.updatedAt || matched.createdAt).toLocaleTimeString('fr-FR'),
    shareCodeSource: '1xBet Android (Code réel synchronisé)',
  };
}

/**
 * Synchronise un code 1xBet lié manuellement depuis la page Coupons vers le module Android.
 */
export async function upsertLinkedOneXBetCodeRecord(params: {
  sessionCategory: PredictionSessionCategory;
  title?: string;
  items: CouponItem[];
  shareCode: string;
}): Promise<void> {
  const clean = (params.shareCode || '').trim().toUpperCase();
  if (!isPlausibleOneXBetCode(clean)) return;
  if (!Array.isArray(params.items) || params.items.length === 0) return;
  await saveOneXBetAndroidRecord({
    sessionCategory: params.sessionCategory,
    title: params.title,
    items: params.items,
    rawShareInput: clean,
    retrievalMethod: 'MANUAL_PASTE',
    checkRemote: true,
  });
}
