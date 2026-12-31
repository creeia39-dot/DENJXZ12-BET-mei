import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { UserAccount, UserStatus, PartnerConfig, PoissonAdvancedConfig } from '../types';
import { evaluateVipAccess, formatVipDate, toDateInputValue } from '../utils/vipAccess';
import {
  DEFAULT_POISSON_CONFIG,
  sanitizePoissonConfig,
  setGlobalPoissonConfig,
  computePenaltyPrediction
} from '../utils/mathPrediction';
import {
  ShieldCheck,
  Users,
  CheckCircle2,
  XCircle,
  MessageCircle,
  Trash2,
  RefreshCw,
  Search,
  Crown,
  Clock,
  ExternalLink,
  ShieldAlert,
  Phone,
  Mail,
  Calendar,
  Check,
  Ticket,
  Edit3,
  Plus,
  Save,
  Handshake,
  Lock,
  Sliders,
  RotateCcw,
  Crosshair,
  FlaskConical,
  Send,
  Smartphone,
  BarChart3,
  Clapperboard,
  Activity,
  BellRing,
  Gamepad2,
  Bot,
  Star,
} from 'lucide-react';
import { AdminBacktestPanel } from './AdminBacktestPanel';
import { AdminTelegramPanel } from './AdminTelegramPanel';
import { OneXBetAndroidModule } from './OneXBetAndroidModule';
import { AdminVisitorAnalyticsPanel } from './AdminVisitorAnalyticsPanel';
import { AdminVipCampaignPanel } from './AdminVipCampaignPanel';
import { AdminMonitoringPanel } from './AdminMonitoringPanel';
import { AdminPushPanel } from './AdminPushPanel';
import { AdminDenjxGamePanel } from './AdminDenjxGamePanel';
import { AdminAppUpdatePanel } from './AdminAppUpdatePanel';
import { AdminAiSupportPanel } from './AdminAiSupportPanel';
import { AdminReviewsPanel } from './AdminReviewsPanel';
import { AdminInboxPanel } from './AdminInboxPanel';
import { AdminSecurityPanel } from './AdminSecurityPanel';

export type AdminSectionTab =
  | 'USERS'
  | 'VIP_PROMO'
  | 'ANALYTICS'
  | 'MONITORING'
  | 'COUPONS'
  | 'PUSH'
  | 'TELEGRAM'
  | '1XBET_ANDROID'
  | 'PARTNER'
  | 'POISSON'
  | 'BACKTEST'
  | 'DENJXGAME'
  | 'APP_UPDATES'
  | 'AI_SUPPORT'
  | 'REVIEWS'
  | 'INBOX'
  | 'SECURITY';

interface AdminPageViewProps {
  onBackToHome: () => void;
  onOpenVideoAi?: () => void;
  initialSection?: AdminSectionTab;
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

export const AdminPageView: React.FC<AdminPageViewProps> = ({
  onBackToHome,
  onOpenVideoAi,
  initialSection,
}) => {
  const { user: currentUser, isOwner, authFetch } = useAuth();
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<'ALL' | UserStatus>('ALL');
  const [onlineFilter, setOnlineFilter] = useState<'ALL' | 'ONLINE' | 'OFFLINE'>('ALL');
  const [vipFilter, setVipFilter] = useState<'ALL' | 'VIP' | 'NON_VIP'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [vipDateInputs, setVipDateInputs] = useState<Record<string, string>>({});

  const [adminSection, setAdminSection] = useState<AdminSectionTab>(
    initialSection || 'USERS'
  );
  const [partnerConfig, setPartnerConfig] = useState<PartnerConfig>(DEFAULT_PARTNER_CONFIG);
  const [isSavingPartner, setIsSavingPartner] = useState<boolean>(false);
  const [poissonConfig, setPoissonConfig] = useState<PoissonAdvancedConfig>(DEFAULT_POISSON_CONFIG);
  const [isSavingPoisson, setIsSavingPoisson] = useState<boolean>(false);
  const [coupons, setCoupons] = useState<any[]>([]);
  const [isLoadingCoupons, setIsLoadingCoupons] = useState<boolean>(false);
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null);
  const [editingCodeVal, setEditingCodeVal] = useState<string>('');
  const [editingCodePariPesaVal, setEditingCodePariPesaVal] = useState<string>('');
  const [showAddCouponModal, setShowAddCouponModal] = useState<boolean>(false);
  const [newCouponData, setNewCouponData] = useState({
    title: '',
    bookingCode: '',
    bookingCodePariPesa: '',
    totalOdds: 1.50,
    categoryKey: 'SAFE',
    team1: '',
    team2: '',
    selectedBet: '',
    marketCategory: 'Code Réel 1xBet & PariPesa',
  });

  const [showAddUserModal, setShowAddUserModal] = useState<boolean>(false);
  const [newUserData, setNewUserData] = useState({
    name: '',
    email: '',
    phone: '',
    initialStatus: 'ACTIVE' as UserStatus,
    vipDuration: 'none' as 'none' | '7' | '15' | '30' | '90' | '180' | '365' | 'unlimited',
  });

