import React, { useEffect, useState, useCallback, useLayoutEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight, X, Check } from 'lucide-react';
import { TabType } from '../types';

interface InteractiveUserGuideProps {
  isOpen: boolean;
  onClose: () => void;
  onComplete: () => void;
  onNavigateTab?: (tab: TabType) => void;
  userName?: string;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface GuideStep {
  id: string;
  label: string;
  title: string;
  description: string;
  tip?: string;
  selectors?: string[];
  targetTab?: TabType;
  scrollSelector?: string;
  illustration: (props: { className?: string }) => React.ReactNode;
}

const WelcomeIllustration = () => (
  <svg viewBox="0 0 280 120" className="w-full h-28 sm:h-32" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="264" height="104" rx="20" fill="#FEF2F2" />
    <circle cx="232" cy="28" r="34" fill="#FEE2E2" />
    <circle cx="48" cy="96" r="28" fill="#FEE2E2" />
    <rect x="92" y="20" width="96" height="80" rx="18" fill="#FFFFFF" stroke="#FCA5A5" strokeWidth="1.5" />
    <circle cx="140" cy="54" r="20" fill="#DC2626" />
    <circle cx="140" cy="54" r="14" stroke="#FFFFFF" strokeWidth="1.8" strokeDasharray="4 3" />
    <polygon points="140,44 147,50 144,59 136,59 133,50" fill="#FFFFFF" />
    <rect x="112" y="82" width="56" height="6" rx="3" fill="#DC2626" fillOpacity="0.2" />
    <rect x="122" y="82" width="36" height="6" rx="3" fill="#DC2626" />
    <circle cx="66" cy="48" r="14" fill="#FFFFFF" stroke="#FECACA" strokeWidth="1.5" />
    <path d="M60 48l4 4 8-8" stroke="#DC2626" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="214" cy="70" r="14" fill="#FFFFFF" stroke="#FECACA" strokeWidth="1.5" />
    <path d="M208 74l4-5 4 3 4-6" stroke="#DC2626" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const MatchesIllustration = () => (
  <svg viewBox="0 0 280 120" className="w-full h-28 sm:h-32" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="264" height="104" rx="20" fill="#FEF2F2" />
    <rect x="34" y="22" width="212" height="76" rx="16" fill="#FFFFFF" stroke="#FCA5A5" strokeWidth="1.5" />
    <circle cx="76" cy="54" r="15" fill="#DC2626" fillOpacity="0.12" stroke="#DC2626" strokeWidth="1.5" />
    <circle cx="76" cy="54" r="5" fill="#DC2626" />
    <circle cx="204" cy="54" r="15" fill="#FEE2E2" stroke="#EF4444" strokeWidth="1.5" />
    <rect x="199" y="49" width="10" height="10" rx="2" fill="#EF4444" />
    <rect x="116" y="42" width="48" height="24" rx="12" fill="#DC2626" />
    <text x="140" y="59" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="600" fontFamily="system-ui, sans-serif">VS</text>
    <rect x="54" y="78" width="44" height="6" rx="3" fill="#E5E7EB" />
    <rect x="114" y="78" width="52" height="6" rx="3" fill="#FCA5A5" />
    <rect x="182" y="78" width="44" height="6" rx="3" fill="#E5E7EB" />
    <circle cx="232" cy="30" r="6" fill="#DC2626" />
  </svg>
);

const AnalysisIllustration = () => (
  <svg viewBox="0 0 280 120" className="w-full h-28 sm:h-32" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="264" height="104" rx="20" fill="#FEF2F2" />
    <rect x="38" y="18" width="204" height="84" rx="16" fill="#FFFFFF" stroke="#FCA5A5" strokeWidth="1.5" />
    <rect x="54" y="32" width="38" height="12" rx="6" fill="#DC2626" />
    <rect x="98" y="32" width="44" height="12" rx="6" fill="#FEE2E2" />
    <rect x="148" y="32" width="40" height="12" rx="6" fill="#FEE2E2" />
    <rect x="194" y="32" width="32" height="12" rx="6" fill="#FEE2E2" />
    <rect x="54" y="54" width="172" height="34" rx="10" fill="#FEF2F2" />
    <path d="M68 80V68M94 80V62M120 80V70M146 80V58M172 80V64M198 80V60" stroke="#DC2626" strokeWidth="8" strokeLinecap="round" />
    <circle cx="212" cy="60" r="3.5" fill="#991B1B" />
  </svg>
);

const StatsIllustration = () => (
  <svg viewBox="0 0 280 120" className="w-full h-28 sm:h-32" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="264" height="104" rx="20" fill="#FEF2F2" />
    <rect x="34" y="20" width="212" height="80" rx="16" fill="#FFFFFF" stroke="#FCA5A5" strokeWidth="1.5" />
    <text x="54" y="42" fill="#991B1B" fontSize="11" fontWeight="600" fontFamily="system-ui, sans-serif">Probabilités 1 / Nul / 2</text>
    <rect x="54" y="50" width="172" height="10" rx="5" fill="#FEE2E2" />
    <rect x="54" y="50" width="108" height="10" rx="5" fill="#DC2626" />
    <rect x="166" y="50" width="32" height="10" rx="5" fill="#F87171" />
    <circle cx="64" cy="79" r="7" fill="#DC2626" />
    <circle cx="84" cy="79" r="7" fill="#DC2626" />
    <circle cx="104" cy="79" r="7" fill="#FCA5A5" />
    <circle cx="124" cy="79" r="7" fill="#DC2626" />
    <circle cx="144" cy="79" r="7" fill="#EF4444" fillOpacity="0.35" />
    <rect x="172" y="69" width="54" height="20" rx="10" fill="#FEF2F2" stroke="#DC2626" strokeWidth="1.2" />
    <text x="199" y="83" textAnchor="middle" fill="#DC2626" fontSize="11" fontWeight="600" fontFamily="system-ui, sans-serif">2 - 1</text>
  </svg>
);

const CouponsIllustration = () => (
  <svg viewBox="0 0 280 120" className="w-full h-28 sm:h-32" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="264" height="104" rx="20" fill="#FEF2F2" />
    <path d="M52 24h176a12 12 0 0 1 12 12v14a10 10 0 0 0 0 20v14a12 12 0 0 1-12 12H52a12 12 0 0 1-12-12V70a10 10 0 0 0 0-20V36a12 12 0 0 1 12-12Z" fill="#FFFFFF" stroke="#FCA5A5" strokeWidth="1.5" />
    <line x1="176" y1="32" x2="176" y2="88" stroke="#FCA5A5" strokeWidth="1.5" strokeDasharray="4 4" />
    <rect x="58" y="40" width="96" height="8" rx="4" fill="#DC2626" fillOpacity="0.18" />
    <rect x="58" y="56" width="76" height="8" rx="4" fill="#E5E7EB" />
    <rect x="58" y="72" width="102" height="8" rx="4" fill="#FCA5A5" fillOpacity="0.6" />
    <rect x="190" y="42" width="38" height="36" rx="10" fill="#DC2626" />
    <path d="M201 60l5 5 11-11" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const ResultsIllustration = () => (
  <svg viewBox="0 0 280 120" className="w-full h-28 sm:h-32" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="264" height="104" rx="20" fill="#FEF2F2" />
    <rect x="44" y="20" width="192" height="80" rx="16" fill="#FFFFFF" stroke="#FCA5A5" strokeWidth="1.5" />
    <rect x="60" y="34" width="110" height="10" rx="5" fill="#E5E7EB" />
    <rect x="178" y="31" width="44" height="16" rx="8" fill="#DC2626" />
    <circle cx="200" cy="39" r="3" fill="#FFFFFF" />
    <rect x="60" y="56" width="96" height="10" rx="5" fill="#E5E7EB" />
    <rect x="178" y="53" width="44" height="16" rx="8" fill="#FEE2E2" />
    <rect x="188" y="59" width="24" height="4" rx="2" fill="#DC2626" />
    <rect x="60" y="78" width="104" height="10" rx="5" fill="#FCA5A5" fillOpacity="0.5" />
    <rect x="178" y="75" width="44" height="16" rx="8" fill="#DC2626" fillOpacity="0.16" />
    <path d="M194 83l4 4 8-8" stroke="#DC2626" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const MenuIllustration = () => (
  <svg viewBox="0 0 280 120" className="w-full h-28 sm:h-32" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="264" height="104" rx="20" fill="#FEF2F2" />
    <rect x="42" y="18" width="114" height="84" rx="16" fill="#FFFFFF" stroke="#FCA5A5" strokeWidth="1.5" />
    <rect x="56" y="32" width="18" height="3" rx="1.5" fill="#DC2626" />
    <rect x="56" y="38" width="18" height="3" rx="1.5" fill="#DC2626" />
    <rect x="56" y="44" width="18" height="3" rx="1.5" fill="#DC2626" />
    <rect x="56" y="58" width="84" height="8" rx="4" fill="#FEE2E2" />
    <rect x="56" y="72" width="68" height="8" rx="4" fill="#E5E7EB" />
    <rect x="56" y="86" width="76" height="8" rx="4" fill="#DC2626" fillOpacity="0.2" />
    <circle cx="204" cy="60" r="28" fill="#FFFFFF" stroke="#FCA5A5" strokeWidth="1.5" />
    <circle cx="204" cy="60" r="10" stroke="#DC2626" strokeWidth="3" />
    <path d="M204 42v6M204 72v6M186 60h6M216 60h6M191 47l4 4M213 69l4 4M217 47l-4 4M195 69l-4 4" stroke="#DC2626" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

const CongratsIllustration = () => (
  <svg viewBox="0 0 280 120" className="w-full h-28 sm:h-32" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="264" height="104" rx="20" fill="#FEF2F2" />
    <circle cx="140" cy="60" r="38" fill="#FEE2E2" />
    <circle cx="140" cy="60" r="28" fill="#DC2626" />
    <path d="M126 60l9 9 19-19" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="80" cy="36" r="5" fill="#DC2626" />
    <circle cx="202" cy="34" r="4" fill="#EF4444" />
    <circle cx="68" cy="82" r="4" fill="#F87171" />
    <circle cx="212" cy="80" r="6" fill="#DC2626" fillOpacity="0.45" />
    <path d="M98 28l3 6 6 1-4 4 1 6-6-3-6 3 1-6-4-4 6-1 3-6Z" fill="#DC2626" fillOpacity="0.7" />
    <path d="M186 78l2.5 5 5 .8-3.6 3.5.8 5-4.7-2.5-4.7 2.5.8-5-3.6-3.5 5-.8 2.5-5Z" fill="#EF4444" />
  </svg>
);

const GUIDE_STEPS: GuideStep[] = [
  {
    id: 'welcome',
    label: 'Bienvenue',
    title: 'Bienvenue sur DENJXZ12 BET',
    description:
      'Découvrez en quelques étapes simples comment naviguer dans l’application, consulter les matchs du jour, lire les analyses et suivre vos coupons.',
    tip: 'Vous pouvez passer ce guide ou le revoir plus tard depuis le menu.',
    targetTab: 'home',
    illustration: WelcomeIllustration,
  },
  {
    id: 'matches',
    label: 'Matchs',
    title: 'Découvrir les matchs',
    description:
      'Depuis l’onglet Football en bas de l’écran, retrouvez les matchs du jour, les filtres en direct et la recherche par équipe ou championnat. Les onglets FIFA et SEGA sont juste à côté.',
    tip: 'Appuyez sur l’étoile d’un match pour l’ajouter à vos favoris.',
    selectors: ['[data-tour="nav-home"]'],
    targetTab: 'home',
    illustration: MatchesIllustration,
  },
  {
    id: 'analysis',
    label: 'Analyse',
    title: "Comprendre l'espace d'analyse",
    description:
      'Sur chaque carte de match, le bouton « VOIR L’ANALYSE » ouvre la fiche complète avec quatre rubriques : Analyse, Pronostics, Résultats et Coupons.',
    tip: 'Tout est regroupé pour comparer les équipes rapidement sur mobile.',
    selectors: ['[data-tour="match-analysis-btn"]', '[data-tour="matches-deck"]', '[data-tour="nav-home"]'],
    targetTab: 'home',
    scrollSelector: '[data-tour="match-analysis-btn"]',
    illustration: AnalysisIllustration,
  },
  {
    id: 'stats',
    label: 'Statistiques',
    title: 'Consulter les statistiques et pronostics',
    description:
      'Le bouton Face-à-face à droite de chaque match et l’espace Analyse présentent les probabilités 1 / Nul / 2, le score exact probable, la forme récente et les moyennes de buts.',
    tip: 'Les prévisions s’appuient sur les données statistiques réelles du match.',
    selectors: ['[data-tour="match-stats-btn"]', '[data-tour="match-analysis-btn"]', '[data-tour="nav-home"]'],
    targetTab: 'home',
    scrollSelector: '[data-tour="match-stats-btn"]',
    illustration: StatsIllustration,
  },
  {
    id: 'coupons',
    label: 'Coupons',
    title: 'Découvrir les coupons',
    description:
      'Ouvrez l’onglet Coupons pour consulter les tickets combinés avec les équipes, les cotes, la confiance, le statut et les codes de réservation disponibles (1xBet et Paripesa).',
    tip: 'Vous pouvez partager un coupon ou afficher son image en un appui.',
    selectors: ['[data-tour="nav-coupon"]'],
    targetTab: 'home',
    illustration: CouponsIllustration,
  },
  {
    id: 'results',
    label: 'Résultats',
    title: 'Comprendre les résultats',
    description:
      'L’onglet Historique affiche les matchs terminés, les scores officiels et les statuts GAGNÉ ou PERDU. Utilisez le sélecteur de mois et d’année pour parcourir les archives.',
    tip: 'Filtrez facilement par statut ou par compétition.',
    selectors: ['[data-tour="nav-history"]'],
    targetTab: 'home',
    illustration: ResultsIllustration,
  },
  {
    id: 'menu',
    label: 'Menu',
    title: 'Découvrir le menu et les paramètres',
    description:
      'Touchez le bouton Menu en haut à gauche pour accéder aux Championnats, à l’Analyse IA, aux Favoris, au thème clair/sombre, à la langue, aux alertes et à l’installation de l’application.',
    tip: 'Vous y trouverez aussi « Guide de l’application » pour revoir ce tutoriel.',
    selectors: ['[data-tour="menu-button"]'],
    targetTab: 'home',
    illustration: MenuIllustration,
  },
];

export const InteractiveUserGuide: React.FC<InteractiveUserGuideProps> = ({
  isOpen,
  onClose,
  onComplete,
  onNavigateTab,
  userName,
}) => {
  const prefersReduced = useReducedMotion();
  const [stepIndex, setStepIndex] = useState(0);
  const [isCongrats, setIsCongrats] = useState(false);
  const [spotlightRect, setSpotlightRect] = useState<SpotlightRect | null>(null);
  const [viewportHeight, setViewportHeight] = useState<number>(
    typeof window !== 'undefined' ? window.innerHeight : 720
  );

  // Réinitialiser proprement à chaque ouverture
  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
      setIsCongrats(false);
      setSpotlightRect(null);
      onNavigateTab?.('home');
    }
  }, [isOpen, onNavigateTab]);

  // Fermer avec Échap
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const currentStep = GUIDE_STEPS[stepIndex];

  const findVisibleTarget = useCallback((selectors?: string[]): HTMLElement | null => {
    if (!selectors || typeof document === 'undefined') return null;
    for (const sel of selectors) {
      const nodes = document.querySelectorAll<HTMLElement>(sel);
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i];
        const rect = el.getBoundingClientRect();
        if (rect.width > 4 && rect.height > 4) {
          return el;
        }
      }
    }
    return null;
  }, []);

