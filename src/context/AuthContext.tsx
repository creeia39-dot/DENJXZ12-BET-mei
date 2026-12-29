import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { UserAccount, VipCampaignConfig, EffectiveVipPlan } from '../types';
import { evaluateVipAccess, VipStatusInfo } from '../utils/vipAccess';
import {
  DEFAULT_VIP_CAMPAIGN_CONFIG,
  normalizeVipCampaignConfig,
  computeEffectiveVipPlans,
} from '../utils/vipPricing';
import { resilientFetch, safeReadJson } from '../utils/resilientFetch';

/**
 * Fonction utilitaire explicite vérifiant si l'utilisateur possède un accès VIP valide (`user.isVip === true` et non expiré).
 * Utilisée par FifaTab, CouponTab, Football Réel (Accueil/Ligues/Historique) et l'administration.
 */
export function checkSubscriptionAccess(targetUser: Partial<UserAccount> | null | undefined): boolean {
  if (!targetUser) return false;
  const roleUpper = String(targetUser.role || '').toUpperCase();
  const isAdminAccount =
    roleUpper === 'ADMIN' ||
    roleUpper === 'SUPER_ADMIN';

  if (isAdminAccount) {
    return true;
  }

  if (targetUser.isVip !== true && !(targetUser.isVip === undefined && targetUser.isUnlimited === true)) {
    return false;
  }

  return evaluateVipAccess(targetUser).isVipActive;
}

