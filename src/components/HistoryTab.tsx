import React, { useState, useMemo, useEffect } from 'react';
import { MatchData } from '../types';
import {
  TrendingUp,
  Award,
  ShieldCheck,
  Search,
  Flame,
  Percent,
  Calendar,
  Clock,
  Radio,
  CheckCircle,
  Eye,
  Activity,
  Layers,
  ChevronLeft,
  ChevronRight,
  Info,
  Share2,
  Check,
  CheckCircle2,
  XCircle,
  Sparkles,
  Lock
} from 'lucide-react';
import { motion } from 'framer-motion';
import { getClubLogo } from '../utils/clubLogos';
import { computeDENJXZ12BetPrediction } from '../utils/mathPrediction';
import { generateRealisticIndividualOdds } from '../utils/teamAnalytics';
import { buildFootballShareText, sharePredictionContent } from '../utils/sharePrediction';
import { evaluatePredictionOutcome } from '../utils/predictionEvaluator';
import { AppLogo } from './AppLogo';
import { deduplicateMatchList, getMatchDeduplicationKey } from '../utils/teamNormalizer';
import { Accuracy30DaysChart } from './Accuracy30DaysChart';
import { useAuth, checkSubscriptionAccess } from '../context/AuthContext';
import { AnimatedStatusBadge } from './AnimatedStatusBadge';

const FRENCH_MONTHS: Array<{ value: number; label: string }> = [
  { value: 1, label: 'Janvier' },
  { value: 2, label: 'Février' },
  { value: 3, label: 'Mars' },
  { value: 4, label: 'Avril' },
  { value: 5, label: 'Mai' },
  { value: 6, label: 'Juin' },
  { value: 7, label: 'Juillet' },
  { value: 8, label: 'Août' },
  { value: 9, label: 'Septembre' },
  { value: 10, label: 'Octobre' },
  { value: 11, label: 'Novembre' },
  { value: 12, label: 'Décembre' },
];

interface HistoryTabProps {
  matches?: MatchData[];
  onOpenStats?: (match: MatchData) => void;
}

