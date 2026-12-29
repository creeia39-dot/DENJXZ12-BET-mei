import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Brain,
  ArrowLeft,
  Search,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Target,
  Activity,
  MapPin,
  HeartPulse,
  History,
  Flame,
  Info,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  Lock,
  BarChart3,
  Trophy,
  Calendar,
  Lightbulb,
  Coins,
  ShieldCheck,
  Ticket,
  Check,
  X,
  Minus,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MatchAiCardSummary,
  MatchAiDetailedAnalysis,
  MatchData,
  MatchSelectionMeta,
} from '../types';
import { useAuth, checkSubscriptionAccess } from '../context/AuthContext';
import { getClubLogo } from '../utils/clubLogos';

interface MatchAiAnalysisTabProps {
  matches: MatchData[];
  initialMatchId?: string | null;
  onClearInitialMatchId?: () => void;
  onOpenCoupons?: () => void;
  onOpenFootballChallenge?: () => void;
}

type AnalysisSubTab = 'analyse' | 'pronostics' | 'resultats';

const clientAnalysisCache = new Map<string, MatchAiDetailedAnalysis>();

function formatFriendlyMatchAiError(rawMsg: unknown, status?: number): string {
  const msg = String(rawMsg || '').trim();
  const lower = msg.toLowerCase();
  if (status === 503 || lower.includes('"code":503') || lower.includes('unavailable') || lower.includes('high demand')) {
    return "Le serveur d’analyse IA est momentanément saturé par une forte demande. Cliquez sur « Réessayer » dans quelques instants.";
  }
  if (status === 429 || lower.includes('"code":429') || lower.includes('quota')) {
    return "Limite temporaire de requêtes IA atteinte. Patientez quelques secondes puis cliquez sur « Réessayer ».";
  }
  if (status === 502 || status === 504 || lower.includes('timeout') || lower.includes('failed to fetch')) {
    return "Le serveur IA met plus de temps que prévu à répondre. Cliquez sur « Réessayer ».";
  }
  if (!msg || msg.startsWith('{') || msg.startsWith('<')) {
    return "L’analyse IA est momentanément indisponible. Cliquez sur « Réessayer ».";
  }
  return msg;
}

function formatFrenchMatchDate(dateStr: string): string {
  if (!dateStr) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return dateStr;
  const months = [
    'Janv.',
    'Fév.',
    'Mars',
    'Avr.',
    'Mai',
    'Juin',
    'Juil.',
    'Août',
    'Sept.',
    'Oct.',
    'Nov.',
    'Déc.',
  ];
  const monthIdx = Math.max(0, Math.min(11, Number(match[2]) - 1));
  return `${Number(match[3])} ${months[monthIdx]} ${match[1]}`;
}

function parseTeamGoalAverages(statsSummary: string | null | undefined): {
  scoredAvg: string | null;
  concededAvg: string | null;
} {
  if (!statsSummary) return { scoredAvg: null, concededAvg: null };
  const m = /Sur\s+(\d+)\s+derniers matchs officiels\s*:\s*(\d+)\s+buts marqués,\s*(\d+)\s+encaissés/i.exec(
    statsSummary
  );
  if (!m) return { scoredAvg: null, concededAvg: null };
  const count = Number(m[1]);
  const gf = Number(m[2]);
  const ga = Number(m[3]);
  if (!Number.isFinite(count) || count <= 0) return { scoredAvg: null, concededAvg: null };
  return {
    scoredAvg: (gf / count).toFixed(1),
    concededAvg: (ga / count).toFixed(1),
  };
}

function deriveProbableOutcomeLabel(
  probableScore: string,
  team1: string,
  team2: string
): string {
  const m = /(\d+)\s*-\s*(\d+)/.exec(probableScore || '');
  if (!m) return `${team1} vs ${team2}`;
  const s1 = Number(m[1]);
  const s2 = Number(m[2]);
  if (s1 > s2) return `Victoire ${team1}`;
  if (s2 > s1) return `Victoire ${team2}`;
  return 'Match Nul probable';
}

function extractCompactPickCode(label: string, team1: string, team2: string): string {
  const trimmed = (label || '').trim();
  if (!trimmed) return '—';
  const paren = /\(([^()]{1,12})\)\s*$/.exec(trimmed);
  if (paren?.[1]) return paren[1].trim();
  const lower = trimmed.toLowerCase();
  if (/\b1x\b/i.test(trimmed)) return '1X';
  if (/\bx2\b/i.test(trimmed)) return 'X2';
  if (/\b12\b/i.test(trimmed)) return '12';
  if (lower.includes('victoire') && lower.includes(team1.toLowerCase())) return '1';
  if (lower.includes('victoire') && lower.includes(team2.toLowerCase())) return '2';
  if (lower.includes('nul')) return 'X';
  if (trimmed.length <= 10) return trimmed;
  return trimmed.slice(0, 10).trim();
}

function getRiskDisplay(uncertaintyPercent: number): {
  label: string;
  colorClass: string;
} {
  if (uncertaintyPercent <= 28) {
    return { label: 'Faible', colorClass: 'text-[#0044B4]' };
  }
  if (uncertaintyPercent <= 42) {
    return { label: 'Modéré', colorClass: 'text-amber-600' };
  }
  return { label: 'Élevé', colorClass: 'text-rose-600' };
}

function FormResultCircles({
  form,
  teamName,
}: {
  form: string[] | null;
  teamName: string;
}) {
  if (!form || form.length === 0) {
    return (
      <span className="text-[11px] font-medium text-slate-400 italic">
        Donnée indisponible
      </span>
    );
  }
  return (
    <div
      className="flex items-center gap-1.5 flex-wrap"
      aria-label={`5 derniers matchs ${teamName}`}
    >
      {form.slice(0, 5).map((res, idx) => {
        if (res === 'V') {
          return (
            <span
              key={`${teamName}-${idx}`}
              title="Victoire"
              className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xs shrink-0"
            >
              <Check className="w-3 h-3 stroke-[3]" />
            </span>
          );
        }
        if (res === 'D') {
          return (
            <span
              key={`${teamName}-${idx}`}
              title="Défaite"
              className="w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-xs shrink-0"
            >
              <X className="w-3 h-3 stroke-[3]" />
            </span>
          );
        }
        return (
          <span
            key={`${teamName}-${idx}`}
            title="Match nul"
            className="w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow-xs shrink-0"
          >
            <Minus className="w-3 h-3 stroke-[3]" />
          </span>
        );
      })}
    </div>
  );
}