interface AuthContextType {
  user: UserAccount | null;
  isLoading: boolean;
  isAdmin: boolean;
  isVip: boolean;
  vipStatus: VipStatusInfo;
  sessionToken: string | null;
  checkSubscriptionAccess: (targetUser?: Partial<UserAccount> | null) => boolean;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  register: (email: string, password: string, name: string, phone?: string) => Promise<{ success: boolean; error?: string }>;
  loginWithGoogle: (email: string, name: string, avatarUrl?: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  consumeAnalysisCoin: (matchId?: string) => Promise<{ success: boolean; error?: string; remainingCoins?: number }>;
  isMatchUnlocked: (matchId: string) => boolean;
  unlockMatch: (matchId: string) => Promise<{ success: boolean; error?: string; remainingCoins?: number }>;
  unlockedMatchIds: string[];
  openAuthModal: () => void;
  closeAuthModal: () => void;
  isAuthModalOpen: boolean;
  openSubscriptionModal: () => void;
  closeSubscriptionModal: () => void;
  isSubscriptionModalOpen: boolean;
  openAdminModal: () => void;
  closeAdminModal: () => void;
  isAdminModalOpen: boolean;
  vipConfig: VipCampaignConfig;
  effectiveVipPlans: EffectiveVipPlan[];
  isVipPurchaseEnabled: boolean;
  refreshVipConfig: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const STORAGE_KEY = 'denjxz12_user_session';
const TOKEN_STORAGE_KEY = 'denjxz12_session_token';
const IDB_NAME = 'denjxz12_auth_db';
const IDB_STORE = 'session';
const IDB_KEY = 'active_session';

interface StoredSessionPayload {
  user: UserAccount;
  sessionToken?: string;
  savedAt: number;
}

function normalizeUserAccount(raw: UserAccount): UserAccount {
  const roleUpper = String(raw.role || '').toUpperCase();
  const isAdminAccount =
    roleUpper === 'ADMIN' ||
    roleUpper === 'SUPER_ADMIN';

  if (isAdminAccount) {
    return {
      ...raw,
      status: 'ACTIVE',
      isUnlimited: true,
      isVip: true,
      vipExpiresAt: null,
      analysisCoins: -1,
    };
  }

  const vipInfo = evaluateVipAccess(raw);
  return {
    ...raw,
    isVip: vipInfo.isVipActive,
    isUnlimited: vipInfo.isVipActive ? true : false,
  };
}

function openAuthIDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeSessionToIDB(payload: StoredSessionPayload): Promise<void> {
  try {
    const db = await openAuthIDB();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(payload, IDB_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // ignore IDB errors
  }
}

async function readSessionFromIDB(): Promise<StoredSessionPayload | null> {
  try {
    const db = await openAuthIDB();
    if (!db) return null;
    return await new Promise<StoredSessionPayload | null>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => {
        const result = req.result as StoredSessionPayload | undefined;
        db.close();
        resolve(result && result.user ? result : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    });
  } catch {
    return null;
  }
}

async function clearSessionFromIDB(): Promise<void> {
  try {
    const db = await openAuthIDB();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(IDB_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // ignore
  }
}

function readLocalSession(): StoredSessionPayload | null {
  try {
    const rawUser =
      localStorage.getItem(STORAGE_KEY) ||
      (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(STORAGE_KEY) : null);
    if (!rawUser) return null;
    const parsedUser = JSON.parse(rawUser) as UserAccount;
    if (!parsedUser || (!parsedUser.id && !parsedUser.email)) return null;
    const sessionToken =
      localStorage.getItem(TOKEN_STORAGE_KEY) ||
      (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(TOKEN_STORAGE_KEY) : null) ||
      undefined;
    return {
      user: normalizeUserAccount(parsedUser),
      sessionToken,
      savedAt: Date.now(),
    };
  } catch {
    return null;
  }
}

function writeLocalSession(user: UserAccount, sessionToken?: string): void {
  const serializedUser = JSON.stringify(user);
  try {
    localStorage.setItem(STORAGE_KEY, serializedUser);
    if (sessionToken) {
      localStorage.setItem(TOKEN_STORAGE_KEY, sessionToken);
    }
  } catch {
    // ignore quota errors
  }
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(STORAGE_KEY, serializedUser);
      if (sessionToken) {
        sessionStorage.setItem(TOKEN_STORAGE_KEY, sessionToken);
      }
    }
  } catch {
    // ignore quota errors
  }
}

function clearLocalSession(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore
  }
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(STORAGE_KEY);
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(() => {
    try {
      return (
        localStorage.getItem(TOKEN_STORAGE_KEY) ||
        (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(TOKEN_STORAGE_KEY) : null)
      );
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [isSubscriptionModalOpen, setIsSubscriptionModalOpen] = useState<boolean>(false);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState<boolean>(false);
  const [unlockedMatchIds, setUnlockedMatchIds] = useState<string[]>([]);
  const [, setClockTick] = useState<number>(0);
  const [vipConfig, setVipConfig] = useState<VipCampaignConfig>(DEFAULT_VIP_CAMPAIGN_CONFIG);
  const [effectiveVipPlans, setEffectiveVipPlans] = useState<EffectiveVipPlan[]>(() =>
    computeEffectiveVipPlans(DEFAULT_VIP_CAMPAIGN_CONFIG)
  );

  const userRef = useRef<UserAccount | null>(null);
  const sessionTokenRef = useRef<string | null>(sessionToken);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    sessionTokenRef.current = sessionToken;
  }, [sessionToken]);

  const persistSession = useCallback((nextUser: UserAccount, token?: string) => {
    const normalized = normalizeUserAccount(nextUser);
    const tokenToSave =
      token ||
      sessionTokenRef.current ||
      (() => {
        try {
          return (
            localStorage.getItem(TOKEN_STORAGE_KEY) ||
            (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(TOKEN_STORAGE_KEY) : null) ||
            undefined
          );
        } catch {
          return undefined;
        }
      })();

    const prevUser = userRef.current;
    const merged: UserAccount = normalizeUserAccount({
      ...normalized,
      avatarUrl:
        nextUser.avatarUrl !== undefined
          ? normalized.avatarUrl
          : prevUser?.avatarUrl || '',
      unlockedMatchIds: Array.from(
        new Set([...(prevUser?.unlockedMatchIds || []), ...(normalized.unlockedMatchIds || [])])
      ),
    });

    if (tokenToSave) {
      sessionTokenRef.current = tokenToSave;
      setSessionToken(tokenToSave);
    }

    userRef.current = merged;
    writeLocalSession(merged, tokenToSave);
    void writeSessionToIDB({ user: merged, sessionToken: tokenToSave, savedAt: Date.now() });
    setUser(merged);
  }, []);

  const clearPersistedSession = useCallback(async () => {
    userRef.current = null;
    sessionTokenRef.current = null;
    setUser(null);
    setSessionToken(null);
    setUnlockedMatchIds([]);
    clearLocalSession();
    await clearSessionFromIDB();
  }, []);

  const verifyOrRestoreServerSession = useCallback(
    async (savedUser?: UserAccount | null, savedToken?: string): Promise<UserAccount | null> => {
      try {
        const params = new URLSearchParams();
        if (savedUser?.id) params.set('userId', savedUser.id);
        if (savedUser?.email) params.set('email', savedUser.email);
        const queryString = params.toString();
        const url = queryString ? `/api/auth/me?${queryString}` : '/api/auth/me';

        const headers: Record<string, string> = { Accept: 'application/json' };
        if (savedToken) {
          headers.Authorization = `Bearer ${savedToken}`;
          headers['X-Session-Token'] = savedToken;
        }

        const res = await resilientFetch(url, {
          method: 'GET',
          headers,
          credentials: 'include',
          timeoutMs: 7000,
          maxRetries: 1,
        });

        const data = await safeReadJson<{ success?: boolean; user?: UserAccount; sessionToken?: string; deletedByAdmin?: boolean }>(res);
        if (!data) {
          return savedUser || null;
        }

        if (res.ok && data?.success && data.user) {
          persistSession(data.user, data.sessionToken || savedToken);
          return normalizeUserAccount(data.user);
        }

        if (res.status === 401 || res.status === 404) {
          if (data?.deletedByAdmin === true) {
            await clearPersistedSession();
            return null;
          }

          if (savedUser && (savedUser.id || savedUser.email)) {
            const restoreRes = await resilientFetch('/api/auth/restore', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              timeoutMs: 8000,
              retryOnTransient: true,
              maxRetries: 1,
              body: JSON.stringify({
                user: savedUser,
                sessionToken: savedToken,
              }),
            });
            if (restoreRes.ok) {
              const restoreData = await safeReadJson<{ success?: boolean; user?: UserAccount; sessionToken?: string }>(restoreRes);
              if (restoreData?.success && restoreData.user) {
                persistSession(restoreData.user, restoreData.sessionToken || savedToken);
                return normalizeUserAccount(restoreData.user);
              }
            } else if (restoreRes.status === 404) {
              const restoreErr = await safeReadJson<{ deletedByAdmin?: boolean }>(restoreRes);
              if (restoreErr?.deletedByAdmin === true) {
                await clearPersistedSession();
                return null;
              }
            }
          }
        }
      } catch {
        // En cas de coupure réseau ou démarrage serveur, on préserve la session locale existante
      }
      return savedUser || null;
    },
    [persistSession, clearPersistedSession]
  );

  // Wrapper fetch authentifié (Cookie HttpOnly + Bearer + X-Session-Token + résilience 502/504 + rafraîchissement auto)
  const authFetch = useCallback(
    async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
      const getToken = () => {
        if (sessionTokenRef.current) return sessionTokenRef.current;
        try {
          return (
            localStorage.getItem(TOKEN_STORAGE_KEY) ||
            (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(TOKEN_STORAGE_KEY) : null)
          );
        } catch {
          return null;
        }
      };

      const buildHeaders = (token: string | null) => {
        const headers = new Headers(init.headers || {});
        if (!headers.has('Accept')) {
          headers.set('Accept', 'application/json');
        }
        if (token) {
          headers.set('Authorization', `Bearer ${token}`);
          headers.set('X-Session-Token', token);
        }
        return headers;
      };

      const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url || '';
      const isLongOperation =
        urlStr.includes('/api/ai') ||
        urlStr.includes('/api/coupons/generate-booking-codes') ||
        urlStr.includes('/api/video') ||
        urlStr.includes('/api/admin/backtest');
      const timeoutMs = isLongOperation ? 45000 : 15000;

      const token = getToken();
      let res = await resilientFetch(input, {
        ...init,
        headers: buildHeaders(token),
        credentials: 'include',
        timeoutMs,
      });

      // Si le serveur renvoie 401 ou 403 alors que l'utilisateur local est connecté,
      // rafraîchir /api/auth/me (ou /api/auth/restore) pour obtenir un nouveau jeton signé et réessayer une fois.
      if ((res.status === 401 || res.status === 403) && userRef.current) {
        const refreshedUser = await verifyOrRestoreServerSession(userRef.current, token || undefined);
        const freshToken = getToken();
        if (refreshedUser && freshToken) {
          res = await resilientFetch(input, {
            ...init,
            headers: buildHeaders(freshToken),
            credentials: 'include',
            timeoutMs,
          });
        }
      }

      return res;
    },
    [verifyOrRestoreServerSession]
  );

