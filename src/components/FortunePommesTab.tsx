import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Sparkles,
  Settings,
  History,
  BookOpen,
  Coins,
  TrendingUp,
  Zap,
  Volume2,
  VolumeX,
  RotateCcw,
  ShieldCheck,
  AlertTriangle,
  Trophy,
  Skull,
  Play,
  Wallet,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  FortuneAutoStep,
  FortuneGameSettings,
  FortuneHistoryEntry,
  FortuneLevelConfig,
  FortuneRevealedRow,
  FortuneStatePayload,
  PublicFortuneRound,
} from '../types';
import { AnimatedStatusBadge } from './AnimatedStatusBadge';

// Synthétiseur audio léger via Web Audio API (aucun fichier externe requis)
function playForestSound(
  type: 'start' | 'safe' | 'trap' | 'cashout',
  enabled: boolean
): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const tone = (
      freq: number,
      duration: number,
      delay: number,
      wave: OscillatorType = 'sine',
      gainVal = 0.08
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + delay);
      gain.gain.setValueAtTime(0.001, now + delay);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + delay + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + duration + 0.02);
    };

    if (type === 'start') {
      tone(320, 0.09, 0, 'triangle', 0.07);
      tone(440, 0.11, 0.06, 'triangle', 0.06);
    } else if (type === 'safe') {
      tone(523.25, 0.12, 0, 'sine', 0.08);
      tone(659.25, 0.14, 0.07, 'sine', 0.08);
    } else if (type === 'cashout') {
      tone(523.25, 0.12, 0, 'triangle', 0.08);
      tone(659.25, 0.12, 0.08, 'triangle', 0.08);
      tone(783.99, 0.14, 0.16, 'triangle', 0.08);
      tone(1046.5, 0.28, 0.24, 'sine', 0.09);
    } else if (type === 'trap') {
      tone(220, 0.18, 0, 'sawtooth', 0.06);
      tone(146.83, 0.32, 0.12, 'sawtooth', 0.07);
    }

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore si AudioContext bloqué par le navigateur
  }
}

const GoldenAppleMushroomSvg: React.FC<{ isPicked?: boolean }> = ({ isPicked }) => (
  <svg
    viewBox="0 0 48 48"
    className={`w-7 h-7 sm:w-8 sm:h-8 ${
      isPicked ? 'drop-shadow-[0_0_10px_rgba(251,191,36,0.95)]' : 'opacity-80'
    }`}
    aria-hidden="true"
  >
    <defs>
      <radialGradient id="fpGoldApple" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="45%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#B45309" />
      </radialGradient>
    </defs>
    {/* Feuille forêt */}
    <path d="M25 8 C31 5, 35 8, 32 13 C28 14, 25 11, 25 8 Z" fill="#22C55E" />
    <path d="M24 7 C24 10, 24 13, 24 15" stroke="#78350F" strokeWidth="2.4" strokeLinecap="round" />
    {/* Pomme dorée */}
    <path
      d="M24 14 C17 13, 11 18, 11 26 C11 35, 17 41, 24 40 C31 41, 37 35, 37 26 C37 18, 31 13, 24 14 Z"
      fill="url(#fpGoldApple)"
      stroke="#FEF3C7"
      strokeWidth="1.5"
    />
    {/* Reflet */}
    <ellipse cx="18" cy="22" rx="3" ry="5" transform="rotate(-20 18 22)" fill="#FEF9C3" fillOpacity="0.65" />
    {/* Étoile centrale */}
    <path
      d="M24 22 L25.6 25.4 L29.3 25.9 L26.6 28.5 L27.3 32.1 L24 30.3 L20.7 32.1 L21.4 28.5 L18.7 25.9 L22.4 25.4 Z"
      fill="#FFFBEB"
      fillOpacity="0.9"
    />
  </svg>
);

const PoisonMushroomSvg: React.FC<{ isPicked?: boolean }> = ({ isPicked }) => (
  <svg
    viewBox="0 0 48 48"
    className={`w-7 h-7 sm:w-8 sm:h-8 ${
      isPicked ? 'drop-shadow-[0_0_12px_rgba(244,63,94,0.9)]' : 'opacity-75'
    }`}
    aria-hidden="true"
  >
    {/* Pied du champignon */}
    <path
      d="M20 27 L28 27 L29.5 39 C29.5 40.5, 18.5 40.5, 18.5 39 Z"
      fill="#E2E8F0"
      stroke="#94A3B8"
      strokeWidth="1.2"
    />
    {/* Chapeau vénéneux */}
    <path
      d="M9 27 C9 15, 16 10, 24 10 C32 10, 39 15, 39 27 C33 29, 15 29, 9 27 Z"
      fill="#9F1239"
      stroke="#FB7185"
      strokeWidth="1.5"
    />
    {/* Taches mystérieuses */}
    <circle cx="17" cy="19" r="2.6" fill="#FDA4AF" fillOpacity="0.85" />
    <circle cx="26" cy="15.5" r="2.2" fill="#FDA4AF" fillOpacity="0.85" />
    <circle cx="31.5" cy="21.5" r="2.4" fill="#FDA4AF" fillOpacity="0.85" />
    {/* Croix danger */}
    <path d="M21 31.5 L27 36.5 M27 31.5 L21 36.5" stroke="#BE123C" strokeWidth="2.1" strokeLinecap="round" />
  </svg>
);

