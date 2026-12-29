import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface AnimatedConfirmIconProps {
  size?: 'sm' | 'md';
}

export const AnimatedConfirmIcon: React.FC<AnimatedConfirmIconProps> = ({ size = 'sm' }) => {
  const dim = size === 'md' ? 'w-5 h-5 text-sm' : 'w-4 h-4 text-xs';

  return (
    <span className={`relative inline-flex items-center justify-center ${dim} shrink-0`}>
      <motion.span
        aria-hidden="true"
        initial={{ scale: 0.65, opacity: 0.85 }}
        animate={{ scale: [0.7, 1.7, 1.9], opacity: [0.8, 0.25, 0] }}
        transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 2.4, ease: 'easeOut' }}
        className="absolute inset-0 rounded-full bg-emerald-400/60 pointer-events-none"
      />
      <motion.span
        aria-hidden="true"
        initial={{ scale: 0, rotate: -30 }}
        animate={{ scale: [0, 1.32, 0.92, 1], rotate: [-30, 12, -5, 0] }}
        transition={{ duration: 0.55, ease: 'easeOut' }}
        className="relative inline-flex items-center justify-center leading-none select-none"
      >
        ✅
      </motion.span>
    </span>
  );
};

interface SegaValidatedBadgeProps {
  label?: string;
  compact?: boolean;
  darkSurface?: boolean;
}

export const SegaValidatedBadge: React.FC<SegaValidatedBadgeProps> = ({
  label = 'VALIDÉ',
  compact = false,
  darkSurface = false,
}) => {
  return (
    <motion.span
      initial={{ opacity: 0, scale: 0.72, y: 3 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.8 }}
      transition={{ type: 'spring', stiffness: 420, damping: 22 }}
      className={`inline-flex items-center gap-1 font-black tracking-tight shrink-0 ${
        compact
          ? darkSurface
            ? 'text-[11px] text-emerald-300'
            : 'text-[11px] text-emerald-700 dark:text-emerald-300'
          : 'px-2.5 py-0.5 rounded-lg bg-emerald-600 text-white text-[11px] shadow-xs'
      }`}
    >
      <span>{label}</span>
      <AnimatedConfirmIcon size="sm" />
    </motion.span>
  );
};

interface SegaSuccessBoxProps {
  isValidated: boolean;
  children: React.ReactNode;
  className?: string;
}

export const SegaSuccessBox: React.FC<SegaSuccessBoxProps> = ({
  isValidated,
  children,
  className = '',
}) => {
  return (
    <motion.div
      layout
      initial={false}
      animate={
        isValidated
          ? {
              scale: [1, 1.022, 1],
              transition: { duration: 0.45, ease: 'easeOut' },
            }
          : { scale: 1 }
      }
      className={`relative overflow-hidden ${className}`}
    >
      <AnimatePresence>
        {isValidated && (
          <motion.div
            aria-hidden="true"
            initial={{ x: '-110%', opacity: 0 }}
            animate={{ x: '130%', opacity: [0, 0.45, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.05, ease: 'easeInOut' }}
            className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-emerald-300/35 to-transparent"
          />
        )}
      </AnimatePresence>
      {children}
    </motion.div>
  );
};