  // Restauration automatique et sécurisée de la session au démarrage avant d'afficher la page
  useEffect(() => {
    let isMounted = true;
    const failsafeTimer = window.setTimeout(() => {
      if (isMounted) {
        setIsLoading(false);
      }
    }, 6500);

    const bootstrapSession = async () => {
      try {
        let localSession = readLocalSession();
        if (!localSession) {
          localSession = await readSessionFromIDB();
          if (localSession?.user) {
            writeLocalSession(localSession.user, localSession.sessionToken);
          }
        }

        if (isMounted && localSession?.user) {
          const normalized = normalizeUserAccount(localSession.user);
          userRef.current = normalized;
          setUser(normalized);
          if (localSession.sessionToken) {
            sessionTokenRef.current = localSession.sessionToken;
            setSessionToken(localSession.sessionToken);
          }
        }

        await verifyOrRestoreServerSession(localSession?.user || null, localSession?.sessionToken);
      } finally {
        window.clearTimeout(failsafeTimer);
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    bootstrapSession();

    return () => {
      isMounted = false;
      window.clearTimeout(failsafeTimer);
    };
  }, [verifyOrRestoreServerSession]);

  const fetchUserFromServer = useCallback(
    async (userId: string, email?: string) => {
      if (!userId && !email) return;
      const token =
        sessionTokenRef.current ||
        (() => {
          try {
            return localStorage.getItem(TOKEN_STORAGE_KEY) || undefined;
          } catch {
            return undefined;
          }
        })();
      await verifyOrRestoreServerSession(
        userRef.current || ({ id: userId, email: email || '' } as UserAccount),
        token
      );
    },
    [verifyOrRestoreServerSession]
  );

  const refreshUser = useCallback(async () => {
    const current = userRef.current;
    if (!current) return;
    await fetchUserFromServer(current.id, current.email);
  }, [fetchUserFromServer]);

  const refreshVipConfig = useCallback(async () => {
    try {
      const res = await resilientFetch('/api/vip-config', {
        headers: { Accept: 'application/json' },
        timeoutMs: 8000,
        maxRetries: 1,
      });
      if (!res.ok) return;
      const data = await safeReadJson<{ success?: boolean; config?: VipCampaignConfig; effectivePlans?: EffectiveVipPlan[] }>(res);
      if (data?.success && data.config) {
        const normalized = normalizeVipCampaignConfig(data.config);
        setVipConfig(normalized);
        setEffectiveVipPlans(
          Array.isArray(data.effectivePlans) && data.effectivePlans.length > 0
            ? data.effectivePlans
            : computeEffectiveVipPlans(normalized)
        );
      }
    } catch {
      // Conserve le dernier état connu (désactivé par défaut si premier chargement hors-ligne)
    }
  }, []);

  useEffect(() => {
    void refreshVipConfig();
    const interval = window.setInterval(() => {
      void refreshVipConfig();
    }, 60000);
    const handleUpdate = () => {
      void refreshVipConfig();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshVipConfig();
      }
    };
    window.addEventListener('denjxz_vip_config_updated', handleUpdate);
    window.addEventListener('focus', handleVisibility);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('denjxz_vip_config_updated', handleUpdate);
      window.removeEventListener('focus', handleVisibility);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [refreshVipConfig]);

  // Vérification automatique de l'expiration VIP (toutes les 30s + au retour sur l'application)
  useEffect(() => {
    if (!user?.id) return;

    const checkExpiryAndSync = () => {
      setClockTick((t) => t + 1);
      const current = userRef.current;
      if (!current) return;
      if (current.vipExpiresAt && !evaluateVipAccess(current).isVipActive && current.isVip) {
        setUser((prev) => (prev ? normalizeUserAccount({ ...prev, isVip: false, isUnlimited: false }) : prev));
        void fetchUserFromServer(current.id, current.email);
      }
    };

    const interval = setInterval(() => {
      checkExpiryAndSync();
      void fetchUserFromServer(user.id, user.email);
    }, 30000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkExpiryAndSync();
        void fetchUserFromServer(user.id, user.email);
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [user?.id, user?.email, fetchUserFromServer]);

  // Polling automatique plus fréquent si le compte est en attente
  useEffect(() => {
    if (user && user.status === 'PENDING') {
      const interval = setInterval(() => {
        fetchUserFromServer(user.id, user.email);
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [user?.id, user?.email, user?.status, fetchUserFromServer]);

  const login = async (email: string, password: string) => {
    try {
      const res = await resilientFetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        timeoutMs: 14000,
        body: JSON.stringify({ email, password }),
      });
      const data = await safeReadJson<{ success?: boolean; user?: UserAccount; sessionToken?: string; error?: string }>(res);
      if (!data) {
        return { success: false, error: 'Le serveur met trop de temps à répondre. Veuillez réessayer.' };
      }
      if (!res.ok || !data.success || !data.user) {
        return { success: false, error: data.error || 'Identifiants invalides.' };
      }
      persistSession(data.user, data.sessionToken);
      setIsAuthModalOpen(false);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Erreur réseau.' };
    }
  };

  const register = async (email: string, password: string, name: string, phone?: string) => {
    try {
      const res = await resilientFetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        timeoutMs: 14000,
        body: JSON.stringify({ email, password, name, phone }),
      });
      const data = await safeReadJson<{ success?: boolean; user?: UserAccount; sessionToken?: string; welcomeBonusGranted?: boolean; error?: string }>(res);
      if (!data) {
        return { success: false, error: 'Le serveur met trop de temps à répondre. Veuillez réessayer.' };
      }
      if (!res.ok || !data.success || !data.user) {
        return { success: false, error: data.error || "Impossible d'enregistrer le compte." };
      }
      persistSession(data.user, data.sessionToken);
      try {
        localStorage.setItem(`denjxz12_guide_pending_${data.user.id}`, '1');
        localStorage.removeItem(`denjxz12_guide_seen_${data.user.id}`);
      } catch {
        // ignore storage errors
      }
      if (data.welcomeBonusGranted) {
        try {
          window.dispatchEvent(
            new CustomEvent('denjxz12:welcome-bonus-granted', {
              detail: { userId: data.user.id, name: data.user.name },
            })
          );
        } catch {
          // ignore
        }
      }
      setIsAuthModalOpen(false);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Erreur réseau.' };
    }
  };

  const loginWithGoogle = async (email: string, name: string, avatarUrl?: string) => {
    try {
      const res = await resilientFetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        timeoutMs: 14000,
        body: JSON.stringify({ email, name, avatarUrl }),
      });
      const data = await safeReadJson<{ success?: boolean; user?: UserAccount; sessionToken?: string; welcomeBonusGranted?: boolean; error?: string }>(res);
      if (!data) {
        return { success: false, error: 'Le serveur met trop de temps à répondre. Veuillez réessayer.' };
      }
      if (!res.ok || !data.success || !data.user) {
        return { success: false, error: data.error || 'Erreur de connexion Google.' };
      }
      persistSession(data.user, data.sessionToken);
      try {
        const createdAtMs = data.user.createdAt ? new Date(data.user.createdAt).getTime() : 0;
        const isBrandNewAccount = createdAtMs > 0 && Date.now() - createdAtMs < 5 * 60 * 1000;
        if (isBrandNewAccount && !localStorage.getItem(`denjxz12_guide_seen_${data.user.id}`)) {
          localStorage.setItem(`denjxz12_guide_pending_${data.user.id}`, '1');
        }
      } catch {
        // ignore storage errors
      }
      if (data.welcomeBonusGranted) {
        try {
          window.dispatchEvent(
            new CustomEvent('denjxz12:welcome-bonus-granted', {
              detail: { userId: data.user.id, name: data.user.name },
            })
          );
        } catch {
          // ignore
        }
      }
      setIsAuthModalOpen(false);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Erreur réseau.' };
    }
  };

  // Déconnexion uniquement sur action volontaire de l'utilisateur
  const logout = useCallback(async () => {
    const currentUserId = userRef.current?.id;
    const currentToken = sessionTokenRef.current;
    await clearPersistedSession();

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (currentToken) {
        headers.Authorization = `Bearer ${currentToken}`;
        headers['X-Session-Token'] = currentToken;
      }
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ userId: currentUserId }),
        keepalive: true,
      });
    } catch {
      // Ignorer silencieusement si déconnecté du réseau
    }
  }, [clearPersistedSession]);

  // Maintenir le statut En Ligne en temps réel tant que l'utilisateur est actif
  useEffect(() => {
    if (!user?.id) return;
    const sendHeartbeat = () => {
      const token = sessionTokenRef.current;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
        headers['X-Session-Token'] = token;
      }
      fetch('/api/auth/heartbeat', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ userId: user.id }),
        keepalive: true,
      }).catch(() => {});
    };
    sendHeartbeat();
    const interval = setInterval(sendHeartbeat, 25000);
    return () => clearInterval(interval);
  }, [user?.id]);

  // Charger la liste des matchs débloqués pour l'utilisateur
  useEffect(() => {
    if (user?.id) {
      try {
        const local = localStorage.getItem(`denjxz12_unlocked_${user.id}`);
        const list: string[] = local ? JSON.parse(local) : (user.unlockedMatchIds || []);
        setUnlockedMatchIds(Array.from(new Set([...list, ...(user.unlockedMatchIds || [])])));
      } catch {
        setUnlockedMatchIds(user.unlockedMatchIds || []);
      }
    } else {
      setUnlockedMatchIds([]);
    }
  }, [user?.id, user?.unlockedMatchIds]);

  const vipStatus = evaluateVipAccess(user);
  const isVip = checkSubscriptionAccess(user);

  const checkAccess = useCallback(
    (targetUser?: Partial<UserAccount> | null): boolean => {
      return checkSubscriptionAccess(targetUser !== undefined ? targetUser : user);
    },
    [user]
  );

  const isMatchUnlocked = useCallback(
    (_matchId: string): boolean => {
      return checkSubscriptionAccess(user);
    },
    [user]
  );

  const unlockMatch = useCallback(
    async (matchId: string): Promise<{ success: boolean; error?: string; remainingCoins?: number }> => {
      if (!user) {
        setIsAuthModalOpen(true);
        return { success: false, error: 'Veuillez vous connecter pour accéder aux pronostics VIP.' };
      }

      if (user.status === 'PENDING') {
        return { success: false, error: "Votre compte est en attente d'approbation par l'administrateur." };
      }

      if (user.status === 'SUSPENDED') {
        return { success: false, error: "Votre compte a été désactivé par l'administrateur." };
      }

      if (!checkSubscriptionAccess(user)) {
        if (vipConfig.subscriptionsEnabled) {
          setIsSubscriptionModalOpen(true);
        }
        return {
          success: false,
          error: !vipConfig.subscriptionsEnabled
            ? vipConfig.suspensionMessage
            : vipStatus.isExpired
            ? 'Votre abonnement VIP a expiré. Veuillez le renouveler pour débloquer Football Réel et FIFA Virtuel.'
            : 'Accès exclusivement réservé aux membres VIP.',
        };
      }

      setUnlockedMatchIds((prev) => {
        const next = Array.from(new Set([...prev, matchId]));
        localStorage.setItem(`denjxz12_unlocked_${user.id}`, JSON.stringify(next));
        return next;
      });
      return { success: true, remainingCoins: -1 };
    },
    [user, vipStatus.isExpired, vipConfig.subscriptionsEnabled, vipConfig.suspensionMessage]
  );

  const consumeAnalysisCoin = async (matchId?: string) => {
    return unlockMatch(matchId || 'generic_analysis');
  };

  const isAdmin = Boolean(
    user &&
      ['ADMIN', 'SUPER_ADMIN'].includes(String(user.role || '').toUpperCase())
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAdmin,
        isVip,
        vipStatus,
        sessionToken,
        checkSubscriptionAccess: checkAccess,
        authFetch,
        login,
        register,
        loginWithGoogle,
        logout,
        refreshUser,
        consumeAnalysisCoin,
        isMatchUnlocked,
        unlockMatch,
        unlockedMatchIds,
        openAuthModal: () => setIsAuthModalOpen(true),
        closeAuthModal: () => setIsAuthModalOpen(false),
        isAuthModalOpen,
        openSubscriptionModal: () => setIsSubscriptionModalOpen(true),
        closeSubscriptionModal: () => setIsSubscriptionModalOpen(false),
        isSubscriptionModalOpen,
        openAdminModal: () => setIsAdminModalOpen(true),
        closeAdminModal: () => setIsAdminModalOpen(false),
        isAdminModalOpen,
        vipConfig,
        effectiveVipPlans,
        isVipPurchaseEnabled: Boolean(vipConfig.subscriptionsEnabled),
        refreshVipConfig,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
