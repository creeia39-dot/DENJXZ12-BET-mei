import React, { useEffect, useState, useCallback, useRef } from 'react';
import { motion, AnimatePresence, MotionConfig, useReducedMotion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import {
  Mail,
  Lock,
  User,
  Phone,
  AlertCircle,
  MessageCircle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  ShieldAlert,
  Trophy,
  BarChart3,
  History,
  BellRing,
  Compass,
  X,
  CheckCircle2,
  Calendar,
  LogIn,
  UserPlus,
} from 'lucide-react';
import { ADMIN_WHATSAPP_URL } from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { PWAInstallModal } from './PWAInstallModal';
import { PWAInstallBanner } from './PWAInstallBanner';
import { OPENING_LOGO_SRC } from './OpeningSplashScreen';

const AGE_VERIFICATION_STORAGE_KEY = 'denjxz12_age_verified_v1';
const LEGAL_AGE_MINIMUM = 18;
const CAROUSEL_INTERVAL_MS = 4800;
const FALLBACK_LOGO_SRC = '/icon-192.png';
const SWIPE_THRESHOLD_PX = 42;

type AgeGateStatus = 'pending' | 'confirmed' | 'denied';

interface FeatureSlide {
  id: string;
  shortLabel: string;
  eyebrow: string;
  title: string;
  description: string;
  highlights: string[];
  icon: React.ComponentType<{ className?: string }>;
  iconBgClass: string;
}

const FEATURE_SLIDES: FeatureSlide[] = [
  {
    id: 'matches',
    shortLabel: 'Matchs',
    eyebrow: 'Matchs & Calendrier',
    title: 'Suivez les rencontres de football du jour',
    description:
      'Consultez en un coup d’œil les matchs en direct, à venir et terminés avec les horaires et les scores actualisés.',
    highlights: [
      'Sections organisées : en direct, avant-match et terminés',
      'Accès rapide aux championnats suivis',
      'Navigation fluide pensée pour Android',
    ],
    icon: Trophy,
    iconBgClass: 'bg-teal-50 text-teal-600 border-teal-200',
  },
  {
    id: 'analytics',
    shortLabel: 'Analyses',
    eyebrow: 'Analyses Statistiques',
    title: 'Des indicateurs clairs avant chaque match',
    description:
      'Explorez la forme récente, les confrontations directes, les performances à domicile ou à l’extérieur et les absences signalées.',
    highlights: [
      'Comparaison objective des équipes',
      'Scores indicatifs et tendances statistiques',
      'Aucune garantie de gain : approche responsable',
    ],
    icon: BarChart3,
    iconBgClass: 'bg-emerald-50 text-emerald-600 border-emerald-200',
  },
  {
    id: 'notifications',
    shortLabel: 'Alertes',
    eyebrow: 'Alertes Android',
    title: 'Notifications flottantes DENJXZ12 BET',
    description:
      'Recevez les alertes configurables sur votre appareil dès que de nouveaux matchs ou analyses sont publiés.',
    highlights: [
      'Sonnerie et vibration personnalisables',
      'Logo officiel DENJXZ12 BET sur chaque alerte',
      'Ouverture directe de la page concernée',
    ],
    icon: BellRing,
    iconBgClass: 'bg-cyan-50 text-cyan-600 border-cyan-200',
  },
  {
    id: 'history',
    shortLabel: 'Historique',
    eyebrow: 'Coupons & Suivi',
    title: 'Historique réel et résultats archivés',
    description:
      'Retrouvez l’historique mensuel des rencontres terminées ainsi que vos sélections organisées dans une interface claire.',
    highlights: [
      'Résultats finaux classés mois par mois',
      'Filtres par statut et par compétition',
      'Lecture rapide sur smartphone et ordinateur',
    ],
    icon: History,
    iconBgClass: 'bg-teal-50 text-teal-600 border-teal-200',
  },
  {
    id: 'tools',
    shortLabel: 'Outils',
    eyebrow: 'Aide à la Décision',
    title: 'Outils dédiés aux probabilités et à la gestion',
    description:
      'Utilisez nos modules informatifs pour mieux évaluer les paliers, les multiplicateurs et votre budget de jeu.',
    highlights: [
      'Assistant stratégique Fortune Pomme en FCFA',
      'Suivi des sources statistiques Crash disponibles',
      'Rappels permanents sur les jeux aléatoires (RNG)',
    ],
    icon: Compass,
    iconBgClass: 'bg-emerald-50 text-emerald-600 border-emerald-200',
  },
];

function computeExactAge(isoDate: string): number | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return null;
  const birth = new Date(y, m - 1, d);
  if (
    birth.getFullYear() !== y ||
    birth.getMonth() !== m - 1 ||
    birth.getDate() !== d
  ) {
    return null;
  }
  const today = new Date();
  if (birth > today || y < 1900) return null;
  let age = today.getFullYear() - y;
  const monthDiff = today.getMonth() - (m - 1);
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age -= 1;
  }
  return age;
}

