import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MatchData, GeneratedCoupon, CouponItem } from '../types';
import {
  Zap,
  CheckCircle2,
  Copy,
  Check,
  TrendingUp,
  X,
  Share2,
  Layers,
  Sparkles,
  ExternalLink,
  XCircle,
  Clock,
  Download,
  RefreshCw,
  Image as ImageIcon,
  Ticket,
  AlertCircle
} from 'lucide-react';
import { useAuth, checkSubscriptionAccess } from '../context/AuthContext';
import {
  buildVerifiedOneXBetCoupons,
  createCustomOneXBetCoupon,
  generateOneClickExpressCoupon,
  generateUniqueTicketNumber,
} from '../utils/oneXBetCoupons';
import {
  computeExactCombinedOdds,
  formatRealOddDisplay,
  UNAVAILABLE_ODD_LABEL,
  verifyAndNormalizeCoupon,
} from '../utils/oddsVerifier';
import { getClubLogo } from '../utils/clubLogos';
import { evaluatePredictionOutcome } from '../utils/predictionEvaluator';
import {
  renderCouponTicketImageBlob,
  shareOrDownloadCouponImage,
  CouponMatchStatus
} from '../utils/couponImageShare';
import { InteractiveCouponGenerator } from './InteractiveCouponGenerator';
import { VipLockView } from './VipLockView';
import { AnimatedStatusBadge } from './AnimatedStatusBadge';

export function evaluateCouponStatus(coupon: GeneratedCoupon): {
  status: 'WON' | 'LOST' | 'LIVE' | 'UPCOMING';
  badgeLabel: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  description: string;
} {
  let hasLost = false;
  let allWon = true;
  let hasLive = false;
  let evaluatedItemsCount = 0;

  for (const it of coupon.items) {
    const outcome = evaluatePredictionOutcome(
      it.selectedBet,
      it.match.score,
      it.match.status === 'FINISHED' || !!it.match.isFinished,
      it.match.status === 'LIVE' || !!it.match.isLive,
      it.match.team1,
      it.match.team2
    );
    if (outcome) {
      evaluatedItemsCount++;
      if (outcome.status === 'LOST') {
        hasLost = true;
        allWon = false;
      } else if (outcome.status === 'PENDING') {
        allWon = false;
        hasLive = true;
      }
    } else {
      allWon = false;
    }
  }

  if (hasLost) {
    return {
      status: 'LOST',
      badgeLabel: 'PERDU',
      badgeBg: 'bg-rose-500/15 text-rose-300 border border-rose-500/40',
      badgeText: 'text-rose-400',
      badgeBorder: 'border-rose-500/40',
      description: 'Au moins une sélection du combiné est perdue.',
    };
  }

  if (allWon && coupon.items.length > 0 && evaluatedItemsCount === coupon.items.length) {
    return {
      status: 'WON',
      badgeLabel: 'GAGNÉ',
      badgeBg: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50',
      badgeText: 'text-emerald-400',
      badgeBorder: 'border-emerald-500/50',
      description: 'Toutes les sélections du combiné sont validées.',
    };
  }

  if (hasLive) {
    return {
      status: 'LIVE',
      badgeLabel: 'EN ATTENTE',
      badgeBg: 'bg-blue-500/20 text-sky-300 border border-blue-400/40',
      badgeText: 'text-sky-400',
      badgeBorder: 'border-blue-400/40',
      description: 'Matchs en direct.',
    };
  }

  return {
    status: 'UPCOMING',
    badgeLabel: 'EN ATTENTE',
    badgeBg: 'bg-blue-500/15 text-blue-200 border border-blue-500/35',
    badgeText: 'text-blue-300',
    badgeBorder: 'border-blue-500/30',
    description: 'En attente du coup d’envoi.',
  };
}

function getItemMatchStatus(item: CouponItem): CouponMatchStatus {
  const outcome = evaluatePredictionOutcome(
    item.selectedBet,
    item.match.score,
    item.match.status === 'FINISHED' || !!item.match.isFinished,
    item.match.status === 'LIVE' || !!item.match.isLive,
    item.match.team1,
    item.match.team2
  );
  if (outcome?.status === 'WON') return 'VALIDÉ';
  if (outcome?.status === 'LOST') return 'PERDU';
  return 'EN ATTENTE';
}

function getTeamMonogram(name: string): string {
  const parts = (name || 'EQ')
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || 'EQ').slice(0, 2).toUpperCase();
}

const TeamCrest: React.FC<{
  name: string;
  logo?: string;
  lightTheme?: boolean;
  sizeClass?: string;
}> = ({ name, logo, lightTheme = false, sizeClass = 'w-11 h-11 sm:w-12 sm:h-12' }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const src = logo || getClubLogo(name);

  return (
    <div
      className={`${sizeClass} rounded-full flex items-center justify-center shrink-0 overflow-hidden shadow-xs border ${
        lightTheme
          ? 'bg-white border-sky-300/80 shadow-[0_4px_12px_rgba(14,165,233,0.1)]'
          : 'bg-[#040E24] border-amber-400/30'
      }`}
    >
      {src && !imgFailed ? (
        <img
          src={src}
          alt={name}
          className="w-[74%] h-[74%] object-contain"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <span
          className={`text-xs font-black tracking-tight ${
            lightTheme ? 'text-[#0284C7]' : 'text-amber-300'
          }`}
        >
          {getTeamMonogram(name)}
        </span>
      )}
    </div>
  );
};

interface CouponTabProps {
  matches: MatchData[];
  isVerified: boolean;
  sourceUnavailable?: boolean;
  onOpenStats: (match: MatchData) => void;
  fifaMatchesProp?: any[];
}

interface CouponOverride {
  items?: CouponItem[];
  ticketNumber?: string;
  bookingCode1xBet?: string;
  bookingCodePariPesa?: string;
  isModified?: boolean;
  isVerifiedApiCode?: boolean;
}

const LOCAL_CODES_STORAGE_KEY = 'denjxz12_linked_coupon_codes_v1';

