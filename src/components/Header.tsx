import React, { useState } from 'react';
import {
  RefreshCw,
  Sun,
  Moon,
  User,
  Crown,
  Lock,
  LogOut,
  ShieldCheck,
  Settings,
  Menu,
  Mail
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AppLogo } from './AppLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { ChristmasFairyLightsStrip } from './ChristmasAtmosphere';

interface HeaderProps {
  lastUpdated: string | null;
  isVerified: boolean;
  isLoading: boolean;
  isDarkMode: boolean;
  onRefresh: () => void;
  onToggleDarkMode: () => void;
  errorMessage?: string | null;
  onNavigateToAdmin?: () => void;
  onOpenSettings?: () => void;
  onOpenDrawer?: () => void;
  pendingCount?: number;
  onOpenInstallModal?: () => void;
  onOpenProfileModal?: () => void;
  onOpenPushModal?: () => void;
  isPushActive?: boolean;
  onOpenInbox?: () => void;
  inboxUnreadCount?: number;
}

export const Header: React.FC<HeaderProps> = ({
  lastUpdated,
  isLoading,
  isDarkMode,
  onRefresh,
  onToggleDarkMode,
  onNavigateToAdmin,
  onOpenSettings,
  onOpenDrawer,
  pendingCount = 0,
  onOpenInstallModal,
  onOpenProfileModal,
  onOpenInbox,
  inboxUnreadCount = 0,
}) => {
  const {
    user,
    isAdmin,
    isVip,
    isVipPurchaseEnabled,
    openSubscriptionModal,
    openAdminModal,
    logout,
  } = useAuth();

  const [showUserDropdown, setShowUserDropdown] = useState<boolean>(false);

  const handleLeftSettingsClick = () => {
    if (onOpenDrawer) {
      onOpenDrawer();
    } else if (onOpenSettings) {
      onOpenSettings();
    } else {
      setShowUserDropdown((prev) => !prev);
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white/92 dark:bg-[#040E24]/92 text-slate-900 dark:text-white backdrop-blur-xl border-b border-sky-200/80 dark:border-blue-800/60 shadow-sm transition-colors overflow-x-hidden">
      <div className="max-w-6xl mx-auto px-2 sm:px-5 h-14 flex items-center justify-between sm:grid sm:grid-cols-[1fr_auto_1fr] gap-1.5 sm:gap-2">
        {/* Gauche : Menu Latéral + Admin (si admin) */}
        <div className="flex items-center gap-1.5 justify-start min-w-0 relative">
          <button
            type="button"
            data-tour="menu-button"
            onClick={handleLeftSettingsClick}
            className="min-w-[44px] min-h-[44px] rounded-xl text-slate-800 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-blue-900/50 active:scale-95 transition flex items-center justify-center"
            title="Ouvrir le menu"
            aria-label="Ouvrir le menu"
          >
            <Menu className="w-6 h-6 stroke-[2.2]" />
          </button>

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
              className="relative min-w-[36px] min-h-[36px] px-2.5 rounded-full bg-amber-100 dark:bg-amber-500/20 hover:bg-amber-200 dark:hover:bg-amber-500/30 border border-amber-300/70 dark:border-amber-400/40 text-amber-900 dark:text-amber-300 text-xs font-black transition flex items-center justify-center gap-1 shrink-0 whitespace-nowrap"
              title="Page Administrateur"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Admin</span>
              {pendingCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-[#0EA5E9]" />
              )}
            </button>
          )}

          {/* Menu déroulant de repli si onOpenSettings n'est pas fourni */}
          {showUserDropdown && user && (
            <div className="absolute left-0 top-12 w-56 rounded-2xl bg-white dark:bg-[#081736] border border-sky-200/80 dark:border-blue-800 shadow-xl py-2 z-50 text-xs text-slate-800 dark:text-slate-100">
              <div className="px-3.5 py-2 border-b border-slate-100 dark:border-blue-900/60">
                <div className="font-bold text-slate-900 dark:text-white truncate">{user.name}</div>
                <div className="text-[11px] text-slate-500 dark:text-sky-200/70 truncate font-mono">{user.email}</div>
              </div>

              {onOpenProfileModal && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenProfileModal();
                    setShowUserDropdown(false);
                  }}
                  className="w-full text-left px-3.5 py-2.5 text-[#0284C7] dark:text-amber-300 hover:bg-sky-50 dark:hover:bg-blue-900/40 font-bold flex items-center gap-2"
                >
                  <User className="w-4 h-4" />
                  <span>Mon Profil &amp; Photo</span>
                </button>
              )}

              {(isVipPurchaseEnabled || isVip || isAdmin) && (
                <button
                  type="button"
                  onClick={() => {
                    openSubscriptionModal();
                    setShowUserDropdown(false);
                  }}
                  className="w-full text-left px-3.5 py-2.5 text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-blue-900/40 font-semibold flex items-center gap-2"
                >
                  <Crown className="w-4 h-4 text-amber-500" />
                  <span>{isVip || isAdmin ? 'Mon Abonnement VIP' : 'Boutique & Pass VIP'}</span>
                </button>
              )}

              {onOpenSettings && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenSettings();
                    setShowUserDropdown(false);
                  }}
                  className="w-full text-left px-3.5 py-2.5 text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-blue-900/40 font-semibold flex items-center gap-2"
                >
                  <Settings className="w-4 h-4" />
                  <span>Paramètres</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  logout();
                  setShowUserDropdown(false);
                }}
                className="w-full text-left px-3.5 py-2.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-semibold flex items-center gap-2 border-t border-slate-100 dark:border-blue-900/60 mt-1"
              >
                <LogOut className="w-4 h-4" />
                <span>Se déconnecter</span>
              </button>
            </div>
          )}
        </div>

        {/* Centre : Nom & Logo de l'application centrés au milieu (conservé) */}
        <div className="flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap min-w-0 select-none">
          <AppLogo size="sm" />
          <span className="font-black text-sm sm:text-xl tracking-tight italic uppercase text-[#0284C7] dark:text-amber-300 truncate">
            DENJXZ12 <span className="text-[#040E24] dark:text-white">BET</span>
          </span>
        </div>

        {/* Droite : Actualiser + Enveloppe bleue + Paramètres + Installer + VIP + Thème */}
        <div className="flex items-center gap-1.5 sm:gap-2 justify-end shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="hidden sm:flex min-w-[36px] min-h-[36px] rounded-full border border-sky-200/80 dark:border-blue-800/70 bg-sky-50/70 dark:bg-[#081736] hover:bg-sky-100 dark:hover:bg-blue-900/60 text-[#0284C7] dark:text-sky-200 items-center justify-center transition active:scale-95"
            title={lastUpdated ? `Actualiser (${lastUpdated})` : 'Actualiser les matchs'}
            aria-label="Actualiser les matchs"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-[#0EA5E9] dark:text-amber-400' : ''}`} />
          </button>

          {onOpenInbox && (
            <button
              type="button"
              onClick={onOpenInbox}
              title={
                inboxUnreadCount > 0
                  ? `Messagerie (${inboxUnreadCount} non lu${inboxUnreadCount > 1 ? 's' : ''})`
                  : 'Messagerie'
              }
              aria-label={
                inboxUnreadCount > 0
                  ? `Ouvrir la messagerie, ${inboxUnreadCount} message${inboxUnreadCount > 1 ? 's' : ''} non lu${inboxUnreadCount > 1 ? 's' : ''}`
                  : 'Ouvrir la messagerie'
              }
              className="relative flex items-center justify-center p-1 sm:p-1.5 bg-transparent border-0 shadow-none text-[#0284C7] dark:text-sky-400 hover:text-[#0369A1] dark:hover:text-sky-300 transition active:scale-95 shrink-0"
            >
              <Mail className="w-5 h-5 stroke-[2.2]" />
              {inboxUnreadCount > 0 && (
                <span className="absolute -top-0.5 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-black leading-none flex items-center justify-center tabular-nums pointer-events-none">
                  {inboxUnreadCount > 99 ? '99+' : inboxUnreadCount}
                </span>
              )}
            </button>
          )}

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              title="Paramètres"
              aria-label="Paramètres"
              className="flex min-w-[30px] min-h-[30px] sm:min-w-[36px] sm:min-h-[36px] rounded-full sm:border border-sky-200/80 dark:border-blue-800/70 sm:bg-sky-50/70 sm:dark:bg-[#081736] hover:bg-sky-100 dark:hover:bg-blue-900/60 text-slate-700 dark:text-sky-200 items-center justify-center transition active:scale-95 shrink-0"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}

          {onOpenInstallModal && (
            <PWAInstallButton
              onOpenInstallModal={onOpenInstallModal}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] text-white text-xs font-extrabold transition shadow-xs border border-amber-300/45 active:scale-95 shrink-0 whitespace-nowrap denjxz-btn-luminous"
              label="Installer"
            />
          )}

          {(isVip || isAdmin || isVipPurchaseEnabled) && (
            <button
              type="button"
              onClick={() => openSubscriptionModal()}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full border transition active:scale-95 whitespace-nowrap ${
                isVip || isAdmin
                  ? 'bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 border-amber-300 dark:border-amber-400/50 text-amber-800 dark:text-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.2)]'
                  : 'bg-sky-50 dark:bg-[#0B204A] hover:bg-sky-100 dark:hover:bg-blue-900/60 border-sky-200 dark:border-blue-700/60 text-[#0284C7] dark:text-amber-300'
              }`}
              title={isVip || isAdmin ? 'Statut VIP Actif · Football & FIFA débloqués' : 'Statut VIP'}
            >
              {isVip || isAdmin ? (
                <Crown className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-[#0284C7] dark:text-amber-300" />
              )}
              <span className="font-black text-xs font-mono tabular-nums">
                VIP
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleDarkMode}
            className="w-9 h-9 rounded-full border border-amber-300/60 dark:border-blue-700/60 bg-amber-50/70 dark:bg-[#081736] hover:bg-amber-100 dark:hover:bg-blue-900/60 text-amber-600 dark:text-amber-300 flex items-center justify-center transition active:scale-95 shrink-0"
            title={isDarkMode ? 'Passer au mode clair' : 'Passer au mode sombre'}
            aria-label={isDarkMode ? 'Passer au mode clair' : 'Passer au mode sombre'}
          >
            {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Guirlande lumineuse hivernale ultra fine sous le header */}
      <div className="h-[3px] bg-gradient-to-r from-[#0EA5E9] via-amber-400 to-[#2563EB] opacity-85 relative">
        <ChristmasFairyLightsStrip className="max-w-6xl mx-auto -mt-[3px]" />
      </div>
    </header>
  );
};
