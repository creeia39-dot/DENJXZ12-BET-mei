import React from 'react';
import { OPENING_LOGO_SRC } from './OpeningSplashScreen';

interface AppLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
}

export const AppLogo: React.FC<AppLogoProps> = ({
  className = '',
  size = 'md',
  showText = false,
}) => {
  const sizeMap = {
    sm: 'w-8 h-8',
    md: 'w-10 h-10',
    lg: 'w-14 h-14',
    xl: 'w-20 h-20',
  };

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      {/* Logo DENJXZ12 BET conservé avec bordure festive bleu lumineux & or */}
      <div
        className={`${sizeMap[size]} rounded-2xl overflow-hidden p-0.5 bg-gradient-to-tr from-[#2563EB] via-amber-400 to-[#0EA5E9] shadow-lg shadow-blue-500/20 border border-amber-300/60 shrink-0 transition-transform active:scale-95`}
      >
        <img
          src={OPENING_LOGO_SRC}
          alt="DENJXZ12 BET"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover rounded-[14px]"
        />
      </div>

      {showText && (
        <div className="flex flex-col">
          <span className="font-black text-base sm:text-lg text-slate-900 dark:text-white tracking-tight leading-none">
            DENJXZ12 <span className="text-[#0EA5E9] dark:text-amber-400">BET</span>
          </span>
          <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-sky-200/75 font-semibold leading-tight line-clamp-1 mt-0.5">
            Football · FIFA Penalty · SEGA League
          </p>
        </div>
      )}
    </div>
  );
};