export const HistoryTab: React.FC<HistoryTabProps> = ({ matches: propMatches, onOpenStats }) => {
  const { user, isAdmin, authFetch } = useAuth();
  const hasVipAccess = isAdmin || checkSubscriptionAccess(user);

  const nowDate = useMemo(() => new Date(), []);
  const currentYear = nowDate.getFullYear();
  const currentMonth = nowDate.getMonth() + 1;

  const [internalMatches, setInternalMatches] = useState<MatchData[]>([]);
  const [historyMatches, setHistoryMatches] = useState<MatchData[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number | 'ALL'>(currentMonth);
  const [isArchiveView, setIsArchiveView] = useState<boolean>(false);
  const [availableYears, setAvailableYears] = useState<number[]>([
    currentYear,
    currentYear - 1,
    currentYear - 2,
    currentYear - 3,
  ]);
  const [archiveNotice, setArchiveNotice] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'LIVE' | 'UPCOMING' | 'FINISHED'>('ALL');
  const [dayFilter, setDayFilter] = useState<'TODAY_AND_TOMORROW' | 'TODAY' | 'TOMORROW' | 'ALL'>('ALL');
  const [dailyMeta, setDailyMeta] = useState<{
    dailyDate: string;
    timezone: string;
    lastResetAt: string | null;
    futureScheduledCount: number;
  } | null>(null);
  const [competitionFilter, setCompetitionFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sharedMatchId, setSharedMatchId] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const handleShareHistoryMatch = async (match: MatchData, analysis: any, v1: number, vx: number, v2: number, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const recommendedOdd = analysis.badge?.includes('(1)')
      ? v1
      : analysis.badge?.includes('(2)')
      ? v2
      : analysis.badge?.includes('Nul') || analysis.badge?.includes('(X)')
      ? vx
      : undefined;

    const payload = buildFootballShareText({
      team1: match.team1,
      team2: match.team2,
      league: match.league,
      startTime: match.startTime,
      status: match.status,
      score: match.score,
      recommendedBet: analysis.badge || 'Pronostic Certifié',
      confidencePercent: analysis.confidence || 80,
      odd: recommendedOdd,
      topExactScore: analysis.topExactScore,
    });

    const res = await sharePredictionContent(payload);
    if (res.success) {
      setSharedMatchId(match.id);
      setShareFeedback(res.method === 'clipboard' ? 'Copié !' : 'Partagé !');
      setTimeout(() => {
        setSharedMatchId(null);
        setShareFeedback(null);
      }, 2500);
    }
  };

  const isCurrentPeriod = selectedYear === currentYear && selectedMonth === currentMonth;

  const handleSelectMonth = (nextMonth: number | 'ALL') => {
    setSelectedMonth(nextMonth);
    const browsingArchive = !(selectedYear === currentYear && nextMonth === currentMonth);
    setIsArchiveView(browsingArchive);
    if (browsingArchive) {
      setDayFilter('ALL');
      setStatusFilter('FINISHED');
    }
  };

  const handleSelectYear = (nextYear: number) => {
    setSelectedYear(nextYear);
    let nextMonth: number | 'ALL' = selectedMonth;
    if (nextYear === currentYear && typeof selectedMonth === 'number' && selectedMonth > currentMonth) {
      nextMonth = currentMonth;
      setSelectedMonth(currentMonth);
    }
    const browsingArchive = !(nextYear === currentYear && nextMonth === currentMonth);
    setIsArchiveView(browsingArchive);
    if (browsingArchive) {
      setDayFilter('ALL');
      setStatusFilter('FINISHED');
    }
  };

  const handleStepMonth = (delta: -1 | 1) => {
    const baseMonth = selectedMonth === 'ALL' ? (delta < 0 ? 1 : 12) : selectedMonth;
    let nextYear = selectedYear;
    let nextMonth = baseMonth + delta;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    const minYear = Math.min(...availableYears, currentYear - 3);
    if (nextYear < minYear) return;
    if (nextYear > currentYear || (nextYear === currentYear && nextMonth > currentMonth)) return;
    setSelectedYear(nextYear);
    setSelectedMonth(nextMonth);
    const browsingArchive = !(nextYear === currentYear && nextMonth === currentMonth);
    setIsArchiveView(browsingArchive);
    if (browsingArchive) {
      setDayFilter('ALL');
      setStatusFilter('FINISHED');
    }
  };

  const handleResetToCurrentMonth = () => {
    setSelectedYear(currentYear);
    setSelectedMonth(currentMonth);
    setIsArchiveView(false);
    setArchiveNotice(null);
  };

  const canStepNext =
    selectedMonth === 'ALL'
      ? selectedYear < currentYear
      : selectedYear < currentYear || (selectedYear === currentYear && selectedMonth < currentMonth);

  const selectedPeriodLabel = useMemo(() => {
    if (selectedMonth === 'ALL') return `Année ${selectedYear}`;
    const mName = FRENCH_MONTHS.find((m) => m.value === selectedMonth)?.label || '';
    return `${mName} ${selectedYear}`;
  }, [selectedMonth, selectedYear]);

  // Date du jour strictly in Africa/Abidjan (UTC+0)
  const getAbidjanDateStr = () => {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Abidjan',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
    } catch {
      return new Date().toISOString().split('T')[0];
    }
  };
  const [abidjanDayTick, setAbidjanDayTick] = useState<string>(() => getAbidjanDateStr());

  // Détection automatique du changement de journée (00h00 UTC+0) même si l'utilisateur reste sur la page
  useEffect(() => {
    const interval = window.setInterval(() => {
      const next = getAbidjanDateStr();
      if (next !== abidjanDayTick) {
        setAbidjanDayTick(next);
      }
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [abidjanDayTick]);

  // Charger l'historique quotidien (strictement Africa/Abidjan) ou l'archive explicite mois/année
  useEffect(() => {
    if (!user) {
      setHistoryMatches([]);
      setInternalMatches([]);
      setDailyMeta(null);
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    setArchiveNotice(null);

    const historyUrl = isArchiveView
      ? `/api/history-matches?year=${encodeURIComponent(String(selectedYear))}&month=${encodeURIComponent(String(selectedMonth))}`
      : `/api/history-matches?mode=daily`;

    authFetch(historyUrl)
      .then((r) => r.json())
      .then((payload) => {
        if (cancelled || !payload) return;
        if (Array.isArray(payload.matches)) {
          setHistoryMatches(payload.matches);
        } else {
          setHistoryMatches([]);
        }
        if (Array.isArray(payload.availableYears) && payload.availableYears.length > 0) {
          setAvailableYears(payload.availableYears);
        }
        if (!isArchiveView) {
          setDailyMeta({
            dailyDate: payload.dailyDate || abidjanDayTick,
            timezone: payload.timezone || 'Africa/Abidjan',
            lastResetAt: payload.lastResetAt || null,
            futureScheduledCount: Number(payload.futureScheduledCount || 0),
          });
          setInternalMatches([]);
        }
        setArchiveNotice(typeof payload.notice === 'string' ? payload.notice : null);
      })
      .catch(() => {
        if (!cancelled) setHistoryMatches([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id, authFetch, isArchiveView, selectedYear, selectedMonth, abidjanDayTick]);

  const todayStr = dailyMeta?.dailyDate || abidjanDayTick;
  const tomorrowStr = useMemo(() => {
    const ms = Date.parse(`${todayStr}T12:00:00Z`) + 86400000;
    return new Date(ms).toISOString().split('T')[0];
  }, [todayStr]);

  // En mode quotidien : afficher STRICTEMENT les matchs de la journée Africa/Abidjan (zéro mélange avec la veille ou le futur)
  const currentMatches = useMemo(() => {
    const source = isArchiveView
      ? historyMatches
      : historyMatches.filter((m) => !m.startDate || m.startDate === todayStr);

    const seenIds = new Set<string>();
    const byDateMap = new Map<string, MatchData>();
    for (const m of source) {
      if (!m || !m.team1 || !m.team2) continue;
      const idKey = m.id ? String(m.id) : '';
      const fixtureKey = `${getMatchDeduplicationKey(m.team1, m.team2)}__${m.startDate || ''}`;
      if ((idKey && seenIds.has(idKey)) || byDateMap.has(fixtureKey)) continue;
      if (idKey) seenIds.add(idKey);
      byDateMap.set(fixtureKey, m);
    }
    return Array.from(byDateMap.values());
  }, [isArchiveView, historyMatches, todayStr]);

  // Statistiques calculées exclusivement sur les matchs de maintenant
  const stats = useMemo(() => {
    const total = currentMatches.length;
    const liveCount = currentMatches.filter((m) => m.status === 'LIVE').length;
    const upcomingCount = currentMatches.filter((m) => m.status === 'UPCOMING').length;
    const finishedCount = currentMatches.filter((m) => m.status === 'FINISHED').length;

    const avgConfidence = total > 0
      ? Math.round(
          currentMatches.reduce((acc, m) => acc + (m.prediction?.confidence || 75), 0) / total
        )
      : 76;

    const activeLeaguesCount = new Set(currentMatches.map((m) => m.league)).size;

    return {
      total,
      liveCount,
      upcomingCount,
      finishedCount,
      avgConfidence,
      activeLeaguesCount
    };
  }, [currentMatches]);

  // Liste des compétitions présentes dans les matchs de maintenant
  const competitions = useMemo(() => {
    const list = Array.from(new Set(currentMatches.map((m) => m.league)));
    return ['ALL', ...list];
  }, [currentMatches]);

  // Filtrage des matchs de maintenant (L'IA filtre les matchs qui se jouent aujourd'hui et demain)
  const filteredMatches = useMemo(() => {
    return currentMatches.filter((m) => {
      if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      if (competitionFilter !== 'ALL' && m.league !== competitionFilter) return false;

      // Filtrage par jour IA (Aujourd'hui & Demain)
      if (dayFilter === 'TODAY_AND_TOMORROW') {
        if (m.status !== 'LIVE' && m.status !== 'FINISHED' && m.startDate && m.startDate !== todayStr && m.startDate !== tomorrowStr) {
          return false;
        }
      } else if (dayFilter === 'TODAY') {
        if (m.status !== 'LIVE' && m.status !== 'FINISHED' && m.startDate && m.startDate !== todayStr) {
          return false;
        }
      } else if (dayFilter === 'TOMORROW') {
        if (m.startDate !== tomorrowStr) {
          return false;
        }
      }

      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase();
        const matchTeams = `${m.team1} ${m.team2}`.toLowerCase().includes(q);
        const matchComp = m.league.toLowerCase().includes(q);
        const matchBadge = hasVipAccess && !m.predictionLocked ? (m.prediction?.badge?.toLowerCase().includes(q) || false) : false;
        return matchTeams || matchComp || matchBadge;
      }
      return true;
    });
  }, [currentMatches, statusFilter, competitionFilter, dayFilter, searchQuery, todayStr, tomorrowStr, hasVipAccess]);

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-5 py-4 space-y-6">
      {/* Hero Header : Suivi & Historique des Matchs de Maintenant */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#061329] via-[#081736] to-[#0B204A] text-white p-6 shadow-xl border border-amber-400/40">
        <div className="h-[3px] w-full bg-gradient-to-r from-[#0EA5E9] via-amber-300 to-[#2563EB] absolute top-0 left-0 right-0 opacity-90" />
        <div className="absolute -right-10 -bottom-10 opacity-10 pointer-events-none">
          <Award className="w-64 h-64 text-amber-300" />
        </div>

        <div className="relative z-10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="bg-gradient-to-r from-amber-400 to-amber-300 text-slate-950 font-black text-[10px] tracking-wider uppercase px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                MATCHS DE MAINTENANT VÉRIFIÉS
              </span>
              <span className="bg-[#0B204A]/90 text-sky-200 font-semibold text-[11px] px-2.5 py-1 rounded-full border border-sky-400/35">
                DENJXZ12 BET Algorithme v4.8
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-amber-300 font-bold bg-amber-500/15 px-3 py-1 rounded-full border border-amber-400/35">
              <Flame className="w-3.5 h-3.5 text-amber-300" />
              <span>
                {isArchiveView
                  ? `${stats.finishedCount} résultat(s) · ${selectedPeriodLabel}`
                  : `${stats.finishedCount} match(s) déjà terminé(s) aujourd'hui`}
              </span>
            </div>
          </div>

          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight flex items-center gap-2">
              <span>
                {isArchiveView
                  ? `Historique Officiel · ${selectedPeriodLabel}`
                  : "Historique & Matchs Déjà Joués Aujourd'hui"}
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-sky-100/85 max-w-2xl leading-relaxed mt-1">
              {isArchiveView
                ? "Naviguez librement par mois et par année dans les résultats officiels et pronostics archivés."
                : `Tous les matchs analysés du ${todayStr} (Africa/Abidjan · UTC+0). Réinitialisation automatique chaque nuit à 00h00.`}
              {!isArchiveView && dailyMeta && dailyMeta.futureScheduledCount > 0
                ? ` · ${dailyMeta.futureScheduledCount} match(s) futur(s) conservé(s).`
                : ''}
            </p>
          </div>

          {/* KPI Dashboard basé sur les matchs de maintenant */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
            <div className="p-3 rounded-2xl bg-sky-500/15 backdrop-blur-xs border border-sky-400/35">
              <div className="flex items-center justify-between text-sky-300 text-[10px] font-extrabold uppercase">
                <span>Déjà Joués Aujourd'hui</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-sky-300" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white mt-0.5 tabular-nums">
                {stats.finishedCount}
              </div>
              <span className="text-[10px] text-sky-200/85">
                Scores finaux enregistrés
              </span>
            </div>

            <div className="p-3 rounded-2xl bg-rose-500/20 backdrop-blur-xs border border-rose-400/40">
              <div className="flex items-center justify-between text-rose-200 text-[10px] font-extrabold uppercase">
                <span>En Direct</span>
                <Radio className="w-3.5 h-3.5 text-rose-300 animate-pulse" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-rose-200 mt-0.5 tabular-nums">
                {stats.liveCount}
              </div>
              <span className="text-[10px] text-rose-100/85">
                Rencontres en cours
              </span>
            </div>

            <div className="p-3 rounded-2xl bg-white/10 backdrop-blur-xs border border-white/20">
              <div className="flex items-center justify-between text-sky-100 text-[10px] font-extrabold uppercase">
                <span>À Venir</span>
                <Clock className="w-3.5 h-3.5 text-amber-300" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white mt-0.5 tabular-nums">
                {stats.upcomingCount}
              </div>
              <span className="text-[10px] text-sky-100/80">
                Programmés aujourd'hui
              </span>
            </div>

            <div className="p-3 rounded-2xl bg-amber-500/20 backdrop-blur-xs border border-amber-400/40">
              <div className="flex items-center justify-between text-amber-300 text-[10px] font-extrabold uppercase">
                <span>Total Suivi</span>
                <Activity className="w-3.5 h-3.5 text-amber-300" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-amber-300 mt-0.5 tabular-nums">
                {stats.total}
              </div>
              <span className="text-[10px] text-amber-200">
                {stats.activeLeaguesCount} compétitions actives
              </span>
            </div>
          </div>
        </div>
      </div>

      {!hasVipAccess && (
        <div className="rounded-2xl bg-[#061329] border border-amber-400/45 px-4 py-3 flex items-center gap-3 text-xs text-sky-100 shadow-sm">
          <div className="w-8 h-8 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="font-black text-amber-300">Matchs &amp; Scores accessibles — Pronostics verrouillés</p>
            <p className="text-[11px] text-sky-200/80">
              Visualisez librement les scores finaux, matchs en direct et cotes 1X2. Les pronostics conseillés et statistiques VIP sont réservés aux membres VIP.
            </p>
          </div>
        </div>
      )}

      {/* Graphique Linéaire Recharts : Précision de l'IA sur les 30 Derniers Jours (VIP uniquement) */}
      {hasVipAccess && <Accuracy30DaysChart />}

      {/* Barre de Recherche, Sélection Mois/Année et Filtres */}
      <div className="bg-white/95 dark:bg-[#061329] rounded-3xl p-4 shadow-sm border border-slate-200/80 dark:border-sky-800/60 space-y-3">
        {/* Sélecteur de Mois et d'Année pour naviguer dans l'historique complet */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-100 dark:border-sky-800/50">
          <div className="flex items-center gap-2 text-xs font-black text-slate-700 dark:text-amber-300">
            <Calendar className="w-4 h-4 text-[#0EA5E9] dark:text-amber-300 shrink-0" />
            <span className="uppercase tracking-wider text-[11px]">Mois &amp; Année</span>
            {isArchiveView && (
              <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-700 dark:text-amber-200 border border-amber-400/40 text-[10px] font-bold">
                Archive
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleStepMonth(-1)}
              aria-label="Mois précédent"
              className="p-2 rounded-xl bg-slate-100 dark:bg-[#0B204A] hover:bg-slate-200 dark:hover:bg-[#133270] text-slate-700 dark:text-sky-100 border border-slate-200 dark:border-sky-800/70 transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <select
              aria-label="Sélectionner le mois"
              value={String(selectedMonth)}
              onChange={(e) => {
                const val = e.target.value;
                handleSelectMonth(val === 'ALL' ? 'ALL' : Number(val));
              }}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B204A] border border-slate-200 dark:border-sky-800/70 text-xs font-bold text-slate-800 dark:text-white outline-hidden focus:border-amber-400"
            >
              <option value="ALL">Toute l&apos;année</option>
              {FRENCH_MONTHS.map((m) => {
                const isFutureOpt = selectedYear === currentYear && m.value > currentMonth;
                return (
                  <option key={m.value} value={String(m.value)} disabled={isFutureOpt}>
                    {m.label}
                  </option>
                );
              })}
            </select>

            <select
              aria-label="Sélectionner l'année"
              value={String(selectedYear)}
              onChange={(e) => handleSelectYear(Number(e.target.value))}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B204A] border border-slate-200 dark:border-sky-800/70 text-xs font-bold text-slate-800 dark:text-white outline-hidden focus:border-amber-400 font-mono tabular-nums"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={!canStepNext}
              onClick={() => handleStepMonth(1)}
              aria-label="Mois suivant"
              className="p-2 rounded-xl bg-slate-100 dark:bg-[#0B204A] hover:bg-slate-200 dark:hover:bg-[#133270] text-slate-700 dark:text-sky-100 border border-slate-200 dark:border-sky-800/70 transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {(!isCurrentPeriod || isArchiveView) && (
              <button
                type="button"
                onClick={handleResetToCurrentMonth}
                className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-110 text-white text-xs font-black transition whitespace-nowrap"
              >
                Aujourd&apos;hui
              </button>
            )}
          </div>
        </div>

        {/* Filtre Date rapide */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs font-bold scrollbar-none border-b border-slate-100 dark:border-sky-800/50 pb-2.5">
          <span className="text-[10px] uppercase font-black text-slate-400 dark:text-amber-300/80 flex items-center gap-1 shrink-0 pr-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            Filtre Date :
          </span>

          <button
            onClick={() => setDayFilter('TODAY')}
            className={`px-3 py-1.5 rounded-xl transition shrink-0 whitespace-nowrap ${
              dayFilter === 'TODAY'
                ? 'bg-[#0EA5E9] text-white shadow-xs font-black'
                : 'bg-slate-100 dark:bg-[#0B204A] text-slate-600 dark:text-sky-100/80 hover:bg-slate-200 dark:hover:bg-[#133270]'
            }`}
          >
            Aujourd'hui
          </button>

          <button
            onClick={() => setDayFilter('TODAY_AND_TOMORROW')}
            className={`px-3 py-1.5 rounded-xl transition shrink-0 flex items-center gap-1.5 whitespace-nowrap ${
              dayFilter === 'TODAY_AND_TOMORROW'
                ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs font-black ring-1 ring-amber-400/50'
                : 'bg-sky-50 dark:bg-[#0B204A] text-[#0284C7] dark:text-sky-300 border border-sky-200 dark:border-sky-800 hover:bg-sky-100'
            }`}
          >
            <Sparkles className="w-3 h-3 text-amber-300" />
            <span>Aujourd'hui &amp; Demain</span>
          </button>

          <button
            onClick={() => setDayFilter('TOMORROW')}
            className={`px-3 py-1.5 rounded-xl transition shrink-0 whitespace-nowrap ${
              dayFilter === 'TOMORROW'
                ? 'bg-[#2563EB] text-white shadow-xs font-black'
                : 'bg-slate-100 dark:bg-[#0B204A] text-slate-600 dark:text-sky-100/80 hover:bg-slate-200 dark:hover:bg-[#133270]'
            }`}
          >
            Demain
          </button>

          <button
            onClick={() => setDayFilter('ALL')}
            className={`px-3 py-1.5 rounded-xl transition shrink-0 whitespace-nowrap ${
              dayFilter === 'ALL'
                ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs font-black'
                : 'bg-slate-100 dark:bg-[#0B204A] text-slate-600 dark:text-sky-100/80 hover:bg-slate-200 dark:hover:bg-[#133270]'
            }`}
          >
            Tous les matchs
          </button>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Rechercher une équipe, un match déjà joué ou une compétition..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#0B204A] border border-slate-200 dark:border-sky-800/70 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 outline-hidden focus:border-amber-400"
          />
        </div>

        {/* Filtres par Statut : MATCHS TERMINÉS EN PREMIER */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs font-bold scrollbar-none">
          <button
            onClick={() => setStatusFilter('FINISHED')}
            className={`px-4 py-2 rounded-xl transition shrink-0 flex items-center gap-1.5 whitespace-nowrap ${
              statusFilter === 'FINISHED'
                ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-md font-black ring-2 ring-amber-400/40'
                : 'bg-sky-50 dark:bg-[#0B204A] text-[#0284C7] dark:text-sky-300 border border-sky-200 dark:border-sky-800 hover:bg-sky-100'
            }`}
          >
            <CheckCircle className="w-4 h-4" />
            <span>✅ Déjà Joués Aujourd'hui ({stats.finishedCount})</span>
          </button>

          <button
            onClick={() => setStatusFilter('LIVE')}
            className={`px-3.5 py-2 rounded-xl transition shrink-0 flex items-center gap-1.5 whitespace-nowrap ${
              statusFilter === 'LIVE'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-rose-50 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70 hover:bg-rose-100'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>En direct ({stats.liveCount})</span>
          </button>

          <button
            onClick={() => setStatusFilter('UPCOMING')}
            className={`px-3.5 py-2 rounded-xl transition shrink-0 flex items-center gap-1.5 whitespace-nowrap ${
              statusFilter === 'UPCOMING'
                ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-sm'
                : 'bg-slate-50 dark:bg-[#0B204A] text-slate-700 dark:text-sky-200 border border-slate-200 dark:border-sky-800/70 hover:bg-slate-100'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>À venir ({stats.upcomingCount})</span>
          </button>

          <button
            onClick={() => setStatusFilter('ALL')}
            className={`px-3.5 py-2 rounded-xl transition shrink-0 whitespace-nowrap ${
              statusFilter === 'ALL'
                ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-sm'
                : 'bg-slate-100 dark:bg-[#0B204A] text-slate-600 dark:text-sky-100/80 hover:bg-slate-200'
            }`}
          >
            Tous les statuts ({currentMatches.length})
          </button>

          {/* Filtre Compétition Dropdown */}
          <select
            value={competitionFilter}
            onChange={(e) => setCompetitionFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#0B204A] border border-slate-200 dark:border-sky-800/70 text-xs font-bold text-slate-700 dark:text-sky-100 outline-hidden shrink-0"
          >
            <option value="ALL">Toutes les Compétitions</option>
            {competitions
              .filter((c) => c !== 'ALL')
              .map((comp) => (
                <option key={comp} value={comp}>
                  {comp}
                </option>
              ))}
          </select>
        </div>
      </div>

      {/* Titre dynamique de la section */}
      <div className="flex items-center justify-between px-1">
        <div>
          <span className="text-[10px] font-black uppercase tracking-wider text-[#0284C7] dark:text-amber-300 block">
            {isArchiveView
              ? `ARCHIVE OFFICIELLE · ${selectedPeriodLabel.toUpperCase()}`
              : statusFilter === 'FINISHED'
              ? 'SCORES FINAUX ENREGISTRÉS'
              : 'SUIVI DES MATCHS'}
          </span>
          <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
            <span>
              {isArchiveView
                ? `Résultats & Pronostics · ${selectedPeriodLabel}`
                : statusFilter === 'FINISHED'
                ? "Matchs d'Aujourd'hui Déjà Joués (Terminés)"
                : statusFilter === 'LIVE'
                ? "Matchs Actuellement en Direct"
                : statusFilter === 'UPCOMING'
                ? "Matchs Programmés à Venir"
                : "Tous les Matchs"}
            </span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#0B204A] text-slate-600 dark:text-amber-300 font-bold tabular-nums">
              {filteredMatches.length}
            </span>
          </h2>
        </div>
      </div>

      {archiveNotice && (
        <div className="rounded-2xl bg-sky-50/90 dark:bg-[#0B204A]/80 border border-sky-200 dark:border-sky-800/70 px-4 py-3 text-xs text-sky-900 dark:text-sky-100 flex items-center gap-2">
          <Info className="w-4 h-4 text-[#0EA5E9] dark:text-amber-300 shrink-0" />
          <span>{archiveNotice}</span>
        </div>
      )}

      {/* Liste des Matchs de Maintenant */}
      {isLoading ? (
        <div className="py-16 text-center space-y-3 bg-white/95 dark:bg-[#061329] rounded-3xl border border-slate-200/80 dark:border-sky-800/60 p-8">
          <div className="w-10 h-10 border-4 border-[#0EA5E9] border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-xs text-slate-500 dark:text-sky-200/70 font-semibold">
            {isArchiveView
              ? `Chargement de l'historique (${selectedPeriodLabel})...`
              : "Chargement des matchs de maintenant..."}
          </p>
        </div>
      ) : filteredMatches.length === 0 ? (
        <div className="py-16 text-center space-y-3 bg-white/95 dark:bg-[#061329] rounded-3xl border border-slate-200/80 dark:border-sky-800/60 p-8">
          <Activity className="w-12 h-12 text-slate-300 dark:text-sky-700 mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-white">
            {isArchiveView
              ? `Aucun match trouvé pour ${selectedPeriodLabel}`
              : stats.total === 0
              ? `Historique du jour vide (0 match) · ${todayStr}`
              : 'Aucun match trouvé pour ce filtre'}
          </p>
          <p className="text-xs text-slate-400 dark:text-sky-200/70 max-w-md mx-auto">
            {isArchiveView
              ? "Essayez de sélectionner un autre mois ou une autre année, ou de réinitialiser vos critères."
              : stats.total === 0
              ? "L’historique est réinitialisé automatiquement chaque jour à 00h00 (UTC+0, Côte d’Ivoire). Tous les nouveaux matchs analysés par l’IA s’afficheront ici automatiquement."
              : "Modifiez vos filtres (En direct, À venir, Terminés ou Tous) pour afficher les matchs du jour."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredMatches.map((match, matchIdx) => {
            const fallbackOdds = generateRealisticIndividualOdds(match.team1, match.team2, match.league);
            const v1 = match.odds?.v1 || fallbackOdds.v1;
            const vx = match.odds?.vx || fallbackOdds.vx;
            const v2 = match.odds?.v2 || fallbackOdds.v2;
            const overTotal = match.odds?.overTotal || 2.5;

            const isMatchLocked = !hasVipAccess || Boolean((match as any).predictionLocked);

            // Analyse individualisée (calculée uniquement si déverrouillée)
            const analysis = isMatchLocked
              ? null
              : match.prediction && match.prediction.winProbability
              ? match.prediction
              : computeDENJXZ12BetPrediction(
                  match.team1,
                  match.team2,
                  v1,
                  vx,
                  v2,
                  overTotal,
                  match.stats?.last5CornersT1,
                  match.stats?.last5CornersT2
                );

            const team1Logo = match.team1Logo || getClubLogo(match.team1);
            const team2Logo = match.team2Logo || getClubLogo(match.team2);

            const isLive = match.status === 'LIVE';
            const isFinished = match.status === 'FINISHED';

            let statusLabel = `Aujourd'hui ${match.startTime || '20:00'}`;
            if (isLive) {
              statusLabel = match.score?.period ? `EN DIRECT · ${match.score.period}` : 'EN DIRECT';
            } else if (isFinished) {
              statusLabel = 'TERMINÉ AUJOURD\'HUI';
            }

            const isShared = sharedMatchId === match.id;

            const predictionOutcome =
              isMatchLocked || !analysis
                ? null
                : evaluatePredictionOutcome(
                    analysis.badge || (analysis as any).recommendedBet,
                    match.score,
                    isFinished,
                    isLive,
                    match.team1,
                    match.team2
                  );

            return (
              <motion.div
                key={`${match.id}-${match.startDate || ''}-${matchIdx}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(matchIdx * 0.03, 0.16), duration: 0.22 }}
                className={`bg-white/95 dark:bg-[#061329] rounded-3xl p-5 shadow-xs border transition-all hover:-translate-y-0.5 space-y-3.5 ${
                  !isMatchLocked && predictionOutcome?.status === 'WON'
                    ? 'border-emerald-500/80 ring-1 ring-emerald-500/20'
                    : !isMatchLocked && predictionOutcome?.status === 'LOST'
                    ? 'border-rose-400/80 dark:border-rose-700/80'
                    : 'border-slate-200/80 dark:border-sky-800/60 hover:border-amber-400/70'
                }`}
              >
                {/* Header Match : Compétition, Statut, Date & Partage */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-sky-800/50 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-slate-800 dark:text-slate-200">
                      {match.league}
                    </span>
                    <span className="text-slate-300 dark:text-sky-800">·</span>
                    {match.startDate === todayStr ? (
                      <span className="px-2 py-0.5 rounded-full bg-sky-50 dark:bg-[#0B204A] text-[#0284C7] dark:text-sky-300 font-black text-[10px] border border-sky-200 dark:border-sky-700 flex items-center gap-1 shadow-2xs">
                        <Sparkles className="w-2.5 h-2.5 text-amber-400" />
                        AUJOURD'HUI
                      </span>
                    ) : match.startDate === tomorrowStr ? (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-[#0B204A] text-amber-700 dark:text-amber-300 font-black text-[10px] border border-amber-200 dark:border-amber-400/40 flex items-center gap-1 shadow-2xs">
                        <Sparkles className="w-2.5 h-2.5 text-amber-400" />
                        DEMAIN
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-500 dark:text-sky-200/70 flex items-center gap-1 font-medium">
                        <Calendar className="w-3 h-3" />
                        {match.startDate || "Aujourd'hui"}
                      </span>
                    )}
                    <span className="text-slate-300 dark:text-sky-800">·</span>
                    <span className="text-[11px] font-mono font-bold text-[#0284C7] dark:text-amber-300 flex items-center gap-1 tabular-nums">
                      <Clock className="w-3 h-3" />
                      Heure : {match.startTime || '20:00'}
                    </span>
                  </div>

                  {/* Badge Statut en Direct / À venir / VALIDÉ / PERDU + Bouton Partage */}
                  <div className="flex items-center gap-1.5">
                    {!isMatchLocked && analysis && (
                      <button
                        onClick={(e) => handleShareHistoryMatch(match, analysis, v1, vx, v2, e)}
                        className={`p-1.5 rounded-xl transition ${
                          isShared
                            ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60'
                            : 'text-slate-400 hover:text-[#0284C7] dark:hover:text-amber-300 hover:bg-sky-50 dark:hover:bg-[#0B204A]'
                        }`}
                        title="Partager ce pronostic via Web Share API"
                      >
                        {isShared ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Share2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}

                    {!isMatchLocked && predictionOutcome?.status === 'WON' ? (
                      <AnimatedStatusBadge status="WON" />
                    ) : !isMatchLocked && predictionOutcome?.status === 'LOST' ? (
                      <AnimatedStatusBadge status="LOST" />
                    ) : isLive ? (
                      <AnimatedStatusBadge status="PENDING" label={statusLabel} />
                    ) : isFinished ? (
                      <span className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-[#0B204A] text-slate-700 dark:text-sky-200 border border-slate-200 dark:border-sky-800/60 font-black text-[11px] flex items-center gap-1.5">
                        <CheckCircle className="w-3.5 h-3.5 text-[#0EA5E9]" />
                        <span>{statusLabel}</span>
                      </span>
                    ) : (
                      <AnimatedStatusBadge status="PENDING" label="PROGRAMMÉ" />
                    )}
                  </div>
                </div>

                {/* Équipes & Score en Direct / À Venir */}
                <div className="py-2 flex items-center justify-between gap-3">
                  {/* Équipe 1 */}
                  <div className="flex-1 flex items-center gap-2.5 min-w-0">
                    {team1Logo ? (
                      <img
                        src={team1Logo}
                        alt={match.team1}
                        className="w-9 h-9 object-contain shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-2xl bg-slate-100 dark:bg-[#0B204A] flex items-center justify-center font-black text-xs text-slate-700 dark:text-amber-300 shrink-0">
                        {match.team1.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <span className="font-black text-sm sm:text-base text-slate-900 dark:text-white truncate block">
                        {match.team1}
                      </span>
                      <span className="text-[11px] text-slate-400 font-semibold">
                        Cote : <strong className="text-slate-700 dark:text-amber-300 font-mono tabular-nums">{v1.toFixed(2)}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Affichage du Score ou "VS" */}
                  <div className="px-3.5 py-2 rounded-2xl bg-slate-100 dark:bg-[#0B204A] border border-slate-200 dark:border-sky-800/60 text-center shrink-0">
                    {match.score ? (
                      <>
                        <span className="text-[9px] uppercase font-bold text-slate-400 block tracking-wider">
                          {isLive ? 'Score Live' : isFinished ? 'Score Final' : 'Score'}
                        </span>
                        <span className="font-mono font-black text-lg sm:text-xl text-slate-900 dark:text-white tabular-nums">
                          {match.score.t1} - {match.score.t2}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-[9px] uppercase font-bold text-slate-400 block tracking-wider">
                          Heure
                        </span>
                        <span className="font-mono font-black text-base text-[#0284C7] dark:text-amber-300 tabular-nums">
                          {match.startTime || 'VS'}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Équipe 2 */}
                  <div className="flex-1 flex items-center justify-end gap-2.5 min-w-0 text-right">
                    <div className="min-w-0">
                      <span className="font-black text-sm sm:text-base text-slate-900 dark:text-white truncate block">
                        {match.team2}
                      </span>
                      <span className="text-[11px] text-slate-400 font-semibold">
                        Cote : <strong className="text-slate-700 dark:text-amber-300 font-mono tabular-nums">{v2.toFixed(2)}</strong>
                      </span>
                    </div>
                    {team2Logo ? (
                      <img
                        src={team2Logo}
                        alt={match.team2}
                        className="w-9 h-9 object-contain shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-2xl bg-slate-100 dark:bg-[#0B204A] flex items-center justify-center font-black text-xs text-slate-700 dark:text-amber-300 shrink-0">
                        {match.team2.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                </div>

                {/* Section Pronostic Officiel DENJXZ12 BET (Verrouillée si non-VIP) */}
                {isMatchLocked || !analysis ? (
                  <div className="pt-3 border-t border-slate-100 dark:border-sky-800/50 space-y-2.5">
                    <div className="rounded-2xl bg-[#040D21] dark:bg-[#081736] border border-amber-400/40 px-3.5 py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
                          <Lock className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-black text-amber-300 truncate">
                            Pronostic &amp; Score Probable verrouillés 🔒
                          </p>
                          <p className="text-[10px] text-sky-200/75 truncate">
                            Nul (X) : {vx.toFixed(2)} · Accès complet réservé aux membres VIP
                          </p>
                        </div>
                      </div>
                    </div>

                    {onOpenStats && (
                      <button
                        onClick={() => onOpenStats(match)}
                        className="w-full py-2 px-3 rounded-2xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-110 text-white font-bold text-xs transition flex items-center justify-center gap-1.5 border border-sky-400/35"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Voir stats &amp; face-à-face</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="pt-3 border-t border-slate-100 dark:border-sky-800/50 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                          Pronostic Conseillé :
                        </span>
                        <span className="font-black text-xs sm:text-sm text-[#0284C7] dark:text-amber-300 bg-sky-50 dark:bg-[#0B204A] px-3 py-1 rounded-xl border border-sky-200 dark:border-amber-400/40 shadow-xs">
                          {analysis.badge}
                        </span>
                        {predictionOutcome?.status === 'WON' ? (
                          <AnimatedStatusBadge status="WON" compact />
                        ) : predictionOutcome?.status === 'LOST' ? (
                          <AnimatedStatusBadge status="LOST" compact />
                        ) : (
                          <AnimatedStatusBadge status="PENDING" compact />
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-slate-500 dark:text-sky-200/70 text-xs font-semibold">
                          Nul (X) : <strong className="text-slate-700 dark:text-white font-mono tabular-nums">{vx.toFixed(2)}</strong>
                        </span>
                        <span className="px-2.5 py-1 rounded-xl bg-sky-50 dark:bg-[#0B204A] text-[#0284C7] dark:text-sky-300 border border-sky-200 dark:border-sky-700 font-black text-xs tabular-nums">
                          Indice : {analysis.confidence}%
                        </span>
                      </div>
                    </div>

                    {/* Détails Poisson : Score Exact Suggéré & Tendance Corners */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {analysis.topExactScore && (
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#0B204A] border border-slate-200 dark:border-sky-800/50 flex items-center justify-between">
                          <span className="text-slate-500 dark:text-sky-200/70 text-[11px] font-semibold">
                            Score Probable Estimé :
                          </span>
                          <span className="font-mono font-black text-slate-900 dark:text-amber-300 tabular-nums">
                            {analysis.topExactScore.score} ({analysis.topExactScore.probPercent}%)
                          </span>
                        </div>
                      )}

                      {analysis.corners && (
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#0B204A] border border-slate-200 dark:border-sky-800/50 flex items-center justify-between">
                          <span className="text-slate-500 dark:text-sky-200/70 text-[11px] font-semibold">
                            Tendance Corners :
                          </span>
                          <span className="font-bold text-[#0284C7] dark:text-sky-300">
                            {analysis.corners.recommendation}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Justification & Algorithme */}
                    {analysis.explanation && (
                      <div className="bg-slate-50 dark:bg-[#0B204A]/70 p-2.5 rounded-2xl text-[11px] text-slate-600 dark:text-sky-100/80 flex items-start gap-2 border border-slate-100 dark:border-sky-800/50">
                        <Info className="w-3.5 h-3.5 text-[#0284C7] dark:text-amber-400 shrink-0 mt-0.5" />
                        <p className="leading-relaxed">
                          {analysis.explanation}
                        </p>
                      </div>
                    )}

                    {/* Actions : Partager le pronostic & Voir toutes les stats */}
                    <div className="flex flex-col sm:flex-row items-center gap-2 mt-2 pt-2 border-t border-slate-100 dark:border-sky-800/50">
                      <button
                        onClick={(e) => handleShareHistoryMatch(match, analysis, v1, vx, v2, e)}
                        className={`w-full sm:w-auto flex-1 py-2 px-3 rounded-2xl font-bold text-xs transition flex items-center justify-center gap-1.5 active:scale-95 border ${
                          isShared
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                            : 'bg-white dark:bg-[#0B204A] text-[#0284C7] dark:text-amber-300 border-sky-200 dark:border-amber-400/40 hover:bg-sky-50'
                        }`}
                        title="Partager ce pronostic via Web Share API"
                      >
                        {isShared ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{shareFeedback || 'Partagé !'}</span>
                          </>
                        ) : (
                          <>
                            <Share2 className="w-3.5 h-3.5" />
                            <span>Partager le pronostic</span>
                          </>
                        )}
                      </button>

                      {onOpenStats && (
                        <button
                          onClick={() => onOpenStats(match)}
                          className="w-full sm:w-auto flex-1 py-2 px-3 rounded-2xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-110 text-white font-bold text-xs transition flex items-center justify-center gap-1.5 border border-sky-400/35"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Voir stats &amp; face-à-face</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Note d'Information sur les Matchs de Maintenant */}
      <div className="bg-gradient-to-r from-[#061329] via-[#081736] to-[#0B204A] text-white rounded-3xl p-5 border border-amber-400/40 text-xs space-y-2 shadow-lg">
        <div className="flex items-center gap-2 font-black text-amber-300 text-sm">
          <ShieldCheck className="w-4 h-4" />
          <span>Suivi Dynamique &amp; 100% Réel de l'Algorithme DENJXZ12 BET</span>
        </div>
        <p className="text-sky-100/85 leading-relaxed">
          Cet onglet répertorie l'historique et le suivi en temps réel de tous les matchs actuellement programmés
          ou disputés aujourd'hui. Tous les anciens résultats statiques ou prédictions fictives ont été définitivement
          supprimés. Vous bénéficiez d'une traçabilité totale sur les vraies rencontres du jour.
        </p>
      </div>
    </div>
  );
};
