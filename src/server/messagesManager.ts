import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const DATA_DIR = path.join(process.cwd(), 'data');
const MESSAGES_FILE = path.join(DATA_DIR, 'user_messages.json');

export const MAX_MESSAGE_LENGTH = 1500;

export interface RealChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'user' | 'admin';
  senderAvatar?: string;
  text: string;
  createdAt: string;
}

export interface UserMessageThread {
  userId: string;
  userName: string;
  userEmail: string;
  userAvatar?: string;
  updatedAt: string;
  unreadByAdmin: number;
  unreadByUser: number;
  messages: RealChatMessage[];
}

export interface SafeSenderProfile {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function sanitizeAvatarUrl(url?: string | null): string | undefined {
  if (!url || typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return trimmed.slice(0, 500);
  }
  return undefined;
}

export function sanitizeMessageText(raw: unknown): { ok: boolean; text: string; error?: string } {
  if (typeof raw !== 'string') {
    return { ok: false, text: '', error: 'Le message doit être un texte valide.' };
  }
  const cleaned = raw.replace(/\r\n/g, '\n').trim();
  if (!cleaned) {
    return { ok: false, text: '', error: 'Veuillez saisir un message avant l’envoi.' };
  }
  if (cleaned.length > MAX_MESSAGE_LENGTH) {
    return {
      ok: false,
      text: '',
      error: `Le message est trop long (maximum ${MAX_MESSAGE_LENGTH} caractères).`,
    };
  }
  return { ok: true, text: cleaned };
}

function readThreads(): UserMessageThread[] {
  ensureDataDir();
  try {
    if (!fs.existsSync(MESSAGES_FILE)) {
      return [];
    }
    const raw = fs.readFileSync(MESSAGES_FILE, 'utf8');
    if (!raw.trim()) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (t): t is UserMessageThread =>
        t &&
        typeof t.userId === 'string' &&
        t.userId.length > 0 &&
        Array.isArray(t.messages)
    );
  } catch (err) {
    console.error('[MessagesManager] Erreur lecture user_messages.json:', err);
    return [];
  }
}

function writeThreads(threads: UserMessageThread[]): void {
  ensureDataDir();
  const payload = JSON.stringify(threads, null, 2);
  try {
    const tmp = `${MESSAGES_FILE}.tmp`;
    fs.writeFileSync(tmp, payload, 'utf8');
    fs.renameSync(tmp, MESSAGES_FILE);
  } catch (err) {
    console.error('[MessagesManager] Erreur écriture atomique:', err);
    fs.writeFileSync(MESSAGES_FILE, payload, 'utf8');
  }
}

function sortThreadsByRecent(threads: UserMessageThread[]): UserMessageThread[] {
  return [...threads].sort((a, b) => {
    const ta = new Date(a.updatedAt).getTime() || 0;
    const tb = new Date(b.updatedAt).getTime() || 0;
    return tb - ta;
  });
}

/**
 * Retourne uniquement le fil réel de l'utilisateur authentifié (vide s'il n'a jamais écrit).
 */
export function getUserOwnThread(user: SafeSenderProfile, markRead = true): UserMessageThread {
  const threads = readThreads();
  const idx = threads.findIndex((t) => t.userId === user.id);

  if (idx === -1) {
    return {
      userId: user.id,
      userName: user.name || 'Utilisateur',
      userEmail: user.email || '',
      userAvatar: sanitizeAvatarUrl(user.avatarUrl),
      updatedAt: '',
      unreadByAdmin: 0,
      unreadByUser: 0,
      messages: [],
    };
  }

  const thread = threads[idx];
  if (markRead && thread.unreadByUser > 0) {
    thread.unreadByUser = 0;
    threads[idx] = thread;
    writeThreads(threads);
  }
  return thread;
}

/**
 * Ajoute un message réel envoyé par un utilisateur authentifié dans son propre fil privé.
 */
