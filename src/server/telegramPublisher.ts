import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  CouponItem,
  FifaMatch,
  GeneratedCoupon,
  MatchData,
  PredictionSessionCategory,
  SegaHistoryEntry,
  SegaMatch,
  TelegramAdminSelectedMatch,
  TelegramMatchOutcome,
  TelegramPublicationRecord,
  TelegramPublicStatus,
  TelegramScheduleSlot,
  TelegramScheduleSlotKey,
  TelegramSessionLogEntry,
  TelegramSessionStatus,
  UnifiedSessionStatusLabel,
  VirtualMatchTracker,
} from '../types';
import { evaluatePredictionOutcome } from '../utils/predictionEvaluator';
import { generateUniqueTicketNumber } from '../utils/oneXBetCoupons';
import { getMergedOneXBetCoupons } from './couponManager';
import {
  fetchOfficialFinishedMatchesForDateRange,
  fetchOfficialFootballMatchById,
  fetchRealOfficialFinishedMatches,
  getFinishedMatchesToday,
} from './historyManager';
import { EvaluatedCouponItem, generateTelegramPosterPng } from './telegramPoster';
import { formatCouponExactText } from '../utils/couponFormatter';
import { evaluateSegaMarketSelection } from '../utils/segaFootball';
import { cleanFifaTeamName } from '../utils/fifaMatches';
import { getClubLogo } from '../utils/clubLogos';
import {
  fetchRealSegaMatchLiveDetail,
  readManualSegaMatches,
  readSegaHistory,
} from './segaManager';
import { attachMatchingOneXBetAndroidCodeToCoupon } from './oneXBetAndroidModule';

const DATA_DIR = path.join(process.cwd(), 'data');
const TELEGRAM_STATE_FILE = path.join(DATA_DIR, 'telegram_state.json');
const FIFA_HISTORY_FILE = path.join(DATA_DIR, 'fifa_history.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const MAX_TELEGRAM_DAILY_PUBLICATIONS = 5;
export const MIN_AUTO_PUBLISH_SPACING_MS = 5 * 60 * 1000;
const SCHEDULE_SCHEMA_VERSION = 2;

const VALID_SLOT_KEYS: TelegramScheduleSlotKey[] = [
  'SELECTION_DU_JOUR',
  'PRONOSTICS_FOOTBALL',
  'COUPON_DU_JOUR',
  'PRONOSTICS_SOIR',
  'RESULTATS_BILAN',
  'FOOTBALL_REEL',
  'SEGA',
  'JEUX_VIRTUELS',
];
const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const DEFAULT_TELEGRAM_SCHEDULE: TelegramScheduleSlot[] = [
  {
    slotKey: 'SELECTION_DU_JOUR',
    label: 'Sélection du jour',
    time: '07:00',
    enabled: true,
    afterMatchesImmediate: true,
    couponCategoryPreference: 'SELECTION_DU_JOUR',
    lastTriggeredDate: null,
    lastTriggeredAt: null,
  },
  {
    slotKey: 'PRONOSTICS_FOOTBALL',
    label: 'Pronostics Football réel',
    time: '09:00',
    enabled: true,
    afterMatchesImmediate: true,
    couponCategoryPreference: 'FOOTBALL',
    lastTriggeredDate: null,
    lastTriggeredAt: null,
  },
  {
    slotKey: 'COUPON_DU_JOUR',
    label: 'Coupon du jour',
    time: '12:00',
    enabled: true,
    afterMatchesImmediate: true,
    couponCategoryPreference: 'SAFE',
    lastTriggeredDate: null,
    lastTriggeredAt: null,
  },
  {
    slotKey: 'PRONOSTICS_SOIR',
    label: 'Pronostics du soir',
    time: '17:00',
    enabled: true,
    afterMatchesImmediate: true,
    couponCategoryPreference: 'SOIR',
    lastTriggeredDate: null,
    lastTriggeredAt: null,
  },
  {
    slotKey: 'RESULTATS_BILAN',
    label: 'Résultats et bilan',
    time: '21:00',
    isAfterMatches: true,
    enabled: true,
    afterMatchesImmediate: true,
    couponCategoryPreference: 'RESULT',
    lastTriggeredDate: null,
    lastTriggeredAt: null,
  },
];

interface TelegramStoredConfig {
  scheduleVersion?: number;
  enabled: boolean;
  paused: boolean;
  autoPublishCoupons: boolean;
  autoPublishResults: boolean;
  autoPublishFifa: boolean;
  autoPublishSega: boolean;
  fifaIntervalMinutes: number;
  segaIntervalMinutes: number;
  scheduleEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  timezone: string;
  schedule: TelegramScheduleSlot[];
  checkIntervalMinutes: number;
  chatId: string;
  useConfigChatIdOverride?: boolean;
}

interface StoredCouponSnapshot {
  dedupKey: string;
  dateISO: string;
  slotKey?: TelegramScheduleSlotKey;
  category?: PredictionSessionCategory;
  coupon: GeneratedCoupon;
  ticketNumber: string;
  publishedAt: string;
  resultPublished: boolean;
}

interface TelegramPersistedState {
  config: TelegramStoredConfig;
  publishedKeys: string[];
  publishedMatchIdsByDate: Record<string, string[]>;
  adminSelectedMatches: TelegramAdminSelectedMatch[];
  snapshots: StoredCouponSnapshot[];
  virtualTrackers: VirtualMatchTracker[];
  history: TelegramPublicationRecord[];
  lastAnyPublicationAt?: string;
  lastCouponPublishAt?: string;
  lastFootballPublishAt?: string;
  lastFifaPublishAt?: string;
  lastSegaPublishAt?: string;
  lastResultCheckAt?: string;
  lastSuccessAt?: string;
  lastSuccessMessage?: string | null;
  lastError?: string | null;
  sessionLastResultAt?: Partial<Record<PredictionSessionCategory, string>>;
  sessionSuccessMessages?: Partial<Record<PredictionSessionCategory, string | null>>;
  sessionErrors?: Partial<Record<PredictionSessionCategory, string | null>>;
  sessionLogs?: TelegramSessionLogEntry[];
  tokenFingerprint?: string;
  botUsername?: string;
  botFirstName?: string;
  chatTitle?: string;
  chatType?: string;
  botAdminVerified?: boolean;
  botAdminStatus?: string;
}

const DEFAULT_CONFIG: TelegramStoredConfig = {
  scheduleVersion: SCHEDULE_SCHEMA_VERSION,
  enabled: false,
  paused: false,
  autoPublishCoupons: true,
  autoPublishResults: true,
  autoPublishFifa: false,
  autoPublishSega: false,
  fifaIntervalMinutes: 60,
  segaIntervalMinutes: 60,
  scheduleEnabled: true,
  quietHoursEnabled: true,
  quietHoursStart: '23:30',
  quietHoursEnd: '05:00',
  timezone: 'Africa/Abidjan',
  schedule: DEFAULT_TELEGRAM_SCHEDULE.map((s) => ({ ...s })),
  checkIntervalMinutes: 5,
  chatId: '@denjxz15',
  useConfigChatIdOverride: false,
};

function sanitizeTimezone(tz?: string): string {
  const candidate = (tz || '').trim();
  if (!candidate) return 'Africa/Abidjan';
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return 'Africa/Abidjan';
  }
}

function mergeScheduleWithDefaults(raw?: unknown, scheduleVersion?: number): TelegramScheduleSlot[] {
  if (scheduleVersion !== SCHEDULE_SCHEMA_VERSION) {
    return DEFAULT_TELEGRAM_SCHEDULE.map((s) => ({ ...s }));
  }
  const inputList = Array.isArray(raw) ? raw : [];
  return DEFAULT_TELEGRAM_SCHEDULE.map((def) => {
    const found = inputList.find((item: any) => item && item.slotKey === def.slotKey) as
      | Partial<TelegramScheduleSlot>
      | undefined;
    if (!found) return { ...def };
    const cleanTime =
      typeof found.time === 'string' && TIME_HHMM_REGEX.test(found.time.trim())
        ? found.time.trim()
        : def.time;
    return {
      slotKey: def.slotKey,
      label: def.label,
      time: cleanTime,
      ...(def.isAfterMatches ? { isAfterMatches: true } : {}),
      enabled: typeof found.enabled === 'boolean' ? found.enabled : def.enabled,
      afterMatchesImmediate:
        typeof found.afterMatchesImmediate === 'boolean'
          ? found.afterMatchesImmediate
          : def.afterMatchesImmediate,
      couponCategoryPreference: def.couponCategoryPreference,
      lastTriggeredDate: found.lastTriggeredDate ?? null,
      lastTriggeredAt: found.lastTriggeredAt ?? null,
    };
  });
}

export function getLocalTimeInfo(timezone: string = 'Africa/Abidjan'): {
  dateISO: string;
  hour: number;
  minute: number;
  minutesSinceMidnight: number;
  label: string;
} {
  const safeTz = sanitizeTimezone(timezone);
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const dateISO = `${get('year')}-${get('month')}-${get('day')}`;
  const hour = Number(get('hour')) % 24;
  const minute = Number(get('minute'));
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return {
    dateISO,
    hour,
    minute,
    minutesSinceMidnight: hour * 60 + minute,
    label: `${hh}h${mm}`,
  };
}