export const CouponTab: React.FC<CouponTabProps> = ({
  matches,
  isVerified: _isVerified,
  sourceUnavailable = false,
  onOpenStats,
  fifaMatchesProp = []
}) => {
  const [filterType, setFilterType] = useState<string>('ALL');
  const [selectedBookmaker, setSelectedBookmaker] = useState<'1xBet' | 'PariPesa'>('1xBet');
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [showCustomBuilder, setShowCustomBuilder] = useState<boolean>(false);
  const [selectedMatchIds, setSelectedMatchIds] = useState<string[]>([]);
  const [customCoupons, setCustomCoupons] = useState<GeneratedCoupon[]>([]);
  const [activeStake, setActiveStake] = useState<number>(1000);
  const [stakeDraft, setStakeDraft] = useState<string>('1000');
  const [fifaMatches, setFifaMatches] = useState<any[]>(fifaMatchesProp);
  const [serverCoupons, setServerCoupons] = useState<GeneratedCoupon[]>([]);
  const [verifiedAndroidCodes, setVerifiedAndroidCodes] = useState<
    Record<
      'FOOTBALL' | 'FIFA' | 'SEGA',
      Array<{
        id: string;
        shareCode: string;
        title: string;
        totalOdds: number;
        matchCount: number;
        verificationStatus: string;
        publishedToTelegram: boolean;
        updatedAt: string;
      }>
    >
  >({ FOOTBALL: [], FIFA: [], SEGA: [] });

  // Codes officiels synchronisés localement par coupon
  const [couponOverrides, setCouponOverrides] = useState<Record<string, CouponOverride>>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_CODES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // Ignore erreur localStorage
    }
    return {};
  });
  const [exportingImageId, setExportingImageId] = useState<string | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [previewCoupon, setPreviewCoupon] = useState<GeneratedCoupon | null>(null);
  const [mbcStatus, setMbcStatus] = useState<{
    configured: boolean;
    reachable: boolean;
    authVerified?: boolean;
    planName: string;
    remainingCredits: number;
    error?: string;
  } | null>(null);
  const [generatingCodeCouponId, setGeneratingCodeCouponId] = useState<string | null>(null);
  const [bookingCodeErrorByCoupon, setBookingCodeErrorByCoupon] = useState<Record<string, string>>({});
  const [bookmakerStatusByCoupon, setBookmakerStatusByCoupon] = useState<
    Record<
      string,
      {
        '1xBet'?: { status: 'VERIFIED' | 'PENDING' | 'FAILED'; error?: string };
        PariPesa?: { status: 'VERIFIED' | 'PENDING' | 'FAILED'; error?: string };
      }
    >
  >({});
  const inFlightBookingIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    return () => {
      if (previewImageUrl) URL.revokeObjectURL(previewImageUrl);
    };
  }, [previewImageUrl]);

  const { user, checkSubscriptionAccess: checkAccessCtx, authFetch } = useAuth();
  const hasVipAccess = checkSubscriptionAccess(user) && checkAccessCtx(user);

  // Persister uniquement les codes liés / n° de tickets locaux
  useEffect(() => {
    try {
      const compact: Record<string, CouponOverride> = {};
      (Object.entries(couponOverrides) as Array<[string, CouponOverride]>).forEach(([id, ov]) => {
        if (ov.bookingCode1xBet || ov.bookingCodePariPesa || ov.ticketNumber) {
          compact[id] = {
            bookingCode1xBet: ov.bookingCode1xBet,
            bookingCodePariPesa: ov.bookingCodePariPesa,
            ticketNumber: ov.ticketNumber,
          };
        }
      });
      localStorage.setItem(LOCAL_CODES_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore quota
    }
  }, [couponOverrides]);

  const fetchServerCoupons = async () => {
    if (!hasVipAccess) {
      setServerCoupons([]);
      return;
    }
    try {
      const res = await authFetch('/api/1xbet-coupons');
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.coupons)) {
          setServerCoupons(data.coupons);
        }
      }
    } catch (e) {
      console.warn('Erreur chargement coupons:', e);
    }
  };

  const fetchVerifiedAndroidCodes = async () => {
    if (!hasVipAccess) {
      setVerifiedAndroidCodes({ FOOTBALL: [], FIFA: [], SEGA: [] });
      return;
    }
    try {
      const res = await authFetch('/api/onexbet-android/verified-codes');
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.codesBySession) {
          setVerifiedAndroidCodes({
            FOOTBALL: Array.isArray(data.codesBySession.FOOTBALL) ? data.codesBySession.FOOTBALL : [],
            FIFA: Array.isArray(data.codesBySession.FIFA) ? data.codesBySession.FIFA : [],
            SEGA: Array.isArray(data.codesBySession.SEGA) ? data.codesBySession.SEGA : [],
          });
        }
      }
    } catch {
      // Silencieux si non disponible
    }
  };

  const fetchManageBetCodesStatus = async () => {
    if (!hasVipAccess) {
      setMbcStatus(null);
      return;
    }
    try {
      const res = await authFetch('/api/coupons/booking-status');
      const data = await res.json().catch(() => null);
      if (data) {
        setMbcStatus({
          configured: Boolean(data.configured),
          reachable: Boolean(data.reachable),
          authVerified: Boolean(data.authVerified),
          planName: String(data.planName || 'Free'),
          remainingCredits: Number(data.remainingCredits ?? 0),
          error: typeof data.error === 'string' ? data.error : undefined,
        });
      }
    } catch {
      setMbcStatus((prev) =>
        prev
          ? { ...prev, reachable: false, error: 'Connexion serveur Manage Bet Codes indisponible.' }
          : {
              configured: false,
              reachable: false,
              authVerified: false,
              planName: 'Hors ligne',
              remainingCredits: 0,
              error: 'Impossible de vérifier la connexion Manage Bet Codes.',
            }
      );
    }
  };

  useEffect(() => {
    if (!hasVipAccess) {
      setServerCoupons([]);
      setFifaMatches([]);
      setMbcStatus(null);
      setVerifiedAndroidCodes({ FOOTBALL: [], FIFA: [], SEGA: [] });
      return;
    }
    fetchServerCoupons();
    fetchVerifiedAndroidCodes();
    fetchManageBetCodesStatus();
    const interval = setInterval(() => {
      fetchServerCoupons();
      fetchVerifiedAndroidCodes();
    }, 30000);
    return () => clearInterval(interval);
  }, [hasVipAccess]);

  useEffect(() => {
    if (!hasVipAccess) return;
    if (fifaMatches.length === 0) {
      authFetch('/api/fifa-matches')
        .then((r) => r.json())
        .then((data) => {
          if (data.success && Array.isArray(data.matches)) {
            setFifaMatches(data.matches);
          }
        })
        .catch(() => {});
    }
  }, [fifaMatches.length, hasVipAccess, authFetch]);

  const dailyVerifiedCoupons = useMemo(() => {
    if (serverCoupons.length > 0) {
      return serverCoupons;
    }
    return buildVerifiedOneXBetCoupons(matches, fifaMatches);
  }, [serverCoupons, matches, fifaMatches]);

  const allCoupons = useMemo(() => {
    const list = [...customCoupons, ...dailyVerifiedCoupons];
    return list
      .map((c) => {
        const ov = couponOverrides[c.id];
        const sourceItems = ov?.items ?? c.items;

        const updatedItems = sourceItems.map((it) => {
          if (it.match.status === 'FINISHED' && it.match.score) return it;

          const t1 = (it.match.team1 || '').toLowerCase();
          const t2 = (it.match.team2 || '').toLowerCase();

          const found = matches.find((m) => {
            const mt1 = (m.team1 || '').toLowerCase();
            const mt2 = (m.team2 || '').toLowerCase();
            return (
              (mt1.includes(t1) || t1.includes(mt1)) &&
              (mt2.includes(t2) || t2.includes(mt2))
            );
          });

          if (found && (found.status === 'FINISHED' || found.status === 'LIVE') && found.score) {
            return {
              ...it,
              match: {
                ...it.match,
                status: found.status,
                isFinished: found.status === 'FINISHED',
                isLive: found.status === 'LIVE',
                score: found.score
              }
            };
          }

          return it;
        });

        const combinedCheck = computeExactCombinedOdds(updatedItems, c.totalOdds);
        const computedTotalOdds = combinedCheck.valid ? combinedCheck.totalOdds : null;

        const androidFallbackCode = !ov?.isModified
          ? verifiedAndroidCodes.FOOTBALL.find(
              (ac) =>
                ac.shareCode &&
                (ac.matchCount === updatedItems.length ||
                  (ac.title &&
                    c.title &&
                    ac.title.toLowerCase().includes(c.title.toLowerCase().slice(0, 8))))
            )?.shareCode || ''
          : '';

        const effective1xBet =
          ov?.bookingCode1xBet !== undefined
            ? ov.bookingCode1xBet
            : ov?.isModified
            ? ''
            : c.bookingCode1xBet ||
              (c.bookmaker === '1xBet' ? c.bookingCode : '') ||
              androidFallbackCode;
        const effectivePariPesa =
          ov?.bookingCodePariPesa !== undefined
            ? ov.bookingCodePariPesa
            : ov?.isModified
            ? ''
            : c.bookingCodePariPesa || (c.bookmaker === 'PariPesa' ? c.bookingCode : '');

        const effectiveTicketNumber =
          ov?.ticketNumber || c.ticketNumber || generateUniqueTicketNumber(c.id);

        return verifyAndNormalizeCoupon({
          ...c,
          items: updatedItems,
          couponType: updatedItems.length <= 1 ? ('SIMPLE' as const) : ('COMBINE' as const),
          totalOdds: computedTotalOdds,
          isCombinedOddsVerified: combinedCheck.valid,
          combinedOddsFormula: combinedCheck.formula || undefined,
          ticketNumber: effectiveTicketNumber,
          bookingCode1xBet: effective1xBet || undefined,
          bookingCodePariPesa: effectivePariPesa || undefined,
          bookingCode: effective1xBet || effectivePariPesa || '',
          isRealVerifiedOneXBet: Boolean(
            (ov?.isVerifiedApiCode || (!ov?.isModified && c.isRealVerifiedOneXBet)) &&
              (effective1xBet || effectivePariPesa)
          ),
        });
      })
      .filter((c) => {
        if (c.status === 'TERMINE' || c.status === 'FINISHED') return false;
        const allFinished =
          c.items.length > 0 &&
          c.items.every((it) => it.match.status === 'FINISHED' || it.match.isFinished);
        if (allFinished) return false;
        const outcome = evaluateCouponStatus(c);
        if (outcome.status === 'WON' || outcome.status === 'LOST') return false;
        const hasFinishedRequested = c.items?.some((it) => {
          const t1 = (it.match?.team1 || '').toLowerCase();
          const t2 = (it.match?.team2 || '').toLowerCase();
          return (
            t1.includes('séville') ||
            t1.includes('sevilla') ||
            t2.includes('osasuna') ||
            t1.includes('paris') ||
            t2.includes('lyon')
          );
        });
        if (hasFinishedRequested) return false;
        return true;
      });
  }, [customCoupons, dailyVerifiedCoupons, matches, couponOverrides, verifiedAndroidCodes]);

  const filteredCoupons = useMemo(() => {
    return allCoupons.filter((c) => {
      if (filterType === 'ALL') return true;
      if (filterType === 'SIMPLE') return c.couponType === 'SIMPLE' || c.items.length === 1;
      if (filterType === 'COMBINE') return c.couponType === 'COMBINE' || c.items.length > 1;
      if (filterType === 'SAFE')
        return c.categoryKey === 'SAFE' || c.title.toLowerCase().includes('safe');
      if (filterType === 'CONFIANCE')
        return c.categoryKey === 'CONFIANCE' || c.title.toLowerCase().includes('confiance');
      if (filterType === 'GROS_COTE')
        return (
          c.categoryKey === 'GROS_COTE' ||
          c.categoryKey === 'JACKPOT' ||
          c.title.toLowerCase().includes('gros')
        );
      return true;
    });
  }, [allCoupons, filterType]);

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(null), 2800);
  };

  const handleStakeUpdate = (value: number) => {
    const clean = Math.max(100, Math.min(10000000, Math.round(value) || 100));
    setActiveStake(clean);
    setStakeDraft(String(clean));
  };

  const handleCopyBookingCode = (
    code: string,
    bookmakerName: '1xBet' | 'PariPesa',
    couponId: string
  ) => {
    if (!code) return;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopiedCodeId(`${couponId}-${bookmakerName}`);
    triggerToast(`Code ${bookmakerName} « ${code} » copié.`);
    window.setTimeout(() => setCopiedCodeId(null), 2800);
  };

  const handleShareImage = async (coupon: GeneratedCoupon, forceDownloadOnly = false) => {
    const ticketRef = coupon.ticketNumber || generateUniqueTicketNumber(coupon.id);
    setExportingImageId(coupon.id);
    try {
      const statusMap = new Map<string, CouponMatchStatus>();
      coupon.items.forEach((it) => {
        statusMap.set(it.id, getItemMatchStatus(it));
      });
      const result = await shareOrDownloadCouponImage({
        coupon,
        stake: activeStake,
        selectedBookmaker,
        ticketNumber: ticketRef,
        itemStatuses: statusMap,
        forceDownloadOnly,
      });
      triggerToast(
        result === 'shared'
          ? 'Image du combiné prête à partager.'
          : 'Image PNG du combiné téléchargée.'
      );
    } catch {
      triggerToast('Impossible de générer l’image du ticket.');
    } finally {
      setExportingImageId(null);
    }
  };

  const handleViewImage = async (coupon: GeneratedCoupon) => {
    const ticketRef = coupon.ticketNumber || generateUniqueTicketNumber(coupon.id);
    setExportingImageId(coupon.id);
    try {
      const statusMap = new Map<string, CouponMatchStatus>();
      coupon.items.forEach((it) => {
        statusMap.set(it.id, getItemMatchStatus(it));
      });
      const blob = await renderCouponTicketImageBlob({
        coupon,
        stake: activeStake,
        selectedBookmaker,
        ticketNumber: ticketRef,
        itemStatuses: statusMap,
      });
      const nextUrl = URL.createObjectURL(blob);
      setPreviewImageUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setPreviewCoupon(coupon);
    } catch {
      triggerToast('Impossible d’afficher l’aperçu image du ticket.');
    } finally {
      setExportingImageId(null);
    }
  };

  // Création sur-mesure
  const handleToggleMatchSelection = (id: string) => {
    if (selectedMatchIds.includes(id)) {
      setSelectedMatchIds(selectedMatchIds.filter((mId) => mId !== id));
    } else {
      if (selectedMatchIds.length >= 8) return;
      setSelectedMatchIds([...selectedMatchIds, id]);
    }
  };

  const handleGenerateBookingCodes = async (
    coupon: GeneratedCoupon,
    forceRefresh = false
  ) => {
    if (!coupon?.items || coupon.items.length === 0) {
      triggerToast('Aucun match dans ce coupon pour générer un code.');
      return;
    }

    // Protection synchrone contre les clics répétés sur le même ticket
    if (inFlightBookingIdsRef.current.has(coupon.id)) {
      return;
    }

    inFlightBookingIdsRef.current.add(coupon.id);
    setGeneratingCodeCouponId(coupon.id);
    setBookingCodeErrorByCoupon((prev) => {
      const next = { ...prev };
      delete next[coupon.id];
      return next;
    });
    setBookmakerStatusByCoupon((prev) => ({
      ...prev,
      [coupon.id]: {
        '1xBet':
          !forceRefresh && coupon.bookingCode1xBet && coupon.isRealVerifiedOneXBet
            ? { status: 'VERIFIED' }
            : { status: 'PENDING' },
        PariPesa:
          !forceRefresh && coupon.bookingCodePariPesa && coupon.isRealVerifiedOneXBet
            ? { status: 'VERIFIED' }
            : { status: 'PENDING' },
      },
    }));

    try {
      const res = await authFetch('/api/coupons/generate-booking-codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          couponId: coupon.id,
          title: coupon.title,
          categoryKey: coupon.categoryKey,
          items: coupon.items,
          bookmakers: ['1xBet', 'PariPesa'],
          forceRefresh,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (typeof data?.remainingCredits === 'number') {
        setMbcStatus((prev) =>
          prev
            ? {
                ...prev,
                remainingCredits: data.remainingCredits,
                reachable: true,
                authVerified: true,
              }
            : {
                configured: true,
                reachable: true,
                authVerified: true,
                planName: 'Free',
                remainingCredits: data.remainingCredits,
              }
        );
      }

      if (data?.bookmakerResults && typeof data.bookmakerResults === 'object') {
        setBookmakerStatusByCoupon((prev) => ({
          ...prev,
          [coupon.id]: {
            '1xBet': data.bookmakerResults['1xBet']
              ? {
                  status: data.bookmakerResults['1xBet'].status || 'FAILED',
                  error: data.bookmakerResults['1xBet'].error,
                }
              : prev[coupon.id]?.['1xBet'],
            PariPesa: data.bookmakerResults.PariPesa
              ? {
                  status: data.bookmakerResults.PariPesa.status || 'FAILED',
                  error: data.bookmakerResults.PariPesa.error,
                }
              : prev[coupon.id]?.PariPesa,
          },
        }));
      }

      if (!res.ok || !data?.success) {
        const msg =
          data?.error ||
          'Impossible de générer les codes 1xBet et PariPesa pour ce combiné.';
        if (!data?.bookmakerResults) {
          setBookmakerStatusByCoupon((prev) => ({
            ...prev,
            [coupon.id]: {
              '1xBet': { status: 'FAILED', error: msg },
              PariPesa: { status: 'FAILED', error: msg },
            },
          }));
        }
        setBookingCodeErrorByCoupon((prev) => ({ ...prev, [coupon.id]: msg }));
        triggerToast(msg);
        return;
      }

      const next1x = data.bookingCode1xBet ? String(data.bookingCode1xBet).toUpperCase() : undefined;
      const nextPP = data.bookingCodePariPesa ? String(data.bookingCodePariPesa).toUpperCase() : undefined;

      setCouponOverrides((prev) => ({
        ...prev,
        [coupon.id]: {
          ...prev[coupon.id],
          ...(next1x ? { bookingCode1xBet: next1x } : {}),
          ...(nextPP ? { bookingCodePariPesa: nextPP } : {}),
          isVerifiedApiCode: true,
        },
      }));

      setCustomCoupons((prev) =>
        prev.map((c) =>
          c.id === coupon.id
            ? {
                ...c,
                bookingCode1xBet: next1x || c.bookingCode1xBet,
                bookingCodePariPesa: nextPP || c.bookingCodePariPesa,
                bookingCode: next1x || nextPP || c.bookingCode,
                isRealVerifiedOneXBet: Boolean(next1x || nextPP),
                isShareCodeObtained: Boolean(next1x || nextPP),
              }
            : c
        )
      );

      if (Array.isArray(data?.warnings) && data.warnings.length > 0) {
        setBookingCodeErrorByCoupon((prev) => ({
          ...prev,
          [coupon.id]: data.warnings.join(' · '),
        }));
      }

      fetchServerCoupons();
      fetchVerifiedAndroidCodes();

      const summary = [
        next1x ? `1xBet : ${next1x}` : null,
        nextPP ? `PariPesa : ${nextPP}` : null,
      ]
        .filter(Boolean)
        .join(' · ');
      triggerToast(`Codes officiels générés (${summary}).`);
    } catch {
      const msg = 'Erreur réseau lors de l’appel à Manage Bet Codes.';
      setBookmakerStatusByCoupon((prev) => ({
        ...prev,
        [coupon.id]: {
          '1xBet': { status: 'FAILED', error: msg },
          PariPesa: { status: 'FAILED', error: msg },
        },
      }));
      setBookingCodeErrorByCoupon((prev) => ({ ...prev, [coupon.id]: msg }));
      triggerToast(msg);
    } finally {
      inFlightBookingIdsRef.current.delete(coupon.id);
      setGeneratingCodeCouponId(null);
    }
  };

  const handleGenerateCustomCoupon = async () => {
    if (selectedMatchIds.length < 1) return;
    const selectedMatches = matches.filter((m) => selectedMatchIds.includes(m.id));
    if (selectedMatches.length === 0) return;

    let createdCoupon = createCustomOneXBetCoupon(selectedMatches, 'EQUILIBRE');
    let generationNotice: string | undefined;

    try {
      const res = await authFetch('/api/1xbet-coupons/custom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          matchIds: selectedMatchIds,
          riskLevel: 'EQUILIBRE',
          autoGenerateCodes: true,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success && data?.coupon) {
        createdCoupon = data.coupon;
        if (typeof data?.bookingCodeGeneration?.remainingCredits === 'number') {
          setMbcStatus((prev) =>
            prev
              ? {
                  ...prev,
                  remainingCredits: data.bookingCodeGeneration.remainingCredits,
                  reachable: true,
                }
              : null
          );
        }
        if (data?.bookingCodeGeneration?.attempted && !data.bookingCodeGeneration.success) {
          generationNotice = data.bookingCodeGeneration.error;
        }
        if (data?.bookingCodeGeneration?.bookmakerResults) {
          const bmRes = data.bookingCodeGeneration.bookmakerResults;
          setBookmakerStatusByCoupon((prev) => ({
            ...prev,
            [createdCoupon.id]: {
              '1xBet': bmRes['1xBet']
                ? { status: bmRes['1xBet'].status || 'FAILED', error: bmRes['1xBet'].error }
                : undefined,
              PariPesa: bmRes.PariPesa
                ? { status: bmRes.PariPesa.status || 'FAILED', error: bmRes.PariPesa.error }
                : undefined,
            },
          }));
        }
      }
    } catch {
      // Conservation du combiné créé localement sans bloquer l'utilisateur
    }

    setCustomCoupons((prev) => [createdCoupon, ...prev]);
    if (generationNotice) {
      setBookingCodeErrorByCoupon((prev) => ({ ...prev, [createdCoupon.id]: generationNotice! }));
    }
    setSelectedMatchIds([]);
    setShowCustomBuilder(false);
    const hasCodes = createdCoupon.bookingCode1xBet || createdCoupon.bookingCodePariPesa;
    triggerToast(
      hasCodes
        ? `Combiné créé avec codes (${[
            createdCoupon.bookingCode1xBet ? `1xBet ${createdCoupon.bookingCode1xBet}` : null,
            createdCoupon.bookingCodePariPesa ? `PariPesa ${createdCoupon.bookingCodePariPesa}` : null,
          ]
            .filter(Boolean)
            .join(' · ')}).`
        : `Nouveau combiné créé (Ticket ${createdCoupon.ticketNumber}).`
    );
  };

  const handleGenerateOneClickExpress = async () => {
    const { coupon, reason } = generateOneClickExpressCoupon(matches, {
      bookmaker: selectedBookmaker,
      maxLegs: 3,
      stake: activeStake,
    });

    if (!coupon) {
      triggerToast(reason || 'Aucun match disponible pour le combiné express.');
      return;
    }

    setCustomCoupons((prev) => [
      coupon,
      ...prev.filter((c) => !c.id.startsWith('express-1click-')),
    ]);
    setFilterType('ALL');
    const combinedExp = computeExactCombinedOdds(coupon.items, coupon.totalOdds);
    if (combinedExp.valid && combinedExp.totalOdds !== null) {
      const estWin = Math.round(activeStake * combinedExp.totalOdds).toLocaleString('fr-FR');
      triggerToast(
        `Combiné Express prêt (${coupon.items.length} matchs · Cote ${combinedExp.totalOdds.toFixed(2)} · Gain est. ${estWin} F)`
      );
    } else {
      triggerToast(`Combiné Express prêt (${coupon.items.length} matchs · ${UNAVAILABLE_ODD_LABEL})`);
    }

    window.setTimeout(() => {
      const el = document.getElementById('coupons-list-anchor');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);

    if (mbcStatus?.configured && mbcStatus.remainingCredits > 0) {
      void handleGenerateBookingCodes(coupon, false);
    }
  };

  if (!hasVipAccess) {
    return <VipLockView category="football" />;
  }

  if (sourceUnavailable && matches.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <div className="rounded-3xl bg-[#061329] border border-red-500/40 p-8 text-center space-y-3 text-white">
          <AlertCircle className="w-9 h-9 text-red-400 mx-auto" />
          <h2 className="text-lg font-black">Source sportive temporairement indisponible</h2>
          <p className="text-xs text-slate-300 max-w-md mx-auto leading-relaxed">
            L’affichage des matchs et des coupons est interrompu automatiquement tant que la source officielle n’est pas rétablie.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-5 py-4 space-y-5">
      {/* Toast Notification Flottante */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-[#040E24] text-white px-4 py-3 rounded-2xl shadow-[0_12px_36px_rgba(14,165,233,0.35)] border border-amber-400/50 flex items-center gap-3 max-w-[92vw]"
          >
            <div className="w-7 h-7 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center shrink-0">
              <Check className="w-4 h-4" />
            </div>
            <span className="text-xs font-semibold leading-tight">{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* EN-TÊTE PREMIUM NOËL : Bleu Nuit, Bleu Lumineux & Or */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#020817] via-[#061329] to-[#0B204A] text-white p-5 sm:p-6 shadow-[0_12px_40px_rgba(2,8,23,0.55)] border border-amber-400/40">
        <div className="absolute -top-20 right-0 w-72 h-72 bg-[#0EA5E9]/20 blur-3xl rounded-full pointer-events-none" />
        <div className="absolute -bottom-16 -left-10 w-56 h-56 bg-amber-400/15 blur-3xl rounded-full pointer-events-none" />

        <div className="relative z-10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0EA5E9]/20 border border-amber-400/35 text-[11px] font-bold tracking-wider uppercase text-amber-200">
              <Layers className="w-3.5 h-3.5 text-amber-300" />
              <span>Coupons & Combinés · Spécial Noël</span>
            </div>

            {/* Sélecteur Plateforme : 1xBet ou PariPesa */}
            <div className="flex items-center gap-1 bg-[#040E24] p-1 rounded-xl border border-amber-400/30">
              <button
                type="button"
                onClick={() => setSelectedBookmaker('1xBet')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition flex items-center gap-1.5 ${
                  selectedBookmaker === '1xBet'
                    ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-[0_0_16px_rgba(14,165,233,0.45)]'
                    : 'text-sky-200/70 hover:text-white'
                }`}
              >
                <span>1xBet</span>
                {selectedBookmaker === '1xBet' && <Check className="w-3.5 h-3.5 text-amber-200" />}
              </button>
              <button
                type="button"
                onClick={() => setSelectedBookmaker('PariPesa')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition flex items-center gap-1.5 ${
                  selectedBookmaker === 'PariPesa'
                    ? 'bg-[#0B204A] text-white border border-amber-300/40 shadow-[0_0_16px_rgba(37,99,235,0.45)]'
                    : 'text-sky-200/70 hover:text-white'
                }`}
              >
                <span>PariPesa</span>
                {selectedBookmaker === 'PariPesa' && <Check className="w-3.5 h-3.5 text-amber-200" />}
              </button>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-xl sm:text-3xl font-black tracking-tight text-white">
                Combinés & Tickets <span className="text-amber-300">DENJXZ12 BET</span>
              </h1>
              {mbcStatus && (
                <div
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                    !mbcStatus.configured || !mbcStatus.reachable
                      ? 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                      : mbcStatus.remainingCredits > 0
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                      : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {!mbcStatus.configured
                      ? 'Manage Bet Codes non configuré'
                      : !mbcStatus.reachable
                      ? 'Manage Bet Codes · Erreur connexion'
                      : `Manage Bet Codes (${mbcStatus.planName}) · ${mbcStatus.remainingCredits} crédit${
                          mbcStatus.remainingCredits > 1 ? 's' : ''
                        }`}
                  </span>
                </div>
              )}
            </div>
            {mbcStatus?.error && (
              <div className="mt-2 rounded-xl bg-rose-500/15 border border-rose-400/40 px-3 py-2 text-xs font-semibold text-rose-100 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
                <span>{mbcStatus.error}</span>
              </div>
            )}
            <p className="text-xs sm:text-sm text-sky-100/85 max-w-2xl leading-relaxed mt-1">
              Personnalisez chaque sélection, générez vos codes officiels 1xBet & PariPesa et partagez vos combinés en image HD.
            </p>
          </div>

          {/* Barre de Contrôle : Express 1-Clic, Constructeur & Mise interactive */}
          <div className="pt-1 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleGenerateOneClickExpress}
                disabled={matches.length === 0}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-amber-300 to-yellow-300 hover:brightness-105 text-slate-950 text-xs font-black border border-amber-100/80 transition flex items-center justify-center gap-2 shadow-[0_6px_22px_rgba(251,191,36,0.35)] active:scale-95 disabled:opacity-45 whitespace-nowrap"
              >
                <Zap className="w-4 h-4 fill-slate-950 shrink-0" />
                <span>Combiné Express (1 clic)</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCustomBuilder(!showCustomBuilder)}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-110 text-white text-xs font-black border border-amber-300/40 transition flex items-center justify-center gap-2 shadow-[0_6px_20px_rgba(14,165,233,0.35)] active:scale-95 whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 text-amber-200 shrink-0" />
                <span>
                  {showCustomBuilder ? 'Fermer le Constructeur' : 'Créer un Combiné Sur-Mesure'}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 bg-[#040E24]/90 px-3 py-2 rounded-2xl border border-amber-400/25">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-200/80">
                Mise :
              </span>
              <div className="flex items-center gap-1">
                {[1000, 2000, 5000, 10000].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => handleStakeUpdate(val)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold font-mono tabular-nums transition ${
                      activeStake === val
                        ? 'bg-[#0EA5E9] text-white shadow-xs ring-1 ring-amber-300/60'
                        : 'bg-[#081736] hover:bg-[#0B204A] text-sky-100'
                    }`}
                  >
                    {val.toLocaleString('fr-FR')}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1 bg-[#081736] border border-amber-400/30 rounded-lg px-2 py-1">
                <input
                  type="number"
                  min={100}
                  step={100}
                  value={stakeDraft}
                  onChange={(e) => {
                    setStakeDraft(e.target.value);
                    const n = Number(e.target.value);
                    if (n >= 100) setActiveStake(Math.round(n));
                  }}
                  onBlur={() => handleStakeUpdate(Number(stakeDraft) || 1000)}
                  aria-label="Montant de la mise en FCFA"
                  className="w-20 bg-transparent text-white text-xs font-mono font-bold tabular-nums outline-hidden"
                />
                <span className="text-[10px] font-bold text-amber-300">F</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* BANNIÈRE OFFICIELLE : CHAÎNE WHATSAPP DENJXZ12 BET */}
      <div className="rounded-2xl bg-gradient-to-r from-[#040E24] via-[#061329] to-[#0B204A] border border-sky-500/40 p-4 shadow-md text-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-400/40 text-sky-300 flex items-center justify-center shrink-0">
              <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24">
                <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
              </svg>
            </div>
            <div className="space-y-0.5">
              <h3 className="text-sm sm:text-base font-black text-white">
                DENJXZ12 BET · Chaîne WhatsApp Officielle
              </h3>
              <p className="text-xs text-sky-100/80 leading-relaxed max-w-xl">
                Recevez nos sélections 1xBet et PariPesa, alertes d’avant-match et bilans des tickets validés.
              </p>
            </div>
          </div>

          <a
            href="https://whatsapp.com/channel/0029Vb950aXA2pL7WwQ8IS2T"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs transition active:scale-95 shrink-0"
          >
            <span>Rejoindre la Chaîne</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* GÉNÉRATEUR DE LISTE INTERACTIF */}
      <InteractiveCouponGenerator realMatches={matches} fifaMatches={fifaMatches} />

      {/* CONSTRUCTEUR DE COMBINÉ SUR-MESURE */}
      <AnimatePresence>
        {showCustomBuilder && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="p-5 rounded-3xl bg-[#061329] text-white border border-amber-400/35 shadow-[0_10px_32px_rgba(2,8,23,0.45)] space-y-4"
          >
            <div className="flex items-center justify-between border-b border-amber-400/20 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-300" />
                <h3 className="font-black text-base text-white">
                  Constructeur de Combiné Personnalisé
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomBuilder(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-sky-200/70 hover:text-white hover:bg-white/5"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-sky-100/85">
              Sélectionnez entre <strong className="text-white">1 et 8 matchs</strong> pour créer un ticket modifiable avec numéro unique :
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
              {matches.slice(0, 18).map((m) => {
                const isSelected = selectedMatchIds.includes(m.id);
                const odd = m.prediction?.primaryBetOdd || m.odds?.v1 || 1.6;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleToggleMatchSelection(m.id)}
                    className={`min-h-[54px] p-3 rounded-xl border text-left transition flex items-center justify-between gap-2 text-xs ${
                      isSelected
                        ? 'bg-[#0EA5E9]/20 border-amber-400 text-white'
                        : 'bg-[#081736] border-blue-800/60 text-sky-100/85 hover:border-amber-400/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="font-bold truncate block text-white">
                        {m.team1} vs {m.team2}
                      </span>
                      <span className="text-[11px] text-sky-200/70 truncate block">
                        {m.league} · {m.prediction.safetyBet || 'Double Chance'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-bold tabular-nums text-amber-300">
                        {Number(odd).toFixed(2)}
                      </span>
                      <div
                        className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                          isSelected
                            ? 'border-amber-300 bg-amber-400 text-slate-950 font-black text-[11px]'
                            : 'border-blue-700'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-2 flex items-center justify-between border-t border-amber-400/20">
              <span className="text-xs text-sky-200/75 font-mono tabular-nums">
                {selectedMatchIds.length} match(s) sélectionné(s)
              </span>
              <button
                type="button"
                onClick={handleGenerateCustomCoupon}
                disabled={selectedMatchIds.length < 1}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-110 disabled:opacity-40 text-white font-black text-xs border border-amber-300/40 transition"
              >
                Créer le Ticket ({selectedMatchIds.length})
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* BLOC VRAIS CODES 1XBET ANDROID ENREGISTRÉS PAR SESSION */}
      {(() => {
        const flatCodes = (['FOOTBALL', 'FIFA', 'SEGA'] as const).flatMap((sess) =>
          (verifiedAndroidCodes[sess] || []).map((c) => ({ ...c, session: sess }))
        );
        if (flatCodes.length > 0) {
          return (
            <div className="rounded-2xl bg-[#061329] border border-amber-400/35 p-4 space-y-3 text-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-amber-300" />
                  <span className="text-xs font-black uppercase tracking-wider text-amber-300">
                    Vrais Codes 1xBet Officiels Disponibles ({flatCodes.length})
                  </span>
                </div>
                <span className="text-[11px] text-sky-200/75">
                  Synchronisés automatiquement avec Telegram
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {flatCodes.slice(0, 6).map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-xl bg-[#040E24] border border-blue-800/60 p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-amber-300">
                        <span>{entry.session}</span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">
                          {entry.matchCount}m · {Number(entry.totalOdds).toFixed(2)}
                        </span>
                      </div>
                      <div className="font-mono text-base font-black tracking-wider text-white mt-0.5 truncate">
                        {entry.shareCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyBookingCode(entry.shareCode, '1xBet', entry.id)}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-extrabold transition flex items-center gap-1.5 shrink-0 ${
                        copiedCodeId === `${entry.id}-1xBet`
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-110 text-white'
                      }`}
                    >
                      {copiedCodeId === `${entry.id}-1xBet` ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedCodeId === `${entry.id}-1xBet` ? 'Copié' : 'Copier'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        return null;
      })()}

      {/* BARRE DE STATUT PRINCIPALE : COUPON SIMPLE / EN ATTENTE + FILTRES CATÉGORIES */}
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => setFilterType(filterType === 'SIMPLE' ? 'ALL' : 'SIMPLE')}
            className={`min-h-[48px] px-4 py-2.5 rounded-full font-black text-xs sm:text-sm uppercase tracking-wide transition flex items-center justify-center gap-2 border ${
              filterType === 'SIMPLE'
                ? 'bg-gradient-to-r from-[#0EA5E9] via-[#2563EB] to-[#1D4ED8] text-white border-sky-300 shadow-[0_0_24px_rgba(14,165,233,0.45)]'
                : 'bg-gradient-to-r from-[#0B204A] to-[#1D4ED8] text-white border-sky-400/60 shadow-[0_4px_16px_rgba(14,165,233,0.28)] hover:brightness-105'
            }`}
          >
            <Ticket className="w-4 h-4 shrink-0" />
            <span className="truncate">Coupon Simple</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterType('ALL')}
            className={`min-h-[48px] px-4 py-2.5 rounded-full font-black text-xs sm:text-sm uppercase tracking-wide transition flex items-center justify-center gap-2 border ${
              filterType === 'ALL'
                ? 'bg-[#061329] text-white border-sky-400/60 shadow-[0_0_18px_rgba(14,165,233,0.25)]'
                : 'bg-[#040E24] text-slate-200 border-blue-900/80 hover:border-sky-400/40'
            }`}
          >
            <Clock className="w-4 h-4 text-sky-300 shrink-0" />
            <span className="truncate">En Attente</span>
            <span className="w-6 h-6 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 text-xs font-black font-mono tabular-nums inline-flex items-center justify-center shadow-xs shrink-0">
              {allCoupons.length}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs font-bold scrollbar-none">
          {[
            { id: 'ALL', label: `Tous (${allCoupons.length})` },
            { id: 'COMBINE', label: 'Combinés' },
            { id: 'SIMPLE', label: 'Simples' },
            { id: 'SAFE', label: 'Safe Côte 2' },
            { id: 'CONFIANCE', label: 'Confiance' },
            { id: 'GROS_COTE', label: 'Grosse Côte' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterType(tab.id)}
              className={`min-h-[40px] px-4 py-2 rounded-xl transition shrink-0 flex items-center gap-1.5 border whitespace-nowrap ${
                filterType === tab.id
                  ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] border-sky-300/70 text-white shadow-[0_0_16px_rgba(14,165,233,0.35)] font-black'
                  : 'bg-[#061329] text-sky-100/80 border-blue-800/60 hover:border-sky-400/50 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* LISTE DES COMBINÉS / COUPONS : CARTES COMPACTES BLANC & BLEU STYLE TICKET PRO */}
      <div
        id="coupons-list-anchor"
        className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-start"
      >
        {filteredCoupons.map((coupon) => {
          const couponOutcome = evaluateCouponStatus(coupon);
          const isPendingPresentation =
            couponOutcome.status === 'UPCOMING' || couponOutcome.status === 'LIVE';
          const code1xBet = coupon.bookingCode1xBet || '';
          const codePariPesa = coupon.bookingCodePariPesa || '';
          const bmStates = bookmakerStatusByCoupon[coupon.id] || {};
          const isGeneratingThis = generatingCodeCouponId === coupon.id;
          const ovThis = couponOverrides[coupon.id];
          const is1xVerified = Boolean(
            code1xBet &&
              (bmStates['1xBet']?.status === 'VERIFIED' ||
                coupon.isRealVerifiedOneXBet ||
                ovThis?.isVerifiedApiCode ||
                ovThis?.bookingCode1xBet)
          );
          const isPPVerified = Boolean(
            codePariPesa &&
              (bmStates.PariPesa?.status === 'VERIFIED' ||
                coupon.isRealVerifiedOneXBet ||
                ovThis?.isVerifiedApiCode ||
                ovThis?.bookingCodePariPesa)
          );
          const primaryBookmakerCode =
            selectedBookmaker === 'PariPesa'
              ? codePariPesa || code1xBet
              : code1xBet || codePariPesa;
          const displayedBookmakerLabel: '1xBet' | 'PariPesa' =
            selectedBookmaker === 'PariPesa' && codePariPesa
              ? 'PariPesa'
              : code1xBet
              ? '1xBet'
              : selectedBookmaker;
          const confidenceDisplay = Math.min(99, Math.max(60, Math.round(coupon.confidencePercent || 92)));

          return (
            <motion.article
              key={coupon.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className={`relative rounded-[20px] p-1 overflow-hidden border ${
                couponOutcome.status === 'LOST'
                  ? 'bg-gradient-to-b from-[#DC2626] via-[#991B1B] to-[#450A0A] border-[#FB7185]/70 shadow-[0_8px_24px_rgba(225,29,72,0.22)]'
                  : 'bg-gradient-to-b from-[#0EA5E9] via-[#1D4ED8] to-[#061329] border-sky-300/65 shadow-[0_8px_24px_rgba(14,165,233,0.22)]'
              }`}
            >
              {/* 1. EN-TÊTE BLEUE COMPACTE : DENJXZ12 BET + STATUT */}
              <div
                className={`px-3 py-2 flex items-center justify-between gap-2 ${
                  couponOutcome.status === 'LOST'
                    ? 'bg-gradient-to-r from-[#991B1B] via-[#DC2626] to-[#7F1D1D]'
                    : 'bg-gradient-to-r from-[#061329] via-[#0B204A] to-[#0284C7]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                    <Ticket className="w-3.5 h-3.5 text-amber-300" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-black tracking-wide uppercase text-white truncate leading-tight">
                      DENJXZ12 <span className="text-amber-300">BET</span>
                    </div>
                    <div className="text-[10px] font-bold text-sky-100/90 truncate leading-tight">
                      {coupon.title}
                    </div>
                  </div>
                </div>

                <div className="shrink-0">
                  {isPendingPresentation ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FACC15] text-[#061329] text-[10px] font-black uppercase tracking-wide shadow-2xs">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>EN ATTENTE</span>
                    </span>
                  ) : (
                    <AnimatedStatusBadge
                      status={couponOutcome.status === 'WON' ? 'WON' : 'LOST'}
                      lightSurface
                    />
                  )}
                </div>
              </div>

              {/* 2. CORPS COMPACT BLANC & BLEU */}
              <div className="rounded-[16px] bg-white text-slate-900 p-2.5 space-y-2 shadow-[0_6px_18px_rgba(0,0,0,0.12)]">
                {/* MATCHS COMPACTS */}
                <div className="space-y-1.5">
                  {coupon.items.map((item) => {
                    const matchStatus = getItemMatchStatus(item);
                    const hasScore =
                      item.match.score &&
                      typeof item.match.score.t1 === 'number' &&
                      typeof item.match.score.t2 === 'number';
                    const leagueTimeLabel = [
                      item.match.league || 'Football',
                      hasScore
                        ? `${item.match.score!.t1} - ${item.match.score!.t2}`
                        : item.match.startTime || '',
                    ]
                      .filter(Boolean)
                      .join(' · ');

                    return (
                      <div
                        key={item.id}
                        className={`rounded-xl border overflow-hidden ${
                          matchStatus === 'VALIDÉ'
                            ? 'bg-emerald-50/75 border-emerald-400/80'
                            : matchStatus === 'PERDU'
                            ? 'bg-rose-50/80 border-rose-400/80'
                            : 'bg-[#F8FAFC] border-sky-200/85'
                        }`}
                      >
                        {/* Ligne Équipes + Logos + VS */}
                        <div className="px-2 pt-2 pb-1 grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenStats(item.match)}
                            className="flex items-center gap-1.5 min-w-0 text-left group"
                            title="Voir l'analyse du match"
                          >
                            <TeamCrest
                              name={item.match.team1}
                              logo={item.match.team1Logo}
                              lightTheme
                              sizeClass="w-8 h-8"
                            />
                            <span className="text-[11px] sm:text-xs font-black text-slate-900 group-hover:text-[#0284C7] truncate leading-tight">
                              {item.match.team1}
                            </span>
                          </button>

                          <span className="px-1 text-sm font-black italic tracking-tighter text-[#0284C7] shrink-0">
                            VS
                          </span>

                          <button
                            type="button"
                            onClick={() => onOpenStats(item.match)}
                            className="flex items-center justify-end gap-1.5 min-w-0 text-right group"
                            title="Voir l'analyse du match"
                          >
                            <span className="text-[11px] sm:text-xs font-black text-slate-900 group-hover:text-[#0284C7] truncate leading-tight">
                              {item.match.team2}
                            </span>
                            <TeamCrest
                              name={item.match.team2}
                              logo={item.match.team2Logo}
                              lightTheme
                              sizeClass="w-8 h-8"
                            />
                          </button>
                        </div>

                        {/* Championnat & Heure sous les équipes */}
                        <div className="bg-[#E0F2FE]/80 border-t border-sky-200/70 px-2 py-0.5 text-center text-[10px] font-bold text-[#0B204A] truncate">
                          {leagueTimeLabel}
                        </div>

                        {/* Pronostic & Cote sur une seule ligne */}
                        <div
                          className={`px-2.5 py-1.5 border-t flex items-center justify-between gap-2 ${
                            matchStatus === 'VALIDÉ'
                              ? 'bg-emerald-100/70 border-emerald-200'
                              : matchStatus === 'PERDU'
                              ? 'bg-rose-100/70 border-rose-200'
                              : 'bg-white border-sky-100'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            {matchStatus === 'VALIDÉ' ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : matchStatus === 'PERDU' ? (
                              <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                            ) : (
                              <span className="w-2 h-2 rounded-full bg-[#0284C7] shrink-0" />
                            )}
                            <span className="text-[11px] sm:text-xs font-black text-[#0B204A] truncate">
                              {item.selectedBet}
                            </span>
                          </div>
                          <div className="flex flex-col items-end shrink-0">
                            <span
                              className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-black tabular-nums ${
                                item.isRealOddVerified !== false && item.odd !== null && Number(item.odd) > 1
                                  ? 'bg-gradient-to-r from-[#0B204A] to-[#0284C7] text-white'
                                  : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {item.isRealOddVerified !== false && item.odd !== null && Number(item.odd) > 1
                                ? `Cote ${formatRealOddDisplay(item.odd)}`
                                : UNAVAILABLE_ODD_LABEL}
                            </span>
                            {(item.bookmaker || item.oddsSource) && item.isRealOddVerified !== false && item.odd !== null && (
                              <span className="text-[9px] font-bold text-slate-500 mt-0.5">
                                {item.bookmaker || item.oddsSource}
                                {item.oddsSource && item.bookmaker && item.oddsSource.toLowerCase() !== item.bookmaker.toLowerCase()
                                  ? ` · ${item.oddsSource}`
                                  : ''}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* MÉTRIQUES COMPACTES : MATCHS | COTE TOTALE | CONFIANCE */}
                {(() => {
                  const verifiedCombo = computeExactCombinedOdds(coupon.items, coupon.totalOdds);
                  return (
                    <div className="space-y-1">
                      <div className="rounded-xl bg-[#F1F5F9] border border-sky-200/80 py-1.5 px-2 grid grid-cols-3 divide-x divide-sky-200 text-center">
                        <div className="px-1">
                          <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-500 block leading-tight">
                            MATCHS
                          </span>
                          <span className="text-sm font-black font-mono tabular-nums text-[#0B204A]">
                            {coupon.items.length}
                          </span>
                        </div>
                        <div className="px-1">
                          <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-500 block leading-tight">
                            COTE TOTALE
                          </span>
                          <span
                            className={`text-sm font-black font-mono tabular-nums ${
                              verifiedCombo.valid ? 'text-[#0284C7]' : 'text-slate-500 text-[11px]'
                            }`}
                          >
                            {verifiedCombo.valid ? verifiedCombo.formatted : UNAVAILABLE_ODD_LABEL}
                          </span>
                        </div>
                        <div className="px-1">
                          <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-500 block leading-tight">
                            CONFIANCE
                          </span>
                          <span className="text-sm font-black font-mono tabular-nums text-emerald-600">
                            {confidenceDisplay} %
                          </span>
                        </div>
                      </div>
                      {verifiedCombo.valid && verifiedCombo.formula && (
                        <p className="text-[10px] font-mono font-bold text-center text-slate-500 tabular-nums">
                          Vérification : {verifiedCombo.formula}
                        </p>
                      )}
                    </div>
                  );
                })()}

                {/* CODE COUPON BOOKMAKER COMPACT (CONNEXIONS API 1XBET & PARIPESA CONSERVÉES) */}
                <div className="rounded-xl border border-sky-200 bg-[#EFF6FF] px-2.5 py-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider shrink-0 ${
                          displayedBookmakerLabel === 'PariPesa'
                            ? 'bg-[#0B204A] text-amber-300'
                            : 'bg-[#0066FF] text-white'
                        }`}
                      >
                        {displayedBookmakerLabel}
                      </span>
                      <span className="font-mono text-xs sm:text-sm font-black tracking-wider text-[#061329] truncate">
                        {primaryBookmakerCode || 'Code en attente'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {primaryBookmakerCode && (
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyBookingCode(
                              primaryBookmakerCode,
                              displayedBookmakerLabel,
                              coupon.id
                            )
                          }
                          className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-black transition inline-flex items-center gap-1 ${
                            copiedCodeId === `${coupon.id}-${displayedBookmakerLabel}`
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-[#0B204A] hover:bg-[#1D4ED8] text-white'
                          }`}
                        >
                          {copiedCodeId === `${coupon.id}-${displayedBookmakerLabel}` ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>
                            {copiedCodeId === `${coupon.id}-${displayedBookmakerLabel}`
                              ? 'Copié'
                              : 'Copier'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          handleGenerateBookingCodes(
                            coupon,
                            Boolean(is1xVerified && isPPVerified)
                          )
                        }
                        disabled={isGeneratingThis}
                        className="min-h-[30px] px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#0284C7] to-[#2563EB] hover:brightness-110 disabled:opacity-60 text-[11px] font-black text-white transition inline-flex items-center gap-1"
                        title="Générer automatiquement les codes 1xBet et PariPesa via Manage Bet Codes"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${isGeneratingThis ? 'animate-spin' : ''}`}
                        />
                        <span>
                          {isGeneratingThis
                            ? 'En cours...'
                            : is1xVerified && isPPVerified
                            ? 'Actualiser'
                            : 'Générer codes'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {code1xBet && codePariPesa && (
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-sky-200/70 text-[10px] font-bold text-[#0B204A]">
                      <button
                        type="button"
                        onClick={() => handleCopyBookingCode(code1xBet, '1xBet', coupon.id)}
                        className="hover:text-[#0284C7] font-mono truncate"
                      >
                        1xBet: <span className="font-black">{code1xBet}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyBookingCode(codePariPesa, 'PariPesa', coupon.id)}
                        className="hover:text-[#0284C7] font-mono truncate"
                      >
                        PariPesa: <span className="font-black">{codePariPesa}</span>
                      </button>
                    </div>
                  )}

                  {bookingCodeErrorByCoupon[coupon.id] && (
                    <p className="text-[10px] font-semibold text-rose-700 leading-snug">
                      {bookingCodeErrorByCoupon[coupon.id]}
                    </p>
                  )}
                </div>

                {/* UNIQUEMENT LES 2 BOUTONS CONSERVÉS : PARTAGER & VOIR L'IMAGE */}
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={exportingImageId === coupon.id}
                    onClick={() => handleShareImage(coupon, false)}
                    className="min-h-[40px] px-3 py-2 rounded-xl bg-gradient-to-r from-[#0B204A] to-[#061329] hover:brightness-110 disabled:opacity-60 text-white font-black text-xs border border-sky-400/40 flex items-center justify-center gap-1.5 transition active:scale-[0.98]"
                  >
                    <Share2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Partager</span>
                  </button>

                  <button
                    type="button"
                    disabled={exportingImageId === coupon.id}
                    onClick={() => handleViewImage(coupon)}
                    className="min-h-[40px] px-3 py-2 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#2563EB] hover:brightness-110 disabled:opacity-60 text-white font-black text-xs border border-sky-300/50 flex items-center justify-center gap-1.5 transition active:scale-[0.98]"
                  >
                    <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {exportingImageId === coupon.id ? 'Création...' : 'Voir l’image'}
                    </span>
                  </button>
                </div>
              </div>
            </motion.article>
          );
        })}

        {filteredCoupons.length === 0 && (
          <div className="rounded-3xl bg-[#061329] border border-amber-400/30 p-8 text-center space-y-2">
            <TrendingUp className="w-8 h-8 text-amber-300 mx-auto" />
            <p className="text-sm font-bold text-white">
              Aucun coupon actif dans cette catégorie pour l’instant.
            </p>
            <p className="text-xs text-sky-200/75">
              Utilisez le constructeur ci-dessus ou changez de filtre pour consulter tous les combinés disponibles.
            </p>
          </div>
        )}
      </div>

      {/* MODALE APERÇU IMAGE HD DU TICKET */}
      <AnimatePresence>
        {previewImageUrl && previewCoupon && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => {
              setPreviewImageUrl(null);
              setPreviewCoupon(null);
            }}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-3xl bg-[#061329] border border-sky-400/40 p-4 space-y-3 shadow-2xl text-white max-h-[90vh] flex flex-col"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-black uppercase tracking-wide text-sky-300 truncate">
                    Aperçu Ticket · {previewCoupon.title}
                  </h3>
                  <p className="text-[11px] text-sky-100/70">
                    Ticket {previewCoupon.ticketNumber || generateUniqueTicketNumber(previewCoupon.id)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewImageUrl(null);
                    setPreviewCoupon(null);
                  }}
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="overflow-y-auto rounded-2xl border border-white/10 bg-black/40">
                <img
                  src={previewImageUrl}
                  alt={`Ticket ${previewCoupon.title}`}
                  className="w-full h-auto block"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleShareImage(previewCoupon, true)}
                  className="min-h-[46px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white font-black text-xs flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  <span>Télécharger PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleShareImage(previewCoupon, false)}
                  className="min-h-[46px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-black text-xs flex items-center justify-center gap-2"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Partager</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
