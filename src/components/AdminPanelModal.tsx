import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { UserAccount, UserStatus, PartnerConfig } from '../types';
import { evaluateVipAccess, formatVipDate, toDateInputValue } from '../utils/vipAccess';
import {
  X,
  ShieldCheck,
  Users,
  CheckCircle2,
  XCircle,
  MessageCircle,
  Trash2,
  RefreshCw,
  Search,
  Crown,
  Handshake,
  Save,
  Lock,
  Calendar
} from 'lucide-react';

const DEFAULT_PARTNER_CONFIG: PartnerConfig = {
  partnerUserId: '...........',
  promoCode: 'DENJXZ12',
  minDeposit: '1 $',
  status: 'Actif',
  registrationUrl: 'https://1xbet.com',
  conditions:
    'Inscrivez-vous sur 1XBET avec le code partenaire DENJXZ12 et effectuez un dépôt minimum de 1 $ pour bénéficier des avantages partenaires.',
};

export const AdminPanelModal: React.FC = () => {
  const { isAdminModalOpen, closeAdminModal, user: currentUser, authFetch } = useAuth();
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<'ALL' | UserStatus>('ALL');
  const [onlineFilter, setOnlineFilter] = useState<'ALL' | 'ONLINE' | 'OFFLINE'>('ALL');
  const [vipFilter, setVipFilter] = useState<'ALL' | 'VIP' | 'NON_VIP'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);
  const [modalTab, setModalTab] = useState<'USERS' | 'PARTNER'>('USERS');
  const [partnerConfig, setPartnerConfig] = useState<PartnerConfig>(DEFAULT_PARTNER_CONFIG);
  const [isSavingPartner, setIsSavingPartner] = useState<boolean>(false);
  const [vipDateInputs, setVipDateInputs] = useState<Record<string, string>>({});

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

  useEffect(() => {
    if (isAdminModalOpen) {
      fetchUsers();
      fetchPartnerConfig();
      // Actualisation automatique en direct toutes les 8 secondes
      const interval = setInterval(fetchUsers, 8000);
      return () => clearInterval(interval);
    }
  }, [isAdminModalOpen]);

  if (!isAdminModalOpen) return null;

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
        showToast('✅ Paramètres partenaire officiel enregistrés !');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSavingPartner(false);
    }
  };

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
            ? '✅ Compte activé avec succès !'
            : '🚫 Compte désactivé.'
        );
        await fetchUsers();
      }
    } catch (e) {
      console.error(e);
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
    }
  };

  const handlePurgeTestAccounts = async () => {
    try {
      const res = await authFetch('/api/admin/users-test-purge', { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        showToast(`🗑️ ${data.deletedCount} comptes nettoyés.`);
        await fetchUsers();
      }
    } catch (e) {
      console.error(e);
      showToast('Erreur lors du nettoyage.');
    }
  };

  const showToast = (msg: string) => {
    setActionSuccessMessage(msg);
    setTimeout(() => setActionSuccessMessage(null), 3000);
  };

  // Afficher absolument TOUS les utilisateurs inscrits sans aucun filtrage restrictif
  const realUsers = users;

  const onlineCount = realUsers.filter((u) => u.isOnline === true).length;
  const offlineCount = realUsers.filter((u) => !u.isOnline).length;
  const pendingCount = realUsers.filter((u) => u.status === 'PENDING').length;
  const vipCount = realUsers.filter((u) => evaluateVipAccess(u).isVipActive).length;

  // Filtrage
  const filteredUsers = realUsers.filter((u) => {
    if (onlineFilter === 'ONLINE' && !u.isOnline) return false;
    if (onlineFilter === 'OFFLINE' && u.isOnline) return false;
    if (statusFilter !== 'ALL' && u.status !== statusFilter) return false;
    const uVip = evaluateVipAccess(u).isVipActive;
    if (vipFilter === 'VIP' && !uVip) return false;
    if (vipFilter === 'NON_VIP' && uVip) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        (u.name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.id || '').toLowerCase().includes(q) ||
        (u.phoneOrWhatsApp && u.phoneOrWhatsApp.includes(q))
      );
    }
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 max-w-4xl w-full shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-600/30">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-black text-lg text-slate-900 dark:text-white">
                  Console d'Administration DENJXZ12
                </h3>
                <span className="bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[10px] font-black uppercase px-2 py-0.5 rounded-full">
                  Admin Principal
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Gérez les approbations, activez/désactivez les accès VIP (Football &amp; FIFA) et les dates d&apos;expiration.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePurgeTestAccounts}
              className="px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900 text-xs font-bold hover:bg-rose-100 transition flex items-center gap-1"
              title="Supprimer définitivement les comptes de test"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Nettoyer</span>
            </button>
            <button
              onClick={fetchUsers}
              disabled={isLoading}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 transition"
              title="Rafraîchir"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={closeAdminModal}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {actionSuccessMessage && (
          <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-2 animate-in fade-in duration-150 shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{actionSuccessMessage}</span>
          </div>
        )}

        {/* Onglets Console Modal : Utilisateurs vs Partenaire Officiel */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl shrink-0">
          <button
            type="button"
            onClick={() => setModalTab('USERS')}
            className={`py-2 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition ${
              modalTab === 'USERS'
                ? 'bg-[#0066FF] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Utilisateurs ({realUsers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setModalTab('PARTNER')}
            className={`py-2 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition ${
              modalTab === 'PARTNER'
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Handshake className="w-3.5 h-3.5" />
            <span>Partenaire 1XBET ({partnerConfig.promoCode})</span>
          </button>
        </div>

        {modalTab === 'PARTNER' ? (
          <form onSubmit={handleSavePartnerConfig} className="space-y-3 overflow-y-auto flex-1 pr-1 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  ID utilisateur
                </label>
                <input
                  type="text"
                  value={partnerConfig.partnerUserId}
                  onChange={(e) => setPartnerConfig({ ...partnerConfig, partnerUserId: e.target.value })}
                  placeholder="..........."
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Code partenaire 1XBET
                </label>
                <input
                  type="text"
                  required
                  value={partnerConfig.promoCode}
                  onChange={(e) => setPartnerConfig({ ...partnerConfig, promoCode: e.target.value.toUpperCase() })}
                  placeholder="DENJXZ12"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-blue-300 dark:border-blue-800 bg-slate-50 dark:bg-slate-800 font-mono font-black uppercase text-[#0066FF] dark:text-[#3B82F6]"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Dépôt minimum indiqué
                </label>
                <input
                  type="text"
                  required
                  value={partnerConfig.minDeposit}
                  onChange={(e) => setPartnerConfig({ ...partnerConfig, minDeposit: e.target.value })}
                  placeholder="1 $"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Statut
                </label>
                <input
                  type="text"
                  required
                  value={partnerConfig.status}
                  onChange={(e) => setPartnerConfig({ ...partnerConfig, status: e.target.value })}
                  placeholder="Actif"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Lien d&apos;inscription 1XBET
              </label>
              <input
                type="text"
                required
                value={partnerConfig.registrationUrl}
                onChange={(e) => setPartnerConfig({ ...partnerConfig, registrationUrl: e.target.value })}
                placeholder="https://1xbet.com"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Conditions &amp; Instructions
              </label>
              <textarea
                rows={3}
                value={partnerConfig.conditions}
                onChange={(e) => setPartnerConfig({ ...partnerConfig, conditions: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isSavingPartner}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] text-white font-black text-xs flex items-center gap-2 shadow-sm disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{isSavingPartner ? 'Enregistrement...' : 'Enregistrer Partenaire'}</span>
              </button>
            </div>
          </form>
        ) : (
          <>
        {/* Stats Bar avec Distinction VIP / Présence */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 shrink-0">
          <div
            onClick={() => { setStatusFilter('ALL'); setOnlineFilter('ALL'); setVipFilter('ALL'); }}
            className={`p-2.5 rounded-2xl border cursor-pointer transition ${
              statusFilter === 'ALL' && onlineFilter === 'ALL' && vipFilter === 'ALL'
                ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-400'
                : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
            }`}
          >
            <span className="text-[10px] text-slate-400 font-bold uppercase block">
              Total Inscrits
            </span>
            <span className="text-lg font-black text-slate-900 dark:text-white font-mono">
              {realUsers.length}
            </span>
          </div>

          <div
            onClick={() => setVipFilter(vipFilter === 'VIP' ? 'ALL' : 'VIP')}
            className={`p-2.5 rounded-2xl border cursor-pointer transition ${
              vipFilter === 'VIP'
                ? 'bg-amber-100 dark:bg-amber-950 border-amber-400 ring-2 ring-amber-400'
                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/40'
            }`}
          >
            <span className="text-[10px] text-amber-700 dark:text-amber-300 font-bold uppercase block">
              👑 Membres VIP
            </span>
            <span className="text-lg font-black text-amber-600 dark:text-amber-400 font-mono">
              {vipCount}
            </span>
          </div>

          <div
            onClick={() => setOnlineFilter(onlineFilter === 'ONLINE' ? 'ALL' : 'ONLINE')}
            className={`p-2.5 rounded-2xl border cursor-pointer transition ${
              onlineFilter === 'ONLINE'
                ? 'bg-emerald-100 dark:bg-emerald-950 border-emerald-400 ring-2 ring-emerald-400'
                : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/40'
            }`}
          >
            <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold uppercase block">
              🟢 En ligne
            </span>
            <span className="text-lg font-black text-emerald-600 dark:text-emerald-400 font-mono">
              {onlineCount}
            </span>
          </div>

          <div
            onClick={() => setOnlineFilter(onlineFilter === 'OFFLINE' ? 'ALL' : 'OFFLINE')}
            className={`p-2.5 rounded-2xl border cursor-pointer transition ${
              onlineFilter === 'OFFLINE'
                ? 'bg-slate-200 dark:bg-slate-700 border-slate-400'
                : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
            }`}
          >
            <span className="text-[10px] text-slate-500 font-bold uppercase block">
              ⚪ Déconnectés
            </span>
            <span className="text-lg font-black text-slate-700 dark:text-slate-300 font-mono">
              {offlineCount}
            </span>
          </div>

          <div
            onClick={() => setStatusFilter(statusFilter === 'PENDING' ? 'ALL' : 'PENDING')}
            className={`p-2.5 rounded-2xl border cursor-pointer transition ${
              statusFilter === 'PENDING'
                ? 'bg-amber-100 dark:bg-amber-950 border-amber-400'
                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/40'
            }`}
          >
            <span className="text-[10px] text-amber-700 dark:text-amber-400 font-bold uppercase block">
              ⏳ À Activer
            </span>
            <span className="text-lg font-black text-amber-600 dark:text-amber-400 font-mono">
              {pendingCount}
            </span>
          </div>
        </div>

        {/* Filtres de Présence & VIP & Recherche */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold gap-1">
            <button
              onClick={() => { setOnlineFilter('ALL'); setStatusFilter('ALL'); setVipFilter('ALL'); }}
              className={`px-2.5 py-1 rounded-lg transition ${
                onlineFilter === 'ALL' && statusFilter === 'ALL' && vipFilter === 'ALL'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              Tous ({realUsers.length})
            </button>
            <button
              onClick={() => setVipFilter(vipFilter === 'VIP' ? 'ALL' : 'VIP')}
              className={`px-2.5 py-1 rounded-lg transition ${
                vipFilter === 'VIP'
                  ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              👑 VIP ({vipCount})
            </button>
            <button
              onClick={() => setVipFilter(vipFilter === 'NON_VIP' ? 'ALL' : 'NON_VIP')}
              className={`px-2.5 py-1 rounded-lg transition ${
                vipFilter === 'NON_VIP'
                  ? 'bg-slate-700 text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              🔒 Non VIP ({realUsers.length - vipCount})
            </button>
            <button
              onClick={() => setOnlineFilter(onlineFilter === 'ONLINE' ? 'ALL' : 'ONLINE')}
              className={`px-2.5 py-1 rounded-lg transition ${
                onlineFilter === 'ONLINE'
                  ? 'bg-emerald-500 text-slate-950 font-black shadow-xs'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              🟢 En ligne ({onlineCount})
            </button>
            <button
              onClick={() => setStatusFilter(statusFilter === 'PENDING' ? 'ALL' : 'PENDING')}
              className={`px-2.5 py-1 rounded-lg transition ${
                statusFilter === 'PENDING'
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'text-amber-600'
              }`}
            >
              ⏳ En attente ({pendingCount})
            </button>
          </div>

          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher nom, email, ID ou tél..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white outline-hidden"
            />
          </div>
        </div>

        {/* Liste des utilisateurs */}
        <div className="space-y-3 overflow-y-auto flex-1 pr-1">
          {isLoading && users.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Chargement des utilisateurs...
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Aucun utilisateur trouvé avec ce filtre.
            </div>
          ) : (
            filteredUsers.map((u) => {
              const isCurrentUser = currentUser?.id === u.id;
              const isPending = u.status === 'PENDING';
              const isActive = u.status === 'ACTIVE';
              const isSuspended = u.status === 'SUSPENDED';
              const isOnline = u.isOnline === true;
              const uVipStatus = evaluateVipAccess(u);
              const dateInputVal = vipDateInputs[u.id] ?? toDateInputValue(u.vipExpiresAt);

              return (
                <div
                  key={u.id}
                  className={`p-4 rounded-2xl border transition space-y-3 ${
                    isOnline
                      ? 'border-emerald-500/60 shadow-[0_0_12px_rgba(16,185,129,0.08)] bg-white dark:bg-slate-800/50'
                      : isPending
                      ? 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800/80'
                      : isActive
                      ? 'bg-white dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                      : 'bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/60'
                  }`}
                >
                  {/* Top user row */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center font-black text-xs shrink-0 shadow-sm ${
                            isOnline
                              ? 'bg-emerald-500 text-slate-950 font-black'
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {u.name ? u.name.substring(0, 2).toUpperCase() : 'US'}
                        </div>
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-slate-900 ${
                            isOnline ? 'bg-emerald-500 shadow-[0_0_6px_#10B981]' : 'bg-slate-400'
                          }`}
                        />
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                            {u.name}
                          </h4>
                          <span className="font-mono text-[9px] text-blue-500 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/80 px-1.5 py-0.5 rounded font-bold">
                            #{u.id}
                          </span>
                          {u.role === 'OWNER' && (
                            <span className="text-[9px] bg-indigo-600 text-white font-black px-1.5 py-0.5 rounded-full">
                              PROPRIÉTAIRE
                            </span>
                          )}
                          {isCurrentUser && (
                            <span className="text-[9px] bg-blue-100 text-[#0066FF] font-black px-1.5 py-0.5 rounded-full">
                              VOUS
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className="font-mono">{u.email}</span>
                          {u.phoneOrWhatsApp && (
                            <>
                              <span>•</span>
                              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                📱 {u.phoneOrWhatsApp}
                              </span>
                            </>
                          )}
                          <span>•</span>
                          <span className="text-slate-400">
                            Inscrit: {new Date(u.createdAt).toLocaleDateString('fr-FR')}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Status & VIP Badge */}
                    <div className="flex flex-wrap items-center gap-2">
                      {isOnline ? (
                        <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center gap-1 shadow-xs">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                          <span>🟢 En ligne</span>
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold uppercase px-2 py-1 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-300 dark:border-slate-700 flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                          <span>⚪ Déconnecté</span>
                        </span>
                      )}

                      <span
                        className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full ${
                          isPending
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            : isActive
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                        }`}
                      >
                        {isPending
                          ? '⏳ En attente'
                          : isActive
                          ? 'Compte Actif'
                          : '🚫 Désactivé'}
                      </span>

                      <span
                        className={`text-xs font-black px-2.5 py-1 rounded-xl border flex items-center gap-1 ${
                          uVipStatus.isVipActive
                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                            : uVipStatus.isExpired
                            ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {uVipStatus.isVipActive ? (
                          <>
                            <Crown className="w-3.5 h-3.5 text-amber-500" />
                            <span>
                              VIP ACTIF
                              {uVipStatus.expiresAt ? ` · ${formatVipDate(uVipStatus.expiresAt)}` : ' (Illimité)'}
                            </span>
                          </>
                        ) : uVipStatus.isExpired ? (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span>EXPIRÉ ({formatVipDate(uVipStatus.expiresAt)})</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span>NON VIP</span>
                          </>
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Actions de l'Administrateur */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {/* Boutons d'état */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!isActive && (
                          <button
                            onClick={() => handleUpdateStatus(u.id, 'ACTIVE')}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition shadow-xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Activer le Compte</span>
                          </button>
                        )}

                        {isActive && (
                          <button
                            onClick={() => handleUpdateStatus(u.id, 'SUSPENDED')}
                            className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1.5 transition shadow-xs"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Désactiver</span>
                          </button>
                        )}

                        {isSuspended && (
                          <button
                            onClick={() => handleUpdateStatus(u.id, 'ACTIVE')}
                            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 transition"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Réactiver</span>
                          </button>
                        )}

                        {u.phoneOrWhatsApp && (
                          <a
                            href={`https://wa.me/${u.phoneOrWhatsApp.replace(/\+/g, '').replace(/\s/g, '')}?text=${encodeURIComponent(
                              `Bonjour ${u.name}, ici l'administrateur DENJXZ12. Concernant votre compte :`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1 hover:bg-emerald-200 transition"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp Client</span>
                          </a>
                        )}
                      </div>

                      {!isCurrentUser && (
                        <button
                          onClick={() => handleDeleteUser(u.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 transition"
                          title="Supprimer l'utilisateur"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Gestion Abonnement VIP (Football Réel + FIFA Virtuel) */}
                    {u.role !== 'admin' && (
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] text-amber-600 dark:text-amber-400 font-black uppercase mr-1 flex items-center gap-1">
                          <Crown className="w-3 h-3" />
                          <span>Accès VIP :</span>
                        </span>
                        <button
                          onClick={() => handleSetVipAccess(u.id, true, { durationDays: 7, vipPlan: 'VIP 7 JOURS (500 F)' })}
                          className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-amber-400 text-slate-800 dark:text-slate-200 text-[10px] font-black transition"
                        >
                          VIP 7j (500F)
                        </button>
                        <button
                          onClick={() => handleSetVipAccess(u.id, true, { durationDays: 15, vipPlan: 'VIP 15 JOURS (750 F)' })}
                          className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-amber-400 text-slate-800 dark:text-slate-200 text-[10px] font-black transition"
                        >
                          VIP 15j (750F)
                        </button>
                        <button
                          onClick={() => handleSetVipAccess(u.id, true, { durationDays: 30, vipPlan: 'VIP 30 JOURS (1 000 F)' })}
                          className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-amber-400 text-slate-800 dark:text-slate-200 text-[10px] font-black transition"
                        >
                          VIP 30j (1 000F)
                        </button>
                        <button
                          onClick={() => handleSetVipAccess(u.id, true, { durationDays: 90, vipPlan: 'VIP 3 MOIS (2 500 F)' })}
                          className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-amber-400 text-slate-800 dark:text-slate-200 text-[10px] font-black transition"
                        >
                          VIP 3m (2 500F)
                        </button>
                        <button
                          onClick={() => handleSetVipAccess(u.id, true, { durationDays: 180, vipPlan: 'VIP 6 MOIS (4 000 F)' })}
                          className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-amber-400 text-slate-800 dark:text-slate-200 text-[10px] font-black transition"
                        >
                          VIP 6m (4 000F)
                        </button>
                        <button
                          onClick={() => handleSetVipAccess(u.id, true, { durationDays: 365, vipPlan: 'VIP 12 MOIS (7 000 F)' })}
                          className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-amber-400 text-slate-800 dark:text-slate-200 text-[10px] font-black transition"
                        >
                          VIP 12m (7 000F)
                        </button>
                        <button
                          onClick={() => handleSetVipAccess(u.id, true, { durationDays: null, expiresAt: null, vipPlan: 'VIP Illimité Permanent' })}
                          className="px-2 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-black transition"
                        >
                          👑 VIP Illimité
                        </button>
                        {uVipStatus.isVipActive && (
                          <button
                            onClick={() => handleSetVipAccess(u.id, false)}
                            className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-black transition"
                          >
                            Désactiver VIP
                          </button>
                        )}
                        <div className="flex items-center gap-1 ml-auto">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          <input
                            type="date"
                            value={dateInputVal}
                            onChange={(e) =>
                              setVipDateInputs((prev) => ({ ...prev, [u.id]: e.target.value }))
                            }
                            className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[10px] font-mono text-slate-800 dark:text-white"
                          />
                          <button
                            onClick={() =>
                              handleSetVipAccess(u.id, true, {
                                expiresAt: dateInputVal || null,
                                vipPlan: dateInputVal ? `VIP jusqu'au ${dateInputVal}` : 'VIP Illimité',
                              })
                            }
                            className="px-2 py-1 rounded-lg bg-[#0066FF] hover:bg-blue-600 text-white text-[10px] font-black transition"
                          >
                            Appliquer date VIP
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
          </>
        )}
      </div>
    </div>
  );
};
