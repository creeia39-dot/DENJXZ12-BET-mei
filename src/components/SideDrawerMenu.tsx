import React, { useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  X,
  Home,
  Gamepad2,
  Ticket,
  Trophy,
  Clock,
  Star,
  ShieldCheck,
  Settings,
  User,
  Crown,
  Bell,
  Smartphone,
  Sun,
  Moon,
  LogOut,
  ChevronRight,
  Lock,
  Sparkles,
  Clapperboard,
  Brain,
  Award,
  BookOpen,
} from 'lucide-react';
import { TabType, UserAccount } from '../types';
import { AppLogo } from './AppLogo';
import { ChristmasFairyLightsStrip } from './ChristmasAtmosphere';
import { useAppLanguage, translate } from '../utils/i18n';

interface SideDrawerMenuProps {
  isOpen: boolean;
  onClose: () => void;
  currentTab: TabType;
  onSelectTab: (tab: TabType) => void;
  user: UserAccount | null;
  isAdmin: boolean;
  isVip: boolean;
  isVipPurchaseEnabled?: boolean;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  favoritesCount: number;
  pendingCount: number;
  isPushActive: boolean;
  onOpenProfileModal: () => void;
  onOpenSubscriptionModal: () => void;
  onOpenPushModal: () => void;
  onOpenInstallModal: () => void;
  onOpenGuide?: () => void;
  onLogout: () => void;
}

