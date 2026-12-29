import fs from 'fs';
import path from 'path';
import { UserAccount, UserStatus } from '../types';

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

// Initialisation avec l'administrateur officiel
export const DEFAULT_USERS: StoredUser[] = [
  {
    id: 'admin-yeamadou',
    email: 'yeamadou28@gmail.com',
    name: 'DENJXZ12 (Administrateur)',
    avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
    authProvider: 'email',
    status: 'ACTIVE',
    isOnline: false,
    analysisCoins: -1,
    isUnlimited: true,
    isVip: true,
    vipExpiresAt: null,
    vipPlan: 'Super Administrateur Illimité',
    role: 'admin',
    createdAt: '2026-10-09T07:25:18.774Z',
    lastLoginAt: '2026-10-23T16:55:00.000Z',
    planPurchased: 'Super Administrateur Illimité',
    phoneOrWhatsApp: '+2250500075055',
    passwordHash: 'admin'
  }
];

let lastGoodUsersCache: StoredUser[] | null = null;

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

    // Toujours s'assurer que l'administrateur principal existe dans la liste
    const hasAdmin = parsed.some((u: StoredUser) => (u.email || '').toLowerCase() === 'yeamadou28@gmail.com');
    let dirty = false;
    if (!hasAdmin) {
      parsed.unshift({ ...DEFAULT_USERS[0] });
      dirty = true;
    }

    // Activation automatique des anciens comptes restés en PENDING + vérification VIP
    const nowMs = Date.now();
    for (const u of parsed) {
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
  const email = (user.email || '').trim().toLowerCase();
  if (user.role === 'admin' || email === 'yeamadou28@gmail.com') {
    if (!user.isVip || !user.isUnlimited) {
      user.isVip = true;
      user.isUnlimited = true;
      user.vipExpiresAt = null;
      return true;
    }
    return false;
  }

  // Rétrocompatibilité : si un utilisateur avait isUnlimited=true avant l'ajout de isVip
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

  if (!email) return true;
  if (email === 'yeamadou28@gmail.com') return false;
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
  const markers = readDeletedMarkers();
  if (userId && markers.ids.includes(userId)) return true;
  if (email && markers.emails.includes(email.trim().toLowerCase())) return true;
  return false;
}

/**
 * Retourne TOUS les utilisateurs réels inscrits (sans comptes de test et sans supprimer aucun compte)
 */
export function getAllUsers(): UserAccount[] {
  const users = readUsers();
  return users
    .filter((u) => !isTestAccount(u))
    .map(({ passwordHash, ...safeUser }) => ({
      ...safeUser,
      isOnline: safeUser.isOnline === true,
    }));
}

export function getUserById(id: string): UserAccount | null {
  if (!id) return null;
  const users = readUsers();
  const u = users.find((x) => x.id === id);
  if (!u) return null;
  const { passwordHash, ...safeUser } = u;
  return {
    ...safeUser,
    isOnline: safeUser.isOnline === true,
  };
}

export function getUserByEmail(email: string): UserAccount | null {
  if (!email) return null;
  const normalized = email.trim().toLowerCase();
  const users = readUsers();
  const u = users.find((x) => (x.email || '').trim().toLowerCase() === normalized);
  if (!u) return null;
  const { passwordHash, ...safeUser } = u;
  return {
    ...safeUser,
    isOnline: safeUser.isOnline === true,
  };
}

/**
 * Enregistrement permanent d'un utilisateur
 */
