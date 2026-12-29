import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, XCircle, Clock, Ban } from 'lucide-react';

export type AnimatedStatusType = 'WON' | 'LOST' | 'PENDING' | 'CANCELLED';

interface AnimatedStatusBadgeProps {
  status: AnimatedStatusType;
  label?: string;
  compact?: boolean;
  lightSurface?: boolean;
  className?: string;
}

export const AnimatedStatusBadge: React.FC<AnimatedStatusBadgeProps> = ({
  status,
  label,
  compact = false,
  lightSurface = false,
  className = '',
}) => {
  const prefersReduced = useReducedMotion();

  const resolvedLabel =
    label ||
    (status === 'WON'
      ? 'GAGNÉ'
      : status === 'LOST'
      ? 'PERDU'
      : status === 'CANCELLED'
      ? 'ANNULÉ'
      : 'EN ATTENTE');

  if (status === 'WON') {
    return (
      <motion.span
        initial={prefersReduced ? false : { opacity: 0, scale: 0.82 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 420, damping: 22 }}
        className={`relative inline-flex items-center gap-1 overflow-hidden font-black tracking-tight shrink-0 ${
          compact
            ? 'px-2 py-0.5 rounded-md text-[10px] bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 border border-emerald-500/45 shadow-[0_0_12px_rgba(16,185,129,0.28)]'
            : 'px-2.5 py-1 rounded-xl text-[11px] bg-gradient-to-r from-emerald-600 to-emerald-500 text-white border border-emerald-300/45 shadow-[0_0_16px_rgba(16,185,129,0.42)]'
        } ${className}`}
      >
        {!prefersReduced && (
          <motion.span
            aria-hidden="true"
            initial={{ x: '-120%', opacity: 0 }}
            animate={{ x: '220%', opacity: [0, 0.55, 0] }}
            transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 3.2, ease: 'easeInOut' }}
            className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/40 to-transparent"
          />
        )}
        <motion.span
          aria-hidden="true"
          animate={prefersReduced ? undefined : { scale: [1, 1.18, 1] }}
          transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 2.8, ease: 'easeOut' }}
          className="relative inline-flex items-center"
        >
          <CheckCircle2 className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
        </motion.span>
        <span className="relative">{resolvedLabel} ✅</span>
      </motion.span>
    );
  }

  if (status === 'LOST') {
    return (
      <motion.span
        initial={prefersReduced ? false : { opacity: 0, x: -4 }}
        animate={prefersReduced ? { opacity: 1 } : { opacity: 1, x: [0, -2, 2, -1, 0] }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className={`inline-flex items-center gap-1 font-black tracking-tight shrink-0 ${
          compact
            ? 'px-2 py-0.5 rounded-md text-[10px] bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/45'
            : 'px-2.5 py-1 rounded-xl text-[11px] bg-gradient-to-r from-rose-600 to-red-600 text-white border border-rose-300/40 shadow-[0_0_14px_rgba(244,63,94,0.35)]'
        } ${className}`}
      >
        <XCircle className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
        <span>{resolvedLabel} ❌</span>
      </motion.span>
    );
  }

  if (status === 'CANCELLED') {
    return (
      <span
        className={`inline-flex items-center gap-1 font-bold tracking-tight shrink-0 ${
          compact
            ? 'px-2 py-0.5 rounded-md text-[10px] bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700'
            : 'px-2.5 py-1 rounded-xl text-[11px] bg-slate-600/80 text-white border border-slate-400/30'
        } ${className}`}
      >
        <Ban className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
        <span>{resolvedLabel}</span>
      </span>
    );
  }

  // PENDING ("EN ATTENTE ⏳")
  return (
    <motion.span
      initial={prefersReduced ? false : { opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.22 }}
      className={`inline-flex items-center gap-1 font-black tracking-tight shrink-0 ${
        compact
          ? lightSurface
            ? 'px-2 py-0.5 rounded-md text-[10px] bg-amber-50 text-amber-800 border border-amber-300/80'
            : 'px-2 py-0.5 rounded-md text-[10px] bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/40'
          : lightSurface
          ? 'px-2.5 py-1 rounded-xl text-[11px] bg-white text-[#061329] border border-amber-400/70 shadow-xs'
          : 'px-2.5 py-1 rounded-xl text-[11px] bg-[#081736] text-amber-300 border border-amber-400/45 shadow-[0_0_12px_rgba(251,191,36,0.18)]'
      } ${className}`}
    >
      <span className="denjxz-pending-pulse inline-flex items-center">
        <Clock className={compact ? 'w-3 h-3 text-amber-500 dark:text-amber-300' : 'w-3.5 h-3.5 text-[#0EA5E9] dark:text-amber-300'} />
      </span>
      <span>{resolvedLabel} ⏳</span>
    </motion.span>
  );
};
