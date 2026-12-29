import webpush from 'web-push';
import fs from 'fs';
import path from 'path';
import { MatchData, FifaMatch } from '../types';
import {
  getFcmBridgeStatus,
  getFcmUserIds,
  sendFcmNativeNotifications,
} from './fcmNativeBridge';

export type PushNotificationCategory =
  | 'ANNOUNCEMENT'
  | 'NEW_MATCH'
  | 'ANALYSIS_READY'
  | 'COUPON'
  | 'KICKOFF'
  | 'WELCOME_BONUS'
  | 'TEST';

interface PushSubscriptionRecord {
  id: string;
  subscription: webpush.PushSubscription;
  userId?: string;
  createdAt: number;
  lastActive: number;
  favoritedMatchIds: string[];
  frequencyMinutes?: number;
  soundEnabled?: boolean;
  vibrationEnabled?: boolean;
  lastPeriodicAlertSentAt?: number;
}

export interface PushHistoryEntry {
  id: string;
  sentAt: string;
  sentBy: string;
  audience: 'ALL' | 'USER';
  targetUserId?: string;
  targetUserLabel?: string;
  category: PushNotificationCategory;
  title: string;
  body: string;
  targetUrl: string;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  webPushAttempted: number;
  webPushSent: number;
  webPushFailed: number;
  fcmAttempted: number;
  fcmSent: number;
  fcmFailed: number;
}

interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

const DATA_DIR = path.join(process.cwd(), 'data');
const VAPID_KEYS_FILE = path.resolve(process.cwd(), '.vapid-keys.json');
const SUBSCRIPTIONS_FILE = path.resolve(process.cwd(), '.push-subscriptions.json');
const PUSH_HISTORY_FILE = path.join(DATA_DIR, 'push_history.json');