  const updateSpotlight = useCallback(() => {
    if (!isOpen || isCongrats) {
      setSpotlightRect(null);
      return;
    }
    if (typeof window !== 'undefined') {
      setViewportHeight(window.innerHeight);
    }
    const target = findVisibleTarget(currentStep?.selectors);
    if (!target) {
      setSpotlightRect(null);
      return;
    }
    const r = target.getBoundingClientRect();
    const pad = 6;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.max(4, r.left - pad);
    const top = Math.max(4, r.top - pad);
    const right = Math.min(vw - 4, r.right + pad);
    const bottom = Math.min(vh - 4, r.bottom + pad);
    setSpotlightRect({
      top,
      left,
      width: Math.max(24, right - left),
      height: Math.max(24, bottom - top),
    });
  }, [isOpen, isCongrats, currentStep, findVisibleTarget]);

  // Défilement doux uniquement si le bouton réel ciblé est hors écran
  useEffect(() => {
    if (!isOpen || isCongrats) return;
    if (currentStep.targetTab) {
      onNavigateTab?.(currentStep.targetTab);
    }
    const scrollTarget = currentStep.scrollSelector
      ? findVisibleTarget([currentStep.scrollSelector])
      : null;
    if (scrollTarget) {
      const r = scrollTarget.getBoundingClientRect();
      if (r.top < 80 || r.bottom > window.innerHeight - 90) {
        try {
          scrollTarget.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' });
        } catch {
          // ignore scroll failures
        }
      }
    }

    const t1 = window.setTimeout(updateSpotlight, 120);
    const t2 = window.setTimeout(updateSpotlight, 420);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isOpen, isCongrats, stepIndex, currentStep, findVisibleTarget, updateSpotlight, onNavigateTab, prefersReduced]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updateSpotlight();
    window.addEventListener('resize', updateSpotlight);
    window.addEventListener('scroll', updateSpotlight, true);
    return () => {
      window.removeEventListener('resize', updateSpotlight);
      window.removeEventListener('scroll', updateSpotlight, true);
    };
  }, [isOpen, updateSpotlight]);

  if (!isOpen) return null;

  const totalSteps = GUIDE_STEPS.length;
  const progressPercent = isCongrats
    ? 100
    : Math.round(((stepIndex + 1) / totalSteps) * 100);

  // Positionner la carte pour ne JAMAIS masquer le bouton mis en évidence
  let verticalAlignmentClass = 'items-center';
  if (!isCongrats && spotlightRect) {
    const targetCenterY = spotlightRect.top + spotlightRect.height / 2;
    if (targetCenterY > viewportHeight * 0.56) {
      verticalAlignmentClass = 'items-start pt-16 sm:pt-20';
    } else if (targetCenterY < viewportHeight * 0.42) {
      verticalAlignmentClass = 'items-end pb-20 sm:pb-12';
    } else {
      verticalAlignmentClass = 'items-end pb-20 sm:pb-10';
    }
  }

  const handleNext = () => {
    if (stepIndex < totalSteps - 1) {
      setStepIndex((prev) => prev + 1);
    } else {
      setIsCongrats(true);
      setSpotlightRect(null);
    }
  };

  const handlePrev = () => {
    if (isCongrats) {
      setIsCongrats(false);
      setStepIndex(totalSteps - 1);
      return;
    }
    if (stepIndex > 0) {
      setStepIndex((prev) => prev - 1);
    }
  };

  const handleSkip = () => {
    onClose();
  };

  const handleFinish = () => {
    onComplete();
  };

  const Illustration = isCongrats ? CongratsIllustration : currentStep.illustration;

  return (
    <div
      className="fixed inset-0 z-[70] pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Guide interactif DENJXZ12 BET"
    >
      {/* Voile assombri avec ouverture autour du vrai bouton (ou voile uni sans cible) */}
      {spotlightRect ? (
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={{
            top: spotlightRect.top,
            left: spotlightRect.left,
            width: spotlightRect.width,
            height: spotlightRect.height,
          }}
          transition={
            prefersReduced
              ? { duration: 0.05 }
              : { type: 'spring', stiffness: 320, damping: 32 }
          }
          className="fixed rounded-2xl pointer-events-none"
          style={{
            boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.62)',
            zIndex: 71,
          }}
        >
          {/* Halo rouge discret autour du vrai bouton */}
          <motion.div
            animate={
              prefersReduced
                ? undefined
                : { opacity: [0.55, 1, 0.55], scale: [1, 1.045, 1] }
            }
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
            className="w-full h-full rounded-2xl border-[2.5px] border-red-500 shadow-[0_0_0_5px_rgba(220,38,38,0.22),0_0_24px_rgba(220,38,38,0.45)]"
          />
        </motion.div>
      ) : (
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReduced ? 0.05 : 0.22 }}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
          style={{ zIndex: 71 }}
        />
      )}

      {/* Carte du guide : interface blanche et rouge, texte grand et aéré */}
      <div
        className={`fixed inset-0 flex justify-center px-3 sm:px-4 pointer-events-none ${verticalAlignmentClass}`}
        style={{ zIndex: 72 }}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={isCongrats ? 'congrats' : currentStep.id}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: prefersReduced ? 0.05 : 0.24, ease: 'easeOut' }}
            className="pointer-events-auto w-full max-w-[440px] max-h-[82dvh] overflow-y-auto bg-white text-slate-800 rounded-3xl border border-red-200 shadow-[0_24px_60px_rgba(15,23,42,0.32)] flex flex-col"
          >
            {/* Bandeau supérieur rouge fin */}
            <div className="h-1.5 w-full bg-red-100 rounded-t-3xl overflow-hidden shrink-0">
              <motion.div
                className="h-full bg-red-600"
                initial={false}
                animate={{ width: `${progressPercent}%` }}
                transition={{ duration: prefersReduced ? 0.05 : 0.35, ease: 'easeOut' }}
              />
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              {/* En-tête compact + compteur + fermer */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-red-600 tracking-wide">
                  {isCongrats
                    ? 'Guide terminé'
                    : `Étape ${stepIndex + 1} sur ${totalSteps} · ${currentStep.label}`}
                </span>
                <button
                  type="button"
                  onClick={handleSkip}
                  aria-label="Fermer le guide"
                  className="w-9 h-9 rounded-full bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center transition shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Illustration moderne blanc & rouge */}
              <div className="overflow-hidden rounded-2xl">
                <Illustration />
              </div>

              {/* Titre et texte de grande taille sans gras excessif */}
              {isCongrats ? (
                <div className="space-y-3 text-center pt-1">
                  <h2 className="text-2xl font-semibold text-red-700 leading-snug tracking-tight">
                    Bravo{userName ? `, ${userName}` : ''} !
                  </h2>
                  <p className="text-[16px] sm:text-[17px] font-normal text-slate-700 leading-relaxed">
                    Félicitations ! Vous connaissez maintenant les principales fonctionnalités de DENJXZ12 BET. Profitez pleinement de votre expérience !
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <h2 className="text-[22px] sm:text-2xl font-semibold text-red-700 leading-snug tracking-tight">
                    {currentStep.title}
                  </h2>
                  <p className="text-[15px] sm:text-[16px] font-normal text-slate-700 leading-relaxed">
                    {currentStep.description}
                  </p>
                  {currentStep.tip && (
                    <div className="mt-2 rounded-2xl bg-red-50 border border-red-100 px-3.5 py-2.5 text-[14px] font-normal text-red-800 leading-snug">
                      {currentStep.tip}
                    </div>
                  )}
                </div>
              )}

              {/* Points d'avancement discrets */}
              <div className="flex items-center justify-center gap-1.5 pt-1" aria-hidden="true">
                {GUIDE_STEPS.map((s, idx) => (
                  <span
                    key={s.id}
                    className={`h-2 rounded-full transition-all duration-300 ${
                      !isCongrats && idx === stepIndex
                        ? 'w-7 bg-red-600'
                        : isCongrats || idx < stepIndex
                        ? 'w-2.5 bg-red-400'
                        : 'w-2 bg-red-100'
                    }`}
                  />
                ))}
              </div>

              {/* Boutons obligatoires : Précédent, Suivant, Passer le guide, Terminer */}
              <div className="pt-2 space-y-2.5">
                {isCongrats ? (
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      type="button"
                      onClick={handlePrev}
                      className="min-h-[48px] px-4 py-2.5 rounded-2xl border border-red-200 bg-white hover:bg-red-50 text-red-700 text-[15px] font-medium flex items-center justify-center gap-1.5 transition"
                    >
                      <ChevronLeft className="w-4 h-4 shrink-0" />
                      <span>Précédent</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleFinish}
                      className="flex-1 min-h-[48px] px-5 py-2.5 rounded-2xl bg-red-600 hover:bg-red-700 text-white text-[15px] font-medium flex items-center justify-center gap-2 shadow-sm transition active:scale-[0.99]"
                    >
                      <Check className="w-4 h-4 shrink-0" />
                      <span>Terminer</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handlePrev}
                        disabled={stepIndex === 0}
                        className="min-h-[48px] px-4 py-2.5 rounded-2xl border border-red-200 bg-white hover:bg-red-50 text-red-700 text-[15px] font-medium flex items-center justify-center gap-1 transition disabled:opacity-40 disabled:pointer-events-none"
                      >
                        <ChevronLeft className="w-4 h-4 shrink-0" />
                        <span>Précédent</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleNext}
                        className="flex-1 min-h-[48px] px-5 py-2.5 rounded-2xl bg-red-600 hover:bg-red-700 text-white text-[15px] font-medium flex items-center justify-center gap-1.5 shadow-sm transition active:scale-[0.99]"
                      >
                        <span>Suivant</span>
                        <ChevronRight className="w-4 h-4 shrink-0" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleSkip}
                      className="w-full min-h-[40px] rounded-xl text-[14px] font-normal text-slate-500 hover:text-red-700 hover:bg-red-50/60 transition"
                    >
                      Passer le guide
                    </button>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};