  const isSuperAdmin = isOwner;

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const fetchUsers = async () => {
    try {
      const res = await authFetch('/api/admin/users', {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.success && Array.isArray(data.users)) {
          setUsers(data.users);
          try {
            localStorage.setItem('denjxz_cached_admin_users', JSON.stringify(data.users));
          } catch (_) {}
        }
      }
    } catch (e: any) {
      // En cas de micro-coupure réseau ou redémarrage serveur, récupération sécurisée depuis le cache local
      try {
        const cached = localStorage.getItem('denjxz_cached_admin_users');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setUsers(parsed);
          }
        }
      } catch (_) {}
    } finally {
      setIsLoading(false);
    }
  };

  const fetchCoupons = async () => {
    try {
      const res = await authFetch('/api/admin/coupons', {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.success && Array.isArray(data.coupons)) {
          setCoupons(data.coupons);
          try {
            localStorage.setItem('denjxz_cached_admin_coupons', JSON.stringify(data.coupons));
          } catch (_) {}
        }
      }
    } catch (e: any) {
      try {
        const cached = localStorage.getItem('denjxz_cached_admin_coupons');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) {
            setCoupons(parsed);
          }
        }
      } catch (_) {}
    } finally {
      setIsLoadingCoupons(false);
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
      // Conserve les valeurs par défaut
    }
  };

  const handleSavePartnerConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingPartner(true);
    try {
      const res = await authFetch('/api/admin/partner-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(partnerConfig),
      });
      const data = await res.json();
      if (data?.success && data.config) {
        setPartnerConfig(data.config);
        window.dispatchEvent(new Event('denjxz_partner_updated'));
        showToast('✅ Configuration partenaire officiel enregistrée !');
      } else {
        showToast(data?.error || 'Erreur lors de la sauvegarde.');
      }
    } catch {
      showToast('Erreur réseau lors de la sauvegarde.');
    } finally {
      setIsSavingPartner(false);
    }
  };

  const fetchPoissonConfig = async () => {
    try {
      const res = await fetch('/api/poisson-config', {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.success && data.config) {
          setPoissonConfig(sanitizePoissonConfig(data.config));
        }
      }
    } catch {
      // Conserve les valeurs par défaut
    }
  };

  const handleSavePoissonConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingPoisson(true);
    try {
      const res = await authFetch('/api/admin/poisson-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(poissonConfig),
      });
      const data = await res.json();
      if (data?.success && data.config) {
        const clean = sanitizePoissonConfig(data.config);
        setPoissonConfig(clean);
        setGlobalPoissonConfig(clean);
        showToast('✅ Paramètres avancés Poisson v5 (Penaltys) enregistrés !');
      } else {
        showToast(data?.error || 'Erreur lors de la sauvegarde Poisson.');
      }
    } catch {
      showToast('Erreur réseau lors de la sauvegarde Poisson.');
    } finally {
      setIsSavingPoisson(false);
    }
  };

  const handleResetPoissonConfig = async () => {
    const clean = sanitizePoissonConfig(DEFAULT_POISSON_CONFIG);
    setPoissonConfig(clean);
    setGlobalPoissonConfig(clean);
    try {
      const res = await authFetch('/api/admin/poisson-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(clean),
      });
      if (res.ok) {
        showToast('🔄 Pondérations Poisson v5 réinitialisées aux valeurs optimales.');
      }
    } catch {
      // Ignore network error on reset
    }
  };

  useEffect(() => {
    fetchUsers();
    fetchCoupons();
    fetchPartnerConfig();
    fetchPoissonConfig();

    // Actualisation automatique en direct toutes les 8 secondes pour synchroniser les connexions et déconnexions
    const interval = setInterval(() => {
      fetchUsers();
    }, 8000);
    return () => clearInterval(interval);
  }, []);

  const handleUpdateCouponCode = async (couponId: string) => {
    if (!editingCodeVal.trim() && !editingCodePariPesaVal.trim()) return;
    try {
      const res = await authFetch(`/api/admin/coupons/${couponId}/code`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingCode: editingCodeVal.trim().toUpperCase(),
          bookingCode1xBet: editingCodeVal.trim().toUpperCase(),
          bookingCodePariPesa: editingCodePariPesaVal.trim().toUpperCase(),
          isRealVerified: true,
        }),
      });
      const data = await res.json();
      if (data.success) {
        showToast(`✅ Codes 1xBet et PariPesa enregistrés avec succès !`);
        setEditingCouponId(null);
        fetchCoupons();
      } else {
        showToast(data.error || 'Erreur lors de la mise à jour.');
      }
    } catch (e) {
      console.error(e);
      showToast('Erreur réseau lors de la mise à jour.');
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCouponData.bookingCode.trim() || !newCouponData.title.trim()) {
      showToast('Code 1xBet et Titre requis.');
      return;
    }
    try {
      const nowTime = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      const couponPayload = {
        id: `coupon-custom-${Date.now()}`,
        bookingCode: newCouponData.bookingCode.trim().toUpperCase(),
        bookingCode1xBet: newCouponData.bookingCode.trim().toUpperCase(),
        bookingCodePariPesa: (newCouponData.bookingCodePariPesa || newCouponData.bookingCode).trim().toUpperCase(),
        isShareCodeObtained: true,
        isRealVerifiedOneXBet: true,
        shareCodeStatus: 'OBTAINED_AND_VERIFIED',
        shareCodeObtainedAt: nowTime,
        shareCodeSource: 'Applications Officielles 1xBet & PariPesa',
        categoryKey: newCouponData.categoryKey,
        bookmaker: '1xBet & PariPesa',
        title: newCouponData.title,
        tagline: 'Code authentifié et enregistré dans les applications 1xBet et PariPesa',
        confidenceTag: 'Vrais Codes 1xBet & PariPesa Certifiés',
        confidencePercent: 99,
        totalOdds: Number(newCouponData.totalOdds) || 1.50,
        riskLevel: newCouponData.categoryKey === 'SAFE' ? 'PRUDENT' : 'EQUILIBRE',
        isFree: true,
        createdTime: 'Aujourd\'hui • En direct',
        status: 'ACTIF',
        potentialWin10k: Math.round(10000 * (Number(newCouponData.totalOdds) || 1.50)),
        marketCategory: newCouponData.marketCategory || 'Code Réel 1xBet & PariPesa',
        items: newCouponData.team1 ? [
          {
            id: `item-${Date.now()}`,
            match: {
              id: `match-${Date.now()}`,
              team1: newCouponData.team1,
              team2: newCouponData.team2 || 'Adversaire',
              league: 'Football Professionnel',
              leagueCategory: 'Football',
              startTime: 'En direct',
              startDate: new Date().toISOString().split('T')[0],
              status: 'LIVE',
              odds: { v1: 1.5, vx: 3.5, v2: 4.5, overTotal: 1.8 },
              prediction: {
                badge: '1X',
                confidence: 99,
                riskLevel: newCouponData.categoryKey === 'SAFE' ? 'PRUDENT' : 'EQUILIBRE',
                explanation: 'Vrai pari vérifié dans l\'application 1xBet.',
                safetyBet: newCouponData.selectedBet || 'Double Chance',
                safetyConfidence: 99,
              },
              isVerified: true,
            },
            selectedBet: newCouponData.selectedBet || 'Double Chance',
            odd: Number(newCouponData.totalOdds) || 1.50,
            confidence: 99,
            isValidated: true,
            marketDescription: `Marché 1xBet : ${newCouponData.selectedBet || 'Sélection certifiée'}`,
          }
        ] : []
      };

      const res = await authFetch('/api/admin/coupons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coupon: couponPayload }),
      });
      const data = await res.json();
      if (data.success) {
        showToast(`🎉 Nouveau vrai coupon 1xBet (${couponPayload.bookingCode}) publié avec succès !`);
        setShowAddCouponModal(false);
        setNewCouponData({
          title: '',
          bookingCode: '',
          bookingCodePariPesa: '',
          totalOdds: 1.50,
          categoryKey: 'SAFE',
          team1: '',
          team2: '',
          selectedBet: '',
          marketCategory: 'Code Réel 1xBet & PariPesa',
        });
        fetchCoupons();
      } else {
        showToast(data.error || 'Erreur lors de la création du coupon.');
      }
    } catch (e) {
      console.error(e);
      showToast('Erreur réseau.');
    }
  };

  const handleDeleteCoupon = async (id: string) => {
    if (!window.confirm('Supprimer ce coupon du registre ?')) return;
    try {
      const res = await authFetch(`/api/admin/coupons/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        showToast('Coupon supprimé.');
        fetchCoupons();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Si l'utilisateur n'est pas le super administrateur
  if (!isSuperAdmin) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-16 h-16 rounded-3xl bg-red-100 dark:bg-red-950/60 text-red-600 flex items-center justify-center mx-auto border-2 border-red-500/30">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-black text-slate-900 dark:text-white">
          Accès Restreint • Espace Dédié à l'Administrateur
        </h2>
        <p className="text-sm text-slate-500 max-w-md mx-auto">
          Cette page d'administration est strictement réservée à l'administrateur officiel.
        </p>
        <button
          onClick={onBackToHome}
          className="px-6 py-3 rounded-2xl bg-[#0066FF] text-white font-extrabold text-xs shadow-lg shadow-blue-500/20"
        >
          Retour à l'accueil
        </button>
      </div>
    );
  }

  const handleUpdateStatus = async (userId: string, newStatus: UserStatus) => {
    try {
      const res = await authFetch(`/api/admin/users/${userId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (data.success) {
        showToast(
          newStatus === 'ACTIVE'
            ? '✅ Compte activé avec succès ! Cet utilisateur a maintenant accès.'
            : '🚫 Compte désactivé. L\'utilisateur est maintenant bloqué.'
        );
        await fetchUsers();
      }
    } catch (e) {
      console.error(e);
      showToast('Erreur lors de la mise à jour du statut.');
    }
  };

  const handleSetVipAccess = async (
    userId: string,
    isVip: boolean,
    options?: { durationDays?: number | null; expiresAt?: string | null; vipPlan?: string }
  ) => {
    try {
      const res = await authFetch(`/api/admin/users/${userId}/vip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isVip,
          durationDays: options?.durationDays,
          vipExpiresAt: options?.expiresAt,
          vipPlan: options?.vipPlan,
        }),
      });
      const data = await res.json();
      if (data.success) {
        showToast(
          isVip
            ? `👑 Accès VIP activé (${options?.vipPlan || 'Football Réel + FIFA'}) !`
            : '🔒 Accès VIP désactivé (Football Réel & FIFA verrouillés).'
        );
        await fetchUsers();
      } else {
        showToast(data.error || 'Erreur lors de la mise à jour VIP.');
      }
    } catch (e) {
      console.error(e);
      showToast('Erreur lors de la mise à jour VIP.');
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (!window.confirm("Êtes-vous sûr de vouloir supprimer cet utilisateur ?")) return;
    try {
      const res = await authFetch(`/api/admin/users/${userId}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        showToast('Utilisateur supprimé du registre.');
        await fetchUsers();
      }
    } catch (e) {
      console.error(e);
      showToast('Erreur lors de la suppression.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserData.email.trim()) {
      showToast('Adresse email requise.');
      return;
    }
    const isVipUser = newUserData.vipDuration !== 'none';
    const durationDays =
      newUserData.vipDuration === '7'
        ? 7
        : newUserData.vipDuration === '15'
        ? 15
        : newUserData.vipDuration === '30'
        ? 30
        : newUserData.vipDuration === '90'
        ? 90
        : newUserData.vipDuration === '180'
        ? 180
        : newUserData.vipDuration === '365'
        ? 365
        : null;
    const vipPlan =
      newUserData.vipDuration === '7'
        ? 'VIP 7 JOURS (500 F)'
        : newUserData.vipDuration === '15'
        ? 'VIP 15 JOURS (750 F)'
        : newUserData.vipDuration === '30'
        ? 'VIP 30 JOURS (1 000 F)'
        : newUserData.vipDuration === '90'
        ? 'VIP 3 MOIS (2 500 F)'
        : newUserData.vipDuration === '180'
        ? 'VIP 6 MOIS (4 000 F)'
        : newUserData.vipDuration === '365'
        ? 'VIP 12 MOIS (7 000 F)'
        : newUserData.vipDuration === 'unlimited'
        ? 'VIP Illimité Permanent'
        : undefined;

    try {
      const res = await authFetch('/api/admin/users/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newUserData.name,
          email: newUserData.email,
          phone: newUserData.phone,
          initialStatus: newUserData.initialStatus,
          isVip: isVipUser,
          durationDays,
          vipPlan,
        }),
      });
      const data = await res.json();
      if (data.success) {
        showToast(`✅ Utilisateur "${newUserData.name || newUserData.email}" enregistré avec succès !`);
        setShowAddUserModal(false);
        setNewUserData({ name: '', email: '', phone: '', initialStatus: 'ACTIVE', vipDuration: 'none' });
        await fetchUsers();
      } else {
        showToast(data.error || 'Erreur lors de la création.');
      }
    } catch {
      showToast('Erreur réseau.');
    }
  };

  // Afficher absolument TOUS les utilisateurs inscrits sans aucun filtrage restrictif
  const realUsers = users;

  const onlineCount = realUsers.filter((u) => u.isOnline === true).length;
  const offlineCount = realUsers.filter((u) => !u.isOnline).length;
  const pendingCount = realUsers.filter((u) => u.status === 'PENDING').length;
  const activeCount = realUsers.filter((u) => u.status === 'ACTIVE').length;
  const suspendedCount = realUsers.filter((u) => u.status === 'SUSPENDED').length;
  const vipCount = realUsers.filter((u) => evaluateVipAccess(u).isVipActive).length;

  const filteredUsers = realUsers.filter((u) => {
    if (onlineFilter === 'ONLINE' && !u.isOnline) return false;
    if (onlineFilter === 'OFFLINE' && u.isOnline) return false;
    if (statusFilter !== 'ALL' && u.status !== statusFilter) return false;
    const uVip = evaluateVipAccess(u).isVipActive;
    if (vipFilter === 'VIP' && !uVip) return false;
    if (vipFilter === 'NON_VIP' && uVip) return false;
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      const matchName = (u.name || '').toLowerCase().includes(q);
      const matchEmail = (u.email || '').toLowerCase().includes(q);
      const matchPhone = (u.phoneOrWhatsApp || (u as any).phone || '').toLowerCase().includes(q);
      const matchId = (u.id || '').toLowerCase().includes(q);
      return matchName || matchEmail || matchPhone || matchId;
    }
    return true;
  });

  return (
    <div className="max-w-4xl mx-auto px-4 py-4 space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl border border-blue-500/40 flex items-center gap-2.5 text-xs font-bold animate-in fade-in slide-in-from-top-4">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Page Dédiée Administrateur */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0a192f] via-[#112240] to-[#1d3557] text-white p-6 shadow-xl border border-blue-500/30">
        <div className="relative z-10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="bg-amber-400 text-slate-950 font-black text-[10px] tracking-wider uppercase px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1">
                <Crown className="w-3 h-3 fill-slate-950" />
                PAGE ADMINISTRATEUR DÉDIÉE
              </span>
              <span className="bg-blue-900/80 text-blue-200 font-semibold text-[11px] px-2.5 py-1 rounded-full border border-blue-400/30 font-mono">
                Accès Administrateur
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {onOpenVideoAi && (
                <button
                  type="button"
                  onClick={onOpenVideoAi}
                  className="px-3.5 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black transition flex items-center gap-1.5 shadow-md active:scale-95"
                >
                  <Clapperboard className="w-3.5 h-3.5" />
                  <span>Studio Vidéo IA</span>
                </button>
              )}

              <button
                onClick={() => setShowAddUserModal(true)}
                title="Ajouter manuellement un utilisateur qui vous a contacté sur WhatsApp"
                className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition flex items-center gap-1.5 shadow-md active:scale-95"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>➕ Inscrire un Utilisateur</span>
              </button>

              <button
                onClick={fetchUsers}
                disabled={isLoading}
                className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition flex items-center gap-1.5 border border-white/20 active:scale-95"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                <span>Actualiser la base</span>
              </button>
            </div>
          </div>

          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight flex items-center gap-2">
              <span>Gestion des Utilisateurs &amp; Abonnements VIP</span>
            </h1>
            <p className="text-xs sm:text-sm text-blue-200 max-w-2xl leading-relaxed mt-1">
              Visualisez tous les membres inscrits, activez/désactivez l&apos;accès VIP unifié (Football Réel &amp; FIFA Virtuel) et gérez les dates d&apos;expiration en temps réel.
            </p>
          </div>

          {/* Quick Metrics avec Membres VIP & Présence */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2">
            <button
              onClick={() => { setStatusFilter('ALL'); setOnlineFilter('ALL'); setVipFilter('ALL'); }}
              className={`p-3 rounded-2xl backdrop-blur-xs border text-left transition ${
                statusFilter === 'ALL' && onlineFilter === 'ALL' && vipFilter === 'ALL'
                  ? 'bg-white/25 border-white ring-2 ring-white/50'
                  : 'bg-white/10 border-white/10 hover:bg-white/15'
              }`}
            >
              <span className="text-[10px] uppercase font-bold text-blue-200 block">Total Inscrits</span>
              <span className="text-2xl font-black text-white">{realUsers.length}</span>
            </button>

            <button
              onClick={() => setVipFilter(vipFilter === 'VIP' ? 'ALL' : 'VIP')}
              className={`p-3 rounded-2xl backdrop-blur-xs border text-left transition ${
                vipFilter === 'VIP'
                  ? 'bg-amber-500/40 border-amber-300 ring-2 ring-amber-400'
                  : 'bg-amber-500/20 border-amber-400/40 hover:bg-amber-500/30'
              }`}
            >
              <span className="text-[10px] uppercase font-black text-amber-300 block">👑 Membres VIP</span>
              <span className="text-2xl font-black text-amber-300">{vipCount}</span>
            </button>

            <button
              onClick={() => setOnlineFilter(onlineFilter === 'ONLINE' ? 'ALL' : 'ONLINE')}
              className={`p-3 rounded-2xl backdrop-blur-xs border text-left transition ${
                onlineFilter === 'ONLINE'
                  ? 'bg-emerald-500/40 border-emerald-300 ring-2 ring-emerald-400'
                  : 'bg-emerald-500/20 border-emerald-400/30 hover:bg-emerald-500/30'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-black text-emerald-300 block">🟢 En ligne</span>
                {onlineCount > 0 && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
                )}
              </div>
              <span className="text-2xl font-black text-emerald-300">{onlineCount}</span>
            </button>

            <button
              onClick={() => setOnlineFilter(onlineFilter === 'OFFLINE' ? 'ALL' : 'OFFLINE')}
              className={`p-3 rounded-2xl backdrop-blur-xs border text-left transition ${
                onlineFilter === 'OFFLINE'
                  ? 'bg-slate-500/40 border-slate-300 ring-2 ring-slate-400'
                  : 'bg-slate-500/20 border-slate-400/30 hover:bg-slate-500/30'
              }`}
            >
              <span className="text-[10px] uppercase font-bold text-slate-300 block">⚪ Déconnectés</span>
              <span className="text-2xl font-black text-slate-300">{offlineCount}</span>
            </button>

            <button
              onClick={() => setStatusFilter(statusFilter === 'PENDING' ? 'ALL' : 'PENDING')}
              className={`p-3 rounded-2xl backdrop-blur-xs border text-left transition ${
                statusFilter === 'PENDING'
                  ? 'bg-amber-500/40 border-amber-300 ring-2 ring-amber-400'
                  : 'bg-amber-500/20 border-amber-400/40 hover:bg-amber-500/30'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-extrabold text-amber-300 block">⏳ À Activer</span>
                {pendingCount > 0 && (
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping"></span>
                )}
              </div>
              <span className="text-2xl font-black text-amber-300">{pendingCount}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Navigation Onglets Administrateur */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 p-1.5 bg-slate-100 dark:bg-slate-800 rounded-2xl">
        <button
          onClick={() => setAdminSection('USERS')}
          className={`py-3 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition ${
            adminSection === 'USERS'
              ? 'bg-[#0066FF] text-white shadow-md shadow-blue-500/20'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span className="truncate">Utilisateurs ({realUsers.length})</span>
        </button>

        <button
          onClick={() => setAdminSection('VIP_PROMO')}
          className={`py-3 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition ${
            adminSection === 'VIP_PROMO'
              ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-md'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Crown className="w-4 h-4 shrink-0 text-amber-300" />
          <span className="truncate">Abonnements VIP</span>
        </button>

        <button
          onClick={() => setAdminSection('ANALYTICS')}
          className={`py-3 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition ${
            adminSection === 'ANALYTICS'
              ? 'bg-[#0284C7] text-white shadow-md shadow-sky-500/20'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <BarChart3 className="w-4 h-4 shrink-0" />
          <span className="truncate">Statistiques</span>
        </button>

        <button
          onClick={() => setAdminSection('MONITORING')}
          className={`py-3 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition ${
            adminSection === 'MONITORING'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/20'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Activity className="w-4 h-4 shrink-0" />
          <span className="truncate">Surveillance</span>
        </button>

        <button
          onClick={() => setAdminSection('COUPONS')}
          className={`py-3 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition ${
            adminSection === 'COUPONS'
              ? 'bg-[#1D4ED8] text-white shadow-md shadow-blue-500/20'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Ticket className="w-4 h-4 shrink-0" />
          <span className="truncate">Coupons ({coupons.length})</span>
        </button>

        <button
          onClick={() => setAdminSection('PUSH')}
          className={`py-3 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition ${
            adminSection === 'PUSH'
              ? 'bg-gradient-to-r from-[#0B204A] to-[#1D4ED8] text-amber-300 border border-amber-400/50 shadow-md'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <BellRing className="w-4 h-4 shrink-0" />
          <span className="truncate">Notifications Push</span>
        </button>

        <button
          onClick={() => setAdminSection('TELEGRAM')}
          className={`py-3 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition ${
            adminSection === 'TELEGRAM'
              ? 'bg-[#0EA5E9] text-white shadow-md shadow-sky-500/20'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Send className="w-4 h-4 shrink-0" />
          <span className="truncate">Telegram</span>
        </button>

        <button
          onClick={() => setAdminSection('1XBET_ANDROID')}
          className={`py-3 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition ${
            adminSection === '1XBET_ANDROID'
              ? 'bg-[#0B204A] text-amber-300 border border-amber-400/40 shadow-md'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span className="truncate">1xBet Android</span>
        </button>

        <button
          onClick={() => setAdminSection('PARTNER')}
          className={`py-3 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition ${
            adminSection === 'PARTNER'
              ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-md'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Handshake className="w-4 h-4 shrink-0" />
          <span className="truncate">Partenaire ({partnerConfig.promoCode})</span>
        </button>

        <button
          onClick={() => setAdminSection('POISSON')}
          className={`py-3 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition ${
            adminSection === 'POISSON'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Sliders className="w-4 h-4 shrink-0" />
          <span className="truncate">Poisson v5</span>
        </button>

        <button
          onClick={() => setAdminSection('BACKTEST')}
          className={`py-3 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition ${
            adminSection === 'BACKTEST'
              ? 'bg-cyan-600 text-white shadow-md shadow-cyan-500/20'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <FlaskConical className="w-4 h-4 shrink-0" />
          <span className="truncate">Backtesting IA</span>
        </button>

        <button
          onClick={() => setAdminSection('DENJXGAME')}
          className={`py-3 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition ${
            adminSection === 'DENJXGAME'
              ? 'bg-[#0756C9] text-white shadow-md shadow-blue-500/20'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Gamepad2 className="w-4 h-4 shrink-0" />
          <span className="truncate">DENJXGAME</span>
        </button>

        <button
          onClick={() => setAdminSection('APP_UPDATES')}
          className={`py-3 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition ${
            adminSection === 'APP_UPDATES'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/20'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <RefreshCw className="w-4 h-4 shrink-0" />
          <span className="truncate">Mises à jour</span>
        </button>

        <button
          onClick={() => setAdminSection('AI_SUPPORT')}
          className={`py-3 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition ${
            adminSection === 'AI_SUPPORT'
              ? 'bg-sky-600 text-white shadow-md shadow-sky-500/20'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Bot className="w-4 h-4 shrink-0" />
          <span className="truncate">Assistance IA</span>
        </button>

        <button
          onClick={() => setAdminSection('REVIEWS')}
          className={`py-3 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition ${
            adminSection === 'REVIEWS'
              ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Star className="w-4 h-4 shrink-0" />
          <span className="truncate">Avis</span>
        </button>

        <button
          onClick={() => setAdminSection('INBOX')}
          className={`py-3 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition ${
            adminSection === 'INBOX'
              ? 'bg-[#0284C7] text-white shadow-md shadow-sky-500/20'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Mail className="w-4 h-4 shrink-0" />
          <span className="truncate">Messagerie</span>
        </button>

        <button
          onClick={() => setAdminSection('SECURITY')}
          className={`py-3 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition ${
            adminSection === 'SECURITY'
              ? 'bg-[#0044B4] text-white shadow-md shadow-blue-500/20'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span className="truncate">Sécurité</span>
        </button>
      </div>

      {adminSection === 'VIP_PROMO' ? (
        <AdminVipCampaignPanel authFetch={authFetch} onNotify={showToast} />
      ) : adminSection === 'ANALYTICS' ? (
        <AdminVisitorAnalyticsPanel authFetch={authFetch} />
      ) : adminSection === 'MONITORING' ? (
        <AdminMonitoringPanel authFetch={authFetch} />
      ) : adminSection === 'PUSH' ? (
        <AdminPushPanel users={realUsers} authFetch={authFetch} onNotify={showToast} />
      ) : adminSection === 'DENJXGAME' ? (
        <AdminDenjxGamePanel authFetch={authFetch} onNotify={showToast} />
      ) : adminSection === 'APP_UPDATES' ? (
        <AdminAppUpdatePanel authFetch={authFetch} onNotify={showToast} />
      ) : adminSection === 'AI_SUPPORT' ? (
        <AdminAiSupportPanel authFetch={authFetch} onNotify={showToast} />
      ) : adminSection === 'REVIEWS' ? (
        <AdminReviewsPanel authFetch={authFetch} onNotify={showToast} />
      ) : adminSection === 'INBOX' ? (
        <AdminInboxPanel users={realUsers} authFetch={authFetch} onNotify={showToast} />
      ) : adminSection === 'SECURITY' ? (
        <AdminSecurityPanel onNotify={showToast} />
      ) : adminSection === 'TELEGRAM' ? (
        <AdminTelegramPanel />
      ) : adminSection === '1XBET_ANDROID' ? (
        <OneXBetAndroidModule />
      ) : adminSection === 'BACKTEST' ? (
        <AdminBacktestPanel
          authFetch={authFetch}
          poissonConfig={poissonConfig}
          setPoissonConfig={setPoissonConfig}
          onSaveConfig={handleSavePoissonConfig}
          onResetConfig={handleResetPoissonConfig}
          isSavingConfig={isSavingPoisson}
          onNotify={showToast}
        />
      ) : adminSection === 'POISSON' ? (
        <div className="space-y-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-slate-900 dark:text-white">
                    Configuration Avancée Poisson v5 (Précision Penaltys)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Ajustez la pondération des tirs cadrés, des fautes et de la pression dans la surface pour affiner les prédictions de penaltys.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleResetPoissonConfig}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold flex items-center gap-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Réinitialiser</span>
              </button>
            </div>

            {/* Préréglages rapides */}
            <div className="space-y-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                Profils de calibration rapides
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setPoissonConfig({ shotsOnTargetWeight: 1.0, foulsWeight: 1.0, penaltySensitivity: 1.0, boxDominanceBoost: 0.7 })}
                  className="p-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-indigo-400 text-left transition"
                >
                  <span className="text-xs font-black text-slate-900 dark:text-white block">Standard Équilibré</span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">Tirs ×1.00 · Fautes ×1.00 · Neutre</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPoissonConfig({ shotsOnTargetWeight: 1.25, foulsWeight: 1.15, penaltySensitivity: 1.10, boxDominanceBoost: 0.85 })}
                  className="p-2.5 rounded-2xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/40 hover:border-indigo-500 text-left transition"
                >
                  <span className="text-xs font-black text-indigo-700 dark:text-indigo-300 block">Précision Penaltys Pro (Recommandé)</span>
                  <span className="text-[10px] text-indigo-600/80 dark:text-indigo-400">Tirs ×1.25 · Fautes ×1.15 · Sens. ×1.10</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPoissonConfig({ shotsOnTargetWeight: 1.65, foulsWeight: 1.55, penaltySensitivity: 1.35, boxDominanceBoost: 1.15 })}
                  className="p-2.5 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30 hover:border-amber-500 text-left transition"
                >
                  <span className="text-xs font-black text-amber-700 dark:text-amber-300 block">Derbys &amp; Haute Tension</span>
                  <span className="text-[10px] text-amber-600/80 dark:text-amber-400">Tirs ×1.65 · Fautes ×1.55 · Surface ×1.15</span>
                </button>
              </div>
            </div>

            <form onSubmit={handleSavePoissonConfig} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-black text-slate-800 dark:text-white">
                      Pondération Tirs Cadrés
                    </label>
                    <span className="font-mono text-xs font-black px-2 py-0.5 rounded-lg bg-indigo-600 text-white">
                      ×{poissonConfig.shotsOnTargetWeight.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="2.5"
                    step="0.05"
                    value={poissonConfig.shotsOnTargetWeight}
                    onChange={(e) => setPoissonConfig({ ...poissonConfig, shotsOnTargetWeight: Number(e.target.value) })}
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Amplifie l&apos;impact des tirs cadrés dans la zone dangereuse sur l&apos;intensité λ des penaltys (0.00 à 2.50).
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-black text-slate-800 dark:text-white">
                      Pondération Fautes
                    </label>
                    <span className="font-mono text-xs font-black px-2 py-0.5 rounded-lg bg-rose-600 text-white">
                      ×{poissonConfig.foulsWeight.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="2.5"
                    step="0.05"
                    value={poissonConfig.foulsWeight}
                    onChange={(e) => setPoissonConfig({ ...poissonConfig, foulsWeight: Number(e.target.value) })}
                    className="w-full accent-rose-600 cursor-pointer"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Renforce le poids de l&apos;agressivité défensive et des fautes commises aux abords de la surface (0.00 à 2.50).
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-black text-slate-800 dark:text-white">
                      Sensibilité Globale Penaltys
                    </label>
                    <span className="font-mono text-xs font-black px-2 py-0.5 rounded-lg bg-blue-600 text-white">
                      ×{poissonConfig.penaltySensitivity.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.5"
                    max="2.0"
                    step="0.05"
                    value={poissonConfig.penaltySensitivity}
                    onChange={(e) => setPoissonConfig({ ...poissonConfig, penaltySensitivity: Number(e.target.value) })}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Facteur multiplicateur global sur λ_penalty et la sélection du Conseil Penalty FIFA (0.50 à 2.00).
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-black text-slate-800 dark:text-white">
                      Pression Surface &amp; Domination xG
                    </label>
                    <span className="font-mono text-xs font-black px-2 py-0.5 rounded-lg bg-amber-600 text-white">
                      ×{poissonConfig.boxDominanceBoost.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1.5"
                    step="0.05"
                    value={poissonConfig.boxDominanceBoost}
                    onChange={(e) => setPoissonConfig({ ...poissonConfig, boxDominanceBoost: Number(e.target.value) })}
                    className="w-full accent-amber-600 cursor-pointer"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Mesure l&apos;écart d&apos;attaque |λ₁ - λ₂| provoquant des fautes tardives dans la surface (0.00 à 1.50).
                  </p>
                </div>
              </div>

              {/* Aperçu en direct sur match type Real Madrid vs Liverpool */}
              {(() => {
                const simPenalty = computePenaltyPrediction('Real Madrid', 'Liverpool', 1.95, 1.35, {
                  league: 'Ligue des Champions',
                  advancedConfig: poissonConfig,
                });
                return (
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-950 text-white border border-indigo-500/40 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-indigo-300">
                        <Crosshair className="w-4 h-4 text-emerald-400" />
                        <span>Simulation Directe · Real Madrid vs Liverpool</span>
                      </div>
                      <span className={`text-[11px] font-black px-2.5 py-0.5 rounded-full ${
                        simPenalty.penaltyYesProb >= 40
                          ? 'bg-emerald-500 text-slate-950'
                          : simPenalty.penaltyYesProb >= 28
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-700 text-slate-200'
                      }`}>
                        {simPenalty.recommendation} · {simPenalty.penaltyYesProb}%
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div className="p-2 rounded-xl bg-white/10">
                        <span className="text-[10px] text-slate-300 block">Probabilité Penalty (OUI)</span>
                        <span className="font-mono font-black text-base text-emerald-400">{simPenalty.penaltyYesProb}%</span>
                      </div>
                      <div className="p-2 rounded-xl bg-white/10">
                        <span className="text-[10px] text-slate-300 block">Espérance λ Penalty</span>
                        <span className="font-mono font-black text-base text-white">{simPenalty.lambdaPenalty.toFixed(2)}</span>
                      </div>
                      <div className="p-2 rounded-xl bg-white/10">
                        <span className="text-[10px] text-slate-300 block">Tirs cadrés projetés</span>
                        <span className="font-mono font-black text-sm text-indigo-200">{simPenalty.projectedShotsOnTargetT1} / {simPenalty.projectedShotsOnTargetT2}</span>
                      </div>
                      <div className="p-2 rounded-xl bg-white/10">
                        <span className="text-[10px] text-slate-300 block">Fautes projetées</span>
                        <span className="font-mono font-black text-sm text-rose-300">{simPenalty.projectedFoulsT1} / {simPenalty.projectedFoulsT2}</span>
                      </div>
                    </div>
                    <p className="text-[11px] text-indigo-200/90">{simPenalty.summary}</p>
                  </div>
                );
              })()}

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Appliqué sur les matchs Football Réel, FIFA Penalty et la fiche d&apos;analyse.
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAdminSection('BACKTEST')}
                    className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-cyan-600 hover:bg-cyan-700 text-white font-black text-xs sm:text-sm flex items-center gap-2 shadow-md shadow-cyan-500/20 transition"
                  >
                    <FlaskConical className="w-4 h-4" />
                    <span>Tester en Backtesting</span>
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingPoisson}
                    className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs sm:text-sm flex items-center gap-2 shadow-md shadow-indigo-500/20 transition disabled:opacity-60"
                  >
                    <Save className="w-4 h-4" />
                    <span>{isSavingPoisson ? 'Enregistrement...' : 'Enregistrer la calibration Poisson v5'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      ) : adminSection === 'PARTNER' ? (
        <div className="space-y-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-[#0066FF] dark:text-[#3B82F6] flex items-center justify-center shrink-0">
                  <Handshake className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-slate-900 dark:text-white">
                    Espace Partenaire Officiel (1XBET)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Toutes les informations affichées dans « Paramètres &gt; Partenaires officiels » sont modifiables ici.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={fetchPartnerConfig}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold flex items-center gap-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Actualiser</span>
              </button>
            </div>

            <form onSubmit={handleSavePartnerConfig} className="space-y-4 text-xs sm:text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                    ID utilisateur (conservé tel quel)
                  </label>
                  <input
                    type="text"
                    value={partnerConfig.partnerUserId}
                    onChange={(e) =>
                      setPartnerConfig({ ...partnerConfig, partnerUserId: e.target.value })
                    }
                    placeholder="..........."
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold text-slate-900 dark:text-white focus:outline-hidden focus:border-[#0066FF]"
                  />
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Par défaut : ........... (ne pas remplacer par un autre identifiant compte)
                  </span>
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                    Code partenaire 1XBET
                  </label>
                  <input
                    type="text"
                    required
                    value={partnerConfig.promoCode}
                    onChange={(e) =>
                      setPartnerConfig({ ...partnerConfig, promoCode: e.target.value.toUpperCase() })
                    }
                    placeholder="DENJXZ12"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl border border-blue-300 dark:border-blue-800 bg-slate-50 dark:bg-slate-800 font-mono font-black uppercase tracking-wider text-[#0066FF] dark:text-[#3B82F6] focus:outline-hidden focus:border-[#0066FF]"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                    Dépôt minimum indiqué
                  </label>
                  <input
                    type="text"
                    required
                    value={partnerConfig.minDeposit}
                    onChange={(e) =>
                      setPartnerConfig({ ...partnerConfig, minDeposit: e.target.value })
                    }
                    placeholder="1 $"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-slate-900 dark:text-white focus:outline-hidden focus:border-[#0066FF]"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                    Statut
                  </label>
                  <input
                    type="text"
                    required
                    value={partnerConfig.status}
                    onChange={(e) =>
                      setPartnerConfig({ ...partnerConfig, status: e.target.value })
                    }
                    placeholder="Actif"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-slate-900 dark:text-white focus:outline-hidden focus:border-[#0066FF]"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Lien d&apos;inscription 1XBET
                </label>
                <input
                  type="text"
                  required
                  value={partnerConfig.registrationUrl}
                  onChange={(e) =>
                    setPartnerConfig({ ...partnerConfig, registrationUrl: e.target.value })
                  }
                  placeholder="https://1xbet.com"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-[#0066FF]"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Conditions &amp; Instructions
                </label>
                <textarea
                  rows={3}
                  value={partnerConfig.conditions}
                  onChange={(e) =>
                    setPartnerConfig({ ...partnerConfig, conditions: e.target.value })
                  }
                  placeholder="Conditions d'inscription et dépôt minimum..."
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-[#0066FF]"
                />
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Synchronisé en direct dans la section Paramètres (Android &amp; ordinateur).
                </span>
                <button
                  type="submit"
                  disabled={isSavingPartner}
                  className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#0066FF] hover:bg-[#0052CC] text-white font-black text-xs sm:text-sm flex items-center gap-2 shadow-md shadow-blue-500/20 transition disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSavingPartner ? 'Enregistrement...' : 'Enregistrer les paramètres partenaire'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : adminSection === 'COUPONS' ? (
        <div className="space-y-4 animate-in fade-in">
          {/* Bannière explicative 1xBet */}
          <div className="bg-gradient-to-br from-[#040E24] via-[#0B204A] to-[#020817] p-5 rounded-3xl border border-sky-400/40 text-white space-y-3 shadow-md">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400 animate-ping"></span>
                <h3 className="font-black text-sm uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-300" />
                  <span>Enregistrement des Vrais Codes de Réservation 1xBet</span>
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowAddCouponModal(true)}
                  className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] text-white font-black text-xs flex items-center gap-1.5 shadow-sm transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ Nouveau Vrai Coupon</span>
                </button>
                <button
                  onClick={fetchCoupons}
                  disabled={isLoadingCoupons}
                  className="p-2 rounded-xl bg-[#081736] hover:bg-[#0B204A] text-sky-200 text-xs border border-blue-800/60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingCoupons ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            <p className="text-xs text-sky-100/90 leading-relaxed">
              Pour que les utilisateurs puissent <strong>télécharger le coupon</strong> sans erreur dans leur application 1xBet, les codes doivent être de véritables codes générés sur 1xBet (comme le code <strong>UD3UL</strong>).
              Vous pouvez ici modifier en 1 clic les codes existants ou en ajouter de nouveaux.
            </p>

            <div className="bg-[#020817]/70 rounded-2xl p-3 border border-blue-800/60 text-[11px] text-sky-100/85 space-y-1">
              <span className="font-bold text-amber-300 block">💡 Procédure pour obtenir un code 1xBet réel :</span>
              <p>1. Ouvrez l'application 1xBet sur votre téléphone et sélectionnez les paris.</p>
              <p>2. Dans le panier de pari, cliquez sur « Sauvegarder » pour obtenir le code à 5 caractères (ex: <strong>UD3UL</strong>).</p>
              <p>3. Renseignez ce code ci-dessous : tous les utilisateurs de l'IA pourront alors le charger instantanément !</p>
            </div>
          </div>

          {/* Liste des coupons enregistrés */}
          <div className="space-y-3">
            {coupons.map((c) => {
              const isEditing = editingCouponId === c.id;

              return (
                <div
                  key={c.id}
                  className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 transition"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-black uppercase">
                          {c.categoryKey || c.marketCategory || '1xBet'}
                        </span>
                        {c.isRealVerifiedOneXBet && (
                          <span className="px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-[10px] font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                            <span>Vérifié 1xBet</span>
                          </span>
                        )}
                      </div>
                      <h4 className="text-base font-black text-slate-900 dark:text-white mt-1">
                        {c.title}
                      </h4>
                      {c.tagline && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {c.tagline}
                        </p>
                      )}
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">
                        Cote Totale
                      </span>
                      <span className="text-xl font-black font-mono text-[#0066FF]">
                        {Number(c.totalOdds).toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* Zone d'affichage et modification des codes 1xBet & PariPesa */}
                  <div className="flex flex-col gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                        {/* 1xBet */}
                        <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20">
                          <span className="text-[10px] uppercase font-black text-blue-600 dark:text-blue-400 block">
                            Code 1xBet :
                          </span>
                          <span className="font-mono text-xl font-black text-blue-600 dark:text-blue-300 tracking-wider">
                            {c.bookingCode1xBet || c.bookingCode}
                          </span>
                        </div>

                        {/* PariPesa */}
                        <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                          <span className="text-[10px] uppercase font-black text-emerald-600 dark:text-emerald-400 block">
                            Code PariPesa :
                          </span>
                          <span className="font-mono text-xl font-black text-emerald-600 dark:text-emerald-300 tracking-wider">
                            {c.bookingCodePariPesa || c.bookingCode}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-center">
                        {!isEditing ? (
                          <button
                            onClick={() => {
                              setEditingCouponId(c.id);
                              setEditingCodeVal(c.bookingCode1xBet || c.bookingCode || '');
                              setEditingCodePariPesaVal(c.bookingCodePariPesa || c.bookingCode || '');
                            }}
                            className="px-3.5 py-2 rounded-xl bg-blue-50 dark:bg-blue-950 hover:bg-blue-100 text-[#0066FF] dark:text-blue-300 text-xs font-bold border border-blue-200 dark:border-blue-800 flex items-center gap-1.5 transition"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Modifier les Codes</span>
                          </button>
                        ) : null}

                        <button
                          onClick={() => handleDeleteCoupon(c.id)}
                          className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                          title="Supprimer ce coupon"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold text-blue-500 uppercase">1xBet:</span>
                          <input
                            type="text"
                            value={editingCodeVal}
                            onChange={(e) => setEditingCodeVal(e.target.value.toUpperCase())}
                            placeholder="Ex: UD3UL"
                            className="w-24 px-2 py-1 rounded-lg border border-blue-400 font-mono font-black text-xs uppercase bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                            maxLength={10}
                          />
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold text-emerald-500 uppercase">PariPesa:</span>
                          <input
                            type="text"
                            value={editingCodePariPesaVal}
                            onChange={(e) => setEditingCodePariPesaVal(e.target.value.toUpperCase())}
                            placeholder="Ex: PP24X"
                            className="w-24 px-2 py-1 rounded-lg border border-emerald-400 font-mono font-black text-xs uppercase bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                            maxLength={10}
                          />
                        </div>

                        <button
                          onClick={() => handleUpdateCouponCode(c.id)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1 shadow-sm"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Enregistrer</span>
                        </button>
                        <button
                          onClick={() => setEditingCouponId(null)}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold"
                        >
                          Annuler
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Sélections du coupon */}
                  {c.items && c.items.length > 0 && (
                    <div className="space-y-1 pt-1">
                      <span className="text-[10px] uppercase font-bold text-slate-400">
                        Sélections incluses ({c.items.length}) :
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        {c.items.map((it: any) => (
                          <div
                            key={it.id}
                            className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 flex items-center justify-between"
                          >
                            <div>
                              <div className="font-bold text-slate-900 dark:text-white truncate">
                                {it.match?.team1} vs {it.match?.team2}
                              </div>
                              <div className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold">
                                {it.selectedBet}
                              </div>
                            </div>
                            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 ml-2">
                              {Number(it.odd).toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Modal d'Ajout d'un Nouveau Vrai Coupon */}
          {showAddCouponModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
              <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <Ticket className="w-5 h-5 text-emerald-500" />
                    <span>Publier un Vrai Code Coupon 1xBet</span>
                  </h3>
                  <button
                    onClick={() => setShowAddCouponModal(false)}
                    className="p-1 rounded-full text-slate-400 hover:text-slate-600"
                  >
                    <XCircle className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleCreateCoupon} className="space-y-3 text-xs">
                  <div>
                    <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                      Code de réservation 1xBet officiel (ex: UD3UL) *
                    </label>
                    <input
                      type="text"
                      required
                      value={newCouponData.bookingCode}
                      onChange={(e) => setNewCouponData({ ...newCouponData, bookingCode: e.target.value.toUpperCase() })}
                      placeholder="Ex: UD3UL"
                      className="w-full px-3 py-2 rounded-xl border border-blue-500/60 font-mono font-black text-base uppercase bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                      maxLength={10}
                    />
                    <span className="text-[10px] text-slate-500 mt-0.5 block">
                      Code à 5 caractères obtenu dans l'application 1xBet.
                    </span>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                      Code de réservation PariPesa officiel (ex: PP24X)
                    </label>
                    <input
                      type="text"
                      value={newCouponData.bookingCodePariPesa}
                      onChange={(e) => setNewCouponData({ ...newCouponData, bookingCodePariPesa: e.target.value.toUpperCase() })}
                      placeholder="Ex: PP24X"
                      className="w-full px-3 py-2 rounded-xl border border-emerald-500/60 font-mono font-black text-base uppercase bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                      maxLength={10}
                    />
                    <span className="text-[10px] text-slate-500 mt-0.5 block">
                      Code à 5 caractères obtenu dans l'application PariPesa.
                    </span>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                      Titre du coupon *
                    </label>
                    <input
                      type="text"
                      required
                      value={newCouponData.title}
                      onChange={(e) => setNewCouponData({ ...newCouponData, title: e.target.value })}
                      placeholder="Ex: Ticket Simple Al Hazem vs Al Feiha"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        Cote Totale *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={newCouponData.totalOdds}
                        onChange={(e) => setNewCouponData({ ...newCouponData, totalOdds: parseFloat(e.target.value) || 1.50 })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        Catégorie
                      </label>
                      <select
                        value={newCouponData.categoryKey}
                        onChange={(e) => setNewCouponData({ ...newCouponData, categoryKey: e.target.value as any })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                      >
                        <option value="SAFE">Safe (Sécurisé)</option>
                        <option value="EQUILIBRE">Combiné Équilibré</option>
                        <option value="GOALS">Spécial Buts</option>
                        <option value="BTTS">Deux Équipes Marquent</option>
                        <option value="JACKPOT">Jackpot Cote Élevée</option>
                        <option value="FIFA">FIFA E-Sports</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        Équipe 1
                      </label>
                      <input
                        type="text"
                        value={newCouponData.team1}
                        onChange={(e) => setNewCouponData({ ...newCouponData, team1: e.target.value })}
                        placeholder="Ex: Al Hazem Rass"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        Équipe 2
                      </label>
                      <input
                        type="text"
                        value={newCouponData.team2}
                        onChange={(e) => setNewCouponData({ ...newCouponData, team2: e.target.value })}
                        placeholder="Ex: Al Feiha"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                      Pari Recommandé (Sélection 1xBet)
                    </label>
                    <input
                      type="text"
                      value={newCouponData.selectedBet}
                      onChange={(e) => setNewCouponData({ ...newCouponData, selectedBet: e.target.value })}
                      placeholder="Ex: Temps réglementaire, Double chance: 12"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                  </div>

                  <div className="pt-2 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddCouponModal(false)}
                      className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black shadow-md flex items-center gap-1.5"
                    >
                      <Check className="w-4 h-4" />
                      <span>Publier sur l'Appli</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Clé API Sportive Football Réel Connectée */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-sm border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-lg">⚽</span>
            <div>
              <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                Clé API Football Officielle Connectée
              </h3>
              <p className="text-[11px] text-slate-500">
                Fournisseur : Football-Data.org (Accès à tous les championnats)
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            ACTIVE & VÉRIFIÉE
          </span>
        </div>

        <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 text-xs font-mono flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-slate-500 font-bold">Clé Football :</span>
            <span className="text-blue-600 dark:text-blue-400 font-bold tracking-wider">c7b5••••••••••••••••••••••••••••c370</span>
          </div>
          <span className="text-[11px] font-sans font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
            Client : Ye Amadou (DENJXZ12 BET)
          </span>
        </div>

        <p className="text-[11px] text-slate-500 leading-relaxed">
          Cette clé active débloque l'accès en temps réel à l'intégralité des matchs et scores officiels : Ligue des Champions, Premier League, La Liga, Ligue 1, Serie A, Bundesliga, Championship, Eredivisie, Primeira Liga et Série A Brasil.
        </p>
      </div>

      {/* Barre de Recherche et Filtres Doubles (Connexion + Statut) */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 shadow-sm border border-slate-200 dark:border-slate-800 space-y-3.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Rechercher par nom, email, identifiant (ID) ou numéro WhatsApp..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 outline-hidden focus:border-blue-500"
          />
        </div>

        {/* Ligne 1 : Filtre Statut de Connexion (En Ligne vs Déconnecté) */}
        <div className="space-y-1.5">
          <div className="text-[10px] uppercase font-black tracking-wider text-slate-400">
            Statut de présence en direct :
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs font-bold scrollbar-none">
            <button
              onClick={() => setOnlineFilter('ALL')}
              className={`px-3.5 py-1.5 rounded-xl transition shrink-0 ${
                onlineFilter === 'ALL'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              Tous ({realUsers.length})
            </button>

            <button
              onClick={() => setOnlineFilter('ONLINE')}
              className={`px-3.5 py-1.5 rounded-xl transition shrink-0 flex items-center gap-1.5 ${
                onlineFilter === 'ONLINE'
                  ? 'bg-emerald-500 text-slate-950 font-black shadow-sm'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900 hover:bg-emerald-100'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span>🟢 En ligne ({onlineCount})</span>
            </button>

            <button
              onClick={() => setOnlineFilter('OFFLINE')}
              className={`px-3.5 py-1.5 rounded-xl transition shrink-0 flex items-center gap-1.5 ${
                onlineFilter === 'OFFLINE'
                  ? 'bg-slate-700 text-white font-black shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-slate-200'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-slate-400"></span>
              <span>⚪ Déconnectés ({offlineCount})</span>
            </button>
          </div>
        </div>

        {/* Ligne 2 : Filtre Statut d'Approbation & Abonnement VIP */}
        <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="text-[10px] uppercase font-black tracking-wider text-slate-400">
            Statut du compte &amp; Abonnement VIP :
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs font-bold scrollbar-none">
            <button
              onClick={() => { setStatusFilter('ALL'); setVipFilter('ALL'); }}
              className={`px-3 py-1.5 rounded-xl transition shrink-0 ${
                statusFilter === 'ALL' && vipFilter === 'ALL'
                  ? 'bg-[#0066FF] text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              Tous ({realUsers.length})
            </button>

            <button
              onClick={() => setVipFilter(vipFilter === 'VIP' ? 'ALL' : 'VIP')}
              className={`px-3 py-1.5 rounded-xl transition shrink-0 flex items-center gap-1.5 ${
                vipFilter === 'VIP'
                  ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900 hover:bg-amber-100'
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              <span>VIP Actifs ({vipCount})</span>
            </button>

            <button
              onClick={() => setVipFilter(vipFilter === 'NON_VIP' ? 'ALL' : 'NON_VIP')}
              className={`px-3 py-1.5 rounded-xl transition shrink-0 flex items-center gap-1.5 ${
                vipFilter === 'NON_VIP'
                  ? 'bg-slate-700 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Non VIP ({realUsers.length - vipCount})</span>
            </button>

            <button
              onClick={() => setStatusFilter(statusFilter === 'PENDING' ? 'ALL' : 'PENDING')}
              className={`px-3 py-1.5 rounded-xl transition shrink-0 flex items-center gap-1.5 ${
                statusFilter === 'PENDING'
                  ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900 hover:bg-amber-100'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>À Activer ({pendingCount})</span>
            </button>

            <button
              onClick={() => setStatusFilter(statusFilter === 'ACTIVE' ? 'ALL' : 'ACTIVE')}
              className={`px-3 py-1.5 rounded-xl transition shrink-0 flex items-center gap-1.5 ${
                statusFilter === 'ACTIVE'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900 hover:bg-emerald-100'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Actifs ({activeCount})</span>
            </button>

            <button
              onClick={() => setStatusFilter(statusFilter === 'SUSPENDED' ? 'ALL' : 'SUSPENDED')}
              className={`px-3 py-1.5 rounded-xl transition shrink-0 flex items-center gap-1.5 ${
                statusFilter === 'SUSPENDED'
                  ? 'bg-red-600 text-white shadow-sm'
                  : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900 hover:bg-red-100'
              }`}
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Désactivés ({suspendedCount})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Liste des Utilisateurs */}
      {isLoading ? (
        <div className="py-16 text-center space-y-3 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
          <div className="w-8 h-8 border-3 border-[#0066FF] border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-xs text-slate-500 font-semibold">Chargement des utilisateurs inscrits...</p>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="py-16 text-center space-y-3 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8">
          <Users className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
            Aucun utilisateur trouvé pour ce filtre
          </p>
          <p className="text-xs text-slate-400">
            Dès qu'une personne s'inscrit sur l'application, son nom reste enregistré définitivement et s'affiche ici, qu'elle soit connectée ou déconnectée.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredUsers.map((u) => {
            const isUserAdmin = String(u.role || '').toUpperCase() === 'OWNER';
            const rawPhone = u.phoneOrWhatsApp || (u as any).phone || '';
            const cleanPhone = rawPhone.replace(/[^0-9]/g, '');
            const whatsAppUrl = cleanPhone
              ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                  `Bonjour ${u.name}, votre compte sur DENJXZ12 BET a bien été activé par l'administrateur ! Vous pouvez maintenant vous connecter et profiter des analyses.`
                )}`
              : null;

            const isOnline = u.isOnline === true;
            const uVipStatus = evaluateVipAccess(u);
            const dateInputVal = vipDateInputs[u.id] ?? toDateInputValue(u.vipExpiresAt);

            return (
              <div
                key={u.id}
                className={`bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-sm border transition-all ${
                  isOnline
                    ? 'border-emerald-500/60 shadow-[0_0_15px_rgba(16,185,129,0.08)]'
                    : u.status === 'PENDING'
                    ? 'border-amber-400/80 bg-amber-50/20 dark:bg-amber-950/10 shadow-amber-500/5'
                    : u.status === 'SUSPENDED'
                    ? 'border-red-300/60 opacity-85'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                {/* Ligne Profil, ID & Statuts */}
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center font-black text-sm shrink-0 shadow-sm relative ${
                        isUserAdmin
                          ? 'bg-amber-400 text-slate-950'
                          : isOnline
                          ? 'bg-emerald-500 text-slate-950'
                          : u.status === 'PENDING'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          : 'bg-blue-100 text-[#0066FF] dark:bg-blue-950 dark:text-blue-300'
                      }`}
                    >
                      {u.name ? u.name.substring(0, 1).toUpperCase() : 'U'}
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-slate-900 ${
                          isOnline ? 'bg-emerald-500 shadow-[0_0_6px_#10B981]' : 'bg-slate-400'
                        }`}
                      />
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                          {u.name || 'Utilisateur'}
                        </span>
                        <span className="font-mono text-[10px] text-blue-500 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-md border border-blue-200 dark:border-blue-900 font-bold">
                          #{u.id}
                        </span>
                        {isUserAdmin && (
                          <span className="bg-amber-400 text-slate-950 font-black text-[9px] uppercase px-2 py-0.5 rounded-full flex items-center gap-1">
                            <Crown className="w-2.5 h-2.5 fill-slate-950" />
                            VOUS (ADMIN)
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-1">
                        <span className="flex items-center gap-1 font-mono">
                          <Mail className="w-3 h-3 text-slate-400" />
                          {u.email}
                        </span>

                        {rawPhone && (
                          <span className="flex items-center gap-1 font-mono font-bold text-slate-700 dark:text-slate-300">
                            <Phone className="w-3 h-3 text-emerald-500" />
                            {rawPhone}
                          </span>
                        )}

                        <span className="text-[11px] text-slate-400 flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          Inscrit le {new Date(u.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                        </span>

                        <span className="text-[11px] text-slate-400 flex items-center gap-1 font-mono">
                          <Clock className="w-3 h-3 text-blue-400" />
                          Dernière connexion : {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'Jamais'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Badges Statut Présence, VIP & Compte */}
                  <div className="flex flex-wrap items-center gap-2">
                    {isOnline ? (
                      <span className="px-3 py-1.5 rounded-xl text-xs font-black bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center gap-1.5 shadow-[0_0_12px_rgba(16,185,129,0.3)]">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
                        <span>🟢 EN LIGNE</span>
                      </span>
                    ) : (
                      <span className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-300 dark:border-slate-700 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-slate-400"></span>
                        <span>⚪ DÉCONNECTÉ</span>
                      </span>
                    )}

                    {/* Badge Abonnement VIP Unifié */}
                    <div
                      className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 border ${
                        uVipStatus.isVipActive
                          ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                          : uVipStatus.isExpired
                          ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {uVipStatus.isVipActive ? (
                        <>
                          <Crown className="w-3.5 h-3.5 text-amber-500" />
                          <span>
                            👑 VIP ACTIF
                            {uVipStatus.expiresAt ? ` · Exp. ${formatVipDate(uVipStatus.expiresAt)}` : ' (Illimité)'}
                          </span>
                        </>
                      ) : uVipStatus.isExpired ? (
                        <>
                          <Lock className="w-3.5 h-3.5 text-rose-500" />
                          <span>⏰ EXPIRÉ ({formatVipDate(uVipStatus.expiresAt)})</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5 text-slate-400" />
                          <span>🔒 NON VIP</span>
                        </>
                      )}
                    </div>

                    {/* Badge Statut d'Approbation */}
                    {u.status === 'PENDING' && (
                      <span className="bg-amber-500 text-slate-950 font-black text-xs px-3 py-1.5 rounded-xl flex items-center gap-1.5 shadow-sm animate-pulse">
                        <Clock className="w-3.5 h-3.5" />
                        <span>EN ATTENTE D'ACTIVATION</span>
                      </span>
                    )}

                    {u.status === 'ACTIVE' && (
                      <span className="bg-emerald-500 text-slate-950 font-black text-xs px-3 py-1.5 rounded-xl flex items-center gap-1.5 shadow-sm">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>ACTIF</span>
                      </span>
                    )}

                    {u.status === 'SUSPENDED' && (
                      <span className="bg-red-500 text-white font-black text-xs px-3 py-1.5 rounded-xl flex items-center gap-1.5 shadow-sm">
                        <XCircle className="w-3.5 h-3.5" />
                        <span>DÉSACTIVÉ / BLOQUÉ</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Forfait VIP actif/demandé */}
                {(u.vipPlan || u.planPurchased) && (
                  <div className="pt-2 text-xs text-slate-600 dark:text-slate-400 flex items-center gap-2">
                    <span className="font-bold text-slate-500">Abonnement :</span>
                    <span className="bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-extrabold px-2.5 py-0.5 rounded-lg border border-blue-200 dark:border-blue-900">
                      {u.vipPlan || u.planPurchased}
                    </span>
                  </div>
                )}

                {/* Boutons d'Action Principaux */}
                {!isUserAdmin && (
                  <div className="pt-4 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {u.status !== 'ACTIVE' ? (
                        <button
                          onClick={() => handleUpdateStatus(u.id, 'ACTIVE')}
                          className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition flex items-center gap-1.5 shadow-md shadow-emerald-500/20"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>✅ ACTIVER LE COMPTE MAINTENANT</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => handleUpdateStatus(u.id, 'SUSPENDED')}
                          className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-extrabold text-xs transition flex items-center gap-1.5 shadow-sm"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>🚫 DÉSACTIVER LE COMPTE</span>
                        </button>
                      )}

                      {whatsAppUrl && (
                        <a
                          href={whatsAppUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-2 rounded-xl bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-600 dark:text-emerald-400 font-extrabold text-xs transition flex items-center gap-1.5 border border-emerald-500/30"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Écrire sur WhatsApp</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}

                      <button
                        onClick={() => handleDeleteUser(u.id)}
                        className="p-2 rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition ml-auto"
                        title="Supprimer définitivement l'utilisateur"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Gestion Abonnement VIP Unifié (Football Réel + FIFA Virtuel) */}
                    <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                      <div className="text-[11px] font-extrabold uppercase text-slate-600 dark:text-slate-300 flex items-center justify-between gap-2 flex-wrap">
                        <span className="flex items-center gap-1.5">
                          <Crown className="w-3.5 h-3.5 text-amber-500" />
                          <span>Gestion Abonnement VIP (Football Réel 🔒 + FIFA Virtuel 🔒) :</span>
                        </span>
                        {uVipStatus.expiresAt && (
                          <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400">
                            Expiration : {formatVipDate(uVipStatus.expiresAt)}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          onClick={() => handleSetVipAccess(u.id, true, { durationDays: 7, vipPlan: 'VIP 7 JOURS (500 F)' })}
                          className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-amber-50 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 transition"
                        >
                          VIP 7j (500F)
                        </button>

                        <button
                          onClick={() => handleSetVipAccess(u.id, true, { durationDays: 15, vipPlan: 'VIP 15 JOURS (750 F)' })}
                          className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-amber-50 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 transition"
                        >
                          VIP 15j (750F)
                        </button>

                        <button
                          onClick={() => handleSetVipAccess(u.id, true, { durationDays: 30, vipPlan: 'VIP 30 JOURS (1 000 F)' })}
                          className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-amber-50 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 transition"
                        >
                          VIP 30j (1 000F)
                        </button>

                        <button
                          onClick={() => handleSetVipAccess(u.id, true, { durationDays: 90, vipPlan: 'VIP 3 MOIS (2 500 F)' })}
                          className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-amber-50 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 transition"
                        >
                          VIP 3m (2 500F)
                        </button>

                        <button
                          onClick={() => handleSetVipAccess(u.id, true, { durationDays: 180, vipPlan: 'VIP 6 MOIS (4 000 F)' })}
                          className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-amber-50 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 transition"
                        >
                          VIP 6m (4 000F)
                        </button>

                        <button
                          onClick={() => handleSetVipAccess(u.id, true, { durationDays: 365, vipPlan: 'VIP 12 MOIS (7 000 F)' })}
                          className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-amber-50 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 transition"
                        >
                          VIP 12m (7 000F)
                        </button>

                        <button
                          onClick={() => handleSetVipAccess(u.id, true, { durationDays: null, expiresAt: null, vipPlan: 'VIP Illimité Permanent' })}
                          className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-black transition flex items-center gap-1 shadow-sm"
                        >
                          <Crown className="w-3.5 h-3.5" />
                          <span>VIP Illimité</span>
                        </button>

                        {uVipStatus.isVipActive && (
                          <button
                            onClick={() => handleSetVipAccess(u.id, false)}
                            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black transition flex items-center gap-1 shadow-sm"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>Désactiver VIP</span>
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-700/70">
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Date d&apos;expiration personnalisée :</span>
                        </span>
                        <input
                          type="date"
                          value={dateInputVal}
                          onChange={(e) =>
                            setVipDateInputs((prev) => ({ ...prev, [u.id]: e.target.value }))
                          }
                          className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-white"
                        />
                        <button
                          onClick={() =>
                            handleSetVipAccess(u.id, true, {
                              expiresAt: dateInputVal || null,
                              vipPlan: dateInputVal ? `VIP jusqu'au ${dateInputVal}` : 'VIP Illimité',
                            })
                          }
                          className="px-3 py-1.5 rounded-xl bg-[#0066FF] hover:bg-blue-600 text-white text-xs font-black transition"
                        >
                          Appliquer date VIP
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  )}

  {/* Modal d'Ajout d'un Utilisateur Manuellement */}
  {showAddUserModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-emerald-500" />
                <span>Inscrire un Utilisateur Manuellement</span>
              </h3>
              <button
                onClick={() => setShowAddUserModal(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Nom complet de l'utilisateur *
                </label>
                <input
                  type="text"
                  required
                  value={newUserData.name}
                  onChange={(e) => setNewUserData({ ...newUserData, name: e.target.value })}
                  placeholder="Ex: Kouamé Jean"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Adresse e-mail *
                </label>
                <input
                  type="email"
                  required
                  value={newUserData.email}
                  onChange={(e) => setNewUserData({ ...newUserData, email: e.target.value })}
                  placeholder="Ex: kouame.jean@gmail.com"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Numéro WhatsApp / Téléphone
                </label>
                <input
                  type="tel"
                  value={newUserData.phone}
                  onChange={(e) => setNewUserData({ ...newUserData, phone: e.target.value })}
                  placeholder="Ex: +2250701020304"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Statut du Compte
                  </label>
                  <select
                    value={newUserData.initialStatus}
                    onChange={(e) => setNewUserData({ ...newUserData, initialStatus: e.target.value as UserStatus })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                  >
                    <option value="PENDING">⏳ En attente (À activer)</option>
                    <option value="ACTIVE">✅ Actif immédiatement</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Abonnement VIP (Football &amp; FIFA)
                  </label>
                  <select
                    value={newUserData.vipDuration}
                    onChange={(e) =>
                      setNewUserData({
                        ...newUserData,
                        vipDuration: e.target.value as 'none' | '7' | '15' | '30' | '90' | '180' | '365' | 'unlimited',
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                  >
                    <option value="none">🔒 Gratuit (Verrouillé)</option>
                    <option value="7">🥈 VIP 7 JOURS (500 FCFA)</option>
                    <option value="15">⭐ VIP 15 JOURS (750 FCFA)</option>
                    <option value="30">👑 VIP 30 JOURS (1 000 FCFA)</option>
                    <option value="90">💎 VIP 3 MOIS (2 500 FCFA)</option>
                    <option value="180">🔥 VIP 6 MOIS (4 000 FCFA)</option>
                    <option value="365">🏆 VIP 12 MOIS (7 000 FCFA)</option>
                    <option value="unlimited">👑 VIP Illimité Permanent</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddUserModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black shadow-md flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Enregistrer l'Utilisateur</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
