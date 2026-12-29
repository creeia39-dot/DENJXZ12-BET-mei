import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  Info,
  X,
  BarChart3,
  ShieldAlert,
  ShieldCheck,
  History,
  RefreshCw,
  Volume2,
  VolumeX,
  Trash2,
  AlertCircle,
  TrendingUp,
  TrendingDown,
  Minus,
  Check,
  Play,
  BookmarkCheck,
  BookOpen,
  Calculator,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import orchardBg from '../assets/images/fortune_pomme_orchard_bg_1797974986337.jpg';
import { useAuth } from '../context/AuthContext';
import {
  FORTUNE_POMME_COLS,
  FORTUNE_POMME_ROWS,
  FORTUNE_POMME_ROW_RULES,
  FortunePommeAnalysisSnapshot,
  FortunePommeOutcome,
  FortunePommePickRecord,
  FortunePommeStatePayload,
  getRowRule,
} from '../utils/fortunePommeAnalytics';

interface FortunePommeSignalTabProps {
  onBack?: () => void;
}

type SignalSubTab = 'signal' | 'history' | 'stats' | 'method';
type SimStatus = 'IDLE' | 'PLAYING' | 'FINISHED';

interface ActiveSimulation {
  status: SimStatus;
  currentRow: number; // 1 (bottom) .. 10 (top)
  clearedRows: number;
  trapMap: number[][]; // trapMap[row-1] = array of bitten column indices (0..4)
  picks: FortunePommePickRecord[];
  outcome: FortunePommeOutcome | null;
}

function secureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return arr[0] % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

function generateFairSimulationTrapMap(): number[][] {
  return FORTUNE_POMME_ROW_RULES.map((rule) => {
    const indices = Array.from({ length: FORTUNE_POMME_COLS }, (_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = secureRandomInt(i + 1);
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    return indices.slice(0, rule.trapCount);
  });
}

function createFreshSimulation(): ActiveSimulation {
  return {
    status: 'PLAYING',
    currentRow: 1,
    clearedRows: 0,
    trapMap: generateFairSimulationTrapMap(),
    picks: [],
    outcome: null,
  };
}

function playAppleChime(kind: 'safe' | 'trap' | 'save' | 'analyze', enabled: boolean): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const tone = (freq: number, dur: number, delay: number, wave: OscillatorType, vol = 0.06) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + delay);
      gain.gain.setValueAtTime(0.001, now + delay);
      gain.gain.exponentialRampToValueAtTime(vol, now + delay + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.02);
    };
    if (kind === 'safe') {
      tone(587.33, 0.11, 0, 'sine', 0.07);
      tone(783.99, 0.15, 0.06, 'sine', 0.07);
    } else if (kind === 'save') {
      tone(523.25, 0.11, 0, 'triangle', 0.07);
      tone(659.25, 0.11, 0.07, 'triangle', 0.07);
      tone(1046.5, 0.24, 0.14, 'sine', 0.08);
    } else if (kind === 'analyze') {
      tone(440, 0.1, 0, 'sine', 0.05);
      tone(659.25, 0.16, 0.07, 'sine', 0.06);
    } else {
      tone(230, 0.16, 0, 'sawtooth', 0.05);
      tone(155, 0.26, 0.1, 'sawtooth', 0.06);
    }
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 700);
  } catch {
    // ignore blocked AudioContext
  }
}

