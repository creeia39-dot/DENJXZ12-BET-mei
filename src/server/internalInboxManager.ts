import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { UserAccount } from '../types';

export type InboxCategory = 'admin' | 'support' | 'announcement' | 'update' | 'account';
export type InboxFilterCategory = 'all' | 'admin' | 'support' | 'announcements';

export interface InboxReplyMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'user' | 'admin';
  body: string;
  createdAt: string;
}

export interface StoredInboxMessage {
  id: string;
  category: InboxCategory;
  subject: string;
  body: string;
  senderId: string;
  senderName: string;
  senderRole: 'admin' | 'system';
  /** 'all' for broadcast messages to every user, or 'direct' for a single user */
  targetType: 'direct' | 'all';
  recipientId: string | null;
  recipientName: string | null;
  recipientEmail: string | null;
  allowReply: boolean;
  isImportant: boolean;
  /** Optional external/deep link inside the app (validated relative path only) */
  actionPath?: string;
  actionLabel?: string;
  /** User IDs who have read the current state of this message */
  readBy: string[];
  /** User IDs who deleted this message from their personal inbox */
  deletedBy: string[];
  /** Admin unread flag when a user sends a reply */
  unreadByAdmin: boolean;
  replies: InboxReplyMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface UserInboxMessageView {
  id: string;
  category: InboxCategory;
  subject: string;
  body: string;
  senderName: string;
  senderRole: 'admin' | 'system';
  targetType: 'direct' | 'all';
  allowReply: boolean;
  isImportant: boolean;
  actionPath?: string;
  actionLabel?: string;
  isRead: boolean;
  replies: InboxReplyMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface UserInboxPayload {
  messages: UserInboxMessageView[];
  unreadCount: number;
  countsByCategory: {
    all: number;
    admin: number;
    support: number;
    announcements: number;
  };
  unreadByCategory: {
    all: number;
    admin: number;
    support: number;
    announcements: number;
  };
}

const DATA_DIR = path.join(process.cwd(), 'data');
const INBOX_FILE = path.join(DATA_DIR, 'internal_inbox.json');
const MAX_STORED_MESSAGES = 500;
const MAX_REPLIES_PER_MESSAGE = 100;
const MAX_SUBJECT_LEN = 120;
const MAX_BODY_LEN = 2500;
const MAX_REPLY_LEN = 1500;

const VALID_CATEGORIES = new Set<InboxCategory>([
  'admin',
  'support',
  'announcement',
  'update',
  'account',
]);

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function sanitizeText(input: unknown, maxLen: number): string {
  return String(input ?? '')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, maxLen);
}

function sanitizeActionPath(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || !trimmed.startsWith('/') || trimmed.startsWith('//')) return undefined;
  return trimmed.slice(0, 120);
}