export function registerUser(
  email: string,
  passwordHash: string,
  name: string,
  phoneOrWhatsApp?: string
): UserAccount {
  const users = readUsers();
  const normalizedEmail = email.trim().toLowerCase();

  const existing = users.find((x) => x.email.toLowerCase() === normalizedEmail);
  if (existing) {
    if (existing.status === 'SUSPENDED') {
      throw new Error("Ce compte a été suspendu par l'administrateur.");
    }
    if (phoneOrWhatsApp && !existing.phoneOrWhatsApp) {
      existing.phoneOrWhatsApp = phoneOrWhatsApp.trim();
    }
    if (name && (!existing.name || existing.name === 'Utilisateur DENJXZ12')) {
      existing.name = name.trim();
    }
    if (existing.status === 'PENDING') {
      existing.status = 'ACTIVE';
    }
    existing.isOnline = true;
    existing.lastLoginAt = new Date().toISOString();
    writeUsers(users);
    const { passwordHash: _, ...safeUser } = existing;
    return {
      ...safeUser,
      isOnline: true,
    };
  }

  const isAdminEmail = normalizedEmail === 'yeamadou28@gmail.com';

  const newUser: StoredUser = {
    id: `user-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    email: normalizedEmail,
    name: name.trim() || 'Utilisateur DENJXZ12',
    authProvider: 'email',
    passwordHash,
    status: 'ACTIVE',
    isOnline: true,
    analysisCoins: isAdminEmail ? -1 : 0,
    isUnlimited: isAdminEmail,
    isVip: isAdminEmail,
    vipExpiresAt: null,
    role: isAdminEmail ? 'admin' : 'user',
    createdAt: new Date().toISOString(),
    lastLoginAt: new Date().toISOString(),
    phoneOrWhatsApp: phoneOrWhatsApp?.trim() || undefined,
  };

  users.push(newUser);
  writeUsers(users);
  unmarkUserDeleted(newUser.id, normalizedEmail);

  const { passwordHash: _, ...safeUser } = newUser;
  return {
    ...safeUser,
    isOnline: true,
  };
}

/**
 * Connexion d'un utilisateur existant
 */
export function loginUser(email: string, passwordHash: string): UserAccount {
  const users = readUsers();
  const normalizedEmail = email.trim().toLowerCase();
  const isAdminEmail = normalizedEmail === 'yeamadou28@gmail.com';

  let user = users.find((x) => x.email.toLowerCase() === normalizedEmail);

  if (isAdminEmail) {
    if (!user) {
      user = {
        id: 'admin-yeamadou',
        email: 'yeamadou28@gmail.com',
        name: 'DENJXZ12 (Administrateur)',
        authProvider: 'email',
        passwordHash,
        status: 'ACTIVE',
        isOnline: true,
        analysisCoins: -1,
        isUnlimited: true,
        role: 'admin',
        createdAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
        planPurchased: 'Super Administrateur Illimité',
        phoneOrWhatsApp: '+2250500075055',
      };
      users.unshift(user);
    } else {
      user.role = 'admin';
      user.status = 'ACTIVE';
      user.isUnlimited = true;
      user.isVip = true;
      user.vipExpiresAt = null;
      user.analysisCoins = -1;
      user.isOnline = true;
      if (passwordHash) user.passwordHash = passwordHash;
    }
  } else {
    if (!user) {
      throw new Error('Identifiants incorrects. Aucun compte trouvé avec cet e-mail.');
    }
    if (user.passwordHash && user.passwordHash !== passwordHash) {
      throw new Error('Mot de passe incorrect.');
    }
  }

  syncUserVipExpiration(user);
  if (user.status === 'PENDING') {
    user.status = 'ACTIVE';
  }
  user.isOnline = true;
  user.lastLoginAt = new Date().toISOString();
  writeUsers(users);
  unmarkUserDeleted(user.id, normalizedEmail);

  const { passwordHash: _, ...safeUser } = user;
  return {
    ...safeUser,
    isOnline: true,
  };
}

/**
 * Connexion ou Inscription avec Google
 */
export function loginWithGoogle(email: string, name: string, avatarUrl?: string): UserAccount {
  const users = readUsers();
  const normalizedEmail = email.trim().toLowerCase();
  const isAdminEmail = normalizedEmail === 'yeamadou28@gmail.com';

  let user = users.find((x) => x.email.toLowerCase() === normalizedEmail);

  if (user) {
    if (!isAdminEmail && user.status === 'SUSPENDED') {
      throw new Error("Ce compte a été suspendu par l'administrateur.");
    }
    if (user.status === 'PENDING') {
      user.status = 'ACTIVE';
    }
    user.isOnline = true;
    user.lastLoginAt = new Date().toISOString();
    if (avatarUrl && !user.avatarUrl) {
      user.avatarUrl = avatarUrl;
    }
    if (name && name !== 'Utilisateur Google' && !user.name) {
      user.name = name;
    }
    if (isAdminEmail) {
      user.role = 'admin';
      user.status = 'ACTIVE';
      user.isUnlimited = true;
      user.isVip = true;
      user.vipExpiresAt = null;
    }
    syncUserVipExpiration(user);
  } else {
    user = {
      id: `google-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      email: normalizedEmail,
      name: name.trim() || 'Utilisateur Google',
      avatarUrl: avatarUrl || '',
      authProvider: 'google',
      status: 'ACTIVE',
      isOnline: true,
      analysisCoins: isAdminEmail ? -1 : 0,
      isUnlimited: isAdminEmail,
      isVip: isAdminEmail,
      vipExpiresAt: null,
      role: isAdminEmail ? 'admin' : 'user',
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
    };
    users.push(user);
  }

  writeUsers(users);
  unmarkUserDeleted(user.id, normalizedEmail);
  const { passwordHash, ...safeUser } = user;
  return {
    ...safeUser,
    isOnline: true,
  };
}

/**
 * Déconnexion d'un utilisateur : Met fin uniquement à sa session active (isOnline = false)
 * SANS JAMAIS supprimer son compte ni ses données !
 */
export function logoutUser(userId: string): boolean {
  if (!userId) return false;
  const users = readUsers();
  const user = users.find((x) => x.id === userId || x.email.toLowerCase() === userId.toLowerCase());
  if (!user) return false;

  user.isOnline = false;
  writeUsers(users);
  return true;
}

/**
 * Mettre à jour l'état de connexion en direct d'un utilisateur
 */
