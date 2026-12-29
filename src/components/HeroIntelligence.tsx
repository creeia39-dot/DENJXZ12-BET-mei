import React, { useState, useEffect } from 'react';
import {
  Brain,
  BarChart2,
  Radio,
  ArrowRight,
  Gamepad2,
  Snowflake,
  Sparkles,
  Ticket,
  ChevronLeft,
  ChevronRight,
  Trophy,
  ShieldCheck,
  Clapperboard,
  Award,
} from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { MatchData } from '../types';
import { ChristmasFairyLightsStrip } from './ChristmasAtmosphere';

interface HeroIntelligenceProps {
  filteredMatchesCount: number;
  matches?: MatchData[];
  onGoToCoupons?: () => void;
  onGoToFifa: () => void;
  onGoToSega?: () => void;
  onGoToFortune?: () => void;
  onGoToTipsterProfile?: () => void;
  onGoToAiAnalysis?: () => void;
  onGoToVideoAi?: () => void;
  onGoToHistory?: () => void;
  onGoToFavorites?: () => void;
  onGoToFootball?: () => void;
  onGoToLeagues?: () => void;
  onOpenInstallModal?: () => void;
  onOpenStats?: (match: MatchData) => void;
  favoritesCount?: number;
  isAdmin?: boolean;
}

interface BannerSlide {
  id: string;
  badge: string;
  titleTop: string;
  titleAccent: string;
  subtitle: string;
  ctaLabel: string;
  gradientClass: string;
  accentColorClass: string;
  stat1Label: string;
  stat1Value: string;
  stat2Label: string;
  stat2Value: string;
  stat3Label: string;
  stat3Value: string;
  visualType: 'ball' | 'fifa' | 'coupon' | 'history' | 'fortune' | 'video_ai';
  onAction: () => void;
}