export const SideDrawerMenu: React.FC<SideDrawerMenuProps> = ({
  isOpen,
  onClose,
  currentTab,
  onSelectTab,
  user,
  isAdmin,
  isVip,
  isVipPurchaseEnabled = false,
  isDarkMode,
  onToggleDarkMode,
  favoritesCount,
  pendingCount,
  isPushActive,
  onOpenProfileModal,
  onOpenSubscriptionModal,
  onOpenPushModal,
  onOpenInstallModal,
  onOpenGuide,
  onLogout,
}) => {
  const lang = useAppLanguage();
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handleNavigate = (tab: TabType) => {
    onSelectTab(tab);
    onClose();
  };

  const navItems: Array<{
    id: TabType;
    label: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'home', label: translate(lang, 'drawerFootball'), subtitle: 'Matchs du jour & bouton Analyse IA', icon: Home },
    { id: 'leagues', label: translate(lang, 'drawerLeagues'), subtitle: 'Pays, favoris, direct & filtres horaires', icon: Trophy },
    { id: 'ai_analysis', label: translate(lang, 'drawerAiAnalysis'), subtitle: 'Probabilités, xG & rapport en 11 points', icon: Brain },
    { id: 'football_challenge', label: 'Football Challenge', subtitle: 'Quiz tactique · Gagnez des crédits IA', icon: Trophy },
    { id: 'tipster_profile', label: translate(lang, 'drawerTipster'), subtitle: 'XP réel, niveaux, badges & défis', icon: Award },
    { id: 'fifa', label: translate(lang, 'drawerFifa'), subtitle: 'Penalty, FC 24 4x4 & Angleterre', icon: Gamepad2 },
    { id: 'sega', label: translate(lang, 'drawerSega'), subtitle: 'Sessions & Probabilités SEGA', icon: Gamepad2 },
    { id: 'denjxgame', label: 'DENJXGAME', subtitle: 'Fortune Pomme, Pronostics Crash & Aviator', icon: Brain },
    { id: 'coupon', label: translate(lang, 'drawerCoupons'), subtitle: 'Tickets 1xBet & PariPesa', icon: Ticket },
    { id: 'history', label: translate(lang, 'drawerHistory'), subtitle: 'Résultats GAGNÉ / PERDU', icon: Clock },
    {
      id: 'favorites',
      label: translate(lang, 'drawerFavorites'),
      subtitle: 'Matchs et ligues suivis',
      icon: Star,
      badge: favoritesCount > 0 ? favoritesCount : undefined,
    },
    ...(isAdmin
      ? [
          {
            id: 'video_ai' as TabType,
            label: 'Vidéo IA 9:16 🎬',
            subtitle: 'Studio vidéo Admin & voix off FR',
            icon: Clapperboard,
          },
          {
            id: 'admin' as TabType,
            label: 'Administration',
            subtitle: 'Telegram, Membres & Backtest',
            icon: ShieldCheck,
            badge: pendingCount > 0 ? pendingCount : undefined,
          },
        ]
      : []),
    { id: 'settings', label: translate(lang, 'drawerSettings'), subtitle: 'Langue, Profil & Compte', icon: Settings },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Menu latéral DENJXZ12 BET">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReduced ? 0.05 : 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
          />

          {/* Drawer Panel */}
          <motion.aside
            initial={prefersReduced ? { opacity: 0 } : { x: '-100%' }}
            animate={prefersReduced ? { opacity: 1 } : { x: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { x: '-100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34, mass: 0.8 }}
            className="relative z-10 w-[86vw] max-w-[330px] h-full bg-[#040E24] text-white border-r border-sky-400/35 shadow-[12px_0_40px_rgba(2,8,23,0.7)] flex flex-col overflow-hidden"
          >
            {/* En-tête Noël Bleu Nuit DENJXZ12 BET */}
            <div className="relative px-4 pt-4 pb-3 bg-gradient-to-br from-[#0B204A] via-[#061329] to-[#040E24] border-b border-sky-400/25">
              <ChristmasFairyLightsStrip className="mb-2.5 opacity-90" />
              <div className="flex items-center justify-between gap-2">
                <AppLogo size="md" showText />
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fermer le menu"
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-sky-100 flex items-center justify-center transition active:scale-95"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Carte Utilisateur */}
              {user && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenProfileModal();
                  }}
                  className="mt-3 w-full p-2.5 rounded-2xl bg-[#020817]/90 border border-sky-400/30 hover:border-amber-300/60 transition flex items-center justify-between gap-2.5 text-left active:scale-[0.99]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {user.avatarUrl ? (
                      <img
                        src={user.avatarUrl}
                        alt={user.name}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-xl object-cover border border-amber-400/50 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0EA5E9] to-[#2563EB] text-white font-black text-sm flex items-center justify-center border border-amber-300/50 shrink-0">
                        {(user.name || 'DX').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-white truncate">{user.name}</p>
                      <p className="text-[11px] font-mono text-sky-200/70 truncate">{user.email}</p>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-1 rounded-lg text-[10px] font-black shrink-0 flex items-center gap-1 ${
                      isVip || isAdmin
                        ? 'bg-amber-400/20 text-amber-300 border border-amber-400/45'
                        : 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                    }`}
                  >
                    {isVip || isAdmin ? <Crown className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                    <span>{isAdmin ? 'ADMIN' : isVip ? 'VIP' : 'MEMBRE'}</span>
                  </span>
                </button>
              )}
            </div>

            {/* Liste des pages */}
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1 no-scrollbar" aria-label="Navigation du menu latéral">
              {navItems.map((item, idx) => {
                const Icon = item.icon;
                const isActive = currentTab === item.id;
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    initial={prefersReduced ? false : { opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: prefersReduced ? 0 : Math.min(idx * 0.025, 0.18), duration: 0.18 }}
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full min-h-[48px] px-3 py-2 rounded-2xl flex items-center justify-between gap-2.5 text-left transition active:scale-[0.98] ${
                      isActive
                        ? 'bg-gradient-to-r from-[#0EA5E9]/90 to-[#2563EB]/90 border border-amber-300/55 shadow-[0_6px_18px_rgba(14,165,233,0.3)] text-white denjxz-btn-luminous'
                        : 'hover:bg-white/5 border border-transparent text-sky-50/85'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isActive
                            ? 'bg-black/25 text-amber-300 border border-amber-300/40'
                            : 'bg-[#081736] text-sky-300 border border-blue-800/60'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold truncate">{item.label}</div>
                        <div className={`text-[10.5px] truncate ${isActive ? 'text-sky-100/90' : 'text-sky-200/60'}`}>
                          {item.subtitle}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {typeof item.badge === 'number' && (
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-400 text-[#040E24] font-mono font-black text-[10px] tabular-nums">
                          {item.badge}
                        </span>
                      )}
                      <ChevronRight className={`w-4 h-4 ${isActive ? 'text-amber-300' : 'text-sky-300/40'}`} />
                    </div>
                  </motion.button>
                );
              })}

              {onOpenGuide && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenGuide();
                  }}
                  className="w-full min-h-[48px] mt-2 px-3 py-2 rounded-2xl flex items-center justify-between gap-2.5 text-left transition active:scale-[0.98] bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-white"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-red-600/20 text-red-400 border border-red-400/35">
                      <BookOpen className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold truncate">Guide de l&apos;application</div>
                      <div className="text-[10.5px] text-sky-200/70 truncate">
                        Revoir le tutoriel interactif
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-red-400 shrink-0" />
                </button>
              )}
            </nav>

            {/* Raccourcis compte & appareil */}
            <div className="px-3 py-3 border-t border-sky-400/20 bg-[#020817] space-y-2">
              <div className="grid grid-cols-2 gap-2">
                {isVipPurchaseEnabled && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSubscriptionModal();
                    }}
                    className="min-h-[42px] px-3 py-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-110 text-white text-xs font-black flex items-center justify-center gap-1.5 border border-amber-300/40 transition active:scale-95 denjxz-btn-luminous"
                  >
                    <Crown className="w-3.5 h-3.5 text-amber-300" />
                    <span>Pass VIP</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenInstallModal();
                  }}
                  className={`${isVipPurchaseEnabled ? '' : 'col-span-2 '}min-h-[42px] px-3 py-2 rounded-xl bg-[#081736] hover:bg-[#0B204A] text-sky-100 text-xs font-bold flex items-center justify-center gap-1.5 border border-blue-700/60 transition active:scale-95`}
                >
                  <Smartphone className="w-3.5 h-3.5 text-amber-300" />
                  <span>Installer App</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPushModal();
                  }}
                  className="min-h-[40px] px-2 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-sky-100 font-semibold flex items-center justify-center gap-1 transition"
                >
                  <Bell className={`w-3.5 h-3.5 ${isPushActive ? 'text-sky-400' : 'text-amber-300'}`} />
                  <span>Alertes</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleDarkMode}
                  className="min-h-[40px] px-2 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-sky-100 font-semibold flex items-center justify-center gap-1 transition"
                >
                  {isDarkMode ? <Sun className="w-3.5 h-3.5 text-amber-300" /> : <Moon className="w-3.5 h-3.5 text-amber-300" />}
                  <span>{isDarkMode ? 'Clair' : 'Sombre'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLogout();
                  }}
                  className="min-h-[40px] px-2 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 font-bold flex items-center justify-center gap-1 transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sortir</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenProfileModal();
                }}
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-[11px] font-semibold text-sky-200/85 flex items-center justify-center gap-1.5 transition"
              >
                <User className="w-3.5 h-3.5 text-amber-300" />
                <span>Modifier mon profil &amp; langue</span>
              </button>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