const WoodLeafGlyph: React.FC<{ active: boolean }> = ({ active }) => (
  <svg viewBox="0 0 48 48" className="w-7 h-7 sm:w-8 sm:h-8" aria-hidden="true">
    {/* Anneau bois sculpté */}
    <circle
      cx="24"
      cy="24"
      r="16"
      fill="none"
      stroke={active ? '#FBBF24' : '#92400E'}
      strokeOpacity={active ? 0.75 : 0.45}
      strokeWidth="1.5"
      strokeDasharray="4 3"
    />
    {/* Petit champignon mystère en bois */}
    <path
      d="M15 24 C15 17, 19 14, 24 14 C29 14, 33 17, 33 24 Z"
      fill={active ? '#F59E0B' : '#B45309'}
      fillOpacity={active ? 0.85 : 0.55}
    />
    <rect
      x="21"
      y="24"
      width="6"
      height="9"
      rx="2.5"
      fill={active ? '#FDE68A' : '#D97706'}
      fillOpacity={active ? 0.85 : 0.5}
    />
    <circle cx="20.5" cy="19" r="1.5" fill="#FEF3C7" fillOpacity={active ? 0.9 : 0.45} />
    <circle cx="27" cy="20" r="1.3" fill="#FEF3C7" fillOpacity={active ? 0.9 : 0.45} />
  </svg>
);

type SidePanelTab = 'history' | 'settings' | 'rules';