function loadStore(): StoredInboxMessage[] {
  ensureDataDir();
  if (!fs.existsSync(INBOX_FILE)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(INBOX_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveStore(messages: StoredInboxMessage[]): void {
  ensureDataDir();
  const trimmed = messages.slice(0, MAX_STORED_MESSAGES);
  const tmpPath = `${INBOX_FILE}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(trimmed, null, 2), 'utf8');
  fs.renameSync(tmpPath, INBOX_FILE);
}

function isVisibleToUser(msg: StoredInboxMessage, userId: string): boolean {
  if (msg.deletedBy.includes(userId)) return false;
  if (msg.targetType === 'all') return true;
  return msg.recipientId === userId;
}

function matchesFilter(category: InboxCategory, filter: InboxFilterCategory): boolean {
  if (filter === 'all') return true;
  if (filter === 'admin') return category === 'admin' || category === 'account';
  if (filter === 'support') return category === 'support';
  if (filter === 'announcements') return category === 'announcement' || category === 'update';
  return true;
}

function toUserView(msg: StoredInboxMessage, userId: string): UserInboxMessageView {
  return {
    id: msg.id,
    category: msg.category,
    subject: msg.subject,
    body: msg.body,
    senderName: msg.senderName,
    senderRole: msg.senderRole,
    targetType: msg.targetType,
    allowReply: msg.allowReply,
    isImportant: msg.isImportant,
    actionPath: msg.actionPath,
    actionLabel: msg.actionLabel,
    isRead: msg.readBy.includes(userId),
    replies: msg.replies,
    createdAt: msg.createdAt,
    updatedAt: msg.updatedAt,
  };
}

export function getUserInboxPayload(
  userId: string,
  filter: InboxFilterCategory = 'all'
): UserInboxPayload {
  const all = loadStore()
    .filter((m) => isVisibleToUser(m, userId))
    .sort((a, b) => Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt));

  const countsByCategory = { all: all.length, admin: 0, support: 0, announcements: 0 };
  const unreadByCategory = { all: 0, admin: 0, support: 0, announcements: 0 };

  for (const m of all) {
    const isUnread = !m.readBy.includes(userId);
    if (isUnread) unreadByCategory.all += 1;
    if (m.category === 'admin' || m.category === 'account') {
      countsByCategory.admin += 1;
      if (isUnread) unreadByCategory.admin += 1;
    } else if (m.category === 'support') {
      countsByCategory.support += 1;
      if (isUnread) unreadByCategory.support += 1;
    } else {
      countsByCategory.announcements += 1;
      if (isUnread) unreadByCategory.announcements += 1;
    }
  }

  const filtered = all.filter((m) => matchesFilter(m.category, filter));
  return {
    messages: filtered.map((m) => toUserView(m, userId)),
    unreadCount: unreadByCategory.all,
    countsByCategory,
    unreadByCategory,
  };
}

export function getUserUnreadInboxCount(userId: string): number {
  const all = loadStore();
  let count = 0;
  for (const m of all) {
    if (isVisibleToUser(m, userId) && !m.readBy.includes(userId)) {
      count += 1;
    }
  }
  return count;
}

export function markInboxMessageReadForUser(
  userId: string,
  messageId: string
): UserInboxMessageView | null {
  const store = loadStore();
  const msg = store.find((m) => m.id === messageId && isVisibleToUser(m, userId));
  if (!msg) return null;
  if (!msg.readBy.includes(userId)) {
    msg.readBy.push(userId);
    saveStore(store);
  }
  return toUserView(msg, userId);
}

export function markAllInboxMessagesReadForUser(userId: string): number {
  const store = loadStore();
  let changed = 0;
  for (const m of store) {
    if (isVisibleToUser(m, userId) && !m.readBy.includes(userId)) {
      m.readBy.push(userId);
      changed += 1;
    }
  }
  if (changed > 0) saveStore(store);
  return changed;
}

export function deleteInboxMessageForUser(userId: string, messageId: string): boolean {
  const store = loadStore();
  const msg = store.find((m) => m.id === messageId && isVisibleToUser(m, userId));
  if (!msg) return false;
  if (msg.targetType === 'direct') {
    const next = store.filter((m) => m.id !== messageId);
    saveStore(next);
  } else {
    if (!msg.deletedBy.includes(userId)) {
      msg.deletedBy.push(userId);
      saveStore(store);
    }
  }
  return true;
}

export function addUserReplyToInboxMessage(
  user: UserAccount,
  messageId: string,
  rawBody: unknown
): { ok: true; message: UserInboxMessageView } | { ok: false; status: number; error: string } {
  const body = sanitizeText(rawBody, MAX_REPLY_LEN);
  if (!body) {
    return { ok: false, status: 400, error: 'Veuillez saisir votre réponse.' };
  }

  const store = loadStore();
  const msg = store.find((m) => m.id === messageId && isVisibleToUser(m, user.id));
  if (!msg) {
    return { ok: false, status: 404, error: 'Message introuvable.' };
  }
  if (!msg.allowReply) {
    return { ok: false, status: 403, error: 'Les réponses ne sont pas autorisées pour ce message.' };
  }
  if (msg.targetType !== 'direct') {
    return {
      ok: false,
      status: 403,
      error: 'Les réponses privées ne sont pas activées sur les annonces générales.',
    };
  }

  const now = new Date().toISOString();
  msg.replies.push({
    id: `rpl_${crypto.randomUUID()}`,
    senderId: user.id,
    senderName: sanitizeText(user.name, 60) || 'Membre',
    senderRole: 'user',
    body,
    createdAt: now,
  });
  if (msg.replies.length > MAX_REPLIES_PER_MESSAGE) {
    msg.replies = msg.replies.slice(-MAX_REPLIES_PER_MESSAGE);
  }
  msg.unreadByAdmin = true;
  if (!msg.readBy.includes(user.id)) msg.readBy.push(user.id);
  msg.updatedAt = now;
  saveStore(store);

  return { ok: true, message: toUserView(msg, user.id) };
}

export interface CreateInboxMessageInput {
  category?: InboxCategory;
  subject: string;
  body: string;
  senderId: string;
  senderName: string;
  senderRole?: 'admin' | 'system';
  targetType: 'direct' | 'all';
  recipientId?: string | null;
  recipientName?: string | null;
  recipientEmail?: string | null;
  allowReply?: boolean;
  isImportant?: boolean;
  actionPath?: string;
  actionLabel?: string;
}

export function createInboxMessage(
  input: CreateInboxMessageInput
): { ok: true; message: StoredInboxMessage } | { ok: false; error: string } {
  const subject = sanitizeText(input.subject, MAX_SUBJECT_LEN);
  const body = sanitizeText(input.body, MAX_BODY_LEN);
  if (!subject || subject.length < 2) {
    return { ok: false, error: 'Veuillez renseigner un objet valide.' };
  }
  if (!body || body.length < 2) {
    return { ok: false, error: 'Veuillez saisir le contenu du message.' };
  }

  const category: InboxCategory =
    input.category && VALID_CATEGORIES.has(input.category) ? input.category : 'admin';

  if (input.targetType === 'direct' && !input.recipientId) {
    return { ok: false, error: 'Veuillez sélectionner un utilisateur destinataire.' };
  }

  const allowReply = input.targetType === 'direct' ? Boolean(input.allowReply ?? true) : false;
  const now = new Date().toISOString();
  const msg: StoredInboxMessage = {
    id: `msg_${crypto.randomUUID()}`,
    category,
    subject,
    body,
    senderId: input.senderId,
    senderName: sanitizeText(input.senderName, 60) || 'Administration DENJXZ12 BET',
    senderRole: input.senderRole === 'system' ? 'system' : 'admin',
    targetType: input.targetType,
    recipientId: input.targetType === 'direct' ? String(input.recipientId) : null,
    recipientName: input.targetType === 'direct' ? sanitizeText(input.recipientName, 80) || null : null,
    recipientEmail: input.targetType === 'direct' ? sanitizeText(input.recipientEmail, 120) || null : null,
    allowReply,
    isImportant: Boolean(input.isImportant),
    actionPath: sanitizeActionPath(input.actionPath),
    actionLabel: sanitizeText(input.actionLabel, 40) || undefined,
    readBy: [],
    deletedBy: [],
    unreadByAdmin: false,
    replies: [],
    createdAt: now,
    updatedAt: now,
  };

  const store = loadStore();
  store.unshift(msg);
  saveStore(store);
  return { ok: true, message: msg };
}

export function listAllInboxMessagesForAdmin(): StoredInboxMessage[] {
  return loadStore().sort((a, b) => {
    if (a.unreadByAdmin !== b.unreadByAdmin) return a.unreadByAdmin ? -1 : 1;
    return Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt);
  });
}

export function addAdminReplyToInboxMessage(
  adminUser: UserAccount,
  messageId: string,
  rawBody: unknown
): { ok: true; message: StoredInboxMessage } | { ok: false; status: number; error: string } {
  const body = sanitizeText(rawBody, MAX_REPLY_LEN);
  if (!body) {
    return { ok: false, status: 400, error: 'Veuillez saisir votre réponse.' };
  }

  const store = loadStore();
  const msg = store.find((m) => m.id === messageId);
  if (!msg) {
    return { ok: false, status: 404, error: 'Message introuvable.' };
  }

  const now = new Date().toISOString();
  msg.replies.push({
    id: `rpl_${crypto.randomUUID()}`,
    senderId: adminUser.id,
    senderName: sanitizeText(adminUser.name, 60) || 'Administrateur DENJXZ12 BET',
    senderRole: 'admin',
    body,
    createdAt: now,
  });
  if (msg.replies.length > MAX_REPLIES_PER_MESSAGE) {
    msg.replies = msg.replies.slice(-MAX_REPLIES_PER_MESSAGE);
  }
  msg.unreadByAdmin = false;
  // Re-mark unread for recipient so the red envelope counter increments
  if (msg.recipientId) {
    msg.readBy = msg.readBy.filter((id) => id !== msg.recipientId);
  }
  msg.updatedAt = now;
  saveStore(store);
  return { ok: true, message: msg };
}

export function deleteInboxMessageByAdmin(messageId: string): boolean {
  const store = loadStore();
  const next = store.filter((m) => m.id !== messageId);
  if (next.length === store.length) return false;
  saveStore(next);
  return true;
}

export function markInboxMessageReadByAdmin(messageId: string): StoredInboxMessage | null {
  const store = loadStore();
  const msg = store.find((m) => m.id === messageId);
  if (!msg) return null;
  if (msg.unreadByAdmin) {
    msg.unreadByAdmin = false;
    saveStore(store);
  }
  return msg;
}