// Initialisation et persistance des clés VAPID (variables d'env prioritaires pour éviter la rotation)
function getOrCreateVapidKeys(): VapidKeys {
  const envPub = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPriv = process.env.VAPID_PRIVATE_KEY?.trim();
  if (envPub && envPriv) {
    return { publicKey: envPub, privateKey: envPriv };
  }

  try {
    if (fs.existsSync(VAPID_KEYS_FILE)) {
      const data = fs.readFileSync(VAPID_KEYS_FILE, 'utf-8');
      const keys = JSON.parse(data);
      if (keys.publicKey && keys.privateKey) {
        return keys;
      }
    }
  } catch (err) {
    console.warn('Erreur lecture clés VAPID:', err);
  }

  const newKeys = webpush.generateVAPIDKeys();
  try {
    fs.writeFileSync(VAPID_KEYS_FILE, JSON.stringify(newKeys, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Impossible de sauvegarder les clés VAPID sur disque:', err);
  }
  return newKeys;
}

const vapidKeys = getOrCreateVapidKeys();

webpush.setVapidDetails(
  'mailto:support@denjxz12bet-pronostics.com',
  vapidKeys.publicKey,
  vapidKeys.privateKey
);

const PUSH_OPTIONS: webpush.RequestOptions = {
  TTL: 60 * 60 * 24,
  urgency: 'high',
};

const DEFAULT_HEADS_UP_VIBRATE = [280, 100, 280, 100, 280];

function isInvalidOrStalePushStatus(statusCode?: number): boolean {
  return (
    statusCode === 400 ||
    statusCode === 401 ||
    statusCode === 403 ||
    statusCode === 404 ||
    statusCode === 410
  );
}

function classifyPushError(err: any): {
  code: 'VAPID_MISMATCH' | 'SUBSCRIPTION_EXPIRED' | 'NETWORK_ERROR' | 'PUSH_REJECTED';
  statusCode: number | undefined;
  message: string;
} {
  const statusCode = typeof err?.statusCode === 'number' ? err.statusCode : undefined;
  const body = typeof err?.body === 'string' ? err.body : '';

  if (statusCode === 401 || statusCode === 403 || /vapid|unauthorized|mismatch/i.test(body)) {
    return {
      code: 'VAPID_MISMATCH',
      statusCode,
      message: 'La clé push de cet appareil est obsolète. Réinscription automatique requise.',
    };
  }
  if (statusCode === 404 || statusCode === 410) {
    return {
      code: 'SUBSCRIPTION_EXPIRED',
      statusCode,
      message: 'La souscription push de cet appareil a expiré. Réinscription automatique requise.',
    };
  }
  if (statusCode === 400) {
    return {
      code: 'VAPID_MISMATCH',
      statusCode,
      message: 'Souscription push invalide ou incompatible. Réinscription automatique requise.',
    };
  }
  if (err?.code === 'ENOTFOUND' || err?.code === 'ECONNRESET' || err?.code === 'ETIMEDOUT') {
    return {
      code: 'NETWORK_ERROR',
      statusCode,
      message: 'Serveur de notifications momentanément injoignable. Veuillez réessayer.',
    };
  }
  return {
    code: 'PUSH_REJECTED',
    statusCode,
    message: err?.message || "Échec de l'envoi de la notification push.",
  };
}

function formatBrandedTitle(rawTitle: string): string {
  const cleaned = String(rawTitle || '').trim();
  if (!cleaned) return 'DENJXZ12 BET';
  if (/denjxz12/i.test(cleaned)) return cleaned;
  return `DENJXZ12 BET · ${cleaned}`;
}

function sanitizeTargetUrl(rawUrl?: string): string {
  const s = String(rawUrl || '').trim();
  if (!s) return '/?tab=home';
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  return '/?tab=home';
}

// Chargement des souscriptions en mémoire
let subscriptions: PushSubscriptionRecord[] = [];
try {
  if (fs.existsSync(SUBSCRIPTIONS_FILE)) {
    const raw = fs.readFileSync(SUBSCRIPTIONS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    subscriptions = Array.isArray(parsed) ? parsed : [];
  }
} catch {
  subscriptions = [];
}

function saveSubscriptions() {
  try {
    fs.writeFileSync(SUBSCRIPTIONS_FILE, JSON.stringify(subscriptions, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Erreur sauvegarde des souscriptions push:', err);
  }
}

function readHistory(): PushHistoryEntry[] {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(PUSH_HISTORY_FILE)) {
      fs.writeFileSync(PUSH_HISTORY_FILE, '[]', 'utf8');
      return [];
    }
    const raw = fs.readFileSync(PUSH_HISTORY_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function appendHistory(entry: PushHistoryEntry): void {
  try {
    const current = readHistory();
    current.unshift(entry);
    const trimmed = current.slice(0, 100);
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(PUSH_HISTORY_FILE, JSON.stringify(trimmed, null, 2), 'utf8');
  } catch (err) {
    console.warn('Erreur sauvegarde historique push:', err);
  }
}

const sentAlertsTracker = new Set<string>();

export function getVapidPublicKey(): string {
  return vapidKeys.publicKey;
}

export function registerSubscription(
  subscription: webpush.PushSubscription,
  favoritedMatchIds: string[] = [],
  userId?: string,
  frequencyMinutes: number = 10,
  soundEnabled: boolean = true,
  vibrationEnabled: boolean = true
): PushSubscriptionRecord {
  const existingIdx = subscriptions.findIndex((s) => s.subscription.endpoint === subscription.endpoint);
  const now = Date.now();

  if (existingIdx >= 0) {
    subscriptions[existingIdx].subscription = subscription;
    subscriptions[existingIdx].lastActive = now;
    subscriptions[existingIdx].favoritedMatchIds = Array.from(
      new Set([...subscriptions[existingIdx].favoritedMatchIds, ...favoritedMatchIds])
    );
    if (userId) subscriptions[existingIdx].userId = userId;
    subscriptions[existingIdx].frequencyMinutes = frequencyMinutes || 10;
    subscriptions[existingIdx].soundEnabled = soundEnabled !== false;
    subscriptions[existingIdx].vibrationEnabled = vibrationEnabled !== false;
    saveSubscriptions();
    return subscriptions[existingIdx];
  }

  const newRecord: PushSubscriptionRecord = {
    id: `sub-${now}-${Math.random().toString(36).substring(2, 7)}`,
    subscription,
    userId,
    createdAt: now,
    lastActive: now,
    favoritedMatchIds,
    frequencyMinutes: frequencyMinutes || 10,
    soundEnabled: soundEnabled !== false,
    vibrationEnabled: vibrationEnabled !== false,
    lastPeriodicAlertSentAt: now,
  };

  subscriptions.push(newRecord);
  saveSubscriptions();
  return newRecord;
}

export function removeSubscription(endpoint: string): boolean {
  const initialLen = subscriptions.length;
  subscriptions = subscriptions.filter((s) => s.subscription.endpoint !== endpoint);
  if (subscriptions.length !== initialLen) {
    saveSubscriptions();
    return true;
  }
  return false;
}

export function updateFavoritedMatches(endpoint: string, favoritedMatchIds: string[]): boolean {
  const sub = subscriptions.find((s) => s.subscription.endpoint === endpoint);
  if (sub) {
    sub.favoritedMatchIds = favoritedMatchIds;
    sub.lastActive = Date.now();
    saveSubscriptions();
    return true;
  }
  return false;
}

export function updatePushPreferences(
  endpoint: string,
  prefs: {
    soundEnabled?: boolean;
    vibrationEnabled?: boolean;
    frequencyMinutes?: number;
    userId?: string;
  }
): boolean {
  const sub = subscriptions.find((s) => s.subscription.endpoint === endpoint);
  if (!sub) return false;
  if (typeof prefs.soundEnabled === 'boolean') sub.soundEnabled = prefs.soundEnabled;
  if (typeof prefs.vibrationEnabled === 'boolean') sub.vibrationEnabled = prefs.vibrationEnabled;
  if (typeof prefs.frequencyMinutes === 'number' && Number.isFinite(prefs.frequencyMinutes) && prefs.frequencyMinutes >= 1) {
    sub.frequencyMinutes = Math.round(prefs.frequencyMinutes);
  }
  if (prefs.userId) sub.userId = prefs.userId;
  sub.lastActive = Date.now();
  saveSubscriptions();
  return true;
}

export function getSubscriptionCount(): number {
  return subscriptions.length;
}

export function getAdminPushOverview() {
  const webUserIds = subscriptions
    .map((s) => s.userId)
    .filter((id): id is string => Boolean(id));
  const fcmStatus = getFcmBridgeStatus();
  const fcmUserIds = getFcmUserIds();
  const subscribedUserIds = Array.from(new Set([...webUserIds, ...fcmUserIds]));
  const history = readHistory();

  return {
    webPushSubscriptions: subscriptions.length,
    subscribedUserIds,
    subscribedUsersCount: subscribedUserIds.length,
    fcm: fcmStatus,
    history: history.slice(0, 30),
    totalCampaignsSent: history.length,
  };
}

function buildPushPayload(params: {
  title: string;
  body: string;
  targetUrl: string;
  tag: string;
  category: PushNotificationCategory;
  matchId?: string;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  actionLabel?: string;
}): string {
  return JSON.stringify({
    title: formatBrandedTitle(params.title),
    body: params.body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: params.tag,
    silent: !params.soundEnabled,
    vibrate: params.vibrationEnabled ? DEFAULT_HEADS_UP_VIBRATE : [],
    requireInteraction: true,
    renotify: true,
    timestamp: Date.now(),
    data: {
      url: sanitizeTargetUrl(params.targetUrl),
      type: params.category,
      category: params.category,
      matchId: params.matchId || undefined,
      appName: 'DENJXZ12 BET',
    },
    actions: [
      { action: 'open', title: params.actionLabel || 'Ouvrir DENJXZ12 BET' },
      { action: 'close', title: 'Fermer' },
    ],
  });
}

/**
 * Envoie une notification push de test immédiate à un client spécifique
 */
export async function sendTestNotification(
  endpoint: string
): Promise<{
  success: boolean;
  message: string;
  code?: 'NOT_FOUND' | 'VAPID_MISMATCH' | 'SUBSCRIPTION_EXPIRED' | 'NETWORK_ERROR' | 'PUSH_REJECTED';
  statusCode?: number;
}> {
  const sub = subscriptions.find((s) => s.subscription.endpoint === endpoint);
  if (!sub) {
    return {
      success: false,
      code: 'NOT_FOUND',
      message: 'Souscription introuvable pour ce navigateur. Réactivation automatique en cours...',
    };
  }

  const payload = buildPushPayload({
    title: 'DENJXZ12 BET · Alerte Test Active',
    body: "Les notifications flottantes DENJXZ12 BET sont opérationnelles sur cet appareil ! Vous serez alerté même lorsque l'application est fermée.",
    targetUrl: '/?tab=favorites',
    tag: 'denjxz12-test-notification',
    category: 'TEST',
    soundEnabled: sub.soundEnabled !== false,
    vibrationEnabled: sub.vibrationEnabled !== false,
    actionLabel: 'Voir mes favoris',
  });

  try {
    await webpush.sendNotification(sub.subscription, payload, PUSH_OPTIONS);
    return { success: true, message: 'Notification push envoyée avec succès sur votre appareil !' };
  } catch (err: any) {
    const info = classifyPushError(err);
    if (isInvalidOrStalePushStatus(info.statusCode)) {
      removeSubscription(endpoint);
      console.warn(
        `[WebPush] Souscription obsolète nettoyée (HTTP ${info.statusCode}, code=${info.code}).`
      );
    } else {
      console.warn(
        `[WebPush] Échec envoi notification test (${info.code}, HTTP ${info.statusCode ?? 'n/a'}):`,
        err?.message || err
      );
    }
    return {
      success: false,
      code: info.code,
      statusCode: info.statusCode,
      message: info.message,
    };
  }
}

async function dispatchAdminPush(params: {
  audience: 'ALL' | 'USER';
  targetUserId?: string;
  targetUserLabel?: string;
  title: string;
  body: string;
  targetUrl?: string;
  category?: PushNotificationCategory;
  matchId?: string;
  soundEnabled?: boolean;
  vibrationEnabled?: boolean;
  sentBy: string;
  actionLabel?: string;
}): Promise<PushHistoryEntry> {
  const category = params.category || 'ANNOUNCEMENT';
  const targetUrl = sanitizeTargetUrl(params.targetUrl);
  const soundEnabled = params.soundEnabled !== false;
  const vibrationEnabled = params.vibrationEnabled !== false;
  const brandedTitle = formatBrandedTitle(params.title);
  const tag = `denjxz12-admin-${category.toLowerCase()}-${Date.now()}`;

  const targets =
    params.audience === 'USER' && params.targetUserId
      ? subscriptions.filter((s) => s.userId === params.targetUserId)
      : [...subscriptions];

  let webPushSent = 0;
  let webPushFailed = 0;
  const staleEndpoints: string[] = [];

  await Promise.all(
    targets.map(async (sub) => {
      const effectiveSound = soundEnabled && sub.soundEnabled !== false;
      const effectiveVibrate = vibrationEnabled && sub.vibrationEnabled !== false;
      const payload = buildPushPayload({
        title: brandedTitle,
        body: params.body,
        targetUrl,
        tag,
        category,
        matchId: params.matchId,
        soundEnabled: effectiveSound,
        vibrationEnabled: effectiveVibrate,
        actionLabel: params.actionLabel || 'Ouvrir DENJXZ12 BET',
      });

      try {
        await webpush.sendNotification(sub.subscription, payload, PUSH_OPTIONS);
        webPushSent++;
      } catch (err: any) {
        webPushFailed++;
        if (isInvalidOrStalePushStatus(err?.statusCode)) {
          staleEndpoints.push(sub.subscription.endpoint);
        }
      }
    })
  );

  for (const ep of staleEndpoints) {
    removeSubscription(ep);
  }

  const fcmResult = await sendFcmNativeNotifications({
    title: brandedTitle,
    body: params.body,
    targetUrl,
    category,
    matchId: params.matchId,
    soundEnabled,
    vibrationEnabled,
    userId: params.audience === 'USER' ? params.targetUserId : undefined,
  });

  const entry: PushHistoryEntry = {
    id: `push-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    sentAt: new Date().toISOString(),
    sentBy: params.sentBy,
    audience: params.audience,
    targetUserId: params.audience === 'USER' ? params.targetUserId : undefined,
    targetUserLabel: params.targetUserLabel,
    category,
    title: brandedTitle,
    body: params.body,
    targetUrl,
    soundEnabled,
    vibrationEnabled,
    webPushAttempted: targets.length,
    webPushSent,
    webPushFailed,
    fcmAttempted: fcmResult.attempted,
    fcmSent: fcmResult.sent,
    fcmFailed: fcmResult.failed,
  };

  appendHistory(entry);
  return entry;
}

export async function sendAdminBroadcastPush(params: {
  title: string;
  body: string;
  targetUrl?: string;
  category?: PushNotificationCategory;
  matchId?: string;
  soundEnabled?: boolean;
  vibrationEnabled?: boolean;
  sentBy: string;
  actionLabel?: string;
}): Promise<PushHistoryEntry> {
  return dispatchAdminPush({ ...params, audience: 'ALL' });
}

export async function sendAdminUserPush(params: {
  userId: string;
  userLabel?: string;
  title: string;
  body: string;
  targetUrl?: string;
  category?: PushNotificationCategory;
  matchId?: string;
  soundEnabled?: boolean;
  vibrationEnabled?: boolean;
  sentBy: string;
  actionLabel?: string;
}): Promise<PushHistoryEntry> {
  return dispatchAdminPush({
    ...params,
    audience: 'USER',
    targetUserId: params.userId,
    targetUserLabel: params.userLabel,
  });
}

function getMatchStartTimeMs(match: MatchData): number | null {
  if (match.startDate && match.startTime) {
    const [year, month, day] = match.startDate.split('-').map(Number);
    const [hours, mins] = match.startTime.split(':').map(Number);
    if (!isNaN(year) && !isNaN(month) && !isNaN(day) && !isNaN(hours) && !isNaN(mins)) {
      return new Date(year, month - 1, day, hours, mins, 0).getTime();
    }
  }
  if (match.startTime) {
    const parts = match.startTime.split(':').map(Number);
    if (parts.length >= 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
      const now = new Date();
      return new Date(now.getFullYear(), now.getMonth(), now.getDate(), parts[0], parts[1], 0).getTime();
    }
  }
  return null;
}

export async function checkAndSendUpcomingMatchAlerts(
  footballMatches: MatchData[],
  fifaMatches: FifaMatch[] = []
): Promise<{ alertsSent: number }> {
  if (subscriptions.length === 0) return { alertsSent: 0 };

  const now = Date.now();
  let alertsSent = 0;

  const allMatchesMap = new Map<
    string,
    {
      id: string;
      team1: string;
      team2: string;
      league: string;
      startMs: number;
      predictionBadge?: string;
      odd?: number;
    }
  >();

  for (const m of footballMatches) {
    if (m.status === 'UPCOMING') {
      const startMs = getMatchStartTimeMs(m);
      if (startMs) {
        allMatchesMap.set(m.id, {
          id: m.id,
          team1: m.team1,
          team2: m.team2,
          league: m.league,
          startMs,
          predictionBadge: m.prediction?.badge,
          odd: m.prediction?.primaryBetOdd || m.odds?.v1 || 1.85,
        });
      }
    }
  }

  for (const f of fifaMatches) {
    if (f.status === 'UPCOMING') {
      const startMs = f.startTimestamp ? f.startTimestamp * 1000 : null;
      if (startMs) {
        allMatchesMap.set(f.id, {
          id: f.id,
          team1: f.team1,
          team2: f.team2,
          league: f.leagueName,
          startMs,
          predictionBadge: f.prediction?.predictionTip,
          odd: f.prediction?.odd || 1.8,
        });
      }
    }
  }

  for (const sub of subscriptions) {
    for (const matchId of sub.favoritedMatchIds) {
      const match = allMatchesMap.get(matchId);
      if (!match) continue;

      const diffMinutes = (match.startMs - now) / (60 * 1000);
      if (diffMinutes <= 31 && diffMinutes >= 0) {
        const alertKey = `${sub.subscription.endpoint}___${match.id}`;
        if (sentAlertsTracker.has(alertKey)) continue;
        sentAlertsTracker.add(alertKey);

        const roundedMin = Math.max(1, Math.round(diffMinutes));
        const payload = buildPushPayload({
          title: `Coup d'envoi dans ${roundedMin} min · DENJXZ12 BET`,
          body: `${match.team1} vs ${match.team2} (${match.league}) débute bientôt. Analyse : ${match.predictionBadge || 'Disponible'}.`,
          targetUrl: `/?tab=favorites&matchId=${encodeURIComponent(match.id)}`,
          tag: `kickoff-${match.id}`,
          category: 'KICKOFF',
          matchId: match.id,
          soundEnabled: sub.soundEnabled !== false,
          vibrationEnabled: sub.vibrationEnabled !== false,
          actionLabel: 'Voir le match',
        });

        try {
          await webpush.sendNotification(sub.subscription, payload, PUSH_OPTIONS);
          alertsSent++;
        } catch (err: any) {
          console.warn('[WebPush] Échec envoi alerte:', err?.statusCode ?? '', err?.message || err);
          if (isInvalidOrStalePushStatus(err?.statusCode)) {
            removeSubscription(sub.subscription.endpoint);
          }
        }
      }
    }
  }

  return { alertsSent };
}

export async function checkAndSendPeriodicAlerts(
  coupons: any[] = [],
  _matches: MatchData[] = []
): Promise<{ periodicSent: number }> {
  if (subscriptions.length === 0) return { periodicSent: 0 };

  const now = Date.now();
  let periodicSent = 0;

  const topCoupon = coupons.find((c) => c.bookingCode) || coupons[0];
  const couponText = topCoupon
    ? `Coupon 1xBet vérifié code "${topCoupon.bookingCode}" (Cote ${topCoupon.totalOdds || 1.29})`
    : 'Nouveaux pronostics et analyses disponibles';

  for (const sub of subscriptions) {
    const freqMs = (sub.frequencyMinutes || 10) * 60 * 1000;
    const lastSent = sub.lastPeriodicAlertSentAt || 0;

    if (now - lastSent >= freqMs) {
      sub.lastPeriodicAlertSentAt = now;
      saveSubscriptions();

      const payload = buildPushPayload({
        title: 'DENJXZ12 BET : Pronostics & Coupons',
        body: `${couponText}. Touchez pour ouvrir directement les analyses.`,
        targetUrl: '/?tab=coupon',
        tag: `periodic-10min-${Math.floor(now / (10 * 60 * 1000))}`,
        category: 'COUPON',
        soundEnabled: sub.soundEnabled !== false,
        vibrationEnabled: sub.vibrationEnabled !== false,
        actionLabel: 'Voir le coupon',
      });

      try {
        await webpush.sendNotification(sub.subscription, payload, PUSH_OPTIONS);
        periodicSent++;
      } catch (err: any) {
        if (isInvalidOrStalePushStatus(err?.statusCode)) {
          removeSubscription(sub.subscription.endpoint);
        }
      }
    }
  }

  return { periodicSent };
}

export async function sendWelcomeBonusPushNotification(userId: string): Promise<{ sent: number }> {
  if (!userId) return { sent: 0 };

  const title = "Bonus d'inscription · DENJXZ12 BET";
  const body =
    "Bienvenue ! Vous disposez d'1 analyse gratuite unique. Choisissez votre match dans l'accueil pour lancer votre analyse.";

  const targetSubs = subscriptions.filter((s) => s.userId === userId);
  let sent = 0;

  for (const sub of targetSubs) {
    const payload = buildPushPayload({
      title,
      body,
      targetUrl: '/?tab=home',
      tag: `welcome-bonus-${userId}`,
      category: 'WELCOME_BONUS',
      soundEnabled: sub.soundEnabled !== false,
      vibrationEnabled: sub.vibrationEnabled !== false,
      actionLabel: 'Choisir mon match',
    });

    try {
      await webpush.sendNotification(sub.subscription, payload, PUSH_OPTIONS);
      sent++;
    } catch (err: any) {
      if (isInvalidOrStalePushStatus(err?.statusCode)) {
        removeSubscription(sub.subscription.endpoint);
      }
    }
  }

  const fcmRes = await sendFcmNativeNotifications({
    title,
    body,
    targetUrl: '/?tab=home',
    category: 'WELCOME_BONUS',
    userId,
    soundEnabled: true,
    vibrationEnabled: true,
  });

  return { sent: sent + fcmRes.sent };
}