function parseTimeToMinutes(timeStr: string): number {
  const match = TIME_HHMM_REGEX.exec((timeStr || '').trim());
  if (!match) return 0;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function getVirtualWindowState(
  minutesSinceMidnight: number,
  startStr: string = '10:35',
  endStr: string = '11:35'
): 'BEFORE_OPEN' | 'OPEN' | 'CLOSED' {
  const startMins = parseTimeToMinutes(TIME_HHMM_REGEX.test(startStr) ? startStr : '10:35');
  const endMins = parseTimeToMinutes(TIME_HHMM_REGEX.test(endStr) ? endStr : '11:35');
  if (minutesSinceMidnight < startMins) return 'BEFORE_OPEN';
  if (minutesSinceMidnight < endMins) return 'OPEN';
  return 'CLOSED';
}

export function isWithinQuietHours(
  minutesSinceMidnight: number,
  startStr: string = '23:30',
  endStr: string = '05:00'
): boolean {
  const startMins = parseTimeToMinutes(TIME_HHMM_REGEX.test(startStr) ? startStr : '23:30');
  const endMins = parseTimeToMinutes(TIME_HHMM_REGEX.test(endStr) ? endStr : '05:00');
  if (startMins === endMins) return false;
  if (startMins > endMins) {
    return minutesSinceMidnight >= startMins || minutesSinceMidnight < endMins;
  }
  return minutesSinceMidnight >= startMins && minutesSinceMidnight < endMins;
}

function formatSlotBannerText(slot?: TelegramScheduleSlot): string | undefined {
  if (!slot) return undefined;
  if (slot.slotKey === 'RESULTATS_BILAN' || slot.isAfterMatches) {
    return 'RÉSULTATS & BILAN OFFICIEL · APRÈS LES MATCHS';
  }
  const hhmm = slot.time.replace(':', 'H');
  if (slot.slotKey === 'SELECTION_DU_JOUR') return `SÉLECTION DU JOUR · ${hhmm}`;
  if (slot.slotKey === 'PRONOSTICS_FOOTBALL' || slot.slotKey === 'FOOTBALL_REEL') {
    return `PRONOSTICS FOOTBALL RÉEL · ${hhmm}`;
  }
  if (slot.slotKey === 'COUPON_DU_JOUR') return `COUPON DU JOUR · ${hhmm}`;
  if (slot.slotKey === 'PRONOSTICS_SOIR') return `PRONOSTICS DU SOIR · ${hhmm}`;
  if (slot.slotKey === 'SEGA') return `SESSION SEGA · ${hhmm}`;
  return `${slot.label.toUpperCase()} · ${hhmm}`;
}

function sanitizeAdminSelectedMatch(raw: any): TelegramAdminSelectedMatch | null {
  if (!raw || typeof raw !== 'object') return null;
  const matchId = typeof raw.matchId === 'string' ? raw.matchId.trim() : '';
  const team1 = typeof raw.team1 === 'string' ? raw.team1.trim() : '';
  const team2 = typeof raw.team2 === 'string' ? raw.team2.trim() : '';
  if (!matchId || !team1 || !team2) return null;
  const rawCat = String(raw.category || '').toUpperCase();
  const inferredCat: PredictionSessionCategory =
    rawCat === 'FIFA' || matchId.startsWith('fifa-')
      ? 'FIFA'
      : rawCat === 'SEGA' || matchId.startsWith('sega-')
      ? 'SEGA'
      : 'FOOTBALL';
  const validSlotPrefs = [
    'AUTO',
    'SELECTION_DU_JOUR',
    'PRONOSTICS_FOOTBALL',
    'COUPON_DU_JOUR',
    'PRONOSTICS_SOIR',
  ] as const;
  const slotPref = validSlotPrefs.includes(raw.slotPreference) ? raw.slotPreference : 'AUTO';
  return {
    matchId,
    category: inferredCat,
    team1,
    team2,
    league: typeof raw.league === 'string' && raw.league.trim() ? raw.league.trim() : 'Football',
    startDate: typeof raw.startDate === 'string' && raw.startDate.trim() ? raw.startDate.trim() : '',
    startTime: typeof raw.startTime === 'string' && raw.startTime.trim() ? raw.startTime.trim() : '00:00',
    selectedBet:
      typeof raw.selectedBet === 'string' && raw.selectedBet.trim() ? raw.selectedBet.trim() : undefined,
    slotPreference: slotPref,
    selectedAt:
      typeof raw.selectedAt === 'string' && raw.selectedAt.trim()
        ? raw.selectedAt.trim()
        : new Date().toISOString(),
    selectedBy: typeof raw.selectedBy === 'string' ? raw.selectedBy.trim() : undefined,
  };
}

function readTelegramState(): TelegramPersistedState {
  try {
    if (!fs.existsSync(TELEGRAM_STATE_FILE)) {
      const initial: TelegramPersistedState = {
        config: {
          ...DEFAULT_CONFIG,
          schedule: DEFAULT_TELEGRAM_SCHEDULE.map((s) => ({ ...s })),
        },
        publishedKeys: [],
        publishedMatchIdsByDate: {},
        adminSelectedMatches: [],
        snapshots: [],
        virtualTrackers: [],
        history: [],
        lastError: null,
      };
      fs.writeFileSync(TELEGRAM_STATE_FILE, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(TELEGRAM_STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    const mergedCfg: TelegramStoredConfig = {
      ...DEFAULT_CONFIG,
      ...(parsed.config || {}),
      scheduleVersion: SCHEDULE_SCHEMA_VERSION,
      timezone: sanitizeTimezone(parsed.config?.timezone || 'Africa/Abidjan'),
      schedule: mergeScheduleWithDefaults(parsed.config?.schedule, parsed.config?.scheduleVersion),
    };
    const currentToken = getTelegramBotToken();
    const currentFingerprint = currentToken
      ? crypto.createHash('sha256').update(currentToken).digest('hex').slice(0, 16)
      : undefined;
    const tokenChanged = (parsed.tokenFingerprint || undefined) !== currentFingerprint;

    const rawPubByDate =
      parsed.publishedMatchIdsByDate && typeof parsed.publishedMatchIdsByDate === 'object'
        ? parsed.publishedMatchIdsByDate
        : {};
    const cleanPubByDate: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(rawPubByDate)) {
      if (typeof k === 'string' && Array.isArray(v)) {
        cleanPubByDate[k] = v.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
      }
    }

    const cleanSelected: TelegramAdminSelectedMatch[] = Array.isArray(parsed.adminSelectedMatches)
      ? parsed.adminSelectedMatches
          .map(sanitizeAdminSelectedMatch)
          .filter((x): x is TelegramAdminSelectedMatch => Boolean(x))
      : [];

    return {
      config: mergedCfg,
      publishedKeys: Array.isArray(parsed.publishedKeys) ? parsed.publishedKeys : [],
      publishedMatchIdsByDate: cleanPubByDate,
      adminSelectedMatches: cleanSelected,
      snapshots: Array.isArray(parsed.snapshots) ? parsed.snapshots : [],
      virtualTrackers: Array.isArray(parsed.virtualTrackers) ? parsed.virtualTrackers : [],
      history: Array.isArray(parsed.history) ? parsed.history : [],
      lastAnyPublicationAt: parsed.lastAnyPublicationAt,
      lastCouponPublishAt: parsed.lastCouponPublishAt,
      lastFootballPublishAt: parsed.lastFootballPublishAt,
      lastFifaPublishAt: parsed.lastFifaPublishAt,
      lastSegaPublishAt: parsed.lastSegaPublishAt,
      lastResultCheckAt: parsed.lastResultCheckAt,
      lastSuccessAt: parsed.lastSuccessAt,
      lastSuccessMessage: parsed.lastSuccessMessage ?? null,
      lastError: tokenChanged ? null : parsed.lastError ?? null,
      sessionLastResultAt:
        parsed.sessionLastResultAt && typeof parsed.sessionLastResultAt === 'object'
          ? parsed.sessionLastResultAt
          : {},
      sessionSuccessMessages:
        parsed.sessionSuccessMessages && typeof parsed.sessionSuccessMessages === 'object'
          ? parsed.sessionSuccessMessages
          : {},
      sessionErrors:
        tokenChanged
          ? {}
          : parsed.sessionErrors && typeof parsed.sessionErrors === 'object'
          ? parsed.sessionErrors
          : {},
      sessionLogs: Array.isArray(parsed.sessionLogs) ? parsed.sessionLogs : [],
      tokenFingerprint: currentFingerprint,
      botUsername: tokenChanged ? undefined : parsed.botUsername,
      botFirstName: tokenChanged ? undefined : parsed.botFirstName,
      chatTitle: tokenChanged ? undefined : parsed.chatTitle,
      chatType: tokenChanged ? undefined : parsed.chatType,
      botAdminVerified: tokenChanged ? false : Boolean(parsed.botAdminVerified),
      botAdminStatus: tokenChanged ? undefined : parsed.botAdminStatus,
    };
  } catch (err) {
    console.error('[TelegramPublisher] Erreur lecture state:', err);
    return {
      config: {
        ...DEFAULT_CONFIG,
        schedule: DEFAULT_TELEGRAM_SCHEDULE.map((s) => ({ ...s })),
      },
      publishedKeys: [],
      publishedMatchIdsByDate: {},
      adminSelectedMatches: [],
      snapshots: [],
      virtualTrackers: [],
      history: [],
      sessionLastResultAt: {},
      sessionSuccessMessages: {},
      sessionErrors: {},
      sessionLogs: [],
      lastError: null,
      lastSuccessMessage: null,
      botAdminVerified: false,
    };
  }
}

function appendSessionLog(
  state: TelegramPersistedState,
  entry: {
    session: PredictionSessionCategory | TelegramScheduleSlotKey | 'SYSTEM';
    level: 'info' | 'success' | 'warning' | 'error';
    message: string;
  }
): void {
  const logs = Array.isArray(state.sessionLogs) ? [...state.sessionLogs] : [];
  logs.unshift({
    id: `tglog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    session: entry.session,
    level: entry.level,
    message: entry.message,
  });
  state.sessionLogs = logs.slice(0, 150);
}

function writeTelegramState(state: TelegramPersistedState): void {
  try {
    const dateKeys = Object.keys(state.publishedMatchIdsByDate || {}).sort().slice(-14);
    const prunedByDate: Record<string, string[]> = {};
    for (const k of dateKeys) {
      prunedByDate[k] = Array.from(new Set(state.publishedMatchIdsByDate[k] || [])).slice(-150);
    }
    const trimmed: TelegramPersistedState = {
      ...state,
      publishedKeys: state.publishedKeys.slice(-500),
      publishedMatchIdsByDate: prunedByDate,
      adminSelectedMatches: (state.adminSelectedMatches || []).slice(0, 120),
      snapshots: state.snapshots.slice(-60),
      virtualTrackers: (state.virtualTrackers || []).slice(0, 150),
      history: state.history.slice(0, 150),
      sessionLogs: Array.isArray(state.sessionLogs) ? state.sessionLogs.slice(0, 150) : [],
    };
    fs.writeFileSync(TELEGRAM_STATE_FILE, JSON.stringify(trimmed, null, 2), 'utf8');
  } catch (err) {
    console.error('[TelegramPublisher] Erreur sauvegarde state:', err);
  }
}

// Verrou séquentiel unique : garantit qu'aucune publication ne part simultanément
let telegramSendMutexChain: Promise<void> = Promise.resolve();
function runWithTelegramPublishMutex<T>(task: () => Promise<T>): Promise<T> {
  const next = telegramSendMutexChain.then(task, task);
  telegramSendMutexChain = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function getDateIsoInTimezone(isoTimestamp: string, timezone: string = 'Africa/Abidjan'): string {
  try {
    const dt = new Date(isoTimestamp);
    if (isNaN(dt.getTime())) return '';
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: sanitizeTimezone(timezone),
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(dt);
  } catch {
    return '';
  }
}

export function getDailyPublishedCount(state: TelegramPersistedState, dateISO: string): number {
  const tz = state.config.timezone || 'Africa/Abidjan';
  return (state.history || []).filter((rec) => {
    if (!rec || rec.kind === 'ERROR_NOTICE') return false;
    return getDateIsoInTimezone(rec.publishedAt, tz) === dateISO;
  }).length;
}

function getPublishedMatchIdsSet(state: TelegramPersistedState, onlyDateISO?: string): Set<string> {
  const set = new Set<string>();
  const map = state.publishedMatchIdsByDate || {};
  if (onlyDateISO) {
    for (const id of map[onlyDateISO] || []) set.add(id);
  } else {
    for (const list of Object.values(map)) {
      for (const id of list || []) set.add(id);
    }
  }
  for (const snap of state.snapshots || []) {
    if (onlyDateISO && snap.dateISO !== onlyDateISO) continue;
    for (const it of snap.coupon?.items || []) {
      if (it?.match?.id) set.add(it.match.id);
    }
  }
  return set;
}

export function getTelegramAdminSelectedMatches(): TelegramAdminSelectedMatch[] {
  return readTelegramState().adminSelectedMatches || [];
}

export function setTelegramAdminSelectedMatches(
  items: Array<Partial<TelegramAdminSelectedMatch>>
): TelegramPublicStatus {
  const state = readTelegramState();
  const dedup = new Map<string, TelegramAdminSelectedMatch>();
  for (const raw of Array.isArray(items) ? items : []) {
    const clean = sanitizeAdminSelectedMatch(raw);
    if (clean) {
      dedup.set(clean.matchId, clean);
    }
  }
  state.adminSelectedMatches = Array.from(dedup.values()).slice(0, 120);
  appendSessionLog(state, {
    session: 'SYSTEM',
    level: 'info',
    message: `Sélection administrateur mise à jour : ${state.adminSelectedMatches.length} match(s) approuvé(s) pour Telegram.`,
  });
  writeTelegramState(state);
  return getTelegramPublicStatus();
}

export function toggleTelegramAdminMatchSelection(
  match: Omit<TelegramAdminSelectedMatch, 'selectedAt'>,
  selected: boolean
): TelegramPublicStatus {
  const state = readTelegramState();
  const clean = sanitizeAdminSelectedMatch({ ...match, selectedAt: new Date().toISOString() });
  if (!clean) return getTelegramPublicStatus();
  const list = (state.adminSelectedMatches || []).filter((m) => m.matchId !== clean.matchId);
  if (selected) {
    list.unshift(clean);
  }
  state.adminSelectedMatches = list.slice(0, 120);
  appendSessionLog(state, {
    session: clean.category,
    level: 'info',
    message: selected
      ? `Match approuvé par l'administrateur : ${clean.team1} vs ${clean.team2} (${clean.category})`
      : `Match retiré de la sélection Telegram : ${clean.team1} vs ${clean.team2}`,
  });
  writeTelegramState(state);
  return getTelegramPublicStatus();
}

export function clearTelegramAdminSelectedMatches(
  category?: PredictionSessionCategory
): TelegramPublicStatus {
  const state = readTelegramState();
  state.adminSelectedMatches = category
    ? (state.adminSelectedMatches || []).filter((m) => m.category !== category)
    : [];
  appendSessionLog(state, {
    session: category || 'SYSTEM',
    level: 'info',
    message: category
      ? `Sélection administrateur vidée pour la catégorie ${category}.`
      : `Sélection administrateur Telegram vidée.`,
  });
  writeTelegramState(state);
  return getTelegramPublicStatus();
}

function getTelegramBotToken(): string {
  return (process.env.TELEGRAM_BOT_TOKEN || '').trim();
}

export function normalizeTelegramChatId(raw?: string): string {
  let clean = (raw || '').trim();
  if (!clean) return '';
  // Transformer les URL Telegram (ex: https://t.me/denjxz15) en @denjxz15
  clean = clean
    .replace(/^https?:\/\/(www\.)?t\.me\//i, '@')
    .replace(/^t\.me\//i, '@')
    .replace(/\/+$/, '');
  if (clean.startsWith('@/')) clean = '@' + clean.slice(2);
  // Si c'est un nom d'utilisateur alphanumérique sans @ ni -, préfixer @
  if (!clean.startsWith('@') && !/^-?\d+$/.test(clean) && /^[a-zA-Z0-9_]{4,}$/.test(clean)) {
    clean = `@${clean}`;
  }
  return clean;
}

function isSelfBotIdentifier(
  candidate: string,
  token: string,
  knownBotUsername?: string
): boolean {
  if (!candidate) return false;
  const botId = token ? token.split(':')[0] : '';
  if (botId && candidate === botId) return true;
  if (knownBotUsername) {
    const cleanCand = candidate.replace(/^@/, '').toLowerCase();
    const cleanBot = knownBotUsername.replace(/^@/, '').toLowerCase();
    if (cleanCand && cleanBot && cleanCand === cleanBot) return true;
  }
  return false;
}

export function getEffectiveTelegramChatId(
  configChatId?: string,
  useConfigOverride?: boolean,
  knownBotUsername?: string
): {
  chatId: string;
  source: 'ENV' | 'CONFIG';
  warning?: string;
} {
  const token = getTelegramBotToken();
  const envChat = normalizeTelegramChatId(process.env.TELEGRAM_CHAT_ID);
  const cfgChat = normalizeTelegramChatId(configChatId) || '@denjxz15';

  if (envChat && !useConfigOverride) {
    if (isSelfBotIdentifier(envChat, token, knownBotUsername)) {
      return {
        chatId: cfgChat,
        source: 'CONFIG',
        warning: `La variable serveur TELEGRAM_CHAT_ID (« ${envChat} ») désigne le bot lui-même au lieu d’un canal. Bascule automatique sur ${cfgChat}.`,
      };
    }
    return { chatId: envChat, source: 'ENV' };
  }

  return { chatId: cfgChat, source: 'CONFIG' };
}

function sanitizeTelegramError(msg: string, token: string): string {
  if (!msg) return 'Erreur Telegram inconnue';
  if (token && msg.includes(token)) {
    return msg.split(token).join('[REDACTED]');
  }
  return msg;
}

function escapeHtml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getChannelDisplayUrl(chatId: string): string {
  if (chatId.startsWith('@')) {
    return `https://t.me/${chatId.slice(1)}`;
  }
  return 'https://t.me/denjxz15';
}

function computeSelectionDigest(items: CouponItem[]): string {
  const raw = items
    .map((it) => `${it.match.team1}::${it.match.team2}::${it.selectedBet}::${it.odd}`)
    .join('|');
  return crypto.createHash('sha1').update(raw).digest('hex').slice(0, 10);
}

function normalizeTeamKey(name: string): string {
  return (name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function findMatchingLiveOrFinished(
  itemMatch: MatchData,
  allMatches: MatchData[]
): MatchData | null {
  if (itemMatch.id) {
    const byId = allMatches.find((m) => m.id === itemMatch.id);
    if (byId) return byId;
  }
  const t1 = normalizeTeamKey(itemMatch.team1);
  const t2 = normalizeTeamKey(itemMatch.team2);
  if (!t1 || !t2) return null;

  return (
    allMatches.find((m) => {
      const mt1 = normalizeTeamKey(m.team1);
      const mt2 = normalizeTeamKey(m.team2);
      return (mt1.includes(t1) || t1.includes(mt1)) && (mt2.includes(t2) || t2.includes(mt2));
    }) || null
  );
}

function isCancelledStatus(rawStatus: unknown): boolean {
  const upper = String(rawStatus || '').toUpperCase();
  return (
    upper.includes('CANCEL') ||
    upper.includes('POSTP') ||
    upper.includes('SUSPEND') ||
    upper.includes('ABANDON') ||
    upper === 'ANNULÉ' ||
    upper === 'ANNULE'
  );
}

export function evaluateCouponForTelegram(
  coupon: GeneratedCoupon,
  officialMatches: MatchData[]
): {
  enrichedCoupon: GeneratedCoupon;
  evaluatedItems: EvaluatedCouponItem[];
  summaryStatus: TelegramMatchOutcome;
  allTerminal: boolean;
} {
  const evaluatedItems: EvaluatedCouponItem[] = [];
  const enrichedItems: CouponItem[] = [];

  for (const it of coupon.items) {
    const matched = findMatchingLiveOrFinished(it.match, officialMatches);
    const mergedMatch: MatchData = matched
      ? {
          ...it.match,
          team1Logo: matched.team1Logo || it.match.team1Logo,
          team2Logo: matched.team2Logo || it.match.team2Logo,
          status: matched.status,
          isFinished: matched.status === 'FINISHED' || matched.isFinished,
          isLive: matched.status === 'LIVE' || matched.isLive,
          score: matched.score || it.match.score,
          startTime: matched.startTime || it.match.startTime,
          startDate: matched.startDate || it.match.startDate,
        }
      : it.match;

    const rawPeriod = mergedMatch.score?.period;
    const isCancelled =
      isCancelledStatus((mergedMatch as any).rawStatus) ||
      isCancelledStatus(rawPeriod) ||
      isCancelledStatus((mergedMatch as any).status);

    let status: TelegramMatchOutcome = 'A_VENIR';
    let statusLabel = 'À VENIR';
    let scoreLabel: string | undefined;

    if (
      mergedMatch.score &&
      typeof mergedMatch.score.t1 === 'number' &&
      typeof mergedMatch.score.t2 === 'number'
    ) {
      scoreLabel = `${mergedMatch.score.t1} - ${mergedMatch.score.t2}`;
    }

    if (isCancelled) {
      status = 'ANNULÉ';
      statusLabel = 'ANNULÉ ⚪';
    } else {
      const isFinished =
        mergedMatch.status === 'FINISHED' || Boolean(mergedMatch.isFinished);
      const isLive = mergedMatch.status === 'LIVE' || Boolean(mergedMatch.isLive);

      if (mergedMatch.id.startsWith('sega-')) {
        const segaStatus = evaluateSegaMarketSelection(
          it.selectedBet,
          mergedMatch.score,
          mergedMatch.status,
          mergedMatch.team1,
          mergedMatch.team2,
          mergedMatch.score?.period
        );
        if (segaStatus === 'WON') {
          status = 'VALIDÉ';
          statusLabel = 'VALIDÉ ✅';
        } else if (segaStatus === 'LOST') {
          status = 'PERDU';
          statusLabel = 'PERDU ❌';
        } else if (isLive) {
          status = 'EN_COURS';
          statusLabel = 'EN COURS ⏳';
        }
      } else if (mergedMatch.score || isFinished) {
        const outcome = evaluatePredictionOutcome(
          it.selectedBet,
          mergedMatch.score,
          isFinished,
          isLive,
          mergedMatch.team1,
          mergedMatch.team2
        );

        if (outcome?.status === 'WON') {
          status = 'VALIDÉ';
          statusLabel = 'VALIDÉ ✅';
        } else if (outcome?.status === 'LOST') {
          status = 'PERDU';
          statusLabel = 'PERDU ❌';
        } else if (isLive || outcome?.status === 'PENDING') {
          status = 'EN_COURS';
          statusLabel = 'EN COURS ⏳';
        }
      } else if (isLive) {
        status = 'EN_COURS';
        statusLabel = 'EN COURS ⏳';
      }
    }

    enrichedItems.push({ ...it, match: mergedMatch });
    evaluatedItems.push({
      item: { ...it, match: mergedMatch },
      status,
      statusLabel,
      scoreLabel,
    });
  }

  // Statut global calculé strictement depuis les résultats vérifiés
  let summaryStatus: TelegramMatchOutcome = 'A_VENIR';
  const hasLost = evaluatedItems.some((e) => e.status === 'PERDU');
  const allCancelled =
    evaluatedItems.length > 0 && evaluatedItems.every((e) => e.status === 'ANNULÉ');
  const terminalItems = evaluatedItems.filter(
    (e) => e.status === 'VALIDÉ' || e.status === 'PERDU' || e.status === 'ANNULÉ'
  );
  const allTerminal =
    evaluatedItems.length > 0 && terminalItems.length === evaluatedItems.length;

  if (hasLost) {
    summaryStatus = 'PERDU';
  } else if (allCancelled) {
    summaryStatus = 'ANNULÉ';
  } else if (
    allTerminal &&
    evaluatedItems.some((e) => e.status === 'VALIDÉ')
  ) {
    summaryStatus = 'VALIDÉ';
  } else if (
    evaluatedItems.some((e) => e.status === 'EN_COURS' || e.status === 'VALIDÉ')
  ) {
    summaryStatus = 'EN_COURS';
  }

  return {
    enrichedCoupon: { ...coupon, items: enrichedItems },
    evaluatedItems,
    summaryStatus,
    allTerminal,
  };
}

function buildTelegramCaption(params: {
  coupon: GeneratedCoupon;
  mode: 'COUPON' | 'RESULT';
  evaluatedItems: EvaluatedCouponItem[];
  summaryStatus: TelegramMatchOutcome;
  ticketNumber: string;
  slotBannerText?: string;
}): { htmlCaption: string; plainCaption: string } {
  const {
    coupon,
    mode,
    evaluatedItems,
    summaryStatus,
    ticketNumber,
    slotBannerText,
  } = params;

  const htmlCaption = formatCouponExactText({
    coupon,
    evaluatedItems,
    mode,
    slotBannerText,
    ticketNumber,
    summaryStatus,
    html: true,
  });

  const plainCaption = formatCouponExactText({
    coupon,
    evaluatedItems,
    mode,
    slotBannerText,
    ticketNumber,
    summaryStatus,
    html: false,
  });

  return { htmlCaption, plainCaption };
}

async function sendTelegramPhoto(params: {
  token: string;
  chatId: string;
  pngBuffer: Buffer;
  filename: string;
  caption: string;
  parseMode?: 'HTML' | null;
}): Promise<{ ok: boolean; messageId?: number; error?: string }> {
  const { token, chatId, pngBuffer, filename, caption, parseMode = 'HTML' } = params;
  const endpoint = `https://api.telegram.org/bot${token}/sendPhoto`;

  const formData = new FormData();
  formData.append('chat_id', chatId);
  formData.append('caption', caption);
  if (parseMode) {
    formData.append('parse_mode', parseMode);
  }
  formData.append(
    'photo',
    new Blob([new Uint8Array(pngBuffer)], { type: 'image/png' }),
    filename
  );

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      body: formData,
    });
    const json = (await res.json()) as any;
    if (!res.ok || !json?.ok) {
      const errText = sanitizeTelegramError(
        json?.description || `HTTP ${res.status} lors de sendPhoto`,
        token
      );
      return { ok: false, error: errText };
    }
    return {
      ok: true,
      messageId: json?.result?.message_id,
    };
  } catch (err: any) {
    return {
      ok: false,
      error: sanitizeTelegramError(err?.message || 'Erreur réseau Telegram', token),
    };
  }
}

async function sendTelegramFormattedMessage(params: {
  token: string;
  chatId: string;
  text: string;
}): Promise<{ ok: boolean; messageId?: number; error?: string }> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${params.token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: params.chatId,
        text: params.text.slice(0, 4090),
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
    });
    const json = (await res.json()) as any;
    if (!res.ok || !json?.ok) {
      return {
        ok: false,
        error: sanitizeTelegramError(json?.description || `HTTP ${res.status}`, params.token),
      };
    }
    return { ok: true, messageId: json?.result?.message_id };
  } catch (err: any) {
    return {
      ok: false,
      error: sanitizeTelegramError(err?.message || 'Erreur réseau Telegram', params.token),
    };
  }
}

export async function verifyTelegramBotConnection(): Promise<{
  success: boolean;
  error?: string;
  botUsername?: string;
  botFirstName?: string;
  chatTitle?: string;
  chatType?: string;
  botAdminVerified?: boolean;
  botAdminStatus?: string;
  effectiveChatId: string;
}> {
  const state = readTelegramState();
  const token = getTelegramBotToken();

  if (!token) {
    const { chatId } = getEffectiveTelegramChatId(
      state.config.chatId,
      state.config.useConfigChatIdOverride,
      state.botUsername
    );
    return {
      success: false,
      error:
        'Variable secrète TELEGRAM_BOT_TOKEN absente. Configurez-la dans les Secrets du serveur.',
      effectiveChatId: chatId,
    };
  }

  try {
    const meRes = await fetch(`https://api.telegram.org/bot${token}/getMe`);
    const meJson = (await meRes.json()) as any;
    if (!meRes.ok || !meJson?.ok) {
      const err = sanitizeTelegramError(
        meJson?.description || 'Token Telegram refusé par getMe',
        token
      );
      const { chatId } = getEffectiveTelegramChatId(
        state.config.chatId,
        state.config.useConfigChatIdOverride,
        state.botUsername
      );
      state.botAdminVerified = false;
      state.lastError = err;
      writeTelegramState(state);
      return { success: false, error: err, effectiveChatId: chatId };
    }

    const botId: number | undefined = meJson.result?.id;
    const botUsername: string | undefined = meJson.result?.username;
    const botFirstName: string | undefined = meJson.result?.first_name;
    state.tokenFingerprint = crypto.createHash('sha256').update(token).digest('hex').slice(0, 16);
    state.botUsername = botUsername;
    state.botFirstName = botFirstName;

    const { chatId } = getEffectiveTelegramChatId(
      state.config.chatId,
      state.config.useConfigChatIdOverride,
      botUsername
    );

    if (isSelfBotIdentifier(chatId, token, botUsername)) {
      const selfErr = `L’identifiant cible (${chatId}) correspond au bot @${botUsername} lui-même. Utilisez l’identifiant du canal (ex: @denjxz15).`;
      state.botAdminVerified = false;
      state.lastError = selfErr;
      writeTelegramState(state);
      return {
        success: false,
        error: selfErr,
        botUsername,
        botFirstName,
        effectiveChatId: chatId,
      };
    }

    const chatRes = await fetch(
      `https://api.telegram.org/bot${token}/getChat?chat_id=${encodeURIComponent(chatId)}`
    );
    const chatJson = (await chatRes.json()) as any;

    if (!chatRes.ok || !chatJson?.ok) {
      const err = sanitizeTelegramError(
        chatJson?.description || `Chaîne ${chatId} inaccessible pour le bot`,
        token
      );
      state.botAdminVerified = false;
      state.lastError = err;
      writeTelegramState(state);
      return {
        success: false,
        error: `${err} (Vérifiez que TELEGRAM_CHAT_ID vaut @denjxz15 et que le bot @${botUsername} est administrateur du canal.)`,
        botUsername,
        botFirstName,
        effectiveChatId: chatId,
      };
    }

    const chatType: string = chatJson.result?.type || 'unknown';
    const chatTitle: string = chatJson.result?.title || chatJson.result?.username || chatId;
    state.chatTitle = chatTitle;
    state.chatType = chatType;

    if (chatType === 'private' || chatJson.result?.id === botId) {
      const typeErr = `La cible ${chatId} est une conversation privée/bot (${chatType}) et non un canal Telegram. Utilisez @denjxz15.`;
      state.botAdminVerified = false;
      state.lastError = typeErr;
      writeTelegramState(state);
      return {
        success: false,
        error: typeErr,
        botUsername,
        botFirstName,
        chatTitle,
        chatType,
        effectiveChatId: chatId,
      };
    }

    // Vérifier les droits administrateur du bot dans le canal / groupe
    let botAdminVerified = false;
    let botAdminStatus = 'unknown';
    if (botId) {
      const memberRes = await fetch(
        `https://api.telegram.org/bot${token}/getChatMember?chat_id=${encodeURIComponent(chatId)}&user_id=${botId}`
      );
      const memberJson = (await memberRes.json()) as any;
      if (memberRes.ok && memberJson?.ok && memberJson.result) {
        botAdminStatus = String(memberJson.result.status || 'unknown');
        const isAdminRole = botAdminStatus === 'administrator' || botAdminStatus === 'creator';
        const canPost =
          chatType === 'channel'
            ? memberJson.result.can_post_messages !== false
            : memberJson.result.can_send_messages !== false;
        botAdminVerified = isAdminRole && canPost;

        if (!isAdminRole) {
          const permErr = `Le bot @${botUsername} n’est pas encore Administrateur dans ${chatTitle} (${chatId}) [statut actuel : ${botAdminStatus}]. Ajoutez-le aux administrateurs avec le droit de publier.`;
          state.botAdminVerified = false;
          state.botAdminStatus = botAdminStatus;
          state.lastError = permErr;
          writeTelegramState(state);
          return {
            success: false,
            error: permErr,
            botUsername,
            botFirstName,
            chatTitle,
            chatType,
            botAdminVerified: false,
            botAdminStatus,
            effectiveChatId: chatId,
          };
        }

        if (!canPost) {
          const postErr = `Le bot @${botUsername} est administrateur de ${chatTitle}, mais le droit « Publier des messages » est désactivé.`;
          state.botAdminVerified = false;
          state.botAdminStatus = botAdminStatus;
          state.lastError = postErr;
          writeTelegramState(state);
          return {
            success: false,
            error: postErr,
            botUsername,
            botFirstName,
            chatTitle,
            chatType,
            botAdminVerified: false,
            botAdminStatus,
            effectiveChatId: chatId,
          };
        }
      }
    }

    state.botAdminVerified = botAdminVerified;
    state.botAdminStatus = botAdminStatus;
    state.lastError = null;
    writeTelegramState(state);

    return {
      success: true,
      botUsername,
      botFirstName,
      chatTitle,
      chatType,
      botAdminVerified,
      botAdminStatus,
      effectiveChatId: chatId,
    };
  } catch (err: any) {
    const cleanErr = sanitizeTelegramError(err?.message || 'Erreur réseau Telegram', token);
    const { chatId } = getEffectiveTelegramChatId(
      state.config.chatId,
      state.config.useConfigChatIdOverride,
      state.botUsername
    );
    state.botAdminVerified = false;
    state.lastError = cleanErr;
    writeTelegramState(state);
    return { success: false, error: cleanErr, effectiveChatId: chatId };
  }
}

export async function sendTelegramTestMessage(): Promise<{
  success: boolean;
  messageId?: number;
  effectiveChatId: string;
  chatTitle?: string;
  botUsername?: string;
  error?: string;
}> {
  const verify = await verifyTelegramBotConnection();
  if (!verify.success) {
    return {
      success: false,
      effectiveChatId: verify.effectiveChatId,
      chatTitle: verify.chatTitle,
      botUsername: verify.botUsername,
      error: verify.error,
    };
  }

  const state = readTelegramState();
  const token = getTelegramBotToken();
  const chatId = verify.effectiveChatId;
  const localTime = getLocalTimeInfo(state.config.timezone);

  const testText = [
    `✅ <b>TEST DE CONNEXION RÉUSSI — DENJXZ12 BET</b>`,
    ``,
    `🤖 Bot actif : <b>@${escapeHtml(verify.botUsername || 'DENJXZ12_Bot')}</b>`,
    `📢 Canal cible : <b>${escapeHtml(verify.chatTitle || chatId)}</b> (${escapeHtml(chatId)})`,
    `🕒 Fuseau horaire : <code>${escapeHtml(state.config.timezone)}</code> (${escapeHtml(localTime.label)})`,
    `📅 Planning officiel (max 5/jour) : 07h00 Sélection · 09h00 Football réel · 12h00 Coupon du jour · 17h00 Soir · Après les matchs : Bilan`,
    state.config.quietHoursEnabled !== false
      ? `🌙 Pause nocturne : <b>${escapeHtml((state.config.quietHoursStart || '23:30').replace(':', 'h'))} → ${escapeHtml((state.config.quietHoursEnd || '05:00').replace(':', 'h'))}</b>`
      : `🌙 Pause nocturne : désactivée`,
    ``,
    `⚽📊 <i>Validation administrateur active · Catégories Football réel, FIFA et SEGA strictement séparées.</i>`,
  ].join('\n');

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: testText,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
    });
    const json = (await res.json()) as any;
    if (!res.ok || !json?.ok) {
      const errMsg = sanitizeTelegramError(
        json?.description || `HTTP ${res.status} lors de sendMessage`,
        token
      );
      state.lastError = errMsg;
      writeTelegramState(state);
      return {
        success: false,
        effectiveChatId: chatId,
        chatTitle: verify.chatTitle,
        botUsername: verify.botUsername,
        error: errMsg,
      };
    }

    const messageId = json?.result?.message_id as number | undefined;
    const nowIso = new Date().toISOString();
    state.lastError = null;
    state.lastSuccessAt = nowIso;
    state.lastSuccessMessage = `Message test confirmé par Telegram (#${messageId || 'OK'}) sur ${verify.chatTitle || chatId}.`;
    writeTelegramState(state);

    return {
      success: true,
      messageId,
      effectiveChatId: chatId,
      chatTitle: verify.chatTitle,
      botUsername: verify.botUsername,
    };
  } catch (err: any) {
    const errMsg = sanitizeTelegramError(err?.message || 'Erreur réseau Telegram', token);
    state.lastError = errMsg;
    writeTelegramState(state);
    return {
      success: false,
      effectiveChatId: chatId,
      chatTitle: verify.chatTitle,
      botUsername: verify.botUsername,
      error: errMsg,
    };
  }
}

