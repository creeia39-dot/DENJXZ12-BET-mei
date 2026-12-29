import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { TabType, StatusFilter, MatchData, MatchSelectionMeta, UserProfile, INITIAL_APP_VERSION } from './types';
import { Header } from './components/Header';
import { DateSelector } from './components/DateSelector';
import { FilterBar } from './components/FilterBar';
import { MatchCard } from './components/MatchCard';
import { CommandDeck } from './components/CommandDeck';
import { HeroIntelligence } from './components/HeroIntelligence';
import { StatsModal } from './components/StatsModal';
import { CouponTab } from './components/CouponTab';
import { LeaguesTab } from './components/LeaguesTab';
import { FavoritesTab } from './components/FavoritesTab';
import { SettingsTab } from './components/SettingsTab';
import { BottomNav } from './components/BottomNav';
import { FloatingChatWidget } from './components/FloatingChatWidget';
import { ShieldAlert, RefreshCw, Trophy, Ticket, Zap, Award, Gamepad2, ArrowUpRight, Smartphone, Snowflake, Sparkles, Gift, Crown, X } from 'lucide-react';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import { ChristmasAtmosphere } from './components/ChristmasAtmosphere';
import { SideDrawerMenu } from './components/SideDrawerMenu';
import { AuthProvider, useAuth, checkSubscriptionAccess } from './context/AuthContext';
import { AuthModal } from './components/AuthModal';
import { SubscriptionModal } from './components/SubscriptionModal';
import { AdminPanelModal } from './components/AdminPanelModal';
import { PendingApprovalView } from './components/PendingApprovalView';
import { AuthGateView } from './components/AuthGateView';
import { AdminPageView } from './components/AdminPageView';
import { VipLockView } from './components/VipLockView';
import { HistoryTab } from './components/HistoryTab';
import { deduplicateMatchList } from './utils/teamNormalizer';
import { selectPriorityMatches, MAX_SELECTED_MATCHES } from './utils/matchSelection';
import { FifaTab } from './components/FifaTab';
import { SegaTab } from './components/SegaTab';
import { DailyPredictionTip } from './components/DailyPredictionTip';
import { DownloadAppBanner } from './components/DownloadAppBanner';
import { PWAInstallModal } from './components/PWAInstallModal';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { InteractiveUserGuide } from './components/InteractiveUserGuide';
import { ProfileModal } from './components/ProfileModal';
import { PushNotificationModal } from './components/PushNotificationModal';
import { InAppNotificationBanner } from './components/InAppNotificationBanner';
import { usePushNotifications } from './hooks/usePushNotifications';
import { syncFavoritedMatchesWithServer, syncPushPreferencesWithServer } from './utils/pushManager';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SourceStatusIndicator } from './components/SourceStatusIndicator';
import { AppUpdateView } from './components/AppUpdateView';
import { AppUpdateBanner } from './components/AppUpdateBanner';
import { AiSupportView } from './components/AiSupportView';
import { UserReviewsView } from './components/UserReviewsView';
import { InternalInboxModal } from './components/InternalInboxModal';
import { initPwaAutoSync } from './utils/pwaUpdateManager';
import { POISSON_CONFIG_STORAGE_KEY, setGlobalPoissonConfig } from './utils/mathPrediction';
import { RealMatchTrackerModal, StandaloneTrackerPage } from './components/RealMatchTrackerModal';
import { OpeningSplashScreen, OPENING_LOGO_SRC } from './components/OpeningSplashScreen';
import { DenjxGameTab } from './components/DenjxGameTab';
import { VideoGeneratorTab } from './components/VideoGeneratorTab';
import { TipsterProfileTab } from './components/TipsterProfileTab';
import { MatchAiAnalysisTab } from './components/MatchAiAnalysisTab';
import { FootballChallengeTab } from './components/FootballChallengeTab';
import { WelcomeBonusCard } from './components/WelcomeBonusCard';
import { resilientFetch, safeReadJson } from './utils/resilientFetch';
import { getAppLanguage, setAppLanguage, useAppLanguage, translate } from './utils/i18n';

function getTodayDateStr(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Abidjan',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().split('T')[0];
  }
}

function getInitialTabFromUrl(): TabType {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('share_target') === '1xbet') return 'admin';
    const tabParam = (params.get('tab') || '').toLowerCase();
    const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
    const raw = tabParam || path.split('/').filter(Boolean)[0] || '';
    if (raw === 'fifa' || raw === 'virtual' || raw === 'jeux-virtuels') return 'fifa';
    if (raw === 'sega' || raw === 'sega-football' || raw === 'soccer-league') return 'sega';
    if (
      raw === 'fortune' ||
      raw === 'apple-fortune' ||
      raw === 'fortune-pommes' ||
      raw === 'fortune_pomme' ||
      raw === 'fortune-pomme' ||
      raw === 'signal-fortune-pomme' ||
      raw === 'crash' ||
      raw === 'pronostics-crash' ||
      raw === 'aviator' ||
      raw === 'aviator-multi-source' ||
      raw === 'aviator-stats' ||
      raw === 'denjxgame' ||
      raw === 'denjx-game' ||
      raw === 'jeux-ia'
    ) {
      return 'denjxgame';
    }
    if (raw === 'tipster_profile' || raw === 'profil-pronostiqueur' || raw === 'tipster') return 'tipster_profile';
    if (raw === 'ai_analysis' || raw === 'analyse-ia' || raw === 'aipredict') return 'ai_analysis';
    if (raw === 'football_challenge' || raw === 'football-challenge' || raw === 'challenge') return 'football_challenge';
    if (raw === 'video_ai' || raw === 'video-ai' || raw === 'video' || raw === 'studio') return 'video_ai';
    if (raw === 'coupon' || raw === 'coupons') return 'coupon';
    if (raw === 'leagues' || raw === 'ligues' || raw === 'ligue') return 'leagues';
    if (raw === 'history' || raw === 'historique') return 'history';
    if (raw === 'favorites' || raw === 'favoris') return 'favorites';
    if (raw === 'settings' || raw === 'parametres' || raw === 'menu') return 'settings';
    if (raw === 'updates' || raw === 'update' || raw === 'mise-a-jour' || raw === 'mises-a-jour') return 'updates';
    if (raw === 'ai_support' || raw === 'ai-support' || raw === 'assistance-ia' || raw === 'assistant-ia') return 'ai_support';
    if (raw === 'reviews' || raw === 'avis' || raw === 'avis-utilisateurs') return 'reviews';
    if (raw === 'admin') return 'admin';
  } catch {
    // ignore URL parse errors
  }
  return 'home';
}

function getInitialDenjxGameIdFromUrl(): string | undefined {
  try {
    const params = new URLSearchParams(window.location.search);
    const gameParam = (params.get('game') || '').toLowerCase();
    if (gameParam) return gameParam;
    const tabParam = (params.get('tab') || '').toLowerCase();
    const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
    const raw = tabParam || path.split('/').filter(Boolean)[0] || '';
    if (
      raw === 'fortune' ||
      raw === 'apple-fortune' ||
      raw === 'fortune-pommes' ||
      raw === 'fortune_pomme' ||
      raw === 'fortune-pomme' ||
      raw === 'signal-fortune-pomme'
    ) {
      return 'fortune_pomme';
    }
    if (raw === 'crash' || raw === 'pronostics-crash') return 'crash';
    if (raw === 'aviator' || raw === 'aviator-multi-source' || raw === 'aviator-stats') return 'aviator';
  } catch {
    // ignore URL parse errors
  }
  return undefined;
}