export function sendUserMessage(user: SafeSenderProfile, text: string): { thread: UserMessageThread; message: RealChatMessage } {
  const threads = readThreads();
  const now = new Date().toISOString();
  const message: RealChatMessage = {
    id: `msg_${crypto.randomBytes(8).toString('hex')}`,
    senderId: user.id,
    senderName: (user.name || 'Utilisateur').trim().slice(0, 80),
    senderRole: 'user',
    senderAvatar: sanitizeAvatarUrl(user.avatarUrl),
    text,
    createdAt: now,
  };

  const idx = threads.findIndex((t) => t.userId === user.id);
  let thread: UserMessageThread;
  if (idx === -1) {
    thread = {
      userId: user.id,
      userName: message.senderName,
      userEmail: (user.email || '').trim(),
      userAvatar: message.senderAvatar,
      updatedAt: now,
      unreadByAdmin: 1,
      unreadByUser: 0,
      messages: [message],
    };
    threads.push(thread);
  } else {
    thread = threads[idx];
    thread.userName = message.senderName;
    thread.userEmail = (user.email || thread.userEmail || '').trim();
    thread.userAvatar = message.senderAvatar || thread.userAvatar;
    thread.updatedAt = now;
    thread.unreadByAdmin = (thread.unreadByAdmin || 0) + 1;
    thread.messages.push(message);
    threads[idx] = thread;
  }

  writeThreads(threads);
  return { thread, message };
}

/**
 * Liste toutes les vraies conversations utilisateurs pour l'administrateur uniquement.
 */
export function listAllThreadsForAdmin(): { threads: UserMessageThread[]; totalUnread: number } {
  const threads = sortThreadsByRecent(readThreads());
  const totalUnread = threads.reduce((acc, t) => acc + (t.unreadByAdmin || 0), 0);
  return { threads, totalUnread };
}

/**
 * Marque le fil d'un utilisateur comme lu par l'administrateur.
 */
export function markThreadReadByAdmin(targetUserId: string): UserMessageThread | null {
  const cleanId = targetUserId.trim();
  if (!cleanId) return null;
  const threads = readThreads();
  const idx = threads.findIndex((t) => t.userId === cleanId);
  if (idx === -1) return null;
  if (threads[idx].unreadByAdmin > 0) {
    threads[idx].unreadByAdmin = 0;
    writeThreads(threads);
  }
  return threads[idx];
}

/**
 * Ajoute une réponse réelle de l'administrateur dans le fil privé de l'utilisateur concerné.
 */
export function sendAdminReply(
  admin: SafeSenderProfile,
  targetUserId: string,
  text: string
): { thread: UserMessageThread; message: RealChatMessage } | null {
  const cleanId = targetUserId.trim();
  if (!cleanId) return null;

  const threads = readThreads();
  const idx = threads.findIndex((t) => t.userId === cleanId);
  if (idx === -1) {
    return null;
  }

  const now = new Date().toISOString();
  const message: RealChatMessage = {
    id: `msg_${crypto.randomBytes(8).toString('hex')}`,
    senderId: admin.id,
    senderName: (admin.name || 'Administrateur').trim().slice(0, 80),
    senderRole: 'admin',
    senderAvatar: sanitizeAvatarUrl(admin.avatarUrl),
    text,
    createdAt: now,
  };

  const thread = threads[idx];
  thread.updatedAt = now;
  thread.unreadByAdmin = 0;
  thread.unreadByUser = (thread.unreadByUser || 0) + 1;
  thread.messages.push(message);
  threads[idx] = thread;

  writeThreads(threads);
  return { thread, message };
}

/**
 * Supprime un fil réel (réservé à l'administrateur).
 */
export function deleteThreadByAdmin(targetUserId: string): boolean {
  const cleanId = targetUserId.trim();
  if (!cleanId) return false;
  const threads = readThreads();
  const next = threads.filter((t) => t.userId !== cleanId);
  if (next.length === threads.length) return false;
  writeThreads(next);
  return true;
}