export function setUserOnline(userId: string, isOnline: boolean): boolean {
  if (!userId) return false;
  const users = readUsers();
  const user = users.find((x) => x.id === userId || x.email.toLowerCase() === userId.toLowerCase());
  if (!user) return false;

  user.isOnline = isOnline;
  if (isOnline) {
    user.lastLoginAt = new Date().toISOString();
  }
  writeUsers(users);
  return true;
}

export function updateUserStatus(userId: string, newStatus: UserStatus): UserAccount {
  const users = readUsers();
  const user = users.find((x) => x.id === userId);
  if (!user) {
    throw new Error('Utilisateur non trouvé.');
  }

  user.status = newStatus;
  writeUsers(users);

  const { passwordHash, ...safeUser } = user;
  return {
    ...safeUser,
    isOnline: safeUser.isOnline === true,
  };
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

  const { passwordHash, ...safeUser } = user;
  return {
    ...safeUser,
    isOnline: safeUser.isOnline === true,
  };
}

/**
 * Activation / Désactivation manuelle et gestion de la date d'expiration VIP (Football Réel + FIFA Virtuel)
 */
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

    // Si l'utilisateur était en attente, activer automatiquement son compte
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

  const { passwordHash, ...safeUser } = user;
  return {
    ...safeUser,
    isOnline: safeUser.isOnline === true,
  };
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
    throw new Error('Solde de pièces insuffisant (0 pièce). Veuillez recharger auprès de l\'administrateur.');
  }

  user.analysisCoins -= 1;
  if (matchId && !user.unlockedMatchIds.includes(matchId)) {
    user.unlockedMatchIds.push(matchId);
  }
  writeUsers(users);

  return { success: true, remainingCoins: user.analysisCoins, isUnlimited: false, unlockedMatchIds: user.unlockedMatchIds };
}

export function restoreUserSession(snapshot: Partial<UserAccount>): UserAccount | null {
  const email = (snapshot.email || '').trim().toLowerCase();
  const id = (snapshot.id || '').trim();
  if (!email && !id) return null;

  // Si l'administrateur a explicitement supprimé ce compte, ne pas le restaurer
  if (isUserDeletedByAdmin(id, email)) {
    return null;
  }

  const users = readUsers();
  let existing = users.find(
    (x) => (id && x.id === id) || (email && (x.email || '').trim().toLowerCase() === email)
  );

  if (existing) {
    syncUserVipExpiration(existing);
    if (existing.status === 'PENDING') {
      existing.status = 'ACTIVE';
    }
    existing.isOnline = true;
    existing.lastLoginAt = new Date().toISOString();
    writeUsers(users);
    const { passwordHash, ...safeUser } = existing;
    return {
      ...safeUser,
      isOnline: true,
    };
  }

  if (!email) return null;

  const isAdminEmail = email === 'yeamadou28@gmail.com';
  const restoredStatus =
    isAdminEmail
      ? 'ACTIVE'
      : snapshot.status === 'SUSPENDED'
      ? 'SUSPENDED'
      : 'ACTIVE';
  const restored: StoredUser = {
    id: id || `user-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    email,
    name: (snapshot.name || (isAdminEmail ? 'DENJXZ12 (Administrateur)' : 'Utilisateur DENJXZ12')).trim(),
    avatarUrl: snapshot.avatarUrl || '',
    authProvider: snapshot.authProvider || 'email',
    status: restoredStatus,
    isOnline: true,
    analysisCoins: isAdminEmail ? -1 : typeof snapshot.analysisCoins === 'number' ? snapshot.analysisCoins : 0,
    isUnlimited: isAdminEmail ? true : Boolean(snapshot.isUnlimited),
    isVip: isAdminEmail ? true : snapshot.isVip !== undefined ? Boolean(snapshot.isVip) : Boolean(snapshot.isUnlimited),
    vipExpiresAt: isAdminEmail ? null : snapshot.vipExpiresAt ?? null,
    vipActivatedAt: snapshot.vipActivatedAt,
    vipPlan: snapshot.vipPlan,
    role: isAdminEmail ? 'admin' : snapshot.role || 'user',
    createdAt: snapshot.createdAt || new Date().toISOString(),
    lastLoginAt: new Date().toISOString(),
    planPurchased: snapshot.planPurchased,
    phoneOrWhatsApp: snapshot.phoneOrWhatsApp,
    unlockedMatchIds: Array.isArray(snapshot.unlockedMatchIds) ? snapshot.unlockedMatchIds : [],
  };

  syncUserVipExpiration(restored);
  users.push(restored);
  writeUsers(users);

  const { passwordHash, ...safeUser } = restored;
  return {
    ...safeUser,
    isOnline: true,
  };
}

export function deleteUser(userId: string): boolean {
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
  const { passwordHash, ...safeUser } = user;
  return {
    ...safeUser,
    isOnline: safeUser.isOnline === true,
  };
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
  users = users.filter((x) => !isTestAccount(x));
  writeUsers(users);
  return { deletedCount: initialLen - users.length };
}