export const MatchAiAnalysisTab: React.FC<MatchAiAnalysisTabProps> = ({
  matches,
  initialMatchId,
  onClearInitialMatchId,
  onOpenCoupons,
  onOpenFootballChallenge,
}) => {
  const { user, isAdmin, authFetch } = useAuth();
  const hasVipAccess = isAdmin || checkSubscriptionAccess(user);
  const cacheScope = hasVipAccess ? 'vip' : 'locked';
  const [aiCreditsBalance, setAiCreditsBalance] = useState<number | null>(null);

  useEffect(() => {
    if (!user) {
      setAiCreditsBalance(null);
      return;
    }
    let cancelled = false;
    authFetch('/api/ai-credits/wallet')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.success && typeof json?.wallet?.balance === 'number') {
          setAiCreditsBalance(json.wallet.balance);
        }
      })
      .catch(() => {
        // Silent fail so existing AI match analysis UX stays unaffected
      });
    return () => {
      cancelled = true;
    };
  }, [user, authFetch]);

  const [summaries, setSummaries] = useState<MatchAiCardSummary[]>([]);
  const [selectionMeta, setSelectionMeta] = useState<MatchSelectionMeta | null>(null);
  const [isLoadingList, setIsLoadingList] = useState<boolean>(!initialMatchId);
  const [listError, setListError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'LIVE' | 'UPCOMING' | 'FINISHED'>('ALL');
  const [leagueFilter, setLeagueFilter] = useState<string>('ALL');

  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(initialMatchId || null);
  const [activeSubTab, setActiveSubTab] = useState<AnalysisSubTab>('analyse');
  const [analysis, setAnalysis] = useState<MatchAiDetailedAnalysis | null>(() =>
    initialMatchId ? clientAnalysisCache.get(`${initialMatchId}:${cacheScope}`) || null : null
  );
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const inFlightMatchIdsRef = useRef<Set<string>>(new Set());

  const loadList = useCallback(async () => {
    setIsLoadingList(true);
    setListError(null);
    try {
      const res = await authFetch('/api/match-ai/list');
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Flux des matchs indisponible.');
      }
      setSummaries(Array.isArray(json.matches) ? json.matches.slice(0, 20) : []);
      setSelectionMeta(json.selectionMeta || null);
    } catch (err: any) {
      setListError(formatFriendlyMatchAiError(err?.message));
    } finally {
      setIsLoadingList(false);
    }
  }, [authFetch]);

  useEffect(() => {
    if (!selectedMatchId && summaries.length === 0) {
      void loadList();
    }
  }, [selectedMatchId, summaries.length, loadList]);

  const runAnalysis = useCallback(
    async (matchId: string, forceRefresh = false) => {
      setSelectedMatchId(matchId);
      setActiveSubTab('analyse');
      setAnalysisError(null);
      const scopedKey = `${matchId}:${cacheScope}`;

      if (!forceRefresh) {
        const cached = clientAnalysisCache.get(scopedKey);
        if (cached) {
          setAnalysis(cached);
          setIsAnalyzing(false);
          return;
        }
      }

      if (inFlightMatchIdsRef.current.has(scopedKey)) {
        return;
      }

      inFlightMatchIdsRef.current.add(scopedKey);
      setIsAnalyzing(true);
      if (forceRefresh) setAnalysis(null);
      try {
        const res = await authFetch(`/api/match-ai/analyze/${encodeURIComponent(matchId)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ forceRefresh }),
        });
        let json: any = null;
        try {
          json = await res.json();
        } catch {
          json = null;
        }
        if (!res.ok || !json?.success || !json.analysis) {
          throw new Error(formatFriendlyMatchAiError(json?.error, res.status));
        }
        clientAnalysisCache.set(scopedKey, json.analysis);
        setAnalysis(json.analysis);
      } catch (err: any) {
        setAnalysisError(formatFriendlyMatchAiError(err?.message, 503));
      } finally {
        inFlightMatchIdsRef.current.delete(scopedKey);
        setIsAnalyzing(false);
      }
    },
    [authFetch, cacheScope]
  );

  useEffect(() => {
    if (initialMatchId) {
      void runAnalysis(initialMatchId, false);
    }
  }, [initialMatchId, runAnalysis]);

  const handleBackToList = () => {
    setSelectedMatchId(null);
    setAnalysis(null);
    setAnalysisError(null);
    setActiveSubTab('analyse');
    if (onClearInitialMatchId) onClearInitialMatchId();
    if (summaries.length === 0) {
      void loadList();
    }
  };

  const leagues = useMemo(() => {
    const s = new Set<string>();
    summaries.forEach((m) => {
      if (m.league) s.add(m.league);
    });
    return Array.from(s).sort();
  }, [summaries]);

  const filteredSummaries = useMemo(() => {
    return summaries.filter((m) => {
      if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      if (leagueFilter !== 'ALL' && m.league !== leagueFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        if (
          !m.team1.toLowerCase().includes(q) &&
          !m.team2.toLowerCase().includes(q) &&
          !m.league.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [summaries, statusFilter, leagueFilter, searchQuery]);

  // ========================================================
  // VUE DÉTAILLÉE — NOUVELLE PRÉSENTATION BLANC & BLEU
  // ========================================================
  if (selectedMatchId) {
    const previewFromProps = matches.find((m) => m.id === selectedMatchId);
    const previewFromSummaries = summaries.find((s) => s.matchId === selectedMatchId);
    const previewTeam1 = previewFromProps?.team1 || previewFromSummaries?.team1 || '';
    const previewTeam2 = previewFromProps?.team2 || previewFromSummaries?.team2 || '';
    const previewLeague = previewFromProps?.league || previewFromSummaries?.league || '';
    const previewLogo1 =
      previewFromProps?.team1Logo ||
      previewFromSummaries?.team1Logo ||
      (previewTeam1 ? getClubLogo(previewTeam1) : null);
    const previewLogo2 =
      previewFromProps?.team2Logo ||
      previewFromSummaries?.team2Logo ||
      (previewTeam2 ? getClubLogo(previewTeam2) : null);

    const isDetailLocked = !hasVipAccess || Boolean(analysis?.predictionLocked);

    const avgT1 = parseTeamGoalAverages(analysis?.realDossier.team1StatsSummary);
    const avgT2 = parseTeamGoalAverages(analysis?.realDossier.team2StatsSummary);

    const primaryLabel =
      analysis?.metrics.prediction1?.label || analysis?.metrics.recommendedBet || '';
    const compactPickCode = analysis
      ? extractCompactPickCode(primaryLabel, analysis.team1, analysis.team2)
      : '—';
    const primaryOdd =
      analysis?.metrics.prediction1?.odd ??
      analysis?.metrics.prediction2?.odd ??
      null;
    const riskInfo = analysis
      ? getRiskDisplay(analysis.metrics.uncertaintyPercent)
      : { label: '—', colorClass: 'text-[#0044B4]' };
    const probableOutcomeSubtitle = analysis
      ? deriveProbableOutcomeLabel(
          analysis.metrics.probableScore,
          analysis.team1,
          analysis.team2
        )
      : '';

    return (
      <div className="min-h-screen bg-[#EEF4FC] text-slate-900 pb-14">
        <div className="max-w-3xl mx-auto px-3 sm:px-5 pt-3.5 space-y-3.5">
          {/* Barre Retour + Actualiser */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleBackToList}
              className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/90 shadow-xs text-[#0044B4] text-xs font-extrabold flex items-center gap-2 transition active:scale-95"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Toutes les analyses</span>
            </button>

            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => runAnalysis(selectedMatchId, true)}
              className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/90 shadow-xs text-[#0044B4] text-xs font-extrabold flex items-center gap-2 transition disabled:opacity-50 active:scale-95"
            >
              <RefreshCw className={`w-4 h-4 ${isAnalyzing ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>

          {/* Barre de sous-navigation (Analyse | Pronostics | Résultats | Coupons) */}
          <div
            role="tablist"
            aria-label="Sections de la fiche d'analyse"
            className="grid grid-cols-4 gap-1.5 sm:gap-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'analyse'}
              onClick={() => setActiveSubTab('analyse')}
              className={`min-h-[44px] px-2 py-2 rounded-2xl text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1.5 transition active:scale-95 ${
                activeSubTab === 'analyse'
                  ? 'bg-gradient-to-r from-[#0052CC] to-[#0070F3] text-white shadow-[0_6px_16px_rgba(0,82,204,0.28)]'
                  : 'bg-white text-slate-800 border border-slate-200/90 hover:bg-sky-50/70 shadow-xs'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="truncate">Analyse</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'pronostics'}
              onClick={() => setActiveSubTab('pronostics')}
              className={`min-h-[44px] px-2 py-2 rounded-2xl text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1.5 transition active:scale-95 ${
                activeSubTab === 'pronostics'
                  ? 'bg-gradient-to-r from-[#0052CC] to-[#0070F3] text-white shadow-[0_6px_16px_rgba(0,82,204,0.28)]'
                  : 'bg-white text-slate-800 border border-slate-200/90 hover:bg-sky-50/70 shadow-xs'
              }`}
            >
              <Target className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="truncate">Pronostics</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'resultats'}
              onClick={() => setActiveSubTab('resultats')}
              className={`min-h-[44px] px-2 py-2 rounded-2xl text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1.5 transition active:scale-95 ${
                activeSubTab === 'resultats'
                  ? 'bg-gradient-to-r from-[#0052CC] to-[#0070F3] text-white shadow-[0_6px_16px_rgba(0,82,204,0.28)]'
                  : 'bg-white text-slate-800 border border-slate-200/90 hover:bg-sky-50/70 shadow-xs'
              }`}
            >
              <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="truncate">Résultats</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (onOpenCoupons) {
                  onOpenCoupons();
                } else {
                  setActiveSubTab('pronostics');
                }
              }}
              className="min-h-[44px] px-2 py-2 rounded-2xl bg-white text-slate-800 border border-slate-200/90 hover:bg-sky-50/70 shadow-xs text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1.5 transition active:scale-95"
            >
              <Ticket className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#0052CC] shrink-0" />
              <span className="truncate">Coupons</span>
            </button>
          </div>

          {isAnalyzing && !analysis ? (
            <div className="rounded-3xl bg-white border border-slate-200/90 p-6 sm:p-8 text-center space-y-5 shadow-[0_8px_28px_rgba(15,23,42,0.06)]">
              {previewTeam1 && previewTeam2 && (
                <div className="space-y-3 pb-4 border-b border-slate-100">
                  {previewLeague && (
                    <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-gradient-to-r from-[#0044B4] to-[#0066E6] text-white text-xs font-extrabold shadow-xs">
                      <Trophy className="w-3.5 h-3.5 text-amber-300" />
                      <span>{previewLeague}</span>
                    </span>
                  )}
                  <div className="grid grid-cols-3 items-center gap-3 max-w-md mx-auto pt-1">
                    <div className="flex flex-col items-center gap-1.5">
                      {previewLogo1 ? (
                        <img
                          src={previewLogo1}
                          alt={previewTeam1}
                          className="w-12 h-12 object-contain"
                        />
                      ) : (
                        <span className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-xs font-black text-slate-800">
                          {previewTeam1.slice(0, 2)}
                        </span>
                      )}
                      <span className="text-xs font-extrabold text-slate-900 text-center line-clamp-2">
                        {previewTeam1}
                      </span>
                    </div>
                    <div className="text-xl font-black text-[#0052CC]">VS</div>
                    <div className="flex flex-col items-center gap-1.5">
                      {previewLogo2 ? (
                        <img
                          src={previewLogo2}
                          alt={previewTeam2}
                          className="w-12 h-12 object-contain"
                        />
                      ) : (
                        <span className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-xs font-black text-slate-800">
                          {previewTeam2.slice(0, 2)}
                        </span>
                      )}
                      <span className="text-xs font-extrabold text-slate-900 text-center line-clamp-2">
                        {previewTeam2}
                      </span>
                    </div>
                  </div>
                </div>
              )}
              <div className="w-10 h-10 border-4 border-[#0052CC] border-t-transparent rounded-full animate-spin mx-auto" />
              <div className="space-y-1">
                <h2 className="text-base font-extrabold text-slate-900">
                  Chargement de la fiche match...
                </h2>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Récupération des statistiques officielles, formes récentes et indicateurs IA.
                </p>
              </div>
            </div>
          ) : analysisError ? (
            <div className="rounded-3xl bg-white border border-rose-200 p-6 text-center space-y-4 shadow-sm">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-extrabold text-rose-700">
                  Analyse IA momentanément indisponible
                </h2>
                <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                  {analysisError}
                </p>
              </div>
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={handleBackToList}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
                >
                  Retour
                </button>
                <button
                  type="button"
                  onClick={() => runAnalysis(selectedMatchId, true)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#0052CC] to-[#0070F3] text-white text-xs font-extrabold shadow-sm"
                >
                  Réessayer
                </button>
              </div>
            </div>
          ) : (
            analysis && (
              <motion.div
                key={activeSubTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="space-y-3.5"
              >
                {/* =================================================== */}
                {/* ONGLET PRINCIPAL : ANALYSE (FIDÈLE AU MODÈLE)       */}
                {/* =================================================== */}
                {activeSubTab === 'analyse' && (
                  <>
                    {/* 1. CARTE HERO DU MATCH */}
                    <section className="rounded-3xl bg-white border border-slate-200/80 shadow-[0_10px_30px_rgba(15,23,42,0.06)] overflow-hidden pb-4 sm:pb-5 px-4 sm:px-6 space-y-4">
                      {/* Bannière bleue centrée de la compétition */}
                      <div className="flex justify-center">
                        <div className="inline-flex items-center gap-2 px-5 py-2 rounded-b-2xl bg-gradient-to-r from-[#0044B4] via-[#005CE6] to-[#0044B4] text-white shadow-[0_6px_16px_rgba(0,82,204,0.28)] max-w-full">
                          <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
                          <span className="text-[15px] sm:text-[17px] font-bold tracking-tight truncate">
                            {analysis.league}
                          </span>
                        </div>
                      </div>

                      {/* Date & Heure centrées */}
                      <div className="flex flex-wrap items-center justify-center gap-2 dz-meta">
                        <Calendar className="w-4 h-4 text-[#555D6D] shrink-0" />
                        <span>
                          {formatFrenchMatchDate(analysis.startDate)}
                          <span className="mx-1.5 text-slate-300">|</span>
                          {analysis.startTime}
                        </span>
                        {analysis.status === 'LIVE' && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 dz-status-label uppercase">
                            En direct
                          </span>
                        )}
                        {analysis.status === 'FINISHED' && (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 dz-status-label uppercase">
                            Terminé
                          </span>
                        )}
                      </div>

                      {/* Matchup 3 colonnes */}
                      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4 pt-1">
                        <div className="flex flex-col items-center text-center gap-2 min-w-0">
                          <img
                            src={analysis.team1Logo || getClubLogo(analysis.team1)}
                            alt={analysis.team1}
                            className="w-16 h-16 sm:w-20 sm:h-20 object-contain drop-shadow-sm"
                          />
                          <h2 className="dz-team-name-lg line-clamp-2">
                            {analysis.team1}
                          </h2>
                        </div>

                        <div className="flex flex-col items-center justify-center px-1 sm:px-3">
                          {analysis.liveScore ? (
                            <div className="px-3.5 py-1.5 rounded-2xl bg-[#E8F1FF] border border-blue-200 dz-score">
                              {analysis.liveScore}
                            </div>
                          ) : (
                            <span className="text-[30px] sm:text-[38px] font-extrabold text-[#0756C9] tracking-tight leading-none">
                              VS
                            </span>
                          )}
                        </div>

                        <div className="flex flex-col items-center text-center gap-2 min-w-0">
                          <img
                            src={analysis.team2Logo || getClubLogo(analysis.team2)}
                            alt={analysis.team2}
                            className="w-16 h-16 sm:w-20 sm:h-20 object-contain drop-shadow-sm"
                          />
                          <h2 className="dz-team-name-lg line-clamp-2">
                            {analysis.team2}
                          </h2>
                        </div>
                      </div>

                      {/* Bloc Score Exact Probable bleu glacier */}
                      {isDetailLocked ? (
                        <div className="rounded-2xl bg-[#E8F1FF] border border-blue-200/80 px-4 py-4 text-center space-y-1.5">
                          <div className="inline-flex items-center gap-1.5 dz-section-title">
                            <Lock className="w-4 h-4 text-amber-500" />
                            <span>Score Exact Probable &amp; Pronostic verrouillés</span>
                          </div>
                          <p className="dz-meta max-w-md mx-auto">
                            Les formes récentes et statistiques officielles restent accessibles. Le score exact et les pronostics IA sont réservés aux membres VIP.
                          </p>
                        </div>
                      ) : (
                        <div className="rounded-2xl bg-[#E6EFFC] px-4 py-3.5 sm:py-4 text-center space-y-1.5">
                          <div className="dz-section-title">
                            Score Exact Probable
                          </div>
                          <div className="dz-score-lg py-0.5">
                            {analysis.metrics.probableScore}
                          </div>
                          <div className="dz-section-title dz-section-title-dark">
                            {probableOutcomeSubtitle}
                          </div>
                        </div>
                      )}
                    </section>

                    {/* 2. PROBABILITÉS DE VICTOIRE */}
                    <section className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_6px_22px_rgba(15,23,42,0.05)] p-4 sm:p-5 space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <BarChart3 className="w-5 h-5 text-[#0756C9] shrink-0" />
                          <h3 className="dz-section-title dz-section-title-dark">
                            Probabilités de Victoire
                          </h3>
                        </div>
                        {!isDetailLocked && analysis.metrics.xGT1 !== null && analysis.metrics.xGT2 !== null && (
                          <span className="dz-meta">
                            xG {analysis.metrics.xGT1.toFixed(1)} - {analysis.metrics.xGT2.toFixed(1)}
                          </span>
                        )}
                      </div>

                      {isDetailLocked ? (
                        <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-3 flex items-center gap-2.5 dz-meta">
                          <Lock className="w-4 h-4 text-amber-500 shrink-0" />
                          <span>
                            Probabilités 1 / Nul / 2 réservées aux membres VIP.
                          </span>
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 divide-x divide-slate-200/90 text-center tabular-nums">
                          <div className="px-1.5 sm:px-3 space-y-2 flex flex-col justify-between">
                            <div>
                              <div className="dz-percent">
                                {analysis.metrics.probHome}%
                              </div>
                              <div className="dz-stat-label truncate mt-1">
                                {analysis.team1}
                              </div>
                            </div>
                            <div className="h-2 w-full rounded-full bg-[#DCE7F7] overflow-hidden">
                              <div
                                style={{ width: `${analysis.metrics.probHome}%` }}
                                className="h-full rounded-full bg-[#0756C9] transition-all duration-500"
                              />
                            </div>
                          </div>

                          <div className="px-1.5 sm:px-3 space-y-2 flex flex-col justify-between">
                            <div>
                              <div className="dz-percent">
                                {analysis.metrics.probDraw}%
                              </div>
                              <div className="dz-stat-label truncate mt-1">
                                Match Nul
                              </div>
                            </div>
                            <div className="h-2 w-full rounded-full bg-[#DCE7F7] overflow-hidden">
                              <div
                                style={{ width: `${analysis.metrics.probDraw}%` }}
                                className="h-full rounded-full bg-[#7A9FD4] transition-all duration-500"
                              />
                            </div>
                          </div>

                          <div className="px-1.5 sm:px-3 space-y-2 flex flex-col justify-between">
                            <div>
                              <div className="dz-percent">
                                {analysis.metrics.probAway}%
                              </div>
                              <div className="dz-stat-label truncate mt-1">
                                {analysis.team2}
                              </div>
                            </div>
                            <div className="h-2 w-full rounded-full bg-[#DCE7F7] overflow-hidden">
                              <div
                                style={{ width: `${analysis.metrics.probAway}%` }}
                                className="h-full rounded-full bg-[#F5B700] transition-all duration-500"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </section>

                    {/* 3. GRILLE 2 COLONNES : FORME RÉCENTE + MOY. BUTS */}
                    <section className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
                      {/* Carte Équipe 1 */}
                      <article className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_6px_22px_rgba(15,23,42,0.05)] p-3 sm:p-4 space-y-2.5 min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={analysis.team1Logo || getClubLogo(analysis.team1)}
                            alt={analysis.team1}
                            className="w-6 h-6 sm:w-7 sm:h-7 object-contain shrink-0"
                          />
                          <h4 className="dz-card-title truncate">
                            {analysis.team1}
                          </h4>
                        </div>

                        <div className="space-y-1.5">
                          <div className="dz-meta">
                            5 derniers matchs :
                          </div>
                          <FormResultCircles
                            form={analysis.realDossier.formT1}
                            teamName={analysis.team1}
                          />
                        </div>

                        <div className="space-y-1 pt-0.5 dz-meta">
                          <div className="truncate">
                            <span>Moy. buts marqués : </span>
                            <span className="dz-stat-value">
                              {avgT1.scoredAvg ?? 'Indisp.'}
                            </span>
                          </div>
                          <div className="truncate">
                            <span>Moy. buts encaissés : </span>
                            <span className="dz-stat-value">
                              {avgT1.concededAvg ?? 'Indisp.'}
                            </span>
                          </div>
                        </div>
                      </article>

                      {/* Carte Équipe 2 */}
                      <article className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_6px_22px_rgba(15,23,42,0.05)] p-3 sm:p-4 space-y-2.5 min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={analysis.team2Logo || getClubLogo(analysis.team2)}
                            alt={analysis.team2}
                            className="w-6 h-6 sm:w-7 sm:h-7 object-contain shrink-0"
                          />
                          <h4 className="dz-card-title truncate">
                            {analysis.team2}
                          </h4>
                        </div>

                        <div className="space-y-1.5">
                          <div className="dz-meta">
                            5 derniers matchs :
                          </div>
                          <FormResultCircles
                            form={analysis.realDossier.formT2}
                            teamName={analysis.team2}
                          />
                        </div>

                        <div className="space-y-1 pt-0.5 dz-meta">
                          <div className="truncate">
                            <span>Moy. buts marqués : </span>
                            <span className="dz-stat-value">
                              {avgT2.scoredAvg ?? 'Indisp.'}
                            </span>
                          </div>
                          <div className="truncate">
                            <span>Moy. buts encaissés : </span>
                            <span className="dz-stat-value">
                              {avgT2.concededAvg ?? 'Indisp.'}
                            </span>
                          </div>
                        </div>
                      </article>
                    </section>

                    {/* 4. CARTE ANALYSE IA */}
                    <section className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_6px_22px_rgba(15,23,42,0.05)] p-4 sm:p-5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Lightbulb className="w-5 h-5 text-[#0756C9] shrink-0" />
                          <h3 className="dz-section-title">
                            Analyse IA
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveSubTab('pronostics')}
                          className="dz-status-label text-[#0756C9] hover:underline"
                        >
                          <span>Détails complets</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {analysis.metrics.insufficientData && (
                        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 flex items-start gap-2 dz-meta text-amber-800">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <span>
                            Données externes partielles : certaines statistiques officielles sont indisponibles et n’ont pas été inventées.
                          </span>
                        </div>
                      )}

                      <p className="dz-body">
                        {isDetailLocked
                          ? analysis.sections.matchPresentation
                          : analysis.sections.aiPrediction ||
                            analysis.sections.predictionsExplanation ||
                            analysis.sections.matchPresentation}
                      </p>
                    </section>

                    {/* 5. BANDEAU INFÉRIEUR 3 COLONNES : MON PRONOSTIC | COTE | NIVEAU DE RISQUE */}
                    <section className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_6px_22px_rgba(15,23,42,0.05)] py-3.5 px-2 sm:px-4 grid grid-cols-3 divide-x divide-slate-200/90 items-center">
                      {/* Mon Pronostic */}
                      <div className="flex items-center justify-center gap-2 px-1.5 sm:px-2 min-w-0">
                        <Target className="w-6 h-6 sm:w-7 sm:h-7 text-[#0756C9] shrink-0" />
                        <div className="min-w-0 text-left">
                          <div className="dz-status-label text-[#0756C9] truncate">
                            Mon Pronostic
                          </div>
                          {isDetailLocked ? (
                            <div className="inline-flex items-center gap-1 dz-stat-value text-amber-600">
                              <Lock className="w-3.5 h-3.5" />
                              <span>VIP</span>
                            </div>
                          ) : (
                            <div
                              title={primaryLabel}
                              className={`${
                                compactPickCode.length > 4
                                  ? 'text-lg sm:text-xl font-bold text-[#0756C9]'
                                  : 'dz-kpi-value'
                              } truncate`}
                            >
                              {compactPickCode}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Cote */}
                      <div className="flex items-center justify-center gap-2 px-1.5 sm:px-2 min-w-0">
                        <Coins className="w-6 h-6 sm:w-7 sm:h-7 text-[#0756C9] shrink-0" />
                        <div className="min-w-0 text-left">
                          <div className="dz-status-label text-[#0756C9] truncate">
                            Cote :
                          </div>
                          <div className="dz-kpi-value">
                            {isDetailLocked
                              ? '—'
                              : primaryOdd !== null
                              ? primaryOdd.toFixed(2)
                              : '—'}
                          </div>
                        </div>
                      </div>

                      {/* Niveau de Risque */}
                      <div className="flex items-center justify-center gap-2 px-1.5 sm:px-2 min-w-0">
                        <ShieldCheck className="w-6 h-6 sm:w-7 sm:h-7 text-[#0756C9] shrink-0" />
                        <div className="min-w-0 text-left">
                          <div className="dz-status-label text-[#0756C9] truncate">
                            Niveau de Risque
                          </div>
                          <div
                            className={`text-[19px] sm:text-[22px] font-bold leading-tight ${
                              isDetailLocked ? 'text-slate-400' : riskInfo.colorClass
                            }`}
                          >
                            {isDetailLocked ? 'VIP' : riskInfo.label}
                          </div>
                        </div>
                      </div>
                    </section>
                  </>
                )}

                {/* =================================================== */}
                {/* SOUS-ONGLET : PRONOSTICS & MARCHÉS COMPLETS         */}
                {/* =================================================== */}
                {activeSubTab === 'pronostics' && (
                  <div className="space-y-3.5">
                    {isDetailLocked ? (
                      <section className="rounded-3xl bg-white border border-amber-200 p-6 text-center space-y-3 shadow-sm">
                        <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
                          <Lock className="w-6 h-6" />
                        </div>
                        <h3 className="text-base font-extrabold text-slate-900">
                          Pronostics IA, Scores Exacts &amp; Marchés verrouillés
                        </h3>
                        <p className="text-xs sm:text-[13px] text-slate-600 max-w-md mx-auto leading-relaxed">
                          Les marchés Plus/Moins de buts, BTTS, xG, analyse tactique prédictive, pronostics 1 &amp; 2, scores exacts probables et indice de confiance sont réservés aux membres VIP. Les abonnements sont temporairement désactivés.
                        </p>
                      </section>
                    ) : (
                      <>
                        {/* Pronostic 1 & 2 */}
                        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <article className="rounded-2xl bg-white border border-blue-200 shadow-sm p-4 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-extrabold uppercase text-[#0052CC]">
                              <span>Pronostic 1 (Principal)</span>
                              <span className="tabular-nums">
                                {analysis.metrics.prediction1?.probabilityPercent ??
                                  analysis.metrics.confidencePercent}
                                %
                              </span>
                            </div>
                            <div className="text-base font-black text-slate-900">
                              {analysis.metrics.prediction1?.label ||
                                analysis.metrics.recommendedBet}
                            </div>
                            {analysis.metrics.prediction1?.odd && (
                              <div className="text-xs font-bold text-[#0044B4] tabular-nums">
                                Cote réelle associée :{' '}
                                {analysis.metrics.prediction1.odd.toFixed(2)}
                              </div>
                            )}
                          </article>

                          <article className="rounded-2xl bg-white border border-slate-200/90 shadow-sm p-4 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-extrabold uppercase text-amber-600">
                              <span>Pronostic 2 (Complémentaire)</span>
                              <span className="tabular-nums">
                                {analysis.metrics.prediction2?.probabilityPercent ??
                                  analysis.metrics.confidencePercent}
                                %
                              </span>
                            </div>
                            <div className="text-base font-black text-slate-900">
                              {analysis.metrics.prediction2?.label ||
                                analysis.metrics.safeAlternative}
                            </div>
                            {analysis.metrics.prediction2?.odd && (
                              <div className="text-xs font-bold text-slate-700 tabular-nums">
                                Cote réelle associée :{' '}
                                {analysis.metrics.prediction2.odd.toFixed(2)}
                              </div>
                            )}
                          </article>
                        </section>

                        {/* Explication complète des pronostics */}
                        <article className="rounded-2xl bg-white border border-slate-200/90 shadow-sm p-4 sm:p-5 space-y-2">
                          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0044B4]">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>Explication complète des pronostics IA</span>
                          </div>
                          <p className="text-xs sm:text-[13.5px] text-slate-700 leading-relaxed">
                            {analysis.sections.predictionsExplanation ||
                              analysis.sections.aiPrediction}
                          </p>
                        </article>

                        {/* Plus/Moins de buts, BTTS, xG */}
                        <article className="rounded-2xl bg-white border border-slate-200/90 shadow-sm p-4 sm:p-5 space-y-3">
                          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0044B4]">
                            <Flame className="w-4 h-4 shrink-0 text-amber-500" />
                            <span>Plus / Moins de buts · BTTS · xG</span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center rounded-2xl bg-[#EEF4FC] p-3 text-xs tabular-nums">
                            <div>
                              <div className="text-slate-500 font-semibold">xG Total</div>
                              <div className="font-black text-slate-900 text-sm">
                                {analysis.metrics.xGT1 !== null && analysis.metrics.xGT2 !== null
                                  ? (analysis.metrics.xGT1 + analysis.metrics.xGT2).toFixed(2)
                                  : '—'}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-500 font-semibold">+2.5 Buts</div>
                              <div className="font-black text-[#0044B4] text-sm">
                                {analysis.metrics.over25Prob}%
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-500 font-semibold">-2.5 Buts</div>
                              <div className="font-black text-slate-700 text-sm">
                                {analysis.metrics.under25Prob}%
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-500 font-semibold">2 Équipes Marquent</div>
                              <div className="font-black text-emerald-600 text-sm">
                                OUI {analysis.metrics.bttsYesProb}%
                              </div>
                            </div>
                          </div>
                          <p className="text-xs sm:text-[13.5px] text-slate-700 leading-relaxed">
                            {analysis.sections.goalsAnalysis}
                          </p>
                        </article>

                        {/* Top 3 scores exacts & Analyse tactique */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                          <article className="rounded-2xl bg-white border border-slate-200/90 shadow-sm p-4 sm:p-5 space-y-2.5">
                            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0044B4]">
                              <Target className="w-4 h-4 shrink-0" />
                              <span>Top 3 Scores Exacts Probables</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 tabular-nums">
                              {analysis.metrics.topExactScores.map((s, idx) => (
                                <span
                                  key={s.score}
                                  className={`px-3 py-1 rounded-xl border text-xs font-black ${
                                    idx === 0
                                      ? 'bg-[#0052CC] text-white border-[#0052CC]'
                                      : 'bg-[#EEF4FC] text-[#0044B4] border-blue-200'
                                  }`}
                                >
                                  {s.score} ({s.probPercent}%)
                                </span>
                              ))}
                            </div>
                            <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed">
                              {analysis.sections.probableScoreRationale}
                            </p>
                          </article>

                          <article className="rounded-2xl bg-white border border-slate-200/90 shadow-sm p-4 sm:p-5 space-y-2">
                            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0044B4]">
                              <Brain className="w-4 h-4 shrink-0" />
                              <span>Analyse Tactique</span>
                            </div>
                            <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed">
                              {analysis.sections.tacticalAnalysis ||
                                analysis.sections.matchPresentation}
                            </p>
                          </article>
                        </div>

                        {/* Niveau de confiance & risques */}
                        <article className="rounded-2xl bg-white border border-slate-200/90 shadow-sm p-4 sm:p-5 space-y-2.5">
                          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0044B4]">
                            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
                            <span>Confiance, risques et incertitudes</span>
                          </div>
                          <div className="flex items-center justify-between text-xs font-extrabold tabular-nums">
                            <span className="text-[#0044B4]">
                              Confiance : {analysis.metrics.confidencePercent}%
                            </span>
                            <span className="text-amber-600">
                              Incertitudes : {analysis.metrics.uncertaintyPercent}%
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-[#DCE7F7] overflow-hidden flex">
                            <div
                              style={{ width: `${analysis.metrics.confidencePercent}%` }}
                              className="bg-[#005CE6]"
                            />
                            <div
                              style={{ width: `${analysis.metrics.uncertaintyPercent}%` }}
                              className="bg-amber-400"
                            />
                          </div>
                          <p className="text-[11px] font-bold text-[#0052CC]">
                            {analysis.metrics.dataCompletenessLabel}
                          </p>
                          <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed">
                            {analysis.sections.confidenceAndUncertainty}
                          </p>
                        </article>
                      </>
                    )}
                  </div>
                )}

                {/* =================================================== */}
                {/* SOUS-ONGLET : RÉSULTATS, FORME & CONFRONTATIONS     */}
                {/* =================================================== */}
                {activeSubTab === 'resultats' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {/* Forme des équipes */}
                    <article className="rounded-2xl bg-white border border-slate-200/90 shadow-sm p-4 sm:p-5 space-y-3">
                      <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0044B4]">
                        <TrendingUp className="w-4 h-4 shrink-0" />
                        <span>Forme récente des équipes</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5 rounded-2xl bg-[#EEF4FC] p-3">
                        <div className="space-y-1.5 min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 truncate">
                            {analysis.team1}
                          </div>
                          <FormResultCircles
                            form={analysis.realDossier.formT1}
                            teamName={analysis.team1}
                          />
                        </div>
                        <div className="space-y-1.5 min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 truncate">
                            {analysis.team2}
                          </div>
                          <FormResultCircles
                            form={analysis.realDossier.formT2}
                            teamName={analysis.team2}
                          />
                        </div>
                      </div>
                      <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed">
                        {analysis.sections.teamFormAnalysis}
                      </p>
                    </article>

                    {/* Statistiques offensives & défensives */}
                    <article className="rounded-2xl bg-white border border-slate-200/90 shadow-sm p-4 sm:p-5 space-y-3">
                      <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0044B4]">
                        <Activity className="w-4 h-4 shrink-0" />
                        <span>Statistiques offensives &amp; défensives</span>
                      </div>
                      <div className="rounded-2xl bg-[#EEF4FC] p-3 space-y-2 text-xs">
                        <div>
                          <span className="font-extrabold text-slate-900">{analysis.team1} : </span>
                          <span className="text-slate-700">
                            {analysis.realDossier.team1StatsSummary ||
                              analysis.realDossier.team1Standing ||
                              'Donnée indisponible'}
                          </span>
                        </div>
                        <div>
                          <span className="font-extrabold text-slate-900">{analysis.team2} : </span>
                          <span className="text-slate-700">
                            {analysis.realDossier.team2StatsSummary ||
                              analysis.realDossier.team2Standing ||
                              'Donnée indisponible'}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed">
                        {analysis.sections.offensiveDefensiveStats}
                      </p>
                    </article>

                    {/* Confrontations directes */}
                    <article className="rounded-2xl bg-white border border-slate-200/90 shadow-sm p-4 sm:p-5 space-y-3">
                      <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0044B4]">
                        <History className="w-4 h-4 shrink-0" />
                        <span>Confrontations directes (H2H)</span>
                      </div>
                      {analysis.realDossier.headToHead.length > 0 ? (
                        <div className="space-y-1.5 rounded-2xl bg-[#EEF4FC] p-3 text-xs">
                          {analysis.realDossier.headToHead.slice(0, 5).map((h, i) => (
                            <div
                              key={`${h.date}-${i}`}
                              className="flex items-center justify-between gap-2 text-slate-800 tabular-nums"
                            >
                              <span className="text-slate-500 shrink-0 text-[11px]">{h.date}</span>
                              <span className="truncate font-semibold">
                                {h.homeTeam} vs {h.awayTeam}
                              </span>
                              <span className="font-black text-[#0044B4] shrink-0">
                                {h.scoreFormatted}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="rounded-xl bg-[#EEF4FC] px-3 py-2 text-xs font-semibold text-slate-500 italic">
                          Confrontations directes : Donnée indisponible
                        </div>
                      )}
                      <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed">
                        {analysis.sections.headToHeadAnalysis}
                      </p>
                    </article>

                    {/* Stade & Absences */}
                    <div className="space-y-3.5">
                      <article className="rounded-2xl bg-white border border-slate-200/90 shadow-sm p-4 sm:p-5 space-y-2">
                        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0044B4]">
                          <MapPin className="w-4 h-4 shrink-0" />
                          <span>Stade &amp; Avantage du terrain</span>
                        </div>
                        <div className="text-xs font-bold text-[#0052CC]">
                          Stade : {analysis.realDossier.venue || 'Donnée indisponible'}
                        </div>
                        <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed">
                          {analysis.sections.homeAdvantage}
                        </p>
                      </article>

                      <article className="rounded-2xl bg-white border border-slate-200/90 shadow-sm p-4 sm:p-5 space-y-2">
                        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0044B4]">
                          <HeartPulse className="w-4 h-4 shrink-0 text-rose-500" />
                          <span>Absences et blessures disponibles</span>
                        </div>
                        {analysis.realDossier.injuriesT1 || analysis.realDossier.injuriesT2 ? (
                          <div className="rounded-xl bg-[#EEF4FC] p-3 space-y-1.5 text-xs">
                            <div>
                              <span className="font-bold text-slate-900">{analysis.team1} : </span>
                              <span className="text-rose-700 font-semibold">
                                {analysis.realDossier.injuriesT1?.length
                                  ? analysis.realDossier.injuriesT1
                                      .map((i) => `${i.playerName} (${i.status})`)
                                      .join(', ')
                                  : 'Donnée indisponible'}
                              </span>
                            </div>
                            <div>
                              <span className="font-bold text-slate-900">{analysis.team2} : </span>
                              <span className="text-rose-700 font-semibold">
                                {analysis.realDossier.injuriesT2?.length
                                  ? analysis.realDossier.injuriesT2
                                      .map((i) => `${i.playerName} (${i.status})`)
                                      .join(', ')
                                  : 'Donnée indisponible'}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-800">
                            Donnée indisponible dans les flux officiels actuels
                          </div>
                        )}
                        <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed">
                          {analysis.sections.absencesAndInjuries}
                        </p>
                      </article>
                    </div>
                  </div>
                )}

                {/* Pied de page Sources officielles */}
                <div className="rounded-2xl bg-white border border-slate-200/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 shadow-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Info className="w-3.5 h-3.5 text-[#0052CC] shrink-0" />
                    <span className="truncate">
                      Sources officielles : {analysis.realDossier.dataSourcesUsed.join(' · ')}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums shrink-0">
                    {new Date(analysis.generatedAt).toLocaleTimeString('fr-FR')}
                  </span>
                </div>
              </motion.div>
            )
          )}
        </div>
      </div>
    );
  }

  // ========================================================
  // VUE LISTE DES MATCHS À ANALYSER
  // ========================================================
  return (
    <div className="min-h-screen bg-[#EEF4FC] text-slate-900 pb-14">
      <div className="max-w-5xl mx-auto px-3 sm:px-5 pt-4 space-y-4">
        {/* En-tête Module Analyse IA */}
        <section className="rounded-3xl bg-white border border-slate-200/80 p-4 sm:p-5 shadow-[0_8px_28px_rgba(15,23,42,0.06)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0044B4] to-[#0070F3] flex items-center justify-center shrink-0 shadow-sm">
                <Brain className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-base sm:text-lg font-black text-slate-900">
                  Analyse IA des Matchs
                </h1>
                <p className="text-xs text-slate-500">
                  {selectionMeta
                    ? `${selectionMeta.ruleSummary} · Priorité aux 19 grands clubs`
                    : 'Sélection automatique limitée à 20 matchs (grands clubs en priorité)'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {aiCreditsBalance !== null && (
                <button
                  type="button"
                  onClick={() => onOpenFootballChallenge?.()}
                  className="min-h-[44px] px-3 py-2 rounded-2xl bg-amber-50 hover:bg-amber-100/80 border border-amber-200 text-xs font-extrabold text-amber-800 flex items-center gap-1.5 transition active:scale-95 tabular-nums"
                  title="Jouer à Football Challenge pour gagner des crédits d'analyse IA"
                >
                  <Coins className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{aiCreditsBalance} crédits IA</span>
                  {onOpenFootballChallenge && (
                    <span className="text-[10px] font-black uppercase text-[#0044B4] pl-1 border-l border-amber-200">
                      Gagner
                    </span>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={loadList}
                className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-[#EEF4FC] hover:bg-blue-100/70 border border-blue-200 text-xs font-extrabold text-[#0044B4] flex items-center gap-2 transition active:scale-95"
              >
                <RefreshCw className={`w-4 h-4 ${isLoadingList ? 'animate-spin' : ''}`} />
                <span>Actualiser</span>
              </button>
            </div>
          </div>

          {/* Filtres Recherche / Statut / Compétition */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Équipe ou compétition..."
                className="w-full min-h-[44px] pl-9 pr-3 rounded-2xl bg-[#F6F9FE] border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0052CC]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="min-h-[44px] px-3 rounded-2xl bg-[#F6F9FE] border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0052CC]"
            >
              <option value="ALL">Tous les statuts ({summaries.length})</option>
              <option value="UPCOMING">À venir</option>
              <option value="LIVE">En direct</option>
              <option value="FINISHED">Terminés</option>
            </select>

            <select
              value={leagueFilter}
              onChange={(e) => setLeagueFilter(e.target.value)}
              className="min-h-[44px] px-3 rounded-2xl bg-[#F6F9FE] border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0052CC]"
            >
              <option value="ALL">Toutes les compétitions ({leagues.length})</option>
              {leagues.map((lg) => (
                <option key={lg} value={lg}>
                  {lg}
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Liste des cartes de matchs */}
        {isLoadingList && summaries.length === 0 ? (
          <div className="rounded-3xl bg-white border border-slate-200/80 p-12 text-center space-y-3 shadow-sm">
            <div className="w-10 h-10 border-4 border-[#0052CC] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs font-semibold text-slate-600">
              Chargement des rencontres officielles...
            </p>
          </div>
        ) : listError ? (
          <div className="rounded-3xl bg-white border border-rose-200 p-6 text-center space-y-3 shadow-sm">
            <p className="text-sm font-bold text-rose-700">{listError}</p>
            <button
              type="button"
              onClick={loadList}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#0052CC] to-[#0070F3] text-white text-xs font-extrabold"
            >
              Réessayer
            </button>
          </div>
        ) : filteredSummaries.length === 0 ? (
          <div className="rounded-3xl bg-white border border-slate-200/80 p-8 text-center space-y-2 shadow-sm">
            <p className="text-sm font-black text-slate-900">Aucune rencontre trouvée</p>
            <p className="text-xs text-slate-500">
              Modifiez vos filtres ou actualisez les flux officiels.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <AnimatePresence>
              {filteredSummaries.map((m, idx) => {
                const logo1 = m.team1Logo || getClubLogo(m.team1);
                const logo2 = m.team2Logo || getClubLogo(m.team2);
                const isCardLocked = !hasVipAccess || Boolean(m.predictionLocked);
                return (
                  <motion.article
                    key={m.matchId}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(idx * 0.025, 0.2), duration: 0.2 }}
                    className="rounded-3xl bg-white border border-slate-200/85 hover:border-blue-300 overflow-hidden shadow-[0_6px_22px_rgba(15,23,42,0.05)] transition flex flex-col justify-between pb-4 px-4 sm:px-5 space-y-3"
                  >
                    {/* Bandeau ligue centré + date */}
                    <div className="space-y-1.5">
                      <div className="flex justify-center">
                        <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-b-xl bg-gradient-to-r from-[#0044B4] to-[#005CE6] text-white text-[11px] font-extrabold max-w-full shadow-xs">
                          <Trophy className="w-3 h-3 text-amber-300 shrink-0" />
                          <span className="truncate">{m.league}</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-500 tabular-nums flex-wrap">
                        {m.isBigClubMatch && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-black uppercase">
                            Grand club
                          </span>
                        )}
                        <Calendar className="w-3 h-3 text-slate-400" />
                        <span>
                          {formatFrenchMatchDate(m.startDate)} | {m.startTime}
                        </span>
                      </div>
                    </div>

                    {/* Équipes + Score probable ou VS */}
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                      <div className="flex flex-col items-center text-center gap-1.5 min-w-0">
                        <img
                          src={logo1}
                          alt={m.team1}
                          className="w-11 h-11 object-contain shrink-0"
                          loading="lazy"
                        />
                        <span className="text-xs font-extrabold text-slate-900 line-clamp-2 leading-tight">
                          {m.team1}
                        </span>
                      </div>

                      {m.liveScore ? (
                        <div className="px-3 py-1.5 rounded-xl bg-[#E8F1FF] border border-blue-200 text-center shrink-0">
                          <div className="text-[9px] font-bold text-[#0044B4] uppercase">Score</div>
                          <div className="font-black text-base text-[#0044B4] tabular-nums">
                            {m.liveScore}
                          </div>
                        </div>
                      ) : isCardLocked ? (
                        <div className="px-3 py-1.5 rounded-xl bg-[#E8F1FF] border border-blue-200 text-center shrink-0">
                          <div className="text-[9px] font-bold text-amber-600 uppercase flex items-center justify-center gap-1">
                            <Lock className="w-2.5 h-2.5" />
                            <span>VIP</span>
                          </div>
                          <div className="font-black text-sm text-[#0044B4]">VS</div>
                        </div>
                      ) : (
                        <div className="px-3 py-1.5 rounded-xl bg-[#E6EFFC] text-center shrink-0">
                          <div className="text-[9px] font-extrabold text-[#0044B4]">
                            Score probable
                          </div>
                          <div className="font-black text-lg text-[#0044B4] tabular-nums leading-tight">
                            {m.probableScore}
                          </div>
                        </div>
                      )}

                      <div className="flex flex-col items-center text-center gap-1.5 min-w-0">
                        <img
                          src={logo2}
                          alt={m.team2}
                          className="w-11 h-11 object-contain shrink-0"
                          loading="lazy"
                        />
                        <span className="text-xs font-extrabold text-slate-900 line-clamp-2 leading-tight">
                          {m.team2}
                        </span>
                      </div>
                    </div>

                    {/* Probabilités 1 / Nul / 2 compactes */}
                    {isCardLocked ? (
                      <div className="rounded-xl bg-[#F6F9FE] border border-slate-200/80 px-3 py-2 flex items-center justify-center gap-2 text-[11px] text-amber-700 font-bold">
                        <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>Pronostic IA &amp; Probabilités verrouillés</span>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="grid grid-cols-3 divide-x divide-slate-200/80 rounded-xl bg-[#F6F9FE] border border-slate-200/80 py-2 text-center text-[11px] tabular-nums">
                          <div className="px-1.5">
                            <div className="font-black text-[#0044B4] text-sm">{m.probHome}%</div>
                            <div className="text-slate-500 truncate">{m.team1}</div>
                          </div>
                          <div className="px-1.5">
                            <div className="font-black text-[#0044B4] text-sm">{m.probDraw}%</div>
                            <div className="text-slate-500">Match Nul</div>
                          </div>
                          <div className="px-1.5">
                            <div className="font-black text-[#0044B4] text-sm">{m.probAway}%</div>
                            <div className="text-slate-500 truncate">{m.team2}</div>
                          </div>
                        </div>
                        {m.recommendedBet && m.confidencePercent > 0 && (
                          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#E8F1FF] border border-blue-200/80 text-[11px]">
                            <span className="font-extrabold text-[#0044B4] truncate">
                              {m.recommendedBet}
                            </span>
                            <span className="font-mono font-black text-slate-900 shrink-0 tabular-nums">
                              {Math.round(m.confidencePercent)}% conf.
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Forme & H2H */}
                    <div className="rounded-xl bg-[#F6F9FE] border border-slate-200/80 p-2.5 space-y-1.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 font-semibold truncate">{m.team1}</span>
                        <FormResultCircles form={m.formT1} teamName={m.team1} />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 font-semibold truncate">{m.team2}</span>
                        <FormResultCircles form={m.formT2} teamName={m.team2} />
                      </div>
                    </div>

                    {/* Bouton VOIR L'ANALYSE */}
                    <button
                      type="button"
                      onClick={() => runAnalysis(m.matchId, false)}
                      className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-gradient-to-r from-[#0044B4] via-[#005CE6] to-[#0070F3] hover:brightness-110 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-[0_6px_16px_rgba(0,82,204,0.24)] transition active:scale-[0.98]"
                    >
                      {isCardLocked ? (
                        <Lock className="w-4 h-4 text-amber-300" />
                      ) : (
                        <Sparkles className="w-4 h-4 text-amber-300" />
                      )}
                      <span>{isCardLocked ? 'VOIR LA FICHE MATCH' : "VOIR L'ANALYSE"}</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </motion.article>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
};