export const FortunePommesTab: React.FC = () => {
  const { authFetch } = useAuth();
  const prefersReduced = useReducedMotion();

  const [gameState, setGameState] = useState<FortuneStatePayload | null>(null);
  const [stakeInput, setStakeInput] = useState<number>(500);
  const [stakeDraft, setStakeDraft] = useState<string>('500');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isAutoAnimating, setIsAutoAnimating] = useState<boolean>(false);
  const [autoShownUpToLevel, setAutoShownUpToLevel] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resultBanner, setResultBanner] = useState<{
    type: 'WON' | 'LOST';
    title: string;
    subtitle: string;
    amount: number;
  } | null>(null);
  const [sideTab, setSideTab] = useState<SidePanelTab>('history');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  const autoTimerRef = useRef<number[]>([]);

  const clearAutoTimers = () => {
    autoTimerRef.current.forEach((id) => window.clearTimeout(id));
    autoTimerRef.current = [];
  };

  useEffect(() => {
    return () => clearAutoTimers();
  }, []);

  const loadState = useCallback(async () => {
    try {
      const res = await authFetch('/api/fortune-pommes/state');
      const data = await res.json();
      if (res.ok && data.success && data.state) {
        setGameState(data.state);
        if (data.state.activeRound?.status === 'ACTIVE') {
          setStakeInput(data.state.activeRound.stake);
          setStakeDraft(String(data.state.activeRound.stake));
        }
        setErrorMsg(null);
      } else {
        setErrorMsg(data.error || 'Impossible de charger Fortune des Pommes.');
      }
    } catch {
      setErrorMsg('Connexion serveur interrompue.');
    } finally {
      setIsLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const minStake = gameState?.minStake ?? 100;
  const maxStake = gameState?.maxStake ?? 500_000;
  const balance = gameState?.balance ?? 0;
  const settings: FortuneGameSettings = gameState?.settings ?? {
    autoTargetLevel: 3,
    soundEnabled: true,
    fastAnimations: false,
  };
  const levels: FortuneLevelConfig[] = gameState?.levels ?? [];
  const activeRound: PublicFortuneRound | null = gameState?.activeRound ?? null;
  const isPlaying = activeRound?.status === 'ACTIVE' && !isAutoAnimating;
  const isRoundLive = activeRound?.status === 'ACTIVE';

  const applyStake = (val: number) => {
    if (isRoundLive || isAutoAnimating) return;
    const cap = Math.max(minStake, Math.min(maxStake, balance || maxStake));
    const clean = Math.max(minStake, Math.min(cap, Math.round(val) || minStake));
    setStakeInput(clean);
    setStakeDraft(String(clean));
  };

  const handleMinStake = () => applyStake(minStake);
  const handleHalfStake = () => applyStake(Math.floor(stakeInput / 2));
  const handleDoubleStake = () => applyStake(stakeInput * 2);
  const handleMaxStake = () => applyStake(Math.min(maxStake, Math.max(minStake, balance)));

  const handleStartRound = async () => {
    if (isSubmitting || isRoundLive || isAutoAnimating) return;
    setErrorMsg(null);
    setResultBanner(null);
    setIsSubmitting(true);
    try {
      const res = await authFetch('/api/fortune-pommes/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stake: stakeInput }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || 'Mise refusée par le serveur.');
        return;
      }
      setGameState(data.state);
      playForestSound('start', settings.soundEnabled);
    } catch {
      setErrorMsg('Erreur réseau lors du démarrage.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePickCell = async (level: number, cellIndex: number) => {
    if (!activeRound || activeRound.status !== 'ACTIVE' || isSubmitting || isAutoAnimating) return;
    if (activeRound.currentLevel !== level) return;

    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const res = await authFetch('/api/fortune-pommes/pick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roundId: activeRound.id,
          level,
          cellIndex,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || 'Action refusée.');
        return;
      }
      setGameState(data.state);

      if (data.outcome === 'SAFE') {
        playForestSound('safe', settings.soundEnabled);
      } else if (data.outcome === 'VICTORY') {
        playForestSound('cashout', settings.soundEnabled);
        const finalRound = data.state?.activeRound;
        setResultBanner({
          type: 'WON',
          title: 'Ascension Complète · Niveau 8 !',
          subtitle: `Multiplicateur maximal x${finalRound?.currentMultiplier?.toFixed(2) ?? '27.83'}`,
          amount: finalRound?.finalPayout ?? 0,
        });
      } else if (data.outcome === 'TRAP') {
        playForestSound('trap', settings.soundEnabled);
        setResultBanner({
          type: 'LOST',
          title: `Champignon piégé au niveau ${level}`,
          subtitle: 'La partie est terminée. Toutes les cases sont révélées.',
          amount: activeRound.stake,
        });
      }
    } catch {
      setErrorMsg('Erreur réseau lors du tirage.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCashout = async () => {
    if (!activeRound || activeRound.status !== 'ACTIVE' || activeRound.clearedLevels < 1 || isSubmitting || isAutoAnimating) {
      return;
    }
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const res = await authFetch('/api/fortune-pommes/cashout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roundId: activeRound.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || 'Encaissement impossible.');
        return;
      }
      setGameState(data.state);
      playForestSound('cashout', settings.soundEnabled);
      const payout = Number(data.payout) || 0;
      const mult = data.state?.activeRound?.currentMultiplier || activeRound.currentMultiplier;
      setResultBanner({
        type: 'WON',
        title: 'Gains Encaissés !',
        subtitle: `Niveau ${activeRound.clearedLevels} validé · x${Number(mult).toFixed(2)}`,
        amount: payout,
      });
    } catch {
      setErrorMsg('Erreur réseau lors de l’encaissement.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOneClickAuto = async () => {
    if (isSubmitting || isAutoAnimating) return;
    setErrorMsg(null);
    setResultBanner(null);
    clearAutoTimers();
    setIsSubmitting(true);

    try {
      const res = await authFetch('/api/fortune-pommes/auto-play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stake: stakeInput,
          targetLevel: settings.autoTargetLevel,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.state) {
        setErrorMsg(data.error || 'Impossible de lancer le mode automatique.');
        setIsSubmitting(false);
        return;
      }

      const steps: FortuneAutoStep[] = Array.isArray(data.steps) ? data.steps : [];
      const finalState: FortuneStatePayload = data.state;
      const finalRound = finalState.activeRound;

      if (steps.length === 0 || prefersReduced || settings.fastAnimations) {
        setGameState(finalState);
        setAutoShownUpToLevel(null);
        setIsAutoAnimating(false);
        setIsSubmitting(false);
        if (data.finalOutcome === 'WON') {
          playForestSound('cashout', settings.soundEnabled);
          setResultBanner({
            type: 'WON',
            title: `Mode Auto · Objectif Niveau ${finalRound?.clearedLevels ?? settings.autoTargetLevel} atteint !`,
            subtitle: `Multiplicateur x${finalRound?.currentMultiplier?.toFixed(2)}`,
            amount: finalRound?.finalPayout ?? 0,
          });
        } else {
          playForestSound('trap', settings.soundEnabled);
          setResultBanner({
            type: 'LOST',
            title: `Mode Auto · Piégé au niveau ${steps[steps.length - 1]?.level ?? 1}`,
            subtitle: 'Toutes les cases ont été révélées.',
            amount: finalRound?.stake ?? stakeInput,
          });
        }
        return;
      }

      // Animation fluide palier par palier de l'ascension validée côté serveur
      setGameState(finalState);
      setIsAutoAnimating(true);
      setIsSubmitting(false);
      playForestSound('start', settings.soundEnabled);

      const stepMs = 340;
      steps.forEach((step, idx) => {
        const t = window.setTimeout(() => {
          setAutoShownUpToLevel(step.level);
          playForestSound(step.isSafe ? 'safe' : 'trap', settings.soundEnabled);

          if (idx === steps.length - 1) {
            const doneTimer = window.setTimeout(() => {
              setAutoShownUpToLevel(null);
              setIsAutoAnimating(false);
              if (data.finalOutcome === 'WON') {
                playForestSound('cashout', settings.soundEnabled);
                setResultBanner({
                  type: 'WON',
                  title: `Mode Auto · Niveau ${finalRound?.clearedLevels ?? settings.autoTargetLevel} encaissé !`,
                  subtitle: `Multiplicateur x${finalRound?.currentMultiplier?.toFixed(2)}`,
                  amount: finalRound?.finalPayout ?? 0,
                });
              } else {
                setResultBanner({
                  type: 'LOST',
                  title: `Mode Auto · Piégé au niveau ${step.level}`,
                  subtitle: 'Toutes les cases ont été révélées.',
                  amount: finalRound?.stake ?? stakeInput,
                });
              }
            }, 300);
            autoTimerRef.current.push(doneTimer);
          }
        }, (idx + 1) * stepMs);
        autoTimerRef.current.push(t);
      });
    } catch {
      setErrorMsg('Erreur réseau pendant le mode automatique.');
      setIsSubmitting(false);
      setIsAutoAnimating(false);
    }
  };

  const handleUpdateSetting = async (patch: Partial<FortuneGameSettings>) => {
    try {
      const res = await authFetch('/api/fortune-pommes/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (res.ok && data.success && data.state) {
        setGameState(data.state);
      }
    } catch {
      // Silencieux
    }
  };

  const handleRefillDemo = async () => {
    if (isSubmitting || isRoundLive || isAutoAnimating) return;
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const res = await authFetch('/api/fortune-pommes/refill', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.success && data.state) {
        setGameState(data.state);
        setStakeInput(500);
        setStakeDraft('500');
        playForestSound('start', settings.soundEnabled);
      } else {
        setErrorMsg(data.error || 'Recharge impossible.');
      }
    } catch {
      setErrorMsg('Erreur réseau lors de la recharge.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Construction de la carte des lignes révélées (respecte l'animation séquentielle du Mode Auto)
  const revealedRowMap = new Map<number, FortuneRevealedRow>();
  if (activeRound?.revealedRows) {
    for (const row of activeRound.revealedRows) {
      if (isAutoAnimating && autoShownUpToLevel !== null) {
        if (row.level <= autoShownUpToLevel) {
          revealedRowMap.set(row.level, row);
        }
      } else if (!isAutoAnimating) {
        revealedRowMap.set(row.level, row);
      }
    }
  }

  const displayedMultiplier = isAutoAnimating
    ? (() => {
        if (!autoShownUpToLevel) return 1.0;
        const row = revealedRowMap.get(autoShownUpToLevel);
        if (row && row.isSafe === false) return 0;
        return levels.find((l) => l.level === autoShownUpToLevel)?.multiplier ?? 1.0;
      })()
    : activeRound?.currentMultiplier ?? 1.0;

  const displayedPotentialWin = isAutoAnimating
    ? Math.round((activeRound?.stake ?? stakeInput) * displayedMultiplier)
    : activeRound?.status === 'ACTIVE'
    ? activeRound.potentialWin
    : activeRound?.status === 'WON'
    ? activeRound.finalPayout
    : Math.round(stakeInput * (levels[0]?.multiplier ?? 1.23));

  // Affichage du niveau 8 (sommet) au niveau 1 (base)
  const descendingLevels = [...levels].sort((a, b) => b.level - a.level);

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-5 py-4 space-y-4">
      {/* ======================================================== */}
      {/* EN-TÊTE FORÊT MYSTÉRIEUSE & HUD SOLDE / MULTIPLICATEUR   */}
      {/* ======================================================== */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#04150C] via-[#092716] to-[#1D1206] text-white p-4 sm:p-5 border border-amber-400/40 shadow-[0_14px_40px_rgba(4,21,12,0.55)]">
        {/* Lueurs atmosphériques forêt & ambre */}
        <div className="absolute -top-16 -right-12 w-56 h-56 rounded-full bg-orange-500/15 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-12 w-56 h-56 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-amber-300">
              <Sparkles className="w-3.5 h-3.5 text-orange-400 shrink-0" />
              <span>Jeu Serveur Vérifié · 8 Niveaux · Forêt Mystérieuse</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-2">
              <span>FORTUNE DES POMMES</span>
              <span aria-hidden="true">🍄</span>
            </h1>
            <p className="text-xs text-emerald-100/80 max-w-xl">
              Choisissez une case en bois à chaque palier pour récolter les pommes dorées et éviter les champignons piégés. Encaissez à tout moment !
            </p>
          </div>

          {/* Compteurs HUD tabulaires */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 shrink-0">
            <div className="rounded-2xl bg-[#041009]/90 border border-emerald-700/60 px-3 py-2.5 text-center sm:text-left">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/70 flex items-center justify-center sm:justify-start gap-1">
                <Wallet className="w-3 h-3 text-amber-300" />
                <span>Solde</span>
              </span>
              <div className="text-sm sm:text-base font-black font-mono tabular-nums text-white mt-0.5 whitespace-nowrap">
                {balance.toLocaleString('fr-FR')} <span className="text-[10px] text-amber-300">F</span>
              </div>
              {balance < minStake && !isRoundLive && (
                <button
                  type="button"
                  onClick={handleRefillDemo}
                  disabled={isSubmitting}
                  className="mt-1 w-full py-0.5 px-1.5 rounded-md bg-amber-400/20 hover:bg-amber-400/35 border border-amber-400/50 text-[10px] font-black text-amber-200 transition whitespace-nowrap"
                >
                  Recharger 10 000 F
                </button>
              )}
            </div>

            <div className="rounded-2xl bg-[#041009]/90 border border-orange-500/40 px-3 py-2.5 text-center sm:text-left">
              <span className="text-[10px] font-bold uppercase tracking-wider text-orange-200/80 flex items-center justify-center sm:justify-start gap-1">
                <TrendingUp className="w-3 h-3 text-orange-400" />
                <span>Multiplicateur</span>
              </span>
              <div className="text-sm sm:text-base font-black font-mono tabular-nums text-amber-300 mt-0.5 whitespace-nowrap">
                x{Number(displayedMultiplier).toFixed(2)}
              </div>
            </div>

            <div className="rounded-2xl bg-[#041009]/90 border border-amber-400/45 px-3 py-2.5 text-center sm:text-left">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200/80 flex items-center justify-center sm:justify-start gap-1">
                <Coins className="w-3 h-3 text-amber-300" />
                <span>Gain potentiel</span>
              </span>
              <div className="text-sm sm:text-base font-black font-mono tabular-nums text-emerald-300 mt-0.5 whitespace-nowrap">
                {displayedPotentialWin.toLocaleString('fr-FR')} <span className="text-[10px] text-amber-300">F</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Message d'erreur clair */}
      {errorMsg && (
        <div className="rounded-2xl bg-rose-950/90 border border-rose-500/60 text-rose-100 px-4 py-3 text-xs font-bold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-300 hover:text-white px-2 py-1"
          >
            ✕
          </button>
        </div>
      )}

      {/* ======================================================== */}
      {/* CORPS DU JEU : GRILLE FORÊT 8x5 + PANNEAU DE CONTRÔLE    */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* COLONNE GAUCHE : PLATEAU FORESTIER 8 NIVEAUX x 5 CASES */}
        <section className="lg:col-span-7 relative rounded-3xl overflow-hidden bg-gradient-to-b from-[#061D11] via-[#092917] to-[#191007] border-2 border-[#6B3E1E]/80 shadow-[0_18px_45px_rgba(3,18,10,0.6)] p-3 sm:p-5">
          {/* Cadre bois supérieur + bannière résultat animée */}
          <AnimatePresence>
            {resultBanner && !isAutoAnimating && (
              <motion.div
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: -8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.22 }}
                className={`mb-3.5 rounded-2xl p-3.5 border flex flex-wrap items-center justify-between gap-3 ${
                  resultBanner.type === 'WON'
                    ? 'bg-gradient-to-r from-[#0B3B21] via-[#134E2B] to-[#3B2607] border-amber-300/70 shadow-[0_0_24px_rgba(251,191,36,0.28)]'
                    : 'bg-gradient-to-r from-[#340911] via-[#26070D] to-[#1A0D08] border-rose-500/60 shadow-[0_0_22px_rgba(244,63,94,0.22)]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      resultBanner.type === 'WON'
                        ? 'bg-amber-400/20 text-amber-300 border border-amber-300/50'
                        : 'bg-rose-500/20 text-rose-300 border border-rose-400/50'
                    }`}
                  >
                    {resultBanner.type === 'WON' ? (
                      <Trophy className="w-5 h-5" />
                    ) : (
                      <Skull className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-black text-white">
                      {resultBanner.title}
                    </div>
                    <div className="text-[11px] text-emerald-100/80">
                      {resultBanner.subtitle}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span
                    className={`text-base sm:text-lg font-black font-mono tabular-nums ${
                      resultBanner.type === 'WON' ? 'text-amber-300' : 'text-rose-300'
                    }`}
                  >
                    {resultBanner.type === 'WON' ? '+' : '-'}
                    {resultBanner.amount.toLocaleString('fr-FR')} F
                  </span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {isLoading ? (
            <div className="py-20 text-center space-y-3 text-emerald-100/80">
              <div className="w-10 h-10 border-4 border-orange-500 border-t-amber-300 rounded-full animate-spin mx-auto" />
              <p className="text-xs font-bold">Chargement du plateau forestier...</p>
            </div>
          ) : (
            <div className="space-y-2">
              {descendingLevels.map((lvlCfg) => {
                const revealedRow = revealedRowMap.get(lvlCfg.level);
                const isActiveRow =
                  !isAutoAnimating &&
                  activeRound?.status === 'ACTIVE' &&
                  activeRound.currentLevel === lvlCfg.level;
                const isAutoHighlightRow =
                  isAutoAnimating && autoShownUpToLevel === lvlCfg.level;
                const isCompletedRow = Boolean(
                  revealedRow && revealedRow.isSafe === true
                );
                const isFailedRow = Boolean(
                  revealedRow && revealedRow.isSafe === false
                );

                return (
                  <div
                    key={lvlCfg.level}
                    className={`rounded-2xl px-2 sm:px-3 py-2 border transition-colors flex items-center justify-between gap-2 ${
                      isActiveRow || isAutoHighlightRow
                        ? 'bg-gradient-to-r from-[#2D1B09]/95 via-[#3B220B]/95 to-[#1F2D10]/95 border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.28)]'
                        : isCompletedRow
                        ? 'bg-[#0B331E]/85 border-emerald-500/45'
                        : isFailedRow
                        ? 'bg-[#350B14]/85 border-rose-500/50'
                        : 'bg-[#04140B]/80 border-[#4A2B13]/65'
                    }`}
                  >
                    {/* Colonne Multiplicateur & Niveau */}
                    <div className="w-16 sm:w-20 shrink-0 flex flex-col">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider ${
                          isActiveRow ? 'text-orange-300' : 'text-emerald-200/65'
                        }`}
                      >
                        Niv. {lvlCfg.level}
                      </span>
                      <span
                        className={`text-xs sm:text-sm font-black font-mono tabular-nums ${
                          isActiveRow
                            ? 'text-amber-300'
                            : isCompletedRow
                            ? 'text-emerald-300'
                            : 'text-amber-100/90'
                        }`}
                      >
                        x{lvlCfg.multiplier.toFixed(2)}
                      </span>
                    </div>

                    {/* 5 Cases Circulaires en Bois */}
                    <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5 flex-1 justify-items-center">
                      {[0, 1, 2, 3, 4].map((cellIdx) => {
                        const isTrap = revealedRow ? revealedRow.trapIndices.includes(cellIdx) : false;
                        const isPicked = revealedRow ? revealedRow.pickedIndex === cellIdx : false;
                        const isRevealed = Boolean(revealedRow);

                        return (
                          <motion.button
                            key={cellIdx}
                            type="button"
                            disabled={!isActiveRow || isSubmitting}
                            whileHover={isActiveRow && !prefersReduced ? { scale: 1.07 } : undefined}
                            whileTap={isActiveRow && !prefersReduced ? { scale: 0.94 } : undefined}
                            onClick={() => handlePickCell(lvlCfg.level, cellIdx)}
                            aria-label={`Niveau ${lvlCfg.level}, case ${cellIdx + 1}`}
                            className={`relative w-11 h-11 sm:w-13 sm:h-13 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-all border-2 ${
                              isRevealed
                                ? isTrap
                                  ? isPicked
                                    ? 'bg-gradient-to-b from-[#5E1122] to-[#2B060F] border-rose-400 shadow-[0_0_18px_rgba(244,63,94,0.55)]'
                                    : 'bg-[#1D0B10]/90 border-rose-800/50'
                                  : isPicked
                                  ? 'bg-gradient-to-b from-[#175933] to-[#0B301B] border-amber-300 shadow-[0_0_18px_rgba(251,191,36,0.55)]'
                                  : 'bg-[#092917]/90 border-emerald-700/50'
                                : isActiveRow
                                ? 'bg-gradient-to-b from-[#7C471E] via-[#5B3213] to-[#3A1E0A] border-amber-300 shadow-[0_4px_14px_rgba(249,115,22,0.4)] cursor-pointer hover:border-yellow-200'
                                : 'bg-gradient-to-b from-[#492A12] to-[#291608] border-[#6F411E]/75 opacity-80 cursor-default'
                            }`}
                          >
                            {isRevealed ? (
                              <motion.div
                                initial={prefersReduced ? false : { scale: 0.55, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ duration: 0.18 }}
                              >
                                {isTrap ? (
                                  <PoisonMushroomSvg isPicked={isPicked} />
                                ) : (
                                  <GoldenAppleMushroomSvg isPicked={isPicked} />
                                )}
                              </motion.div>
                            ) : (
                              <WoodLeafGlyph active={isActiveRow} />
                            )}
                          </motion.button>
                        );
                      })}
                    </div>

                    {/* Probabilité de réussite transparente */}
                    <div className="w-14 sm:w-16 text-right shrink-0 hidden xs:flex sm:flex flex-col">
                      <span className="text-[10px] font-mono font-bold tabular-nums text-emerald-200/80">
                        {lvlCfg.safeCount}/5
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-amber-300/75">
                        {lvlCfg.stepWinProbability.toFixed(0)}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* COLONNE DROITE : CONTRÔLES DE MISE + PARAMÈTRES / HISTORIQUE / RÈGLES */}
        <div className="lg:col-span-5 space-y-4">
          {/* PANNEAU DE MISE & ACTIONS (ZONE POUCE) */}
          <section className="rounded-3xl bg-gradient-to-b from-[#071D12] to-[#1A1007] border border-amber-400/40 p-4 sm:p-5 text-white shadow-[0_14px_34px_rgba(4,21,12,0.45)] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-amber-300">
                Panneau de Mise
              </span>
              <span className="text-[11px] font-mono text-emerald-200/75 tabular-nums">
                {minStake} – {maxStake.toLocaleString('fr-FR')} F
              </span>
            </div>

            {/* Champ numérique + Boutons MIN / X/2 / X2 / MAX */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 bg-[#041009] border border-amber-400/35 rounded-2xl px-3.5 py-2.5">
                <span className="text-xs font-bold text-emerald-200/70">Mise</span>
                <input
                  type="number"
                  min={minStake}
                  max={maxStake}
                  step={50}
                  disabled={isRoundLive || isAutoAnimating}
                  value={stakeDraft}
                  onChange={(e) => {
                    setStakeDraft(e.target.value);
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n >= minStake) {
                      setStakeInput(Math.min(maxStake, Math.round(n)));
                    }
                  }}
                  onBlur={() => applyStake(Number(stakeDraft) || minStake)}
                  aria-label="Montant de la mise en FCFA"
                  className="flex-1 bg-transparent text-right text-base sm:text-lg font-black font-mono tabular-nums text-white outline-hidden disabled:opacity-60"
                />
                <span className="text-xs font-black text-amber-300">FCFA</span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {[
                  { label: 'MIN.', action: handleMinStake },
                  { label: 'X/2', action: handleHalfStake },
                  { label: 'X2', action: handleDoubleStake },
                  { label: 'MAX.', action: handleMaxStake },
                ].map((btn) => (
                  <button
                    key={btn.label}
                    type="button"
                    disabled={isRoundLive || isAutoAnimating}
                    onClick={btn.action}
                    className="min-h-[44px] rounded-xl bg-[#0D2B1B] hover:bg-[#15412A] border border-emerald-700/60 hover:border-amber-400/60 text-xs font-black font-mono text-amber-200 transition active:scale-95 disabled:opacity-45 whitespace-nowrap"
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Bouton principal MISE ou ENCAISSER */}
            <div className="grid grid-cols-1 gap-2.5">
              {!isRoundLive ? (
                <button
                  type="button"
                  disabled={isSubmitting || isAutoAnimating || balance < minStake}
                  onClick={handleStartRound}
                  className="w-full min-h-[50px] py-3 px-5 rounded-2xl bg-gradient-to-r from-[#EA580C] via-[#F97316] to-[#F59E0B] hover:brightness-110 text-slate-950 font-black text-sm tracking-wide shadow-[0_8px_24px_rgba(249,115,22,0.4)] border border-amber-200/70 flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-45 whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>{isSubmitting ? 'Préparation...' : 'MISE'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isSubmitting || isAutoAnimating || (activeRound?.clearedLevels ?? 0) < 1}
                  onClick={handleCashout}
                  className="w-full min-h-[50px] py-3 px-5 rounded-2xl bg-gradient-to-r from-emerald-500 via-emerald-400 to-amber-400 hover:brightness-110 text-slate-950 font-black text-sm tracking-wide shadow-[0_8px_24px_rgba(16,185,129,0.4)] border border-emerald-200 flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-45 whitespace-nowrap"
                >
                  <Coins className="w-4 h-4" />
                  <span>
                    {(activeRound?.clearedLevels ?? 0) < 1
                      ? 'Sélectionnez une case au niveau 1'
                      : `ENCAISSER · ${(activeRound?.potentialWin ?? 0).toLocaleString('fr-FR')} F`}
                  </span>
                </button>
              )}

              {/* Bouton Mode Automatique EN UN CLIC */}
              <button
                type="button"
                disabled={isSubmitting || isAutoAnimating || (!isRoundLive && balance < minStake)}
                onClick={handleOneClickAuto}
                className="w-full min-h-[46px] py-2.5 px-4 rounded-2xl bg-[#1A2D16] hover:bg-[#243E1F] border border-amber-400/50 text-amber-200 font-extrabold text-xs flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-45 whitespace-nowrap"
              >
                <Zap className={`w-4 h-4 text-orange-400 ${isAutoAnimating ? 'animate-pulse' : ''}`} />
                <span>
                  {isAutoAnimating
                    ? 'Ascension automatique en cours...'
                    : `Mode Auto en 1 clic (Cible Niv. ${settings.autoTargetLevel})`}
                </span>
              </button>
            </div>
          </section>

          {/* ONGLETS : HISTORIQUE DES PARTIES · PARAMÈTRES · RÈGLES & PROBABILITÉS */}
          <section className="rounded-3xl bg-[#06180F] border border-emerald-800/60 text-white overflow-hidden shadow-lg">
            <div className="grid grid-cols-3 border-b border-emerald-800/60 bg-[#04110A]">
              {[
                { id: 'history' as const, label: 'Historique', icon: History },
                { id: 'settings' as const, label: 'Paramètres', icon: Settings },
                { id: 'rules' as const, label: 'Probabilités', icon: BookOpen },
              ].map((t) => {
                const Icon = t.icon;
                const active = sideTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSideTab(t.id)}
                    className={`min-h-[44px] px-2 py-2.5 text-xs font-extrabold flex items-center justify-center gap-1.5 border-b-2 transition whitespace-nowrap ${
                      active
                        ? 'border-amber-400 text-amber-300 bg-[#0A2517]'
                        : 'border-transparent text-emerald-200/70 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="p-4">
              {/* 1. HISTORIQUE DES PARTIES */}
              {sideTab === 'history' && (
                <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
                  {!gameState?.history || gameState.history.length === 0 ? (
                    <div className="py-10 text-center space-y-2 text-emerald-200/65">
                      <History className="w-7 h-7 mx-auto text-amber-400/60" />
                      <p className="text-xs font-semibold">
                        Aucune partie enregistrée pour le moment.
                      </p>
                    </div>
                  ) : (
                    gameState.history.map((item: FortuneHistoryEntry) => {
                      const isExpanded = expandedHistoryId === item.id;
                      const won = item.status === 'WON';
                      return (
                        <div
                          key={item.id}
                          className="rounded-2xl bg-[#04110A] border border-emerald-800/50 p-3 space-y-2"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedHistoryId(isExpanded ? null : item.id)
                            }
                            className="w-full flex items-center justify-between gap-2 text-left"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <AnimatedStatusBadge
                                  status={won ? 'GAGNE' : 'PERDU'}
                                  label={won ? 'GAGNÉ' : 'PERDU'}
                                  size="sm"
                                />
                                <span className="text-[11px] font-mono font-bold text-amber-200/90 tabular-nums">
                                  Niv. {item.clearedLevels}/8 · {item.mode}
                                </span>
                              </div>
                              <div className="text-[11px] text-emerald-200/65 font-mono tabular-nums">
                                Mise {item.stake.toLocaleString('fr-FR')} F ·{' '}
                                {new Date(item.endedAt).toLocaleTimeString('fr-FR', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div
                                className={`text-sm font-black font-mono tabular-nums ${
                                  won ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {won
                                  ? `+${item.payout.toLocaleString('fr-FR')} F`
                                  : `-${item.stake.toLocaleString('fr-FR')} F`}
                              </div>
                              <div className="text-[10px] font-mono text-amber-300/80 tabular-nums">
                                {won ? `x${item.finalMultiplier.toFixed(2)}` : 'x0.00'}
                              </div>
                            </div>
                          </button>

                          {isExpanded && item.revealedRows && (
                            <div className="pt-2 border-t border-emerald-800/40 space-y-1">
                              {[...item.revealedRows]
                                .sort((a, b) => b.level - a.level)
                                .map((row) => (
                                  <div
                                    key={row.level}
                                    className="flex items-center justify-between text-[10px] font-mono"
                                  >
                                    <span className="text-emerald-200/70 w-10">N{row.level}</span>
                                    <div className="flex items-center gap-1">
                                      {[0, 1, 2, 3, 4].map((idx) => {
                                        const trap = row.trapIndices.includes(idx);
                                        const picked = row.pickedIndex === idx;
                                        return (
                                          <span
                                            key={idx}
                                            className={`w-4 h-4 rounded-full flex items-center justify-center border text-[9px] ${
                                              picked
                                                ? trap
                                                  ? 'bg-rose-600 border-rose-300 text-white'
                                                  : 'bg-amber-400 border-yellow-200 text-slate-950 font-black'
                                                : trap
                                                ? 'bg-rose-950/60 border-rose-800/50 text-rose-400'
                                                : 'bg-emerald-950/60 border-emerald-700/50 text-emerald-400'
                                            }`}
                                          >
                                            {trap ? '✕' : '•'}
                                          </span>
                                        );
                                      })}
                                    </div>
                                  </div>
                                ))}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* 2. PARAMÈTRES DU JEU */}
              {sideTab === 'settings' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-amber-200 block">
                      Objectif du Mode Automatique (Encaissement auto) :
                    </label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {levels.map((lvl) => {
                        const selected = settings.autoTargetLevel === lvl.level;
                        return (
                          <button
                            key={lvl.level}
                            type="button"
                            onClick={() => handleUpdateSetting({ autoTargetLevel: lvl.level })}
                            className={`min-h-[44px] p-1.5 rounded-xl border text-center transition ${
                              selected
                                ? 'bg-orange-500 text-slate-950 border-amber-200 font-black'
                                : 'bg-[#04110A] border-emerald-800/60 text-emerald-100 hover:border-amber-400/50'
                            }`}
                          >
                            <div className="text-[10px] font-bold">Niv. {lvl.level}</div>
                            <div className="text-[11px] font-mono font-black tabular-nums">
                              x{lvl.multiplier.toFixed(2)}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#04110A] border border-emerald-800/50">
                    <div className="flex items-center gap-2.5">
                      {settings.soundEnabled ? (
                        <Volume2 className="w-4 h-4 text-amber-300" />
                      ) : (
                        <VolumeX className="w-4 h-4 text-slate-400" />
                      )}
                      <div>
                        <div className="text-xs font-bold text-white">Effets sonores forêt</div>
                        <div className="text-[10.5px] text-emerald-200/70">
                          Sons doux lors des révélations et gains
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateSetting({ soundEnabled: !settings.soundEnabled })
                      }
                      className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-black transition ${
                        settings.soundEnabled
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {settings.soundEnabled ? 'ACTIF' : 'MUET'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#04110A] border border-emerald-800/50">
                    <div className="flex items-center gap-2.5">
                      <RotateCcw className="w-4 h-4 text-orange-400" />
                      <div>
                        <div className="text-xs font-bold text-white">Mode rapide (Auto)</div>
                        <div className="text-[10.5px] text-emerald-200/70">
                          Révélation instantanée du mode 1 clic
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateSetting({ fastAnimations: !settings.fastAnimations })
                      }
                      className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-black transition ${
                        settings.fastAnimations
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {settings.fastAnimations ? 'RAPIDE' : 'NORMAL'}
                    </button>
                  </div>
                </div>
              )}

              {/* 3. RÈGLES & PROBABILITÉS TRANSPARENTES */}
              {sideTab === 'rules' && (
                <div className="space-y-3">
                  <div className="p-3 rounded-2xl bg-[#04110A] border border-emerald-700/50 text-[11px] text-emerald-100/85 space-y-1.5 leading-relaxed">
                    <div className="flex items-center gap-1.5 font-black text-amber-300">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>Tirage Aléatoire Serveur &amp; Équité (RTP 98,5 %)</span>
                    </div>
                    <p>
                      Les 8 rangées sont tirées côté serveur par générateur cryptographique au lancement de la mise. Aucune position cachée n’est envoyée à votre appareil avant votre clic ou la fin de la partie.
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px] font-mono tabular-nums">
                      <thead>
                        <tr className="text-emerald-300/80 border-b border-emerald-800/60">
                          <th className="py-1.5">Niv.</th>
                          <th className="py-1.5">Sûres</th>
                          <th className="py-1.5">Pièges</th>
                          <th className="py-1.5">Prob. Palier</th>
                          <th className="py-1.5 text-right">Multi.</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-emerald-900/50">
                        {levels.map((l) => (
                          <tr key={l.level} className="text-emerald-100">
                            <td className="py-1.5 font-bold text-amber-200">N{l.level}</td>
                            <td className="py-1.5 text-emerald-400">
                              <span className="inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                {l.safeCount}
                              </span>
                            </td>
                            <td className="py-1.5 text-rose-400">
                              <span className="inline-flex items-center gap-1">
                                <XCircle className="w-3 h-3" />
                                {l.trapCount}
                              </span>
                            </td>
                            <td className="py-1.5">{l.stepWinProbability.toFixed(0)}%</td>
                            <td className="py-1.5 text-right font-black text-amber-300">
                              x{l.multiplier.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