function readStoredAgeStatus(): AgeGateStatus {
  if (typeof window === 'undefined') return 'pending';
  try {
    const val = window.localStorage.getItem(AGE_VERIFICATION_STORAGE_KEY);
    if (val === 'confirmed' || val === 'denied') return val;
  } catch {
    // Stockage indisponible : demander la vérification
  }
  return 'pending';
}

function persistAgeStatus(status: AgeGateStatus): void {
  if (typeof window === 'undefined') return;
  try {
    if (status === 'pending') {
      window.localStorage.removeItem(AGE_VERIFICATION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(AGE_VERIFICATION_STORAGE_KEY, status);
    }
  } catch {
    // Ignorer les erreurs de quota stockage
  }
}

export const AuthGateView: React.FC = () => {
  const { login, register, loginWithGoogle } = useAuth();
  const prefersReducedMotion = useReducedMotion();

  const [logoSrc, setLogoSrc] = useState<string>(OPENING_LOGO_SRC);
  const [showInstallModal, setShowInstallModal] = useState<boolean>(false);

  // Carrousel automatique avec support tactile
  const [activeSlideIndex, setActiveSlideIndex] = useState<number>(0);
  const [isCarouselPaused, setIsCarouselPaused] = useState<boolean>(false);
  const swipeStartXRef = useRef<number | null>(null);

  // Vérification de l'âge légal (18+)
  const [ageStatus, setAgeStatus] = useState<AgeGateStatus>(() => readStoredAgeStatus());
  const [showAgeModal, setShowAgeModal] = useState<boolean>(false);
  const [pendingAuthAction, setPendingAuthAction] = useState<'register' | 'login' | null>(null);
  const [birthDate, setBirthDate] = useState<string>('');
  const [ageError, setAgeError] = useState<string | null>(null);

  // Fenêtre unique d'authentification (jamais deux formulaires en parallèle)
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'register' | 'login'>('register');

  // Champs du formulaire
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [name, setName] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [legalAgeChecked, setLegalAgeChecked] = useState<boolean>(false);

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Connexion Google rapide
  const [googleEmailInput, setGoogleEmailInput] = useState<string>('');
  const [showGooglePrompt, setShowGooglePrompt] = useState<boolean>(false);

  const autoPlayActive = !isCarouselPaused && !prefersReducedMotion && !showAuthModal && !showAgeModal;

  // Défilement automatique du carrousel
  useEffect(() => {
    if (!autoPlayActive) return;
    const timer = window.setInterval(() => {
      setActiveSlideIndex((prev) => (prev + 1) % FEATURE_SLIDES.length);
    }, CAROUSEL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [autoPlayActive, activeSlideIndex]);

  // Fermeture clavier (Escape) pour les modales
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showAuthModal) setShowAuthModal(false);
        if (showAgeModal) {
          setShowAgeModal(false);
          setPendingAuthAction(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showAuthModal, showAgeModal]);

  // Verrouiller le scroll arrière-plan quand une modale est ouverte
  useEffect(() => {
    if (!showAuthModal && !showAgeModal) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [showAuthModal, showAgeModal]);

  const handlePrevSlide = useCallback(() => {
    setActiveSlideIndex((prev) => (prev - 1 + FEATURE_SLIDES.length) % FEATURE_SLIDES.length);
  }, []);

  const handleNextSlide = useCallback(() => {
    setActiveSlideIndex((prev) => (prev + 1) % FEATURE_SLIDES.length);
  }, []);

  const handleTouchStart = (e: React.TouchEvent) => {
    swipeStartXRef.current = e.touches[0]?.clientX ?? null;
    setIsCarouselPaused(true);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const startX = swipeStartXRef.current;
    const endX = e.changedTouches[0]?.clientX ?? null;
    swipeStartXRef.current = null;
    setIsCarouselPaused(false);
    if (startX === null || endX === null) return;
    const delta = endX - startX;
    if (delta <= -SWIPE_THRESHOLD_PX) {
      handleNextSlide();
    } else if (delta >= SWIPE_THRESHOLD_PX) {
      handlePrevSlide();
    }
  };

  const openAuthWithAgeCheck = useCallback(
    (tab: 'register' | 'login') => {
      setError(null);
      setAgeError(null);
      setShowGooglePrompt(false);

      if (ageStatus === 'denied') {
        return;
      }

      if (ageStatus === 'confirmed') {
        setActiveTab(tab);
        setShowAuthModal(true);
        return;
      }

      setPendingAuthAction(tab);
      setShowAgeModal(true);
    },
    [ageStatus]
  );

  const handleVerifyBirthDate = (e: React.FormEvent) => {
    e.preventDefault();
    setAgeError(null);

    const calculatedAge = computeExactAge(birthDate);
    if (calculatedAge === null) {
      setAgeError('Veuillez saisir une date de naissance valide.');
      return;
    }

    if (calculatedAge < LEGAL_AGE_MINIMUM) {
      setAgeStatus('denied');
      persistAgeStatus('denied');
      setShowAgeModal(false);
      setShowAuthModal(false);
      setPendingAuthAction(null);
      return;
    }

    setAgeStatus('confirmed');
    persistAgeStatus('confirmed');
    setLegalAgeChecked(true);
    setShowAgeModal(false);

    if (pendingAuthAction) {
      setActiveTab(pendingAuthAction);
      setShowAuthModal(true);
      setPendingAuthAction(null);
    }
  };

  const handleDeclareMinor = () => {
    setAgeStatus('denied');
    persistAgeStatus('denied');
    setShowAgeModal(false);
    setShowAuthModal(false);
    setPendingAuthAction(null);
  };

  const handleResetAgeCheck = () => {
    setAgeStatus('pending');
    persistAgeStatus('pending');
    setBirthDate('');
    setAgeError(null);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (ageStatus !== 'confirmed' || !legalAgeChecked) {
      setError(
        `Vous devez confirmer avoir au moins ${LEGAL_AGE_MINIMUM} ans (âge légal applicable) pour créer un compte.`
      );
      return;
    }
    if (!name.trim()) {
      setError('Veuillez renseigner votre nom complet.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Veuillez renseigner une adresse email valide.');
      return;
    }
    if (!password || password.length < 4) {
      setError('Le mot de passe doit contenir au moins 4 caractères.');
      return;
    }

    setIsSubmitting(true);
    try {
      const phoneInfo = phone ? phone.trim() : '';
      const res = await register(email.trim(), password, name.trim(), phoneInfo);
      if (!res.success) {
        setError(res.error || 'Impossible de créer le compte.');
      } else {
        setShowAuthModal(false);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'enregistrement.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (ageStatus !== 'confirmed') {
      setShowAuthModal(false);
      setPendingAuthAction('login');
      setShowAgeModal(true);
      return;
    }
    if (!email.trim() || !password) {
      setError('Veuillez renseigner votre adresse e-mail et votre mot de passe.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await login(email.trim(), password);
      if (!res.success) {
        setError(res.error || 'Identifiants invalides. Vérifiez votre email et mot de passe.');
      } else {
        setShowAuthModal(false);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur de connexion.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async (emailToUse?: string) => {
    setError(null);

    if (ageStatus !== 'confirmed') {
      setShowAuthModal(false);
      setPendingAuthAction(activeTab);
      setShowAgeModal(true);
      return;
    }

    const targetEmail = (emailToUse || googleEmailInput || email).trim();
    if (!targetEmail || !targetEmail.includes('@')) {
      setError('Veuillez renseigner votre adresse e-mail Google.');
      return;
    }

    setIsSubmitting(true);
    try {
      const targetName = name.trim() || targetEmail.split('@')[0];

      const res = await loginWithGoogle(targetEmail, targetName);
      if (!res.success) {
        setError(res.error || 'Erreur de connexion Google.');
      } else {
        setShowAuthModal(false);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur Google Sign-in.');
    } finally {
      setIsSubmitting(false);
      setShowGooglePrompt(false);
    }
  };

  const activeSlide = FEATURE_SLIDES[activeSlideIndex];
  const ActiveSlideIcon = activeSlide.icon;
  const quickPreviewSlides = FEATURE_SLIDES.slice(0, 3);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#020817] text-slate-100 flex flex-col relative overflow-x-hidden selection:bg-teal-400 selection:text-slate-950">
        {/* Effets lumineux bleu nuit & vert turquoise (animations GPU fluides) */}
        <div className="pointer-events-none fixed inset-0 overflow-hidden z-0" aria-hidden="true">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,#07224a_0%,#020817_56%,#01040c_100%)]" />
          <div
            className="absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(45,212,191,0.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(45,212,191,0.5) 1px, transparent 1px)',
              backgroundSize: '48px 48px',
            }}
          />
          <motion.div
            animate={
              prefersReducedMotion
                ? undefined
                : { x: [0, 28, 0], y: [0, -20, 0], opacity: [0.28, 0.42, 0.28] }
            }
            transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute -top-28 -left-24 w-[420px] h-[420px] rounded-full bg-teal-400/35 blur-[110px]"
          />
          <motion.div
            animate={
              prefersReducedMotion
                ? undefined
                : { x: [0, -26, 0], y: [0, 22, 0], opacity: [0.24, 0.36, 0.24] }
            }
            transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute top-1/3 -right-28 w-[440px] h-[440px] rounded-full bg-sky-500/30 blur-[120px]"
          />
          <motion.div
            animate={
              prefersReducedMotion
                ? undefined
                : { scale: [1, 1.1, 1], opacity: [0.18, 0.3, 0.18] }
            }
            transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute -bottom-32 left-1/4 w-[460px] h-[460px] rounded-full bg-emerald-400/25 blur-[125px]"
          />
        </div>

        {/* En-tête compact avec bouton Connexion bien visible en haut à droite */}
        <header className="sticky top-0 z-30 border-b border-teal-400/25 bg-[#020817]/82 backdrop-blur-xl">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-2xl p-[2px] bg-gradient-to-tr from-teal-400 via-cyan-300 to-emerald-400 shadow-lg shadow-teal-500/30 shrink-0">
                <img
                  src={logoSrc}
                  onError={() => {
                    if (logoSrc !== FALLBACK_LOGO_SRC) setLogoSrc(FALLBACK_LOGO_SRC);
                  }}
                  alt="Logo officiel DENJXZ12 BET"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover rounded-[14px]"
                />
              </div>
              <div className="min-w-0">
                <span className="font-black text-lg sm:text-xl tracking-tight text-white leading-none block truncate">
                  DENJXZ12 <span className="text-teal-300">BET</span>
                </span>
                <span className="text-[11px] font-medium text-sky-200/75 block truncate">
                  Football · Analyses · Alertes
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden sm:block">
                <PWAInstallButton
                  onOpenInstallModal={() => setShowInstallModal(true)}
                  label="Installer"
                />
              </div>
              <button
                type="button"
                onClick={() => openAuthWithAgeCheck('login')}
                disabled={ageStatus === 'denied'}
                className="min-h-[44px] px-4 rounded-xl border-2 border-teal-400 bg-teal-400/15 hover:bg-teal-400/25 active:scale-[0.98] text-white font-bold text-sm flex items-center gap-2 whitespace-nowrap transition disabled:opacity-40 disabled:cursor-not-allowed shadow-[0_0_24px_-6px_rgba(45,212,191,0.5)]"
              >
                <LogIn className="w-4 h-4 text-teal-300 shrink-0" />
                <span>Connexion</span>
              </button>
            </div>
          </div>
        </header>

        <PWAInstallModal
          isOpen={showInstallModal}
          onClose={() => setShowInstallModal(false)}
        />
        <PWAInstallBanner onOpenManualGuide={() => setShowInstallModal(true)} />

        {/* Contenu principal : présentation verticale Android & 2 colonnes équilibrées desktop */}
        <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-9 lg:py-12 flex flex-col justify-center">
          {/* Écran de blocage strict si l'utilisateur a indiqué être mineur */}
          {ageStatus === 'denied' ? (
            <motion.section
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="max-w-lg mx-auto w-full bg-white text-slate-900 rounded-3xl border-2 border-rose-400 p-6 sm:p-8 shadow-2xl shadow-rose-950/35 text-center space-y-5"
            >
              <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
                  Accès interdit aux mineurs
                </h1>
                <p className="text-sm leading-relaxed text-slate-600">
                  Conformément à la législation applicable, les fonctionnalités de paris sportifs et
                  de jeux d’argent sont strictement réservées aux personnes majeures (
                  {LEGAL_AGE_MINIMUM} ans et plus).
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600 leading-relaxed">
                L’inscription, la connexion et l’accès aux analyses de paris sont désactivés pour
                cette session.
              </div>
              <button
                type="button"
                onClick={handleResetAgeCheck}
                className="min-h-[44px] w-full px-5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm transition"
              >
                Vérifier à nouveau ma date de naissance
              </button>
            </motion.section>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
              {/* Bloc identité DENJXZ12 BET */}
              <motion.section
                initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: 'easeOut' }}
                className="order-1 lg:col-span-6 space-y-5 text-center lg:text-left"
              >
                <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4">
                  <div className="relative shrink-0">
                    <motion.div
                      animate={
                        prefersReducedMotion ? undefined : { opacity: [0.45, 0.85, 0.45], scale: [0.98, 1.04, 0.98] }
                      }
                      transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                      className="absolute -inset-2.5 rounded-[28px] bg-gradient-to-tr from-teal-400/50 via-cyan-300/35 to-emerald-400/40 blur-xl"
                      aria-hidden="true"
                    />
                    <img
                      src={logoSrc}
                      onError={() => {
                        if (logoSrc !== FALLBACK_LOGO_SRC) setLogoSrc(FALLBACK_LOGO_SRC);
                      }}
                      alt="DENJXZ12 BET"
                      referrerPolicy="no-referrer"
                      className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-[22px] object-cover border-2 border-teal-400 shadow-2xl shadow-teal-950/70"
                    />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-bold uppercase tracking-[0.22em] text-teal-300">
                      Plateforme officielle
                    </p>
                    <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white leading-[1.06]">
                      DENJXZ12 <span className="text-teal-300">BET</span>
                    </h1>
                  </div>
                </div>

                <p className="text-sm sm:text-base text-sky-100/85 leading-relaxed max-w-xl mx-auto lg:mx-0">
                  Suivez les matchs de football du jour, des analyses statistiques documentées,
                  l’historique vérifié et les notifications flottantes Android dans un espace
                  sécurisé.
                </p>

                {/* Boutons d'action principaux sur desktop */}
                <div className="hidden lg:flex flex-row items-center gap-3 pt-1">
                  <motion.button
                    type="button"
                    whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                    onClick={() => openAuthWithAgeCheck('register')}
                    className="min-h-[54px] px-8 rounded-2xl bg-gradient-to-r from-teal-400 via-emerald-400 to-cyan-400 hover:brightness-105 text-[#02121f] font-black text-base flex items-center justify-center gap-2.5 shadow-[0_14px_38px_-10px_rgba(45,212,191,0.65)] whitespace-nowrap transition"
                  >
                    <UserPlus className="w-5 h-5 shrink-0" />
                    <span>Inscription</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </motion.button>

                  <button
                    type="button"
                    onClick={() => openAuthWithAgeCheck('login')}
                    className="min-h-[54px] px-6 rounded-2xl bg-white/8 hover:bg-white/14 active:scale-[0.98] border-2 border-teal-400/65 text-white font-bold text-sm flex items-center justify-center gap-2 whitespace-nowrap transition backdrop-blur-md"
                  >
                    <LogIn className="w-4 h-4 text-teal-300 shrink-0" />
                    <span>Se connecter</span>
                  </button>
                </div>

                {/* Bandeau desktop âge légal & support */}
                <div className="hidden lg:flex flex-col gap-3 max-w-xl">
                  <div className="rounded-2xl bg-[#071833]/85 border border-teal-400/35 px-4 py-3 flex items-center gap-3 text-left">
                    <div className="w-9 h-9 rounded-xl bg-teal-400/15 border border-teal-400/40 text-teal-300 flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-white">
                        {ageStatus === 'confirmed'
                          ? `Âge légal vérifié (${LEGAL_AGE_MINIMUM}+)`
                          : `Accès réservé aux ${LEGAL_AGE_MINIMUM} ans et plus`}
                      </p>
                      <p className="text-[11px] text-sky-100/75 leading-snug mt-0.5">
                        Vérification d’âge requise avant toute inscription ou connexion. Les jeux
                        d’argent comportent des risques.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <a
                      href={ADMIN_WHATSAPP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl bg-[#071A38] hover:bg-[#0D2752] border border-sky-400/30 text-sky-100 text-xs font-bold whitespace-nowrap transition"
                    >
                      <MessageCircle className="w-4 h-4 text-teal-300 shrink-0" />
                      <span>Support WhatsApp</span>
                    </a>
                  </div>
                </div>
              </motion.section>

              {/* Carrousel automatique : cartes blanches arrondies avec bordures vert turquoise */}
              <section
                className="order-2 lg:col-span-6 w-full max-w-xl mx-auto lg:max-w-none space-y-3.5"
                aria-label="Présentation des fonctionnalités de DENJXZ12 BET"
                onMouseEnter={() => setIsCarouselPaused(true)}
                onMouseLeave={() => setIsCarouselPaused(false)}
                onFocus={() => setIsCarouselPaused(true)}
                onBlur={() => setIsCarouselPaused(false)}
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
              >
                <div className="relative pt-2">
                  {/* Effet de profondeur avec carte blanche turquoise en arrière-plan */}
                  <div
                    className="pointer-events-none absolute top-0 left-4 right-4 bottom-3 rounded-3xl bg-white/85 border-2 border-teal-400/60 shadow-lg"
                    aria-hidden="true"
                  />

                  <div className="relative rounded-3xl bg-white text-slate-900 border-2 border-teal-400 shadow-[0_24px_64px_-16px_rgba(20,184,166,0.52)] p-5 sm:p-8 overflow-hidden min-h-[310px] sm:min-h-[350px] flex flex-col justify-between">
                    {/* Barre de progression turquoise synchronisée au défilement auto */}
                    <div
                      className="pointer-events-none absolute top-0 left-0 right-0 h-1.5 bg-teal-100 overflow-hidden"
                      aria-hidden="true"
                    >
                      {autoPlayActive ? (
                        <motion.div
                          key={`progress-${activeSlideIndex}`}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: CAROUSEL_INTERVAL_MS / 1000, ease: 'linear' }}
                          style={{ transformOrigin: '0% 50%' }}
                          className="h-full w-full bg-gradient-to-r from-teal-400 via-emerald-400 to-cyan-400"
                        />
                      ) : (
                        <div className="h-full w-full bg-gradient-to-r from-teal-400 via-emerald-400 to-cyan-400" />
                      )}
                    </div>

                    <div className="flex-1 flex flex-col">
                      <div className="flex items-center justify-between gap-3 mb-4">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-teal-700">
                          {activeSlide.eyebrow}
                        </span>
                        <span className="text-xs font-bold tabular-nums text-slate-400">
                          {String(activeSlideIndex + 1).padStart(2, '0')} /{' '}
                          {String(FEATURE_SLIDES.length).padStart(2, '0')}
                        </span>
                      </div>

                      <AnimatePresence mode="wait">
                        <motion.div
                          key={activeSlide.id}
                          initial={prefersReducedMotion ? false : { opacity: 0, x: 20 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={prefersReducedMotion ? undefined : { opacity: 0, x: -20 }}
                          transition={{ duration: 0.28, ease: 'easeOut' }}
                          className="flex-1 flex flex-col"
                        >
                          <div className="flex items-start gap-3.5 mb-3.5">
                            <div
                              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border flex items-center justify-center shrink-0 ${activeSlide.iconBgClass}`}
                            >
                              <ActiveSlideIcon className="w-6 h-6" />
                            </div>
                            <h2 className="text-lg sm:text-2xl font-black tracking-tight text-slate-900 leading-snug pt-0.5">
                              {activeSlide.title}
                            </h2>
                          </div>

                          <p className="text-sm text-slate-600 leading-relaxed mb-4">
                            {activeSlide.description}
                          </p>

                          <ul className="space-y-2 mt-auto">
                            {activeSlide.highlights.map((item) => (
                              <li
                                key={item}
                                className="flex items-start gap-2.5 text-[13px] sm:text-sm text-slate-800 font-medium"
                              >
                                <CheckCircle2 className="w-4 h-4 text-teal-500 shrink-0 mt-0.5" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </motion.div>
                      </AnimatePresence>
                    </div>

                    {/* Contrôles du carrousel */}
                    <div className="pt-4 mt-5 border-t border-slate-100 flex items-center justify-between gap-3">
                      <div
                        className="flex items-center gap-1"
                        role="tablist"
                        aria-label="Diapositives de présentation"
                      >
                        {FEATURE_SLIDES.map((slide, idx) => {
                          const isActive = idx === activeSlideIndex;
                          return (
                            <button
                              key={slide.id}
                              type="button"
                              role="tab"
                              aria-selected={isActive}
                              aria-label={`Afficher ${slide.eyebrow}`}
                              onClick={() => setActiveSlideIndex(idx)}
                              className="min-h-[36px] px-1 flex items-center justify-center"
                            >
                              <span
                                className={`block h-2 rounded-full transition-all duration-300 ${
                                  isActive
                                    ? 'w-7 bg-teal-500'
                                    : 'w-2 bg-slate-200 hover:bg-teal-300'
                                }`}
                              />
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handlePrevSlide}
                          aria-label="Fonctionnalité précédente"
                          className="min-h-[44px] min-w-[44px] rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-700 flex items-center justify-center transition active:scale-95"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          onClick={handleNextSlide}
                          aria-label="Fonctionnalité suivante"
                          className="min-h-[44px] min-w-[44px] rounded-xl border border-teal-400 bg-teal-500 hover:bg-teal-600 text-white flex items-center justify-center transition active:scale-95"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3 cartes blanches compactes à bordures turquoise (accès rapide au carrousel) */}
                <div className="grid grid-cols-3 gap-2.5">
                  {quickPreviewSlides.map((slide, idx) => {
                    const Icon = slide.icon;
                    const isSelected = activeSlideIndex === idx;
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        onClick={() => setActiveSlideIndex(idx)}
                        className={`min-h-[68px] rounded-2xl bg-white text-slate-900 p-2.5 flex flex-col items-center justify-center gap-1.5 transition active:scale-[0.97] ${
                          isSelected
                            ? 'border-2 border-teal-400 shadow-[0_8px_22px_-8px_rgba(45,212,191,0.65)]'
                            : 'border-2 border-teal-400/50 opacity-90 hover:opacity-100 hover:border-teal-400'
                        }`}
                      >
                        <Icon className="w-5 h-5 text-teal-600 shrink-0" />
                        <span className="text-xs font-extrabold text-slate-900 whitespace-nowrap">
                          {slide.shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Zone d'actions mobile (pouce en bas d'écran Android) */}
              <section className="order-3 lg:hidden w-full max-w-xl mx-auto space-y-3 pt-1">
                <motion.button
                  type="button"
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                  onClick={() => openAuthWithAgeCheck('register')}
                  className="w-full min-h-[54px] px-7 rounded-2xl bg-gradient-to-r from-teal-400 via-emerald-400 to-cyan-400 hover:brightness-105 text-[#02121f] font-black text-base flex items-center justify-center gap-2.5 shadow-[0_14px_38px_-10px_rgba(45,212,191,0.65)] whitespace-nowrap transition"
                >
                  <UserPlus className="w-5 h-5 shrink-0" />
                  <span>Inscription</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </motion.button>

                <div className="rounded-2xl bg-[#071833]/88 border border-teal-400/35 px-4 py-3 flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-teal-400/15 border border-teal-400/40 text-teal-300 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-white">
                      {ageStatus === 'confirmed'
                        ? `Âge légal vérifié (${LEGAL_AGE_MINIMUM}+)`
                        : `Accès réservé aux ${LEGAL_AGE_MINIMUM} ans et plus`}
                    </p>
                    <p className="text-[11px] text-sky-100/75 leading-snug mt-0.5">
                      Vérification d’âge requise avant toute inscription ou connexion. Les jeux
                      d’argent comportent des risques.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <PWAInstallButton
                    onOpenInstallModal={() => setShowInstallModal(true)}
                    label="Installer l'app"
                  />
                  <a
                    href={ADMIN_WHATSAPP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl bg-[#071A38] hover:bg-[#0D2752] border border-sky-400/30 text-sky-100 text-xs font-bold whitespace-nowrap transition"
                  >
                    <MessageCircle className="w-4 h-4 text-teal-300 shrink-0" />
                    <span>Support WhatsApp</span>
                  </a>
                </div>
              </section>
            </div>
          )}
        </main>

        {/* Pied de page sobre et responsable */}
        <footer className="relative z-10 border-t border-white/10 bg-[#020817]/80 backdrop-blur-md">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
            <p className="text-xs text-sky-100/70">
              DENJXZ12 BET · Service d’information sportive et d’analyses statistiques.
            </p>
            <p className="text-xs font-semibold text-teal-300">
              {LEGAL_AGE_MINIMUM}+ · Interdit aux mineurs · Jouez de façon responsable
            </p>
          </div>
        </footer>

        {/* Modale de vérification de l'âge légal (affichée avant inscription/connexion) */}
        <AnimatePresence>
          {showAgeModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#010612]/80 backdrop-blur-sm p-0 sm:p-4"
              onClick={() => {
                setShowAgeModal(false);
                setPendingAuthAction(null);
              }}
            >
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 28, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: 20, scale: 0.98 }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-labelledby="age-gate-title"
                className="w-full sm:max-w-md bg-white text-slate-900 rounded-t-3xl sm:rounded-3xl border-2 border-teal-400 shadow-2xl p-6 space-y-5"
              >
                <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto sm:hidden" />

                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-teal-50 border border-teal-200 text-teal-600 flex items-center justify-center shrink-0">
                      <Calendar className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 id="age-gate-title" className="text-lg font-black text-slate-900">
                        Vérification de l’âge légal
                      </h2>
                      <p className="text-xs text-slate-500">
                        Réservé aux personnes de {LEGAL_AGE_MINIMUM} ans et plus
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAgeModal(false);
                      setPendingAuthAction(null);
                    }}
                    aria-label="Fermer"
                    className="min-h-[40px] min-w-[40px] rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <p className="text-sm text-slate-600 leading-relaxed">
                  Avant d’accéder à votre compte DENJXZ12 BET et aux fonctionnalités liées aux paris
                  sportifs, veuillez indiquer votre date de naissance.
                </p>

                {ageError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{ageError}</span>
                  </div>
                )}

                <form onSubmit={handleVerifyBirthDate} className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="denjxz-birthdate"
                      className="text-xs font-bold text-slate-700 block"
                    >
                      Date de naissance
                    </label>
                    <input
                      id="denjxz-birthdate"
                      type="date"
                      required
                      max={new Date().toISOString().split('T')[0]}
                      min="1900-01-01"
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      className="w-full min-h-[48px] bg-slate-50 border-2 border-slate-200 focus:border-teal-400 rounded-xl px-4 text-sm font-medium text-slate-900 outline-hidden transition"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:brightness-105 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-teal-500/25 transition active:scale-[0.98]"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Confirmer et continuer</span>
                  </button>
                </form>

                <button
                  type="button"
                  onClick={handleDeclareMinor}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 hover:bg-rose-50 hover:border-rose-200 text-slate-600 hover:text-rose-700 font-semibold text-xs transition"
                >
                  J’ai moins de {LEGAL_AGE_MINIMUM} ans
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Modale unique d'Inscription / Connexion (jamais dupliquée) */}
        <AnimatePresence>
          {showAuthModal && ageStatus === 'confirmed' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#010612]/80 backdrop-blur-sm p-0 sm:p-4"
              onClick={() => setShowAuthModal(false)}
            >
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 28, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: 20, scale: 0.98 }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-labelledby="auth-modal-title"
                className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-white text-slate-900 rounded-t-3xl sm:rounded-3xl border-2 border-teal-400 shadow-2xl p-5 sm:p-7 space-y-5"
              >
                <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto sm:hidden" />

                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={logoSrc}
                      onError={() => {
                        if (logoSrc !== FALLBACK_LOGO_SRC) setLogoSrc(FALLBACK_LOGO_SRC);
                      }}
                      alt="DENJXZ12 BET"
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-2xl object-cover border-2 border-teal-400 shrink-0"
                    />
                    <div className="min-w-0">
                      <h2
                        id="auth-modal-title"
                        className="text-base sm:text-lg font-black text-slate-900 truncate"
                      >
                        {activeTab === 'register' ? 'Créer un compte' : 'Connexion'}
                      </h2>
                      <p className="text-xs text-slate-500 truncate">
                        DENJXZ12 BET · Accès sécurisé {LEGAL_AGE_MINIMUM}+
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAuthModal(false)}
                    aria-label="Fermer"
                    className="min-h-[40px] min-w-[40px] rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Onglets uniques Inscription / Connexion */}
                <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-2xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('register');
                      setError(null);
                    }}
                    className={`min-h-[42px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                      activeTab === 'register'
                        ? 'bg-teal-500 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <UserPlus className="w-4 h-4 shrink-0" />
                    <span>Inscription</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('login');
                      setError(null);
                    }}
                    className={`min-h-[42px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                      activeTab === 'login'
                        ? 'bg-[#061A40] text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <LogIn className="w-4 h-4 shrink-0" />
                    <span>Connexion</span>
                  </button>
                </div>

                {/* Bouton Google */}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setShowGooglePrompt(true)}
                    disabled={isSubmitting}
                    className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-900 font-bold text-xs flex items-center justify-center gap-2.5 transition disabled:opacity-50"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                    <span>Continuer avec un compte Google</span>
                  </button>

                  {showGooglePrompt && (
                    <div className="p-3 rounded-2xl bg-teal-50/70 border border-teal-200 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-800">Votre adresse Google :</span>
                        <button
                          type="button"
                          onClick={() => setShowGooglePrompt(false)}
                          className="text-slate-500 hover:text-slate-900 font-semibold"
                        >
                          Annuler
                        </button>
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="email"
                          value={googleEmailInput}
                          onChange={(e) => setGoogleEmailInput(e.target.value)}
                          placeholder="votre.email@gmail.com"
                          className="flex-1 min-h-[42px] bg-white border border-teal-300 rounded-xl px-3 text-xs text-slate-900 focus:outline-hidden focus:border-teal-500"
                        />
                        <button
                          type="button"
                          onClick={() => handleGoogleSignIn()}
                          className="min-h-[42px] px-4 rounded-xl bg-teal-500 hover:bg-teal-600 text-white font-bold text-xs transition"
                        >
                          Valider
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="relative py-1">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-slate-200" />
                    </div>
                    <div className="relative flex justify-center text-[10px] uppercase font-bold tracking-wider text-slate-400">
                      <span className="bg-white px-3">ou par E-mail</span>
                    </div>
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {activeTab === 'register' ? (
                  <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-teal-600" />
                        <span>Nom &amp; Prénom *</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ex: Marc Koné"
                        className="w-full min-h-[44px] bg-slate-50 border border-slate-200 focus:border-teal-400 rounded-xl px-3.5 text-sm text-slate-900 placeholder-slate-400 outline-hidden transition"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-teal-600" />
                        <span>Adresse E-mail *</span>
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="votre.email@gmail.com"
                        className="w-full min-h-[44px] bg-slate-50 border border-slate-200 focus:border-teal-400 rounded-xl px-3.5 text-sm text-slate-900 placeholder-slate-400 outline-hidden transition"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-teal-600" />
                        <span>Numéro WhatsApp (optionnel)</span>
                      </label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+225 07 00 00 00 00"
                        className="w-full min-h-[44px] bg-slate-50 border border-slate-200 focus:border-teal-400 rounded-xl px-3.5 text-sm text-slate-900 placeholder-slate-400 outline-hidden transition"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-teal-600" />
                        <span>Mot de passe *</span>
                      </label>
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Au moins 4 caractères"
                        className="w-full min-h-[44px] bg-slate-50 border border-slate-200 focus:border-teal-400 rounded-xl px-3.5 text-sm text-slate-900 placeholder-slate-400 outline-hidden transition"
                      />
                    </div>

                    <label className="flex items-start gap-2.5 p-3 rounded-xl bg-teal-50/70 border border-teal-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={legalAgeChecked}
                        onChange={(e) => setLegalAgeChecked(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-teal-600 shrink-0"
                      />
                      <span className="text-xs text-slate-700 leading-snug">
                        Je certifie avoir au moins {LEGAL_AGE_MINIMUM} ans (âge légal applicable)
                        et comprendre que les pronostics ne garantissent aucun gain.
                      </span>
                    </label>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:brightness-105 text-white font-black text-sm shadow-lg shadow-teal-500/25 flex items-center justify-center gap-2 transition disabled:opacity-50 active:scale-[0.98]"
                    >
                      {isSubmitting ? (
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <>
                          <span>Créer mon compte</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleLoginSubmit} className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-teal-600" />
                        <span>Adresse E-mail</span>
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="votre.email@gmail.com"
                        className="w-full min-h-[44px] bg-slate-50 border border-slate-200 focus:border-teal-400 rounded-xl px-3.5 text-sm text-slate-900 placeholder-slate-400 outline-hidden transition"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-teal-600" />
                        <span>Mot de passe</span>
                      </label>
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Votre mot de passe"
                        className="w-full min-h-[44px] bg-slate-50 border border-slate-200 focus:border-teal-400 rounded-xl px-3.5 text-sm text-slate-900 placeholder-slate-400 outline-hidden transition"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#061A40] to-teal-700 hover:brightness-110 text-white font-black text-sm shadow-lg shadow-slate-900/20 flex items-center justify-center gap-2 transition disabled:opacity-50 active:scale-[0.98]"
                    >
                      {isSubmitting ? (
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <>
                          <span>Se connecter</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </form>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};