export function getTelegramPublicStatus(): TelegramPublicStatus {
  const state = readTelegramState();
  const token = getTelegramBotToken();
  const { chatId, source, warning } = getEffectiveTelegramChatId(
    state.config.chatId,
    state.config.useConfigChatIdOverride,
    state.botUsername
  );
  const localTime = getLocalTimeInfo(state.config.timezone);

  const history = state.history || [];
  const snapshots = state.snapshots || [];

  const getRecordSession = (rec: TelegramPublicationRecord): PredictionSessionCategory => {
    if (rec.category === 'FIFA' || rec.category === 'SEGA' || rec.category === 'FOOTBALL') {
      return rec.category;
    }
    if (rec.couponId.startsWith('coupon-sega-')) return 'SEGA';
    if (rec.couponId.startsWith('coupon-fifa-') || rec.couponId.includes('jeux-virtuels')) {
      return 'FIFA';
    }
    return 'FOOTBALL';
  };

  const selectionSlot = state.config.schedule.find((s) => s.slotKey === 'SELECTION_DU_JOUR');
  const footballSlot = state.config.schedule.find((s) => s.slotKey === 'PRONOSTICS_FOOTBALL');
  const couponSlot = state.config.schedule.find((s) => s.slotKey === 'COUPON_DU_JOUR');
  const soirSlot = state.config.schedule.find((s) => s.slotKey === 'PRONOSTICS_SOIR');

  const footballSlotsLabel =
    [selectionSlot, footballSlot, couponSlot, soirSlot]
      .filter((s): s is TelegramScheduleSlot => Boolean(s && s.enabled))
      .map((s) => s.time.replace(':', 'h'))
      .join(' · ') || 'Manuel uniquement';

  const publishedTodayCount = getDailyPublishedCount(state, localTime.dateISO);
  const remainingTodayCount = Math.max(0, MAX_TELEGRAM_DAILY_PUBLICATIONS - publishedTodayCount);
  const publishedMatchIdsToday = Array.from(getPublishedMatchIdsSet(state, localTime.dateISO));

  const virtualWindowState: 'BEFORE_OPEN' | 'OPEN' | 'CLOSED' = 'CLOSED';
  const virtualTrackersToday = (state.virtualTrackers || []).filter(
    (t) => t.dateISO === localTime.dateISO
  );

  const buildSessionStatus = (session: PredictionSessionCategory): TelegramSessionStatus => {
    const sessionHist = history.filter((h) => getRecordSession(h) === session);
    const sessionPending = snapshots.filter(
      (s) => !s.resultPublished && detectCouponCategory(s.coupon) === session
    );
    const latestHist = sessionHist[0];
    const latestSnap = sessionPending[0];

    const lastPublishedAt =
      session === 'FOOTBALL'
        ? state.lastFootballPublishAt || latestHist?.publishedAt
        : session === 'FIFA'
        ? state.lastFifaPublishAt || latestHist?.publishedAt
        : state.lastSegaPublishAt || latestHist?.publishedAt;

    const selectedCountForCat = (state.adminSelectedMatches || []).filter(
      (m) => m.category === session
    ).length;

    return {
      session,
      label:
        session === 'FOOTBALL'
          ? 'Football Réel (isolé)'
          : session === 'FIFA'
          ? 'FIFA e-Sports (isolé)'
          : 'SEGA Football (isolé)',
      enabled:
        session === 'FOOTBALL'
          ? state.config.autoPublishCoupons
          : session === 'FIFA'
          ? state.config.autoPublishFifa === true
          : state.config.autoPublishSega === true,
      scheduleLabel:
        session === 'FOOTBALL'
          ? `${footballSlotsLabel} (${selectedCountForCat} sélectionné(s))`
          : `Sur sélection admin (${selectedCountForCat} sélectionné(s))`,
      intervalMinutes: state.config.checkIntervalMinutes,
      lastPublishedAt,
      lastResultAt: state.sessionLastResultAt?.[session],
      lastSuccessMessage: state.sessionSuccessMessages?.[session] ?? null,
      lastError: state.sessionErrors?.[session] ?? null,
      publishedCount: sessionHist.length,
      pendingValidationCount: sessionPending.length,
      latestTicketNumber: latestHist?.ticketNumber || latestSnap?.ticketNumber,
    };
  };

  return {
    enabled: state.config.enabled,
    paused: state.config.paused,
    autoPublishCoupons: state.config.autoPublishCoupons,
    autoPublishResults: state.config.autoPublishResults,
    autoPublishFifa: state.config.autoPublishFifa === true,
    autoPublishSega: state.config.autoPublishSega === true,
    fifaIntervalMinutes: state.config.fifaIntervalMinutes || 60,
    segaIntervalMinutes: state.config.segaIntervalMinutes || 60,
    scheduleEnabled: state.config.scheduleEnabled,
    quietHoursEnabled: state.config.quietHoursEnabled !== false,
    quietHoursStart: state.config.quietHoursStart || '23:30',
    quietHoursEnd: state.config.quietHoursEnd || '05:00',
    isInQuietHours:
      state.config.quietHoursEnabled !== false &&
      isWithinQuietHours(
        localTime.minutesSinceMidnight,
        state.config.quietHoursStart || '23:30',
        state.config.quietHoursEnd || '05:00'
      ),
    timezone: state.config.timezone,
    currentLocalTimeLabel: localTime.label,
    currentLocalDateISO: localTime.dateISO,
    dailyLimit: MAX_TELEGRAM_DAILY_PUBLICATIONS,
    publishedTodayCount,
    remainingTodayCount,
    lastAnyPublicationAt: state.lastAnyPublicationAt,
    adminSelectedMatches: state.adminSelectedMatches || [],
    publishedMatchIdsToday,
    virtualWindowState,
    virtualTrackersToday,
    schedule: state.config.schedule,
    checkIntervalMinutes: state.config.checkIntervalMinutes,
    tokenConfigured: Boolean(token),
    tokenMasked: token ? `••••${token.slice(-4)}` : null,
    chatIdSource: source,
    effectiveChatId: chatId,
    configuredChatId: state.config.chatId,
    useConfigChatIdOverride: Boolean(state.config.useConfigChatIdOverride),
    chatIdWarning: warning || null,
    botAdminVerified: Boolean(state.botAdminVerified),
    botAdminStatus: state.botAdminStatus,
    chatType: state.chatType,
    lastCouponPublishAt: state.lastCouponPublishAt,
    lastFifaPublishAt: state.lastFifaPublishAt,
    lastSegaPublishAt: state.lastSegaPublishAt,
    lastResultCheckAt: state.lastResultCheckAt,
    lastSuccessAt: state.lastSuccessAt,
    lastSuccessMessage: state.lastSuccessMessage ?? null,
    lastError: state.lastError ?? null,
    botUsername: state.botUsername,
    botFirstName: state.botFirstName,
    chatTitle: state.chatTitle,
    publishedCount: history.length,
    history,
    sessions: {
      FOOTBALL: buildSessionStatus('FOOTBALL'),
      FIFA: buildSessionStatus('FIFA'),
      SEGA: buildSessionStatus('SEGA'),
    },
    sessionLogs: state.sessionLogs || [],
  };
}

export function updateTelegramConfig(
  updates: Partial<TelegramStoredConfig>
): TelegramPublicStatus {
  const state = readTelegramState();
  const nextInterval = Number(updates.checkIntervalMinutes);
  const nextFifaInterval = Number(updates.fifaIntervalMinutes);
  const nextSegaInterval = Number(updates.segaIntervalMinutes);

  let nextSchedule = state.config.schedule;
  if (Array.isArray(updates.schedule)) {
    const prevByKey = new Map(state.config.schedule.map((s) => [s.slotKey, s]));
    nextSchedule = DEFAULT_TELEGRAM_SCHEDULE.map((def) => {
      const incoming = updates.schedule?.find((x) => x && x.slotKey === def.slotKey);
      const existing = prevByKey.get(def.slotKey) || def;
      if (!incoming) return existing;
      const cleanTime =
        typeof incoming.time === 'string' && TIME_HHMM_REGEX.test(incoming.time.trim())
          ? incoming.time.trim()
          : existing.time;
      return {
        ...existing,
        time: cleanTime,
        ...(def.isAfterMatches ? { isAfterMatches: true } : {}),
        enabled: typeof incoming.enabled === 'boolean' ? incoming.enabled : existing.enabled,
        afterMatchesImmediate:
          typeof incoming.afterMatchesImmediate === 'boolean'
            ? incoming.afterMatchesImmediate
            : existing.afterMatchesImmediate,
      };
    });
  }

  const normalizedChatUpdate =
    typeof updates.chatId === 'string' && updates.chatId.trim()
      ? normalizeTelegramChatId(updates.chatId)
      : state.config.chatId;

  const chatChanged =
    normalizedChatUpdate !== state.config.chatId ||
    (typeof updates.useConfigChatIdOverride === 'boolean' &&
      updates.useConfigChatIdOverride !== state.config.useConfigChatIdOverride);

  state.config = {
    scheduleVersion: SCHEDULE_SCHEMA_VERSION,
    enabled:
      typeof updates.enabled === 'boolean' ? updates.enabled : state.config.enabled,
    paused:
      typeof updates.paused === 'boolean' ? updates.paused : state.config.paused,
    autoPublishCoupons:
      typeof updates.autoPublishCoupons === 'boolean'
        ? updates.autoPublishCoupons
        : state.config.autoPublishCoupons,
    autoPublishResults:
      typeof updates.autoPublishResults === 'boolean'
        ? updates.autoPublishResults
        : state.config.autoPublishResults,
    autoPublishFifa:
      typeof updates.autoPublishFifa === 'boolean'
        ? updates.autoPublishFifa
        : state.config.autoPublishFifa === true,
    autoPublishSega:
      typeof updates.autoPublishSega === 'boolean'
        ? updates.autoPublishSega
        : state.config.autoPublishSega === true,
    fifaIntervalMinutes:
      Number.isFinite(nextFifaInterval) && nextFifaInterval >= 15 && nextFifaInterval <= 360
        ? Math.round(nextFifaInterval)
        : state.config.fifaIntervalMinutes || 60,
    segaIntervalMinutes:
      Number.isFinite(nextSegaInterval) && nextSegaInterval >= 15 && nextSegaInterval <= 360
        ? Math.round(nextSegaInterval)
        : state.config.segaIntervalMinutes || 60,
    scheduleEnabled:
      typeof updates.scheduleEnabled === 'boolean'
        ? updates.scheduleEnabled
        : state.config.scheduleEnabled,
    quietHoursEnabled:
      typeof updates.quietHoursEnabled === 'boolean'
        ? updates.quietHoursEnabled
        : state.config.quietHoursEnabled !== false,
    quietHoursStart:
      typeof updates.quietHoursStart === 'string' && TIME_HHMM_REGEX.test(updates.quietHoursStart.trim())
        ? updates.quietHoursStart.trim()
        : state.config.quietHoursStart || '23:30',
    quietHoursEnd:
      typeof updates.quietHoursEnd === 'string' && TIME_HHMM_REGEX.test(updates.quietHoursEnd.trim())
        ? updates.quietHoursEnd.trim()
        : state.config.quietHoursEnd || '05:00',
    timezone:
      typeof updates.timezone === 'string' && updates.timezone.trim()
        ? sanitizeTimezone(updates.timezone)
        : state.config.timezone,
    schedule: nextSchedule,
    checkIntervalMinutes:
      Number.isFinite(nextInterval) && nextInterval >= 1 && nextInterval <= 240
        ? Math.round(nextInterval)
        : state.config.checkIntervalMinutes,
    chatId: normalizedChatUpdate || '@denjxz15',
    useConfigChatIdOverride:
      typeof updates.useConfigChatIdOverride === 'boolean'
        ? updates.useConfigChatIdOverride
        : state.config.useConfigChatIdOverride,
  };
  if (chatChanged) {
    state.botAdminVerified = false;
    state.lastError = null;
  }
  writeTelegramState(state);
  return getTelegramPublicStatus();
}

export function resetTelegramDedupKey(dedupKey: string): TelegramPublicStatus {
  const state = readTelegramState();
  state.publishedKeys = state.publishedKeys.filter((k) => k !== dedupKey);
  state.history = state.history.filter((h) => h.dedupKey !== dedupKey);
  writeTelegramState(state);
  return getTelegramPublicStatus();
}

export function detectMatchCategory(matchId: string): PredictionSessionCategory {
  const id = (matchId || '').trim();
  if (id.startsWith('fifa-')) return 'FIFA';
  if (id.startsWith('sega-')) return 'SEGA';
  return 'FOOTBALL';
}

export function hasMixedCategoriesInCoupon(coupon: GeneratedCoupon): boolean {
  const items = Array.isArray(coupon?.items) ? coupon.items : [];
  if (items.length <= 1) return false;
  const cats = new Set<PredictionSessionCategory>();
  for (const it of items) {
    if (it?.match?.id) {
      cats.add(detectMatchCategory(it.match.id));
    }
  }
  return cats.size > 1;
}

export function isJeuxVirtuelsCoupon(coupon: GeneratedCoupon): boolean {
  return (
    coupon.id.startsWith('coupon-jeux-virtuels-') ||
    coupon.categoryKey === 'VIRTUEL'
  );
}

export function detectCouponCategory(coupon: GeneratedCoupon): PredictionSessionCategory {
  if (!coupon) return 'FOOTBALL';
  const items = Array.isArray(coupon.items) ? coupon.items : [];
  if (items.length > 0 && items[0]?.match?.id) {
    const firstCat = detectMatchCategory(items[0].match.id);
    if (items.every((it) => !it?.match?.id || detectMatchCategory(it.match.id) === firstCat)) {
      return firstCat;
    }
  }
  if (
    coupon.sessionCategory === 'SEGA' ||
    coupon.categoryKey === 'SEGA' ||
    coupon.id.startsWith('coupon-sega-')
  ) {
    return 'SEGA';
  }
  if (
    coupon.sessionCategory === 'FIFA' ||
    coupon.categoryKey === 'FIFA' ||
    coupon.id.startsWith('coupon-fifa-') ||
    isJeuxVirtuelsCoupon(coupon)
  ) {
    return 'FIFA';
  }
  return 'FOOTBALL';
}

export function isMatchBelongingToSession(
  matchId: string,
  session: PredictionSessionCategory,
  _allowVirtualSegaInFifa: boolean = false
): boolean {
  const id = (matchId || '').trim();
  if (!id) return false;
  if (session === 'FIFA') return id.startsWith('fifa-');
  if (session === 'SEGA') return id.startsWith('sega-');
  return !id.startsWith('fifa-') && !id.startsWith('sega-');
}

export function sanitizeCouponForSession(
  coupon: GeneratedCoupon,
  session: PredictionSessionCategory
): GeneratedCoupon {
  const rawItems = Array.isArray(coupon.items) ? coupon.items : [];
  const isolatedItems = rawItems.filter((it) => {
    const validMatch =
      it?.match &&
      typeof it.match.team1 === 'string' &&
      it.match.team1.trim().length > 0 &&
      typeof it.match.team2 === 'string' &&
      it.match.team2.trim().length > 0 &&
      typeof it.selectedBet === 'string' &&
      it.selectedBet.trim().length > 0 &&
      Number.isFinite(Number(it.odd)) &&
      Number(it.odd) >= 1.01;
    if (!validMatch) return false;
    return isMatchBelongingToSession(it.match.id, session, false);
  });

  const recomputedTotalOdds =
    isolatedItems.length > 0
      ? parseFloat(
          isolatedItems.reduce((acc, it) => acc * Number(it.odd || 1), 1).toFixed(2)
        )
      : Number(coupon.totalOdds || 1);

  return {
    ...coupon,
    sessionCategory: session,
    categoryKey:
      session === 'SEGA'
        ? 'SEGA'
        : session === 'FIFA'
        ? 'FIFA'
        : coupon.categoryKey === 'VIRTUEL'
        ? 'SAFE'
        : coupon.categoryKey,
    items: isolatedItems,
    totalOdds:
      isolatedItems.length !== rawItems.length
        ? recomputedTotalOdds
        : Number(coupon.totalOdds || recomputedTotalOdds),
  };
}

function formatEpochInTimezone(epochSec: number | undefined, timezone: string): {
  dateISO: string;
  timeHHMM: string;
} {
  const dateObj = epochSec ? new Date(epochSec * 1000) : new Date();
  const safeTz = sanitizeTimezone(timezone);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(dateObj);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  const hh = String(Number(get('hour')) % 24).padStart(2, '0');
  return {
    dateISO: `${get('year')}-${get('month')}-${get('day')}`,
    timeHHMM: `${hh}:${get('minute')}`,
  };
}