function isOneXBetShareTargetUrl(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('share_target') === '1xbet';
  } catch {
    return false;
  }
}

function safeJsonParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return (parsed ?? fallback) as T;
  } catch {
    return fallback;
  }
}

const VISITOR_ID_STORAGE_KEY = 'denjxz12_visitor_id';

function getOrCreateVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function'
        ? Array.from(crypto.getRandomValues(new Uint8Array(12)))
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('')
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    const nextId = `dxz_${randomPart}`;
    localStorage.setItem(VISITOR_ID_STORAGE_KEY, nextId);
    return nextId;
  } catch {
    return `dxz_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function sendVisitorAnalytics(mode: 'track' | 'heartbeat', page: string): void {
  try {
    const visitorId = getOrCreateVisitorId();
    const url = mode === 'track' ? '/api/analytics/track' : '/api/analytics/heartbeat';
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitorId, page }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Ignore tracking network failure silently
  }
}

function AppContent() {
  const { user, isLoading: authLoading, isAdmin, isVip, vipConfig, isVipPurchaseEnabled, sessionToken, authFetch, openSubscriptionModal, logout } = useAuth();
  const { isSubscribed } = usePushNotifications();
  const hasVipAccess = isAdmin || (isVip && checkSubscriptionAccess(user));

  const [dismissedReopenKey, setDismissedReopenKey] = useState<string | null>(() => {
    try {
      return localStorage.getItem('denjxz12_dismissed_reopen_banner');
    } catch {
      return null;
    }
  });

  const [currentTab, setCurrentTab] = useState<TabType>(() => getInitialTabFromUrl());
  const [denjxInitialGameId, setDenjxInitialGameId] = useState<string | undefined>(() => getInitialDenjxGameIdFromUrl());
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [pendingUsersCount, setPendingUsersCount] = useState<number>(0);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('install') === '1';
    } catch {
      return false;
    }
  });
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [isPushModalOpen, setIsPushModalOpen] = useState<boolean>(false);
  const [isInboxOpen, setIsInboxOpen] = useState<boolean>(false);
  const [inboxUnreadCount, setInboxUnreadCount] = useState<number>(0);
  const [isUserGuideOpen, setIsUserGuideOpen] = useState<boolean>(false);
  const [showFavoritePushToast, setShowFavoritePushToast] = useState<boolean>(false);
  const appLang = useAppLanguage();
  const [splashCompleted, setSplashCompleted] = useState<boolean>(false);
  const [splashImageReady, setSplashImageReady] = useState<boolean>(true);
  const [poissonBootSynced, setPoissonBootSynced] = useState<boolean>(false);
  const [, setPoissonRevision] = useState<number>(0);

  // Sécurité chargement d'ouverture (sans blocage si hors-ligne)
  useEffect(() => {
    const t = window.setTimeout(() => {
      setSplashImageReady(true);
    }, 250);
    return () => window.clearTimeout(t);
  }, []);

  // Synchronisation du compteur de messages non lus (enveloppe bleue)
  const refreshInboxUnreadCount = useCallback(async () => {
    if (!user || user.status === 'SUSPENDED') return;
    try {
      const res = await authFetch('/api/inbox/unread-count');
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (data?.success && typeof data.unreadCount === 'number') {
        setInboxUnreadCount(data.unreadCount);
      }
    } catch {
      // Ignore transient network errors
    }
  }, [user, authFetch]);

  useEffect(() => {
    if (!user || user.status === 'SUSPENDED') {
      setInboxUnreadCount(0);
      return;
    }
    refreshInboxUnreadCount();
    const timer = window.setInterval(refreshInboxUnreadCount, 30_000);
    const onFocus = () => refreshInboxUnreadCount();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [user, refreshInboxUnreadCount]);

  const handleInboxNavigatePath = useCallback((rawPath: string) => {
    try {
      if (!rawPath.startsWith('/') || rawPath.startsWith('//')) return;
      const url = new URL(rawPath, window.location.origin);
      const tabParam = (url.searchParams.get('tab') || '').toLowerCase();
      if (tabParam === 'updates' || tabParam === 'app_updates') {
        setCurrentTab('updates');
      } else if (tabParam === 'ai_support' || tabParam === 'support') {
        setCurrentTab('ai_support');
      } else if (tabParam === 'settings') {
        setCurrentTab('settings');
      } else if (tabParam === 'reviews') {
        setCurrentTab('reviews');
      } else if (tabParam === 'history') {
        setCurrentTab('history');
      } else if (tabParam === 'coupons') {
        setCurrentTab('coupons');
      } else if (tabParam === 'football_challenge' || tabParam === 'challenge') {
        setCurrentTab('football_challenge');
      } else if (tabParam === 'home') {
        setCurrentTab('home');
      }
    } catch {
      // Ignore invalid paths
    }
  }, []);

  // Ouverture automatique du guide interactif à la première ouverture après inscription
  useEffect(() => {
    if (!splashCompleted || authLoading || !user || user.status === 'SUSPENDED') return;
    try {
      const pendingKey = `denjxz12_guide_pending_${user.id}`;
      const seenKey = `denjxz12_guide_seen_${user.id}`;
      if (localStorage.getItem(pendingKey) === '1' && !localStorage.getItem(seenKey)) {
        const timer = window.setTimeout(() => {
          setIsUserGuideOpen(true);
        }, 450);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // ignore storage errors
    }
  }, [splashCompleted, authLoading, user]);

  // Synchroniser les paramètres avancés Poisson v5 depuis le serveur & réagir aux modifications utilisateur/admin
  useEffect(() => {
    let active = true;
    const failsafeTimer = window.setTimeout(() => {
      if (active) {
        setPoissonBootSynced(true);
      }
    }, 5500);

    const syncFromServer = async () => {
      try {
        let hasLocalOverride = false;
        try {
          hasLocalOverride = Boolean(localStorage.getItem(POISSON_CONFIG_STORAGE_KEY));
        } catch {
          hasLocalOverride = false;
        }
        if (hasLocalOverride) return;
        const res = await resilientFetch('/api/poisson-config', {
          headers: { Accept: 'application/json' },
          timeoutMs: 6000,
          maxRetries: 1,
        });
        if (res.ok) {
          const data = await safeReadJson<{ success?: boolean; config?: any }>(res);
          if (active && data?.success && data.config) {
            setGlobalPoissonConfig(data.config, { persistLocal: false, emitEvent: false });
            setPoissonRevision((r) => r + 1);
          }
        }
      } catch {
        // Fallback silencieux sur défauts locaux
      } finally {
        window.clearTimeout(failsafeTimer);
        if (active) {
          setPoissonBootSynced(true);
        }
      }
    };
    syncFromServer();

    const handlePoissonUpdate = () => {
      setPoissonRevision((r) => r + 1);
    };
    window.addEventListener('denjxz_poisson_updated', handlePoissonUpdate);
    return () => {
      active = false;
      window.clearTimeout(failsafeTimer);
      window.removeEventListener('denjxz_poisson_updated', handlePoissonUpdate);
    };
  }, []);

  // Sync count of pending user accounts for admin badge
  const refreshPendingCount = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await authFetch('/api/admin/users');
      const data = await safeReadJson<{ success?: boolean; users?: any[] }>(res);
      if (data?.success && data.users) {
        const count = data.users.filter((u: any) => u.status === 'PENDING').length;
        setPendingUsersCount(count);
      }
    } catch {
      // ignore
    }
  }, [isAdmin, authFetch]);

  useEffect(() => {
    if (isAdmin) {
      refreshPendingCount();
    }
  }, [isAdmin, refreshPendingCount, currentTab]);

  // Suivi automatique des visiteurs (pages consultées + présence en ligne en temps réel)
  const effectiveTrackedPage = authLoading
    ? 'home'
    : !user
    ? 'auth'
    : user.status === 'SUSPENDED' && !isAdmin
    ? 'pending'
    : currentTab;

  useEffect(() => {
    sendVisitorAnalytics('track', effectiveTrackedPage);
  }, [effectiveTrackedPage]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        sendVisitorAnalytics('heartbeat', effectiveTrackedPage);
      }
    }, 45000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        sendVisitorAnalytics('heartbeat', effectiveTrackedPage);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [effectiveTrackedPage]);

  // Si l'utilisateur n'est pas admin, il ne peut pas rester sur les onglets admin ou video_ai
  useEffect(() => {
    if (!authLoading && (currentTab === 'admin' || currentTab === 'video_ai') && !isAdmin) {
      setCurrentTab('home');
    }
  }, [authLoading, currentTab, isAdmin]);

  // Associer automatiquement l'ID utilisateur à l'abonnement push actif (pour notifications ciblées)
  useEffect(() => {
    if (user?.id && isSubscribed) {
      void syncPushPreferencesWithServer({ userId: user.id });
    }
  }, [user?.id, isSubscribed]);

  // Navigation instantanée lorsqu'une notification flottante Android / Web Push est cliquée
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'DENJXZ12_NAVIGATE' && typeof event.data.url === 'string') {
        try {
          const parsed = new URL(event.data.url, window.location.origin);
          window.history.replaceState({}, '', parsed.pathname + parsed.search);
          const nextGameId = getInitialDenjxGameIdFromUrl();
          if (nextGameId) setDenjxInitialGameId(nextGameId);
          setCurrentTab(getInitialTabFromUrl());
        } catch {
          // ignore invalid URL
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', handleSwMessage);
  }, []);

  // Synchronisation automatique des mises à jour PWA (Chrome Web, Android et iPhone)
  useEffect(() => {
    const cleanup = initPwaAutoSync();
    return cleanup;
  }, []);
  // L'accueil affiche uniquement les matchs du jour (les prochains jours programmés sont dans Ligues)
  const [selectedDateStr, setSelectedDateStr] = useState<string>(() => getTodayDateStr());
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [leagueFilter, setLeagueFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [matches, setMatches] = useState<MatchData[]>([]);
  const [selectionMeta, setSelectionMeta] = useState<MatchSelectionMeta | null>(null);
  const matchesRef = useRef<MatchData[]>([]);
  useEffect(() => {
    matchesRef.current = matches;
  }, [matches]);
  const [isVerified, setIsVerified] = useState<boolean>(true);
  const [sourceUnavailable, setSourceUnavailable] = useState<boolean>(false);
  const [serverTodayDate, setServerTodayDate] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [lastUpdatedMs, setLastUpdatedMs] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryCountdown, setRetryCountdown] = useState<number | null>(null);

  const [selectedMatchForStats, setSelectedMatchForStats] = useState<MatchData | null>(null);
  const [selectedMatchForTracker, setSelectedMatchForTracker] = useState<MatchData | null>(null);
  const [selectedAiMatchId, setSelectedAiMatchId] = useState<string | null>(null);
  const [deepLinkMatchId, setDeepLinkMatchId] = useState<string | null>(() => {
    try {
      const id = new URLSearchParams(window.location.search).get('matchId');
      return id ? id.trim() : null;
    } catch {
      return null;
    }
  });
  const [highlightedMatchId, setHighlightedMatchId] = useState<string | null>(null);

  // Dark Mode state (protégé contre JSON invalide en cache Android)
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('denjxz12_dark_mode') || localStorage.getItem('fc24_dark_mode');
      return saved ? Boolean(safeJsonParse<boolean>(saved, true)) : true;
    } catch {
      return true;
    }
  });

  // Favorites state (protégé contre JSON invalide en cache Android)
  const [favoriteMatchIds, setFavoriteMatchIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('denjxz12_fav_matches') || localStorage.getItem('fc24_fav_matches');
      const parsed = safeJsonParse<unknown>(saved, []);
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  const [favoriteLeagueIds, setFavoriteLeagueIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('denjxz12_fav_leagues') || localStorage.getItem('fc24_fav_leagues');
      const parsed = safeJsonParse<unknown>(saved, []);
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  // User Profile
  const [profile, setProfile] = useState<UserProfile>(() => ({
    name: user?.name || 'Alexandre P.',
    email: user?.email || 'alex.denjxz12@gmail.com',
    avatarUrl: user?.avatarUrl || '',
    preferredLanguage: getAppLanguage(),
    notificationsEnabled: true,
  }));

  useEffect(() => {
    if (user) {
      setProfile((p) => ({
        ...p,
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl || p.avatarUrl,
      }));
    }
  }, [user]);

  // Sauvegarde dark mode
  useEffect(() => {
    localStorage.setItem('denjxz12_dark_mode', JSON.stringify(isDarkMode));
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  // Sauvegarde favoris et synchronisation Web Push API (alerte T-30 minutes)
  useEffect(() => {
    localStorage.setItem('denjxz12_fav_matches', JSON.stringify(favoriteMatchIds));
    syncFavoritedMatchesWithServer(favoriteMatchIds).catch(() => {});
  }, [favoriteMatchIds]);

  useEffect(() => {
    localStorage.setItem('denjxz12_fav_leagues', JSON.stringify(favoriteLeagueIds));
  }, [favoriteLeagueIds]);

  // Synchroniser les compétitions favorites avec le compte utilisateur connecté
  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    if (Array.isArray(user.favoriteLeagues)) {
      setFavoriteLeagueIds(user.favoriteLeagues);
    }
    authFetch('/api/user/favorite-leagues')
      .then((res) => (res.ok ? safeReadJson<{ success?: boolean; favoriteLeagues?: string[] }>(res) : null))
      .then((data) => {
        if (active && data?.success && Array.isArray(data.favoriteLeagues)) {
          setFavoriteLeagueIds(data.favoriteLeagues);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id, user?.favoriteLeagues, authFetch]);

  const loadMatches = useCallback(async (isManualRefresh = false) => {
    if (!user) {
      setMatches([]);
      setSourceUnavailable(false);
      setIsLoading(false);
      setErrorMessage(null);
      setRetryCountdown(null);
      return;
    }
    if (isManualRefresh) {
      setIsLoading(true);
      setRetryCountdown(null);
    }
    try {
      const res = await authFetch('/api/matches');
      const data = await safeReadJson<{
        success?: boolean;
        sourceAvailable?: boolean;
        todayDate?: string;
        matches?: MatchData[];
        selectionMeta?: MatchSelectionMeta;
        error?: string;
      }>(res);

      if (res.status === 401 || res.status === 403) {
        setMatches([]);
        setSelectionMeta(null);
        setSourceUnavailable(false);
        setErrorMessage(null);
        setRetryCountdown(null);
        return;
      }

      if (!res.ok || !data || data.sourceAvailable === false || !data.success) {
        setMatches([]);
        setSelectionMeta(null);
        setIsVerified(false);
        setSourceUnavailable(true);
        setErrorMessage('Erreur lors de la récupération des données');
        setRetryCountdown(5);
        return;
      }

      if (data.todayDate) {
        setServerTodayDate(data.todayDate);
      }

      if (Array.isArray(data.matches)) {
        const selection = selectPriorityMatches(data.matches, {
          maxMatches: MAX_SELECTED_MATCHES,
          todayDate: data.todayDate || getTodayDateStr(),
          prioritizeTodayPool: false,
        });
        setMatches(selection.selected);
        setSelectionMeta(data.selectionMeta || selection.meta);
        setSourceUnavailable(false);
        setIsVerified(true);
        const now = Date.now();
        setLastUpdatedMs(now);
        setLastUpdated(
          new Date(now).toLocaleTimeString('fr-FR', {
            timeZone: 'Africa/Abidjan',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );
        setErrorMessage(null);
        setRetryCountdown(null);
      } else {
        setMatches([]);
        setSelectionMeta(null);
        setIsVerified(false);
        setSourceUnavailable(true);
        setErrorMessage('Erreur lors de la récupération des données');
        setRetryCountdown(5);
      }
    } catch {
      setMatches([]);
      setSelectionMeta(null);
      setIsVerified(false);
      setSourceUnavailable(true);
      setErrorMessage('Erreur lors de la récupération des données');
      setRetryCountdown(5);
    } finally {
      setIsLoading(false);
    }
  }, [user, authFetch]);

  // Compte à rebours automatique de 5 secondes en cas d'échec de récupération des données football
  useEffect(() => {
    if (!user || !sourceUnavailable || isLoading || retryCountdown === null) return;
    if (retryCountdown <= 0) {
      void loadMatches(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setRetryCountdown((prev) => (prev === null ? null : Math.max(0, prev - 1)));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [user, sourceUnavailable, isLoading, retryCountdown, loadMatches]);

  // Synchronisation rapide toutes les 15 secondes pour les matchs EN DIRECT (scores, périodes, cotes 1xBet)
  const loadLiveMatches = useCallback(async () => {
    if (!user) return;
    try {
      const res = await authFetch('/api/matches/live');
      if (!res.ok) return;
      const data = await safeReadJson<{
        success?: boolean;
        sourceAvailable?: boolean;
        todayDate?: string;
        liveMatches?: MatchData[];
      }>(res);
      if (!data?.success || !Array.isArray(data.liveMatches) || data.liveMatches.length === 0) return;

      if (data.todayDate) {
        setServerTodayDate(data.todayDate);
      }

      setMatches((prev) => {
        if (prev.length === 0) return prev;
        const liveById = new Map<string, MatchData>();
        for (const live of data.liveMatches!) {
          liveById.set(live.id, live);
        }
        // Mise à jour stricte des scores/cotes des matchs déjà sélectionnés (sans dépasser la limite de 20)
        return prev
          .map((existing) => {
            const live = liveById.get(existing.id);
            if (!live) return existing;
            return {
              ...existing,
              status: live.status,
              isLive: live.isLive,
              isFinished: live.isFinished,
              rawStatus: live.rawStatus,
              score: live.score || existing.score,
              odds: live.odds || existing.odds,
              source: live.source || existing.source,
              team1Logo: live.team1Logo || existing.team1Logo,
              team2Logo: live.team2Logo || existing.team2Logo,
            };
          })
          .slice(0, MAX_SELECTED_MATCHES);
      });

      const liveNow = Date.now();
      setLastUpdatedMs(liveNow);
      setLastUpdated(
        new Date(liveNow).toLocaleTimeString('fr-FR', {
          timeZone: 'Africa/Abidjan',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    } catch {
      // Conservation de l'état affiché en cas de micro-coupure entre deux synchronisations
    }
  }, [user, authFetch]);

  useEffect(() => {
    // Charger les matchs pour tous les comptes actifs (les pronostics restent masqués côté serveur si non VIP)
    if (user) {
      loadMatches();
      // Actualisation EN DIRECT toutes les 15 secondes
      const liveInterval = setInterval(() => {
        void loadLiveMatches();
      }, 15000);
      // Actualisation AVANT-MATCHS / calendrier complet toutes les 60 secondes
      const fullInterval = setInterval(() => {
        void loadMatches();
      }, 60000);
      const handleRecovered = () => {
        void loadMatches(false);
        void loadLiveMatches();
      };
      window.addEventListener('online', handleRecovered);
      window.addEventListener('denjxz_connection_restored', handleRecovered);
      return () => {
        clearInterval(liveInterval);
        clearInterval(fullInterval);
        window.removeEventListener('online', handleRecovered);
        window.removeEventListener('denjxz_connection_restored', handleRecovered);
      };
    } else {
      setMatches([]);
      setIsLoading(false);
    }
  }, [user, sessionToken, loadMatches, loadLiveMatches]);

  // Résolution automatique d'un lien profond Telegram (?matchId=...) vers le match exact
  useEffect(() => {
    if (!deepLinkMatchId || matches.length === 0) return;
    const target = matches.find((m) => m.id === deepLinkMatchId);
    if (!target) return;

    setCurrentTab('home');
    setStatusFilter('all');
    setLeagueFilter('all');
    setSearchQuery('');
    setHighlightedMatchId(target.id);
    setSelectedMatchForStats(target);
    setDeepLinkMatchId(null);

    const scrollTimer = window.setTimeout(() => {
      const el = document.getElementById(`match-card-${target.id}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 180);

    const clearHighlightTimer = window.setTimeout(() => {
      setHighlightedMatchId((prev) => (prev === target.id ? null : prev));
    }, 6000);

    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearHighlightTimer);
    };
  }, [deepLinkMatchId, matches]);

  const handleToggleFavoriteMatch = (matchId: string) => {
    setFavoriteMatchIds((prev) => {
      const isAlready = prev.includes(matchId);
      const next = isAlready ? prev.filter((id) => id !== matchId) : [...prev, matchId];
      if (!isAlready && !isSubscribed) {
        setShowFavoritePushToast(true);
      }
      return next;
    });
  };

  const handleToggleFavoriteLeague = (leagueId: string) => {
    setFavoriteLeagueIds((prev) =>
      prev.includes(leagueId) ? prev.filter((id) => id !== leagueId) : [...prev, leagueId]
    );
    if (user?.id) {
      authFetch('/api/user/favorite-leagues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toggleCompetitionId: leagueId }),
      })
        .then((res) => (res.ok ? safeReadJson<{ success?: boolean; favoriteLeagues?: string[] }>(res) : null))
        .then((data) => {
          if (data?.success && Array.isArray(data.favoriteLeagues)) {
            setFavoriteLeagueIds(data.favoriteLeagues);
          }
        })
        .catch(() => {});
    }
  };

  const todayStr = serverTodayDate || getTodayDateStr();

  // Sélection intelligente DENJXZ12 BET : strictement plafonnée à 20 matchs (grands clubs en priorité absolue)
  const homeEligibleMatches = useMemo(() => {
    const selection = selectPriorityMatches(matches, {
      maxMatches: MAX_SELECTED_MATCHES,
      todayDate: todayStr,
      prioritizeTodayPool: false,
    });
    return selection.selected;
  }, [matches, todayStr]);

  const upcomingFallbackMatches = useMemo(() => [] as MatchData[], []);

  // Liste unique des ligues du jour pour le filtre rapide de l'Accueil
  const availableLeagues = useMemo(() => {
    const set = new Set<string>();
    homeEligibleMatches.forEach((m) => {
      if (m.league) set.add(m.league);
    });
    return Array.from(set).sort();
  }, [homeEligibleMatches]);

  // Filtrage des matchs de l'Accueil (aujourd'hui uniquement)
  const filteredMatches = useMemo(() => {
    return homeEligibleMatches.filter((m) => {
      if (statusFilter !== 'all') {
        if (statusFilter === 'top_fiable' && (m.prediction?.confidence || 0) < 85 && (m.prediction?.reliabilityScore || 0) < 85) return false;
        if (statusFilter === 'live' && m.status !== 'LIVE') return false;
        if (statusFilter === 'upcoming' && m.status !== 'UPCOMING') return false;
        if (statusFilter === 'finished' && m.status !== 'FINISHED') return false;
      }
      if (leagueFilter !== 'all' && m.league !== leagueFilter) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const t1 = (m.team1 || '').toLowerCase();
        const t2 = (m.team2 || '').toLowerCase();
        const lg = (m.league || '').toLowerCase();
        if (!t1.includes(q) && !t2.includes(q) && !lg.includes(q)) {
          return false;
        }
      }

      return true;
    });
  }, [homeEligibleMatches, statusFilter, leagueFilter, searchQuery]);

  // Déduplication absolue + garantie finale <= 20 matchs
  const uniqueFilteredMatches = useMemo(
    () => deduplicateMatchList(filteredMatches).slice(0, MAX_SELECTED_MATCHES),
    [filteredMatches]
  );

  // Groupement par ligue garanti sans aucun doublon (Hook au niveau supérieur)
  const matchesByLeague = useMemo(() => {
    return uniqueFilteredMatches.reduce((acc, match) => {
      const key = match.league || "Autres Matchs Officiels";
      if (!acc[key]) acc[key] = [];
      acc[key].push(match);
      return acc;
    }, {} as Record<string, MatchData[]>);
  }, [uniqueFilteredMatches]);

  // Calcul réel de l'avancement du démarrage (0 -> 100 %, jamais simulé)
  const realBootProgress =
    5 +
    (splashImageReady ? 35 : 0) +
    (poissonBootSynced ? 30 : 0) +
    (!authLoading ? 30 : 0);

  const isBootCompleted =
    splashImageReady && poissonBootSynced && !authLoading;

  const bootStatusText = !poissonBootSynced
    ? translate(appLang, 'loadingApp')
    : authLoading
    ? translate(appLang, 'loadingApp')
    : 'DENJXZ12 BET';

  const splashOverlay = !splashCompleted ? (
    <OpeningSplashScreen
      realProgress={realBootProgress}
      statusText={bootStatusText}
      isBootCompleted={isBootCompleted}
      appVersion={INITIAL_APP_VERSION}
      onImageReady={() => setSplashImageReady(true)}
      onComplete={() => setSplashCompleted(true)}
    />
  ) : null;

  // Chargement initial de la session avant affichage (sans éléments flottants désordonnés)
  if (authLoading) {
    return (
      <>
        {splashOverlay}
        <div className="min-h-screen bg-gradient-to-b from-[#061A40] via-[#04112E] to-[#020817] text-white flex flex-col items-center justify-center p-4 space-y-4">
          <img
            src={OPENING_LOGO_SRC}
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = '/pwa-192x192.png';
            }}
            alt="DENJXZ12 BET"
            referrerPolicy="no-referrer"
            className="w-20 h-20 rounded-3xl object-cover border-2 border-amber-400/65 shadow-xl shadow-sky-900/40"
          />
          <div className="text-center space-y-1.5">
            <h2 className="font-black text-lg">
              DENJXZ12 <span className="text-amber-400">BET</span>
            </h2>
            <p className="text-xs text-sky-200/80">{bootStatusText}</p>
          </div>
        </div>
      </>
    );
  }

  // 1. SI NON CONNECTÉ : PRÉSENTATION + INSCRIPTION / CONNEXION (VÉRIFICATION 18+ INCLUSE)
  if (!user) {
    return (
      <>
        {splashOverlay}
        <AuthGateView />
      </>
    );
  }

  // 2. SI LE COMPTE EST SUSPENDU PAR L'ADMINISTRATEUR
  const isAccountBlocked = user.status === 'SUSPENDED';
  if (isAccountBlocked && !isAdmin) {
    return (
      <div className="min-h-screen bg-[#020817] text-slate-100 flex flex-col relative">
        <ChristmasAtmosphere />
        {splashOverlay}
        {/* Header simple avec profil et déconnexion */}
        <Header
          lastUpdated={null}
          isVerified={false}
          isLoading={false}
          isDarkMode={isDarkMode}
          onRefresh={() => {}}
          onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
          errorMessage={null}
        />
        <main className="flex-1 relative z-10">
          <PendingApprovalView />
        </main>
        <AdminPanelModal />
        <SubscriptionModal />
      </div>
    );
  }

  // 3. SI LE COMPTE EST ACTIF (OU SI ADMINISTRATEUR) : ACCÈS À L'APPLICATION

  return (
    <MotionConfig reducedMotion="user">
    <div className="dz-category-shell dz-typography-scope min-h-screen overflow-x-hidden bg-[#F4F7FB] dark:bg-[#020817] text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200 relative">
      <ChristmasAtmosphere />
      {splashOverlay}
      <OfflineIndicator />
      {/* Header */}
      <Header
        lastUpdated={lastUpdated}
        isVerified={isVerified}
        isLoading={isLoading}
        isDarkMode={isDarkMode}
        onRefresh={() => loadMatches(true)}
        onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
        errorMessage={errorMessage}
        onNavigateToAdmin={() => setCurrentTab('admin')}
        onOpenSettings={() => setCurrentTab('settings')}
        onOpenDrawer={() => setIsDrawerOpen(true)}
        pendingCount={pendingUsersCount}
        onOpenInstallModal={() => setIsInstallModalOpen(true)}
        onOpenProfileModal={() => setIsProfileModalOpen(true)}
        onOpenPushModal={() => setIsPushModalOpen(true)}
        isPushActive={isSubscribed}
        onOpenInbox={() => setIsInboxOpen(true)}
        inboxUnreadCount={inboxUnreadCount}
      />

      {/* Menu Latéral Animé */}
      <SideDrawerMenu
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        user={user}
        isAdmin={isAdmin}
        isVip={isVip}
        isVipPurchaseEnabled={isVipPurchaseEnabled}
        isDarkMode={isDarkMode}
        onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
        favoritesCount={favoriteMatchIds.length}
        pendingCount={pendingUsersCount}
        isPushActive={isSubscribed}
        onOpenProfileModal={() => setIsProfileModalOpen(true)}
        onOpenSubscriptionModal={openSubscriptionModal}
        onOpenPushModal={() => setIsPushModalOpen(true)}
        onOpenInstallModal={() => setIsInstallModalOpen(true)}
        onOpenGuide={() => setIsUserGuideOpen(true)}
        onLogout={logout}
      />

      {/* Bannière d'annonce automatique lors de la réouverture des abonnements VIP post-Noël */}
      {isVipPurchaseEnabled &&
        vipConfig.reopeningAnnouncement.enabled &&
        dismissedReopenKey !== (vipConfig.reactivatedAt || vipConfig.updatedAt) && (
          <div className="max-w-6xl mx-auto w-full px-3 sm:px-5 pt-3 relative z-10">
            <div className="rounded-2xl bg-gradient-to-r from-[#061329] via-[#0B204A] to-[#0284C7] text-white border border-amber-300/50 px-4 py-3 shadow-md flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-300/45 flex items-center justify-center shrink-0">
                  <Gift className="w-4 h-4 text-amber-300" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-black text-amber-200 truncate">
                    {vipConfig.reopeningAnnouncement.title}
                  </div>
                  <p className="text-[11px] text-white/90 line-clamp-2">
                    {vipConfig.reopeningAnnouncement.message}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={openSubscriptionModal}
                  className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black flex items-center gap-1 shadow-xs transition"
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>Voir les tarifs</span>
                </button>
                <button
                  type="button"
                  aria-label="Fermer l'annonce de réouverture VIP"
                  onClick={() => {
                    const key = vipConfig.reactivatedAt || vipConfig.updatedAt;
                    setDismissedReopenKey(key);
                    try {
                      localStorage.setItem('denjxz12_dismissed_reopen_banner', key);
                    } catch {
                      // ignore
                    }
                  }}
                  className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-black/20 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Bannière automatique de nouvelle mise à jour disponible */}
      {currentTab !== 'updates' && (
        <AppUpdateBanner onOpenUpdates={() => setCurrentTab('updates')} />
      )}

      {/* Main Content Area with Fluid Page Transitions */}
      <main className="flex-1 pb-24 relative z-10 overflow-x-clip">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
        {currentTab === 'home' && (
            <div className="space-y-4">
              {/* 1. Dashboard Analytique Sombre & Statut IA (Matchs du jour uniquement) */}
              <HeroIntelligence
                filteredMatchesCount={uniqueFilteredMatches.length}
                matches={homeEligibleMatches}
                onGoToCoupons={() => setCurrentTab('coupon')}
                onGoToFifa={() => setCurrentTab('fifa')}
                onGoToSega={() => setCurrentTab('sega')}
                onGoToFortune={() => {
                  setDenjxInitialGameId('fortune_pomme');
                  setCurrentTab('denjxgame');
                }}
                onGoToTipsterProfile={() => setCurrentTab('tipster_profile')}
                onGoToAiAnalysis={() => {
                  setSelectedAiMatchId(null);
                  setCurrentTab('ai_analysis');
                }}
                onGoToVideoAi={() => {
                  if (isAdmin) setCurrentTab('video_ai');
                }}
                onGoToHistory={() => setCurrentTab('history')}
                onGoToFavorites={() => setCurrentTab('favorites')}
                onGoToFootball={() => {
                  const el = document.getElementById('matches-deck-anchor');
                  el?.scrollIntoView({ behavior: 'smooth' });
                }}
                onGoToLeagues={() => setCurrentTab('leagues')}
                onOpenInstallModal={() => setIsInstallModalOpen(true)}
                onOpenStats={(m) => setSelectedMatchForStats(m)}
                favoritesCount={favoriteMatchIds.length}
                isAdmin={isAdmin}
              />

              {/* 2. Centre de Commande Unifié : Matchs d'aujourd'hui, Statuts, Recherche et Ligues */}
              <div id="matches-deck-anchor" data-tour="matches-deck">
                <CommandDeck
                  selectedDateStr={selectedDateStr}
                  onSelectDate={setSelectedDateStr}
                  currentFilter={statusFilter}
                  onFilterChange={setStatusFilter}
                  matches={homeEligibleMatches}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  selectedLeague={leagueFilter}
                  onSelectLeague={setLeagueFilter}
                  leagues={availableLeagues}
                  onGoToLeagues={() => setCurrentTab('leagues')}
                />
              </div>

              {/* Matches list or Safety Banner */}
              <div className="max-w-6xl mx-auto px-3 sm:px-5 py-2 space-y-6">
                <SourceStatusIndicator
                  lastUpdated={lastUpdated}
                  lastUpdatedMs={lastUpdatedMs}
                  isLoading={isLoading}
                  isVerified={isVerified}
                  sourceUnavailable={sourceUnavailable}
                  errorMessage={errorMessage}
                  retryCountdown={retryCountdown}
                  onRefresh={() => loadMatches(true)}
                />
                <WelcomeBonusCard />

                {matches.length > 0 && (
                  <div className="rounded-2xl bg-white/95 dark:bg-[#061329]/95 border border-sky-200/80 dark:border-sky-700/45 px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-xs">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                        <span>Sélection IA intelligente · {homeEligibleMatches.length}/{MAX_SELECTED_MATCHES} matchs</span>
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-sky-200/80">
                        {selectionMeta?.ruleSummary ||
                          `Priorité absolue aux 19 grands clubs, complété jusqu’à ${MAX_SELECTED_MATCHES} matchs maximum.`}
                        {selectionMeta && selectionMeta.totalAvailable > homeEligibleMatches.length
                          ? ` · ${selectionMeta.totalAvailable} analysables`
                          : ''}
                      </p>
                    </div>
                    {selectionMeta && selectionMeta.bigClubSelectedCount > 0 && (
                      <div className="text-[11px] font-extrabold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/35 px-3 py-1.5 rounded-xl shrink-0">
                        {selectionMeta.bigClubSelectedCount} grand{selectionMeta.bigClubSelectedCount > 1 ? 's' : ''} club{selectionMeta.bigClubSelectedCount > 1 ? 's' : ''}
                      </div>
                    )}
                  </div>
                )}

                {!hasVipAccess && (
                  <div className="rounded-2xl bg-[#061329] text-white border border-sky-400/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-md">
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs sm:text-sm font-black text-amber-300">
                        Matchs en direct &amp; du jour ouverts — Pronostics verrouillés 🔒
                      </p>
                      <p className="text-[11px] text-sky-100/80 leading-snug">
                        {isVipPurchaseEnabled
                          ? 'Vous consultez les affiches et scores réels. Débloquez le VIP pour afficher les pronostics Football, FIFA, SEGA et Historique.'
                          : 'Vous consultez les affiches et scores réels. Les pronostics Football, FIFA, SEGA et Historique sont verrouillés (abonnements suspendus pour le moment).'}
                      </p>
                    </div>
                    {isVipPurchaseEnabled && (
                      <button
                        type="button"
                        onClick={openSubscriptionModal}
                        className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-110 text-white text-xs font-black flex items-center gap-1.5 shrink-0 transition"
                      >
                        <Crown className="w-3.5 h-3.5 text-amber-300" />
                        <span>Débloquer VIP</span>
                      </button>
                    )}
                  </div>
                )}

                {isLoading && matches.length === 0 ? (
                  <div className="py-16 text-center space-y-3">
                    <div className="w-10 h-10 border-4 border-sky-500 border-t-amber-400 rounded-full animate-spin mx-auto"></div>
                    <p className="text-xs text-slate-600 dark:text-sky-200/80 font-semibold">
                      {translate(appLang, 'loadingMatches')}
                    </p>
                  </div>
                ) : uniqueFilteredMatches.length === 0 ? (
                  <div className="bg-white/95 dark:bg-[#061329]/95 border-2 border-dashed border-sky-400/45 dark:border-amber-400/35 rounded-3xl p-6 sm:p-8 text-center space-y-4 my-4 shadow-sm backdrop-blur-sm">
                    <div className="w-14 h-14 rounded-full bg-sky-50 dark:bg-[#0B204A] text-sky-600 dark:text-amber-400 flex items-center justify-center mx-auto shadow-sm border border-sky-200/70 dark:border-sky-500/35">
                      <ShieldAlert className="w-7 h-7" />
                    </div>

                    <div>
                      <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-amber-200 mb-2 whitespace-pre-line">
                        {sourceUnavailable
                          ? 'Erreur lors de la récupération des données'
                          : errorMessage || "Aucun match prévu aujourd’hui pour ce filtre."}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-sky-200/75 max-w-md mx-auto leading-relaxed">
                        {sourceUnavailable
                          ? "Par sécurité, aucun match, statistique ou cote fictive n’est affiché tant que la synchronisation n’est pas rétablie."
                          : "Seuls les matchs qui jouent aujourd'hui sont affichés sur l'accueil. Réessayez ou consultez l'onglet Championnats."}
                      </p>
                      {sourceUnavailable && typeof retryCountdown === 'number' && retryCountdown > 0 && (
                        <p className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 text-xs font-black text-rose-700 dark:text-rose-300 tabular-nums">
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>
                            Mise à jour des données dans {retryCountdown} seconde{retryCountdown > 1 ? 's' : ''}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {!sourceUnavailable && (
                        <>
                          <button
                            onClick={() => {
                              setLeagueFilter('all');
                              setStatusFilter('all');
                            }}
                            className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-200 dark:bg-[#0B204A] text-slate-800 dark:text-slate-100 text-xs font-bold hover:bg-slate-300 dark:hover:bg-[#102C64] transition"
                          >
                            Réinitialiser les filtres
                          </button>
                          <button
                            onClick={() => setCurrentTab('leagues')}
                            className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-sky-900/60 text-white text-xs font-bold hover:brightness-110 transition"
                          >
                            Voir les Championnats
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => {
                          setRetryCountdown(null);
                          void loadMatches(true);
                        }}
                        disabled={isLoading}
                        className="min-h-[40px] px-5 py-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white text-xs font-extrabold shadow-md shadow-sky-900/25 inline-flex items-center gap-1.5 hover:brightness-110 transition disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                        <span>{sourceUnavailable ? 'Réessayer' : translate(appLang, 'refresh')}</span>
                      </button>
                    </div>

                    {!sourceUnavailable && upcomingFallbackMatches.length > 0 && (
                      <div className="pt-4 border-t border-slate-200/70 dark:border-sky-800/40 text-left space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-amber-200">
                            Prochains matchs officiels ({upcomingFallbackMatches.length})
                          </h4>
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-sky-200/70">
                            Prochaines journées
                          </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                          {upcomingFallbackMatches.map((match, idx) => (
                            <MatchCard
                              key={match.id}
                              index={idx}
                              match={match}
                              isHighlighted={highlightedMatchId === match.id}
                              isFavorite={favoriteMatchIds.includes(match.id)}
                              onToggleFavorite={handleToggleFavoriteMatch}
                              onOpenStats={(m) => setSelectedMatchForStats(m)}
                              onOpenTracker={(m) => setSelectedMatchForTracker(m)}
                              onOpenAiAnalysis={(m) => {
                                setSelectedAiMatchId(m.id);
                                setCurrentTab('ai_analysis');
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  (() => {
                    let cardIndexCounter = 0;
                    return (
                      <div key={`matches-container-${leagueFilter}-${statusFilter}`} className="space-y-6">
                        {(Object.entries(matchesByLeague) as [string, MatchData[]][]).map(([leagueName, leagueMatches]) => (
                          <motion.section
                            key={leagueName}
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.25 }}
                            className="space-y-3"
                          >
                            <div className="flex items-center justify-between pb-1.5 border-b border-slate-200 dark:border-sky-800/45">
                              <div className="flex items-center gap-2">
                                <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#0B204A] to-[#061329] border border-amber-400/45 flex items-center justify-center shadow-xs">
                                  <Trophy className="w-3.5 h-3.5 text-amber-300" />
                                </span>
                                <h3 className="dz-section-title text-slate-900 dark:text-white">
                                  {leagueName}
                                </h3>
                                <span className="dz-meta text-sky-700 dark:text-amber-300 bg-sky-50 dark:bg-[#0B204A] border border-sky-200/80 dark:border-sky-700/50 px-2.5 py-0.5 rounded-full">
                                  {leagueMatches.length}
                                </span>
                              </div>
                              <Snowflake className="w-3.5 h-3.5 text-sky-400/70 dark:text-amber-300/60 shrink-0" />
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                              {leagueMatches.map((match) => {
                                const currentIndex = cardIndexCounter++;
                                return (
                                  <MatchCard
                                    key={match.id}
                                    index={currentIndex}
                                    match={match}
                                    isHighlighted={highlightedMatchId === match.id}
                                    isFavorite={favoriteMatchIds.includes(match.id)}
                                    onToggleFavorite={handleToggleFavoriteMatch}
                                    onOpenStats={(m) => setSelectedMatchForStats(m)}
                                    onOpenTracker={(m) => setSelectedMatchForTracker(m)}
                                    onOpenAiAnalysis={(m) => {
                                      setSelectedAiMatchId(m.id);
                                      setCurrentTab('ai_analysis');
                                    }}
                                  />
                                );
                              })}
                            </div>
                          </motion.section>
                        ))}
                      </div>
                    );
                  })()
                )}

                {/* Bannière Téléchargement Application & APK */}
                <DownloadAppBanner />
              </div>
            </div>
        )}

        {currentTab === 'fifa' && (
          <FifaTab
            onOpenSettings={() => setCurrentTab('settings')}
            onSelectCouponMatch={() => setCurrentTab('coupon')}
            onOpenFortune={() => {
              setDenjxInitialGameId('fortune_pomme');
              setCurrentTab('denjxgame');
            }}
          />
        )}

        {currentTab === 'sega' && (
          <SegaTab
            onOpenFortune={() => {
              setDenjxInitialGameId('fortune_pomme');
              setCurrentTab('denjxgame');
            }}
          />
        )}

        {currentTab === 'denjxgame' && (
          <DenjxGameTab
            initialGameId={denjxInitialGameId}
            onNavigateTab={setCurrentTab}
          />
        )}

        {currentTab === 'tipster_profile' && (
          <TipsterProfileTab
            matches={matches}
            onOpenProfileModal={() => setIsProfileModalOpen(true)}
            onOpenAiAnalysisForMatch={(matchId) => {
              setSelectedAiMatchId(matchId);
              setCurrentTab('ai_analysis');
            }}
          />
        )}

        {currentTab === 'ai_analysis' && (
          <div className="dz-typography-scope">
            <MatchAiAnalysisTab
              matches={matches}
              initialMatchId={selectedAiMatchId}
              onClearInitialMatchId={() => setSelectedAiMatchId(null)}
              onOpenCoupons={() => setCurrentTab('coupon')}
              onOpenFootballChallenge={() => setCurrentTab('football_challenge')}
            />
          </div>
        )}

        {currentTab === 'football_challenge' && (
          <FootballChallengeTab onOpenAiAnalysis={() => setCurrentTab('ai_analysis')} />
        )}

        {currentTab === 'video_ai' && isAdmin && <VideoGeneratorTab matches={matches} />}

        {currentTab === 'coupon' && (
          <CouponTab
            matches={matches}
            isVerified={isVerified}
            sourceUnavailable={sourceUnavailable}
            onOpenStats={(m) => setSelectedMatchForStats(m)}
          />
        )}

        {currentTab === 'history' && (
          <HistoryTab
            matches={matches}
            onOpenStats={(m) => setSelectedMatchForStats(m)}
          />
        )}

        {currentTab === 'leagues' && (
          <LeaguesTab
            matches={matches}
            favoriteLeagueIds={favoriteLeagueIds}
            onToggleFavoriteLeague={handleToggleFavoriteLeague}
            onBackHome={() => setCurrentTab('home')}
            onOpenAiAnalysis={(m) => {
              setSelectedAiMatchId(m.id);
              setCurrentTab('ai_analysis');
            }}
            onOpenStats={(m) => setSelectedMatchForStats(m)}
            onOpenTracker={(m) => setSelectedMatchForTracker(m)}
          />
        )}

        {currentTab === 'favorites' && (
          <FavoritesTab
            favoriteMatchIds={favoriteMatchIds}
            favoriteLeagueIds={favoriteLeagueIds}
            matches={matches}
            onToggleFavoriteMatch={handleToggleFavoriteMatch}
            onOpenStats={(m) => setSelectedMatchForStats(m)}
            onOpenTracker={(m) => setSelectedMatchForTracker(m)}
            onOpenAiAnalysis={(m) => {
              setSelectedAiMatchId(m.id);
              setCurrentTab('ai_analysis');
            }}
            onGoToLeagues={() => setCurrentTab('leagues')}
          />
        )}

        {currentTab === 'settings' && (
          <SettingsTab
            profile={profile}
            isDarkMode={isDarkMode}
            onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
            onUpdateProfile={(updated) => {
              if (updated.preferredLanguage) {
                const persistedLang = setAppLanguage(updated.preferredLanguage);
                setProfile((p) => ({ ...p, ...updated, preferredLanguage: persistedLang }));
              } else {
                setProfile((p) => ({ ...p, ...updated }));
              }
            }}
            isVerified={isVerified}
            onNavigateToAdmin={() => setCurrentTab('admin')}
            onOpenProfileModal={() => setIsProfileModalOpen(true)}
            onOpenUpdates={() => setCurrentTab('updates')}
            onOpenAiSupport={() => setCurrentTab('ai_support')}
            onOpenReviews={() => setCurrentTab('reviews')}
          />
        )}

        {currentTab === 'updates' && (
          <AppUpdateView onBack={() => setCurrentTab('settings')} />
        )}

        {currentTab === 'ai_support' && (
          <AiSupportView onBack={() => setCurrentTab('settings')} />
        )}

        {currentTab === 'reviews' && (
          <UserReviewsView onBack={() => setCurrentTab('settings')} />
        )}

        {/* Page Dédiée Administrateur */}
        {currentTab === 'admin' && isAdmin && (
          <AdminPageView
            onBackToHome={() => setCurrentTab('home')}
            onOpenVideoAi={() => setCurrentTab('video_ai')}
            initialSection={isOneXBetShareTargetUrl() ? '1XBET_ANDROID' : undefined}
          />
        )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Floating Exchange Chat Widget */}
      <FloatingChatWidget />

      {/* Stats Modal */}
      <StatsModal
        match={selectedMatchForStats}
        onClose={() => setSelectedMatchForStats(null)}
      />

      {/* Tracker 2D en Direct Modal */}
      <RealMatchTrackerModal
        match={selectedMatchForTracker}
        onClose={() => setSelectedMatchForTracker(null)}
      />

      {/* Modales d'Authentification, Abonnement & Panneau Admin */}
      <AuthModal />
      <SubscriptionModal />
      <AdminPanelModal />
      <PWAInstallModal
        isOpen={isInstallModalOpen}
        onClose={() => setIsInstallModalOpen(false)}
      />
      <PWAInstallBanner onOpenManualGuide={() => setIsInstallModalOpen(true)} />
      <InteractiveUserGuide
        isOpen={isUserGuideOpen}
        onClose={() => {
          setIsUserGuideOpen(false);
          if (user?.id) {
            try {
              localStorage.setItem(`denjxz12_guide_seen_${user.id}`, '1');
              localStorage.removeItem(`denjxz12_guide_pending_${user.id}`);
            } catch {
              // ignore storage errors
            }
          }
        }}
        onComplete={() => {
          setIsUserGuideOpen(false);
          if (user?.id) {
            try {
              localStorage.setItem(`denjxz12_guide_seen_${user.id}`, '1');
              localStorage.removeItem(`denjxz12_guide_pending_${user.id}`);
            } catch {
              // ignore storage errors
            }
          }
        }}
        onNavigateTab={setCurrentTab}
        userName={user?.name}
      />
      <ProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        onOpenSubscriptionModal={openSubscriptionModal}
      />
      <PushNotificationModal
        isOpen={isPushModalOpen}
        onClose={() => setIsPushModalOpen(false)}
        favoriteMatchIds={favoriteMatchIds}
      />
      <InternalInboxModal
        isOpen={isInboxOpen}
        onClose={() => {
          setIsInboxOpen(false);
          refreshInboxUnreadCount();
        }}
        onUnreadChange={setInboxUnreadCount}
        onNavigatePath={handleInboxNavigatePath}
      />
      <InAppNotificationBanner onNavigateToTab={(tab) => setCurrentTab(tab)} />

      {/* Toast incitatif d'activation des alertes push 30 min lors de l'ajout en favoris */}
      {showFavoritePushToast && !isSubscribed && (
        <div className="fixed bottom-20 left-4 right-4 max-w-md mx-auto z-50 bg-[#061329]/95 text-white p-3.5 rounded-2xl shadow-2xl border border-amber-400/50 backdrop-blur-md flex items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-4 duration-300">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-sky-500/20 text-amber-300 flex items-center justify-center shrink-0 border border-amber-400/40">
              <Sparkles className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-black truncate">Match ajouté aux favoris</p>
              <p className="text-[11px] text-sky-100/80">Recevez une alerte push 30 min avant le coup d&apos;envoi !</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => {
                setShowFavoritePushToast(false);
                setIsPushModalOpen(true);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-110 text-white text-[11px] font-black transition shadow-xs"
            >
              Activer
            </button>
            <button
              onClick={() => setShowFavoritePushToast(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-white transition text-xs"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Fixed Bottom Navigation Bar */}
      <BottomNav
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        favoritesCount={favoriteMatchIds.length}
        isAdmin={isAdmin}
        pendingCount={pendingUsersCount}
      />
    </div>
    </MotionConfig>
  );
}

export default function App() {
  const isStandaloneTracker =
    typeof window !== 'undefined' &&
    window.location.pathname.replace(/\/+$/, '').toLowerCase() === '/tracker';

  if (isStandaloneTracker) {
    const params = new URLSearchParams(window.location.search);
    const matchId = params.get('matchId') || '';
    return <StandaloneTrackerPage matchId={matchId} />;
  }

  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
