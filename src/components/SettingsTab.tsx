import React, { useState, useEffect } from 'react';
import { UserProfile, PartnerConfig, PoissonAdvancedConfig, ADMIN_WHATSAPP_URL, ADMIN_WHATSAPP_NUMBER, INITIAL_APP_VERSION } from '../types';
import { useAuth } from '../context/AuthContext';
import {
  Sun,
  Moon,
  Globe,
  ShieldCheck,
  Info,
  Coins,
  MessageCircle,
  ExternalLink,
  LogOut,
  User,
  Crown,
  Download,
  Smartphone,
  BellRing,
  Send,
  ChevronRight,
  ChevronDown,
  Handshake,
  Copy,
  Check,
  Sliders,
  RotateCcw,
  Crosshair,
  RefreshCw,
  Bot,
  Star,
  Camera
} from 'lucide-react';
import { PWAInstallModal } from './PWAInstallModal';
import { getInstallableAppUrl } from '../hooks/usePWAInstall';
import { AppLogo } from './AppLogo';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { PushNotificationModal } from './PushNotificationModal';
import { formatVipDate } from '../utils/vipAccess';
import {
  DEFAULT_POISSON_CONFIG,
  getGlobalPoissonConfig,
  setGlobalPoissonConfig,
  resetGlobalPoissonConfig,
  computePenaltyPrediction
} from '../utils/mathPrediction';
import { useAppLanguage, translate, setAppLanguage } from '../utils/i18n';
import {
  applyPwaUpdateNow,
  checkForPwaUpdate,
  getPwaUpdateStatus,
  PwaUpdateStatus,
  subscribePwaUpdateStatus,
} from '../utils/pwaUpdateManager';

interface SettingsTabProps {
  profile: UserProfile;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  onUpdateProfile: (updated: Partial<UserProfile>) => void;
  isVerified: boolean;
  onNavigateToAdmin?: () => void;
  onOpenProfileModal?: () => void;
  onOpenUpdates?: () => void;
  onOpenAiSupport?: () => void;
  onOpenReviews?: () => void;
}

const DEFAULT_PARTNER_CONFIG: PartnerConfig = {
  partnerUserId: '...........',
  promoCode: 'DENJXZ12',
  minDeposit: '1 $',
  status: 'Actif',
  registrationUrl: 'https://1xbet.com',
  conditions:
    'Inscrivez-vous sur 1XBET avec le code partenaire DENJXZ12 et effectuez un dépôt minimum de 1 $ pour bénéficier des avantages partenaires.',
};

const normalizePartnerUrl = (rawUrl: string): string => {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return 'https://1xbet.com';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
};