export const HeroIntelligence: React.FC<HeroIntelligenceProps> = ({
  filteredMatchesCount,
  onGoToCoupons,
  onGoToFifa,
  onGoToSega,
  onGoToFortune,
  onGoToTipsterProfile,
  onGoToAiAnalysis,
  onGoToVideoAi,
  onGoToHistory,
  onGoToFootball,
  onGoToLeagues,
  isAdmin = false,
}) => {
  const prefersReduced = useReducedMotion();
  const [activeSlide, setActiveSlide] = useState(0);
  const [slideDirection, setSlideDirection] = useState(1);
  const [isPaused, setIsPaused] = useState(false);

  const handleScrollToMatches = () => {
    if (onGoToFootball) {
      onGoToFootball();
    } else {
      const el = document.getElementById('matches-deck-anchor') || document.querySelector('main');
      el?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const slides: BannerSlide[] = [
    {
      id: 'football-live',
      badge: 'ANALYSE IA · NOËL',
      titleTop: "L'INTELLIGENCE",
      titleAccent: 'FOOTBALL',
      subtitle: 'Matchs officiels en direct & analyses IA complètes au clic sur VOIR L’ANALYSE',
      ctaLabel: 'Voir les matchs',
      gradientClass: 'from-[#040E24] via-[#081736] to-[#0B204A]',
      accentColorClass: 'text-amber-300',
      stat1Label: 'Matchs analysés',
      stat1Value: String(filteredMatchesCount > 0 ? filteredMatchesCount : 24),
      stat2Label: 'Données en direct',
      stat2Value: 'LIVE',
      stat3Label: 'Moteur d’analyse',
      stat3Value: 'DENJXZ12 IA',
      visualType: 'ball',
      onAction: handleScrollToMatches,
    },
    {
      id: 'virtual-sessions',
      badge: 'SESSIONS 10H35 – 11H35',
      titleTop: 'JEUX VIRTUELS',
      titleAccent: 'FIFA & SEGA',
      subtitle: 'FIFA Penalty · FC 24 4x4 · Angleterre Virtuel & SEGA Football',
      ctaLabel: 'Ouvrir FIFA Virtuel',
      gradientClass: 'from-[#061329] via-[#0B204A] to-[#040E24]',
      accentColorClass: 'text-sky-300',
      stat1Label: 'FIFA Penalty',
      stat1Value: 'ACTIF',
      stat2Label: 'FC 24 4x4',
      stat2Value: '10H35',
      stat3Label: 'SEGA Auto',
      stat3Value: '10H00',
      visualType: 'fifa',
      onAction: onGoToFifa,
    },
    {
      id: 'coupons-noel',
      badge: 'COUPON DU JOUR · 09H00',
      titleTop: 'COUPONS &',
      titleAccent: 'SCORES EXACTS',
      subtitle: 'Combinés sécurisés 1xBet & PariPesa publiés chaque matin',
      ctaLabel: 'Voir les Coupons',
      gradientClass: 'from-[#040E24] via-[#0A1F47] to-[#081736]',
      accentColorClass: 'text-amber-300',
      stat1Label: 'Ticket Safe',
      stat1Value: '09H00',
      stat2Label: 'Telegram Auto',
      stat2Value: 'SYNC',
      stat3Label: 'Fiabilité IA',
      stat3Value: '90%+',
      visualType: 'coupon',
      onAction: () => (onGoToCoupons ? onGoToCoupons() : handleScrollToMatches()),
    },
    {
      id: 'history-verified',
      badge: 'BILANS OFFICIELS',
      titleTop: 'HISTORIQUE &',
      titleAccent: 'RÉSULTATS',
      subtitle: 'Suivi automatique GAGNÉ, PERDU et EN ATTENTE en temps réel',
      ctaLabel: "Voir l'Historique",
      gradientClass: 'from-[#081736] via-[#061329] to-[#020817]',
      accentColorClass: 'text-amber-300',
      stat1Label: 'Transparence',
      stat1Value: '100%',
      stat2Label: 'Vérification',
      stat2Value: 'AUTO',
      stat3Label: 'Statuts',
      stat3Value: 'LIVE',
      visualType: 'history',
      onAction: () => (onGoToHistory ? onGoToHistory() : handleScrollToMatches()),
    },
    {
      id: 'fortune-pommes',
      badge: 'HUB JEUX & ANALYSE IA',
      titleTop: 'DENJXGAME',
      titleAccent: 'JEUX IA',
      subtitle: 'Fortune Pomme, Pronostics Crash & Aviator réunis avec logos et calculateur de risque',
      ctaLabel: 'Ouvrir DENJXGAME',
      gradientClass: 'from-[#040E24] via-[#0D2554] to-[#061329]',
      accentColorClass: 'text-amber-300',
      stat1Label: 'Jeux',
      stat1Value: '3+ HUB',
      stat2Label: 'Analyse IA',
      stat2Value: 'STATS',
      stat3Label: 'Risque',
      stat3Value: 'CALCULÉ',
      visualType: 'fortune',
      onAction: () => (onGoToFortune ? onGoToFortune() : handleScrollToMatches()),
    },
    ...(isAdmin
      ? [
          {
            id: 'video-ai-studio',
            badge: 'STUDIO VIDÉO IA 9:16 · ADMIN 🎬',
            titleTop: 'GÉNÉRATEUR',
            titleAccent: 'VIDÉO IA',
            subtitle: 'Choisissez vos matchs · Voix off FR · Format TikTok & Reels (27s)',
            ctaLabel: 'Créer une vidéo',
            gradientClass: 'from-[#061A2B] via-[#0B204A] to-[#040E24]',
            accentColorClass: 'text-sky-300',
            stat1Label: 'Format',
            stat1Value: '9:16 HD',
            stat2Label: 'Voix Off FR',
            stat2Value: 'IA PRO',
            stat3Label: 'Durée',
            stat3Value: '27s',
            visualType: 'video_ai' as const,
            onAction: () => (onGoToVideoAi ? onGoToVideoAi() : handleScrollToMatches()),
          },
        ]
      : []),
  ];

  useEffect(() => {
    if (isPaused || prefersReduced) return;
    const timer = window.setInterval(() => {
      setSlideDirection(1);
      setActiveSlide((prev) => (prev + 1) % slides.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [isPaused, prefersReduced, slides.length]);

  const safeActiveSlide = activeSlide % slides.length;

  const goToSlide = (nextIdx: number) => {
    const normalized = (nextIdx + slides.length) % slides.length;
    setSlideDirection(nextIdx >= safeActiveSlide ? 1 : -1);
    setActiveSlide(normalized);
  };

  const current = slides[safeActiveSlide];

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-5 pt-2 space-y-4">
      {/* ======================================================== */}
      {/* 1. CARROUSEL DE BANNIÈRES AUTO-DÉFILANT (ÉDITION NOËL)   */}
      {/* ======================================================== */}
      <section
        aria-label="Bannières principales DENJXZ12 BET"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onTouchStart={() => setIsPaused(true)}
        onTouchEnd={() => setIsPaused(false)}
        className={`relative overflow-hidden rounded-[26px] bg-gradient-to-br ${current.gradientClass} border border-sky-400/45 shadow-[0_14px_38px_rgba(14,165,233,0.24)] text-white p-4 sm:p-6 transition-colors duration-500`}
      >
        {/* Guirlande lumineuse discrète en haut de carte */}
        <ChristmasFairyLightsStrip className="absolute top-2.5 left-0 right-0 z-20 opacity-90" />

        {/* Arrière-plan du stade illuminé la nuit + halo bleu nuit/bleu lumineux/or */}
        <div className="absolute inset-0 z-0 pointer-events-none">
          <img
            src="/src/assets/images/stadium_illuminated_banner_1792935755645.jpg"
            alt="Stade illuminé"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-30 mix-blend-screen"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#020817] via-[#040E24]/80 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#040E24]/92 via-transparent to-[#0B204A]/60" />
          <Snowflake className="absolute right-4 bottom-3 w-28 h-28 text-white/[0.05] rotate-12" />
        </div>

        <AnimatePresence mode="wait" custom={slideDirection}>
          <motion.div
            key={current.id}
            custom={slideDirection}
            initial={
              prefersReduced
                ? { opacity: 0 }
                : { opacity: 0, x: slideDirection > 0 ? 28 : -28 }
            }
            animate={{ opacity: 1, x: 0 }}
            exit={
              prefersReduced
                ? { opacity: 0 }
                : { opacity: 0, x: slideDirection > 0 ? -24 : 24 }
            }
            transition={{ duration: prefersReduced ? 0.1 : 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10"
          >
            {/* Partie supérieure du slide */}
            <div className="flex items-start justify-between gap-3 pt-2">
              <div className="space-y-1.5 max-w-[66%] sm:max-w-lg">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0B204A]/90 border border-amber-400/60 text-amber-300 text-xs font-black shadow-[0_0_14px_rgba(251,191,36,0.22)]">
                  <Brain className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span className="tracking-wider text-[10.5px] uppercase whitespace-nowrap">{current.badge}</span>
                  <Sparkles className="w-3 h-3 text-amber-300 shrink-0" />
                </div>

                <div className="pt-1">
                  <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-white tracking-tight leading-none">
                    {current.titleTop}
                  </h2>
                  <h2
                    className={`text-2xl sm:text-3xl md:text-4xl font-black ${current.accentColorClass} tracking-tight leading-none mt-1 drop-shadow-[0_0_16px_rgba(56,189,248,0.4)]`}
                  >
                    {current.titleAccent}
                  </h2>
                </div>

                <p className="text-xs sm:text-sm text-sky-100/85 font-medium leading-snug pt-0.5">
                  {current.subtitle}
                </p>

                <div className="pt-1.5">
                  <button
                    type="button"
                    onClick={current.onAction}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-110 border border-amber-300/50 text-white text-xs font-black shadow-[0_6px_18px_rgba(14,165,233,0.38)] transition active:scale-95 whitespace-nowrap denjxz-btn-luminous"
                  >
                    <span>{current.ctaLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-amber-200" />
                  </button>
                </div>
              </div>

              {/* Visuel droit contextuel */}
              <div className="relative shrink-0 flex items-center justify-center">
                <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden p-1 bg-gradient-to-br from-amber-300 via-[#0EA5E9] to-[#2563EB] shadow-[0_0_26px_rgba(56,189,248,0.45)]">
                  <div className="w-full h-full rounded-full overflow-hidden bg-[#020817] flex items-center justify-center">
                    {current.visualType === 'ball' ? (
                      <img
                        src="/src/assets/images/football_ball_realistic_1792935768265.jpg"
                        alt="Ballon de football réaliste"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover scale-110"
                      />
                    ) : current.visualType === 'fifa' ? (
                      <div className="w-full h-full bg-gradient-to-br from-[#0B204A] to-[#040E24] flex flex-col items-center justify-center text-amber-300">
                        <Gamepad2 className="w-10 h-10 stroke-[2]" />
                        <span className="text-[10px] font-black tracking-wider mt-1">FIFA · SEGA</span>
                      </div>
                    ) : current.visualType === 'coupon' ? (
                      <div className="w-full h-full bg-gradient-to-br from-[#0EA5E9]/35 to-[#0B204A] flex flex-col items-center justify-center text-amber-300">
                        <Ticket className="w-10 h-10 stroke-[2]" />
                        <span className="text-[10px] font-black tracking-wider mt-1">COUPONS</span>
                      </div>
                    ) : current.visualType === 'fortune' ? (
                      <div className="w-full h-full bg-gradient-to-br from-[#081736] via-[#0B204A] to-[#1E3A8A] flex flex-col items-center justify-center text-amber-300">
                        <span className="text-3xl leading-none" aria-hidden="true">🍄</span>
                        <span className="text-[10px] font-black tracking-wider mt-1.5 text-amber-300">FORTUNE</span>
                      </div>
                    ) : current.visualType === 'video_ai' ? (
                      <div className="w-full h-full bg-gradient-to-br from-[#0B2644] via-[#081736] to-[#1D4ED8] flex flex-col items-center justify-center text-sky-300">
                        <Clapperboard className="w-10 h-10 stroke-[2]" />
                        <span className="text-[10px] font-black tracking-wider mt-1 text-amber-300">9:16 IA</span>
                      </div>
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#0B204A] to-[#040E24] flex flex-col items-center justify-center text-sky-300">
                        <Trophy className="w-10 h-10 stroke-[2] text-amber-300" />
                        <span className="text-[10px] font-black tracking-wider mt-1">BILANS</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* 3 Colonnes statistiques intérieures */}
            <div className="mt-4 p-2.5 sm:p-3 rounded-2xl bg-[#020817]/88 border border-sky-400/25 grid grid-cols-3 divide-x divide-blue-800/60 text-center backdrop-blur-sm">
              <div className="flex flex-col items-center justify-center px-1">
                <div className="w-8 h-8 rounded-xl bg-[#0B204A] text-sky-300 flex items-center justify-center mb-1 border border-sky-400/35">
                  <BarChart2 className="w-4 h-4 stroke-[2.3]" />
                </div>
                <span className="text-[10px] text-sky-100/80 font-medium truncate max-w-full">
                  {current.stat1Label}
                </span>
                <span className="text-sm sm:text-base font-black font-mono text-sky-300 mt-0.5 tabular-nums">
                  {current.stat1Value}
                </span>
              </div>

              <div className="flex flex-col items-center justify-center px-1">
                <div className="w-8 h-8 rounded-xl bg-[#0B204A] text-white flex items-center justify-center mb-1 border border-blue-400/40">
                  <Radio className="w-4 h-4 stroke-[2.3] text-sky-300" />
                </div>
                <span className="text-[10px] text-sky-100/80 font-medium truncate max-w-full">
                  {current.stat2Label}
                </span>
                <span className="text-xs sm:text-sm font-black font-mono text-white mt-0.5 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#0EA5E9] animate-pulse" />
                  {current.stat2Value}
                </span>
              </div>

              <div className="flex flex-col items-center justify-center px-1">
                <div className="w-8 h-8 rounded-xl bg-[#1F1707] text-amber-300 flex items-center justify-center mb-1 border border-amber-400/40">
                  <ShieldCheck className="w-4 h-4 stroke-[2.3]" />
                </div>
                <span className="text-[10px] text-sky-100/80 font-medium truncate max-w-full">
                  {current.stat3Label}
                </span>
                <span className="text-xs sm:text-sm font-black font-mono text-amber-300 mt-0.5 tabular-nums">
                  {current.stat3Value}
                </span>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Contrôles du Carrousel (flèches + indicateurs) */}
        <div className="relative z-20 mt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Sélectionner une bannière">
            {slides.map((s, idx) => {
              const selected = idx === activeSlide;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-label={`Bannière ${idx + 1} : ${s.titleTop} ${s.titleAccent}`}
                  onClick={() => goToSlide(idx)}
                  className={`h-2 rounded-full transition-all duration-300 ${
                    selected
                      ? 'w-7 bg-gradient-to-r from-[#0EA5E9] to-amber-300 shadow-[0_0_8px_rgba(56,189,248,0.65)]'
                      : 'w-2 bg-white/30 hover:bg-white/55'
                  }`}
                />
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => goToSlide(activeSlide - 1)}
              aria-label="Bannière précédente"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition active:scale-95"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => goToSlide(activeSlide + 1)}
              aria-label="Bannière suivante"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition active:scale-95"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* ======================================================== */}
      {/* 2. CATÉGORIES PRINCIPALES (GRILLE MODERNE 2 COLONNES)    */}
      {/* ======================================================== */}
      <section
        aria-label="Catégories principales"
        className="grid grid-cols-2 gap-3 sm:gap-4"
      >
        {/* Carte 1 : Football */}
        <motion.button
          type="button"
          whileHover={prefersReduced ? undefined : { y: -3 }}
          whileTap={{ scale: 0.97 }}
          onClick={handleScrollToMatches}
          className="relative overflow-hidden min-h-[126px] sm:min-h-[148px] p-4 sm:p-5 rounded-2xl sm:rounded-3xl bg-gradient-to-b from-[#0B204A] to-[#040E24] border border-sky-400/55 shadow-[0_8px_22px_rgba(14,165,233,0.24)] flex flex-col items-center justify-center text-center transition hover:border-amber-300/75 group denjxz-btn-luminous"
        >
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#102E68] border border-amber-300/60 flex items-center justify-center text-white shadow-[0_0_16px_rgba(56,189,248,0.4)] group-hover:scale-105 transition-transform">
            <svg className="w-6 h-6 sm:w-7 sm:h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="12" cy="12" r="10" />
              <polygon points="12 7 15.5 9.5 14 13.5 10 13.5 8.5 9.5 12 7" fill="white" fillOpacity="0.4" />
              <line x1="12" y1="2" x2="12" y2="7" />
              <line x1="12" y1="17" x2="12" y2="22" />
              <line x1="4.5" y1="4.5" x2="8.5" y2="9.5" />
              <line x1="19.5" y1="4.5" x2="15.5" y2="9.5" />
              <line x1="2.5" y1="14" x2="10" y2="13.5" />
              <line x1="21.5" y1="14" x2="14" y2="13.5" />
            </svg>
          </div>
          <span className="font-bold text-sm sm:text-base text-white mt-2.5 leading-tight whitespace-nowrap">
            Football
          </span>
          <span className="text-[11px] sm:text-xs text-sky-200/75 mt-1 truncate max-w-full">
            Matchs en direct &amp; du jour
          </span>
          <ArrowRight className="w-4 h-4 text-amber-300 mt-2 group-hover:translate-x-1 transition-transform" />
        </motion.button>

        {/* Carte 2 : FIFA Virtuel */}
        <motion.button
          type="button"
          whileHover={prefersReduced ? undefined : { y: -3 }}
          whileTap={{ scale: 0.97 }}
          onClick={onGoToFifa}
          className="relative overflow-hidden min-h-[126px] sm:min-h-[148px] p-4 sm:p-5 rounded-2xl sm:rounded-3xl bg-gradient-to-b from-[#112A63] to-[#061329] border border-amber-400/50 shadow-[0_8px_22px_rgba(37,99,235,0.26)] flex flex-col items-center justify-center text-center transition hover:border-amber-300/80 group denjxz-btn-luminous"
        >
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#163984] border border-amber-300/65 flex items-center justify-center text-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.35)] group-hover:scale-105 transition-transform">
            <Gamepad2 className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2]" />
          </div>
          <span className="font-bold text-sm sm:text-base text-white mt-2.5 leading-tight whitespace-nowrap">
            FIFA Virtuel
          </span>
          <span className="text-[11px] sm:text-xs text-sky-200/75 mt-1 truncate max-w-full">
            Sessions FIFA &amp; pénalties
          </span>
          <ArrowRight className="w-4 h-4 text-amber-300 mt-2 group-hover:translate-x-1 transition-transform" />
        </motion.button>

        {/* Carte 3 : Championnats */}
        <motion.button
          type="button"
          whileHover={prefersReduced ? undefined : { y: -3 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => (onGoToLeagues ? onGoToLeagues() : handleScrollToMatches())}
          className="relative overflow-hidden min-h-[126px] sm:min-h-[148px] p-4 sm:p-5 rounded-2xl sm:rounded-3xl bg-gradient-to-b from-[#0C2654] to-[#06132E] border border-blue-400/55 shadow-[0_8px_22px_rgba(37,99,235,0.26)] flex flex-col items-center justify-center text-center transition hover:border-sky-300 group denjxz-btn-luminous"
        >
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#143778] border border-sky-300/70 flex items-center justify-center text-sky-200 shadow-[0_0_16px_rgba(59,130,246,0.38)] group-hover:scale-105 transition-transform shrink-0">
            <Trophy className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2]" />
          </div>
          <span className="font-bold text-sm sm:text-base text-white mt-2.5 leading-tight whitespace-nowrap">
            Championnats
          </span>
          <span className="text-[11px] sm:text-xs text-sky-200/75 mt-1 truncate max-w-full">
            Ligues mondiales par pays
          </span>
          <ArrowRight className="w-4 h-4 text-sky-300 mt-2 group-hover:translate-x-1 transition-transform" />
        </motion.button>

        {/* Carte 4 : Profil Prono */}
        <motion.button
          type="button"
          whileHover={prefersReduced ? undefined : { y: -3 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => (onGoToTipsterProfile ? onGoToTipsterProfile() : handleScrollToMatches())}
          className="relative overflow-hidden min-h-[126px] sm:min-h-[148px] p-4 sm:p-5 rounded-2xl sm:rounded-3xl bg-gradient-to-b from-[#0A1A3D] to-[#050C21] border border-sky-400/55 shadow-[0_8px_22px_rgba(56,189,248,0.24)] flex flex-col items-center justify-center text-center transition hover:border-amber-300 group denjxz-btn-luminous"
        >
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#112654] border border-amber-300/65 flex items-center justify-center text-amber-300 shadow-[0_0_16px_rgba(56,189,248,0.3)] group-hover:scale-105 transition-transform shrink-0">
            <Award className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2]" />
          </div>
          <span className="font-bold text-sm sm:text-base text-white mt-2.5 leading-tight whitespace-nowrap">
            Profil Prono
          </span>
          <span className="text-[11px] sm:text-xs text-sky-200/75 mt-1 truncate max-w-full">
            XP, badges &amp; classement
          </span>
          <ArrowRight className="w-4 h-4 text-amber-300 mt-2 group-hover:translate-x-1 transition-transform" />
        </motion.button>
      </section>
    </div>
  );
};
