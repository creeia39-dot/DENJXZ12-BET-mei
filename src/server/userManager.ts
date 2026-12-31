import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { UserAccount, UserStatus } from '../types';
import { ADMIN_EMAIL, OWNER_ACCOUNT_ID, isOwnerId } from './adminConfig';

const DATA_DIR = path.join(process.cwd(), 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const DELETED_USERS_FILE = path.join(DATA_DIR, 'deleted_users.json');

// Assurer l'existence du dossier data
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export interface StoredUser extends UserAccount {
  passwordHash?: string;
}

// ==========================================================
// Hachage sécurisé des mots de passe (scrypt + sel aléatoire)
// ==========================================================
export function hashPassword(plainPassword: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function isScryptHash(stored?: string): boolean {
  return typeof stored === 'string' && stored.startsWith('scrypt:') && stored.split(':').length === 3;
}

export function verifyPasswordMatch(plainPassword: string, storedHash?: string): boolean {
  if (!plainPassword || !storedHash) return false;
  if (isScryptHash(storedHash)) {
    const [, salt, hashHex] = storedHash.split(':');
    if (!salt || !hashHex) return false;
    try {
      const derived = crypto.scryptSync(plainPassword, salt, 64);
      const expected = Buffer.from(hashHex, 'hex');
      if (derived.length !== expected.length) return false;
      return crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }
  // Rétrocompatibilité temporaire avec les anciens mots de passe non hachés :
  // comparaison à temps constant puis migration immédiate en scrypt lors d'une connexion réussie.
  const a = Buffer.from(String(plainPassword), 'utf8');
  const b = Buffer.from(String(storedHash), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Initialisation avec le compte PROPRIÉTAIRE unique (aucun mot de passe en clair codé en dur si absent)
export const DEFAULT_USERS: StoredUser[] = [
  {
    id: OWNER_ACCOUNT_ID,
    email: ADMIN_EMAIL,
    name: 'DENJXZ12 (Propriétaire)',
    avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
    authProvider: 'email',
    status: 'ACTIVE',
    isOnline: false,
    analysisCoins: -1,
    isUnlimited: true,
    isVip: true,
    vipExpiresAt: null,
    vipPlan: 'Propriétaire Unique Illimité',
    role: 'OWNER',
    tokenVersion: 1,
    createdAt: '2026-10-09T07:25:18.774Z',
    lastLoginAt: '2026-10-23T16:55:00.000Z',
    planPurchased: 'Propriétaire Unique Illimité',
    phoneOrWhatsApp: '+2250500075055',
  },
];

let lastGoodUsersCache: StoredUser[] | null = null;

function sanitizeAccountForOutput(u: StoredUser): UserAccount {
  const { passwordHash: _removed, ...safeUser } = u;
  // Garantie absolue : seul OWNER_ACCOUNT_ID peut porter le rôle OWNER en sortie
  const normalizedRole = isOwnerId(safeUser.id)
    ? 'OWNER'
    : String(safeUser.role || '').toUpperCase() === 'OWNER'
    ? 'user'
    : safeUser.role || 'user';
  return {
    ...safeUser,
    role: normalizedRole,
    tokenVersion: Number(safeUser.tokenVersion || 1),
    isOnline: safeUser.isOnline === true,
  };
}

/**
 * Lecture sécurisée et robuste des utilisateurs persistés
 */
function readUsers(): StoredUser[] {
  try {
    if (!fs.existsSync(USERS_FILE)) {
      if (lastGoodUsersCache && lastGoodUsersCache.length > 0) {
        writeUsers(lastGoodUsersCache);
        return lastGoodUsersCache;
      }
      writeUsers(DEFAULT_USERS);
      return [...DEFAULT_USERS];
    }
    const raw = fs.readFileSync(USERS_FILE, 'utf8');
    if (!raw || !raw.trim()) {
      if (lastGoodUsersCache && lastGoodUsersCache.length > 0) {
        writeUsers(lastGoodUsersCache);
        return lastGoodUsersCache;
      }
      writeUsers(DEFAULT_USERS);
      return [...DEFAULT_USERS];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      if (lastGoodUsersCache && lastGoodUsersCache.length > 0) {
        writeUsers(lastGoodUsersCache);
        return lastGoodUsersCache;
      }
      writeUsers(DEFAULT_USERS);
      return [...DEFAULT_USERS];
    }

    let dirty = false;

    // Assurer la présence du compte propriétaire unique identifié par OWNER_ACCOUNT_ID
    const hasOwner = parsed.some((u: StoredUser) => isOwnerId(u.id));
    if (!hasOwner) {
      parsed.unshift({ ...DEFAULT_USERS[0] });
      dirty = true;
    }

    const nowMs = Date.now();
    for (const u of parsed as StoredUser[]) {
      // Garantie absolue : SEUL OWNER_ACCOUNT_ID détient le rôle OWNER.
      // Tout autre compte qui aurait reçu 'OWNER' ou 'SUPER_ADMIN' est rétrogradé immédiatement.
      if (isOwnerId(u.id)) {
        if (u.role !== 'OWNER') {
          u.role = 'OWNER';
          dirty = true;
        }
        if (u.status !== 'ACTIVE') {
          u.status = 'ACTIVE';
          dirty = true;
        }
        if (!u.tokenVersion || u.tokenVersion < 1) {
          u.tokenVersion = 1;
          dirty = true;
        }
      } else {
        const r = String(u.role || '').toUpperCase();
        if (r === 'OWNER' || r === 'SUPER_ADMIN') {
          u.role = 'user';
          dirty = true;
        }
        if (!u.tokenVersion || u.tokenVersion < 1) {
          u.tokenVersion = 1;
          dirty = true;
        }
      }

      if (u.status === 'PENDING') {
        u.status = 'ACTIVE';
        dirty = true;
      }
      if (syncUserVipExpiration(u, nowMs)) {
        dirty = true;
      }
    }

    lastGoodUsersCache = parsed.map((u: StoredUser) => ({ ...u }));
    if (dirty) {
      writeUsers(parsed);
    }

    return parsed;
  } catch (err) {
    console.error('[UserManager] Erreur lecture users.json:', err);
    if (lastGoodUsersCache && lastGoodUsersCache.length > 0) {
      return lastGoodUsersCache.map((u) => ({ ...u }));
    }
    return [...DEFAULT_USERS];
  }
}

/**
 * Vérifie si un abonnement VIP a expiré et désactive automatiquement l'accès si dépassé
 */
export function syncUserVipExpiration(user: StoredUser, nowMs: number = Date.now()): boolean {
  if (isOwnerId(user.id)) {
    if (!user.isVip || !user.isUnlimited || user.vipExpiresAt !== null) {
      user.isVip = true;
      user.isUnlimited = true;
      user.vipExpiresAt = null;
      return true;
    }
    return false;
  }

  if (user.isVip === undefined && user.isUnlimited === true) {
    user.isVip = true;
    return true;
  }

  if (user.vipExpiresAt) {
    const expMs = new Date(user.vipExpiresAt).getTime();
    if (!isNaN(expMs) && expMs <= nowMs) {
      if (user.isVip !== false || user.isUnlimited !== false) {
        user.isVip = false;
        user.isUnlimited = false;
        if (user.analysisCoins === -1) {
          user.analysisCoins = 0;
        }
        return true;
      }
    }
  }

  return false;
}

/**
 * Écriture atomique et sûre avec nom temporaire unique pour éviter toute collision concurrente
 */
function writeUsers(users: StoredUser[]): void {
  const snapshot = users.map((u) => ({ ...u }));
  lastGoodUsersCache = snapshot;
  const serialized = JSON.stringify(snapshot, null, 2);
  const tempFile = `${USERS_FILE}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  try {
    fs.writeFileSync(tempFile, serialized, 'utf8');
    fs.renameSync(tempFile, USERS_FILE);
  } catch (err) {
    console.error('[UserManager] Erreur écriture users.json:', err);
    try {
      if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
    } catch {
      // ignore cleanup
    }
    try {
      fs.writeFileSync(USERS_FILE, serialized, 'utf8');
    } catch (e) {
      console.error('[UserManager] Erreur critique fallback écriture users.json:', e);
    }
  }
}

const LEGACY_TEST_IDS = [
  'google-amadou-diallo',
  'user-ibrahim-traore',
  'google-koffi-serge',
  'user-moussa-fofana',
  'google-abdoulaye-kone',
  'user-patrick-yao',
  'google-bakary-sissoko',
  'user-mamadou-diop',
  'google-tidiane-ba',
  'google-ibrahim-sangare',
];

export function isTestAccount(u: { id?: string; email?: string; name?: string }): boolean {
  const id = (u.id || '').toLowerCase();
  const email = (u.email || '').toLowerCase().trim();

  if (isOwnerId(u.id)) return false;
  if (!email) return true;
  if (LEGACY_TEST_IDS.includes(id) || id.startsWith('mock-') || id.startsWith('test-')) return true;
  if (/^test[-_.\d]*@/i.test(email) || /@test\./i.test(email) || /@example\.com$/i.test(email)) return true;
  return false;
}

function readDeletedMarkers(): { ids: string[]; emails: string[] } {
  try {
    if (fs.existsSync(DELETED_USERS_FILE)) {
      const raw = fs.readFileSync(DELETED_USERS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      return {
        ids: Array.isArray(parsed?.ids) ? parsed.ids : [],
        emails: Array.isArray(parsed?.emails) ? parsed.emails : [],
      };
    }
  } catch {
    // ignore
  }
  return { ids: [], emails: [] };
}

function writeDeletedMarkers(markers: { ids: string[]; emails: string[] }): void {
  try {
    fs.writeFileSync(DELETED_USERS_FILE, JSON.stringify(markers, null, 2), 'utf8');
  } catch {
    // ignore
  }
}

function markUserDeleted(userId?: string, email?: string): void {
  if (isOwnerId(userId)) return; // Le propriétaire ne peut jamais être marqué supprimé
  const markers = readDeletedMarkers();
  if (userId && !markers.ids.includes(userId)) markers.ids.push(userId);
  if (email) {
    const cleanEmail = email.trim().toLowerCase();
    if (!markers.emails.includes(cleanEmail)) markers.emails.push(cleanEmail);
  }
  writeDeletedMarkers(markers);
}

function unmarkUserDeleted(userId?: string, email?: string): void {
  const markers = readDeletedMarkers();
  const cleanEmail = email ? email.trim().toLowerCase() : '';
  const nextIds = userId ? markers.ids.filter((id) => id !== userId) : markers.ids;
  const nextEmails = cleanEmail ? markers.emails.filter((e) => e !== cleanEmail) : markers.emails;
  if (nextIds.length !== markers.ids.length || nextEmails.length !== markers.emails.length) {
    writeDeletedMarkers({ ids: nextIds, emails: nextEmails });
  }
}

export function isUserDeletedByAdmin(userId?: string, email?: string): boolean {
  if (isOwnerId(userId)) return false;
  const markers = readDeletedMarkers();
  if (userId && markers.ids.includes(userId)) return true;
  if (email && markers.emails.includes(email.trim().toLowerCase())) return true;
  return false;
}

/**
 * Retourne TOUS les utilisateurs réels inscrits (sans mots de passe ni comptes de test)
 */
export function getAllUsers(): UserAccount[] {
  const users = readUsers();
  return users.filter((u) => !isTestAccount(u)).map(sanitizeAccountForOutput);
}

export function getUserById(id: string): UserAccount | null {
  if (!id) return null;
  const users = readUsers();
  const u = users.find((x) => x.id === id);
  if (!u) return null;
  return sanitizeAccountForOutput(u);
}

export function getUserByEmail(email: string): UserAccount | null {
  if (!email) return null;
  const normalized = email.trim().toLowerCase();
  const users = readUsers();
  const u = users.find((x) => (x.email || '').trim().toLowerCase() === normalized);
  if (!u) return null;
  return sanitizeAccountForOutput(u);
}

export function getUserTokenVersion(userId: string): number {
  const users = readUsers();
  const u = users.find((x) => x.id === userId);
  return Number(u?.tokenVersion || 1);
}

export function isUserPasswordScryptHashed(userId: string): boolean {
  const users = readUsers();
  const u = users.find((x) => x.id === userId);
  return isScryptHash(u?.passwordHash);
}

export function verifyUserPassword(userId: string, plainPassword: string): boolean {
  if (!userId || !plainPassword) return false;
  const users = readUsers();
  const u = users.find((x) => x.id === userId);
  if (!u || !u.passwordHash) return false;
  const matched = verifyPasswordMatch(plainPassword, u.passwordHash);
  if (matched && !isScryptHash(u.passwordHash)) {
    u.passwordHash = hashPassword(plainPassword);
    writeUsers(users);
  }
  return matched;
}

export function updateUserPassword(userId: string, newPlainPassword: string): { tokenVersion: number } {
  const clean = String(newPlainPassword || '');
  if (clean.length < 6) {
    throw new Error('Le mot de passe doit contenir au moins 6 caractères.');
  }
  const users = readUsers();
  const u = users.find((x) => x.id === userId);
  if (!u) {
    throw new Error('Utilisateur non trouvé.');
  }
  u.passwordHash = hashPassword(clean);
  u.tokenVersion = Number(u.tokenVersion || 1) + 1;
  writeUsers(users);
  return { tokenVersion: u.tokenVersion };
}

export function incrementUserTokenVersion(userId: string): number {
  const users = readUsers();
  const u = users.find((x) => x.id === userId);
  if (!u) {
    throw new Error('Utilisateur non trouvé.');
  }
  u.tokenVersion = Number(u.tokenVersion || 1) + 1;
  writeUsers(users);
  return u.tokenVersion;
}

/**
 * Inscription d'un nouvel utilisateur normal (rôle strictement 'user').
 * Refuse toute prise de contrôle d'un compte existant (y compris du propriétaire).
 */
export function registerUser(
  email: string,
  plainPassword: string,
  name: string,
  phoneOrWhatsApp?: string,
  options?: { allowExistingReturn?: boolean }
): UserAccount {
  const users = readUsers();
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error('Adresse e-mail invalide.');
  }
  if (!plainPassword || String(plainPassword).length < 4) {
    throw new Error('Veuillez choisir un mot de passe d’au moins 4 caractères.');
  }

  const existing = users.find((x) => x.email.toLowerCase() === normalizedEmail);
  if (existing) {
    if (options?.allowExistingReturn && !isOwnerId(existing.id)) {
      return sanitizeAccountForOutput(existing);
    }
    throw new Error('Un compte existe déjà avec cet e-mail. Veuillez vous connecter.');
  }

  // Sécurité : l'inscription ne peut JAMAIS créer un compte OWNER ou admin
  const newUser: StoredUser = {
    id: `user-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    email: normalizedEmail,
    name: String(name || '').trim() || 'Utilisateur DENJXZ12',
    authProvider: 'email',
    passwordHash: hashPassword(String(plainPassword)),
    status: 'ACTIVE',
    isOnline: true,
    analysisCoins: 0,
    isUnlimited: false,
    isVip: false,
    vipExpiresAt: null,
    role: 'user',
    tokenVersion: 1,
    createdAt: new Date().toISOString(),
    lastLoginAt: new Date().toISOString(),
    phoneOrWhatsApp: phoneOrWhatsApp?.trim() || undefined,
  };

  users.push(newUser);
  writeUsers(users);
  unmarkUserDeleted(newUser.id, normalizedEmail);

  return sanitizeAccountForOutput(newUser);
}

/**
 * Connexion d'un utilisateur existant avec vérification stricte du mot de passe.
 * Migre automatiquement les anciens mots de passe en scrypt salé après vérification réussie.
 */
export function loginUser(email: string, plainPassword: string): UserAccount {
  const users = readUsers();
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const user = users.find((x) => (x.email || '').trim().toLowerCase() === normalizedEmail);

  if (!user) {
    throw new Error('Identifiants incorrects. Aucun compte trouvé avec cet e-mail.');
  }

  if (!user.passwordHash) {
    throw new Error('Ce compte utilise une autre méthode de connexion ou n’a pas encore de mot de passe défini.');
  }

  if (!verifyPasswordMatch(String(plainPassword || ''), user.passwordHash)) {
    throw new Error('Mot de passe incorrect.');
  }

  if (!isOwnerId(user.id) && user.status === 'SUSPENDED') {
    throw new Error("Ce compte a été suspendu par le propriétaire.");
  }

  // Migration transparente vers scrypt + sel aléatoire
  if (!isScryptHash(user.passwordHash)) {
    user.passwordHash = hashPassword(String(plainPassword));
  }

  syncUserVipExpiration(user);
  if (user.status === 'PENDING') {
    user.status = 'ACTIVE';
  }
  user.isOnline = true;
  user.lastLoginAt = new Date().toISOString();
  writeUsers(users);
  unmarkUserDeleted(user.id, normalizedEmail);

  return sanitizeAccountForOutput(user);
}

/**
 * Connexion / inscription rapide :
 * SÉCURITÉ STRICTE :
 * - Ne peut JAMAIS accéder au compte propriétaire (OWNER_ACCOUNT_ID) ni à un compte déjà protégé par mot de passe.
 * - Ne crée et n'attribue JAMAIS le rôle OWNER ou admin.
 */
export function loginWithGoogle(email: string, name: string, avatarUrl?: string): UserAccount {
  const users = readUsers();
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error('Adresse e-mail non valide.');
  }

  const existing = users.find((x) => (x.email || '').trim().toLowerCase() === normalizedEmail);
  if (existing) {
    if (isOwnerId(existing.id) || existing.role === 'OWNER' || existing.role === 'admin') {
      throw new Error('Le compte propriétaire exige une connexion sécurisée par mot de passe.');
    }
    if (existing.passwordHash) {
      throw new Error('Ce compte est protégé par mot de passe. Veuillez vous connecter avec votre e-mail et mot de passe.');
    }
    if (existing.status === 'SUSPENDED') {
      throw new Error("Ce compte a été suspendu par le propriétaire.");
    }
    if (existing.status === 'PENDING') {
      existing.status = 'ACTIVE';
    }
    existing.isOnline = true;
    existing.lastLoginAt = new Date().toISOString();
    if (avatarUrl && !existing.avatarUrl) {
      existing.avatarUrl = avatarUrl;
    }
    if (name && name !== 'Utilisateur Google' && !existing.name) {
      existing.name = name;
    }
    syncUserVipExpiration(existing);
    writeUsers(users);
    unmarkUserDeleted(existing.id, normalizedEmail);
    return sanitizeAccountForOutput(existing);
  }

  const created: StoredUser = {
    id: `google-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    email: normalizedEmail,
    name: String(name || '').trim() || 'Utilisateur Google',
    avatarUrl: avatarUrl || '',
    authProvider: 'google',
    status: 'ACTIVE',
    isOnline: true,
    analysisCoins: 0,
    isUnlimited: false,
    isVip: false,
    vipExpiresAt: null,
    role: 'user',
    tokenVersion: 1,
    createdAt: new Date().toISOString(),
    lastLoginAt: new Date().toISOString(),
  };
  users.push(created);
  writeUsers(users);
  unmarkUserDeleted(created.id, normalizedEmail);
  return sanitizeAccountForOutput(created);
}

/**
 * Déconnexion : met fin à la présence en ligne sans supprimer le compte ni ses données.
 */
export function logoutUser(userId: string): boolean {
  if (!userId) return false;
  const users = readUsers();
  const user = users.find((x) => x.id === userId);
  if (!user) return false;
  user.isOnline = false;
  writeUsers(users);
  return true;
}

export function setUserOnline(userId: string, isOnline: boolean): boolean {
  if (!userId) return false;
  const users = readUsers();
  const user = users.find((x) => x.id === userId);
  if (!user) return false;
  user.isOnline = isOnline;
  if (isOnline) {
    user.lastLoginAt = new Date().toISOString();
  }
  writeUsers(users);
  return true;
}

export function updateUserStatus(userId: string, newStatus: UserStatus): UserAccount {
  if (isOwnerId(userId)) {
    throw new Error('Le compte propriétaire unique ne peut pas être suspendu ou modifié.');
  }
  const users = readUsers();
  const user = users.find((x) => x.id === userId);
  if (!user) {
    throw new Error('Utilisateur non trouvé.');
  }

  user.status = newStatus;
  if (newStatus === 'SUSPENDED') {
    user.tokenVersion = Number(user.tokenVersion || 1) + 1;
    user.isOnline = false;
  }
  writeUsers(users);
  return sanitizeAccountForOutput(user);
}

export function updateUserCoins(
  userId: string,
  coins: number,
  isUnlimited: boolean = false,
  planPurchased?: string
): UserAccount {
  const users = readUsers();
  const user = users.find((x) => x.id === userId);
  if (!user) {
    throw new Error('Utilisateur non trouvé.');
  }

  user.analysisCoins = isUnlimited ? -1 : coins;
  user.isUnlimited = isUnlimited;
  if (isUnlimited) {
    user.isVip = true;
    user.vipActivatedAt = new Date().toISOString();
    user.vipPlan = planPurchased || 'VIP Illimité';
  }
  if (planPurchased) user.planPurchased = planPurchased;
  if (user.status === 'PENDING') user.status = 'ACTIVE';

  writeUsers(users);
  return sanitizeAccountForOutput(user);
}

export function setUserVipAccess(
  userId: string,
  options: {
    isVip: boolean;
    durationDays?: number | null;
    vipExpiresAt?: string | null;
    vipPlan?: string;
  }
): UserAccount {
  const users = readUsers();
  const user = users.find((x) => x.id === userId);
  if (!user) {
    throw new Error('Utilisateur non trouvé.');
  }
  if (isOwnerId(user.id)) {
    return sanitizeAccountForOutput(user);
  }

  const now = new Date();
  if (options.isVip) {
    let resolvedExpiry: string | null = null;
    if (options.vipExpiresAt !== undefined) {
      if (options.vipExpiresAt === null || options.vipExpiresAt === '') {
        resolvedExpiry = null;
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(options.vipExpiresAt.trim())) {
        resolvedExpiry = `${options.vipExpiresAt.trim()}T23:59:59.999Z`;
      } else {
        const parsed = new Date(options.vipExpiresAt);
        if (isNaN(parsed.getTime())) {
          throw new Error("Date d'expiration VIP invalide.");
        }
        resolvedExpiry = parsed.toISOString();
      }
    } else if (typeof options.durationDays === 'number' && options.durationDays > 0) {
      resolvedExpiry = new Date(now.getTime() + options.durationDays * 86400000).toISOString();
    }

    user.isVip = true;
    user.isUnlimited = true;
    user.analysisCoins = -1;
    user.vipExpiresAt = resolvedExpiry;
    user.vipActivatedAt = now.toISOString();
    user.vipPlan =
      options.vipPlan ||
      (typeof options.durationDays === 'number' && options.durationDays > 0
        ? `Pass VIP ${options.durationDays} jours`
        : resolvedExpiry
        ? `VIP jusqu'au ${new Date(resolvedExpiry).toLocaleDateString('fr-FR')}`
        : 'VIP Illimité');
    user.planPurchased = user.vipPlan;
    if (user.status === 'PENDING') {
      user.status = 'ACTIVE';
    }
  } else {
    user.isVip = false;
    user.isUnlimited = false;
    user.analysisCoins = 0;
    user.vipExpiresAt = null;
    user.vipPlan = 'Gratuit (VIP désactivé)';
  }

  syncUserVipExpiration(user, now.getTime());
  writeUsers(users);
  return sanitizeAccountForOutput(user);
}

export function consumeCoin(
  userId: string,
  matchId?: string
): { success: boolean; remainingCoins: number; isUnlimited: boolean; unlockedMatchIds: string[] } {
  const users = readUsers();
  const user = users.find((x) => x.id === userId);
  if (!user) {
    throw new Error('Utilisateur non trouvé.');
  }
  if (user.status !== 'ACTIVE') {
    throw new Error('Compte non actif ou suspendu.');
  }
  if (!user.unlockedMatchIds) {
    user.unlockedMatchIds = [];
  }
  if (user.isUnlimited || user.analysisCoins === -1) {
    if (matchId && !user.unlockedMatchIds.includes(matchId)) {
      user.unlockedMatchIds.push(matchId);
      writeUsers(users);
    }
    return { success: true, remainingCoins: -1, isUnlimited: true, unlockedMatchIds: user.unlockedMatchIds };
  }
  if (matchId && user.unlockedMatchIds.includes(matchId)) {
    return { success: true, remainingCoins: user.analysisCoins, isUnlimited: false, unlockedMatchIds: user.unlockedMatchIds };
  }
  if (user.analysisCoins <= 0) {
    throw new Error("Solde de pièces insuffisant (0 pièce). Veuillez recharger auprès du propriétaire.");
  }
  user.analysisCoins -= 1;
  if (matchId && !user.unlockedMatchIds.includes(matchId)) {
    user.unlockedMatchIds.push(matchId);
  }
  writeUsers(users);
  return { success: true, remainingCoins: user.analysisCoins, isUnlimited: false, unlockedMatchIds: user.unlockedMatchIds };
}

/**
 * Restauration strictement vérifiée par jeton signé côté serveur.
 * Ne crée JAMAIS de compte et n'accepte JAMAIS de rôle fourni par le client.
 */
export function restoreUserSession(verifiedUserId: string): UserAccount | null {
  const id = String(verifiedUserId || '').trim();
  if (!id) return null;
  if (isUserDeletedByAdmin(id)) return null;

  const users = readUsers();
  const existing = users.find((x) => x.id === id);
  if (!existing) return null;

  syncUserVipExpiration(existing);
  if (existing.status === 'PENDING') {
    existing.status = 'ACTIVE';
  }
  existing.isOnline = true;
  existing.lastLoginAt = new Date().toISOString();
  writeUsers(users);
  return sanitizeAccountForOutput(existing);
}

export function deleteUser(userId: string): boolean {
  if (isOwnerId(userId)) {
    throw new Error('Impossible de supprimer le compte propriétaire unique.');
  }
  let users = readUsers();
  const target = users.find((x) => x.id === userId);
  const initialLen = users.length;
  users = users.filter((x) => x.id !== userId);
  if (users.length !== initialLen) {
    writeUsers(users);
    if (target) {
      markUserDeleted(target.id, target.email);
    } else {
      markUserDeleted(userId);
    }
    return true;
  }
  return false;
}

export function updateUserProfile(
  userId: string,
  updates: { name?: string; phoneOrWhatsApp?: string; avatarUrl?: string }
): UserAccount {
  const users = readUsers();
  const user = users.find((x) => x.id === userId);
  if (!user) {
    throw new Error('Utilisateur non trouvé.');
  }
  if (updates.name) user.name = updates.name.trim();
  if (updates.phoneOrWhatsApp !== undefined) user.phoneOrWhatsApp = updates.phoneOrWhatsApp.trim();
  if (updates.avatarUrl !== undefined) user.avatarUrl = updates.avatarUrl.trim();
  writeUsers(users);
  return sanitizeAccountForOutput(user);
}

export function getUserFavoriteLeagues(userId: string): string[] {
  if (!userId) return [];
  const users = readUsers();
  const user = users.find((x) => x.id === userId);
  return Array.isArray(user?.favoriteLeagues) ? user.favoriteLeagues : [];
}

export function updateUserFavoriteLeagues(
  userId: string,
  options: { toggleCompetitionId?: string; favoriteLeagues?: string[] }
): string[] {
  const users = readUsers();
  const user = users.find((x) => x.id === userId);
  if (!user) {
    throw new Error('Utilisateur non trouvé.');
  }
  const current = Array.isArray(user.favoriteLeagues) ? [...user.favoriteLeagues] : [];
  let next: string[];

  if (Array.isArray(options.favoriteLeagues)) {
    next = Array.from(
      new Set(
        options.favoriteLeagues
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim())
          .filter((item) => item.length > 0 && item.length <= 120)
      )
    );
  } else if (typeof options.toggleCompetitionId === 'string' && options.toggleCompetitionId.trim()) {
    const target = options.toggleCompetitionId.trim();
    if (current.includes(target)) {
      next = current.filter((x) => x !== target);
    } else {
      next = [...current, target];
    }
  } else {
    next = current;
  }

  user.favoriteLeagues = next;
  writeUsers(users);
  return next;
}

export function purgeTestAccounts(): { deletedCount: number } {
  let users = readUsers();
  const initialLen = users.length;
  users = users.filter((x) => isOwnerId(x.id) || !isTestAccount(x));
  writeUsers(users);
  return { deletedCount: initialLen - users.length };
}