function formatShortTime(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

type AppleVisualState = 'intact' | 'safe' | 'bitten' | 'revealed_trap' | 'revealed_safe';

/**
 * Médaillon en bois sculpté fidèle au style visuel de référence :
 * - Inactif : disque en bois brun veiné avec encoches d'écorce et liseré cyan-turquoise.
 * - Rangée active : même disque avec emblème en bois doré lié d'un ruban turquoise lumineux.
 * - Révélé sain : pomme entière dorée/rouge avec coche ✓.
 * - Révélé piégé : trognon de pomme croquée avec croix ×.
 */
const RoundAppleSprite: React.FC<{
  state: AppleVisualState;
  activeRow: boolean;
}> = ({ state, activeRow }) => {
  if (state === 'bitten' || state === 'revealed_trap') {
    const isPickedTrap = state === 'bitten';
    return (
      <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-12 sm:h-12 shrink-0" aria-hidden="true">
        <defs>
          <radialGradient id={`trapDisc-${state}`} cx="45%" cy="40%" r="58%">
            <stop offset="0%" stopColor={isPickedTrap ? '#7F1D1D' : '#3F271B'} />
            <stop offset="100%" stopColor={isPickedTrap ? '#3B0A0A' : '#1E140E'} />
          </radialGradient>
        </defs>
        <circle
          cx="32"
          cy="32"
          r="29"
          fill={`url(#trapDisc-${state})`}
          stroke={isPickedTrap ? '#F87171' : '#4C2B18'}
          strokeWidth={isPickedTrap ? '2.5' : '2'}
          opacity={isPickedTrap ? 1 : 0.78}
        />
        <path d="M31 15 C31 10, 35 8, 38 9" stroke="#78350F" strokeWidth="2.8" strokeLinecap="round" fill="none" />
        <path
          d="M32 18 C23 15, 15 21, 15 32 C15 43, 22 50, 29 49.5 C31 49.3, 33 49.3, 35 49.5 C42 50, 49 43, 49 32 C49 28, 42 29, 41 33 C40 37, 45 40, 45 40 C39 45, 34 43, 32 39 C30 43, 25 45, 19 40 C19 40, 24 37, 23 33 C22 29, 15 28, 15 32"
          fill={isPickedTrap ? '#FEF3C7' : '#D6D3D1'}
          opacity={isPickedTrap ? 0.96 : 0.72}
        />
        <path
          d="M27 29 L37 39 M37 29 L27 39"
          stroke={isPickedTrap ? '#991B1B' : '#44403C'}
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (state === 'safe' || state === 'revealed_safe') {
    const isPickedSafe = state === 'safe';
    return (
      <svg
        viewBox="0 0 64 64"
        className={`w-11 h-11 sm:w-12 sm:h-12 shrink-0 ${
          isPickedSafe ? 'drop-shadow-[0_4px_12px_rgba(163,230,53,0.65)]' : ''
        }`}
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`safeDisc-${state}`} cx="42%" cy="34%" r="65%">
            <stop offset="0%" stopColor={isPickedSafe ? '#4D7C0F' : '#1E462F'} />
            <stop offset="100%" stopColor={isPickedSafe ? '#14532D' : '#0B2418'} />
          </radialGradient>
          <radialGradient id={`safeApple-${state}`} cx="34%" cy="28%" r="72%">
            <stop offset="0%" stopColor={isPickedSafe ? '#FEF08A' : '#86EFAC'} />
            <stop offset="35%" stopColor={isPickedSafe ? '#EF4444' : '#22C55E'} />
            <stop offset="80%" stopColor={isPickedSafe ? '#B91C1C' : '#15803D'} />
            <stop offset="100%" stopColor={isPickedSafe ? '#7F1D1D' : '#14532D'} />
          </radialGradient>
        </defs>
        <circle
          cx="32"
          cy="32"
          r="29"
          fill={`url(#safeDisc-${state})`}
          stroke={isPickedSafe ? '#BEF264' : '#34D399'}
          strokeWidth={isPickedSafe ? '2.6' : '1.6'}
          opacity={isPickedSafe ? 1 : 0.85}
        />
        <path d="M31 17 C31 11, 36 8, 39 9" stroke="#5C3A21" strokeWidth="3" strokeLinecap="round" fill="none" />
        <path d="M33 16 C37 10, 44 10, 46 15 C42 18, 36 18.5, 33 16 Z" fill="#4ADE80" stroke="#14532D" strokeWidth="1" />
        <path
          d="M32 19 C23 15, 14 22, 14 34 C14 45, 22 52, 29 51 C31 50.7, 33 50.7, 35 51 C42 52, 50 45, 50 34 C50 22, 41 15, 32 19 Z"
          fill={`url(#safeApple-${state})`}
        />
        <ellipse cx="24" cy="28" rx="3.8" ry="6" transform="rotate(-22 24 28)" fill="#FFFFFF" opacity="0.45" />
        {isPickedSafe && (
          <path
            d="M25 36 L30 41 L40 30"
            stroke="#FFFFFF"
            strokeWidth="3.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        )}
      </svg>
    );
  }

  // Carved brown wooden medallion (matching the reference screenshot)
  return (
    <svg
      viewBox="0 0 64 64"
      className={`w-11 h-11 sm:w-12 sm:h-12 shrink-0 transition-transform duration-150 ${
        activeRow
          ? 'drop-shadow-[0_6px_14px_rgba(245,158,11,0.45)]'
          : 'drop-shadow-[0_4px_8px_rgba(2,20,12,0.5)]'
      }`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={activeRow ? 'woodActiveBg' : 'woodIdleBg'} cx="45%" cy="28%" r="72%">
          <stop offset="0%" stopColor={activeRow ? '#C97B3A' : '#A96134'} />
          <stop offset="55%" stopColor={activeRow ? '#8F4D22' : '#7D3F1C'} />
          <stop offset="100%" stopColor={activeRow ? '#592B11' : '#4E230E'} />
        </radialGradient>
        <linearGradient id="cyanRim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#5EEAD4" />
          <stop offset="55%" stopColor="#0891B2" />
          <stop offset="100%" stopColor="#451A03" />
        </linearGradient>
        <linearGradient id="woodTokenGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="32%" stopColor="#F59E0B" />
          <stop offset="78%" stopColor="#B45309" />
          <stop offset="100%" stopColor="#78350F" />
        </linearGradient>
      </defs>

      {/* Outer dark bevel */}
      <circle cx="32" cy="32" r="30.5" fill="#3B1A09" />
      {/* Subtle teal-cyan inner glow ring matching reference medallions */}
      <circle
        cx="32"
        cy="32"
        r="28.6"
        fill={`url(#${activeRow ? 'woodActiveBg' : 'woodIdleBg'})`}
        stroke={activeRow ? '#FDE047' : 'url(#cyanRim)'}
        strokeWidth={activeRow ? '1.8' : '2.1'}
      />

      {/* Horizontal carved wood grain streaks */}
      <path d="M9 21 Q22 18 35 20 T55 22" stroke="#4D220D" strokeWidth="1.3" fill="none" opacity="0.55" />
      <path d="M6 31 Q20 28 36 30 T58 31" stroke="#4D220D" strokeWidth="1.4" fill="none" opacity="0.5" />
      <path d="M8 42 Q22 40 38 42 T56 41" stroke="#4D220D" strokeWidth="1.3" fill="none" opacity="0.55" />
      <path d="M14 50 Q29 48 44 50 T51 49" stroke="#D99B66" strokeWidth="0.9" fill="none" opacity="0.32" />

      {/* Top warm highlight */}
      <ellipse cx="27" cy="14" rx="14" ry="5" fill="#FDBA74" opacity={activeRow ? 0.36 : 0.22} />

      {/* Edge bark notch marks (characteristic of reference wooden discs) */}
      <path d="M7 22 L11 26 L6 28" fill="#3B1A09" opacity="0.72" />
      <path d="M56 38 L51 42 L56 44" fill="#3B1A09" opacity="0.68" />
      <path d="M15 52 L21 48 L22 54" fill="#3B1A09" opacity="0.68" />

      {/* Cyan inner crescent sheen on bottom-left edge */}
      <path
        d="M12 45 A24 24 0 0 1 11 19"
        stroke="#22D3EE"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
        opacity={activeRow ? 0.72 : 0.6}
      />

      {/* Active row: golden carved wooden tied-bundle emblem bound with cyan ribbon */}
      {activeRow && (
        <g transform="translate(0, 1)">
          {/* Soft golden halo behind emblem */}
          <ellipse cx="32" cy="31" rx="19" ry="18" fill="#FACC15" opacity="0.2" />
          {/* Top cap dome */}
          <path
            d="M32 10 C42 12, 48 20, 49 26 C49 28.5, 45 29.5, 32 29.5 C19 29.5, 15 28.5, 15 26 C16 20, 22 12, 32 10 Z"
            fill="url(#woodTokenGold)"
            stroke="#5C2B0E"
            strokeWidth="1.5"
          />
          {/* Carved vertical lines on cap */}
          <path d="M24 14 Q23 21 24 28" stroke="#78350F" strokeWidth="1.1" fill="none" opacity="0.65" />
          <path d="M32 11 L32 28.5" stroke="#78350F" strokeWidth="1.1" fill="none" opacity="0.65" />
          <path d="M40 14 Q41 21 40 28" stroke="#78350F" strokeWidth="1.1" fill="none" opacity="0.65" />
          {/* Stem body */}
          <path
            d="M23 29 L41 29 L43 49 C37 51, 27 51, 21 49 Z"
            fill="url(#woodTokenGold)"
            stroke="#5C2B0E"
            strokeWidth="1.5"
          />
          <path d="M28 30 L27 49 M36 30 L37 49" stroke="#78350F" strokeWidth="1.1" opacity="0.6" />
          {/* Iconic cyan/turquoise ribbon band wrapped around the waist */}
          <path
            d="M20 35 C27 33, 37 33, 44 35 L44 39 C37 37, 27 37, 20 39 Z"
            fill="#22D3EE"
            stroke="#0E7490"
            strokeWidth="1.1"
          />
          <path
            d="M26 37 L21 46 L25 46 L30 37 Z"
            fill="#06B6D4"
            stroke="#0E7490"
            strokeWidth="0.9"
          />
          {/* Specular gleam */}
          <ellipse cx="26" cy="18" rx="4" ry="2.2" transform="rotate(-24 26 18)" fill="#FEF9C3" opacity="0.7" />
        </g>
      )}
    </svg>
  );
};

function getRiskPresentation(analysis: FortunePommeAnalysisSnapshot | null) {
  if (!analysis || analysis.riskLevel === 'INDETERMINATE') {
    return {
      label: analysis?.riskLabel || 'Indéterminé',
      color: 'text-amber-100',
      barClass: 'bg-amber-300/60',
      barWidth: '18%',
      Icon: AlertCircle,
    };
  }
  if (analysis.riskLevel === 'LOW') {
    return {
      label: analysis.riskLabel,
      color: 'text-emerald-200',
      barClass: 'bg-emerald-400',
      barWidth: '30%',
      Icon: ShieldCheck,
    };
  }
  if (analysis.riskLevel === 'MODERATE') {
    return {
      label: analysis.riskLabel,
      color: 'text-amber-200',
      barClass: 'bg-amber-400',
      barWidth: '62%',
      Icon: ShieldAlert,
    };
  }
  return {
    label: analysis.riskLabel,
    color: 'text-rose-200',
    barClass: 'bg-rose-400',
    barWidth: '92%',
    Icon: ShieldAlert,
  };
}

export const FortunePommeSignalTab: React.FC<FortunePommeSignalTabProps> = ({ onBack }) => {
  const { authFetch } = useAuth();
  const prefersReduced = useReducedMotion();

  const [stateData, setStateData] = useState<FortunePommeStatePayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSavingRound, setIsSavingRound] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<SignalSubTab>('signal');
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [showAssistantModal, setShowAssistantModal] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [confirmClear, setConfirmClear] = useState(false);

  const [sim, setSim] = useState<ActiveSimulation>(() => createFreshSimulation());

  const loadState = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/fortune-pomme/state');
      const data = await res.json();
      if (!res.ok || !data?.success || !data.state) {
        setErrorMsg(data?.error || 'Impossible de charger les données Fortune Pomme.');
        return;
      }
      setStateData(data.state);
    } catch {
      setErrorMsg('Erreur réseau lors du chargement de Fortune Pomme.');
    } finally {
      setIsLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const persistRound = useCallback(
    async (outcome: FortunePommeOutcome, picks: FortunePommePickRecord[]) => {
      if (picks.length === 0) return;
      setIsSavingRound(true);
      try {
        const res = await authFetch('/api/fortune-pomme/round', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ outcome, picks }),
        });
        const data = await res.json();
        if (res.ok && data?.success && data.state) {
          setStateData(data.state);
        } else {
          setErrorMsg(data?.error || 'Impossible d’enregistrer la partie simulée.');
        }
      } catch {
        setErrorMsg('Erreur réseau lors de l’enregistrement de la partie.');
      } finally {
        setIsSavingRound(false);
      }
    },
    [authFetch]
  );

  const handleStartNewSim = () => {
    setFeedbackMsg(null);
    setErrorMsg(null);
    setSim(createFreshSimulation());
  };

  const handlePickApple = async (row: number, col: number) => {
    if (sim.status !== 'PLAYING' || row !== sim.currentRow) return;
    const trapsForRow = sim.trapMap[row - 1] || [];
    const isSafe = !trapsForRow.includes(col);
    const nextPick: FortunePommePickRecord = { row, col, safe: isSafe };
    const nextPicks = [...sim.picks, nextPick];

    if (!isSafe) {
      playAppleChime('trap', soundEnabled);
      setSim({
        ...sim,
        status: 'FINISHED',
        picks: nextPicks,
        outcome: 'TRAP',
      });
      setFeedbackMsg(`Pomme croquée à la rangée ${row}. Résultat enregistré dans l'historique simulé.`);
      await persistRound('TRAP', nextPicks);
      return;
    }

    const nextCleared = sim.clearedRows + 1;
    if (row >= FORTUNE_POMME_ROWS) {
      playAppleChime('save', soundEnabled);
      setSim({
        ...sim,
        status: 'FINISHED',
        clearedRows: nextCleared,
        currentRow: row + 1,
        picks: nextPicks,
        outcome: 'CLEARED',
      });
      setFeedbackMsg(`Grille complète (10/10 rangées). Simulation enregistrée.`);
      await persistRound('CLEARED', nextPicks);
      return;
    }

    playAppleChime('safe', soundEnabled);
    setSim({
      ...sim,
      clearedRows: nextCleared,
      currentRow: row + 1,
      picks: nextPicks,
    });
  };

  const handleSaveCurrentRun = async () => {
    if (sim.status !== 'PLAYING' || sim.clearedRows === 0) return;
    playAppleChime('save', soundEnabled);
    setSim({
      ...sim,
      status: 'FINISHED',
      outcome: 'SAVED',
    });
    setFeedbackMsg(`Simulation arrêtée et enregistrée à la rangée ${sim.clearedRows}/${FORTUNE_POMME_ROWS}.`);
    await persistRound('SAVED', sim.picks);
  };

  const handleRunAnalysis = async () => {
    setIsAnalyzing(true);
    setErrorMsg(null);
    setFeedbackMsg(null);
    playAppleChime('analyze', soundEnabled);
    try {
      const res = await authFetch('/api/fortune-pomme/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (!res.ok || !data?.success || !data.state) {
        setErrorMsg(data?.error || 'Impossible de lancer l’analyse statistique.');
        return;
      }
      setStateData(data.state);
      const count = data.analysis?.sampleSize ?? 0;
      setFeedbackMsg(
        count === 0
          ? 'Analyse enregistrée : données insuffisantes (0 partie disponible). Jouez des simulations sur la grille.'
          : `Analyse mise à jour sur ${count} partie(s) réelle(s) enregistrée(s) et ajoutée à l’historique.`
      );
      setSubTab('signal');
    } catch {
      setErrorMsg('Erreur réseau lors de l’exécution de l’analyse.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleToggleAutoAnalysis = async () => {
    const nextVal = !(stateData?.autoAnalysisEnabled ?? true);
    try {
      const res = await authFetch('/api/fortune-pomme/auto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: nextVal }),
      });
      const data = await res.json();
      if (res.ok && data?.success && data.state) {
        setStateData(data.state);
      }
    } catch {
      setErrorMsg('Impossible de mettre à jour la préférence d’analyse automatique.');
    }
  };

  const handleDeleteAnalysis = async (id: string) => {
    try {
      const res = await authFetch(`/api/fortune-pomme/analysis/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (res.ok && data?.success && data.state) {
        setStateData(data.state);
      }
    } catch {
      setErrorMsg('Impossible de supprimer cette analyse.');
    }
  };

  const handleClearLocal = async () => {
    try {
      const res = await authFetch('/api/fortune-pomme/clear', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data?.success && data.state) {
        setStateData(data.state);
        setConfirmClear(false);
        setFeedbackMsg('Historique local Fortune Pomme réinitialisé.');
      }
    } catch {
      setErrorMsg('Erreur lors de la réinitialisation.');
    }
  };

  const latestAnalysis = stateData?.latestAnalysis || null;
  const riskInfo = getRiskPresentation(latestAnalysis);
  const RiskIcon = riskInfo.Icon;
  const summary = stateData?.summaryStats;
  const displayRows = useMemo(
    () => Array.from({ length: FORTUNE_POMME_ROWS }, (_, i) => FORTUNE_POMME_ROWS - i),
    []
  );

  const rowComparisonData = useMemo(() => {
    if (!latestAnalysis) {
      return FORTUNE_POMME_ROW_RULES.map((r) => ({
        row: `R${r.row}`,
        theorique: r.theoreticalSafeRate,
        observe: null as number | null,
      }));
    }
    return latestAnalysis.rowStats.map((rs) => ({
      row: `R${rs.row}`,
      theorique: rs.theoreticalRate,
      observe: rs.survivalRate,
    }));
  }, [latestAnalysis]);

  const currentRule = getRowRule(Math.min(FORTUNE_POMME_ROWS, Math.max(1, sim.currentRow)));
  const savedMultiplier = sim.clearedRows > 0 ? getRowRule(sim.clearedRows).multiplierLabel : 1.0;

  return (
    <div className="max-w-6xl mx-auto px-2 sm:px-4 py-3 sm:py-4">
      <div className="relative rounded-[28px] overflow-hidden shadow-[0_24px_60px_rgba(2,28,16,0.6)] border border-emerald-300/25">
        {/* Natural emerald-teal forest backdrop matching reference screenshot */}
        <img
          src={orchardBg}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none saturate-125"
        />
        {/* Teal-emerald volumetric light shafts + dark moss vignette matching screenshot */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#071C13]/82 via-[#0A3A2B]/62 to-[#052315]/92 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_22%_30%,rgba(20,184,166,0.38),transparent_55%),radial-gradient(ellipse_at_75%_38%,rgba(163,230,53,0.28),transparent_50%)] pointer-events-none"
        />
        {/* Foreground fern leaf silhouettes on bottom-right matching reference */}
        <svg
          viewBox="0 0 280 180"
          aria-hidden="true"
          className="absolute bottom-0 right-0 w-56 sm:w-72 h-auto pointer-events-none select-none opacity-85"
        >
          <path d="M275 180 C240 130, 195 95, 130 68 C178 96, 218 134, 245 180 Z" fill="#063B20" />
          <path d="M265 180 C235 120, 215 70, 200 20 C218 68, 240 118, 275 180 Z" fill="#0A5C2F" />
          <path d="M225 142 L195 112 L212 122 Z M210 124 L172 95 L193 108 Z M192 106 L152 80 L176 92 Z M172 90 L132 68 L158 79 Z" fill="#042E18" />
          <path d="M242 155 C215 115, 175 100, 118 102 C170 116, 205 135, 224 180 Z" fill="#084C26" />
          <path d="M280 180 L280 42 C258 88, 246 135, 240 180 Z" fill="#0B6E38" opacity="0.88" />
        </svg>

        <div className="relative z-10 text-emerald-50">
          {/* 1. BARRE SUPÉRIEURE : Retour | FORTUNE POMME | Informations (fidèle au style minimaliste) */}
          <header className="flex items-center justify-between gap-4 px-4 sm:px-6 h-14 sm:h-16 bg-gradient-to-b from-black/55 to-transparent">
            <button
              type="button"
              onClick={onBack}
              aria-label="Retour à DENJXZ12 BET"
              className="min-w-[44px] min-h-[44px] rounded-full hover:bg-white/10 text-white flex items-center justify-center transition-colors shrink-0 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>

            <h1 className="text-base sm:text-lg font-extrabold tracking-widest text-white uppercase whitespace-nowrap truncate drop-shadow-sm">
              FORTUNE POMME
            </h1>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowAssistantModal(true)}
                aria-label="Ouvrir l'Assistant Stratégique Apple of Fortune"
                className="min-h-[38px] px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-100 text-xs font-extrabold flex items-center gap-1.5 transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                <Calculator className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="hidden sm:inline">Assistant Stratégique</span>
                <span className="sm:hidden">Assistant</span>
              </button>

              <button
                type="button"
                onClick={() => setShowInfoModal(true)}
                aria-label="Informations et méthode statistique"
                className="min-w-[44px] min-h-[44px] rounded-full hover:bg-white/10 text-white flex items-center justify-center transition-colors shrink-0 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                <span className="w-7 h-7 rounded-full border-2 border-white flex items-center justify-center">
                  <Info className="w-4 h-4" />
                </span>
              </button>
            </div>
          </header>

          {/* Main responsive grid: vertical apple board + Signal Cockpit */}
          <div className="p-3 sm:p-5 lg:p-6 grid grid-cols-1 lg:grid-cols-[minmax(350px,450px)_1fr] gap-5 lg:gap-7 items-start">
            {/* COLONNE GAUCHE : GRILLE VERTICALE DES MÉDAILLONS EN BOIS (10 × 5) FIDÈLE À LA RÉFÉRENCE */}
            <section aria-label="Grille verticale des pommes">
              <div className="space-y-3">
                {/* Vertical rows from 10 (top, faded into forest mist) down to 1 (bottom, bright active wood) */}
                <div className="space-y-1.5" role="grid" aria-label="10 rangées de 5 médaillons">
                  {displayRows.map((rowNum) => {
                    const rule = getRowRule(rowNum);
                    const pick = sim.picks.find((p) => p.row === rowNum);
                    const isActiveRow = sim.status === 'PLAYING' && sim.currentRow === rowNum;
                    const rowTraps = sim.trapMap[rowNum - 1] || [];
                    // Distance above current row drives the soft misty fade seen in the reference screenshot
                    const rowsAbove = Math.max(0, rowNum - sim.currentRow);
                    const fadeOpacity =
                      isActiveRow || pick || sim.status === 'FINISHED'
                        ? 1
                        : Math.max(0.32, 1 - rowsAbove * 0.095);

                    return (
                      <div
                        key={rowNum}
                        role="row"
                        style={{ opacity: fadeOpacity }}
                        className="grid grid-cols-[62px_1fr] sm:grid-cols-[72px_1fr] items-center gap-2 sm:gap-2.5 transition-opacity duration-200"
                      >
                        {/* Left rounded green capsule indicator matching reference screenshot */}
                        <div
                          className={`h-7 sm:h-8 rounded-full px-2 flex items-center justify-center font-mono text-[11px] font-bold tabular-nums transition-colors ${
                            isActiveRow
                              ? 'bg-[#63B52A] text-white shadow-[0_0_16px_rgba(99,181,42,0.55)]'
                              : pick?.safe
                              ? 'bg-[#2C6B28] text-lime-100'
                              : pick && !pick.safe
                              ? 'bg-rose-900/85 text-rose-100'
                              : 'bg-[#0C2B1B]/80 text-emerald-100/70'
                          }`}
                        >
                          x{rule.multiplierLabel.toFixed(rule.multiplierLabel >= 100 ? 0 : 2)}
                        </div>

                        {/* 5 carved round wooden medallions */}
                        <div className="grid grid-cols-5 gap-1 sm:gap-1.5">
                          {Array.from({ length: FORTUNE_POMME_COLS }, (_, colIdx) => {
                            const isPickedHere = pick?.col === colIdx;
                            const isTrap = rowTraps.includes(colIdx);
                            let visual: AppleVisualState = 'intact';

                            if (isPickedHere) {
                              visual = pick.safe ? 'safe' : 'bitten';
                            } else if (sim.status === 'FINISHED' && (pick || rowNum === sim.currentRow)) {
                              visual = isTrap ? 'revealed_trap' : 'revealed_safe';
                            }

                            return (
                              <motion.button
                                key={colIdx}
                                type="button"
                                disabled={!isActiveRow}
                                whileTap={isActiveRow && !prefersReduced ? { scale: 0.9 } : undefined}
                                whileHover={isActiveRow && !prefersReduced ? { scale: 1.07 } : undefined}
                                transition={{ duration: 0.14 }}
                                onClick={() => void handlePickApple(rowNum, colIdx)}
                                aria-label={`Rangée ${rowNum}, colonne ${colIdx + 1}${
                                  visual === 'safe'
                                    ? ' : pomme saine'
                                    : visual === 'bitten'
                                    ? ' : pomme croquée'
                                    : isActiveRow
                                    ? ' : choisir'
                                    : ''
                                }`}
                                className={`min-h-[48px] w-full rounded-full flex items-center justify-center focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-amber-300 ${
                                  isActiveRow ? 'cursor-pointer' : 'cursor-default'
                                }`}
                              >
                                <RoundAppleSprite state={visual} activeRow={isActiveRow} />
                              </motion.button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Observed column rates (strictly past observations) */}
                <div className="pt-2">
                  <div className="flex items-center justify-between gap-2 mb-1.5 text-[11px] text-emerald-100/80 px-1">
                    <span>Fréquence saine observée</span>
                    <span>Passé uniquement</span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5 text-center font-mono tabular-nums text-[11px] pl-[70px] sm:pl-[82px]">
                    {Array.from({ length: FORTUNE_POMME_COLS }, (_, cIdx) => {
                      const colStat = latestAnalysis?.columnStats[cIdx];
                      const rate = colStat?.safeRate;
                      return (
                        <div key={cIdx} className="rounded-lg bg-[#0C2B1B]/75 py-1 text-emerald-100">
                          <span className="font-bold text-white">
                            {rate !== null && rate !== undefined ? `${rate}%` : '—'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Dark translucent bottom simulation panel inspired by reference (ZERO real money / deposits / bets) */}
                <div className="rounded-2xl bg-[#101814]/82 backdrop-blur-md border border-white/10 overflow-hidden shadow-2xl">
                  <div className="p-3 space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-emerald-100/85">
                      <span className="tabular-nums">
                        Rangée {Math.min(FORTUNE_POMME_ROWS, sim.currentRow)} / {FORTUNE_POMME_ROWS}
                        <span aria-hidden="true"> · </span>
                        {currentRule.safeCount} saines / {currentRule.trapCount} piégée(s)
                      </span>
                      <button
                        type="button"
                        onClick={() => setSoundEnabled((s) => !s)}
                        aria-label={soundEnabled ? 'Couper le son' : 'Activer le son'}
                        className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-white/10 text-emerald-100 flex items-center justify-center transition-colors shrink-0"
                      >
                        {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleStartNewSim}
                        className="min-h-[46px] px-3 py-2 rounded-xl bg-[#D1343D] hover:bg-[#DC434B] text-white text-xs font-black tracking-wide uppercase flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98]"
                      >
                        <Play className="w-3.5 h-3.5 shrink-0" />
                        <span>Nouvelle partie</span>
                      </button>
                      <button
                        type="button"
                        disabled={sim.status !== 'PLAYING' || sim.clearedRows === 0 || isSavingRound}
                        onClick={() => void handleSaveCurrentRun()}
                        className="min-h-[46px] px-3 py-2 rounded-xl bg-[#7C4727] hover:bg-[#93542F] disabled:opacity-45 text-amber-50 text-xs font-black tracking-wide uppercase flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98]"
                      >
                        <BookmarkCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>Arrêter x{savedMultiplier.toFixed(2)}</span>
                      </button>
                    </div>
                  </div>

                  {/* Clean bottom 2-action bar mirroring the reference footer strip */}
                  <div className="grid grid-cols-2 border-t border-white/10 bg-black/45 divide-x divide-white/10">
                    <button
                      type="button"
                      onClick={() => setSubTab('method')}
                      className="min-h-[44px] px-3 py-2 text-[11px] font-bold tracking-wider uppercase text-white/90 hover:bg-white/10 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      <span>Méthode</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleAutoAnalysis()}
                      className="min-h-[44px] px-3 py-2 text-[11px] font-bold tracking-wider uppercase text-white/90 hover:bg-white/10 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${stateData?.autoAnalysisEnabled ? 'text-lime-300' : 'text-white/50'}`} />
                      <span>Auto : {stateData?.autoAnalysisEnabled ?? true ? 'ON' : 'OFF'}</span>
                    </button>
                  </div>
                </div>
                <p className="text-center text-[11px] text-emerald-100/70">
                  Mode simulation éducative · Aucun argent réel, mise ni dépôt
                </p>
              </div>
            </section>

            {/* COLONNE DROITE : SIGNAL FORTUNE POMME */}
            <section aria-label="Signal Fortune Pomme" className="space-y-4">
              {/* Primary action block & Auto-analysis switch */}
              <div className="rounded-3xl bg-[#072617]/74 backdrop-blur-md border border-emerald-300/25 p-4 sm:p-5 space-y-4 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
                      Signal Fortune Pomme
                    </h2>
                    <p className="text-xs sm:text-sm text-emerald-100/80 mt-0.5">
                      Analyse statistique des parties enregistrées, sans garantie sur les prochains tirages.
                    </p>
                  </div>

                  {/* ANALYSE AUTOMATIQUE toggle */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={stateData?.autoAnalysisEnabled ?? true}
                    onClick={() => void handleToggleAutoAnalysis()}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-emerald-950/65 hover:bg-emerald-900/75 border border-emerald-300/25 flex items-center gap-2.5 shrink-0 self-start sm:self-center transition-colors"
                  >
                    <span className="text-xs font-bold text-emerald-50 whitespace-nowrap">
                      Analyse automatique
                    </span>
                    <span
                      className={`w-9 h-5 rounded-full p-0.5 flex items-center transition-colors ${
                        stateData?.autoAnalysisEnabled ?? true
                          ? 'bg-emerald-400 justify-end'
                          : 'bg-emerald-900/90 justify-start border border-emerald-300/30'
                      }`}
                    >
                      <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                    </span>
                  </button>
                </div>

                {/* Big primary CTA: LANCER L'ANALYSE */}
                <button
                  type="button"
                  onClick={() => void handleRunAnalysis()}
                  disabled={isAnalyzing}
                  className="w-full min-h-[54px] px-5 py-3 rounded-2xl bg-gradient-to-r from-lime-400 via-emerald-400 to-amber-300 hover:brightness-105 active:scale-[0.99] disabled:opacity-60 text-[#052314] text-sm sm:text-base font-black tracking-wide flex items-center justify-center gap-2.5 shadow-[0_10px_28px_rgba(132,204,22,0.38)] transition-all focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-white"
                >
                  <RefreshCw className={`w-5 h-5 shrink-0 ${isAnalyzing ? 'animate-spin' : ''}`} />
                  <span>{isAnalyzing ? 'ANALYSE EN COURS...' : "LANCER L'ANALYSE"}</span>
                </button>

                {errorMsg && (
                  <div className="rounded-xl bg-rose-950/75 border border-rose-300/40 px-3.5 py-2.5 text-xs text-rose-100 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {feedbackMsg && (
                  <div className="rounded-xl bg-emerald-900/65 border border-emerald-300/35 px-3.5 py-2.5 text-xs text-emerald-50 flex items-start gap-2">
                    <Check className="w-4 h-4 shrink-0 mt-0.5 text-lime-300" />
                    <span>{feedbackMsg}</span>
                  </div>
                )}

                {/* Segmented sub-navigation */}
                <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-emerald-950/70 border border-emerald-200/15">
                  {(
                    [
                      { id: 'signal', label: 'Signal' },
                      { id: 'stats', label: 'Stats' },
                      { id: 'history', label: 'Historique' },
                      { id: 'method', label: 'Méthode' },
                    ] as const
                  ).map((t) => {
                    const active = subTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSubTab(t.id)}
                        className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                          active
                            ? 'bg-emerald-400 text-[#052314]'
                            : 'text-emerald-100/80 hover:text-white'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {isLoading ? (
                <div className="rounded-3xl bg-[#072617]/74 backdrop-blur-md border border-emerald-300/20 p-10 text-center text-sm text-emerald-100/80">
                  Chargement des résultats enregistrés...
                </div>
              ) : (
                <AnimatePresence mode="wait">
                  {subTab === 'signal' && (
                    <motion.div
                      key="signal"
                      initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                      transition={{ duration: 0.16 }}
                      className="space-y-4"
                    >
                      {/* Risk & Data Reliability row */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="rounded-2xl bg-[#072617]/74 backdrop-blur-md border border-emerald-300/20 p-4 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-emerald-100/75">
                              Indicateur de risque
                            </span>
                            <RiskIcon className={`w-4 h-4 ${riskInfo.color}`} />
                          </div>
                          <div className={`text-lg font-extrabold ${riskInfo.color}`}>
                            {riskInfo.label}
                          </div>
                          <div className="h-2 rounded-full bg-emerald-950/90 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${riskInfo.barClass}`}
                              style={{ width: riskInfo.barWidth }}
                            />
                          </div>
                          <p className="text-xs text-emerald-100/80 leading-relaxed">
                            {latestAnalysis?.riskReason ||
                              'Cliquez sur LANCER L’ANALYSE pour évaluer le risque observé à partir des données enregistrées.'}
                          </p>
                        </div>

                        <div className="rounded-2xl bg-[#072617]/74 backdrop-blur-md border border-emerald-300/20 p-4 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-emerald-100/75">
                              Fiabilité des données
                            </span>
                            <span className="text-xs font-mono tabular-nums text-emerald-100">
                              {summary?.totalRounds ?? 0} partie(s)
                            </span>
                          </div>
                          <div className="text-lg font-extrabold text-white">
                            {latestAnalysis?.reliabilityLabel ||
                              ((summary?.totalRounds ?? 0) < 5
                                ? 'Données insuffisantes'
                                : 'En attente d’analyse')}
                          </div>
                          <div className="h-2 rounded-full bg-emerald-950/90 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-lime-400 transition-all duration-300"
                              style={{
                                width: `${latestAnalysis?.reliabilityScore ?? Math.min(20, (summary?.totalRounds ?? 0) * 4)}%`,
                              }}
                            />
                          </div>
                          <p className="text-xs text-emerald-100/80 leading-relaxed">
                            {latestAnalysis?.reliabilityReason ||
                              'Minimum recommandé : 5 parties pour un premier relevé, 40 pour une lecture stable.'}
                          </p>
                        </div>
                      </div>

                      {/* Observed analysis summary vs Unknown outcome */}
                      <div className="rounded-2xl bg-[#072617]/74 backdrop-blur-md border border-emerald-300/20 p-4 sm:p-5 space-y-3">
                        <div className="flex items-center justify-between gap-2 text-xs text-emerald-100/80">
                          <span className="font-bold text-white text-sm">
                            Synthèse de l’analyse
                          </span>
                          {latestAnalysis && (
                            <span className="tabular-nums">
                              {formatShortTime(latestAnalysis.createdAt)}
                            </span>
                          )}
                        </div>

                        <p className="text-xs sm:text-sm text-emerald-50/95 leading-relaxed">
                          {latestAnalysis?.observedSummary ||
                            ((summary?.totalRounds ?? 0) === 0
                              ? 'Données insuffisantes : aucune partie enregistrée pour l’instant. Lancez quelques simulations sur la grille puis cliquez sur LANCER L’ANALYSE.'
                              : `${summary?.totalRounds} partie(s) disponible(s). Cliquez sur LANCER L’ANALYSE pour calculer les fréquences, tendances et niveaux de risque.`)}
                        </p>

                        <div className="pt-2 border-t border-emerald-200/15 flex items-start gap-2 text-xs text-amber-100/95">
                          <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
                          <span>
                            {latestAnalysis?.unknownOutcomeNote ||
                              'Positions des pommes piégées sur le prochain tirage : inconnues et aléatoires. Les tendances passées ne garantissent jamais le résultat futur.'}
                          </span>
                        </div>

                        {latestAnalysis && (
                          <div className="pt-2 border-t border-emerald-200/15 flex items-center gap-2 text-xs text-emerald-100/90">
                            {latestAnalysis.recentTrendDirection === 'UP' ? (
                              <TrendingUp className="w-4 h-4 text-lime-300 shrink-0" />
                            ) : latestAnalysis.recentTrendDirection === 'DOWN' ? (
                              <TrendingDown className="w-4 h-4 text-rose-300 shrink-0" />
                            ) : (
                              <Minus className="w-4 h-4 text-amber-200 shrink-0" />
                            )}
                            <span>{latestAnalysis.recentTrendLabel}</span>
                          </div>
                        )}
                      </div>

                      {/* Key observed metrics strip */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
                        <div className="rounded-2xl bg-[#072617]/74 border border-emerald-300/20 p-3.5">
                          <div className="font-sans text-xs text-emerald-100/75">Parties</div>
                          <div className="text-xl font-extrabold text-white mt-0.5">
                            {summary?.totalRounds ?? 0}
                          </div>
                        </div>
                        <div className="rounded-2xl bg-[#072617]/74 border border-emerald-300/20 p-3.5">
                          <div className="font-sans text-xs text-emerald-100/75">Rangées moy.</div>
                          <div className="text-xl font-extrabold text-white mt-0.5">
                            {summary?.avgRowsCleared !== null && summary?.avgRowsCleared !== undefined
                              ? summary.avgRowsCleared.toFixed(2)
                              : '—'}
                          </div>
                        </div>
                        <div className="rounded-2xl bg-[#072617]/74 border border-emerald-300/20 p-3.5">
                          <div className="font-sans text-xs text-emerald-100/75">Arrêts sûrs</div>
                          <div className="text-xl font-extrabold text-lime-300 mt-0.5">
                            {summary?.safeStopRate !== null && summary?.safeStopRate !== undefined
                              ? `${summary.safeStopRate}%`
                              : '—'}
                          </div>
                        </div>
                        <div className="rounded-2xl bg-[#072617]/74 border border-emerald-300/20 p-3.5">
                          <div className="font-sans text-xs text-emerald-100/75">Pièges</div>
                          <div className="text-xl font-extrabold text-rose-300 mt-0.5">
                            {summary?.trapRate !== null && summary?.trapRate !== undefined
                              ? `${summary.trapRate}%`
                              : '—'}
                          </div>
                        </div>
                      </div>

                      {/* Derniers résultats simulés */}
                      <div className="rounded-2xl bg-[#072617]/74 backdrop-blur-md border border-emerald-300/20 p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-white">
                            Derniers résultats simulés
                          </h3>
                          <span className="text-xs text-emerald-100/75">
                            {stateData?.sourceCounts.localSimRounds ?? 0} Fortune Pomme ·{' '}
                            {stateData?.sourceCounts.legacyLogRounds ?? 0} historique existant
                          </span>
                        </div>

                        {!stateData || stateData.rounds.length === 0 ? (
                          <p className="text-xs text-emerald-100/75 py-4 text-center">
                            Aucun résultat simulé enregistré pour l’instant. Choisissez une pomme sur la rangée R1 pour démarrer une simulation.
                          </p>
                        ) : (
                          <div className="divide-y divide-emerald-200/10">
                            {stateData.rounds.slice(0, 8).map((r) => (
                              <div
                                key={r.id}
                                className="py-2.5 flex items-center justify-between gap-3 text-xs"
                              >
                                <div className="min-w-0">
                                  <span
                                    className={`font-bold ${
                                      r.outcome === 'TRAP'
                                        ? 'text-rose-300'
                                        : 'text-lime-300'
                                    }`}
                                  >
                                    {r.outcome === 'CLEARED'
                                      ? 'Complétée'
                                      : r.outcome === 'SAVED'
                                      ? 'Arrêt sûr'
                                      : 'Pomme croquée'}
                                  </span>
                                  <span className="text-emerald-100/70">
                                    {' '}· {r.rowsCleared}/{r.totalRows} rangée(s)
                                    {' '}· {r.source === 'FORTUNE_POMME_SIM' ? 'Simulation' : 'Historique'}
                                  </span>
                                </div>
                                <div className="text-right font-mono tabular-nums shrink-0 text-emerald-50">
                                  <span>x{r.reachedMultiplier.toFixed(2)}</span>
                                  <span className="block text-[11px] font-sans text-emerald-200/65">
                                    {formatShortTime(r.createdAt)}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}

                  {subTab === 'stats' && (
                    <motion.div
                      key="stats"
                      initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                      transition={{ duration: 0.16 }}
                      className="space-y-4"
                    >
                      {/* Evolution Chart */}
                      <div className="rounded-2xl bg-[#072617]/74 backdrop-blur-md border border-emerald-300/20 p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-white flex items-center gap-2">
                            <BarChart3 className="w-4 h-4 text-lime-300" />
                            <span>Évolution des résultats</span>
                          </h3>
                          <span className="text-xs text-emerald-100/75">
                            Rangées franchies &amp; moyenne mobile
                          </span>
                        </div>

                        {!summary || summary.evolution.length === 0 ? (
                          <div className="h-52 flex items-center justify-center text-xs text-emerald-100/75 text-center px-4">
                            Données insuffisantes pour tracer la courbe d’évolution. Enregistrez au moins une partie simulée.
                          </div>
                        ) : (
                          <div className="h-56 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <AreaChart data={summary.evolution} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                                <defs>
                                  <linearGradient id="fpAreaGrad" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#A3E635" stopOpacity={0.55} />
                                    <stop offset="95%" stopColor="#A3E635" stopOpacity={0.02} />
                                  </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="rgba(167,243,208,0.14)" />
                                <XAxis dataKey="label" tick={{ fill: '#D1FAE5', fontSize: 11 }} />
                                <YAxis domain={[0, 10]} tick={{ fill: '#D1FAE5', fontSize: 11 }} />
                                <Tooltip
                                  contentStyle={{
                                    backgroundColor: '#052314',
                                    borderColor: 'rgba(134,239,172,0.35)',
                                    borderRadius: '12px',
                                    color: '#ECFDF5',
                                    fontSize: '12px',
                                  }}
                                />
                                <Area
                                  type="monotone"
                                  dataKey="rowsCleared"
                                  name="Rangées franchies"
                                  stroke="#A3E635"
                                  strokeWidth={2.2}
                                  fill="url(#fpAreaGrad)"
                                />
                                <Area
                                  type="monotone"
                                  dataKey="rollingAvgRows"
                                  name="Moyenne mobile"
                                  stroke="#FACC15"
                                  strokeWidth={2}
                                  fill="none"
                                />
                              </AreaChart>
                            </ResponsiveContainer>
                          </div>
                        )}
                      </div>

                      {/* Theoretical vs Observed survival per row */}
                      <div className="rounded-2xl bg-[#072617]/74 backdrop-blur-md border border-emerald-300/20 p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-white">
                            Théorie vs observations par rangée (%)
                          </h3>
                          <span className="text-xs text-emerald-100/75">R1 à R10</span>
                        </div>
                        <div className="h-56 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={rowComparisonData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="rgba(167,243,208,0.14)" />
                              <XAxis dataKey="row" tick={{ fill: '#D1FAE5', fontSize: 11 }} />
                              <YAxis domain={[0, 100]} tick={{ fill: '#D1FAE5', fontSize: 11 }} />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: '#052314',
                                  borderColor: 'rgba(134,239,172,0.35)',
                                  borderRadius: '12px',
                                  color: '#ECFDF5',
                                  fontSize: '12px',
                                }}
                              />
                              <Bar dataKey="theorique" name="Théorique (%)" fill="#34D399" radius={[4, 4, 0, 0]} />
                              <Bar dataKey="observe" name="Observé (%)" fill="#FACC15" radius={[4, 4, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {subTab === 'history' && (
                    <motion.div
                      key="history"
                      initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                      transition={{ duration: 0.16 }}
                      className="space-y-4"
                    >
                      {/* Saved Analyses */}
                      <div className="rounded-2xl bg-[#072617]/74 backdrop-blur-md border border-emerald-300/20 p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-white flex items-center gap-2">
                            <History className="w-4 h-4 text-amber-300" />
                            <span>Historique des analyses ({stateData?.analyses.length ?? 0})</span>
                          </h3>
                          {(stateData?.sourceCounts.localSimRounds ?? 0) + (stateData?.analyses.length ?? 0) > 0 && (
                            confirmClear ? (
                              <div className="flex items-center gap-1.5 text-xs">
                                <button
                                  type="button"
                                  onClick={() => void handleClearLocal()}
                                  className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold"
                                >
                                  Confirmer
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmClear(false)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-950 text-emerald-100"
                                >
                                  Annuler
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmClear(true)}
                                className="text-xs text-rose-200 hover:text-rose-100 font-semibold"
                              >
                                Réinitialiser
                              </button>
                            )
                          )}
                        </div>

                        {!stateData || stateData.analyses.length === 0 ? (
                          <p className="text-xs text-emerald-100/75 py-4 text-center">
                            Aucune analyse enregistrée. Appuyez sur LANCER L’ANALYSE pour créer votre premier relevé.
                          </p>
                        ) : (
                          <div className="divide-y divide-emerald-200/12">
                            {stateData.analyses.map((a) => (
                              <div key={a.id} className="py-3 flex items-start justify-between gap-3">
                                <div className="min-w-0 space-y-1">
                                  <div className="text-xs font-bold text-white">
                                    {a.reliabilityLabel} · {a.riskLabel}
                                  </div>
                                  <div className="text-[11px] text-emerald-100/75 tabular-nums">
                                    {a.sampleSize} partie(s) · {formatShortTime(a.createdAt)}
                                  </div>
                                  <p className="text-xs text-emerald-50/85 leading-relaxed">
                                    {a.observedSummary}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteAnalysis(a.id)}
                                  aria-label="Supprimer cette analyse"
                                  className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-rose-950/60 text-emerald-200/70 hover:text-rose-200 flex items-center justify-center shrink-0"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Full Simulation Rounds History */}
                      <div className="rounded-2xl bg-[#072617]/74 backdrop-blur-md border border-emerald-300/20 p-4 space-y-3">
                        <h3 className="text-sm font-bold text-white">
                          Historique des parties ({stateData?.rounds.length ?? 0})
                        </h3>
                        {!stateData || stateData.rounds.length === 0 ? (
                          <p className="text-xs text-emerald-100/75 py-4 text-center">
                            Aucune partie enregistrée.
                          </p>
                        ) : (
                          <div className="max-h-72 overflow-y-auto divide-y divide-emerald-200/10 pr-1">
                            {stateData.rounds.map((r) => (
                              <div
                                key={r.id}
                                className="py-2 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <span
                                    className={`font-bold ${
                                      r.outcome === 'TRAP' ? 'text-rose-300' : 'text-lime-300'
                                    }`}
                                  >
                                    {r.outcome === 'CLEARED'
                                      ? 'Complétée'
                                      : r.outcome === 'SAVED'
                                      ? 'Arrêt sûr'
                                      : 'Pomme croquée'}
                                  </span>
                                  <span className="text-emerald-100/75">
                                    {' '}· {r.rowsCleared}/{r.totalRows}
                                  </span>
                                </div>
                                <div className="font-mono tabular-nums text-emerald-100/90 shrink-0">
                                  x{r.reachedMultiplier.toFixed(2)} · {formatShortTime(r.createdAt)}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}

                  {subTab === 'method' && (
                    <motion.div
                      key="method"
                      initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                      transition={{ duration: 0.16 }}
                      className="rounded-2xl bg-[#072617]/74 backdrop-blur-md border border-emerald-300/20 p-4 sm:p-5 space-y-4 text-xs sm:text-sm text-emerald-50/90 leading-relaxed"
                    >
                      <div className="flex items-center gap-2 text-white font-bold text-base">
                        <BookOpen className="w-5 h-5 text-lime-300" />
                        <span>Transparence &amp; limites statistiques</span>
                      </div>
                      <p>
                        Ce module analyse uniquement les parties simulées réellement enregistrées sur votre compte DENJXZ12 BET (incluant vos parties existantes Fortune des Pommes en lecture seule). Aucun résultat n’est inventé.
                      </p>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs font-mono tabular-nums">
                          <thead className="text-emerald-200/80 border-b border-emerald-200/20">
                            <tr>
                              <th className="py-2 pr-3">Rangées</th>
                              <th className="py-2 pr-3">Saines</th>
                              <th className="py-2 pr-3">Piégées</th>
                              <th className="py-2">Prob. / rangée</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-emerald-200/10">
                            <tr>
                              <td className="py-2 pr-3">R1 – R4</td>
                              <td className="py-2 pr-3">4</td>
                              <td className="py-2 pr-3">1</td>
                              <td className="py-2">80,0%</td>
                            </tr>
                            <tr>
                              <td className="py-2 pr-3">R5 – R7</td>
                              <td className="py-2 pr-3">3</td>
                              <td className="py-2 pr-3">2</td>
                              <td className="py-2">60,0%</td>
                            </tr>
                            <tr>
                              <td className="py-2 pr-3">R8 – R9</td>
                              <td className="py-2 pr-3">2</td>
                              <td className="py-2 pr-3">3</td>
                              <td className="py-2">40,0%</td>
                            </tr>
                            <tr>
                              <td className="py-2 pr-3">R10</td>
                              <td className="py-2 pr-3">1</td>
                              <td className="py-2 pr-3">4</td>
                              <td className="py-2">20,0%</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                      <p className="text-amber-100">
                        Chaque tirage est indépendant et aléatoire : une fréquence passée favorable ne prédit ni ne garantit jamais la position des pommes saines sur la partie suivante. Aucun argent réel, dépôt, mise ou retrait n’est intégré.
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* Modal Informations */}
      <AnimatePresence>
        {showInfoModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Informations Fortune Pomme"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowInfoModal(false)}
              className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            />
            <motion.div
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
              className="relative z-10 w-full max-w-md rounded-3xl bg-[#072617] border border-emerald-300/35 p-5 text-emerald-50 space-y-3 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold text-white">À propos de FORTUNE POMME</h2>
                <button
                  type="button"
                  onClick={() => setShowInfoModal(false)}
                  aria-label="Fermer"
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-emerald-950/80 hover:bg-emerald-900 flex items-center justify-center text-emerald-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-sm text-emerald-100/90 leading-relaxed">
                <strong>FORTUNE POMME</strong> est un module éducatif et statistique en mode simulation (10 rangées × 5 pommes rondes).
              </p>
              <ul className="space-y-2 text-xs text-emerald-100/85 list-disc pl-4 leading-relaxed">
                <li>Aucune clé API requise. Aucun argent réel, dépôt, mise ou retrait.</li>
                <li>Les statistiques reposent exclusivement sur vos parties réellement enregistrées.</li>
                <li>Si moins de 5 parties sont disponibles, le module affiche clairement <strong>Données insuffisantes</strong>.</li>
                <li>Les tendances passées ne constituent jamais une garantie pour les prochains tirages aléatoires.</li>
              </ul>
              <button
                type="button"
                onClick={() => setShowInfoModal(false)}
                className="w-full min-h-[44px] mt-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-[#052314] text-sm font-black transition-colors"
              >
                Compris
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Assistant Stratégique Apple of Fortune (module autonome HTML5/CSS3/Vanilla JS) */}
      <AnimatePresence>
        {showAssistantModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Assistant Stratégique Apple of Fortune"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowAssistantModal(false)}
              className="fixed inset-0 bg-black/80 backdrop-blur-xs"
            />
            <motion.div
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
              className="relative z-10 w-full max-w-4xl h-[92vh] rounded-2xl bg-[#0f172a] border border-emerald-500/40 shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-[#1e293b] border-b border-slate-700/80 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Calculator className="w-4 h-4 text-amber-400 shrink-0" />
                  <h2 className="text-sm font-extrabold text-white truncate">
                    Assistant Stratégique : Apple of Fortune
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAssistantModal(false)}
                  aria-label="Fermer l'assistant"
                  className="min-w-[38px] min-h-[38px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 flex items-center justify-center transition-colors shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <iframe
                src="/apple-of-fortune-assistant.html"
                title="Assistant Stratégique : Apple of Fortune"
                className="w-full flex-1 border-0 bg-[#0f172a]"
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
