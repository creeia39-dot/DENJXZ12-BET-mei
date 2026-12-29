import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useAppLanguage, translate } from '../utils/i18n';

export const OPENING_LOGO_SRC =
  '/assets/aistudio/media_1795244121249_c3502353_fcf57ba6.jpg';

const FALLBACK_LOGO_SRC = '/pwa-192x192.png';

interface OpeningSplashScreenProps {
  realProgress?: number;
  statusText?: string;
  isBootCompleted?: boolean;
  appVersion?: string;
  onComplete?: () => void;
  onImageReady?: () => void;
}

export const OpeningSplashScreen: React.FC<OpeningSplashScreenProps> = ({
  realProgress = 35,
  statusText,
  isBootCompleted = false,
  appVersion = 'v.260.4.1',
  onComplete,
  onImageReady,
}) => {
  const lang = useAppLanguage();
  const prefersReducedMotion = useReducedMotion();
  const completedEmittedRef = useRef<boolean>(false);
  const readyNotifiedRef = useRef<boolean>(false);
  const bootCompletedRef = useRef<boolean>(isBootCompleted);
  const minShowcaseDoneRef = useRef<boolean>(false);

  const [visible, setVisible] = useState<boolean>(true);
  const [logoSrc, setLogoSrc] = useState<string>(OPENING_LOGO_SRC);

  useEffect(() => {
    bootCompletedRef.current = isBootCompleted;
  }, [isBootCompleted]);

  const notifyReady = useCallback(() => {
    if (readyNotifiedRef.current) return;
    readyNotifiedRef.current = true;
    onImageReady?.();
  }, [onImageReady]);

  // Notifier immédiatement afin de ne jamais bloquer le démarrage sur Android / Chrome
  useEffect(() => {
    notifyReady();
  }, [notifyReady]);

  // Transition fluide vers l'application dès que le boot est prêt (max 2.2s)
  useEffect(() => {
    if (!visible) return;
    const minDelay = prefersReducedMotion ? 250 : 850;

    const minTimer = window.setTimeout(() => {
      minShowcaseDoneRef.current = true;
    }, minDelay);

    const checkInterval = window.setInterval(() => {
      if (
        bootCompletedRef.current &&
        minShowcaseDoneRef.current &&
        !completedEmittedRef.current
      ) {
        completedEmittedRef.current = true;
        setVisible(false);
        window.setTimeout(() => {
          onComplete?.();
        }, prefersReducedMotion ? 100 : 220);
      }
    }, 60);

    const safetyTimer = window.setTimeout(() => {
      if (!completedEmittedRef.current) {
        completedEmittedRef.current = true;
        setVisible(false);
        onComplete?.();
      }
    }, 2200);

    return () => {
      window.clearTimeout(minTimer);
      window.clearInterval(checkInterval);
      window.clearTimeout(safetyTimer);
    };
  }, [visible, prefersReducedMotion, onComplete]);

  const clampedProgress = Math.max(18, Math.min(100, Math.round(realProgress || 35)));
  const caption = statusText && lang === 'Français' ? statusText : translate(lang, 'loadingApp');

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Ouverture DENJXZ12 BET"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.12 : 0.24, ease: 'easeOut' }}
          className="fixed inset-0 z-[220] w-full h-[100dvh] bg-gradient-to-b from-[#061A40] via-[#04112E] to-[#020817] text-white flex flex-col items-center justify-between px-6 py-8 select-none overflow-hidden"
          style={{
            paddingTop: 'max(2rem, env(safe-area-inset-top))',
            paddingBottom: 'max(1.75rem, env(safe-area-inset-bottom))',
          }}
        >
          {/* Espace supérieur équilibré */}
          <div className="h-4 shrink-0" />

          {/* Contenu central stable : Logo officiel + Titre + Barre de chargement élégante */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0.9, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: prefersReducedMotion ? 0.1 : 0.35, ease: 'easeOut' }}
            className="flex flex-col items-center text-center max-w-xs w-full space-y-5"
          >
            <div className="relative p-1 rounded-[28px] bg-gradient-to-tr from-[#0EA5E9] via-amber-400 to-[#2563EB] shadow-[0_14px_42px_rgba(14,165,233,0.32)]">
              <img
                src={logoSrc}
                onError={() => {
                  if (logoSrc !== FALLBACK_LOGO_SRC) {
                    setLogoSrc(FALLBACK_LOGO_SRC);
                  }
                }}
                onLoad={notifyReady}
                alt="Logo officiel DENJXZ12 BET"
                referrerPolicy="no-referrer"
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-[24px] object-cover block bg-[#04112E]"
              />
            </div>

            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                DENJXZ12 <span className="text-amber-400">BET</span>
              </h1>
              <p className="text-xs font-semibold text-sky-200/80 tracking-wide">
                Football · FIFA Penalty · SEGA League
              </p>
            </div>

            {/* Indicateur de chargement élégant */}
            <div className="w-56 sm:w-64 space-y-2 pt-1">
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden border border-sky-400/20">
                <div
                  style={{ width: `${clampedProgress}%` }}
                  className="h-full rounded-full bg-gradient-to-r from-[#38BDF8] via-[#2563EB] to-amber-400 transition-all duration-300 ease-out"
                />
              </div>
              <p className="text-[11px] font-semibold text-sky-100/75 truncate">
                {caption}
              </p>
            </div>
          </motion.div>

          {/* Pied de page sobre */}
          <div className="flex items-center justify-center text-[11px] font-bold tracking-wide text-sky-200/70 tabular-nums">
            <span>DENJXZ12 BET · {appVersion}</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
