import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const DATA_DIR = path.join(process.cwd(), 'data');
const FCM_TOKENS_FILE = path.join(DATA_DIR, 'fcm_tokens.json');

export const ANDROID_HEADS_UP_CHANNEL_ID = 'denjxz12_heads_up_high';

export interface FcmTokenRecord {
  token: string;
  userId?: string;
  platform: 'android' | 'ios' | 'web';
  deviceLabel?: string;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  registeredAt: number;
  lastActive: number;
}

interface ServiceAccountCreds {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}

let cachedAccessToken: { token: string; expiresAt: number } | null = null;

function ensureTokensFile(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(FCM_TOKENS_FILE)) {
    fs.writeFileSync(FCM_TOKENS_FILE, '[]', 'utf8');
  }
}

function readFcmTokens(): FcmTokenRecord[] {
  try {
    ensureTokensFile();
    const raw = fs.readFileSync(FCM_TOKENS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeFcmTokens(records: FcmTokenRecord[]): void {
  try {
    ensureTokensFile();
    fs.writeFileSync(FCM_TOKENS_FILE, JSON.stringify(records, null, 2), 'utf8');
  } catch (err) {
    console.warn('[FCM] Impossible de sauvegarder les tokens:', err);
  }
}

function loadServiceAccountFromEnv(): ServiceAccountCreds | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.project_id && parsed?.client_email && parsed?.private_key) {
      return {
        project_id: String(parsed.project_id),
        client_email: String(parsed.client_email),
        private_key: String(parsed.private_key).replace(/\\n/g, '\n'),
        token_uri: parsed.token_uri || 'https://oauth2.googleapis.com/token',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getFcmAccessToken(creds: ServiceAccountCreds): Promise<string> {
  if (cachedAccessToken && Date.now() < cachedAccessToken.expiresAt - 60_000) {
    return cachedAccessToken.token;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: creds.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: creds.token_uri || 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const unsigned = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  const signature = base64UrlEncode(signer.sign(creds.private_key));
  const assertion = `${unsigned}.${signature}`;

  const tokenRes = await fetch(creds.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  if (!tokenRes.ok) {
    throw new Error(`FCM OAuth token error: HTTP ${tokenRes.status}`);
  }
  const tokenJson = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
  if (!tokenJson.access_token) {
    throw new Error('FCM OAuth token manquant');
  }
  cachedAccessToken = {
    token: tokenJson.access_token,
    expiresAt: Date.now() + (Number(tokenJson.expires_in) || 3500) * 1000,
  };
  return tokenJson.access_token;
}

export function getFcmBridgeStatus(): {
  configured: boolean;
  projectId: string | null;
  nativeTokensCount: number;
  channelId: string;
} {
  const creds = loadServiceAccountFromEnv();
  const tokens = readFcmTokens();
  return {
    configured: Boolean(creds),
    projectId: creds?.project_id || null,
    nativeTokensCount: tokens.length,
    channelId: ANDROID_HEADS_UP_CHANNEL_ID,
  };
}

export function registerFcmToken(input: {
  token: string;
  userId?: string;
  platform?: 'android' | 'ios' | 'web';
  deviceLabel?: string;
  soundEnabled?: boolean;
  vibrationEnabled?: boolean;
}): FcmTokenRecord {
  const tokens = readFcmTokens();
  const now = Date.now();
  const idx = tokens.findIndex((t) => t.token === input.token);

  if (idx >= 0) {
    tokens[idx] = {
      ...tokens[idx],
      userId: input.userId || tokens[idx].userId,
      platform: input.platform || tokens[idx].platform,
      deviceLabel: input.deviceLabel || tokens[idx].deviceLabel,
      soundEnabled: typeof input.soundEnabled === 'boolean' ? input.soundEnabled : tokens[idx].soundEnabled,
      vibrationEnabled:
        typeof input.vibrationEnabled === 'boolean' ? input.vibrationEnabled : tokens[idx].vibrationEnabled,
      lastActive: now,
    };
    writeFcmTokens(tokens);
    return tokens[idx];
  }

  const record: FcmTokenRecord = {
    token: input.token,
    userId: input.userId,
    platform: input.platform || 'android',
    deviceLabel: input.deviceLabel,
    soundEnabled: input.soundEnabled !== false,
    vibrationEnabled: input.vibrationEnabled !== false,
    registeredAt: now,
    lastActive: now,
  };
  tokens.push(record);
  writeFcmTokens(tokens);
  return record;
}

export function removeFcmToken(token: string): void {
  const tokens = readFcmTokens();
  const next = tokens.filter((t) => t.token !== token);
  if (next.length !== tokens.length) {
    writeFcmTokens(next);
  }
}

export function getFcmUserIds(): string[] {
  const tokens = readFcmTokens();
  return Array.from(new Set(tokens.map((t) => t.userId).filter((id): id is string => Boolean(id))));
}

/**
 * Envoie une notification native Android Heads-Up via FCM HTTP v1 si
 * FIREBASE_SERVICE_ACCOUNT_JSON est configuré côté serveur.
 */
export async function sendFcmNativeNotifications(params: {
  title: string;
  body: string;
  targetUrl: string;
  category?: string;
  matchId?: string;
  soundEnabled?: boolean;
  vibrationEnabled?: boolean;
  userId?: string;
}): Promise<{ attempted: number; sent: number; failed: number; configured: boolean }> {
  const creds = loadServiceAccountFromEnv();
  if (!creds) {
    return { attempted: 0, sent: 0, failed: 0, configured: false };
  }

  const allTokens = readFcmTokens();
  const targets = params.userId
    ? allTokens.filter((t) => t.userId === params.userId)
    : allTokens;
  if (targets.length === 0) {
    return { attempted: 0, sent: 0, failed: 0, configured: true };
  }

  let accessToken: string;
  try {
    accessToken = await getFcmAccessToken(creds);
  } catch (err) {
    console.warn('[FCM] Impossible d’obtenir le token OAuth:', err);
    return { attempted: targets.length, sent: 0, failed: targets.length, configured: true };
  }

  let sent = 0;
  let failed = 0;
  const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(creds.project_id)}/messages:send`;

  for (const target of targets) {
    const playSound = params.soundEnabled !== false && target.soundEnabled !== false;
    const vibrate = params.vibrationEnabled !== false && target.vibrationEnabled !== false;

    const messagePayload = {
      message: {
        token: target.token,
        notification: {
          title: params.title,
          body: params.body,
        },
        data: {
          url: params.targetUrl || '/?tab=home',
          category: params.category || 'ANNOUNCEMENT',
          matchId: params.matchId || '',
          appName: 'DENJXZ12 BET',
        },
        android: {
          priority: 'HIGH',
          ttl: '86400s',
          notification: {
            channel_id: ANDROID_HEADS_UP_CHANNEL_ID,
            notification_priority: 'PRIORITY_MAX',
            visibility: 'PUBLIC',
            default_sound: playSound,
            default_vibrate_timings: vibrate,
            sound: playSound ? 'default' : undefined,
            icon: 'ic_denjxz12_notification',
            color: '#0B204A',
          },
        },
      },
    };

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(messagePayload),
      });
      if (res.ok) {
        sent++;
      } else {
        failed++;
        if (res.status === 404 || res.status === 400) {
          removeFcmToken(target.token);
        }
      }
    } catch {
      failed++;
    }
  }

  return { attempted: targets.length, sent, failed, configured: true };
}