function readFifaHistory(): FifaMatch[] {
  try {
    if (!fs.existsSync(FIFA_HISTORY_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(FIFA_HISTORY_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function recordFinishedFifaMatches(fifaMatches: FifaMatch[]): FifaMatch[] {
  const existing = readFifaHistory();
  const byId = new Map<string, FifaMatch>();
  for (const m of existing) {
    if (m?.id) byId.set(m.id, m);
  }
  let changed = false;
  for (const m of fifaMatches) {
    if (m.status === 'FINISHED' && m.score) {
      const prev = byId.get(m.id);
      if (!prev || prev.score?.t1 !== m.score.t1 || prev.score?.t2 !== m.score.t2) {
        byId.set(m.id, m);
        changed = true;
      }
    }
  }
  const merged = Array.from(byId.values())
    .sort((a, b) => (b.startTimestamp || 0) - (a.startTimestamp || 0))
    .slice(0, 150);
  if (changed) {
    try {
      fs.writeFileSync(FIFA_HISTORY_FILE, JSON.stringify(merged, null, 2), 'utf8');
    } catch {
      // ignore write error
    }
  }
  return merged;
}

export function adaptFifaToMatchData(fm: FifaMatch, timezone: string = 'Africa/Abidjan'): MatchData {
  const { dateISO, timeHHMM } = fm.startTimestamp
    ? formatEpochInTimezone(fm.startTimestamp, timezone)
    : {
        dateISO: getLocalTimeInfo(timezone).dateISO,
        timeHHMM: fm.startTime || '00:00',
      };
  const clean1 = cleanFifaTeamName(fm.team1);
  const clean2 = cleanFifaTeamName(fm.team2);

  return {
    id: fm.id,
    league: fm.leagueName,
    leagueCategory: 'FIFA Virtuel eSports',
    team1: fm.team1,
    team2: fm.team2,
    team1Logo: fm.team1Logo || getClubLogo(clean1) || undefined,
    team2Logo: fm.team2Logo || getClubLogo(clean2) || undefined,
    startTime: timeHHMM,
    startDate: dateISO,
    startTimestamp: fm.startTimestamp,
    status: fm.status,
    isLive: fm.status === 'LIVE',
    isFinished: fm.status === 'FINISHED',
    score: fm.score
      ? {
          t1: fm.score.t1,
          t2: fm.score.t2,
          period: fm.elapsedTime || fm.score.halfTime,
        }
      : undefined,
    odds: {
      v1: fm.odds.v1,
      vx: fm.odds.vx,
      v2: fm.odds.v2,
      dc1x: fm.odds.doubleChance1X,
      dcx2: fm.odds.doubleChanceX2,
    },
    isVerified: true,
    prediction: {
      badge: fm.prediction.predictionTip,
      confidence: fm.prediction.confidence,
      riskLevel: fm.prediction.confidence >= 84 ? 'PRUDENT' : 'EQUILIBRE',
      explanation: fm.prediction.reasoning,
      reliabilityScore: fm.prediction.confidence,
      reliabilityLabel: fm.prediction.reliabilityLabel,
      predictedHalfTime: fm.prediction.predictedHalfTime,
      predictedFullTime: fm.prediction.predictedFullTime,
      primaryBetOdd: fm.prediction.odd,
    },
  };
}

export function adaptSegaToMatchData(sm: SegaMatch, timezone: string = 'Africa/Abidjan'): MatchData {
  const { dateISO, timeHHMM } = sm.startTimestamp
    ? formatEpochInTimezone(sm.startTimestamp, timezone)
    : {
        dateISO: sm.startDate || getLocalTimeInfo(timezone).dateISO,
        timeHHMM: sm.startTime || '00:00',
      };

  return {
    id: sm.id,
    league: sm.leagueName,
    leagueCategory: 'SEGA Soccer League',
    team1: sm.team1,
    team2: sm.team2,
    team1Logo: sm.team1Img || getClubLogo(sm.team1) || undefined,
    team2Logo: sm.team2Img || getClubLogo(sm.team2) || undefined,
    startTime: timeHHMM,
    startDate: dateISO,
    startTimestamp: sm.startTimestamp,
    status: sm.status,
    isLive: sm.status === 'LIVE',
    isFinished: sm.status === 'FINISHED',
    score: sm.score
      ? {
          t1: sm.score.t1,
          t2: sm.score.t2,
          ht1: sm.score.ht1,
          ht2: sm.score.ht2,
          period: sm.periodLabel,
        }
      : undefined,
    odds: {
      v1: sm.odds.v1,
      vx: sm.odds.vx,
      v2: sm.odds.v2,
      dc1x: sm.odds.dc1x,
      dcx2: sm.odds.dcx2,
      dc12: sm.odds.dc12,
    },
    isVerified: true,
    prediction: {
      badge: sm.analysis.primaryPick.selection,
      confidence: sm.analysis.primaryPick.confidence,
      riskLevel: sm.analysis.globalConfidence >= 82 ? 'PRUDENT' : 'EQUILIBRE',
      explanation: sm.analysis.primaryPick.reasoning,
      reliabilityScore: sm.analysis.globalConfidence,
      reliabilityLabel: sm.analysis.confidenceLabel,
      predictedHalfTime: sm.analysis.predictedHalfTime,
      predictedFullTime: sm.analysis.predictedFullTime,
      primaryBetOdd: sm.analysis.primaryPick.odd,
    },
  };
}

export function adaptSegaHistoryToMatchData(h: SegaHistoryEntry): MatchData {
  return {
    id: h.matchId,
    league: h.leagueName,
    leagueCategory: 'SEGA Soccer League',
    team1: h.team1,
    team2: h.team2,
    team1Logo: getClubLogo(h.team1) || undefined,
    team2Logo: getClubLogo(h.team2) || undefined,
    startTime: h.time,
    startDate: h.date,
    status: h.status,
    isLive: h.status === 'LIVE',
    isFinished: h.status === 'FINISHED',
    score: h.score
      ? {
          t1: h.score.t1,
          t2: h.score.t2,
          ht1: h.score.ht1,
          ht2: h.score.ht2,
          period: h.status === 'FINISHED' ? 'Terminé' : undefined,
        }
      : undefined,
    odds: {
      v1: h.odds.v1,
      vx: h.odds.vx,
      v2: h.odds.v2,
    },
    isVerified: true,
    prediction: {
      badge: h.primaryPick.selection,
      confidence: h.primaryPick.confidence,
      riskLevel: 'EQUILIBRE',
      explanation: h.primaryPick.reasoning,
      primaryBetOdd: h.primaryPick.odd,
    },
  };
}

function filterRealUpcomingFootball(
  liveMatches: MatchData[],
  dateISO: string
): MatchData[] {
  const realPool = (liveMatches || []).filter((m) => {
    if (!m || !m.id || !isMatchBelongingToSession(m.id, 'FOOTBALL')) return false;
    if (m.status !== 'UPCOMING' || m.isFinished) return false;
    if (!m.team1?.trim() || !m.team2?.trim()) return false;
    if (m.startDate && m.startDate < dateISO) return false;
    return true;
  });

  const todayOnly = realPool.filter((m) => m.startDate === dateISO);
  if (todayOnly.length > 0) return todayOnly;

  const tomorrowISO = shiftDateIsoDays(dateISO, 1);
  return realPool.filter((m) => !m.startDate || m.startDate <= tomorrowISO);
}

export function buildFootballRealExactScoreCoupon(
  liveMatches: MatchData[],
  timezone: string = 'Africa/Abidjan',
  dateISO?: string,
  sourceAvailable: boolean = true
): GeneratedCoupon | null {
  if (!sourceAvailable || !Array.isArray(liveMatches) || liveMatches.length === 0) {
    return null;
  }

  const localInfo = getLocalTimeInfo(timezone);
  const targetDateISO = dateISO || localInfo.dateISO;
  const candidates = filterRealUpcomingFootball(liveMatches, targetDateISO);
  if (candidates.length === 0) return null;

  const scored = candidates
    .map((m) => {
      const topScoreObj =
        m.prediction?.topExactScore ||
        (Array.isArray(m.prediction?.probableScores) ? m.prediction.probableScores[0] : undefined);
      const rawScoreStr = (
        topScoreObj?.score ||
        m.prediction?.predictedFullTime ||
        ''
      ).trim();
      const scoreValid = /^\d+\s*[-:]\s*\d+$/.test(rawScoreStr);
      if (!scoreValid) return null;

      const normalizedScore = rawScoreStr.replace(/\s*[-:]\s*/, ' - ');
      const exactOdd = Number(topScoreObj?.odd || 0);
      const safeOdd = Number.isFinite(exactOdd) && exactOdd >= 2.0 ? exactOdd : 6.5;
      const conf = Math.round(
        Number(m.prediction?.reliabilityScore || m.prediction?.confidence || 72)
      );
      return { match: m, normalizedScore, safeOdd, conf };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => b.conf - a.conf);

  if (scored.length === 0) return null;

  const picked: typeof scored = [];
  const usedLeagues = new Set<string>();
  const usedIds = new Set<string>();

  for (const entry of scored) {
    if (picked.length >= 3) break;
    if (usedIds.has(entry.match.id) || usedLeagues.has(entry.match.league)) continue;
    picked.push(entry);
    usedIds.add(entry.match.id);
    usedLeagues.add(entry.match.league);
  }
  for (const entry of scored) {
    if (picked.length >= 3) break;
    if (usedIds.has(entry.match.id)) continue;
    picked.push(entry);
    usedIds.add(entry.match.id);
  }

  const items: CouponItem[] = picked.map((entry) => ({
    id: `item-exact-${entry.match.id}`,
    match: entry.match,
    selectedBet: `Score exact : ${entry.normalizedScore}`,
    odd: Number(entry.safeOdd.toFixed(2)),
    confidence: Math.min(89, Math.max(55, entry.conf)),
    isValidated: false,
    marketDescription: 'Football Réel · Score exact IA Poisson',
  }));

  const totalOdds = parseFloat(
    items.reduce((acc, it) => acc * Number(it.odd || 1), 1).toFixed(2)
  );
  const avgConf = Math.round(
    items.reduce((acc, it) => acc + it.confidence, 0) / items.length
  );
  const couponId = `coupon-football-reel-${targetDateISO}`;

  return {
    id: couponId,
    ticketNumber: generateUniqueTicketNumber(couponId),
    bookingCode: '',
    isShareCodeObtained: false,
    shareCodeStatus: 'GENERATED_LOCAL',
    categoryKey: 'EXACT_SCORE',
    sessionCategory: 'FOOTBALL',
    couponType: items.length === 1 ? 'SIMPLE' : 'COMBINE',
    bookmaker: '1xBet',
    title: 'FOOTBALL RÉEL · SCORES EXACTS 07H00',
    tagline: `Session 07h00 Abidjan · ${items.length} score(s) exact(s) analysé(s)`,
    confidenceTag: `Indice Confiance IA ${avgConf}%`,
    confidencePercent: avgConf,
    totalOdds,
    riskLevel: 'EQUILIBRE',
    isFree: true,
    items,
    createdTime: `07h00 Abidjan · Football Réel`,
    status: 'ACTIF',
    potentialWin10k: Math.round(10000 * totalOdds),
    marketCategory: 'Football Réel Scores Exacts',
  };
}

export function buildDailyCouponDuJour(
  liveMatches: MatchData[],
  timezone: string = 'Africa/Abidjan',
  dateISO?: string,
  sourceAvailable: boolean = true
): GeneratedCoupon | null {
  if (!sourceAvailable || !Array.isArray(liveMatches) || liveMatches.length === 0) {
    return null;
  }

  const localInfo = getLocalTimeInfo(timezone);
  const targetDateISO = dateISO || localInfo.dateISO;
  const candidates = filterRealUpcomingFootball(liveMatches, targetDateISO);
  if (candidates.length === 0) return null;

  const ranked = [...candidates].sort((a, b) => {
    const scoreA =
      Number(a.prediction?.reliabilityScore || a.prediction?.confidence || 70) +
      (a.prediction?.isAiCertified ? 5 : 0);
    const scoreB =
      Number(b.prediction?.reliabilityScore || b.prediction?.confidence || 70) +
      (b.prediction?.isAiCertified ? 5 : 0);
    return scoreB - scoreA;
  });

  const picked: MatchData[] = [];
  const usedLeagues = new Set<string>();
  const usedIds = new Set<string>();

  for (const m of ranked) {
    if (picked.length >= 3) break;
    if (usedIds.has(m.id) || usedLeagues.has(m.league)) continue;
    picked.push(m);
    usedIds.add(m.id);
    usedLeagues.add(m.league);
  }
  for (const m of ranked) {
    if (picked.length >= 3) break;
    if (usedIds.has(m.id)) continue;
    picked.push(m);
    usedIds.add(m.id);
  }

  if (picked.length === 0) return null;

  const items: CouponItem[] = picked.map((m) => {
    const selectedBet = (
      m.prediction?.safetyBet ||
      m.prediction?.safeAlternative?.bet ||
      m.prediction?.badge ||
      '1X'
    ).trim();
    const rawOdd = Number(
      m.prediction?.safetyOdd ||
        m.prediction?.safeAlternative?.odd ||
        m.prediction?.primaryBetOdd ||
        m.odds?.dc1x ||
        m.odds?.v1 ||
        1.42
    );
    const safeOdd = Number.isFinite(rawOdd) && rawOdd >= 1.12 ? rawOdd : 1.42;
    const conf = Math.round(
      Number(
        m.prediction?.safetyConfidence ||
          m.prediction?.safeAlternative?.confidence ||
          m.prediction?.reliabilityScore ||
          m.prediction?.confidence ||
          82
      )
    );
    return {
      id: `item-jour-${m.id}`,
      match: m,
      selectedBet,
      odd: Number(safeOdd.toFixed(2)),
      confidence: Math.min(95, Math.max(68, conf)),
      isValidated: false,
      marketDescription: 'Coupon du Jour 09h00 · Sélection IA fiable',
    };
  });

  const totalOdds = parseFloat(
    items.reduce((acc, it) => acc * Number(it.odd || 1), 1).toFixed(2)
  );
  const avgConf = Math.round(
    items.reduce((acc, it) => acc + it.confidence, 0) / items.length
  );
  const couponId = `coupon-du-jour-${targetDateISO}`;

  return {
    id: couponId,
    ticketNumber: generateUniqueTicketNumber(couponId),
    bookingCode: '',
    isShareCodeObtained: false,
    shareCodeStatus: 'GENERATED_LOCAL',
    categoryKey: 'SAFE',
    sessionCategory: 'FOOTBALL',
    couponType: items.length === 1 ? 'SIMPLE' : 'COMBINE',
    bookmaker: '1xBet',
    title: 'COUPON DU JOUR · 09H00',
    tagline: `Sélection IA vérifiée · ${items.length} match(s) · Cote ${totalOdds.toFixed(2)}`,
    confidenceTag: `Fiabilité IA ${avgConf}%`,
    confidencePercent: avgConf,
    totalOdds,
    riskLevel: 'PRUDENT',
    isFree: true,
    items,
    createdTime: `09h00 Abidjan · Coupon du Jour`,
    status: 'ACTIF',
    potentialWin10k: Math.round(10000 * totalOdds),
    marketCategory: 'Coupon du Jour 09h00',
  };
}

export function classifyVirtualMatchCategory(match: {
  id: string;
  league?: string;
  leagueName?: string;
  isPenalty?: boolean;
}): string {
  const idLower = (match.id || '').toLowerCase();
  if (idLower.startsWith('sega-')) return 'SEGA Virtuel';
  const leagueLower = (match.leagueName || match.league || '').toLowerCase();
  if (
    match.isPenalty ||
    leagueLower.includes('penalty') ||
    leagueLower.includes('pénalty') ||
    leagueLower.includes('tirs au but')
  ) {
    return 'FIFA Penalty';
  }
  if (
    leagueLower.includes('4x4') ||
    leagueLower.includes('4х4') ||
    leagueLower.includes('fc 24') ||
    leagueLower.includes('fc24') ||
    leagueLower.includes('fc 25') ||
    leagueLower.includes('fc 26')
  ) {
    return 'FIFA FC 24 4x4';
  }
  if (
    leagueLower.includes('angleterre') ||
    leagueLower.includes('england') ||
    leagueLower.includes('premier league')
  ) {
    return "Championnat d'Angleterre virtuel";
  }
  return 'FIFA Virtuel';
}

export function buildJeuxVirtuelsSelectionCoupon(params: {
  fifaMatches: FifaMatch[];
  segaMatches: SegaMatch[];
  fifaSourceAvailable?: boolean;
  segaSourceAvailable?: boolean;
  timezone?: string;
  dateISO?: string;
  alreadyTrackedMatchIds?: Set<string>;
}): { coupon: GeneratedCoupon; trackers: VirtualMatchTracker[] } | null {
  // Séparation stricte : jamais de mélange FIFA et SEGA dans un même coupon.
  const tz = params.timezone || 'Africa/Abidjan';
  const localInfo = getLocalTimeInfo(tz);
  const targetDateISO = params.dateISO || localInfo.dateISO;
  const tracked = params.alreadyTrackedMatchIds || new Set<string>();

  const realFifaPool =
    params.fifaSourceAvailable === true
      ? (params.fifaMatches || []).filter(
          (fm) =>
            fm &&
            fm.id &&
            !fm.id.startsWith('fifa-dyn-') &&
            (fm.status === 'UPCOMING' || fm.status === 'LIVE') &&
            !tracked.has(fm.id)
        )
      : [];

  if (realFifaPool.length > 0) {
    const fifaCoupon = buildFifaVirtualCoupon(realFifaPool, tz, undefined, true);
    if (!fifaCoupon || fifaCoupon.items.length === 0) return null;
    const nowIso = new Date().toISOString();
    const trackers: VirtualMatchTracker[] = fifaCoupon.items.map((it) => ({
      matchId: it.match.id,
      source: 'FIFA',
      categoryLabel: 'FIFA Virtuel',
      leagueName: it.match.league,
      team1: it.match.team1,
      team2: it.match.team2,
      startTime: it.match.startTime,
      startTimestamp: it.match.startTimestamp,
      dateISO: targetDateISO,
      selectedBet: it.selectedBet,
      odd: it.odd,
      confidence: it.confidence,
      couponId: fifaCoupon.id,
      ticketNumber: fifaCoupon.ticketNumber,
      publishedAt: nowIso,
      status: 'EN ATTENTE',
      resultPublished: false,
    }));
    return { coupon: fifaCoupon, trackers };
  }

  const realSegaPool = (params.segaMatches || []).filter(
    (sm) =>
      sm &&
      sm.id &&
      (params.segaSourceAvailable === true || sm.id.startsWith('sega-manual-')) &&
      (sm.status === 'UPCOMING' || sm.status === 'LIVE') &&
      !tracked.has(sm.id)
  );
  if (realSegaPool.length > 0) {
    const segaCoupon = buildSegaVirtualCoupon(realSegaPool, tz, tracked, true);
    if (!segaCoupon || segaCoupon.items.length === 0) return null;
    const nowIso = new Date().toISOString();
    const trackers: VirtualMatchTracker[] = segaCoupon.items.map((it) => ({
      matchId: it.match.id,
      source: 'SEGA',
      categoryLabel: 'SEGA Virtuel',
      leagueName: it.match.league,
      team1: it.match.team1,
      team2: it.match.team2,
      startTime: it.match.startTime,
      startTimestamp: it.match.startTimestamp,
      dateISO: targetDateISO,
      selectedBet: it.selectedBet,
      odd: it.odd,
      confidence: it.confidence,
      couponId: segaCoupon.id,
      ticketNumber: segaCoupon.ticketNumber,
      publishedAt: nowIso,
      status: 'EN ATTENTE',
      resultPublished: false,
    }));
    return { coupon: segaCoupon, trackers };
  }

  return null;
}

export function buildFifaVirtualCoupon(
  fifaMatches: FifaMatch[],
  timezone: string = 'Africa/Abidjan',
  customIdSuffix?: string,
  sourceAvailable: boolean = true
): GeneratedCoupon | null {
  if (!sourceAvailable || !Array.isArray(fifaMatches) || fifaMatches.length === 0) {
    return null;
  }

  const realMatches = fifaMatches.filter((m) => m?.id && !m.id.startsWith('fifa-dyn-'));
  const upcomingPool = realMatches.filter((m) => m.status === 'UPCOMING');
  const pool =
    upcomingPool.length > 0
      ? upcomingPool
      : realMatches.filter((m) => m.status === 'LIVE');
  if (pool.length === 0) return null;

  const sorted = [...pool].sort((a, b) => {
    const aPen = a.isPenalty ? 4 : 0;
    const bPen = b.isPenalty ? 4 : 0;
    return b.prediction.confidence + bPen - (a.prediction.confidence + aPen);
  });

  const picked: FifaMatch[] = [];
  const usedLeagues = new Set<string>();
  const usedTeams = new Set<string>();

  for (const m of sorted) {
    if (picked.length >= 3) break;
    const t1k = normalizeTeamKey(m.team1);
    const t2k = normalizeTeamKey(m.team2);
    if (usedLeagues.has(m.leagueId) || usedTeams.has(t1k) || usedTeams.has(t2k)) continue;
    picked.push(m);
    usedLeagues.add(m.leagueId);
    usedTeams.add(t1k);
    usedTeams.add(t2k);
  }
  for (const m of sorted) {
    if (picked.length >= 3) break;
    if (picked.some((p) => p.id === m.id)) continue;
    const t1k = normalizeTeamKey(m.team1);
    const t2k = normalizeTeamKey(m.team2);
    if (usedTeams.has(t1k) || usedTeams.has(t2k)) continue;
    picked.push(m);
    usedTeams.add(t1k);
    usedTeams.add(t2k);
  }

  if (picked.length === 0) return null;

  const localInfo = getLocalTimeInfo(timezone);
  const items: CouponItem[] = picked.map((fm) => {
    const md = adaptFifaToMatchData(fm, timezone);
    const cat = classifyVirtualMatchCategory({
      id: fm.id,
      leagueName: fm.leagueName,
      isPenalty: fm.isPenalty,
    });
    return {
      id: `item-${fm.id}`,
      match: md,
      selectedBet: fm.prediction.predictionTip,
      odd: Number(fm.prediction.odd || 1.45),
      confidence: Math.round(fm.prediction.confidence || 85),
      isValidated: false,
      marketDescription: `${cat} · ${fm.prediction.marketTitle}`,
    };
  });

  const totalOdds = parseFloat(
    items.reduce((acc, it) => acc * Number(it.odd || 1), 1).toFixed(2)
  );
  const avgConf = Math.round(
    items.reduce((acc, it) => acc + it.confidence, 0) / items.length
  );
  const suffix = customIdSuffix || `${localInfo.dateISO}-${localInfo.label.replace('h', '')}`;
  const couponId = `coupon-fifa-virtuel-${suffix}`;

  return {
    id: couponId,
    ticketNumber: generateUniqueTicketNumber(couponId),
    bookingCode: '',
    isShareCodeObtained: false,
    shareCodeStatus: 'GENERATED_LOCAL',
    categoryKey: 'FIFA',
    sessionCategory: 'FIFA',
    couponType: items.length === 1 ? 'SIMPLE' : 'COMBINE',
    bookmaker: '1xBet',
    title: 'FIFA E-SPORTS · SÉLECTION ISOLÉE',
    tagline: `FIFA Penalty · FC 24 4x4 · ${items.length} match(s) isolé(s)`,
    confidenceTag: `Indice Confiance IA ${avgConf}%`,
    confidencePercent: avgConf,
    totalOdds,
    riskLevel: avgConf >= 84 ? 'PRUDENT' : 'EQUILIBRE',
    isFree: true,
    items,
    createdTime: `${localInfo.label} Abidjan · FIFA e-Sports`,
    status: 'ACTIF',
    potentialWin10k: Math.round(10000 * totalOdds),
    marketCategory: 'FIFA e-Sports',
  };
}

export function buildSegaVirtualCoupon(
  segaMatches: SegaMatch[],
  timezone: string = 'Africa/Abidjan',
  alreadyPublishedMatchIds?: Set<string>,
  segaSourceAvailable: boolean = true
): GeneratedCoupon | null {
  if (!Array.isArray(segaMatches) || segaMatches.length === 0) return null;

  const active = segaMatches.filter(
    (m) =>
      (m.status === 'UPCOMING' || m.status === 'LIVE') &&
      (segaSourceAvailable || m.id.startsWith('sega-manual-'))
  );
  if (active.length === 0) return null;

  const fresh = alreadyPublishedMatchIds
    ? active.filter((m) => !alreadyPublishedMatchIds.has(m.id))
    : active;
  if (fresh.length === 0) return null;

  const sorted = [...fresh].sort(
    (a, b) => b.analysis.primaryPick.confidence - a.analysis.primaryPick.confidence
  );
  const picked = sorted.slice(0, 3);
  const localInfo = getLocalTimeInfo(timezone);

  const items: CouponItem[] = picked.map((sm) => {
    const md = adaptSegaToMatchData(sm, timezone);
    return {
      id: `item-${sm.id}`,
      match: md,
      selectedBet: sm.analysis.primaryPick.selection,
      odd: Number(sm.analysis.primaryPick.odd || 1.45),
      confidence: Math.round(sm.analysis.primaryPick.confidence || 78),
      isValidated: false,
      marketDescription: `SEGA · ${sm.analysis.primaryPick.title}`,
    };
  });

  const totalOdds = parseFloat(
    items.reduce((acc, it) => acc * Number(it.odd || 1), 1).toFixed(2)
  );
  const avgConf = Math.round(
    items.reduce((acc, it) => acc + it.confidence, 0) / items.length
  );
  const digest = computeSelectionDigest(items);
  const couponId = `coupon-sega-session-${localInfo.dateISO}-${digest.slice(0, 6)}`;

  return {
    id: couponId,
    ticketNumber: generateUniqueTicketNumber(couponId),
    bookingCode: '',
    isShareCodeObtained: false,
    shareCodeStatus: 'GENERATED_LOCAL',
    categoryKey: 'SEGA',
    sessionCategory: 'SEGA',
    couponType: items.length === 1 ? 'SIMPLE' : 'COMBINE',
    bookmaker: '22Bet / 1xBet',
    title: 'SEGA FOOTBALL · SÉLECTION ISOLÉE',
    tagline: `SEGA Soccer League · ${items.length} rencontre(s) isolée(s)`,
    confidenceTag: `Confiance Statistique ${avgConf}%`,
    confidencePercent: avgConf,
    totalOdds,
    riskLevel: avgConf >= 80 ? 'PRUDENT' : 'EQUILIBRE',
    isFree: true,
    items,
    createdTime: `${localInfo.label} Abidjan · SEGA Football`,
    status: 'ACTIF',
    potentialWin10k: Math.round(10000 * totalOdds),
    marketCategory: 'SEGA Football',
  };
}

export function listVirtualCouponsForAdmin(params: {
  fifaMatches?: FifaMatch[];
  segaMatches?: SegaMatch[];
  fifaSourceAvailable?: boolean;
  segaSourceAvailable?: boolean;
  timezone?: string;
}): GeneratedCoupon[] {
  const tz = params.timezone || readTelegramState().config.timezone || 'Africa/Abidjan';
  const result: GeneratedCoupon[] = [];
  const fifaC = buildFifaVirtualCoupon(
    params.fifaMatches || [],
    tz,
    undefined,
    params.fifaSourceAvailable === true
  );
  if (fifaC) result.push(fifaC);

  const segaC = buildSegaVirtualCoupon(
    params.segaMatches || [],
    tz,
    undefined,
    params.segaSourceAvailable !== false
  );
  if (segaC) result.push(segaC);
  return result;
}

export function listCouponsForAdminPreview(params: {
  liveMatches: MatchData[];
  fifaMatches?: FifaMatch[];
  segaMatches?: SegaMatch[];
  footballSourceAvailable?: boolean;
  fifaSourceAvailable?: boolean;
  segaSourceAvailable?: boolean;
}): GeneratedCoupon[] {
  const state = readTelegramState();
  const tz = state.config.timezone || 'Africa/Abidjan';
  const todayISO = getLocalTimeInfo(tz).dateISO;
  const result: GeneratedCoupon[] = [];

  for (const slotKey of [
    'SELECTION_DU_JOUR',
    'PRONOSTICS_FOOTBALL',
    'COUPON_DU_JOUR',
    'PRONOSTICS_SOIR',
  ] as TelegramScheduleSlotKey[]) {
    const picked = pickCouponForScheduleSlot(slotKey, {
      liveMatches: params.liveMatches,
      fifaMatches: params.fifaMatches,
      segaMatches: params.segaMatches,
      footballSourceAvailable: params.footballSourceAvailable,
      fifaSourceAvailable: params.fifaSourceAvailable,
      segaSourceAvailable: params.segaSourceAvailable,
      timezone: tz,
      dateISO: todayISO,
      bypassAdminFilterForPreview: false,
    });
    if (picked.coupon && !result.some((c) => c.id === picked.coupon!.id)) {
      result.push(picked.coupon);
    }
  }

  const exactCoupon = buildFootballRealExactScoreCoupon(
    params.liveMatches,
    tz,
    todayISO,
    params.footballSourceAvailable !== false
  );
  if (exactCoupon && !result.some((c) => c.id === exactCoupon.id)) {
    result.push(exactCoupon);
  }

  const couponDuJour = buildDailyCouponDuJour(
    params.liveMatches,
    tz,
    todayISO,
    params.footballSourceAvailable !== false
  );
  if (couponDuJour && !result.some((c) => c.id === couponDuJour.id)) {
    result.push(couponDuJour);
  }

  const fifaOnly = buildFifaVirtualCoupon(
    params.fifaMatches || [],
    tz,
    undefined,
    params.fifaSourceAvailable === true
  );
  if (fifaOnly && !result.some((c) => c.id === fifaOnly.id)) {
    result.push(fifaOnly);
  }

  const segaOnly = buildSegaVirtualCoupon(
    params.segaMatches || [],
    tz,
    undefined,
    params.segaSourceAvailable !== false
  );
  if (segaOnly && !result.some((c) => c.id === segaOnly.id)) {
    result.push(segaOnly);
  }

  const realFootballCoupons = getMergedOneXBetCoupons(params.liveMatches).filter(
    (c) => !hasMixedCategoriesInCoupon(c) && detectCouponCategory(c) === 'FOOTBALL'
  );
  const seen = new Set(result.map((c) => c.id));
  for (const c of realFootballCoupons) {
    if (!seen.has(c.id) && c.items.length > 0) {
      result.push(c);
      seen.add(c.id);
    }
  }
  return result;
}

export function findSnapshotCouponById(couponId: string): GeneratedCoupon | undefined {
  if (!couponId) return undefined;
  const state = readTelegramState();
  return state.snapshots.find((s) => s.coupon.id === couponId)?.coupon;
}

function buildValidationBannerText(
  category: 'FOOTBALL' | 'FIFA' | 'SEGA',
  mode: 'COUPON' | 'RESULT',
  summaryStatus: TelegramMatchOutcome,
  slotObj?: TelegramScheduleSlot,
  coupon?: GeneratedCoupon
): string | undefined {
  const idLower = (coupon?.id || '').toLowerCase();
  const sk = slotObj?.slotKey;

  if (mode === 'COUPON') {
    if (sk === 'SELECTION_DU_JOUR' || idLower.includes('selection-du-jour')) {
      return '07H00 · SÉLECTION DU JOUR';
    }
    if (sk === 'PRONOSTICS_FOOTBALL' || sk === 'FOOTBALL_REEL' || idLower.includes('pronostics-football')) {
      return '09H00 · PRONOSTICS FOOTBALL RÉEL';
    }
    if (sk === 'COUPON_DU_JOUR' || idLower.includes('coupon-du-jour')) {
      return '12H00 · COUPON DU JOUR';
    }
    if (sk === 'PRONOSTICS_SOIR' || idLower.includes('pronostics-soir')) {
      return '17H00 · PRONOSTICS DU SOIR';
    }
    if (category === 'SEGA' || sk === 'SEGA') {
      return 'SEGA FOOTBALL · SÉLECTION ISOLÉE';
    }
    if (category === 'FIFA' || sk === 'JEUX_VIRTUELS') {
      return 'FIFA E-SPORTS · SÉLECTION ISOLÉE';
    }
    return formatSlotBannerText(slotObj) || 'FOOTBALL RÉEL · SÉLECTION OFFICIELLE';
  }

  const outcomeWord =
    summaryStatus === 'VALIDÉ'
      ? 'GAGNÉ'
      : summaryStatus === 'PERDU'
      ? 'PERDU'
      : summaryStatus === 'ANNULÉ'
      ? 'ANNULÉ'
      : 'EN ATTENTE';

  const catTag =
    category === 'SEGA' ? 'SEGA FOOTBALL' : category === 'FIFA' ? 'FIFA E-SPORTS' : 'FOOTBALL RÉEL';
  return `RÉSULTATS & BILAN · ${catTag} · ${outcomeWord}`;
}

function isMatchFutureOrStale(
  match: MatchData,
  snapDateISO: string,
  todayISO: string,
  nowSec: number
): boolean {
  if (match.startDate && match.startDate > todayISO) {
    return true;
  }
  if (match.startTimestamp && nowSec - match.startTimestamp > 4 * 3600) {
    return true;
  }
  if (snapDateISO < todayISO && match.startDate && match.startDate < todayISO) {
    return true;
  }
  return false;
}

function isCouponReadyForResultPublication(
  evalRes: {
    evaluatedItems: EvaluatedCouponItem[];
    summaryStatus: TelegramMatchOutcome;
    allTerminal: boolean;
  },
  snapDateISO: string,
  todayISO: string,
  nowSec: number,
  requireAllFinished: boolean = true
): { ready: boolean; markComplete: boolean } {
  if (evalRes.allTerminal) {
    return { ready: true, markComplete: true };
  }
  if (!requireAllFinished && evalRes.summaryStatus === 'PERDU') {
    const nonTerminal = evalRes.evaluatedItems.filter(
      (e) => e.status !== 'VALIDÉ' && e.status !== 'PERDU' && e.status !== 'ANNULÉ'
    );
    if (
      nonTerminal.length === 0 ||
      nonTerminal.every((e) => isMatchFutureOrStale(e.item.match, snapDateISO, todayISO, nowSec))
    ) {
      return { ready: true, markComplete: true };
    }
  }
  return { ready: false, markComplete: false };
}

function shiftDateIsoDays(dateISO: string, deltaDays: number): string {
  const parts = dateISO.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateISO;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + deltaDays));
  return dt.toISOString().split('T')[0];
}

async function resolveRealMatchIdsOnDemand(
  matchList: Array<{ id: string; startTimestamp?: number; team1: string; team2: string; startTime: string; startDate: string; status: MatchData['status']; league: string; leagueCategory: string; isVerified: boolean; prediction: MatchData['prediction'] }>,
  dateISO: string,
  timezone: string,
  includeExternalFootball: boolean = true
): Promise<MatchData[]> {
  const resolved: MatchData[] = [];
  const resolvedIds = new Set<string>();
  const nowSec = Math.floor(Date.now() / 1000);
  const todayISO = getLocalTimeInfo(timezone).dateISO;

  for (const m of matchList) {
    if (!m?.id || resolvedIds.has(m.id)) continue;

    if (m.id.startsWith('fifa-real-') && (!m.startTimestamp || nowSec >= m.startTimestamp + 420)) {
      const rawGameId = m.id.slice('fifa-real-'.length);
      if (/^\d+$/.test(rawGameId)) {
        const endpoints = [
          `https://22bet.com/LiveFeed/GetGameZip?id=${rawGameId}&lng=fr`,
          `https://22bet.com/LineFeed/GetGameZip?id=${rawGameId}&lng=fr`,
        ];
        for (const url of endpoints) {
          try {
            const res = await fetch(url, {
              signal: AbortSignal.timeout(2500),
              headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
            });
            if (!res.ok) continue;
            const json = (await res.json().catch(() => null)) as any;
            const sc = json?.Value?.SC;
            const infoStr = String(sc?.I || '').toLowerCase();
            const fsScore = sc?.FS;
            const cancelled = infoStr.includes('annul') || infoStr.includes('cancel');
            const finished =
              cancelled ||
              infoStr.includes('termin') ||
              infoStr.includes('finish') ||
              sc?.CP === 3;
            if (
              finished &&
              (cancelled || (fsScore && (typeof fsScore.S1 === 'number' || typeof fsScore.S2 === 'number')))
            ) {
              resolved.push({
                ...(m as MatchData),
                status: 'FINISHED',
                rawStatus: cancelled ? 'CANCELLED' : undefined,
                isFinished: true,
                isLive: false,
                score: {
                  t1: Number(fsScore?.S1 ?? 0),
                  t2: Number(fsScore?.S2 ?? 0),
                  period: cancelled ? 'Annulé' : 'Terminé',
                },
              });
              resolvedIds.add(m.id);
              break;
            }
          } catch {
            // non bloquant
          }
        }
      }
    } else if (m.id.startsWith('sega-') && !m.id.startsWith('sega-manual-')) {
      try {
        const detail = await fetchRealSegaMatchLiveDetail(m.id);
        if (detail && (detail.status === 'FINISHED' || detail.score)) {
          resolved.push(adaptSegaToMatchData(detail, timezone));
          resolvedIds.add(m.id);
        }
      } catch {
        // non bloquant
      }
    } else if (
      includeExternalFootball &&
      m.id.startsWith('fd-') &&
      (dateISO < todayISO ||
        (m.startDate && m.startDate < todayISO) ||
        (m.startTimestamp && nowSec >= m.startTimestamp + 7500))
    ) {
      try {
        const fdMatch = await fetchOfficialFootballMatchById(m.id);
        if (fdMatch) {
          resolved.push(fdMatch);
          resolvedIds.add(m.id);
        }
      } catch {
        // non bloquant
      }
    }
  }

  return resolved;
}

async function resolvePendingVirtualMatches(
  pendingSnapshots: StoredCouponSnapshot[],
  timezone: string,
  includeExternalFootball: boolean = true
): Promise<MatchData[]> {
  const allResults: MatchData[] = [];
  const seen = new Set<string>();
  for (const snap of pendingSnapshots) {
    const batch = await resolveRealMatchIdsOnDemand(
      snap.coupon.items.map((it) => it.match),
      snap.dateISO,
      timezone,
      includeExternalFootball
    );
    for (const m of batch) {
      if (!seen.has(m.id)) {
        seen.add(m.id);
        allResults.push(m);
      }
    }
  }
  return allResults;
}

async function gatherSessionOfficialMatches(
  session: PredictionSessionCategory,
  liveMatches: MatchData[],
  options?: {
    fifaMatches?: FifaMatch[];
    segaMatches?: SegaMatch[];
    segaHistory?: SegaHistoryEntry[];
    pendingSnapshots?: StoredCouponSnapshot[];
    includeExternalFootballFinished?: boolean;
    includeVirtualSegaInFifa?: boolean;
    timezone?: string;
  }
): Promise<MatchData[]> {
  const tz = options?.timezone || 'Africa/Abidjan';
  const todayISO = getLocalTimeInfo(tz).dateISO;
  const sessionSnapshots = (options?.pendingSnapshots || []).filter(
    (s) => detectCouponCategory(s.coupon) === session
  );

  // Séparation stricte : jamais de mélange FIFA / SEGA / FOOTBALL RÉEL
  if (session === 'FIFA') {
    const fifaList = (options?.fifaMatches || []).filter((m) => !m.id.startsWith('fifa-dyn-'));
    const fifaHistoryList =
      fifaList.length > 0
        ? recordFinishedFifaMatches(fifaList).filter((m) => !m.id.startsWith('fifa-dyn-'))
        : readFifaHistory().filter((m) => !m.id.startsWith('fifa-dyn-'));
    const fifaAdapted: MatchData[] = [...fifaList, ...fifaHistoryList].map((fm) =>
      adaptFifaToMatchData(fm, tz)
    );

    const extraFifaResolved = sessionSnapshots.length
      ? await resolvePendingVirtualMatches(sessionSnapshots, tz, false)
      : [];
    return [...fifaAdapted, ...extraFifaResolved].filter((m) =>
      isMatchBelongingToSession(m.id, 'FIFA')
    );
  }

  if (session === 'SEGA') {
    const segaLiveAdapted: MatchData[] = (options?.segaMatches || []).map((sm) =>
      adaptSegaToMatchData(sm, tz)
    );
    const manualSegaAdapted: MatchData[] = readManualSegaMatches().map((sm) =>
      adaptSegaToMatchData(sm, tz)
    );
    const segaHistList = options?.segaHistory || readSegaHistory();
    const segaHistAdapted: MatchData[] = segaHistList.map(adaptSegaHistoryToMatchData);
    const extraSegaResolved = sessionSnapshots.length
      ? await resolvePendingVirtualMatches(sessionSnapshots, tz, false)
      : [];
    return [...segaLiveAdapted, ...manualSegaAdapted, ...segaHistAdapted, ...extraSegaResolved].filter(
      (m) => isMatchBelongingToSession(m.id, 'SEGA')
    );
  }

  // Session FOOTBALL RÉEL strictement isolée
  const footballLive = liveMatches.filter((m) => isMatchBelongingToSession(m.id, 'FOOTBALL'));
  const finishedLocal = getFinishedMatchesToday().filter((m) =>
    isMatchBelongingToSession(m.id, 'FOOTBALL')
  );
  let officialFinished: MatchData[] = [];

  if (options?.includeExternalFootballFinished !== false) {
    try {
      const res = await fetchRealOfficialFinishedMatches();
      if (Array.isArray(res)) {
        officialFinished = res.filter((m) => isMatchBelongingToSession(m.id, 'FOOTBALL'));
      }
    } catch {
      // non bloquant
    }

    if (sessionSnapshots.length > 0) {
      let earliestDate = todayISO;
      const minAllowedDate = shiftDateIsoDays(todayISO, -5);
      for (const snap of sessionSnapshots) {
        if (snap.dateISO && snap.dateISO < earliestDate) {
          earliestDate = snap.dateISO;
        }
        for (const it of snap.coupon.items) {
          if (it.match.startDate && it.match.startDate < earliestDate) {
            earliestDate = it.match.startDate;
          }
        }
      }
      if (earliestDate < minAllowedDate) earliestDate = minAllowedDate;
      if (earliestDate < todayISO) {
        try {
          const pastFinished = await fetchOfficialFinishedMatchesForDateRange(earliestDate, todayISO);
          if (Array.isArray(pastFinished) && pastFinished.length > 0) {
            officialFinished = [
              ...officialFinished,
              ...pastFinished.filter((m) => isMatchBelongingToSession(m.id, 'FOOTBALL')),
            ];
          }
        } catch {
          // non bloquant
        }
      }
    }
  }

  const extraFootballResolved = sessionSnapshots.length
    ? await resolvePendingVirtualMatches(
        sessionSnapshots,
        tz,
        options?.includeExternalFootballFinished !== false
      )
    : [];

  return [...footballLive, ...officialFinished, ...finishedLocal, ...extraFootballResolved].filter(
    (m) => isMatchBelongingToSession(m.id, 'FOOTBALL')
  );
}

async function reportMissingSessionData(params: {
  slotKey: TelegramScheduleSlotKey;
  sessionCategory: PredictionSessionCategory;
  dateISO: string;
  reason: string;
  notifyTelegram?: boolean;
}): Promise<void> {
  // Règle DENJXZ12 BET : Si aucune information fiable n'est disponible, NE PAS PUBLIER sur Telegram.
  // Journalisation interne uniquement (aucun message d'alerte répétitif sur le canal public).
  const state = readTelegramState();
  const dedupKey = `LOG_MISSING:${params.slotKey}:${params.dateISO}`;
  if (!state.publishedKeys.includes(dedupKey)) {
    state.publishedKeys.push(dedupKey);
    appendSessionLog(state, {
      session: params.slotKey,
      level: 'warning',
      message: `${params.slotKey} : ${params.reason}`,
    });
    writeTelegramState(state);
  }
}

interface AdminCandidateEntry {
  match: MatchData;
  category: PredictionSessionCategory;
  adminEntry?: TelegramAdminSelectedMatch;
}

function gatherEligibleAdminCandidates(params: {
  state: TelegramPersistedState;
  liveMatches: MatchData[];
  fifaMatches?: FifaMatch[];
  segaMatches?: SegaMatch[];
  footballSourceAvailable?: boolean;
  fifaSourceAvailable?: boolean;
  segaSourceAvailable?: boolean;
  timezone: string;
  onlyCategory?: PredictionSessionCategory;
  preferredSlot?: TelegramScheduleSlotKey;
  bypassAdminFilterForPreview?: boolean;
}): AdminCandidateEntry[] {
  const { state, timezone } = params;
  const publishedIds = getPublishedMatchIdsSet(state);
  const adminList = state.adminSelectedMatches || [];
  const adminMap = new Map(adminList.map((a) => [a.matchId, a]));

  const footballPool: MatchData[] =
    params.footballSourceAvailable !== false
      ? (params.liveMatches || []).filter(
          (m) =>
            m &&
            m.id &&
            isMatchBelongingToSession(m.id, 'FOOTBALL') &&
            m.status === 'UPCOMING' &&
            !m.isFinished &&
            !isCancelledStatus((m as any).rawStatus) &&
            Boolean(m.team1?.trim() && m.team2?.trim())
        )
      : [];

  const fifaPool: MatchData[] =
    params.fifaSourceAvailable === true
      ? (params.fifaMatches || [])
          .filter(
            (fm) =>
              fm &&
              fm.id &&
              !fm.id.startsWith('fifa-dyn-') &&
              (fm.status === 'UPCOMING' || fm.status === 'LIVE')
          )
          .map((fm) => adaptFifaToMatchData(fm, timezone))
      : [];

  const segaPool: MatchData[] = (params.segaMatches || [])
    .filter(
      (sm) =>
        sm &&
        sm.id &&
        (sm.status === 'UPCOMING' || sm.status === 'LIVE') &&
        (params.segaSourceAvailable !== false || sm.id.startsWith('sega-manual-'))
    )
    .map((sm) => adaptSegaToMatchData(sm, timezone));

  const combined = [...footballPool, ...fifaPool, ...segaPool];
  const entries: AdminCandidateEntry[] = [];

  for (const m of combined) {
    const cat = detectMatchCategory(m.id);
    if (params.onlyCategory && cat !== params.onlyCategory) continue;
    if (!params.bypassAdminFilterForPreview && publishedIds.has(m.id)) continue;

    const adminEntry = adminMap.get(m.id);
    if (!params.bypassAdminFilterForPreview && !adminEntry) continue;

    if (adminEntry && params.preferredSlot && adminEntry.slotPreference && adminEntry.slotPreference !== 'AUTO') {
      // Autoriser si le créneau correspond explicitement, ou pour les anciens créneaux
      if (adminEntry.slotPreference !== params.preferredSlot) {
        continue;
      }
    }

    entries.push({ match: m, category: cat, adminEntry });
  }

  // Trier : correspondance exacte du créneau -> soirée (>=16h30) pour PRONOSTICS_SOIR -> confiance IA
  return entries.sort((a, b) => {
    const aExactSlot = a.adminEntry?.slotPreference === params.preferredSlot ? 10 : 0;
    const bExactSlot = b.adminEntry?.slotPreference === params.preferredSlot ? 10 : 0;
    const aEvening = params.preferredSlot === 'PRONOSTICS_SOIR' && (a.match.startTime || '') >= '16:30' ? 8 : 0;
    const bEvening = params.preferredSlot === 'PRONOSTICS_SOIR' && (b.match.startTime || '') >= '16:30' ? 8 : 0;
    const aConf = Number(a.match.prediction?.reliabilityScore || a.match.prediction?.confidence || 74);
    const bConf = Number(b.match.prediction?.reliabilityScore || b.match.prediction?.confidence || 74);
    return bExactSlot + bEvening + bConf - (aExactSlot + aEvening + aConf);
  });
}

function buildIsolatedCouponFromEntries(params: {
  slotKey: TelegramScheduleSlotKey;
  category: PredictionSessionCategory;
  entries: AdminCandidateEntry[];
  dateISO: string;
  timezone: string;
  preferSafeMarket?: boolean;
}): GeneratedCoupon | null {
  if (!params.entries.length) return null;

  const picked: AdminCandidateEntry[] = [];
  const usedLeagues = new Set<string>();
  const usedIds = new Set<string>();

  for (const e of params.entries) {
    if (picked.length >= 3) break;
    if (usedIds.has(e.match.id) || usedLeagues.has(e.match.league)) continue;
    picked.push(e);
    usedIds.add(e.match.id);
    usedLeagues.add(e.match.league);
  }
  for (const e of params.entries) {
    if (picked.length >= 3) break;
    if (usedIds.has(e.match.id)) continue;
    picked.push(e);
    usedIds.add(e.match.id);
  }

  if (picked.length === 0) return null;

  const items: CouponItem[] = picked
    .map((entry) => {
      const m = entry.match;
      const customBet = entry.adminEntry?.selectedBet;
      const selectedBet = (
        customBet ||
        (params.preferSafeMarket
          ? m.prediction?.safetyBet || m.prediction?.safeAlternative?.bet || m.prediction?.badge
          : m.prediction?.badge || m.prediction?.safetyBet) ||
        '1X'
      ).trim();
      const rawOdd = Number(
        params.preferSafeMarket
          ? m.prediction?.safetyOdd ||
              m.prediction?.safeAlternative?.odd ||
              m.prediction?.primaryBetOdd ||
              m.odds?.dc1x ||
              m.odds?.v1 ||
              1.42
          : m.prediction?.primaryBetOdd ||
              m.prediction?.safetyOdd ||
              m.odds?.v1 ||
              m.odds?.dc1x ||
              1.52
      );
      const safeOdd = Number.isFinite(rawOdd) && rawOdd >= 1.05 ? rawOdd : 1.42;
      const conf = Math.round(
        Number(
          params.preferSafeMarket
            ? m.prediction?.safetyConfidence || m.prediction?.reliabilityScore || m.prediction?.confidence || 82
            : m.prediction?.reliabilityScore || m.prediction?.confidence || 78
        )
      );
      return {
        id: `item-${params.slotKey.toLowerCase()}-${m.id}`,
        match: m,
        selectedBet,
        odd: Number(safeOdd.toFixed(2)),
        confidence: Math.min(95, Math.max(60, conf)),
        isValidated: false,
        marketDescription:
          params.category === 'FIFA'
            ? 'FIFA e-Sports · Sélection Admin'
            : params.category === 'SEGA'
            ? 'SEGA Football · Sélection Admin'
            : 'Football Réel · Sélection Admin',
      };
    })
    .filter((it) => it.selectedBet.length > 0 && Number.isFinite(it.odd) && it.odd >= 1.01);

  if (items.length === 0) return null;

  const totalOdds = parseFloat(items.reduce((acc, it) => acc * Number(it.odd || 1), 1).toFixed(2));
  const avgConf = Math.round(items.reduce((acc, it) => acc + it.confidence, 0) / items.length);
  const digest = computeSelectionDigest(items);
  const slotSlug = params.slotKey.toLowerCase().replace(/_/g, '-');
  const couponId = `coupon-${slotSlug}-${params.category.toLowerCase()}-${params.dateISO}-${digest.slice(0, 6)}`;

  const slotTitleMap: Record<string, string> = {
    SELECTION_DU_JOUR: 'SÉLECTION DU JOUR · 07H00',
    PRONOSTICS_FOOTBALL: 'PRONOSTICS FOOTBALL RÉEL · 09H00',
    COUPON_DU_JOUR: 'COUPON DU JOUR · 12H00',
    PRONOSTICS_SOIR: 'PRONOSTICS DU SOIR · 17H00',
    FOOTBALL_REEL: 'PRONOSTICS FOOTBALL RÉEL · 09H00',
    SEGA: 'SEGA FOOTBALL · SÉLECTION ISOLÉE',
    JEUX_VIRTUELS: 'FIFA E-SPORTS · SÉLECTION ISOLÉE',
  };

  const catTag =
    params.category === 'FIFA'
      ? 'FIFA e-Sports'
      : params.category === 'SEGA'
      ? 'SEGA Football'
      : 'Football Réel';

  return {
    id: couponId,
    ticketNumber: generateUniqueTicketNumber(couponId),
    bookingCode: '',
    isShareCodeObtained: false,
    shareCodeStatus: 'GENERATED_LOCAL',
    categoryKey:
      params.category === 'FIFA'
        ? 'FIFA'
        : params.category === 'SEGA'
        ? 'SEGA'
        : params.preferSafeMarket
        ? 'SAFE'
        : 'EQUILIBRE',
    sessionCategory: params.category,
    couponType: items.length === 1 ? 'SIMPLE' : 'COMBINE',
    bookmaker: '1xBet',
    title: slotTitleMap[params.slotKey] || `${catTag.toUpperCase()} · DENJXZ12 BET`,
    tagline: `${catTag} · ${items.length} match(s) sélectionné(s) par l'administrateur · Cote ${totalOdds.toFixed(2)}`,
    confidenceTag: `Fiabilité IA ${avgConf}%`,
    confidencePercent: avgConf,
    totalOdds,
    riskLevel: avgConf >= 82 ? 'PRUDENT' : 'EQUILIBRE',
    isFree: true,
    items,
    createdTime: `${getLocalTimeInfo(params.timezone).label} Abidjan · ${catTag}`,
    status: 'ACTIF',
    potentialWin10k: Math.round(10000 * totalOdds),
    marketCategory: catTag,
  };
}

function pickCouponForScheduleSlot(
  slotKey: TelegramScheduleSlotKey,
  params: {
    liveMatches: MatchData[];
    fifaMatches?: FifaMatch[];
    segaMatches?: SegaMatch[];
    footballSourceAvailable?: boolean;
    fifaSourceAvailable?: boolean;
    segaSourceAvailable?: boolean;
    timezone: string;
    dateISO: string;
    trackedVirtualIds?: Set<string>;
    bypassAdminFilterForPreview?: boolean;
  }
): { coupon?: GeneratedCoupon; virtualTrackers?: VirtualMatchTracker[]; missingReason?: string } {
  const state = readTelegramState();
  if (!params.bypassAdminFilterForPreview && (state.adminSelectedMatches || []).length === 0) {
    return {
      missingReason:
        "Aucun match sélectionné par l'administrateur : sélectionnez des matchs approuvés avant toute publication.",
    };
  }

  // Créneau 09h00 ou legacy FOOTBALL_REEL : strictement FOOTBALL RÉEL
  if (slotKey === 'PRONOSTICS_FOOTBALL' || slotKey === 'FOOTBALL_REEL') {
    if (params.footballSourceAvailable === false) {
      return {
        missingReason: 'Flux officiel Football Réel temporairement indisponible.',
      };
    }
    const entries = gatherEligibleAdminCandidates({
      state,
      liveMatches: params.liveMatches,
      footballSourceAvailable: true,
      timezone: params.timezone,
      onlyCategory: 'FOOTBALL',
      preferredSlot: slotKey === 'FOOTBALL_REEL' ? 'PRONOSTICS_FOOTBALL' : slotKey,
      bypassAdminFilterForPreview: params.bypassAdminFilterForPreview,
    });
    const coupon = buildIsolatedCouponFromEntries({
      slotKey,
      category: 'FOOTBALL',
      entries,
      dateISO: params.dateISO,
      timezone: params.timezone,
      preferSafeMarket: false,
    });
    if (!coupon) {
      return {
        missingReason:
          "Aucun match Football Réel sélectionné par l'administrateur (non encore publié) disponible pour ce créneau.",
      };
    }
    return { coupon };
  }

  if (slotKey === 'SEGA') {
    const entries = gatherEligibleAdminCandidates({
      state,
      liveMatches: params.liveMatches,
      segaMatches: params.segaMatches,
      segaSourceAvailable: params.segaSourceAvailable,
      timezone: params.timezone,
      onlyCategory: 'SEGA',
      bypassAdminFilterForPreview: params.bypassAdminFilterForPreview,
    });
    const coupon = buildIsolatedCouponFromEntries({
      slotKey: 'SEGA',
      category: 'SEGA',
      entries,
      dateISO: params.dateISO,
      timezone: params.timezone,
      preferSafeMarket: true,
    });
    if (!coupon) {
      return {
        missingReason: "Aucune rencontre SEGA sélectionnée par l'administrateur disponible.",
      };
    }
    return { coupon };
  }

  if (slotKey === 'JEUX_VIRTUELS') {
    const entries = gatherEligibleAdminCandidates({
      state,
      liveMatches: params.liveMatches,
      fifaMatches: params.fifaMatches,
      fifaSourceAvailable: params.fifaSourceAvailable,
      timezone: params.timezone,
      onlyCategory: 'FIFA',
      bypassAdminFilterForPreview: params.bypassAdminFilterForPreview,
    });
    const coupon = buildIsolatedCouponFromEntries({
      slotKey: 'JEUX_VIRTUELS',
      category: 'FIFA',
      entries,
      dateISO: params.dateISO,
      timezone: params.timezone,
      preferSafeMarket: true,
    });
    if (!coupon) {
      return {
        missingReason: "Aucune rencontre FIFA sélectionnée par l'administrateur disponible.",
      };
    }
    return { coupon };
  }

  // Créneaux officiels 07h00 (SELECTION_DU_JOUR), 12h00 (COUPON_DU_JOUR), 17h00 (PRONOSTICS_SOIR)
  // Choisit UNE seule catégorie (priorité FOOTBALL -> FIFA -> SEGA) sans jamais les mélanger
  for (const category of ['FOOTBALL', 'FIFA', 'SEGA'] as PredictionSessionCategory[]) {
    const entries = gatherEligibleAdminCandidates({
      state,
      liveMatches: params.liveMatches,
      fifaMatches: params.fifaMatches,
      segaMatches: params.segaMatches,
      footballSourceAvailable: params.footballSourceAvailable,
      fifaSourceAvailable: params.fifaSourceAvailable,
      segaSourceAvailable: params.segaSourceAvailable,
      timezone: params.timezone,
      onlyCategory: category,
      preferredSlot: slotKey,
      bypassAdminFilterForPreview: params.bypassAdminFilterForPreview,
    });
    if (entries.length === 0) continue;
    const coupon = buildIsolatedCouponFromEntries({
      slotKey,
      category,
      entries,
      dateISO: params.dateISO,
      timezone: params.timezone,
      preferSafeMarket: slotKey === 'COUPON_DU_JOUR',
    });
    if (coupon) {
      return { coupon };
    }
  }

  return {
    missingReason: `Aucun match éligible sélectionné par l'administrateur (et non encore publié) pour « ${slotKey} ».`,
  };
}

export async function generateTelegramPosterPreview(params: {
  couponId?: string;
  mode: 'COUPON' | 'RESULT';
  slotKey?: TelegramScheduleSlotKey;
  forceOutcome?: 'VALIDÉ' | 'PERDU';
  liveMatches: MatchData[];
  fifaMatches?: FifaMatch[];
  segaMatches?: SegaMatch[];
  segaHistory?: SegaHistoryEntry[];
  footballSourceAvailable?: boolean;
  fifaSourceAvailable?: boolean;
  segaSourceAvailable?: boolean;
}): Promise<{ pngBuffer: Buffer; coupon: GeneratedCoupon; summaryStatus: TelegramMatchOutcome } | null> {
  const state = readTelegramState();
  const coupons = listCouponsForAdminPreview({
    liveMatches: params.liveMatches,
    fifaMatches: params.fifaMatches,
    segaMatches: params.segaMatches,
    footballSourceAvailable: params.footballSourceAvailable,
    fifaSourceAvailable: params.fifaSourceAvailable,
    segaSourceAvailable: params.segaSourceAvailable,
  });

  const slotObj = params.slotKey
    ? state.config.schedule.find((s) => s.slotKey === params.slotKey)
    : undefined;

  let target =
    (params.couponId && coupons.find((c) => c.id === params.couponId)) ||
    (params.couponId && state.snapshots.find((s) => s.coupon.id === params.couponId)?.coupon) ||
    undefined;

  if (!target && params.slotKey) {
    if (params.slotKey === 'RESULTATS_BILAN') {
      target = state.snapshots.find((s) => !s.resultPublished)?.coupon || state.snapshots[0]?.coupon;
    } else {
      const slotPick = pickCouponForScheduleSlot(params.slotKey, {
        liveMatches: params.liveMatches,
        fifaMatches: params.fifaMatches,
        segaMatches: params.segaMatches,
        footballSourceAvailable: params.footballSourceAvailable,
        fifaSourceAvailable: params.fifaSourceAvailable,
        segaSourceAvailable: params.segaSourceAvailable,
        timezone: state.config.timezone,
        dateISO: getLocalTimeInfo(state.config.timezone).dateISO,
        bypassAdminFilterForPreview: true,
      });
      target = slotPick.coupon;
    }
  }

  if (!target) {
    target = coupons.find((c) => c.items.length > 0) || state.snapshots[0]?.coupon;
  }

  if (!target) return null;

  const targetCategory = detectCouponCategory(target);
  const isolatedTarget = attachMatchingOneXBetAndroidCodeToCoupon(
    sanitizeCouponForSession(target, targetCategory),
    targetCategory
  );
  if (isolatedTarget.items.length === 0) return null;

  const allMatches = await gatherSessionOfficialMatches(targetCategory, params.liveMatches, {
    fifaMatches: params.fifaMatches,
    segaMatches: params.segaMatches,
    segaHistory: params.segaHistory,
    timezone: state.config.timezone,
  });

  const evalRes = evaluateCouponForTelegram(isolatedTarget, allMatches);
  let previewItems = evalRes.evaluatedItems;
  let previewSummaryStatus = evalRes.summaryStatus;

  if (params.mode === 'RESULT' && (params.forceOutcome === 'VALIDÉ' || params.forceOutcome === 'PERDU')) {
    if (params.forceOutcome === 'VALIDÉ') {
      previewItems = evalRes.evaluatedItems.map((it) => ({
        ...it,
        status: 'VALIDÉ',
        statusLabel: 'VALIDÉ ✅',
        scoreLabel: it.scoreLabel || '2 - 0',
      }));
      previewSummaryStatus = 'VALIDÉ';
    } else {
      previewItems = evalRes.evaluatedItems.map((it, idx) => {
        const makeLost = evalRes.evaluatedItems.length === 1 || idx === evalRes.evaluatedItems.length - 1;
        return {
          ...it,
          status: makeLost ? 'PERDU' : 'VALIDÉ',
          statusLabel: makeLost ? 'PERDU ❌' : 'VALIDÉ ✅',
          scoreLabel: it.scoreLabel || (makeLost ? '0 - 2' : '2 - 1'),
        };
      });
      previewSummaryStatus = 'PERDU';
    }
  }

  const { chatId } = getEffectiveTelegramChatId(
    state.config.chatId,
    state.config.useConfigChatIdOverride,
    state.botUsername
  );
  const ticketNumber =
    target.ticketNumber || generateUniqueTicketNumber(target.id);

  const cat = detectCouponCategory(evalRes.enrichedCoupon);
  const defaultBanner = buildValidationBannerText(
    cat,
    params.mode,
    previewSummaryStatus,
    slotObj,
    evalRes.enrichedCoupon
  );

  const { pngBuffer } = await generateTelegramPosterPng({
    coupon: evalRes.enrichedCoupon,
    mode: params.mode,
    evaluatedItems: previewItems,
    summaryStatus: previewSummaryStatus,
    channelUrl: getChannelDisplayUrl(chatId),
    ticketNumber,
    slotBannerText: defaultBanner,
  });

  return {
    pngBuffer,
    coupon: evalRes.enrichedCoupon,
    summaryStatus: previewSummaryStatus,
  };
}

export async function publishCouponToTelegram(params: {
  coupon: GeneratedCoupon;
  mode: 'COUPON' | 'RESULT';
  liveMatches: MatchData[];
  fifaMatches?: FifaMatch[];
  segaMatches?: SegaMatch[];
  segaHistory?: SegaHistoryEntry[];
  force?: boolean;
  slotKey?: TelegramScheduleSlotKey;
  slotBannerText?: string;
  markSnapshotComplete?: boolean;
  virtualTrackers?: VirtualMatchTracker[];
}): Promise<{
  success: boolean;
  skippedDuplicate?: boolean;
  error?: string;
  record?: TelegramPublicationRecord;
}> {
  return runWithTelegramPublishMutex(async () => {
    let state = readTelegramState();
    const token = getTelegramBotToken();

    if (!params?.coupon) {
      return { success: false, error: 'Coupon invalide ou absent.' };
    }

    if (hasMixedCategoriesInCoupon(params.coupon)) {
      const err =
        'Publication refusée : mélange de catégories interdit (Football réel, FIFA et SEGA doivent rester strictement séparés).';
      appendSessionLog(state, { session: params.slotKey || 'SYSTEM', level: 'error', message: err });
      writeTelegramState(state);
      return { success: false, error: err };
    }

    const category = detectCouponCategory(params.coupon);
    const isolatedCoupon = attachMatchingOneXBetAndroidCodeToCoupon(
      sanitizeCouponForSession(params.coupon, category),
      category
    );

    const recordSessionFailure = (errMsg: string) => {
      const fresh = readTelegramState();
      fresh.lastError = errMsg;
      fresh.sessionErrors = { ...(fresh.sessionErrors || {}), [category]: errMsg };
      appendSessionLog(fresh, { session: params.slotKey || category, level: 'error', message: errMsg });
      writeTelegramState(fresh);
    };

    if (!token) {
      const err =
        'Publication impossible : TELEGRAM_BOT_TOKEN n’est pas configuré dans les Secrets.';
      recordSessionFailure(err);
      return { success: false, error: err };
    }

    if (!isolatedCoupon.items || isolatedCoupon.items.length === 0) {
      const err = `Session ${params.slotKey || category} : aucun match analysé valide correspondant à cette session.`;
      recordSessionFailure(err);
      return { success: false, error: err };
    }

    const localTime = getLocalTimeInfo(state.config.timezone);
    const todayISO = localTime.dateISO;

    // Règle absolue : maximum 5 publications Telegram par jour
    const dailyCount = getDailyPublishedCount(state, todayISO);
    if (dailyCount >= MAX_TELEGRAM_DAILY_PUBLICATIONS) {
      const err = `Limite quotidienne atteinte (${dailyCount}/${MAX_TELEGRAM_DAILY_PUBLICATIONS} publications aujourd'hui). Aucune nouvelle publication autorisée.`;
      recordSessionFailure(err);
      return { success: false, error: err };
    }

    // Règle de sécurité : pour toute nouvelle publication de coupon, seuls les matchs approuvés par l'admin sont autorisés
    if (params.mode === 'COUPON') {
      const approvedIds = new Set((state.adminSelectedMatches || []).map((m) => m.matchId));
      const unapproved = isolatedCoupon.items.filter((it) => !approvedIds.has(it.match.id));
      if (unapproved.length > 0) {
        const names = unapproved.map((u) => `${u.match.team1} vs ${u.match.team2}`).join(', ');
        const err = `Publication bloquée : seuls les matchs sélectionnés par l’administrateur peuvent être publiés (${names}).`;
        recordSessionFailure(err);
        return { success: false, error: err };
      }

      const unverifiedOrFinished = isolatedCoupon.items.filter(
        (it) =>
          it.match.isFinished ||
          it.match.status === 'FINISHED' ||
          isCancelledStatus((it.match as any).rawStatus) ||
          !it.match.team1?.trim() ||
          !it.match.team2?.trim() ||
          !it.selectedBet?.trim() ||
          !Number.isFinite(Number(it.odd)) ||
          Number(it.odd) < 1.01
      );
      if (unverifiedOrFinished.length > 0) {
        const err =
          'Publication bloquée : informations insuffisantes ou match déjà terminé/annulé.';
        recordSessionFailure(err);
        return { success: false, error: err };
      }

      const alreadyPublishedMatchIds = getPublishedMatchIdsSet(state);
      const repeatedMatches = isolatedCoupon.items.filter((it) =>
        alreadyPublishedMatchIds.has(it.match.id)
      );
      if (repeatedMatches.length > 0) {
        const names = repeatedMatches.map((u) => `${u.match.team1} vs ${u.match.team2}`).join(', ');
        return {
          success: false,
          skippedDuplicate: true,
          error: `Publication bloquée (anti-doublon) : match déjà publié précédemment (${names}).`,
        };
      }
    }

    if (!state.botUsername || !state.botAdminVerified) {
      const verif = await verifyTelegramBotConnection();
      state = readTelegramState();
      if (!verif.success) {
        const errMsg =
          verif.error ||
          'Échec de vérification du bot ou des autorisations administrateur sur la chaîne.';
        recordSessionFailure(errMsg);
        return { success: false, error: errMsg };
      }
    }

    const { chatId } = getEffectiveTelegramChatId(
      state.config.chatId,
      state.config.useConfigChatIdOverride,
      state.botUsername
    );

    const matchingSnaps = state.snapshots.filter(
      (s) =>
        detectCouponCategory(s.coupon) === category &&
        (s.coupon.id === isolatedCoupon.id ||
          (isolatedCoupon.ticketNumber && s.ticketNumber === isolatedCoupon.ticketNumber))
    );
    const allMatches = await gatherSessionOfficialMatches(category, params.liveMatches, {
      fifaMatches: params.fifaMatches,
      segaMatches: params.segaMatches,
      segaHistory: params.segaHistory,
      pendingSnapshots: matchingSnaps,
      includeExternalFootballFinished: category === 'FOOTBALL',
      timezone: state.config.timezone,
    });
    const evalRes = evaluateCouponForTelegram(isolatedCoupon, allMatches);

    if (evalRes.evaluatedItems.length === 0) {
      const err = `Session ${params.slotKey || category} : ce coupon ne contient aucun match valide à publier.`;
      recordSessionFailure(err);
      return { success: false, error: err };
    }

    // Règle absolue : ne jamais inventer de résultats — exiger des scores officiels vérifiés pour tout bilan
    if (params.mode === 'RESULT' && !evalRes.allTerminal) {
      const err =
        'Publication du bilan bloquée : tous les matchs ne sont pas encore officiellement terminés avec des scores vérifiés.';
      recordSessionFailure(err);
      return { success: false, error: err };
    }

    const digest = computeSelectionDigest(evalRes.enrichedCoupon.items);
    const statusDigest = evalRes.evaluatedItems.map((e) => e.status).join('_');
    const slotDedupKey =
      params.slotKey && params.mode === 'COUPON'
        ? `SLOT:${params.slotKey}:${todayISO}`
        : null;
    const dedupKey =
      params.mode === 'COUPON'
        ? `COUPON:${params.slotKey || category}:${isolatedCoupon.id}:${todayISO}:${digest}`
        : `RESULT:${params.slotKey || category}:${isolatedCoupon.id}:${todayISO}:${evalRes.summaryStatus}:${statusDigest}`;

    if (
      state.publishedKeys.includes(dedupKey) ||
      (slotDedupKey && state.publishedKeys.includes(slotDedupKey))
    ) {
      return {
        success: false,
        skippedDuplicate: true,
        error: `Session ${params.slotKey || category} : publication déjà effectuée aujourd'hui (anti-doublon actif).`,
      };
    }

    const ticketNumber =
      evalRes.enrichedCoupon.ticketNumber ||
      generateUniqueTicketNumber(evalRes.enrichedCoupon.id);
    const channelUrl = getChannelDisplayUrl(chatId);

    const slotObj = params.slotKey
      ? state.config.schedule.find((s) => s.slotKey === params.slotKey)
      : undefined;
    const resolvedBannerText =
      params.slotBannerText ||
      buildValidationBannerText(
        category,
        params.mode,
        evalRes.summaryStatus,
        slotObj,
        evalRes.enrichedCoupon
      );

    const { pngBuffer } = await generateTelegramPosterPng({
      coupon: evalRes.enrichedCoupon,
      mode: params.mode,
      evaluatedItems: evalRes.evaluatedItems,
      summaryStatus: evalRes.summaryStatus,
      channelUrl,
      ticketNumber,
      slotBannerText: resolvedBannerText,
    });

    const { htmlCaption, plainCaption } = buildTelegramCaption({
      coupon: evalRes.enrichedCoupon,
      mode: params.mode,
      evaluatedItems: evalRes.evaluatedItems,
      summaryStatus: evalRes.summaryStatus,
      ticketNumber,
      slotBannerText: resolvedBannerText,
    });

    let sendResult: { ok: boolean; messageId?: number; error?: string };
    let captionStored = plainCaption;

    if (htmlCaption.length <= 1024) {
      sendResult = await sendTelegramPhoto({
        token,
        chatId,
        pngBuffer,
        filename: `denjxz12-${category.toLowerCase()}-${params.mode.toLowerCase()}-${ticketNumber}.png`,
        caption: htmlCaption,
        parseMode: 'HTML',
      });
      captionStored = htmlCaption;
    } else if (plainCaption.length <= 1024) {
      sendResult = await sendTelegramPhoto({
        token,
        chatId,
        pngBuffer,
        filename: `denjxz12-${category.toLowerCase()}-${params.mode.toLowerCase()}-${ticketNumber}.png`,
        caption: plainCaption,
        parseMode: null,
      });
    } else {
      const shortBannerCaption = [
        `🔥 <b>${escapeHtml((resolvedBannerText || evalRes.enrichedCoupon.title).toUpperCase())}</b>`,
        `📊 ${escapeHtml(evalRes.enrichedCoupon.title)} – DENJXZ12 BET`,
        `🎟️ Ticket N° : <code>${escapeHtml(ticketNumber)}</code> · ⚽ Matchs : ${evalRes.evaluatedItems.length} · 🎯 Cote totale : <b>${Number(evalRes.enrichedCoupon.totalOdds || 1).toFixed(2)}</b>`,
        `👇 <i>Détail complet du ticket ci-dessous</i>`,
      ].join('\n');

      sendResult = await sendTelegramPhoto({
        token,
        chatId,
        pngBuffer,
        filename: `denjxz12-${category.toLowerCase()}-${params.mode.toLowerCase()}-${ticketNumber}.png`,
        caption: shortBannerCaption,
        parseMode: 'HTML',
      });

      if (sendResult.ok) {
        const followup = await sendTelegramFormattedMessage({
          token,
          chatId,
          text: htmlCaption,
        });
        if (followup.ok && followup.messageId) {
          sendResult.messageId = followup.messageId;
        }
      }
      captionStored = htmlCaption;
    }

    if (!sendResult.ok) {
      const errMsg = sendResult.error || `Erreur Telegram lors de l'envoi (${params.slotKey || category})`;
      recordSessionFailure(errMsg);
      return { success: false, error: errMsg };
    }

    const nowIso = new Date().toISOString();
    const publishedMatchIds = evalRes.enrichedCoupon.items
      .map((it) => it.match?.id)
      .filter((id): id is string => Boolean(id));

    const record: TelegramPublicationRecord = {
      dedupKey,
      kind: params.mode,
      category,
      slotKey: params.slotKey,
      couponId: isolatedCoupon.id,
      ticketNumber,
      title: evalRes.enrichedCoupon.title,
      totalOdds: Number(evalRes.enrichedCoupon.totalOdds || 1),
      matchCount: evalRes.evaluatedItems.length,
      matchIds: publishedMatchIds,
      chatId,
      messageId: sendResult.messageId,
      summaryStatus: evalRes.summaryStatus,
      publishedAt: nowIso,
      caption: captionStored,
    };

    if (!state.publishedKeys.includes(dedupKey)) {
      state.publishedKeys.push(dedupKey);
    }
    if (slotDedupKey && !state.publishedKeys.includes(slotDedupKey)) {
      state.publishedKeys.push(slotDedupKey);
    }
    if (params.mode === 'COUPON') {
      const existingForDate = state.publishedMatchIdsByDate[todayISO] || [];
      state.publishedMatchIdsByDate[todayISO] = Array.from(
        new Set([...existingForDate, ...publishedMatchIds])
      );
    }

    state.history.unshift(record);
    state.lastAnyPublicationAt = nowIso;
    state.lastError = null;
    state.lastSuccessAt = nowIso;
    const resultWord =
      evalRes.summaryStatus === 'VALIDÉ'
        ? 'Bilan GAGNÉ ✅'
        : evalRes.summaryStatus === 'PERDU'
        ? 'Bilan PERDU ❌'
        : 'Bilan officiel';
    const successMsg = `[${params.slotKey || category}] ${params.mode === 'RESULT' ? resultWord : 'Sélection'} « ${evalRes.enrichedCoupon.title} » confirmé(e) par Telegram (#${sendResult.messageId || 'OK'}) sur ${chatId}.`;
    state.lastSuccessMessage = successMsg;
    state.sessionErrors = { ...(state.sessionErrors || {}), [category]: null };
    state.sessionSuccessMessages = {
      ...(state.sessionSuccessMessages || {}),
      [category]: successMsg,
    };
    appendSessionLog(state, { session: params.slotKey || category, level: 'success', message: successMsg });

    if (params.slotKey) {
      state.config.schedule = state.config.schedule.map((s) =>
        s.slotKey === params.slotKey
          ? { ...s, lastTriggeredDate: todayISO, lastTriggeredAt: nowIso }
          : s
      );
    }

    if (params.mode === 'COUPON') {
      state.lastCouponPublishAt = nowIso;
      if (category === 'FOOTBALL') state.lastFootballPublishAt = nowIso;
      if (category === 'FIFA') state.lastFifaPublishAt = nowIso;
      if (category === 'SEGA') state.lastSegaPublishAt = nowIso;

      const existingSnapIdx = state.snapshots.findIndex(
        (s) =>
          detectCouponCategory(s.coupon) === category &&
          s.coupon.id === isolatedCoupon.id &&
          s.dateISO === todayISO
      );
      const snapshot: StoredCouponSnapshot = {
        dedupKey,
        dateISO: todayISO,
        slotKey: params.slotKey,
        category,
        coupon: evalRes.enrichedCoupon,
        ticketNumber,
        publishedAt: nowIso,
        resultPublished: false,
      };
      if (existingSnapIdx !== -1) {
        state.snapshots[existingSnapIdx] = snapshot;
      } else {
        state.snapshots.unshift(snapshot);
      }
    } else {
      state.lastResultCheckAt = nowIso;
      state.sessionLastResultAt = { ...(state.sessionLastResultAt || {}), [category]: nowIso };
      const shouldMarkComplete = evalRes.allTerminal || Boolean(params.markSnapshotComplete);
      state.snapshots = state.snapshots.map((s) =>
        detectCouponCategory(s.coupon) === category &&
        (s.coupon.id === isolatedCoupon.id || s.ticketNumber === ticketNumber)
          ? { ...s, resultPublished: s.resultPublished || shouldMarkComplete }
          : s
      );
    }

    writeTelegramState(state);
    return { success: true, record };
  });
}

export async function publishVirtualCouponToTelegram(params: {
  source: 'FIFA' | 'SEGA';
  mode?: 'COUPON' | 'RESULT';
  liveMatches: MatchData[];
  fifaMatches?: FifaMatch[];
  segaMatches?: SegaMatch[];
  segaHistory?: SegaHistoryEntry[];
  fifaSourceAvailable?: boolean;
  segaSourceAvailable?: boolean;
  force?: boolean;
}): Promise<{
  success: boolean;
  skippedDuplicate?: boolean;
  error?: string;
  record?: TelegramPublicationRecord;
}> {
  const state = readTelegramState();
  const mode = params.mode || 'COUPON';

  if (mode === 'RESULT') {
    const candidates = state.snapshots.filter(
      (s) => detectCouponCategory(s.coupon) === params.source && !s.resultPublished
    );
    if (candidates.length === 0) {
      return {
        success: false,
        error: `Aucun ticket ${params.source} en attente de validation pour le moment.`,
      };
    }

    const allMatches = await gatherSessionOfficialMatches(params.source, params.liveMatches, {
      fifaMatches: params.fifaMatches,
      segaMatches: params.segaMatches,
      segaHistory: params.segaHistory,
      pendingSnapshots: candidates,
      includeExternalFootballFinished: false,
      timezone: state.config.timezone,
    });
    const todayISO = getLocalTimeInfo(state.config.timezone).dateISO;
    const nowSec = Math.floor(Date.now() / 1000);

    let chosenSnap: StoredCouponSnapshot | null = null;
    let chosenEval: ReturnType<typeof evaluateCouponForTelegram> | null = null;

    for (const snap of candidates) {
      const isolated = sanitizeCouponForSession(snap.coupon, params.source);
      if (isolated.items.length === 0) continue;
      const ev = evaluateCouponForTelegram(isolated, allMatches);
      const rd = isCouponReadyForResultPublication(ev, snap.dateISO, todayISO, nowSec, true);
      if (rd.ready && ev.allTerminal) {
        chosenSnap = snap;
        chosenEval = ev;
        break;
      }
    }

    if (!chosenSnap || !chosenEval) {
      return {
        success: false,
        error: `Les matchs du ticket ${params.source} sont encore en cours : aucun score officiel complet disponible.`,
      };
    }

    return publishCouponToTelegram({
      coupon: chosenSnap.coupon,
      mode: 'RESULT',
      liveMatches: params.liveMatches,
      fifaMatches: params.fifaMatches,
      segaMatches: params.segaMatches,
      segaHistory: params.segaHistory,
      force: false,
      markSnapshotComplete: true,
      slotKey: 'RESULTATS_BILAN',
      slotBannerText: buildValidationBannerText(
        params.source,
        'RESULT',
        chosenEval.summaryStatus,
        undefined,
        chosenSnap.coupon
      ),
    });
  }

  const slotKey: TelegramScheduleSlotKey = params.source === 'FIFA' ? 'JEUX_VIRTUELS' : 'SEGA';
  const picked = pickCouponForScheduleSlot(slotKey, {
    liveMatches: params.liveMatches,
    fifaMatches: params.fifaMatches,
    segaMatches: params.segaMatches,
    fifaSourceAvailable: params.fifaSourceAvailable,
    segaSourceAvailable: params.segaSourceAvailable,
    timezone: state.config.timezone,
    dateISO: getLocalTimeInfo(state.config.timezone).dateISO,
  });

  if (!picked.coupon) {
    return {
      success: false,
      error:
        picked.missingReason ||
        `Aucun match ${params.source} sélectionné par l'administrateur disponible.`,
    };
  }

  return publishCouponToTelegram({
    coupon: picked.coupon,
    mode: 'COUPON',
    liveMatches: params.liveMatches,
    fifaMatches: params.fifaMatches,
    segaMatches: params.segaMatches,
    segaHistory: params.segaHistory,
    force: false,
    slotKey,
  });
}

export async function publishSessionToTelegram(params: {
  session: PredictionSessionCategory;
  mode?: 'COUPON' | 'RESULT';
  liveMatches: MatchData[];
  fifaMatches?: FifaMatch[];
  segaMatches?: SegaMatch[];
  segaHistory?: SegaHistoryEntry[];
  footballSourceAvailable?: boolean;
  fifaSourceAvailable?: boolean;
  segaSourceAvailable?: boolean;
  couponId?: string;
  slotKey?: TelegramScheduleSlotKey;
  force?: boolean;
}): Promise<{
  success: boolean;
  skippedDuplicate?: boolean;
  error?: string;
  record?: TelegramPublicationRecord;
}> {
  if (params.session === 'FIFA' || params.session === 'SEGA') {
    return publishVirtualCouponToTelegram({
      source: params.session,
      mode: params.mode || 'COUPON',
      liveMatches: params.liveMatches,
      fifaMatches: params.fifaMatches,
      segaMatches: params.segaMatches,
      segaHistory: params.segaHistory,
      fifaSourceAvailable: params.fifaSourceAvailable,
      segaSourceAvailable: params.segaSourceAvailable,
      force: params.force,
    });
  }

  const state = readTelegramState();
  const mode = params.mode || 'COUPON';

  if (mode === 'RESULT') {
    const candidates = state.snapshots.filter(
      (s) => detectCouponCategory(s.coupon) === 'FOOTBALL' && !s.resultPublished
    );
    if (candidates.length === 0) {
      return {
        success: false,
        error: 'Session FOOTBALL RÉEL : aucun ticket en attente de validation.',
      };
    }

    const allMatches = await gatherSessionOfficialMatches('FOOTBALL', params.liveMatches, {
      pendingSnapshots: candidates,
      includeExternalFootballFinished: true,
      timezone: state.config.timezone,
    });
    const todayISO = getLocalTimeInfo(state.config.timezone).dateISO;
    const nowSec = Math.floor(Date.now() / 1000);

    let chosenSnap: StoredCouponSnapshot | null = null;
    let chosenEval: ReturnType<typeof evaluateCouponForTelegram> | null = null;

    const searchList = params.couponId
      ? candidates.filter((s) => s.coupon.id === params.couponId)
      : candidates;

    for (const snap of searchList) {
      const isolated = sanitizeCouponForSession(snap.coupon, 'FOOTBALL');
      if (isolated.items.length === 0) continue;
      const ev = evaluateCouponForTelegram(isolated, allMatches);
      const rd = isCouponReadyForResultPublication(ev, snap.dateISO, todayISO, nowSec, true);
      if (rd.ready && ev.allTerminal) {
        chosenSnap = snap;
        chosenEval = ev;
        break;
      }
    }

    if (!chosenSnap || !chosenEval) {
      return {
        success: false,
        error:
          'Session FOOTBALL RÉEL : les matchs du ticket sont encore en cours (aucun résultat officiel complet disponible).',
      };
    }

    return publishCouponToTelegram({
      coupon: chosenSnap.coupon,
      mode: 'RESULT',
      liveMatches: params.liveMatches,
      force: false,
      markSnapshotComplete: true,
      slotKey: 'RESULTATS_BILAN',
      slotBannerText: buildValidationBannerText(
        'FOOTBALL',
        'RESULT',
        chosenEval.summaryStatus,
        undefined,
        chosenSnap.coupon
      ),
    });
  }

  const localInfo = getLocalTimeInfo(state.config.timezone);
  const slotKey: TelegramScheduleSlotKey = params.slotKey || 'PRONOSTICS_FOOTBALL';
  const picked = pickCouponForScheduleSlot(slotKey, {
    liveMatches: params.liveMatches,
    footballSourceAvailable: params.footballSourceAvailable,
    timezone: state.config.timezone,
    dateISO: localInfo.dateISO,
  });
  const target = picked.coupon;

  if (!target) {
    return {
      success: false,
      error:
        picked.missingReason ||
        "Session FOOTBALL RÉEL : aucun match réel sélectionné par l'administrateur disponible.",
    };
  }

  const slotObj = state.config.schedule.find((s) => s.slotKey === slotKey);
  return publishCouponToTelegram({
    coupon: target,
    mode: 'COUPON',
    liveMatches: params.liveMatches,
    force: false,
    slotKey,
    slotBannerText: slotObj ? formatSlotBannerText(slotObj) : undefined,
  });
}

export async function publishScheduleSlotNow(params: {
  slotKey: TelegramScheduleSlotKey;
  liveMatches: MatchData[];
  fifaMatches?: FifaMatch[];
  segaMatches?: SegaMatch[];
  segaHistory?: SegaHistoryEntry[];
  footballSourceAvailable?: boolean;
  fifaSourceAvailable?: boolean;
  segaSourceAvailable?: boolean;
  couponId?: string;
  force?: boolean;
}): Promise<{
  success: boolean;
  publishedCount: number;
  skippedDuplicate?: boolean;
  error?: string;
  record?: TelegramPublicationRecord;
}> {
  if (!VALID_SLOT_KEYS.includes(params.slotKey)) {
    return { success: false, publishedCount: 0, error: 'Session horaire invalide.' };
  }

  const state = readTelegramState();
  const localTime = getLocalTimeInfo(state.config.timezone);

  if (getDailyPublishedCount(state, localTime.dateISO) >= MAX_TELEGRAM_DAILY_PUBLICATIONS) {
    return {
      success: false,
      publishedCount: 0,
      error: `Limite quotidienne atteinte (${MAX_TELEGRAM_DAILY_PUBLICATIONS}/${MAX_TELEGRAM_DAILY_PUBLICATIONS} publications aujourd'hui).`,
    };
  }

  // Créneau « Après les matchs : Résultats et bilan »
  if (params.slotKey === 'RESULTATS_BILAN') {
    const pendingSnaps = state.snapshots.filter((s) => !s.resultPublished);
    if (pendingSnaps.length === 0) {
      return {
        success: false,
        publishedCount: 0,
        error: 'Aucun coupon publié en attente de résultats officiels.',
      };
    }

    for (const session of ['FOOTBALL', 'FIFA', 'SEGA'] as PredictionSessionCategory[]) {
      const sessSnaps = pendingSnaps.filter((s) => detectCouponCategory(s.coupon) === session);
      if (sessSnaps.length === 0) continue;
      const officialMatches = await gatherSessionOfficialMatches(session, params.liveMatches, {
        fifaMatches: params.fifaMatches,
        segaMatches: params.segaMatches,
        segaHistory: params.segaHistory,
        pendingSnapshots: sessSnaps,
        includeExternalFootballFinished: session === 'FOOTBALL',
        timezone: state.config.timezone,
      });

      for (const snap of sessSnaps) {
        const isolated = sanitizeCouponForSession(snap.coupon, session);
        if (isolated.items.length === 0) continue;
        const evalRes = evaluateCouponForTelegram(isolated, officialMatches);
        if (!evalRes.allTerminal) continue;
        const res = await publishCouponToTelegram({
          coupon: isolated,
          mode: 'RESULT',
          liveMatches: params.liveMatches,
          fifaMatches: params.fifaMatches,
          segaMatches: params.segaMatches,
          segaHistory: params.segaHistory,
          force: false,
          markSnapshotComplete: true,
          slotKey: 'RESULTATS_BILAN',
          slotBannerText: buildValidationBannerText(
            session,
            'RESULT',
            evalRes.summaryStatus,
            undefined,
            isolated
          ),
        });
        return {
          success: res.success,
          publishedCount: res.success ? 1 : 0,
          skippedDuplicate: res.skippedDuplicate,
          error: res.error,
          record: res.record,
        };
      }
    }

    return {
      success: false,
      publishedCount: 0,
      error:
        'Aucun coupon terminé avec des scores officiels complets et vérifiés pour publier le bilan.',
    };
  }

  const slotObj = state.config.schedule.find((s) => s.slotKey === params.slotKey);
  const picked = pickCouponForScheduleSlot(params.slotKey, {
    liveMatches: params.liveMatches,
    fifaMatches: params.fifaMatches,
    segaMatches: params.segaMatches,
    footballSourceAvailable: params.footballSourceAvailable,
    fifaSourceAvailable: params.fifaSourceAvailable,
    segaSourceAvailable: params.segaSourceAvailable,
    timezone: state.config.timezone,
    dateISO: localTime.dateISO,
  });

  if (!picked.coupon) {
    return {
      success: false,
      publishedCount: 0,
      error:
        picked.missingReason ||
        `Aucune rencontre sélectionnée par l'administrateur pour « ${slotObj?.label || params.slotKey} ».`,
    };
  }

  const res = await publishCouponToTelegram({
    coupon: picked.coupon,
    mode: 'COUPON',
    liveMatches: params.liveMatches,
    fifaMatches: params.fifaMatches,
    segaMatches: params.segaMatches,
    segaHistory: params.segaHistory,
    force: false,
    slotKey: params.slotKey,
    slotBannerText: formatSlotBannerText(slotObj),
  });

  return {
    success: res.success,
    publishedCount: res.success ? 1 : 0,
    skippedDuplicate: res.skippedDuplicate,
    error: res.error,
    record: res.record,
  };
}

let isTickRunning = false;
let lastFailedAutoAttemptAt = 0;

export async function runTelegramAutomationCycle(params: {
  liveMatches: MatchData[];
  fifaMatches?: FifaMatch[];
  segaMatches?: SegaMatch[];
  segaHistory?: SegaHistoryEntry[];
  footballSourceAvailable?: boolean;
  fifaSourceAvailable?: boolean;
  segaSourceAvailable?: boolean;
  manualTrigger?: boolean;
}): Promise<{
  ran: boolean;
  publishedCoupons: number;
  publishedResults: number;
  errors: string[];
}> {
  if (isTickRunning) {
    return { ran: false, publishedCoupons: 0, publishedResults: 0, errors: [] };
  }
  isTickRunning = true;
  const errors: string[] = [];
  let publishedCoupons = 0;
  let publishedResults = 0;

  try {
    let state = readTelegramState();
    const token = getTelegramBotToken();

    if (!params.manualTrigger && (!state.config.enabled || state.config.paused)) {
      return { ran: false, publishedCoupons: 0, publishedResults: 0, errors: [] };
    }

    if (!token) {
      if (params.manualTrigger) {
        errors.push('TELEGRAM_BOT_TOKEN non configuré dans les Secrets.');
      }
      return { ran: false, publishedCoupons: 0, publishedResults: 0, errors };
    }

    const localTime = getLocalTimeInfo(state.config.timezone);
    const todayISO = localTime.dateISO;
    const nowMins = localTime.minutesSinceMidnight;

    // 1. Limite stricte : maximum 5 publications par jour
    if (getDailyPublishedCount(state, todayISO) >= MAX_TELEGRAM_DAILY_PUBLICATIONS) {
      return { ran: true, publishedCoupons: 0, publishedResults: 0, errors: [] };
    }

    // 2. Empêcher deux envois simultanés ou trop rapprochés
    if (
      !params.manualTrigger &&
      state.lastAnyPublicationAt &&
      Date.now() - Date.parse(state.lastAnyPublicationAt) < MIN_AUTO_PUBLISH_SPACING_MS
    ) {
      return { ran: false, publishedCoupons: 0, publishedResults: 0, errors: [] };
    }

    if (!params.manualTrigger && lastFailedAutoAttemptAt > 0) {
      if (Date.now() - lastFailedAutoAttemptAt < 120000) {
        return { ran: false, publishedCoupons: 0, publishedResults: 0, errors: [] };
      }
    }

    if (!state.botAdminVerified) {
      const verif = await verifyTelegramBotConnection();
      state = readTelegramState();
      if (!verif.success) {
        lastFailedAutoAttemptAt = Date.now();
        if (verif.error) errors.push(verif.error);
        return { ran: false, publishedCoupons: 0, publishedResults: 0, errors };
      }
    }

    const fifaMatches = (params.fifaMatches || []).filter((m) => !m.id.startsWith('fifa-dyn-'));
    const segaMatches = params.segaMatches || [];
    if (fifaMatches.length > 0 && params.fifaSourceAvailable === true) {
      recordFinishedFifaMatches(fifaMatches);
    }

    const quietHoursActive =
      state.config.quietHoursEnabled !== false &&
      isWithinQuietHours(
        nowMins,
        state.config.quietHoursStart || '23:30',
        state.config.quietHoursEnd || '05:00'
      );
    const blockNewPredictionsNow = quietHoursActive && !params.manualTrigger;

    // 3. Ordre chronologique strict des 5 créneaux officiels (max 1 seule publication par cycle)
    const slot07 = state.config.schedule.find((s) => s.slotKey === 'SELECTION_DU_JOUR');
    const slot09 = state.config.schedule.find((s) => s.slotKey === 'PRONOSTICS_FOOTBALL');
    const slot12 = state.config.schedule.find((s) => s.slotKey === 'COUPON_DU_JOUR');
    const slot17 = state.config.schedule.find((s) => s.slotKey === 'PRONOSTICS_SOIR');
    const slotResult = state.config.schedule.find((s) => s.slotKey === 'RESULTATS_BILAN');

    const t07 = parseTimeToMinutes(slot07?.time || '07:00');
    const t09 = parseTimeToMinutes(slot09?.time || '09:00');
    const t12 = parseTimeToMinutes(slot12?.time || '12:00');
    const t17 = parseTimeToMinutes(slot17?.time || '17:00');

    const orderedPredictionSlots: Array<{
      slot: TelegramScheduleSlot | undefined;
      windowStart: number;
      windowEnd: number;
    }> = [
      { slot: slot07, windowStart: t07, windowEnd: t09 },
      { slot: slot09, windowStart: t09, windowEnd: t12 },
      { slot: slot12, windowStart: t12, windowEnd: t17 },
      { slot: slot17, windowStart: t17, windowEnd: 24 * 60 },
    ];

    if (!blockNewPredictionsNow && state.config.autoPublishCoupons && state.config.scheduleEnabled) {
      for (const entry of orderedPredictionSlots) {
        const sl = entry.slot;
        if (!sl || !sl.enabled) continue;
        if (nowMins < entry.windowStart || nowMins >= entry.windowEnd) continue;
        if (
          sl.lastTriggeredDate === todayISO ||
          state.publishedKeys.includes(`SLOT:${sl.slotKey}:${todayISO}`)
        ) {
          continue;
        }

        const pick = pickCouponForScheduleSlot(sl.slotKey, {
          liveMatches: params.liveMatches,
          fifaMatches,
          segaMatches,
          footballSourceAvailable: params.footballSourceAvailable,
          fifaSourceAvailable: params.fifaSourceAvailable,
          segaSourceAvailable: params.segaSourceAvailable,
          timezone: state.config.timezone,
          dateISO: todayISO,
        });

        if (pick.coupon) {
          const res = await publishCouponToTelegram({
            coupon: pick.coupon,
            mode: 'COUPON',
            liveMatches: params.liveMatches,
            fifaMatches,
            segaMatches,
            segaHistory: params.segaHistory,
            force: false,
            slotKey: sl.slotKey,
            slotBannerText: formatSlotBannerText(sl),
          });
          if (res.success) {
            publishedCoupons = 1;
            return { ran: true, publishedCoupons, publishedResults: 0, errors };
          } else if (res.error && !res.skippedDuplicate) {
            errors.push(res.error);
          }
        } else if (pick.missingReason) {
          await reportMissingSessionData({
            slotKey: sl.slotKey,
            sessionCategory: sl.slotKey === 'PRONOSTICS_FOOTBALL' ? 'FOOTBALL' : 'FOOTBALL',
            dateISO: todayISO,
            reason: pick.missingReason,
            notifyTelegram: false,
          });
        }
        // Un seul créneau actif traité par cycle pour garantir zéro envoi simultané
        break;
      }
    }

    // 4. Après les matchs : Résultats et bilan (1 seule publication par cycle, uniquement si tous les matchs du coupon sont terminés)
    const latestState = readTelegramState();
    const pendingNow = latestState.snapshots.filter((s) => !s.resultPublished);
    const intervalElapsed =
      !latestState.lastResultCheckAt ||
      Date.now() - new Date(latestState.lastResultCheckAt).getTime() >=
        latestState.config.checkIntervalMinutes * 60 * 1000;

    if (
      publishedCoupons === 0 &&
      latestState.config.autoPublishResults &&
      (slotResult?.enabled !== false) &&
      getDailyPublishedCount(latestState, todayISO) < MAX_TELEGRAM_DAILY_PUBLICATIONS &&
      (pendingNow.length > 0 || Boolean(params.manualTrigger))
    ) {
      const staleToArchive = new Set<string>();
      const evaluatedSessions: PredictionSessionCategory[] = ['FOOTBALL', 'FIFA', 'SEGA'];

      for (const session of evaluatedSessions) {
        if (publishedResults >= 1) break;
        const sessionPending = pendingNow.filter(
          (s) => detectCouponCategory(s.coupon) === session
        );
        if (sessionPending.length === 0) continue;

        const shouldFetchExternalFootball =
          session === 'FOOTBALL' && (Boolean(params.manualTrigger) || intervalElapsed);

        try {
          const sessionMatches = await gatherSessionOfficialMatches(session, params.liveMatches, {
            fifaMatches,
            segaMatches,
            segaHistory: params.segaHistory,
            pendingSnapshots: sessionPending,
            includeExternalFootballFinished: shouldFetchExternalFootball,
            timezone: latestState.config.timezone,
          });

          for (const snap of sessionPending) {
            if (publishedResults >= 1) break;
            const isolatedSnapCoupon = sanitizeCouponForSession(snap.coupon, session);
            if (isolatedSnapCoupon.items.length === 0) continue;

            const evalRes = evaluateCouponForTelegram(isolatedSnapCoupon, sessionMatches);
            if (evalRes.allTerminal) {
              const validationBanner = buildValidationBannerText(
                session,
                'RESULT',
                evalRes.summaryStatus,
                slotResult,
                isolatedSnapCoupon
              );

              const res = await publishCouponToTelegram({
                coupon: isolatedSnapCoupon,
                mode: 'RESULT',
                liveMatches: params.liveMatches,
                fifaMatches: session === 'FIFA' ? fifaMatches : undefined,
                segaMatches: session === 'SEGA' ? segaMatches : undefined,
                segaHistory: session === 'SEGA' ? params.segaHistory : undefined,
                force: false,
                markSnapshotComplete: true,
                slotKey: 'RESULTATS_BILAN',
                slotBannerText: validationBanner,
              });
              if (res.success) {
                publishedResults = 1;
                break;
              } else if (res.skippedDuplicate) {
                staleToArchive.add(snap.coupon.id);
              } else if (res.error) {
                errors.push(res.error);
              }
            } else if (
              (session === 'FIFA' || session === 'SEGA') &&
              snap.publishedAt &&
              Date.now() - Date.parse(snap.publishedAt) > 24 * 3600 * 1000
            ) {
              staleToArchive.add(snap.coupon.id);
            }
          }
        } catch (sessionErr: any) {
          const msg = `Session ${session} (validation) : ${sessionErr?.message || 'Erreur inattendue'}`;
          errors.push(msg);
          const errState = readTelegramState();
          errState.sessionErrors = { ...(errState.sessionErrors || {}), [session]: msg };
          appendSessionLog(errState, { session, level: 'error', message: msg });
          writeTelegramState(errState);
        }
      }

      if (staleToArchive.size > 0) {
        const archiveState = readTelegramState();
        archiveState.snapshots = archiveState.snapshots.map((s) =>
          staleToArchive.has(s.coupon.id) ? { ...s, resultPublished: true } : s
        );
        writeTelegramState(archiveState);
      }

      if (params.manualTrigger || pendingNow.length > 0) {
        const postState = readTelegramState();
        postState.lastResultCheckAt = new Date().toISOString();
        writeTelegramState(postState);
      }
    }

    if (errors.length > 0) {
      lastFailedAutoAttemptAt = Date.now();
    } else {
      lastFailedAutoAttemptAt = 0;
    }

    return { ran: true, publishedCoupons, publishedResults, errors };
  } finally {
    isTickRunning = false;
  }
}

export async function publishVideoToTelegramManual(params: {
  confirmedByUser: boolean;
  videoBuffer: Buffer;
  mimeType: string;
  caption: string;
}): Promise<{ ok: boolean; messageId?: number; chatId?: string; error?: string }> {
  if (params.confirmedByUser !== true) {
    return {
      ok: false,
      error: 'Validation manuelle de l’utilisateur requise avant toute publication Telegram.',
    };
  }
  return runWithTelegramPublishMutex(async () => {
    const token = getTelegramBotToken();
    if (!token) {
      return {
        ok: false,
        error: 'TELEGRAM_BOT_TOKEN non configuré sur le serveur.',
      };
    }
    const state = readTelegramState();
    const todayISO = getLocalTimeInfo(state.config.timezone).dateISO;
    if (getDailyPublishedCount(state, todayISO) >= MAX_TELEGRAM_DAILY_PUBLICATIONS) {
      return {
        ok: false,
        error: `Limite quotidienne atteinte (${MAX_TELEGRAM_DAILY_PUBLICATIONS}/${MAX_TELEGRAM_DAILY_PUBLICATIONS} publications aujourd'hui).`,
      };
    }
    const { chatId } = getEffectiveTelegramChatId(
      state.config.chatId,
      state.config.useConfigChatIdOverride,
      state.botUsername
    );
    if (!chatId) {
      return {
        ok: false,
        error: 'Aucun canal Telegram configuré.',
      };
    }

    const isMp4 = params.mimeType.toLowerCase().includes('mp4');
    const method = isMp4 ? 'sendVideo' : 'sendDocument';
    const fieldName = isMp4 ? 'video' : 'document';
    const ext = isMp4 ? 'mp4' : 'webm';
    const endpoint = `https://api.telegram.org/bot${token}/${method}`;

    const safeCaption = String(params.caption || '🎬 DENJXZ12 BET · Vidéo IA').slice(0, 1020);
    const formData = new FormData();
    formData.append('chat_id', chatId);
    formData.append('caption', safeCaption);
    if (isMp4) {
      formData.append('supports_streaming', 'true');
    }
    formData.append(
      fieldName,
      new Blob([new Uint8Array(params.videoBuffer)], {
        type: params.mimeType || (isMp4 ? 'video/mp4' : 'video/webm'),
      }),
      `denjxz12-pronostic-9x16.${ext}`
    );

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        body: formData,
      });
      const json = (await res.json()) as any;
      if (!res.ok || !json?.ok) {
        return {
          ok: false,
          error: sanitizeTelegramError(json?.description || `HTTP ${res.status} lors de ${method}`, token),
        };
      }
      const nowIso = new Date().toISOString();
      const freshState = readTelegramState();
      freshState.lastAnyPublicationAt = nowIso;
      freshState.lastSuccessAt = nowIso;
      freshState.history.unshift({
        dedupKey: `VIDEO:${todayISO}:${Date.now()}`,
        kind: 'COUPON',
        category: 'FOOTBALL',
        couponId: `video-${Date.now()}`,
        ticketNumber: `VID-${todayISO.replace(/-/g, '').slice(2)}`,
        title: 'Vidéo IA DENJXZ12 BET',
        totalOdds: 1,
        matchCount: 0,
        chatId,
        messageId: json?.result?.message_id,
        summaryStatus: 'EN_COURS',
        publishedAt: nowIso,
        caption: safeCaption,
      });
      writeTelegramState(freshState);
      return {
        ok: true,
        messageId: json?.result?.message_id,
        chatId,
      };
    } catch (err: any) {
      return {
        ok: false,
        error: sanitizeTelegramError(err?.message || 'Erreur réseau Telegram', token),
      };
    }
  });
}

