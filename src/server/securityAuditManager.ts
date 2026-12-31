import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { OWNER_ACCOUNT_ID } from './adminConfig';

const DATA_DIR = path.join(process.cwd(), 'data');
const AUDIT_FILE = path.join(DATA_DIR, 'security_audit_logs.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'security_settings.json');
const MAX_AUDIT_ENTRIES = 600;

export type SecurityAuditSeverity = 'info' | 'warning' | 'critical';

export type SecurityAuditAction =
  | 'OWNER_LOGIN_OK'
  | 'OWNER_LOGIN_FAILED'
  | 'OWNER_STEPUP_OK'
  | 'OWNER_STEPUP_FAILED'
  | 'UNAUTHORIZED_OWNER_ACCESS'
  | 'SPOOF_ATTEMPT_BLOCKED'
  | 'CONVERSATION_LIST_VIEWED'
  | 'CONVERSATION_VIEWED'
  | 'CONVERSATION_REPLIED'
  | 'CONVERSATION_DELETED'
  | 'BROADCAST_SENT'
  | 'PUSH_BROADCAST_SENT'
  | 'DIRECT_MESSAGE_SENT'
  | 'APP_UPDATE_PUBLISHED'
  | 'USER_CREATED'
  | 'USER_STATUS_CHANGED'
  | 'USER_VIP_CHANGED'
  | 'USER_COINS_CHANGED'
  | 'USER_DELETED'
  | 'TEST_ACCOUNTS_PURGED'
  | 'SECURITY_SETTINGS_UPDATED'
  | 'PASSWORD_CHANGED'
  | 'SESSIONS_REVOKED'
  | 'ADMIN_ACTION';

export interface SecurityAuditLogEntry {
  id: string;
  action: SecurityAuditAction;
  severity: SecurityAuditSeverity;
  actorId: string | null;
  actorRole: string | null;
  targetType?: string;
  targetId?: string;
  route?: string;
  method?: string;
  ip?: string;
  userAgent?: string;
  summary: string;
  createdAt: string;
}

export interface OwnerSecuritySettings {
  requireStepUpForSensitiveActions: boolean;
  stepUpTtlMinutes: number;
  updatedAt: string;
  updatedBy: string;
}

const DEFAULT_SECURITY_SETTINGS: OwnerSecuritySettings = {
  requireStepUpForSensitiveActions: true,
  stepUpTtlMinutes: 15,
  updatedAt: new Date().toISOString(),
  updatedBy: OWNER_ACCOUNT_ID,
};

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJsonArray<T>(filePath: string): T[] {
  ensureDataDir();
  if (!fs.existsSync(filePath)) return [];
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  ensureDataDir();
  const payload = JSON.stringify(data, null, 2);
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmp, payload, 'utf8');
    fs.renameSync(tmp, filePath);
  } catch {
    fs.writeFileSync(filePath, payload, 'utf8');
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch {
      // ignore cleanup
    }
  }
}

