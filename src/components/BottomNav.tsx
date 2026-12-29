import React from 'react';
import { motion } from 'framer-motion';
import { TabType } from '../types';
import { Home, Ticket, Clock, Gamepad2, Trophy } from 'lucide-react';
import { useAppLanguage, translate } from '../utils/i18n';

interface BottomNavProps {
  currentTab: TabType;
  onSelectTab: (tab: TabType) => void;
  favoritesCount?: number;
  isAdmin?: boolean;
  pendingCount?: number;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  currentTab,
  onSelectTab,
}) => {
  const lang = useAppLanguage();
  const tabs: {
    key: string;
    id: TabType;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    isCustomSoccer?: boolean;
  }[] = [
    { key: 'nav-home', id: 'home', label: translate(lang, 'navFootball'), icon: Home, isCustomSoccer: true },
    { key: 'nav-fifa', id: 'fifa', label: translate(lang, 'navFifa'), icon: Trophy },
    { key: 'nav-sega', id: 'sega', label: translate(lang, 'navSega'), icon: Gamepad2 },
    { key: 'nav-coupon', id: 'coupon', label: translate(lang, 'navCoupons'), icon: Ticket },
    { key: 'nav-history', id: 'history', label: translate(lang, 'navHistory'), icon: Clock },
  ];

  return (
    <nav
      aria-label="Navigation principale"
      className="fixed bottom-0 left-0 right-0 z-40 bg-[#020817]/95 text-white backdrop-blur-2xl border-t border-sky-400/25 pb-safe shadow-[0_-10px_32px_rgba(2,8,23,0.8)]"
    >
      <div className="h-[2px] w-full bg-gradient-to-r from-[#0EA5E9]/85 via-amber-400/90 to-[#2563EB]/85" />
      <div className="max-w-xl mx-auto grid grid-cols-5 items-center px-1.5 py-1">
        {tabs.map((tab) => {
          const IconComp = tab.icon;
          const isActive = currentTab === tab.id;

          return (
            <button
              key={tab.key}
              type="button"
              data-tour={tab.key}
              onClick={() => onSelectTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center min-h-[50px] py-1 px-1 rounded-2xl transition-colors active:scale-95 whitespace-nowrap ${
                isActive
                  ? 'text-amber-300 font-semibold'
                  : 'text-sky-100/75 hover:text-white font-medium'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="denjxz-bottom-nav-active-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                  className="absolute inset-x-1.5 inset-y-0.5 rounded-2xl bg-gradient-to-b from-[#0EA5E9]/28 via-[#2563EB]/35 to-amber-400/15 border border-sky-300/45 shadow-[0_0_16px_rgba(56,189,248,0.28)] pointer-events-none"
                />
              )}

              <motion.div
                animate={isActive ? { y: -1.5, scale: 1.08 } : { y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 450, damping: 24 }}
                className="relative z-10 flex items-center justify-center"
              >
                {tab.isCustomSoccer ? (
                  <svg
                    className={`w-5 h-5 ${
                      isActive
                        ? 'text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.7)]'
                        : 'text-sky-100/75'
                    }`}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <polygon
                      points="12 7 15.5 9.5 14 13.5 10 13.5 8.5 9.5 12 7"
                      fill={isActive ? '#FCD34D' : 'currentColor'}
                      fillOpacity={isActive ? 0.5 : 0.2}
                    />
                    <line x1="12" y1="2" x2="12" y2="7" />
                    <line x1="12" y1="17" x2="12" y2="22" />
                    <line x1="4.5" y1="4.5" x2="8.5" y2="9.5" />
                    <line x1="19.5" y1="4.5" x2="15.5" y2="9.5" />
                    <line x1="2.5" y1="14" x2="10" y2="13.5" />
                    <line x1="21.5" y1="14" x2="14" y2="13.5" />
                  </svg>
                ) : (
                  <IconComp
                    className={`w-5 h-5 ${
                      isActive
                        ? 'text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.7)] stroke-[2.3]'
                        : 'stroke-[1.8]'
                    }`}
                  />
                )}
              </motion.div>

              <span
                className={`relative z-10 text-[12px] sm:text-[13px] mt-1 leading-tight tracking-normal truncate max-w-full ${
                  isActive ? 'text-amber-300 font-semibold' : 'text-sky-100/80 font-medium'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