const getNumericDisplayId = (userId?: string): string => {
  if (userId) {
    let hash = 2166136261;
    for (let i = 0; i < userId.length; i++) {
      hash ^= userId.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const num = (Math.abs(hash) % 90000000) + 10000000;
    return String(num);
  }
  try {
    const saved = localStorage.getItem('denjxz_guest_numeric_id');
    if (saved && /^\d{8}$/.test(saved)) return saved;
    const generated = String(Math.floor(10000000 + Math.random() * 90000000));
    localStorage.setItem('denjxz_guest_numeric_id', generated);
    return generated;
  } catch {
    return '79342434';
  }
};

export const SettingsTab: React.FC<SettingsTabProps> = ({
  profile,
  isDarkMode,
  onToggleDarkMode,
  onUpdateProfile,
  isVerified,
  onNavigateToAdmin,
  onOpenProfileModal,
  onOpenUpdates,
  onOpenAiSupport,
  onOpenReviews,
}) => {
  const appLang = useAppLanguage();
  const {
    user,
    isAdmin,
    isVip,
    vipStatus,
    vipConfig,
    effectiveVipPlans,
    isVipPurchaseEnabled,
    authFetch,
    openAuthModal,
    openSubscriptionModal,
    openAdminModal,
    logout,
  } = useAuth();

  const [showPWAModal, setShowPWAModal] = useState<boolean>(false);
  const [showPushModal, setShowPushModal] = useState<boolean>(false);
  const [showSystemInfo, setShowSystemInfo] = useState<boolean>(false);
  const [showPartnerInfo, setShowPartnerInfo] = useState<boolean>(true);
  const [showPoissonConfig, setShowPoissonConfig] = useState<boolean>(false);
  const [poissonConfig, setPoissonConfig] = useState<PoissonAdvancedConfig>(() => getGlobalPoissonConfig());
  const [poissonSyncSaved, setPoissonSyncSaved] = useState<boolean>(false);
  const [partnerConfig, setPartnerConfig] = useState<PartnerConfig>(DEFAULT_PARTNER_CONFIG);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [hasAppUpdate, setHasAppUpdate] = useState<boolean>(false);
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);
  const [pwaStatus, setPwaStatus] = useState<PwaUpdateStatus>(() => getPwaUpdateStatus());
  const [updateCheckFeedback, setUpdateCheckFeedback] = useState<string | null>(null);
  const [reviewsSummary, setReviewsSummary] = useState<{ averageRating: number; totalReviews: number } | null>(null);
  const [aiUnreadAdminCount, setAiUnreadAdminCount] = useState<number>(0);
  const [avatarLoadError, setAvatarLoadError] = useState<boolean>(false);
  const { isSubscribed, sendTestNotification, isTesting } = usePushNotifications();

  useEffect(() => {
    setAvatarLoadError(false);
  }, [user?.avatarUrl]);

  useEffect(() => {
    const unsub = subscribePwaUpdateStatus((status) => {
      setPwaStatus(status);
    });
    return unsub;
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`/api/app-update/check?clientVersion=${encodeURIComponent(INITIAL_APP_VERSION)}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.success && data.updateAvailable) {
          setHasAppUpdate(true);
          setAvailableVersion(data.latestVersion || null);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/reviews', { headers: { Accept: 'application/json' }, cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.success) {
          setReviewsSummary({
            averageRating: Number(data.averageRating ?? data.summary?.averageRating ?? 0),
            totalReviews: Number(data.totalReviews ?? data.summary?.totalReviews ?? 0),
          });
        }
      })
      .catch(() => {});

    if (user) {
      authFetch('/api/ai-support/conversations', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (active && data?.success && Array.isArray(data.conversations)) {
            const unread = data.conversations.reduce(
              (acc: number, c: { unreadByUser?: boolean }) => acc + (c?.unreadByUser ? 1 : 0),
              0
            );
            setAiUnreadAdminCount(unread);
          }
        })
        .catch(() => {});
    } else {
      setAiUnreadAdminCount(0);
    }

    return () => {
      active = false;
    };
  }, [user, authFetch]);

  const handleManualCheckUpdates = async () => {
    setUpdateCheckFeedback(null);
    const result = await checkForPwaUpdate({ autoApplyOnLaunch: false });
    if (result.updateAvailable) {
      setUpdateCheckFeedback(`Version ${result.latestVersion} disponible — appuyez sur Mettre à jour.`);
    } else {
      setUpdateCheckFeedback(`Application à jour (${result.installedVersion})`);
      window.setTimeout(() => setUpdateCheckFeedback(null), 4000);
    }
  };

  const numericUserId = React.useMemo(() => getNumericDisplayId(user?.id), [user?.id]);

  const hasUnlockedAccess = Boolean(user && (isVip || isAdmin));

  const accessSubtitle = !user
    ? 'Accès verrouillé'
    : isAdmin
    ? 'Administrateur · VIP Illimité'
    : vipStatus.isVipActive
    ? `${vipStatus.statusLabel}${vipStatus.expiresAt ? ` · Exp. ${formatVipDate(vipStatus.expiresAt)}` : ''}`
    : vipStatus.isExpired
    ? `Abonnement VIP expiré (${formatVipDate(vipStatus.expiresAt)})`
    : 'Accès verrouillé · Pass VIP requis';

  const handleTopIdCardClick = () => {
    if (!user) {
      openAuthModal();
    } else if (!hasUnlockedAccess) {
      if (isVipPurchaseEnabled) {
        openSubscriptionModal();
      } else if (onOpenProfileModal) {
        onOpenProfileModal();
      }
    } else if (onOpenProfileModal) {
      onOpenProfileModal();
    }
  };

  const fetchPartnerConfig = async () => {
    try {
      const res = await fetch('/api/partner-config', {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.success && data.config) {
          setPartnerConfig(data.config);
        }
      }
    } catch {
      // Conserve la configuration par défaut si hors ligne
    }
  };

  useEffect(() => {
    fetchPartnerConfig();
    const handleUpdated = () => {
      fetchPartnerConfig();
    };
    const handlePoissonUpdated = () => {
      setPoissonConfig(getGlobalPoissonConfig());
    };
    window.addEventListener('denjxz_partner_updated', handleUpdated);
    window.addEventListener('denjxz_poisson_updated', handlePoissonUpdated);
    return () => {
      window.removeEventListener('denjxz_partner_updated', handleUpdated);
      window.removeEventListener('denjxz_poisson_updated', handlePoissonUpdated);
    };
  }, []);

  const updatePoissonField = (field: keyof Omit<PoissonAdvancedConfig, 'updatedAt'>, value: number) => {
    const next = setGlobalPoissonConfig({ ...poissonConfig, [field]: value });
    setPoissonConfig(next);
  };

  const applyPoissonPreset = (preset: Omit<PoissonAdvancedConfig, 'updatedAt'>) => {
    const next = setGlobalPoissonConfig(preset);
    setPoissonConfig(next);
  };

  const handleResetPoisson = () => {
    const next = resetGlobalPoissonConfig();
    setPoissonConfig(next);
  };

  const handleSavePoissonToServer = async () => {
    if (!isAdmin) return;
    try {
      const res = await authFetch('/api/admin/poisson-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(poissonConfig),
      });
      if (res.ok) {
        setPoissonSyncSaved(true);
        setTimeout(() => setPoissonSyncSaved(false), 2500);
      }
    } catch {
      // Ignore network failure
    }
  };

  const handleCopyPromoCode = async () => {
    const codeToCopy = partnerConfig.promoCode || 'DENJXZ12';
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(codeToCopy);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = codeToCopy;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      setCopiedCode(false);
    }
  };

  const partnerStatusLower = (partnerConfig.status || '').toLowerCase();
  const isPartnerActive = partnerStatusLower.includes('actif') && !partnerStatusLower.includes('inactif');
  const safeRegistrationUrl = normalizePartnerUrl(partnerConfig.registrationUrl);

  return (
    <div className="max-w-3xl mx-auto px-3 sm:px-4 py-4 space-y-3">
      {/* Carte ID utilisateur en haut avec photo de profil */}
      <div className="w-full rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 px-4 py-4 shadow-xs hover:border-amber-400/70 dark:hover:border-amber-400/60 transition space-y-3">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleTopIdCardClick}
            className="flex items-center gap-3.5 min-w-0 flex-1 text-left"
          >
            <div className="relative w-14 h-14 shrink-0">
              <div className="w-14 h-14 rounded-full overflow-hidden bg-sky-50 dark:bg-[#081736] text-[#0EA5E9] dark:text-amber-300 border-2 border-sky-300 dark:border-amber-400/60 flex items-center justify-center shadow-xs">
                {user?.avatarUrl && !avatarLoadError ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.name || 'Photo de profil'}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarLoadError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : user?.name ? (
                  <span className="font-black text-xl text-[#0284C7] dark:text-amber-300">
                    {user.name.slice(0, 1).toUpperCase()}
                  </span>
                ) : (
                  <User className="w-6 h-6" />
                )}
              </div>
              {user && onOpenProfileModal && (
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenProfileModal();
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      onOpenProfileModal();
                    }
                  }}
                  title="Changer la photo de profil"
                  aria-label="Changer la photo de profil"
                  className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#0284C7] hover:bg-[#0369A1] text-white border-2 border-white dark:border-[#061329] flex items-center justify-center shadow-sm cursor-pointer"
                >
                  <Camera className="w-3 h-3" />
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="font-black text-lg sm:text-xl tracking-tight text-slate-900 dark:text-white truncate tabular-nums">
                ID : {numericUserId}
              </div>
              <div className="text-xs sm:text-sm font-semibold text-[#0284C7] dark:text-amber-300 truncate mt-0.5">
                {accessSubtitle}
              </div>
            </div>
          </button>

          {user && onOpenProfileModal ? (
            <button
              type="button"
              onClick={onOpenProfileModal}
              className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-[#081736] hover:bg-sky-100 dark:hover:bg-[#0B204A] border border-sky-200 dark:border-blue-800/70 text-[#0284C7] dark:text-sky-300 text-xs font-bold flex items-center gap-1.5 shrink-0 transition"
            >
              <Camera className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Photo</span>
            </button>
          ) : (
            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
          )}
        </div>

        {user && onOpenProfileModal && (
          <div className="rounded-xl bg-sky-50/75 dark:bg-[#040E24]/70 border border-sky-200/70 dark:border-blue-900/60 px-3 py-2 flex items-start gap-2 text-[11px] text-slate-600 dark:text-sky-100/80 leading-snug">
            <Info className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400 shrink-0 mt-0.5" />
            <span>
              Pour changer votre photo de profil, importez une image depuis votre <strong>galerie / caméra</strong>, collez un lien direct <strong>https://</strong> ou choisissez un <strong>badge d&apos;avatar</strong>. Un numéro d&apos;ID seul ne peut pas servir d&apos;image.
            </span>
          </div>
        )}
      </div>

      {/* Header Paramètres (pas Profil) */}
      <div className="space-y-0.5 px-0.5 pt-1 pb-0.5">
        <h2 className="font-black text-xl sm:text-2xl tracking-tight uppercase text-slate-900 dark:text-white leading-none">
          PARAMÈTRES
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-sky-200/75 font-medium">
          Préférences de l&apos;application, notifications et partenaires
        </p>
      </div>

      {/* Apparence : Thème Sombre / Clair */}
      <div className="rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-4 flex items-center justify-between gap-3.5 shadow-xs min-h-[72px]">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-full bg-sky-50 dark:bg-[#081736] text-[#0EA5E9] dark:text-amber-300 flex items-center justify-center shrink-0">
            {isDarkMode ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white truncate">
              Thème Sombre
            </div>
            <div className="text-xs text-slate-500 dark:text-sky-200/75 truncate mt-0.5">
              {isDarkMode ? 'Mode nuit activé' : 'Mode clair activé'}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleDarkMode}
          aria-label="Basculer le thème sombre"
          className={`w-12 h-7 rounded-full transition-colors p-1 flex items-center shrink-0 ${
            isDarkMode ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] justify-end' : 'bg-slate-200 dark:bg-blue-900 justify-start'
          }`}
        >
          <div className="w-5 h-5 rounded-full bg-white shadow-sm"></div>
        </button>
      </div>

      {/* Langue de l'application */}
      <div className="rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-4 flex items-center justify-between gap-3.5 shadow-xs min-h-[72px]">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-full bg-sky-50 dark:bg-[#081736] text-[#0EA5E9] dark:text-amber-300 flex items-center justify-center shrink-0">
            <Globe className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white truncate">
              {translate(appLang, 'appLanguageLabel')}
            </div>
            <div className="text-xs text-slate-500 dark:text-sky-200/75 truncate mt-0.5">
              {translate(appLang, 'appLanguageSubtitle')}
            </div>
          </div>
        </div>

        <select
          value={profile.preferredLanguage}
          onChange={(e) => {
            const nextLang = setAppLanguage(e.target.value);
            onUpdateProfile({ preferredLanguage: nextLang });
          }}
          className="bg-slate-100 dark:bg-[#081736] text-slate-900 dark:text-white text-xs font-bold px-3 py-2 rounded-xl border border-sky-200 dark:border-blue-800/70 focus:outline-hidden shrink-0"
        >
          <option value="Français">Français</option>
          <option value="English">English</option>
          <option value="Español">Español</option>
        </select>
      </div>

      {/* Alertes Matchs Push (T-30 min) */}
      <div className="rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-4 flex items-center justify-between gap-3 shadow-xs min-h-[72px]">
        <button
          type="button"
          onClick={() => setShowPushModal(true)}
          className="flex items-center gap-3.5 min-w-0 flex-1 text-left"
        >
          <div className="w-11 h-11 rounded-full bg-sky-50 dark:bg-[#081736] text-[#0EA5E9] dark:text-amber-300 flex items-center justify-center shrink-0">
            <BellRing className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white truncate">
              Alertes Matchs Push
            </div>
            <div className="text-xs text-slate-500 dark:text-sky-200/75 truncate mt-0.5">
              {isSubscribed ? 'Actif · Alerte T-30 min avant coup d’envoi' : 'Désactivé · Activer les notifications'}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {isSubscribed && (
            <button
              type="button"
              onClick={sendTestNotification}
              disabled={isTesting}
              className="px-3 py-1.5 rounded-full bg-sky-50 dark:bg-[#081736] text-[#0284C7] dark:text-amber-300 text-xs font-bold hover:bg-sky-100 dark:hover:bg-[#0B204A] transition flex items-center gap-1"
            >
              <Send className={`w-3 h-3 ${isTesting ? 'animate-spin' : ''}`} />
              <span>{isTesting ? 'Envoi...' : 'Tester'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowPushModal(true)}
            aria-label="Gérer les notifications Push"
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white transition"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Application Mobile (Android & iPhone) */}
      <div className="rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-4 flex items-center justify-between gap-3 shadow-xs min-h-[72px]">
        <button
          type="button"
          onClick={() => setShowPWAModal(true)}
          className="flex items-center gap-3.5 min-w-0 flex-1 text-left"
        >
          <div className="w-11 h-11 rounded-full bg-sky-50 dark:bg-[#081736] text-[#0EA5E9] dark:text-amber-300 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white truncate">
              Installer l&apos;application mobile
            </div>
            <div className="text-xs text-slate-500 dark:text-sky-200/75 truncate mt-0.5">
              Android (Chrome) &amp; iPhone (Safari) · Accès direct
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowPWAModal(true)}
            className="px-3 py-1.5 rounded-full bg-sky-50 dark:bg-[#081736] text-[#0284C7] dark:text-amber-300 text-xs font-bold hover:bg-sky-100 dark:hover:bg-[#0B204A] transition flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Installer</span>
          </button>
          <button
            type="button"
            onClick={() => setShowPWAModal(true)}
            aria-label="Installer sur téléphone"
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white transition"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Mise à jour de l'application (Synchronisation automatique Web, Android & iPhone) */}
      <div
        className={`w-full rounded-[22px] bg-white/95 dark:bg-[#061329] border p-4 shadow-xs transition space-y-3 ${
          hasAppUpdate || pwaStatus.updateAvailable
            ? 'border-emerald-400/80 dark:border-emerald-500/60'
            : 'border-sky-200/80 dark:border-blue-800/60'
        }`}
      >
        <button
          type="button"
          onClick={() => onOpenUpdates?.()}
          className="w-full text-left flex items-center justify-between gap-3.5 active:scale-[0.99] transition"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${
                hasAppUpdate || pwaStatus.updateAvailable
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/35'
                  : 'bg-sky-50 dark:bg-[#081736] text-[#0EA5E9] dark:text-amber-300'
              }`}
            >
              <RefreshCw
                className={`w-5 h-5 ${
                  pwaStatus.isChecking || pwaStatus.isApplying ? 'animate-spin' : ''
                }`}
              />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white truncate flex items-center gap-2">
                <span>Mise à jour de l&apos;application</span>
                {(hasAppUpdate || pwaStatus.updateAvailable) && (
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-500/40 shrink-0">
                    Nouveau
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-500 dark:text-sky-200/75 truncate mt-0.5">
                {pwaStatus.updateAvailable
                  ? `Version ${pwaStatus.latestVersion} prête · Chrome, Android & iPhone`
                  : hasAppUpdate && availableVersion
                  ? `Version ${availableVersion} disponible · Appuyez pour voir les nouveautés`
                  : `Version installée : ${pwaStatus.installedVersion} · Sync auto active`}
              </div>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
        </button>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-blue-800/50">
          <button
            type="button"
            disabled={pwaStatus.isChecking || pwaStatus.isApplying}
            onClick={handleManualCheckUpdates}
            className="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-sky-50 dark:bg-[#081736] hover:bg-sky-100 dark:hover:bg-[#0B204A] border border-sky-200 dark:border-blue-700/60 text-[#0284C7] dark:text-amber-300 text-xs font-black inline-flex items-center justify-center gap-1.5 transition active:scale-95 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${pwaStatus.isChecking ? 'animate-spin' : ''}`} />
            <span>{pwaStatus.isChecking ? 'Vérification…' : 'Vérifier les mises à jour'}</span>
          </button>

          {pwaStatus.updateAvailable && (
            <button
              type="button"
              disabled={pwaStatus.isApplying}
              onClick={() => void applyPwaUpdateNow(pwaStatus.latestVersion, pwaStatus.latestBuildId || undefined)}
              className="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95 disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{pwaStatus.isApplying ? 'Application…' : 'Mettre à jour'}</span>
            </button>
          )}
        </div>

        {updateCheckFeedback && (
          <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 px-1">
            {updateCheckFeedback}
          </p>
        )}
      </div>

      {/* Assistance IA (Service client officiel 24h/24) */}
      <button
        type="button"
        onClick={() => onOpenAiSupport?.()}
        className="w-full text-left rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-4 flex items-center justify-between gap-3.5 shadow-xs hover:border-sky-400/80 dark:hover:border-amber-400/60 transition active:scale-[0.99] min-h-[72px]"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#0EA5E9]/15 to-[#2563EB]/20 dark:from-[#0EA5E9]/25 dark:to-[#2563EB]/25 text-[#0284C7] dark:text-sky-300 border border-sky-200/80 dark:border-sky-500/35 flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white truncate flex items-center gap-2">
              <span>Assistance IA</span>
              {aiUnreadAdminCount > 0 ? (
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-400/50 shrink-0">
                  {aiUnreadAdminCount} réponse{aiUnreadAdminCount > 1 ? 's' : ''}
                </span>
              ) : (
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-sky-500/15 text-[#0284C7] dark:text-sky-300 border border-sky-300/60 dark:border-sky-500/35 shrink-0">
                  24h/24
                </span>
              )}
            </div>
            <div className="text-xs text-slate-500 dark:text-sky-200/75 truncate mt-0.5">
              Service client officiel · Questions, comptes &amp; support
            </div>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
      </button>

      {/* Avis des utilisateurs */}
      <button
        type="button"
        onClick={() => onOpenReviews?.()}
        className="w-full text-left rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-4 flex items-center justify-between gap-3.5 shadow-xs hover:border-amber-400/70 dark:hover:border-amber-400/60 transition active:scale-[0.99] min-h-[72px]"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-full bg-amber-50 dark:bg-[#0B204A] text-amber-500 dark:text-amber-400 border border-amber-200/80 dark:border-amber-400/40 flex items-center justify-center shrink-0">
            <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white truncate flex items-center gap-2">
              <span>Avis des utilisateurs</span>
              {reviewsSummary && reviewsSummary.totalReviews > 0 && (
                <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/40 shrink-0 tabular-nums">
                  {reviewsSummary.averageRating.toFixed(1)} ★
                </span>
              )}
            </div>
            <div className="text-xs text-slate-500 dark:text-sky-200/75 truncate mt-0.5 tabular-nums">
              {reviewsSummary && reviewsSummary.totalReviews > 0
                ? `${reviewsSummary.totalReviews} avis publié${reviewsSummary.totalReviews > 1 ? 's' : ''} · Notez DENJXZ12 BET`
                : 'Donnez votre note de 1 à 5 étoiles'}
            </div>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
      </button>

      {/* Boutique & Offres VIP (masquée pour achat tant que suspendue) */}
      {isVipPurchaseEnabled ? (
        <button
          type="button"
          onClick={openSubscriptionModal}
          className="w-full text-left rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-4 flex items-center justify-between gap-3.5 shadow-xs hover:border-amber-400/70 transition min-h-[72px]"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-amber-50 dark:bg-[#0B204A] text-amber-600 dark:text-amber-300 border border-amber-200/80 dark:border-amber-400/40 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white truncate flex items-center gap-2">
                <span>Abonnements VIP</span>
              </div>
              <div className="text-xs text-slate-500 dark:text-sky-200/75 truncate mt-0.5">
                {isVip || isAdmin
                  ? `${vipStatus.statusLabel}${vipStatus.expiresAt ? ` · Jusqu'au ${formatVipDate(vipStatus.expiresAt)}` : ''}`
                  : vipStatus.isExpired
                  ? 'VIP expiré · Renouveler mon accès'
                  : effectiveVipPlans.length > 0
                  ? `Dès ${Math.min(...effectiveVipPlans.map((p) => p.basePriceFCFA)).toLocaleString('fr-FR')} FCFA · ${effectiveVipPlans.length} formules`
                  : 'Football, FIFA & SEGA'}
              </div>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
        </button>
      ) : isVip || isAdmin ? (
        <div className="w-full text-left rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-4 flex items-center justify-between gap-3.5 shadow-xs min-h-[72px]">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-amber-50 dark:bg-[#0B204A] text-amber-600 dark:text-amber-300 border border-amber-200/80 dark:border-amber-400/40 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white truncate">
                Mon Statut VIP (Actif)
              </div>
              <div className="text-xs text-sky-600 dark:text-sky-300 truncate mt-0.5">
                {vipStatus.statusLabel}
                {vipStatus.expiresAt ? ` · Jusqu'au ${formatVipDate(vipStatus.expiresAt)}` : ' · Accès préservé'}
              </div>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-600 dark:text-amber-300 border border-amber-300/35 text-[10px] font-black uppercase shrink-0">
            Actif
          </span>
        </div>
      ) : null}

      {/* Support & Assistance WhatsApp */}
      <a
        href={ADMIN_WHATSAPP_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="w-full text-left rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-4 flex items-center justify-between gap-3.5 shadow-xs hover:border-amber-400/70 transition min-h-[72px]"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-full bg-sky-50 dark:bg-[#081736] text-[#0EA5E9] dark:text-sky-400 flex items-center justify-center shrink-0">
            <MessageCircle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white truncate">
              {isVipPurchaseEnabled ? 'Support & Activation WhatsApp' : 'Support & Assistance WhatsApp'}
            </div>
            <div className="text-xs text-slate-500 dark:text-sky-200/75 truncate mt-0.5 tabular-nums">
              {isVipPurchaseEnabled
                ? '+225 05 00 07 50 55 · Paiement & Assistance'
                : '+225 05 00 07 50 55 · Assistance technique'}
            </div>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
      </a>

      {/* À propos de DENJXZ12 BET */}
      <div className="rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setShowSystemInfo((prev) => !prev)}
          className="w-full text-left p-4 flex items-center justify-between gap-3.5 hover:bg-slate-50/70 dark:hover:bg-[#081736] transition min-h-[72px]"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-sky-50 dark:bg-[#081736] text-[#0EA5E9] dark:text-amber-300 flex items-center justify-center shrink-0">
              <Info className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white truncate">
                À propos de DENJXZ12 BET
              </div>
              <div className="text-xs text-slate-500 dark:text-sky-200/75 truncate mt-0.5">
                Informations, canal officiel et version de l&apos;application
              </div>
            </div>
          </div>
          {showSystemInfo ? (
            <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
          )}
        </button>

        {showSystemInfo && (
          <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-blue-800/50 space-y-3 text-xs">
            <div className="flex items-center justify-between py-1">
              <AppLogo size="sm" showText />
              <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                {isVerified ? 'Service actif' : 'Synchronisation en cours'}
              </span>
            </div>

            <div className="flex justify-between py-1.5 border-t border-slate-100 dark:border-blue-800/40">
              <span className="text-slate-500 dark:text-sky-200/75">Accès officiel</span>
              <a
                href={getInstallableAppUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[#0284C7] dark:text-amber-300 hover:underline flex items-center gap-1 max-w-[60%] truncate"
              >
                <span className="truncate">{getInstallableAppUrl().replace(/^https?:\/\//, '')}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            </div>

            <div className="flex justify-between py-1.5 border-t border-slate-100 dark:border-blue-800/40">
              <span className="text-slate-500 dark:text-sky-200/75">Chaîne WhatsApp</span>
              <a
                href="https://whatsapp.com/channel/0029Vb950aXA2pL7WwQ8IS2T"
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[#0284C7] dark:text-amber-300 hover:underline flex items-center gap-1"
              >
                <span>DENJXZ12 BET Canal VIP</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="flex justify-between py-1.5 border-t border-slate-100 dark:border-blue-800/40">
              <span className="text-slate-500 dark:text-sky-200/75">Contact WhatsApp</span>
              <span className="font-mono font-bold text-slate-900 dark:text-slate-200 tabular-nums">
                +{ADMIN_WHATSAPP_NUMBER}
              </span>
            </div>

            <div className="flex justify-between py-1.5 border-t border-slate-100 dark:border-blue-800/40">
              <span className="text-slate-500 dark:text-sky-200/75">Version actuelle</span>
              <span className="font-mono font-black text-[#0284C7] dark:text-amber-300 tabular-nums">
                {pwaStatus.installedVersion || INITIAL_APP_VERSION}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Partenaires officiels (1XBET) */}
      <div className="rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setShowPartnerInfo((prev) => !prev)}
          className="w-full text-left p-4 flex items-center justify-between gap-3.5 hover:bg-slate-50/70 dark:hover:bg-[#081736] transition min-h-[72px]"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-sky-50 dark:bg-[#081736] text-[#0EA5E9] dark:text-amber-300 flex items-center justify-center shrink-0">
              <Handshake className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white truncate">
                Partenaires officiels
              </div>
              <div className="text-xs text-slate-500 dark:text-sky-200/75 truncate mt-0.5 tabular-nums">
                1XBET · {partnerConfig.promoCode} · Dépôt min {partnerConfig.minDeposit}
              </div>
            </div>
          </div>
          {showPartnerInfo ? (
            <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
          )}
        </button>

        {showPartnerInfo && (
          <div className="px-4 pb-4 pt-3 border-t border-slate-100 dark:border-blue-800/50 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-2xl bg-slate-50 dark:bg-[#081736] border border-sky-200/70 dark:border-blue-800/50 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-sky-200/75 font-semibold">
                  ID utilisateur
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-white tracking-wider break-all text-right">
                  {partnerConfig.partnerUserId}
                </span>
              </div>

              <div className="rounded-2xl bg-gradient-to-r from-sky-50 to-amber-50/70 dark:from-[#081736] dark:to-[#0B204A] border border-amber-300/70 dark:border-amber-400/40 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-sky-100 font-semibold">
                  Code partenaire 1XBET
                </span>
                <span className="font-mono font-black text-sm text-[#0284C7] dark:text-amber-300 tracking-wider">
                  {partnerConfig.promoCode}
                </span>
              </div>

              <div className="rounded-2xl bg-slate-50 dark:bg-[#081736] border border-sky-200/70 dark:border-blue-800/50 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-sky-200/75 font-semibold">
                  Dépôt minimum indiqué
                </span>
                <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                  {partnerConfig.minDeposit}
                </span>
              </div>

              <div className="rounded-2xl bg-slate-50 dark:bg-[#081736] border border-sky-200/70 dark:border-blue-800/50 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-sky-200/75 font-semibold">
                  Statut
                </span>
                <span
                  className={`font-bold flex items-center gap-1.5 ${
                    isPartnerActive
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isPartnerActive ? 'bg-sky-500' : 'bg-amber-500'
                    }`}
                  />
                  <span>{partnerConfig.status}</span>
                </span>
              </div>
            </div>

            {partnerConfig.conditions && partnerConfig.conditions.trim().length > 0 && (
              <div className="rounded-2xl bg-slate-50/80 dark:bg-[#081736]/80 border border-sky-200/60 dark:border-blue-800/50 px-3.5 py-2.5 text-xs text-slate-600 dark:text-sky-100/80 leading-relaxed">
                {partnerConfig.conditions}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleCopyPromoCode}
                className={`w-full min-h-[44px] px-4 py-2.5 rounded-2xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 border transition ${
                  copiedCode
                    ? 'bg-sky-50 dark:bg-[#0B204A] border-sky-400 text-sky-700 dark:text-sky-300'
                    : 'bg-slate-100 dark:bg-[#081736] hover:bg-slate-200 dark:hover:bg-[#0B204A] border-sky-200 dark:border-blue-800/60 text-slate-900 dark:text-white'
                }`}
              >
                {copiedCode ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" />
                    <span>Code copié ({partnerConfig.promoCode})</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 shrink-0" />
                    <span>Copier le code</span>
                  </>
                )}
              </button>

              <a
                href={safeRegistrationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm shadow-blue-900/25 border border-amber-300/40 transition"
              >
                <span>S&apos;inscrire sur 1XBET</span>
                <ExternalLink className="w-4 h-4 shrink-0" />
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Paramètres avancés internes (Administrateur uniquement) */}
      {isAdmin && (
      <div className="rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setShowPoissonConfig((prev) => !prev)}
          className="w-full text-left p-4 flex items-center justify-between gap-3.5 hover:bg-slate-50/70 dark:hover:bg-[#081736] transition min-h-[72px]"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-sky-50 dark:bg-[#081736] text-[#0EA5E9] dark:text-amber-300 flex items-center justify-center shrink-0">
              <Sliders className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white truncate">
                Paramètres Avancés Poisson v5 (Penaltys)
              </div>
              <div className="text-xs text-slate-500 dark:text-sky-200/75 truncate mt-0.5 tabular-nums">
                Tirs cadrés ×{poissonConfig.shotsOnTargetWeight.toFixed(2)} · Fautes ×{poissonConfig.foulsWeight.toFixed(2)} · Sens. ×{poissonConfig.penaltySensitivity.toFixed(2)}
              </div>
            </div>
          </div>
          {showPoissonConfig ? (
            <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
          )}
        </button>

        {showPoissonConfig && (
          <div className="px-4 pb-4 pt-3 border-t border-slate-100 dark:border-blue-800/50 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-500 dark:text-sky-200/75">
                Ajustement temps réel des prédictions de penaltys
              </span>
              <button
                type="button"
                onClick={handleResetPoisson}
                className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-[#081736] text-slate-700 dark:text-sky-200 text-[11px] font-bold flex items-center gap-1 hover:bg-slate-200 dark:hover:bg-[#0B204A] transition"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Défaut</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => applyPoissonPreset({ shotsOnTargetWeight: 1.0, foulsWeight: 1.0, penaltySensitivity: 1.0, boxDominanceBoost: 0.7 })}
                className="px-2.5 py-2 rounded-xl border border-sky-200 dark:border-blue-800/60 bg-slate-50 dark:bg-[#081736] font-bold text-slate-700 dark:text-sky-100 hover:border-amber-400 transition"
              >
                Standard (1.0)
              </button>
              <button
                type="button"
                onClick={() => applyPoissonPreset({ shotsOnTargetWeight: 1.25, foulsWeight: 1.15, penaltySensitivity: 1.10, boxDominanceBoost: 0.85 })}
                className="px-2.5 py-2 rounded-xl border border-sky-400/60 dark:border-sky-500/60 bg-sky-50/70 dark:bg-[#0B204A] font-black text-[#0284C7] dark:text-sky-300 hover:border-sky-500 transition"
              >
                Penaltys Pro
              </button>
              <button
                type="button"
                onClick={() => applyPoissonPreset({ shotsOnTargetWeight: 1.65, foulsWeight: 1.55, penaltySensitivity: 1.35, boxDominanceBoost: 1.15 })}
                className="px-2.5 py-2 rounded-xl border border-amber-300 dark:border-amber-400/50 bg-amber-50/60 dark:bg-[#0B204A] font-bold text-amber-700 dark:text-amber-300 hover:border-amber-500 transition"
              >
                Haute Tension
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-200">Pondération des Tirs Cadrés</span>
                  <span className="font-mono font-black text-[#0284C7] dark:text-sky-400">×{poissonConfig.shotsOnTargetWeight.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="2.5"
                  step="0.05"
                  value={poissonConfig.shotsOnTargetWeight}
                  onChange={(e) => updatePoissonField('shotsOnTargetWeight', Number(e.target.value))}
                  className="w-full accent-[#0EA5E9] cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-200">Pondération des Fautes</span>
                  <span className="font-mono font-black text-amber-600 dark:text-amber-300">×{poissonConfig.foulsWeight.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="2.5"
                  step="0.05"
                  value={poissonConfig.foulsWeight}
                  onChange={(e) => updatePoissonField('foulsWeight', Number(e.target.value))}
                  className="w-full accent-[#2563EB] cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-200">Sensibilité Penaltys</span>
                    <span className="font-mono font-black text-sky-700 dark:text-sky-300">×{poissonConfig.penaltySensitivity.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0.5"
                    max="2.0"
                    step="0.05"
                    value={poissonConfig.penaltySensitivity}
                    onChange={(e) => updatePoissonField('penaltySensitivity', Number(e.target.value))}
                    className="w-full accent-sky-500 cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-200">Pression Surface</span>
                    <span className="font-mono font-black text-amber-600 dark:text-amber-300">×{poissonConfig.boxDominanceBoost.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1.5"
                    step="0.05"
                    value={poissonConfig.boxDominanceBoost}
                    onChange={(e) => updatePoissonField('boxDominanceBoost', Number(e.target.value))}
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {(() => {
              const preview = computePenaltyPrediction('Arsenal', 'Chelsea', 1.85, 1.25, {
                league: 'Premier League',
                advancedConfig: poissonConfig,
              });
              return (
                <div className="rounded-2xl bg-slate-50 dark:bg-[#081736] border border-sky-200/80 dark:border-blue-800/60 p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Crosshair className="w-3.5 h-3.5 text-[#0EA5E9] dark:text-amber-300" />
                      <span>Aperçu Penalty (Arsenal vs Chelsea)</span>
                    </span>
                    <span className="font-mono font-black text-[#0284C7] dark:text-amber-300">
                      {preview.penaltyYesProb}% OUI · λ {preview.lambdaPenalty.toFixed(2)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-sky-200/75 flex flex-wrap items-center justify-between gap-1">
                    <span>{preview.recommendation}</span>
                    <span>Cote pure ~{preview.fairOddYes}</span>
                  </div>
                </div>
              );
            })()}

            {isAdmin && (
              <button
                type="button"
                onClick={handleSavePoissonToServer}
                className="w-full min-h-[42px] px-4 py-2 rounded-2xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] text-white font-bold text-xs flex items-center justify-center gap-2 border border-amber-300/35 transition"
              >
                {poissonSyncSaved ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Synchronisé globalement pour tous les membres</span>
                  </>
                ) : (
                  <>
                    <Sliders className="w-4 h-4" />
                    <span>Appliquer comme défaut serveur (Admin)</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>
      )}

      {/* Console Administrateur (Admin uniquement) */}
      {isAdmin && (
        <button
          type="button"
          onClick={() => {
            if (onNavigateToAdmin) {
              onNavigateToAdmin();
            } else {
              openAdminModal();
            }
          }}
          className="w-full text-left rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-amber-400/40 p-4 flex items-center justify-between gap-3.5 shadow-xs hover:border-amber-400 transition min-h-[72px]"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-amber-50 dark:bg-[#0B204A] text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white truncate">
                Page Administrateur Dédiée
              </div>
              <div className="text-xs text-slate-500 dark:text-sky-200/75 truncate mt-0.5">
                Gestion comptes · Abonnements VIP &amp; Partenaire 1XBET
              </div>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
        </button>
      )}

      {/* Paramètre Compte & Profil (discret en bas) */}
      {user ? (
        <>
          <button
            type="button"
            onClick={() => onOpenProfileModal?.()}
            className="w-full text-left rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-4 flex items-center justify-between gap-3.5 shadow-xs hover:border-amber-400/70 transition min-h-[72px]"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-full overflow-hidden bg-sky-50 dark:bg-[#081736] text-[#0EA5E9] dark:text-amber-300 border border-sky-200/80 dark:border-blue-800/60 flex items-center justify-center shrink-0">
                {user.avatarUrl && !avatarLoadError ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.name || 'Photo de profil'}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarLoadError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : user.name ? (
                  <span className="font-black text-base text-[#0284C7] dark:text-amber-300">
                    {user.name.slice(0, 1).toUpperCase()}
                  </span>
                ) : (
                  <User className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <div className="font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white truncate">
                  Informations du compte
                </div>
                <div className="text-xs text-slate-500 dark:text-sky-200/75 truncate mt-0.5">
                  {user.name} · Photo de profil &amp; WhatsApp
                </div>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={logout}
            className="w-full text-left rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-4 flex items-center justify-between gap-3.5 shadow-xs hover:border-rose-400/60 transition min-h-[72px]"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <LogOut className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="font-bold text-sm sm:text-[15px] text-rose-600 dark:text-rose-400 truncate">
                  Se déconnecter
                </div>
                <div className="text-xs text-slate-500 dark:text-sky-200/75 truncate mt-0.5">
                  Fermer votre session sur cet appareil
                </div>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={openAuthModal}
          className="w-full text-left rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-4 flex items-center justify-between gap-3.5 shadow-xs hover:border-amber-400/70 transition min-h-[72px]"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-sky-50 dark:bg-[#081736] text-[#0EA5E9] dark:text-amber-300 flex items-center justify-center shrink-0">
              <Coins className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white truncate">
                Se connecter / Créer un compte
              </div>
              <div className="text-xs text-slate-500 dark:text-sky-200/75 truncate mt-0.5">
                Accéder à votre abonnement VIP et vos favoris
              </div>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
        </button>
      )}

      <PWAInstallModal
        isOpen={showPWAModal}
        onClose={() => setShowPWAModal(false)}
      />

      <PushNotificationModal
        isOpen={showPushModal}
        onClose={() => setShowPushModal(false)}
        favoriteMatchIds={[]}
      />
    </div>
  );
};