function sanitizeLogText(value: unknown, maxLen: number): string {
  return String(value ?? '')
    .replace(/[\r\n\t\u0000]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function extractClientIp(headers: Record<string, unknown>, remoteAddress?: string): string {
  const fwd = headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return sanitizeLogText(fwd.split(',')[0], 64);
  }
  return sanitizeLogText(remoteAddress || 'unknown', 64);
}

export function recordSecurityAudit(input: {
  action: SecurityAuditAction;
  severity?: SecurityAuditSeverity;
  actorId?: string | null;
  actorRole?: string | null;
  targetType?: string;
  targetId?: string;
  route?: string;
  method?: string;
  ip?: string;
  userAgent?: string;
  summary: string;
}): SecurityAuditLogEntry {
  const logs = readJsonArray<SecurityAuditLogEntry>(AUDIT_FILE);
  const entry: SecurityAuditLogEntry = {
    id: `aud_${crypto.randomUUID()}`,
    action: input.action,
    severity: input.severity || 'info',
    actorId: input.actorId ? sanitizeLogText(input.actorId, 80) : null,
    actorRole: input.actorRole ? sanitizeLogText(input.actorRole, 24) : null,
    targetType: input.targetType ? sanitizeLogText(input.targetType, 40) : undefined,
    targetId: input.targetId ? sanitizeLogText(input.targetId, 100) : undefined,
    route: input.route ? sanitizeLogText(input.route, 160) : undefined,
    method: input.method ? sanitizeLogText(input.method, 12) : undefined,
    ip: input.ip ? sanitizeLogText(input.ip, 64) : undefined,
    userAgent: input.userAgent ? sanitizeLogText(input.userAgent, 140) : undefined,
    summary: sanitizeLogText(input.summary, 240),
    createdAt: new Date().toISOString(),
  };

  logs.unshift(entry);
  writeJsonAtomic(AUDIT_FILE, logs.slice(0, MAX_AUDIT_ENTRIES));
  return entry;
}

export function getSecurityAuditLogs(limit = 120): SecurityAuditLogEntry[] {
  const safeLimit = Math.max(1, Math.min(300, Math.floor(limit || 120)));
  return readJsonArray<SecurityAuditLogEntry>(AUDIT_FILE).slice(0, safeLimit);
}

export function getSecurityAuditStats(): {
  total: number;
  criticalCount24h: number;
  blockedUnauthorized24h: number;
  conversationAccess24h: number;
} {
  const logs = readJsonArray<SecurityAuditLogEntry>(AUDIT_FILE);
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  let criticalCount24h = 0;
  let blockedUnauthorized24h = 0;
  let conversationAccess24h = 0;

  for (const log of logs) {
    const ts = Date.parse(log.createdAt) || 0;
    if (ts >= cutoff) {
      if (log.severity === 'critical') criticalCount24h += 1;
      if (log.action === 'UNAUTHORIZED_OWNER_ACCESS' || log.action === 'SPOOF_ATTEMPT_BLOCKED') {
        blockedUnauthorized24h += 1;
      }
      if (
        log.action === 'CONVERSATION_LIST_VIEWED' ||
        log.action === 'CONVERSATION_VIEWED' ||
        log.action === 'CONVERSATION_REPLIED'
      ) {
        conversationAccess24h += 1;
      }
    }
  }

  return {
    total: logs.length,
    criticalCount24h,
    blockedUnauthorized24h,
    conversationAccess24h,
  };
}

export function getOwnerSecuritySettings(): OwnerSecuritySettings {
  ensureDataDir();
  if (!fs.existsSync(SETTINGS_FILE)) {
    return { ...DEFAULT_SECURITY_SETTINGS };
  }
  try {
    const raw = fs.readFileSync(SETTINGS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    const ttl = Number(parsed?.stepUpTtlMinutes);
    return {
      requireStepUpForSensitiveActions:
        parsed?.requireStepUpForSensitiveActions !== undefined
          ? Boolean(parsed.requireStepUpForSensitiveActions)
          : true,
      stepUpTtlMinutes: Number.isFinite(ttl) && ttl >= 5 && ttl <= 60 ? Math.round(ttl) : 15,
      updatedAt: typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : DEFAULT_SECURITY_SETTINGS.updatedAt,
      updatedBy: typeof parsed?.updatedBy === 'string' ? parsed.updatedBy : OWNER_ACCOUNT_ID,
    };
  } catch {
    return { ...DEFAULT_SECURITY_SETTINGS };
  }
}

export function updateOwnerSecuritySettings(
  updates: { requireStepUpForSensitiveActions?: boolean; stepUpTtlMinutes?: number },
  actorId: string
): OwnerSecuritySettings {
  const current = getOwnerSecuritySettings();
  const nextTtl =
    updates.stepUpTtlMinutes !== undefined
      ? Math.max(5, Math.min(60, Math.round(Number(updates.stepUpTtlMinutes) || 15)))
      : current.stepUpTtlMinutes;
  const next: OwnerSecuritySettings = {
    requireStepUpForSensitiveActions:
      updates.requireStepUpForSensitiveActions !== undefined
        ? Boolean(updates.requireStepUpForSensitiveActions)
        : current.requireStepUpForSensitiveActions,
    stepUpTtlMinutes: nextTtl,
    updatedAt: new Date().toISOString(),
    updatedBy: actorId,
  };
  writeJsonAtomic(SETTINGS_FILE, next);
  return next;
}

// ==========================================================
// Jetons d'authentification renforcée (Step-Up) du Propriétaire
// ==========================================================
export function createOwnerStepUpToken(
  secret: string,
  ownerUserId: string,
  tokenVersion: number,
  ttlMinutes: number
): { token: string; expiresAt: string } {
  const safeTtlMin = Math.max(5, Math.min(60, Math.round(ttlMinutes || 15)));
  const expMs = Date.now() + safeTtlMin * 60 * 1000;
  const payload = Buffer.from(
    JSON.stringify({
      typ: 'owner_stepup',
      uid: ownerUserId,
      tv: tokenVersion,
      exp: expMs,
      nonce: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return {
    token: `${payload}.${sig}`,
    expiresAt: new Date(expMs).toISOString(),
  };
}

export function verifyOwnerStepUpToken(
  secret: string,
  token: string | undefined,
  expectedOwnerId: string,
  expectedTokenVersion: number
): { valid: boolean; expiresAt?: string } {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return { valid: false };
  }
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [payload, sig] = parts;
  try {
    const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false };
    }
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (decoded?.typ !== 'owner_stepup') return { valid: false };
    if (decoded?.uid !== expectedOwnerId) return { valid: false };
    if (Number(decoded?.tv || 0) !== Number(expectedTokenVersion || 0)) return { valid: false };
    if (!Number.isFinite(decoded?.exp) || Date.now() > Number(decoded.exp)) {
      return { valid: false };
    }
    return { valid: true, expiresAt: new Date(Number(decoded.exp)).toISOString() };
  } catch {
    return { valid: false };
  }
}

// ==========================================================
// Limitation de tentatives (Anti-brute-force) en mémoire
// ==========================================================
const failedAttempts = new Map<string, number[]>();
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 10;

export function isRateLimited(bucketKey: string): boolean {
  const now = Date.now();
  const list = (failedAttempts.get(bucketKey) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (list.length === 0) {
    failedAttempts.delete(bucketKey);
    return false;
  }
  failedAttempts.set(bucketKey, list);
  return list.length >= MAX_FAILED_ATTEMPTS;
}

export function recordFailedAttempt(bucketKey: string): void {
  const now = Date.now();
  const list = (failedAttempts.get(bucketKey) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  list.push(now);
  failedAttempts.set(bucketKey, list);
}

export function clearFailedAttempts(bucketKey: string): void {
  failedAttempts.delete(bucketKey);
}
