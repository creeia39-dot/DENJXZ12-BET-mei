import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Trophy,
  Coins,
  Clock,
  ShieldCheck,
  Volume2,
  VolumeX,
  Play,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  History,
  Medal,
  Brain,
  Flame,
  EyeOff,
  Loader2,
  ChevronRight,
  Target,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';

type ChallengeSubTab = 'play' | 'leaderboard' | 'history';
type SessionStatus = 'ACTIVE' | 'WON' | 'LOST' | 'TIMEOUT' | 'ABANDONED';

interface FormationDot {
  x: number;
  y: number;
  label?: string;
}

interface PublicChallengeQuestion {
  questionIndex: number;
  totalQuestions: number;
  questionId: string;
  tier: 1 | 2 | 3;
  category: string;
  categoryLabel: string;
  prompt: string;
  clues?: string[];
  formationDots?: FormationDot[];
  options: string[];
  timeLimitSec: number;
  questionStartedAtMs: number;
}

interface AiCreditTransaction {
  id: string;
  type: 'credit' | 'debit';
  amount: number;
  source: string;
  reason: string;
  createdAt: string;
  balanceAfter: number;
}

interface AiCreditWallet {
  userId: string;
  balance: number;
  totalEarned: number;
  totalSpent: number;
  transactions: AiCreditTransaction[];
  updatedAt: string;
}

interface ChallengeLeaderboardEntry {
  userId: string;
  userName: string;
  userAvatar?: string;
  bestScore: number;
  bestTimeMs: number;
  totalCreditsEarned: number;
  gamesPlayed: number;
  perfectRuns: number;
  achievedAt: string;
}

interface ChallengeHistoryEntry {
  sessionId: string;
  dayKey: string;
  status: SessionStatus;
  score: number;
  totalQuestions: number;
  totalTimeMs: number;
  creditsEarned: number;
  isRewardEligible: boolean;
  playedAt: string;
}

interface ChallengeOverviewPayload {
  dayKey: string;
  rewardAvailableToday: boolean;
  totalBankSize: number;
  rules: {
    totalQuestions: number;
    timeLimitSec: number;
    rewards: Array<{ min: number; max: number; credits: number; label: string }>;
  };
  wallet: AiCreditWallet;
  activeSession: {
    sessionId: string;
    isRewardEligible: boolean;
    correctCount: number;
    question: PublicChallengeQuestion;
  } | null;
  leaderboard: ChallengeLeaderboardEntry[];
  history: ChallengeHistoryEntry[];
}

interface GameOverSummary {
  status: SessionStatus;
  correctCount: number;
  totalQuestions: number;
  totalTimeMs: number;
  creditsEarned: number;
  isRewardEligible: boolean;
  lastExplanation?: string;
  lastWasCorrect: boolean;
}

interface FootballChallengeTabProps {
  onOpenAiAnalysis?: () => void;
}

const SOUND_PREF_KEY = 'denjxz12_fc_sound_enabled';
const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

function formatSecondsMs(ms: number): string {
  const safe = Math.max(0, ms);
  return `${(safe / 1000).toFixed(1)} s`;
}

function formatFrenchDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('fr-FR', {
      timeZone: 'Africa/Abidjan',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function getTierMeta(tier: 1 | 2 | 3): { label: string; className: string } {
  if (tier === 1) {
    return {
      label: 'Niveau 1 · Difficile',
      className: 'bg-sky-100 text-[#0044B4] dark:bg-sky-500/20 dark:text-sky-200',
    };
  }
  if (tier === 2) {
    return {
      label: 'Niveau 2 · Expert',
      className: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200',
    };
  }
  return {
    label: 'Niveau 3 · Maître',
    className: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200',
  };
}

function getStatusLabel(status: SessionStatus): string {
  switch (status) {
    case 'WON':
      return 'Parfait 10/10';
    case 'LOST':
      return 'Mauvaise réponse';
    case 'TIMEOUT':
      return 'Temps écoulé';
    case 'ABANDONED':
      return 'Abandonnée';
    default:
      return 'En cours';
  }
}

function getInitials(name: string): string {
  const parts = String(name || 'M')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'M';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

const TacticalPitchSvg: React.FC<{ dots: FormationDot[] }> = ({ dots }) => {
  return (
    <div className="mx-auto w-full max-w-[260px] rounded-2xl overflow-hidden border border-emerald-700/60 shadow-inner bg-emerald-800">
      <svg
        viewBox="0 0 100 112"
        className="w-full h-auto block"
        role="img"
        aria-label="Schéma tactique de la formation sur le terrain"
      >
        <defs>
          <linearGradient id="fcPitchGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#14532d" />
            <stop offset="50%" stopColor="#166534" />
            <stop offset="100%" stopColor="#15803d" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="100" height="112" fill="url(#fcPitchGrad)" />
        {/* Bandes de pelouse */}
        <rect x="0" y="16" width="100" height="16" fill="rgba(255,255,255,0.04)" />
        <rect x="0" y="48" width="100" height="16" fill="rgba(255,255,255,0.04)" />
        <rect x="0" y="80" width="100" height="16" fill="rgba(255,255,255,0.04)" />
        {/* Lignes du terrain */}
        <rect x="5" y="5" width="90" height="102" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="0.9" />
        <line x1="5" y1="56" x2="95" y2="56" stroke="rgba(255,255,255,0.55)" strokeWidth="0.8" />
        <circle cx="50" cy="56" r="10" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.8" />
        <circle cx="50" cy="56" r="1.2" fill="rgba(255,255,255,0.8)" />
        {/* Surfaces */}
        <rect x="24" y="5" width="52" height="14" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.8" />
        <rect x="24" y="93" width="52" height="14" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.8" />
        <rect x="37" y="99" width="26" height="8" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.8" />
        <rect x="37" y="5" width="26" height="8" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.8" />

        {/* Joueurs */}
        {dots.map((dot, idx) => {
          const cx = Math.max(10, Math.min(90, dot.x));
          const cy = Math.max(10, Math.min(102, dot.y * 0.96 + 6));
          const isGk = (dot.label || '').toUpperCase() === 'GB';
          return (
            <g key={`${idx}-${dot.x}-${dot.y}`}>
              <circle
                cx={cx}
                cy={cy}
                r={isGk ? 5.1 : 4.2}
                fill={isGk ? '#f59e0b' : '#ffffff'}
                stroke={isGk ? '#78350f' : '#0044B4'}
                strokeWidth="1.2"
              />
              {dot.label && (
                <text
                  x={cx}
                  y={cy + 1.45}
                  textAnchor="middle"
                  fontSize={isGk ? '3.4' : '3.0'}
                  fontWeight="800"
                  fill={isGk ? '#451a03' : '#0f172a'}
                >
                  {dot.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

const CircularTimer: React.FC<{ remainingSec: number; totalSec: number }> = ({
  remainingSec,
  totalSec,
}) => {
  const clamped = Math.max(0, Math.min(totalSec, remainingSec));
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const progress = totalSec > 0 ? clamped / totalSec : 0;
  const offset = circumference * (1 - progress);
  const isUrgent = clamped <= 5;
  const isWarning = clamped <= 10 && clamped > 5;

  const strokeColor = isUrgent ? '#ef4444' : isWarning ? '#f59e0b' : '#0284c7';

  return (
    <div
      className={`relative w-16 h-16 shrink-0 flex items-center justify-center rounded-full ${
        isUrgent ? 'animate-pulse bg-red-50 dark:bg-red-500/15' : 'bg-sky-50 dark:bg-sky-500/10'
      }`}
      aria-live="polite"
      aria-label={`${Math.ceil(clamped)} secondes restantes`}
    >
      <svg viewBox="0 0 64 64" className="w-16 h-16 -rotate-90">
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
          className="text-slate-200 dark:text-slate-700"
        />
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 120ms linear, stroke 200ms ease' }}
        />
      </svg>
      <span
        className={`absolute text-lg font-black tabular-nums ${
          isUrgent
            ? 'text-red-600 dark:text-red-400'
            : isWarning
            ? 'text-amber-600 dark:text-amber-300'
            : 'text-[#0044B4] dark:text-sky-200'
        }`}
      >
        {Math.ceil(clamped)}
      </span>
    </div>
  );
};

export const FootballChallengeTab: React.FC<FootballChallengeTabProps> = ({
  onOpenAiAnalysis,
}) => {
  const { user, authFetch, openAuthModal } = useAuth();
  const [subTab, setSubTab] = useState<ChallengeSubTab>('play');
  const [overview, setOverview] = useState<ChallengeOverviewPayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // État de partie en cours
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [activeRewardEligible, setActiveRewardEligible] = useState<boolean>(false);
  const [currentQuestion, setCurrentQuestion] = useState<PublicChallengeQuestion | null>(null);
  const [correctCount, setCorrectCount] = useState<number>(0);
  const [isStarting, setIsStarting] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [revealState, setRevealState] = useState<{
    correctOptionIndex: number;
    isCorrect: boolean;
    explanation: string;
  } | null>(null);
  const [gameOver, setGameOver] = useState<GameOverSummary | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(20);
  const [tabSwitchWarning, setTabSwitchWarning] = useState<boolean>(false);

  // Préférence audio (synthétisée via Web Audio API, aucun fichier externe)
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(SOUND_PREF_KEY);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastTickSecRef = useRef<number | null>(null);
  const timeoutSentRef = useRef<string | null>(null);
  const revealTimeoutRef = useRef<number | null>(null);

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SOUND_PREF_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const getAudioCtx = useCallback((): AudioContext | null => {
    if (!soundEnabled) return null;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new Ctx();
      }
      if (audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, [soundEnabled]);

  const playTone = useCallback(
    (freq: number, duration: number, type: OscillatorType = 'sine', gainPeak = 0.08, delay = 0) => {
      const ctx = getAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    },
    [getAudioCtx]
  );

  const playSfx = useCallback(
    (kind: 'tick' | 'correct' | 'wrong' | 'victory' | 'reward') => {
      if (!soundEnabled) return;
      if (kind === 'tick') {
        playTone(760, 0.07, 'triangle', 0.045);
      } else if (kind === 'correct') {
        playTone(523.25, 0.14, 'triangle', 0.08, 0);
        playTone(659.25, 0.18, 'triangle', 0.08, 0.08);
        playTone(783.99, 0.24, 'triangle', 0.07, 0.16);
      } else if (kind === 'wrong') {
        playTone(220, 0.18, 'sawtooth', 0.055, 0);
        playTone(165, 0.28, 'sawtooth', 0.055, 0.14);
      } else if (kind === 'reward') {
        playTone(523.25, 0.16, 'triangle', 0.07, 0);
        playTone(659.25, 0.16, 'triangle', 0.07, 0.1);
        playTone(783.99, 0.26, 'triangle', 0.08, 0.2);
      } else if (kind === 'victory') {
        playTone(523.25, 0.16, 'triangle', 0.08, 0);
        playTone(659.25, 0.16, 'triangle', 0.08, 0.1);
        playTone(783.99, 0.18, 'triangle', 0.08, 0.2);
        playTone(1046.5, 0.42, 'triangle', 0.09, 0.32);
      }
    },
    [soundEnabled, playTone]
  );

  useEffect(() => {
    return () => {
      if (revealTimeoutRef.current !== null) {
        window.clearTimeout(revealTimeoutRef.current);
      }
    };
  }, []);

  const loadOverview = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/football-challenge/overview', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Impossible de charger Football Challenge.');
      }
      setOverview(json as ChallengeOverviewPayload);
      if (json.activeSession && !activeSessionId && !gameOver) {
        setActiveSessionId(json.activeSession.sessionId);
        setActiveRewardEligible(Boolean(json.activeSession.isRewardEligible));
        setCorrectCount(Number(json.activeSession.correctCount || 0));
        setCurrentQuestion(json.activeSession.question);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur de connexion au serveur.');
    } finally {
      setIsLoading(false);
    }
  }, [user, authFetch, activeSessionId, gameOver]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // Avertissement anti-triche si l'utilisateur quitte l'onglet pendant une question active
  useEffect(() => {
    if (!activeSessionId || !currentQuestion || gameOver) {
      setTabSwitchWarning(false);
      return;
    }
    const onVisibility = () => {
      if (document.hidden) {
        setTabSwitchWarning(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [activeSessionId, currentQuestion, gameOver]);

  const submitAnswer = useCallback(
    async (choice: number | null) => {
      if (!activeSessionId || !currentQuestion || isSubmitting || revealState) return;
      setIsSubmitting(true);
      setSelectedIndex(choice);
      setErrorMsg(null);

      try {
        const res = await authFetch('/api/football-challenge/answer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: activeSessionId,
            questionIndex: currentQuestion.questionIndex,
            selectedOptionIndex: choice,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json?.success) {
          throw new Error(json?.error || 'Impossible de valider votre réponse.');
        }

        setRevealState({
          correctOptionIndex: json.correctOptionIndex,
          isCorrect: Boolean(json.isCorrect),
          explanation: String(json.explanation || ''),
        });
        setCorrectCount(Number(json.correctCount || 0));

        if (json.gameOver) {
          if (json.status === 'WON') {
            playSfx('victory');
          } else if (Number(json.creditsEarned || 0) > 0) {
            playSfx('reward');
          } else {
            playSfx('wrong');
          }

          if (revealTimeoutRef.current !== null) {
            window.clearTimeout(revealTimeoutRef.current);
          }
          revealTimeoutRef.current = window.setTimeout(() => {
            setGameOver({
              status: json.status,
              correctCount: Number(json.correctCount || 0),
              totalQuestions: Number(json.totalQuestions || 10),
              totalTimeMs: Number(json.totalTimeMs || 0),
              creditsEarned: Number(json.creditsEarned || 0),
              isRewardEligible: Boolean(json.isRewardEligible),
              lastExplanation: String(json.explanation || ''),
              lastWasCorrect: Boolean(json.isCorrect),
            });
            setActiveSessionId(null);
            setCurrentQuestion(null);
            setRevealState(null);
            setSelectedIndex(null);
            setTabSwitchWarning(false);
            setOverview((prev) =>
              prev
                ? {
                    ...prev,
                    rewardAvailableToday: json.isRewardEligible ? false : prev.rewardAvailableToday,
                    wallet: json.wallet || prev.wallet,
                    leaderboard: Array.isArray(json.leaderboard) ? json.leaderboard : prev.leaderboard,
                    activeSession: null,
                  }
                : prev
            );
            loadOverview();
          }, json.status === 'WON' ? 1200 : 1850);
        } else {
          playSfx('correct');
          const nextQ: PublicChallengeQuestion = json.nextQuestion;
          const sid = activeSessionId;
          if (revealTimeoutRef.current !== null) {
            window.clearTimeout(revealTimeoutRef.current);
          }
          revealTimeoutRef.current = window.setTimeout(async () => {
            let syncedQ = nextQ;
            try {
              const ackRes = await authFetch('/api/football-challenge/ack-question', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ sessionId: sid }),
              });
              const ackJson = await ackRes.json();
              if (ackRes.ok && ackJson?.success && ackJson?.question) {
                syncedQ = ackJson.question;
              }
            } catch {
              // Fallback to nextQuestion timestamps returned by server
            }
            timeoutSentRef.current = null;
            lastTickSecRef.current = null;
            setRevealState(null);
            setSelectedIndex(null);
            setCurrentQuestion(syncedQ);
          }, 1750);
        }
      } catch (err: any) {
        setErrorMsg(err?.message || 'Erreur lors de la validation.');
        setSelectedIndex(null);
      } finally {
        setIsSubmitting(false);
      }
    },
    [activeSessionId, currentQuestion, isSubmitting, revealState, authFetch, playSfx, loadOverview]
  );

  // Compte à rebours circulaire synchronisé sur questionStartedAtMs serveur
  useEffect(() => {
    if (!activeSessionId || !currentQuestion || revealState || gameOver) return;
    const totalSec = currentQuestion.timeLimitSec || 20;
    const startMs = currentQuestion.questionStartedAtMs;
    const qKey = `${activeSessionId}:${currentQuestion.questionIndex}`;

    const updateTick = () => {
      const elapsedSec = Math.max(0, (Date.now() - startMs) / 1000);
      const rem = Math.max(0, totalSec - elapsedSec);
      setRemainingSec(rem);

      const ceilRem = Math.ceil(rem);
      if (ceilRem <= 5 && ceilRem >= 1 && lastTickSecRef.current !== ceilRem) {
        lastTickSecRef.current = ceilRem;
        playSfx('tick');
      }

      if (rem <= 0 && timeoutSentRef.current !== qKey) {
        timeoutSentRef.current = qKey;
        submitAnswer(null);
      }
    };

    updateTick();
    const interval = window.setInterval(updateTick, 100);
    return () => window.clearInterval(interval);
  }, [activeSessionId, currentQuestion, revealState, gameOver, playSfx, submitAnswer]);

  const handleStartNewGame = async () => {
    if (!user) {
      openAuthModal('login');
      return;
    }
    setIsStarting(true);
    setErrorMsg(null);
    setGameOver(null);
    setRevealState(null);
    setSelectedIndex(null);
    setTabSwitchWarning(false);
    timeoutSentRef.current = null;
    lastTickSecRef.current = null;

    // Warm up AudioContext on user gesture (Android Chrome requirement)
    getAudioCtx();

    try {
      const res = await authFetch('/api/football-challenge/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Impossible de démarrer la partie.');
      }
      setActiveSessionId(json.sessionId);
      setActiveRewardEligible(Boolean(json.isRewardEligible));
      setCorrectCount(Number(json.correctCount || 0));
      setCurrentQuestion(json.question);
      setRemainingSec(json.question?.timeLimitSec || 20);
      setSubTab('play');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors du lancement.');
    } finally {
      setIsStarting(false);
    }
  };

  const userRank = useMemo(() => {
    if (!user || !overview?.leaderboard) return null;
    const idx = overview.leaderboard.findIndex((e) => e.userId === user.id);
    return idx >= 0 ? idx + 1 : null;
  }, [user, overview]);

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-3 sm:px-5 py-6">
        <div className="rounded-3xl bg-white dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-6 sm:p-8 text-center space-y-5 shadow-sm">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-[#0044B4] to-[#0284C7] flex items-center justify-center text-white shadow-md">
            <Trophy className="w-8 h-8 text-amber-300" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Football Challenge
            </h1>
            <p className="text-sm text-slate-600 dark:text-sky-200/80 max-w-md mx-auto">
              10 questions tactiques et historiques, 20 secondes par question, 1 seule erreur éliminatoire.
              Connectez-vous pour enregistrer votre score et gagner de vrais crédits d&apos;analyse IA.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="min-h-[48px] px-6 py-3 rounded-2xl bg-gradient-to-r from-[#0044B4] to-[#0070F3] text-white text-sm font-black shadow-md active:scale-95 transition"
          >
            Se connecter pour jouer
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-5 py-4 pb-20 space-y-4">
      {/* En-tête premium Football Challenge */}
      <section className="rounded-3xl bg-gradient-to-br from-[#03122b] via-[#062252] to-[#0044B4] text-white p-4 sm:p-6 shadow-lg border border-blue-500/30">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
              <Trophy className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-black tracking-tight flex items-center gap-2">
                <span>Football Challenge</span>
              </h1>
              <p className="text-xs text-sky-100/85">
                Défi d&apos;intelligence footballistique · 10 questions · 20s / question
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSubTab('history')}
              className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 text-amber-100 text-xs font-black flex items-center gap-1.5 transition active:scale-95 tabular-nums"
              title="Voir votre portefeuille de crédits d'analyse IA"
            >
              <Coins className="w-4 h-4 text-amber-300 shrink-0" />
              <span>{overview?.wallet?.balance ?? 0} crédits IA</span>
            </button>

            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Désactiver les sons' : 'Activer les sons'}
              className="min-h-[44px] min-w-[44px] rounded-2xl bg-white/10 hover:bg-white/20 border border-white/20 flex items-center justify-center transition active:scale-95"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-white" />
              ) : (
                <VolumeX className="w-4 h-4 text-sky-200/70" />
              )}
            </button>
          </div>
        </div>

        {/* Navigation interne */}
        <div
          role="tablist"
          aria-label="Sections de Football Challenge"
          className="grid grid-cols-3 gap-2 mt-4"
        >
          {[
            { id: 'play' as ChallengeSubTab, label: 'Jouer', icon: Play },
            { id: 'leaderboard' as ChallengeSubTab, label: 'Classement', icon: Medal },
            { id: 'history' as ChallengeSubTab, label: 'Crédits & Historique', icon: History },
          ].map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(item.id)}
                className={`min-h-[44px] px-2.5 py-2 rounded-2xl text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1.5 transition active:scale-95 ${
                  active
                    ? 'bg-white text-[#0044B4] shadow-sm'
                    : 'bg-white/10 text-sky-100 hover:bg-white/20'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 px-4 py-3 text-xs font-bold text-rose-700 dark:text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* ==================== ONGLET JOUER ==================== */}
      {subTab === 'play' && (
        <AnimatePresence mode="wait">
          {isLoading && !overview && !currentQuestion ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-3xl bg-white dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-10 text-center space-y-3"
            >
              <Loader2 className="w-7 h-7 animate-spin text-[#0044B4] dark:text-sky-300 mx-auto" />
              <p className="text-sm font-bold text-slate-600 dark:text-sky-200/80">
                Préparation du Football Challenge…
              </p>
            </motion.div>
          ) : currentQuestion && activeSessionId ? (
            /* ---------- PARTIE EN COURS ---------- */
            <motion.div
              key={`q-${activeSessionId}-${currentQuestion.questionIndex}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.22 }}
              className="space-y-3"
            >
              {tabSwitchWarning && (
                <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 px-4 py-2.5 text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2">
                  <EyeOff className="w-4 h-4 shrink-0" />
                  <span>
                    Restez sur l&apos;application : le chrono continue de tourner côté serveur.
                  </span>
                </div>
              )}

              <div className="rounded-3xl bg-white dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-4 sm:p-6 shadow-sm space-y-5">
                {/* Barre supérieure : progression + score + timer */}
                <div className="flex items-center justify-between gap-3">
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white tabular-nums">
                        Question {currentQuestion.questionIndex + 1} / {currentQuestion.totalQuestions}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md ${
                          getTierMeta(currentQuestion.tier).className
                        }`}
                      >
                        {getTierMeta(currentQuestion.tier).label}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#0044B4] to-[#0ea5e9] transition-all duration-300"
                        style={{
                          width: `${
                            ((currentQuestion.questionIndex + (revealState?.isCorrect ? 1 : 0)) /
                              currentQuestion.totalQuestions) *
                            100
                          }%`,
                        }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-500 dark:text-sky-200/75">
                      <span className="text-emerald-600 dark:text-emerald-300 tabular-nums">
                        Score : {correctCount}/{currentQuestion.totalQuestions}
                      </span>
                      <span>{currentQuestion.categoryLabel}</span>
                      <span className="text-amber-600 dark:text-amber-300">
                        {activeRewardEligible ? 'Partie officielle' : 'Entraînement'}
                      </span>
                    </div>
                  </div>

                  <CircularTimer
                    remainingSec={remainingSec}
                    totalSec={currentQuestion.timeLimitSec || 20}
                  />
                </div>

                {/* Énoncé */}
                <div className="space-y-3">
                  <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-snug">
                    {currentQuestion.prompt}
                  </h2>

                  {currentQuestion.clues && currentQuestion.clues.length > 0 && (
                    <div className="rounded-2xl bg-slate-50 dark:bg-[#081736] border border-sky-100 dark:border-blue-800/50 p-3.5 space-y-2">
                      <div className="text-[11px] font-black uppercase tracking-wider text-[#0044B4] dark:text-sky-300 flex items-center gap-1.5">
                        <Target className="w-3.5 h-3.5" />
                        <span>Indices officiels</span>
                      </div>
                      <ul className="space-y-1.5">
                        {currentQuestion.clues.map((clue, idx) => (
                          <li
                            key={idx}
                            className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-sky-100/90 flex items-start gap-2"
                          >
                            <span className="text-[#0284C7] dark:text-amber-300 font-black tabular-nums">
                              {idx + 1}.
                            </span>
                            <span>{clue}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {currentQuestion.formationDots && currentQuestion.formationDots.length > 0 && (
                    <div className="pt-1">
                      <TacticalPitchSvg dots={currentQuestion.formationDots} />
                    </div>
                  )}
                </div>

                {/* 4 Options de réponse (verrouillées dès le clic) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {currentQuestion.options.map((opt, idx) => {
                    const isPicked = selectedIndex === idx;
                    const isCorrectOpt = revealState?.correctOptionIndex === idx;
                    let btnClasses =
                      'bg-slate-50 hover:bg-sky-50 border-slate-200 hover:border-[#0044B4] text-slate-900 dark:bg-[#081736] dark:hover:bg-[#0c2352] dark:border-blue-800/60 dark:text-white';

                    if (revealState) {
                      if (isCorrectOpt) {
                        btnClasses =
                          'bg-emerald-50 border-emerald-500 text-emerald-900 dark:bg-emerald-500/20 dark:border-emerald-400 dark:text-emerald-100';
                      } else if (isPicked && !revealState.isCorrect) {
                        btnClasses =
                          'bg-rose-50 border-rose-500 text-rose-900 dark:bg-rose-500/20 dark:border-rose-400 dark:text-rose-100';
                      } else {
                        btnClasses =
                          'bg-slate-50 border-slate-200 text-slate-400 dark:bg-[#061124] dark:border-slate-800 dark:text-slate-500 opacity-75';
                      }
                    } else if (isPicked && isSubmitting) {
                      btnClasses =
                        'bg-sky-100 border-[#0044B4] text-[#0044B4] dark:bg-sky-500/25 dark:border-sky-400 dark:text-white';
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={Boolean(revealState) || isSubmitting}
                        onClick={() => submitAnswer(idx)}
                        className={`min-h-[54px] px-4 py-3 rounded-2xl border-2 text-left text-xs sm:text-sm font-extrabold flex items-center gap-3 transition active:scale-[0.98] disabled:cursor-default ${btnClasses}`}
                      >
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black shrink-0 ${
                            revealState && isCorrectOpt
                              ? 'bg-emerald-600 text-white'
                              : revealState && isPicked && !revealState.isCorrect
                              ? 'bg-rose-600 text-white'
                              : 'bg-white dark:bg-[#0d2248] text-[#0044B4] dark:text-sky-200 border border-slate-200 dark:border-blue-700/60'
                          }`}
                        >
                          {OPTION_LETTERS[idx] || idx + 1}
                        </span>
                        <span className="flex-1 leading-snug">{opt}</span>
                        {revealState && isCorrectOpt && (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                        {revealState && isPicked && !revealState.isCorrect && (
                          <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Explication immédiate après réponse */}
                {revealState && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`rounded-2xl p-3.5 border text-xs sm:text-sm font-semibold space-y-1 ${
                      revealState.isCorrect
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-500/15 dark:border-emerald-500/40 dark:text-emerald-100'
                        : 'bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-500/15 dark:border-rose-500/40 dark:text-rose-100'
                    }`}
                  >
                    <div className="font-black">
                      {revealState.isCorrect
                        ? 'Exact ! Question suivante…'
                        : 'Fin de partie'}
                    </div>
                    <p className="text-xs opacity-90">{revealState.explanation}</p>
                  </motion.div>
                )}
              </div>
            </motion.div>
          ) : gameOver ? (
            /* ---------- ÉCRAN DE FIN / VICTOIRE ---------- */
            <motion.div
              key="gameover"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-3xl bg-white dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-6 sm:p-8 text-center space-y-5 shadow-md"
            >
              <div
                className={`w-20 h-20 mx-auto rounded-3xl flex items-center justify-center shadow-inner ${
                  gameOver.status === 'WON'
                    ? 'bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300'
                    : gameOver.creditsEarned > 0
                    ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300'
                    : 'bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300'
                }`}
              >
                {gameOver.status === 'WON' ? (
                  <Trophy className="w-10 h-10" />
                ) : gameOver.creditsEarned > 0 ? (
                  <Sparkles className="w-10 h-10" />
                ) : (
                  <Clock className="w-10 h-10" />
                )}
              </div>

              <div className="space-y-1.5">
                <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                  {gameOver.status === 'WON'
                    ? 'Sans-faute exceptionnel !'
                    : gameOver.status === 'TIMEOUT'
                    ? 'Temps écoulé'
                    : 'Défi terminé'}
                </h2>
                <p className="text-sm font-semibold text-slate-600 dark:text-sky-200/80">
                  {gameOver.creditsEarned > 0
                    ? `+${gameOver.creditsEarned} crédits IA ont été ajoutés automatiquement à votre portefeuille.`
                    : gameOver.isRewardEligible
                    ? 'Il faut atteindre au moins 6 bonnes réponses pour débloquer des crédits IA.'
                    : 'Session d’entraînement terminée. Votre récompense quotidienne revient demain (UTC+0).'}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5 max-w-md mx-auto">
                <div className="rounded-2xl bg-slate-50 dark:bg-[#081736] border border-sky-100 dark:border-blue-800/50 p-3">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-sky-200/70">Score</div>
                  <div className="text-xl font-black text-[#0044B4] dark:text-white tabular-nums">
                    {gameOver.correctCount}/{gameOver.totalQuestions}
                  </div>
                </div>
                <div className="rounded-2xl bg-slate-50 dark:bg-[#081736] border border-sky-100 dark:border-blue-800/50 p-3">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-sky-200/70">Temps</div>
                  <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums">
                    {formatSecondsMs(gameOver.totalTimeMs)}
                  </div>
                </div>
                <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/40 p-3">
                  <div className="text-[11px] font-bold text-amber-700 dark:text-amber-200">Crédits</div>
                  <div className="text-xl font-black text-amber-600 dark:text-amber-300 tabular-nums">
                    +{gameOver.creditsEarned}
                  </div>
                </div>
              </div>

              {gameOver.lastExplanation && (
                <div className="rounded-2xl bg-slate-50 dark:bg-[#081736] border border-slate-200 dark:border-blue-800/50 p-3.5 text-xs text-slate-700 dark:text-sky-100/90 max-w-lg mx-auto text-left">
                  <span className="font-black text-[#0044B4] dark:text-sky-300">À retenir : </span>
                  {gameOver.lastExplanation}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                {onOpenAiAnalysis && gameOver.creditsEarned > 0 && (
                  <button
                    type="button"
                    onClick={onOpenAiAnalysis}
                    className="min-h-[48px] px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#0044B4] to-[#0070F3] text-white text-xs sm:text-sm font-black flex items-center gap-2 shadow-sm active:scale-95 transition"
                  >
                    <Brain className="w-4 h-4" />
                    <span>Utiliser mes crédits IA</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSubTab('leaderboard')}
                  className="min-h-[48px] px-5 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-[#0c2044] dark:hover:bg-[#102956] text-slate-900 dark:text-white text-xs sm:text-sm font-black flex items-center gap-2 active:scale-95 transition"
                >
                  <Medal className="w-4 h-4 text-amber-500" />
                  <span>Voir le classement</span>
                </button>
                <button
                  type="button"
                  disabled={isStarting}
                  onClick={handleStartNewGame}
                  className="min-h-[48px] px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-black flex items-center gap-2 active:scale-95 transition disabled:opacity-60"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Rejouer (entraînement)</span>
                </button>
              </div>
            </motion.div>
          ) : (
            /* ---------- ÉCRAN D'ACCUEIL DU JEU ---------- */
            <motion.div
              key="intro"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="space-y-4"
            >
              {/* Statut quotidien */}
              <div
                className={`rounded-3xl p-4 sm:p-5 border flex flex-wrap items-center justify-between gap-3 ${
                  overview?.rewardAvailableToday
                    ? 'bg-emerald-50/90 border-emerald-200 dark:bg-emerald-500/15 dark:border-emerald-500/35'
                    : 'bg-white border-sky-200/80 dark:bg-[#061329] dark:border-blue-800/60'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                      overview?.rewardAvailableToday
                        ? 'bg-emerald-600 text-white'
                        : 'bg-sky-100 text-[#0044B4] dark:bg-sky-500/20 dark:text-sky-200'
                    }`}
                  >
                    {overview?.rewardAvailableToday ? (
                      <Flame className="w-5 h-5" />
                    ) : (
                      <ShieldCheck className="w-5 h-5" />
                    )}
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-sm font-black text-slate-900 dark:text-white">
                      {overview?.rewardAvailableToday
                        ? 'Défi officiel disponible aujourd’hui'
                        : 'Récompense du jour déjà tentée'}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-sky-200/80">
                      {overview?.rewardAvailableToday
                        ? 'Votre première partie du jour attribue automatiquement jusqu’à 30 crédits IA.'
                        : 'Vous pouvez continuer en mode entraînement pour améliorer votre meilleur score au classement.'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isStarting}
                  onClick={handleStartNewGame}
                  className="w-full sm:w-auto min-h-[50px] px-6 py-3 rounded-2xl bg-gradient-to-r from-[#0044B4] to-[#0070F3] hover:from-[#003a99] hover:to-[#0060d6] text-white text-sm font-black flex items-center justify-center gap-2 shadow-md active:scale-95 transition disabled:opacity-60"
                >
                  {isStarting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4 fill-white" />
                  )}
                  <span>
                    {overview?.rewardAvailableToday ? 'Lancer le défi' : 'Jouer en entraînement'}
                  </span>
                </button>
              </div>

              {/* Règles & Barème */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-3xl bg-white dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-5 space-y-3.5 shadow-xs">
                  <h2 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                    Règles du défi
                  </h2>
                  <ul className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-sky-100/90">
                    <li className="flex items-start gap-2.5">
                      <span className="w-6 h-6 rounded-lg bg-sky-100 dark:bg-sky-500/20 text-[#0044B4] dark:text-sky-200 font-black text-xs flex items-center justify-center shrink-0">
                        10
                      </span>
                      <span>
                        <strong>10 questions exigeantes</strong> à difficulté progressive : tactique, joueurs, schémas de jeu, situations réelles et records.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-6 h-6 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 font-black text-xs flex items-center justify-center shrink-0">
                        20s
                      </span>
                      <span>
                        <strong>20 secondes maximum</strong> par question avec chronomètre validé côté serveur.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-6 h-6 rounded-lg bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 font-black text-xs flex items-center justify-center shrink-0">
                        1
                      </span>
                      <span>
                        <strong>Mort subite :</strong> une seule erreur ou un temps écoulé met immédiatement fin à la partie.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-6 h-6 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                        <ShieldCheck className="w-3.5 h-3.5" />
                      </span>
                      <span>
                        <strong>Anti-triche strict :</strong> une seule tentative récompensée par jour (UTC+0) et un seul clic par question.
                      </span>
                    </li>
                  </ul>
                </div>

                <div className="rounded-3xl bg-white dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-5 space-y-3.5 shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                      Récompenses en crédits IA
                    </h2>
                    {overview?.totalBankSize ? (
                      <span className="text-[11px] font-bold text-slate-500 dark:text-sky-200/70">
                        {overview.totalBankSize} questions vérifiées
                      </span>
                    ) : null}
                  </div>
                  <div className="space-y-2">
                    {(
                      overview?.rules?.rewards || [
                        { min: 10, max: 10, credits: 30, label: '10 / 10' },
                        { min: 8, max: 9, credits: 10, label: '8 à 9 / 10' },
                        { min: 6, max: 7, credits: 5, label: '6 à 7 / 10' },
                        { min: 0, max: 5, credits: 0, label: 'Moins de 6' },
                      ]
                    ).map((r) => (
                      <div
                        key={r.label}
                        className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl border ${
                          r.credits >= 30
                            ? 'bg-amber-50 border-amber-200 dark:bg-amber-500/15 dark:border-amber-500/40'
                            : r.credits > 0
                            ? 'bg-sky-50/70 border-sky-100 dark:bg-[#081736] dark:border-blue-800/50'
                            : 'bg-slate-50 border-slate-200/80 dark:bg-[#061124] dark:border-slate-800'
                        }`}
                      >
                        <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {r.label}
                        </span>
                        <span
                          className={`text-xs sm:text-sm font-black tabular-nums ${
                            r.credits >= 30
                              ? 'text-amber-700 dark:text-amber-300'
                              : r.credits > 0
                              ? 'text-[#0044B4] dark:text-sky-300'
                              : 'text-slate-400'
                          }`}
                        >
                          {r.credits} crédit{r.credits > 1 ? 's' : ''} IA
                        </span>
                      </div>
                    ))}
                  </div>
                  {userRank && (
                    <div className="pt-1 text-xs font-bold text-slate-600 dark:text-sky-200/80 flex items-center justify-between">
                      <span>Votre rang actuel</span>
                      <span className="text-[#0044B4] dark:text-amber-300 font-black tabular-nums">
                        #{userRank} au classement
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}

      {/* ==================== ONGLET CLASSEMENT ==================== */}
      {subTab === 'leaderboard' && (
        <div className="rounded-3xl bg-white dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                Classement des meilleurs joueurs
              </h2>
              <p className="text-xs text-slate-500 dark:text-sky-200/70">
                Uniquement les scores réels vérifiés côté serveur (aucun bot).
              </p>
            </div>
            {userRank && (
              <span className="px-3 py-1 rounded-xl bg-sky-100 dark:bg-sky-500/20 text-[#0044B4] dark:text-sky-200 text-xs font-black tabular-nums">
                Votre rang : #{userRank}
              </span>
            )}
          </div>

          {!overview?.leaderboard || overview.leaderboard.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 dark:bg-[#081736] border border-dashed border-sky-200 dark:border-blue-800/60 p-8 text-center space-y-2">
              <Medal className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-sm font-black text-slate-800 dark:text-white">
                Aucun score enregistré pour le moment
              </div>
              <p className="text-xs text-slate-500 dark:text-sky-200/70">
                Soyez le premier membre à prendre la tête du classement Football Challenge.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {overview.leaderboard.map((entry, idx) => {
                const rank = idx + 1;
                const isMe = entry.userId === user.id;
                return (
                  <div
                    key={entry.userId}
                    className={`rounded-2xl p-3 border flex items-center gap-3 ${
                      isMe
                        ? 'bg-sky-50 border-[#0044B4]/40 dark:bg-sky-500/15 dark:border-sky-400/40'
                        : 'bg-slate-50/70 border-slate-200/80 dark:bg-[#081736] dark:border-blue-800/50'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-black shrink-0 tabular-nums ${
                        rank === 1
                          ? 'bg-amber-400 text-amber-950'
                          : rank === 2
                          ? 'bg-slate-300 text-slate-900'
                          : rank === 3
                          ? 'bg-orange-300 text-orange-950'
                          : 'bg-white dark:bg-[#0d2248] text-slate-700 dark:text-sky-200 border border-slate-200 dark:border-blue-800/50'
                      }`}
                    >
                      {rank}
                    </div>

                    {entry.userAvatar ? (
                      <img
                        src={entry.userAvatar}
                        alt={entry.userName}
                        className="w-9 h-9 rounded-full object-cover border border-white/80 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-[#0044B4] text-white text-xs font-black flex items-center justify-center shrink-0">
                        {getInitials(entry.userName)}
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                        {entry.userName}
                        {isMe && (
                          <span className="ml-1.5 text-[10px] font-extrabold text-[#0044B4] dark:text-sky-300">
                            (Vous)
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-sky-200/70 tabular-nums">
                        {entry.gamesPlayed} partie{entry.gamesPlayed > 1 ? 's' : ''} ·{' '}
                        {entry.perfectRuns > 0 ? `${entry.perfectRuns} parfait · ` : ''}
                        {formatSecondsMs(entry.bestTimeMs)}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-sm sm:text-base font-black text-[#0044B4] dark:text-amber-300 tabular-nums">
                        {entry.bestScore}/10
                      </div>
                      <div className="text-[10px] font-bold text-amber-700 dark:text-amber-200/90 tabular-nums">
                        {entry.totalCreditsEarned} cr.
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== ONGLET CRÉDITS & HISTORIQUE ==================== */}
      {subTab === 'history' && (
        <div className="space-y-4">
          {/* Portefeuille réel de crédits IA */}
          <div className="rounded-3xl bg-white dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-5 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <Coins className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900 dark:text-white">
                    Portefeuille de crédits d&apos;analyse IA
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-sky-200/70">
                    Synchronisé automatiquement avec vos gains Football Challenge.
                  </p>
                </div>
              </div>
              {onOpenAiAnalysis && (
                <button
                  type="button"
                  onClick={onOpenAiAnalysis}
                  className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#EEF4FC] hover:bg-blue-100 dark:bg-[#0c2044] dark:hover:bg-[#123066] text-[#0044B4] dark:text-sky-200 text-xs font-black flex items-center gap-1.5 transition"
                >
                  <span>Analyse IA</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 p-3">
                <div className="text-[11px] font-bold text-amber-700 dark:text-amber-200">Solde actuel</div>
                <div className="text-xl font-black text-amber-700 dark:text-amber-300 tabular-nums">
                  {overview?.wallet?.balance ?? 0}
                </div>
              </div>
              <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 p-3">
                <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-200">Total gagné</div>
                <div className="text-xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {overview?.wallet?.totalEarned ?? 0}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 dark:bg-[#081736] border border-slate-200 dark:border-blue-800/50 p-3">
                <div className="text-[11px] font-bold text-slate-500 dark:text-sky-200/70">Utilisés</div>
                <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums">
                  {overview?.wallet?.totalSpent ?? 0}
                </div>
              </div>
            </div>

            {overview?.wallet?.transactions && overview.wallet.transactions.length > 0 && (
              <div className="space-y-2 pt-1">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-sky-200/70">
                  Derniers mouvements
                </h3>
                {overview.wallet.transactions.slice(0, 8).map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#081736] border border-slate-200/70 dark:border-blue-800/50"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {tx.reason}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-sky-200/65">
                        {formatFrenchDateTime(tx.createdAt)} UTC+0
                      </div>
                    </div>
                    <span
                      className={`text-xs font-black tabular-nums shrink-0 ${
                        tx.type === 'credit'
                          ? 'text-emerald-600 dark:text-emerald-300'
                          : 'text-rose-600 dark:text-rose-300'
                      }`}
                    >
                      {tx.type === 'credit' ? '+' : '-'}
                      {tx.amount} cr.
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Historique des parties */}
          <div className="rounded-3xl bg-white dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-5 space-y-3 shadow-xs">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              Historique de vos parties
            </h3>
            {!overview?.history || overview.history.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-sky-200/70 py-4 text-center">
                Vous n&apos;avez pas encore disputé de partie de Football Challenge.
              </p>
            ) : (
              <div className="space-y-2">
                {overview.history.map((h) => (
                  <div
                    key={h.sessionId}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#081736] border border-slate-200/70 dark:border-blue-800/50"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                        <span className="tabular-nums">
                          {h.score}/{h.totalQuestions}
                        </span>
                        <span className="text-[11px] font-bold text-slate-500 dark:text-sky-200/75">
                          {getStatusLabel(h.status)}
                        </span>
                        <span className="text-[10px] font-extrabold text-[#0044B4] dark:text-sky-300">
                          {h.isRewardEligible ? 'Officiel' : 'Entraînement'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-sky-200/65 tabular-nums">
                        {formatFrenchDateTime(h.playedAt)} · {formatSecondsMs(h.totalTimeMs)}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-black tabular-nums shrink-0 ${
                        h.creditsEarned > 0
                          ? 'text-amber-600 dark:text-amber-300'
                          : 'text-slate-400'
                      }`}
                    >
                      +{h.creditsEarned} cr.
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
