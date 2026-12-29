import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  RefreshCw,
  Clock,
  ShieldAlert,
  TrendingUp,
  BarChart3,
  PlusCircle,
  History,
  XCircle,
  ChevronDown,
  ChevronUp,
  Trash2,
  Search,
  Save,
  ArrowLeftRight,
  SlidersHorizontal,
  Info,
  Gamepad2,
  Tv,
  Target,
  Radio,
  Lock,
} from 'lucide-react';
import {
  SegaHistoryEntry,
  SegaMatch,
  SegaMatchStatus,
  SegaTeamHistoricalStats,
} from '../types';
import {
  SEGA_NATION_PROFILES,
  analyzeSegaMatch,
  buildSegaHistoryEntry,
  evaluateExactScoreOutcome,
  evaluateSegaMarketSelection,
  getSegaCountryFlag,
  getSegaTeamHistoricalStats,
} from '../utils/segaFootball';
import { useAuth, checkSubscriptionAccess } from '../context/AuthContext';
import { safeReadJson } from '../utils/resilientFetch';
import { SegaLiveMatchModal } from './SegaLiveMatchModal';
import {
  AnimatedConfirmIcon,
  SegaSuccessBox,
  SegaValidatedBadge,
} from './SegaSuccessMotion';
import { SegaProbabilityBarChart } from './SegaProbabilityBarChart';
import { SegaMatchAnalysisPage } from './SegaMatchAnalysisPage';
import {
  BetSlipReceiptModal,
  BetSlipReceiptData,
  buildReceiptFromSegaMatch
} from './BetSlipReceiptModal';
import { AnimatedStatusBadge } from './AnimatedStatusBadge';

type SegaSubTab = 'matches' | 'teams' | 'manual' | 'history';
type SegaStatusFilter = 'ALL' | 'LIVE' | 'UPCOMING' | 'MANUAL' | 'FINISHED';
type TeamSortKey = 'attack' | 'defense' | 'winRate' | 'avgGoalsFor' | 'firstHalfGoalRate';

interface TeamFlagBadgeProps {
  name: string;
  flag: string;
  imgUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}

const TeamFlagBadge: React.FC<TeamFlagBadgeProps> = ({ name, flag, imgUrl, size = 'md' }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const dim =
    size === 'lg'
      ? 'w-11 h-11 text-2xl'
      : size === 'sm'
      ? 'w-7 h-7 text-base'
      : 'w-9 h-9 text-xl';

  if (imgUrl && !imgFailed) {
    return (
      <div
        className={`${dim} rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 flex items-center justify-center overflow-hidden shrink-0`}
      >
        <img
          src={imgUrl}
          alt={`Drapeau ${name}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-7 h-7 object-contain"
        />
      </div>
    );
  }

  return (
    <div
      aria-label={`Drapeau ${name}`}
      className={`${dim} rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 flex items-center justify-center shrink-0 select-none`}
    >
      <span>{flag}</span>
    </div>
  );
};

export const SegaTab: React.FC<{ onOpenFortune?: () => void }> = ({ onOpenFortune }) => {
  const { user, isAdmin, authFetch } = useAuth();
  const hasVipAccess = isAdmin || checkSubscriptionAccess(user);

  const [subTab, setSubTab] = useState<SegaSubTab>('matches');
  const [matches, setMatches] = useState<SegaMatch[]>([]);
  const [history, setHistory] = useState<SegaHistoryEntry[]>([]);
  const [apiAvailable, setApiAvailable] = useState<boolean>(false);
  const [sourceName, setSourceName] = useState<string>('Chargement du flux SEGA Football...');
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [feedError, setFeedError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Filtres Matchs & Lecteur Direct in-app
  const [statusFilter, setStatusFilter] = useState<SegaStatusFilter>('ALL');
  const [matchSearch, setMatchSearch] = useState<string>('');
  const [expandedMatchIds, setExpandedMatchIds] = useState<Record<string, boolean>>({});
  const [savedMatchIds, setSavedMatchIds] = useState<Record<string, boolean>>({});
  const [selectedAnalysisMatchId, setSelectedAnalysisMatchId] = useState<string | null>(null);
  const [activeLiveMatch, setActiveLiveMatch] = useState<SegaMatch | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<BetSlipReceiptData | null>(null);

  // Édition rapide d'un match manuel
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [editScoreT1, setEditScoreT1] = useState<string>('0');
  const [editScoreT2, setEditScoreT2] = useState<string>('0');
  const [editHt1, setEditHt1] = useState<string>('');
  const [editHt2, setEditHt2] = useState<string>('');
  const [editStatus, setEditStatus] = useState<SegaMatchStatus>('LIVE');
  const [editPeriod, setEditPeriod] = useState<string>('2ème mi-temps');
  const [editClock, setEditClock] = useState<string>('');
  const [isSavingEdit, setIsSavingEdit] = useState<boolean>(false);

  // Tableau de bord Équipes & Comparateur Historique
  const [teamSearch, setTeamSearch] = useState<string>('');
  const [teamSort, setTeamSort] = useState<TeamSortKey>('attack');
  const [compTeam1, setCompTeam1] = useState<string>('France');
  const [compTeam2, setCompTeam2] = useState<string>('Brésil');
  const [compV1, setCompV1] = useState<string>('');
  const [compVx, setCompVx] = useState<string>('');
  const [compV2, setCompV2] = useState<string>('');
  const [compSavedMsg, setCompSavedMsg] = useState<string | null>(null);

  // Saisie manuelle de match
  const [manualTeam1, setManualTeam1] = useState<string>('France');
  const [manualTeam2, setManualTeam2] = useState<string>('Argentine');
  const [manualLeague, setManualLeague] = useState<string>('SEGA Soccer League');
  const [manualStatus, setManualStatus] = useState<SegaMatchStatus>('UPCOMING');
  const [manualClock, setManualClock] = useState<string>('');
  const [manualPeriod, setManualPeriod] = useState<string>('Avant-match');
  const [manualScoreT1, setManualScoreT1] = useState<string>('');
  const [manualScoreT2, setManualScoreT2] = useState<string>('');
  const [manualHt1, setManualHt1] = useState<string>('');
  const [manualHt2, setManualHt2] = useState<string>('');
  const [manualV1, setManualV1] = useState<string>('');
  const [manualVx, setManualVx] = useState<string>('');
  const [manualV2, setManualV2] = useState<string>('');
  const [manualTotalLine, setManualTotalLine] = useState<string>('2.5');
  const [manualTotalOver, setManualTotalOver] = useState<string>('');
  const [manualTotalUnder, setManualTotalUnder] = useState<string>('');
  const [manualAutoSaveHistory, setManualAutoSaveHistory] = useState<boolean>(true);
  const [manualSubmitting, setManualSubmitting] = useState<boolean>(false);
  const [manualFeedback, setManualFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Filtre Historique
  const [historyFilter, setHistoryFilter] = useState<'ALL' | 'WON' | 'LOST' | 'PENDING'>('ALL');

  const fetchSegaFeed = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) setIsRefreshing(true);
      try {
        const url = forceRefresh ? '/api/sega-matches?refresh=1' : '/api/sega-matches';
        const res = await authFetch(url);
        const data = await safeReadJson<any>(res);
        if (data?.success) {
          setMatches(Array.isArray(data.matches) ? data.matches : []);
          setHistory(Array.isArray(data.history) ? data.history : []);
          setApiAvailable(Boolean(data.apiAvailable));
          setSourceName(data.sourceName || 'SEGA Soccer League');
          setLastUpdated(data.lastUpdated || new Date().toLocaleTimeString('fr-FR'));
          setFeedError(data.error || null);
        } else {
          setFeedError(data?.error || 'Impossible de charger les données SEGA Football.');
        }
      } catch {
        setFeedError('Connexion au serveur SEGA Football interrompue.');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [authFetch]
  );

  const hasLiveMatches = useMemo(() => matches.some((m) => m.status === 'LIVE'), [matches]);

  useEffect(() => {
    fetchSegaFeed(false);
  }, [fetchSegaFeed]);

  useEffect(() => {
    const intervalMs = hasLiveMatches ? 5000 : 15000;
    const timer = setInterval(() => {
      fetchSegaFeed(false);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [fetchSegaFeed, hasLiveMatches]);

  const toggleExpandMatch = (id: string) => {
    setExpandedMatchIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSaveMatchToHistory = async (match: SegaMatch) => {
    try {
      const entry = buildSegaHistoryEntry(match);
      const res = await authFetch('/api/sega-history', {
        method: 'POST',
        body: JSON.stringify({ entry }),
      });
      const data = await safeReadJson<any>(res);
      if (data?.success && Array.isArray(data.history)) {
        setHistory(data.history);
        setSavedMatchIds((prev) => ({ ...prev, [match.id]: true }));
      }
    } catch {
      // ignore transient error
    }
  };

  const startEditingManualMatch = (m: SegaMatch) => {
    setEditingMatchId(m.id);
    setEditStatus(m.status);
    setEditScoreT1(String(m.score?.t1 ?? 0));
    setEditScoreT2(String(m.score?.t2 ?? 0));
    setEditHt1(typeof m.score?.ht1 === 'number' ? String(m.score.ht1) : '');
    setEditHt2(typeof m.score?.ht2 === 'number' ? String(m.score.ht2) : '');
    setEditPeriod(m.periodLabel || '2ème mi-temps');
    setEditClock(m.clockLabel || '');
  };

  const handleSaveManualEdit = async (id: string) => {
    setIsSavingEdit(true);
    try {
      const res = await authFetch(`/api/sega-matches/manual/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: editStatus,
          scoreT1: Number(editScoreT1 || 0),
          scoreT2: Number(editScoreT2 || 0),
          ht1: editHt1 !== '' ? Number(editHt1) : undefined,
          ht2: editHt2 !== '' ? Number(editHt2) : undefined,
          periodLabel: editPeriod,
          clockLabel: editClock,
        }),
      });
      const data = await safeReadJson<any>(res);
      if (data?.success) {
        setEditingMatchId(null);
        await fetchSegaFeed(false);
      }
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDeleteManualMatch = async (id: string) => {
    try {
      const res = await authFetch(`/api/sega-matches/manual/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await safeReadJson<any>(res);
      if (data?.success) {
        setMatches((prev) => prev.filter((m) => m.id !== id));
      }
    } catch {
      // ignore
    }
  };

  const handleSubmitManualMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTeam1.trim() || !manualTeam2.trim()) {
      setManualFeedback({ type: 'err', text: 'Veuillez renseigner les deux équipes.' });
      return;
    }
    setManualSubmitting(true);
    setManualFeedback(null);
    try {
      const res = await authFetch('/api/sega-matches/manual', {
        method: 'POST',
        body: JSON.stringify({
          team1: manualTeam1.trim(),
          team2: manualTeam2.trim(),
          leagueName: manualLeague.trim() || 'SEGA Soccer League',
          status: manualStatus,
          clockLabel: manualClock.trim() || undefined,
          periodLabel: manualPeriod.trim() || undefined,
          scoreT1: manualScoreT1 !== '' ? Number(manualScoreT1) : undefined,
          scoreT2: manualScoreT2 !== '' ? Number(manualScoreT2) : undefined,
          ht1: manualHt1 !== '' ? Number(manualHt1) : undefined,
          ht2: manualHt2 !== '' ? Number(manualHt2) : undefined,
          v1: manualV1 !== '' ? Number(manualV1) : undefined,
          vx: manualVx !== '' ? Number(manualVx) : undefined,
          v2: manualV2 !== '' ? Number(manualV2) : undefined,
          totalLine: manualTotalLine !== '' ? Number(manualTotalLine) : undefined,
          totalOver: manualTotalOver !== '' ? Number(manualTotalOver) : undefined,
          totalUnder: manualTotalUnder !== '' ? Number(manualTotalUnder) : undefined,
          saveToHistory: manualAutoSaveHistory,
        }),
      });
      const data = await safeReadJson<any>(res);
      if (data?.success && data.match) {
        setMatches((prev) => [data.match, ...prev]);
        if (Array.isArray(data.history)) {
          setHistory(data.history);
        }
        setSelectedAnalysisMatchId(data.match.id);
        setManualFeedback({
          type: 'ok',
          text: `Analyse générée pour ${data.match.team1} vs ${data.match.team2}.`,
        });
        setSubTab('matches');
      } else {
        setManualFeedback({
          type: 'err',
          text: data?.error || 'Impossible de créer ce match manuel.',
        });
      }
    } catch {
      setManualFeedback({ type: 'err', text: 'Erreur réseau lors de la création.' });
    } finally {
      setManualSubmitting(false);
    }
  };

  const handleDeleteHistoryItem = async (id: string) => {
    const previousHistory = history;
    setHistory((prev) => prev.filter((item) => item.id !== id && item.matchId !== id));
    try {
      const res = await authFetch(`/api/sega-history/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await safeReadJson<any>(res);
      if (data?.success && Array.isArray(data.history)) {
        setHistory(data.history);
      } else if (!res.ok) {
        setHistory(previousHistory);
      }
    } catch {
      setHistory(previousHistory);
    }
  };

  const enrichedMatches = useMemo(() => {
    return matches.map((m) => ({
      ...m,
      analysis: analyzeSegaMatch(m.team1, m.team2, m.odds, history),
    }));
  }, [matches, history]);

  const filteredMatches = useMemo(() => {
    return enrichedMatches.filter((m) => {
      if (statusFilter === 'LIVE' && m.status !== 'LIVE') return false;
      if (statusFilter === 'UPCOMING' && m.status !== 'UPCOMING') return false;
      if (statusFilter === 'FINISHED' && m.status !== 'FINISHED') return false;
      if (statusFilter === 'MANUAL' && m.sourceType !== 'MANUAL_ENTRY') return false;
      if (matchSearch.trim()) {
        const q = matchSearch.toLowerCase().trim();
        if (
          !m.team1.toLowerCase().includes(q) &&
          !m.team2.toLowerCase().includes(q) &&
          !m.leagueName.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [enrichedMatches, statusFilter, matchSearch]);

  const allTeamStats = useMemo<SegaTeamHistoricalStats[]>(() => {
    const namesSet = new Set<string>(SEGA_NATION_PROFILES.map((p) => p.name));
    history.forEach((h) => {
      if (h.team1) namesSet.add(h.team1);
      if (h.team2) namesSet.add(h.team2);
    });
    const list = Array.from(namesSet).map((name) => getSegaTeamHistoricalStats(name, history));
    const q = teamSearch.toLowerCase().trim();
    const filtered = q ? list.filter((t) => t.team.toLowerCase().includes(q)) : list;

    return filtered.sort((a, b) => b[teamSort] - a[teamSort]);
  }, [history, teamSearch, teamSort]);

  const comparatorAnalysis = useMemo(() => {
    const t1 = compTeam1.trim() || 'France';
    const t2 = compTeam2.trim() || 'Brésil';
    const parseOdd = (val: string) => {
      const n = Number(val);
      return Number.isFinite(n) && n > 1.02 ? n : undefined;
    };
    return analyzeSegaMatch(
      t1,
      t2,
      {
        v1: parseOdd(compV1),
        vx: parseOdd(compVx),
        v2: parseOdd(compV2),
      },
      history
    );
  }, [compTeam1, compTeam2, compV1, compVx, compV2, history]);

  const handleSaveComparatorToHistory = async () => {
    const t1 = compTeam1.trim() || 'France';
    const t2 = compTeam2.trim() || 'Brésil';
    const now = new Date();
    const syntheticMatch: SegaMatch = {
      id: `sega-comp-${Date.now()}`,
      leagueName: 'SEGA Soccer League (Simulateur Historique)',
      sourceType: 'MANUAL_ENTRY',
      sourceLabel: 'Analyse Comparative Historique',
      team1: t1,
      team2: t2,
      team1Flag: getSegaCountryFlag(t1),
      team2Flag: getSegaCountryFlag(t2),
      startTime: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      startDate: now.toISOString().split('T')[0],
      status: 'UPCOMING',
      clockLabel: 'Simulation',
      periodLabel: 'Avant-match',
      odds: {
        v1: Number(compV1) > 1.02 ? Number(compV1) : undefined,
        vx: Number(compVx) > 1.02 ? Number(compVx) : undefined,
        v2: Number(compV2) > 1.02 ? Number(compV2) : undefined,
      },
      analysis: comparatorAnalysis,
      analyzedAt: now.toISOString(),
    };
    await handleSaveMatchToHistory(syntheticMatch);
    setCompSavedMsg(`Analyse ${t1} vs ${t2} enregistrée dans l'historique.`);
    setTimeout(() => setCompSavedMsg(null), 3500);
  };

  const historyKpis = useMemo(() => {
    const total = history.length;
    const isEntryValidated = (h: SegaHistoryEntry) =>
      h.outcomeStatus === 'WON' || Boolean(h.isAnyValidated);
    const won = history.filter(isEntryValidated).length;
    const lost = history.filter((h) => !isEntryValidated(h) && h.outcomeStatus === 'LOST').length;
    const pending = history.filter((h) => !isEntryValidated(h) && h.outcomeStatus !== 'LOST').length;
    const settled = won + lost;
    const winRate = settled > 0 ? Math.round((won / settled) * 100) : 0;
    return { total, won, lost, pending, winRate };
  }, [history]);

  const filteredHistory = useMemo(() => {
    const isEntryValidated = (h: SegaHistoryEntry) =>
      h.outcomeStatus === 'WON' || Boolean(h.isAnyValidated);
    if (historyFilter === 'ALL') return history;
    if (historyFilter === 'WON') return history.filter(isEntryValidated);
    if (historyFilter === 'LOST') return history.filter((h) => !isEntryValidated(h) && h.outcomeStatus === 'LOST');
    return history.filter((h) => !isEntryValidated(h) && h.outcomeStatus !== 'LOST');
  }, [history, historyFilter]);

  const liveMatches = useMemo(
    () => enrichedMatches.filter((m) => m.status === 'LIVE'),
    [enrichedMatches]
  );
  const liveCount = liveMatches.length;

  const openMatchAnalysis = (matchId: string) => {
    setSelectedAnalysisMatchId(matchId);
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      // ignore
    }
  };

  const selectedAnalysisMatch = useMemo(
    () =>
      selectedAnalysisMatchId
        ? enrichedMatches.find((m) => m.id === selectedAnalysisMatchId) || null
        : null,
    [enrichedMatches, selectedAnalysisMatchId]
  );

  if (selectedAnalysisMatch) {
    return (
      <>
        <SegaMatchAnalysisPage
          match={selectedAnalysisMatch}
          analysis={selectedAnalysisMatch.analysis}
          isLocked={!hasVipAccess || Boolean(selectedAnalysisMatch.predictionLocked)}
          isSaved={Boolean(savedMatchIds[selectedAnalysisMatch.id])}
          onBack={() => setSelectedAnalysisMatchId(null)}
          onOpenLive={(m) => setActiveLiveMatch(m)}
          onSaveToHistory={handleSaveMatchToHistory}
          onOpenReceipt={(m, a) => setActiveReceipt(buildReceiptFromSegaMatch(m, a))}
        />
        <SegaLiveMatchModal
          match={activeLiveMatch}
          isOpen={Boolean(activeLiveMatch)}
          onClose={() => setActiveLiveMatch(null)}
          onOpenReceipt={(m) =>
            setActiveReceipt(
              buildReceiptFromSegaMatch(
                m,
                analyzeSegaMatch(m.team1, m.team2, m.odds, history)
              )
            )
          }
        />
        <BetSlipReceiptModal
          receipt={activeReceipt}
          isOpen={Boolean(activeReceipt)}
          onClose={() => setActiveReceipt(null)}
        />
      </>
    );
  }

  return (
    <div className="dz-category-shell dz-typography-scope max-w-6xl mx-auto px-3 sm:px-5 py-5 space-y-5 bg-slate-50 text-slate-900 rounded-3xl">
      <datalist id="sega-nations-datalist">
        {SEGA_NATION_PROFILES.map((n) => (
          <option key={n.name} value={n.name} />
        ))}
      </datalist>

      {/* En-tête SEGA Football (Blanc & Bleu, typographie harmonisée) */}
      <section className="dz-match-card bg-white border border-blue-100 text-slate-900 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 dz-competition text-blue-700">
              <Gamepad2 className="w-4 h-4 shrink-0" />
              <span>SEGA Soccer League</span>
              <span aria-hidden="true">·</span>
              <span className="truncate text-slate-500">{sourceName}</span>
            </div>
            <h1 className="dz-page-title">
              SEGA Football
            </h1>
            <p className="dz-body max-w-2xl">
              {apiAvailable
                ? 'Sélectionnez un match et cliquez sur ANALYSE pour ouvrir sa fiche complète.'
                : 'Mode saisie manuelle actif : consultez les rencontres ou saisissez un match SEGA.'}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {onOpenFortune && (
              <button
                type="button"
                onClick={onOpenFortune}
                className="dz-secondary-btn bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700"
              >
                <Gamepad2 className="w-4 h-4" />
                <span>DENJXGAME</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => fetchSegaFeed(true)}
              disabled={isRefreshing}
              className="dz-secondary-btn bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 dz-meta">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-[#0756C9] shrink-0" />
            <span>Les pronostics restent masqués jusqu’au clic sur ANALYSE.</span>
          </div>
          {lastUpdated && (
            <span>Mis à jour à {lastUpdated}</span>
          )}
        </div>
      </section>

      {/* Sous-navigation tactile 4 onglets */}
      <div
        role="tablist"
        aria-label="Sections SEGA Football"
        className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1.5 rounded-2xl bg-white border border-slate-200/80 shadow-xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'matches'}
          onClick={() => setSubTab('matches')}
          className={`dz-filter-btn w-full ${
            subTab === 'matches'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-blue-50 hover:text-blue-700'
          }`}
        >
          <TrendingUp className="w-4 h-4 shrink-0" />
          <span>Matchs ({matches.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'teams'}
          onClick={() => setSubTab('teams')}
          className={`dz-filter-btn w-full ${
            subTab === 'teams'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-blue-50 hover:text-blue-700'
          }`}
        >
          <BarChart3 className="w-4 h-4 shrink-0" />
          <span>Tableau Équipes</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'manual'}
          onClick={() => setSubTab('manual')}
          className={`dz-filter-btn w-full ${
            subTab === 'manual'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-blue-50 hover:text-blue-700'
          }`}
        >
          <PlusCircle className="w-4 h-4 shrink-0" />
          <span>Saisie Manuelle</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'history'}
          onClick={() => setSubTab('history')}
          className={`dz-filter-btn w-full ${
            subTab === 'history'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-blue-50 hover:text-blue-700'
          }`}
        >
          <History className="w-4 h-4 shrink-0" />
          <span>Historique ({history.length})</span>
        </button>
      </div>

      {/* ============================================================ */}
      {/* VUE 1 : MATCHS SEGA DISPONIBLES (API RÉELLE + SAISIE MANUELLE) */}
      {/* ============================================================ */}
      {subTab === 'matches' && (
        <div className="space-y-4">
          {/* Note neutre : pronostics masqués jusqu'au clic sur ANALYSE */}
          <div className="rounded-2xl bg-blue-50/80 border border-blue-200 px-4 py-3 dz-body text-blue-900 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-blue-600 shrink-0 mt-1" />
            <p>
              Les pronostics IA et scores exacts SEGA sont masqués sur cette liste. Cliquez sur{' '}
              <span className="text-blue-700">ANALYSE</span> sous un match pour ouvrir sa page d'analyse dédiée.
            </p>
          </div>

          {/* Barre filtres + recherche */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              {(
                [
                  { id: 'ALL', label: `Tous (${matches.length})` },
                  { id: 'LIVE', label: `En direct (${liveCount})` },
                  { id: 'UPCOMING', label: 'À venir' },
                  { id: 'MANUAL', label: 'Manuels' },
                  { id: 'FINISHED', label: 'Terminés' },
                ] as { id: SegaStatusFilter; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`dz-filter-btn ${
                    statusFilter === f.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-white text-slate-700 border border-blue-100 hover:bg-blue-50 hover:text-blue-700'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-blue-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={matchSearch}
                onChange={(e) => setMatchSearch(e.target.value)}
                placeholder="Rechercher une sélection..."
                className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-white border border-blue-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {liveMatches.length > 0 && (
            <section
              aria-label="Scores SEGA en direct sur DENJXZ12 BET"
              className="dz-match-card bg-white border border-blue-200 p-4 space-y-3 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="dz-card-title flex items-center gap-2 text-blue-700">
                  <Radio className="w-4 h-4 text-blue-600 animate-pulse" />
                  <span>Direct SEGA · Scores actualisés toutes les 5s</span>
                </div>
                <span className="dz-status-label text-blue-700 bg-blue-50 border border-blue-100 px-2.5 py-1 rounded-full tabular-nums">
                  {liveMatches.length} en cours
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {liveMatches.map((lm) => (
                  <div
                    key={`ticker-${lm.id}`}
                    className="p-3 rounded-xl bg-blue-50/60 border border-blue-100 flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="dz-team-name text-slate-900 truncate">
                        {lm.team1Flag} {lm.team1} vs {lm.team2} {lm.team2Flag}
                      </div>
                      <div className="dz-meta text-slate-600">
                        <span className="text-blue-700">
                          {lm.score ? `${lm.score.t1} - ${lm.score.t2}` : '0 - 0'}
                        </span>
                        <span className="mx-1.5 text-slate-400">·</span>
                        <span>{lm.clockLabel}</span>
                        {typeof lm.score?.ht1 === 'number' && (
                          <span className="ml-1.5 text-slate-500">
                            (MT {lm.score.ht1}-{lm.score.ht2 ?? 0})
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openMatchAnalysis(lm.id)}
                      className="dz-secondary-btn bg-blue-600 hover:bg-blue-700 text-white shrink-0"
                    >
                      <span>ANALYSE</span>
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {feedError && (
            <div className="rounded-2xl bg-blue-50 border border-blue-200 p-4 dz-body text-blue-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span>{feedError}</span>
              <button
                type="button"
                onClick={() => setSubTab('manual')}
                className="dz-secondary-btn bg-blue-600 hover:bg-blue-700 text-white shrink-0"
              >
                Saisir un match
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="dz-match-card py-14 text-center space-y-3 bg-white border border-blue-100">
              <div className="w-9 h-9 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin mx-auto" />
              <p className="dz-body text-slate-600">
                Synchronisation des rencontres SEGA Soccer League...
              </p>
            </div>
          ) : filteredMatches.length === 0 ? (
            <div className="dz-match-card bg-white border border-blue-100 p-7 sm:p-9 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h2 className="dz-section-title text-slate-900">
                  Aucun match SEGA disponible pour ce filtre
                </h2>
                <p className="dz-body text-slate-600 max-w-md mx-auto">
                  DENJXZ12 BET n'invente jamais de faux matchs ni de scores fictifs. Utilisez la saisie manuelle ou le tableau des équipes lorsqu'aucun événement actif n'est diffusé.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setSubTab('manual')}
                  className="dz-secondary-btn bg-blue-600 hover:bg-blue-700 text-white"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Saisir un match SEGA</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('teams')}
                  className="dz-secondary-btn bg-blue-50 text-blue-700 border border-blue-100 hover:bg-blue-100"
                >
                  <BarChart3 className="w-4 h-4" />
                  <span>Voir les sélections</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredMatches.map((m, matchIdx) => {
                const isEditing = editingMatchId === m.id;
                const { analysis } = m;
                const statusText =
                  m.status === 'LIVE'
                    ? 'En direct'
                    : m.status === 'FINISHED'
                    ? 'Terminé'
                    : 'À venir';

                return (
                  <motion.article
                    key={m.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(matchIdx * 0.03, 0.16), duration: 0.22, ease: 'easeOut' }}
                    className="dz-match-card bg-white border border-blue-100 p-5 space-y-4 shadow-xs hover:border-blue-300 hover:shadow-md"
                  >
                    {/* En-tête neutre : ligue, statut et horloge */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="dz-competition truncate">{m.leagueName}</span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="dz-meta truncate">
                          {m.sourceType === 'API_22BET' ? 'Flux officiel' : 'Saisie manuelle'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`dz-status-label px-2.5 py-0.5 rounded-full ${
                            m.status === 'LIVE'
                              ? 'bg-[#0756C9] text-white'
                              : m.status === 'FINISHED'
                              ? 'bg-slate-100 text-slate-700'
                              : 'bg-blue-50 text-[#0756C9] border border-blue-100'
                          }`}
                        >
                          {m.status === 'LIVE' && (
                            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                          )}
                          <span>{statusText}</span>
                        </span>
                        <span className="dz-meta inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-[#0756C9]" />
                          <span>{m.clockLabel}</span>
                        </span>
                      </div>
                    </div>

                    {/* Affiche équipes + drapeaux + heure/score */}
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-1">
                      <div className="flex items-center gap-3 min-w-0">
                        <TeamFlagBadge name={m.team1} flag={m.team1Flag} imgUrl={m.team1Img} />
                        <div className="min-w-0">
                          <p className="dz-team-name truncate">
                            {m.team1}
                          </p>
                          <p className="dz-meta">
                            {m.team1Flag} {analysis.team1Stats.avgGoalsFor.toFixed(1)} b/m
                          </p>
                        </div>
                      </div>

                      <div className="text-center px-3 py-2 rounded-2xl bg-[#E6EFFC] border border-blue-100 min-w-[76px]">
                        {m.score ? (
                          <div>
                            <div className="dz-score">
                              {m.score.t1} - {m.score.t2}
                            </div>
                            <div className="dz-meta mt-1">
                              {typeof m.score.ht1 === 'number'
                                ? `MT ${m.score.ht1}-${m.score.ht2 ?? 0}`
                                : m.periodLabel}
                            </div>
                          </div>
                        ) : (
                          <div>
                            <div className="dz-score-vs">
                              VS
                            </div>
                            <div className="dz-meta mt-1">
                              {m.startTime}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-3 min-w-0 text-right">
                        <div className="min-w-0">
                          <p className="dz-team-name truncate">
                            {m.team2}
                          </p>
                          <p className="dz-meta">
                            {analysis.team2Stats.avgGoalsFor.toFixed(1)} b/m {m.team2Flag}
                          </p>
                        </div>
                        <TeamFlagBadge name={m.team2} flag={m.team2Flag} imgUrl={m.team2Img} />
                      </div>
                    </div>

                    {/* Statistiques de base (sans pronostic ni score exact) */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                        <p className="dz-stat-label truncate">Stats {m.team1}</p>
                        <p className="dz-stat-value">
                          Att {analysis.team1Stats.attack} · Déf {analysis.team1Stats.defense}
                        </p>
                        <p className="dz-meta">
                          {analysis.team1Stats.avgGoalsFor.toFixed(2)} marqués / {analysis.team1Stats.avgGoalsAgainst.toFixed(2)} enc.
                        </p>
                      </div>
                      <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 space-y-1 text-right">
                        <p className="dz-stat-label truncate">Stats {m.team2}</p>
                        <p className="dz-stat-value">
                          Att {analysis.team2Stats.attack} · Déf {analysis.team2Stats.defense}
                        </p>
                        <p className="dz-meta">
                          {analysis.team2Stats.avgGoalsFor.toFixed(2)} marqués / {analysis.team2Stats.avgGoalsAgainst.toFixed(2)} enc.
                        </p>
                      </div>
                    </div>

                    {/* Grand bouton bleu ANALYSE ouvrant la page dédiée */}
                    <button
                      type="button"
                      onClick={() => openMatchAnalysis(m.id)}
                      className="dz-analyse-btn w-full bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
                    >
                      <BarChart3 className="w-5 h-5" />
                      <span>ANALYSE</span>
                    </button>

                    {/* Actions secondaires neutres */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setActiveLiveMatch(m)}
                        className="dz-secondary-btn bg-blue-50 text-blue-700 border border-blue-100 hover:bg-blue-100"
                      >
                        <Tv className="w-4 h-4" />
                        <span>{m.status === 'LIVE' ? 'Regarder en direct' : 'Suivre le match'}</span>
                      </button>

                      {m.sourceType === 'MANUAL_ENTRY' && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              isEditing ? setEditingMatchId(null) : startEditingManualMatch(m)
                            }
                            className="dz-secondary-btn text-slate-700 bg-slate-100 hover:bg-slate-200"
                          >
                            <SlidersHorizontal className="w-4 h-4" />
                            <span>Score</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteManualMatch(m.id)}
                            aria-label={`Supprimer ${m.team1} vs ${m.team2}`}
                            className="min-h-[42px] min-w-[42px] p-2 rounded-xl text-rose-600 hover:bg-rose-50 flex items-center justify-center transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Éditeur inline pour matchs manuels */}
                    {isEditing && (
                      <div className="p-4 rounded-2xl bg-blue-50/50 border border-blue-100 space-y-3">
                        <div className="dz-card-title text-slate-800">
                          Mettre à jour le score et la mi-temps
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-sm">
                          <label className="space-y-1">
                            <span className="text-xs text-slate-600">Statut</span>
                            <select
                              value={editStatus}
                              onChange={(e) => setEditStatus(e.target.value as SegaMatchStatus)}
                              className="w-full min-h-[42px] px-2.5 rounded-xl bg-white border border-blue-200 text-slate-900"
                            >
                              <option value="UPCOMING">À venir</option>
                              <option value="LIVE">En direct</option>
                              <option value="FINISHED">Terminé</option>
                            </select>
                          </label>
                          <label className="space-y-1">
                            <span className="text-xs text-slate-600">Période</span>
                            <input
                              type="text"
                              value={editPeriod}
                              onChange={(e) => setEditPeriod(e.target.value)}
                              className="w-full min-h-[42px] px-2.5 rounded-xl bg-white border border-blue-200 text-slate-900"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-xs text-slate-600">Score {m.team1}</span>
                            <input
                              type="number"
                              min={0}
                              value={editScoreT1}
                              onChange={(e) => setEditScoreT1(e.target.value)}
                              className="w-full min-h-[42px] px-2.5 rounded-xl bg-white border border-blue-200 text-slate-900"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-xs text-slate-600">Score {m.team2}</span>
                            <input
                              type="number"
                              min={0}
                              value={editScoreT2}
                              onChange={(e) => setEditScoreT2(e.target.value)}
                              className="w-full min-h-[42px] px-2.5 rounded-xl bg-white border border-blue-200 text-slate-900"
                            />
                          </label>
                        </div>
                        <div className="grid grid-cols-3 gap-2.5 text-sm">
                          <label className="space-y-1">
                            <span className="text-xs text-slate-600">MT {m.team1}</span>
                            <input
                              type="number"
                              min={0}
                              placeholder="-"
                              value={editHt1}
                              onChange={(e) => setEditHt1(e.target.value)}
                              className="w-full min-h-[42px] px-2.5 rounded-xl bg-white border border-blue-200 text-slate-900"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-xs text-slate-600">MT {m.team2}</span>
                            <input
                              type="number"
                              min={0}
                              placeholder="-"
                              value={editHt2}
                              onChange={(e) => setEditHt2(e.target.value)}
                              className="w-full min-h-[42px] px-2.5 rounded-xl bg-white border border-blue-200 text-slate-900"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-xs text-slate-600">Chrono</span>
                            <input
                              type="text"
                              placeholder="ex: 24:10"
                              value={editClock}
                              onChange={(e) => setEditClock(e.target.value)}
                              className="w-full min-h-[42px] px-2.5 rounded-xl bg-white border border-blue-200 text-slate-900"
                            />
                          </label>
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingMatchId(null)}
                            className="min-h-[40px] px-3.5 py-1.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
                          >
                            Annuler
                          </button>
                          <button
                            type="button"
                            disabled={isSavingEdit}
                            onClick={() => handleSaveManualEdit(m.id)}
                            className="min-h-[40px] px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium disabled:opacity-60"
                          >
                            {isSavingEdit ? 'Sauvegarde...' : 'Enregistrer'}
                          </button>
                        </div>
                      </div>
                    )}
                  </motion.article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* VUE 2 : TABLEAU DE BORD DES ÉQUIPES & PROBABILITÉS HISTORIQUES */}
      {/* ============================================================ */}
      {subTab === 'teams' && (
        <div className="space-y-6">
          {/* Comparateur Face-à-Face basé sur les historiques */}
          <section className="dz-match-card bg-white border border-blue-100 p-5 sm:p-6 space-y-4 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="dz-section-title">
                  Simulateur Face-à-Face Historique SEGA
                </h2>
                <p className="dz-meta">
                  Consultez les statistiques historiques des sélections. Les probabilités 1X2 et scores exacts sont réservés aux membres VIP.
                </p>
              </div>
              {hasVipAccess && (
                <button
                  type="button"
                  onClick={handleSaveComparatorToHistory}
                  className="dz-secondary-btn bg-[#0756C9] hover:bg-blue-700 text-white shrink-0"
                >
                  <Save className="w-4 h-4" />
                  <span>Sauvegarder l'analyse</span>
                </button>
              )}
            </div>

            {compSavedMsg && (
              <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 text-xs font-bold">
                {compSavedMsg}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 items-end">
              <label className="space-y-1 text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-300">Équipe 1 (Domicile)</span>
                <input
                  type="text"
                  list="sega-nations-datalist"
                  value={compTeam1}
                  onChange={(e) => setCompTeam1(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B204A] border border-slate-200 dark:border-sky-400/25 text-sm font-semibold text-slate-900 dark:text-white"
                />
              </label>

              <button
                type="button"
                onClick={() => {
                  const prev1 = compTeam1;
                  setCompTeam1(compTeam2);
                  setCompTeam2(prev1);
                }}
                aria-label="Inverser les équipes"
                className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-slate-100 dark:bg-[#0B204A] text-slate-700 dark:text-amber-300 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-[#132E63] transition"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>

              <label className="space-y-1 text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-300">Équipe 2 (Extérieur)</span>
                <input
                  type="text"
                  list="sega-nations-datalist"
                  value={compTeam2}
                  onChange={(e) => setCompTeam2(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B204A] border border-slate-200 dark:border-sky-400/25 text-sm font-semibold text-slate-900 dark:text-white"
                />
              </label>
            </div>

            {hasVipAccess && (
              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-500">Cote 1 (optionnel)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1.03"
                    placeholder="ex: 1.85"
                    value={compV1}
                    onChange={(e) => setCompV1(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-sky-400/25 font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Cote X (optionnel)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1.15"
                    placeholder="ex: 3.40"
                    value={compVx}
                    onChange={(e) => setCompVx(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-sky-400/25 font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Cote 2 (optionnel)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1.03"
                    placeholder="ex: 3.90"
                    value={compV2}
                    onChange={(e) => setCompV2(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-sky-400/25 font-mono tabular-nums"
                  />
                </label>
              </div>
            )}

            {/* Résumé comparatif des statistiques historiques */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              {[comparatorAnalysis.team1Stats, comparatorAnalysis.team2Stats].map((st, idx) => (
                <div
                  key={`${st.team}-${idx}`}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#081736] border border-slate-200/70 dark:border-sky-400/20 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{st.flag}</span>
                      <span className="dz-card-title">
                        {st.team}
                      </span>
                    </div>
                    <span className="dz-meta">
                      {st.fromRecordedHistory
                        ? `Historique réel (${st.matchesSampled} m.)`
                        : `Profil SEGA · ${st.tempo}`}
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
                    <div>
                      <div className="dz-stat-label">Victoires</div>
                      <div className="dz-stat-value">{st.winRate}%</div>
                    </div>
                    <div>
                      <div className="dz-stat-label">Buts + / -</div>
                      <div className="dz-stat-value">
                        {st.avgGoalsFor} / {st.avgGoalsAgainst}
                      </div>
                    </div>
                    <div>
                      <div className="dz-stat-label">1ère MT &gt;0.5</div>
                      <div className="dz-stat-value">
                        {st.firstHalfGoalRate}%
                      </div>
                    </div>
                    <div>
                      <div className="dz-stat-label">Over 2.5</div>
                      <div className="dz-stat-value">
                        {st.over25Rate}%
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="text-slate-500">Forme récente :</span>
                    <div className="flex items-center gap-1 font-mono font-bold">
                      {st.recentForm.map((res, rIdx) => (
                        <span
                          key={rIdx}
                          className={`w-6 h-6 rounded-md flex items-center justify-center text-[11px] ${
                            res === 'V'
                              ? 'bg-sky-500/20 text-sky-700 dark:text-sky-300'
                              : res === 'N'
                              ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                              : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {res}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {!hasVipAccess ? (
              <div className="p-4 rounded-2xl bg-[#E6EFFC] border border-blue-200 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white border border-blue-100 text-[#0756C9] flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div className="space-y-0.5">
                  <p className="dz-card-title text-[#0756C9]">
                    Simulateur prédictif réservé aux membres VIP
                  </p>
                  <p className="dz-meta">
                    Les scores exacts 1ère MT/Final, 4 marchés SEGA et graphiques probabilistes sont verrouillés (abonnements temporairement désactivés).
                  </p>
                </div>
              </div>
            ) : (
              <>
                {/* Deux scores exacts calculés (1ère Mi-Temps + Score Final) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="p-4 rounded-2xl bg-[#E6EFFC] border border-blue-100 space-y-1.5 text-center">
                    <div className="dz-card-title text-[#0756C9]">
                      Score Exact 1ère Mi-Temps
                    </div>
                    <div className="dz-score-lg">
                      {comparatorAnalysis.exactScoreHalfTime.score}
                    </div>
                    <div className="dz-meta">
                      {comparatorAnalysis.exactScoreHalfTime.probability}% · {comparatorAnalysis.exactScoreHalfTime.confidence}% conf. · @
                      {comparatorAnalysis.exactScoreHalfTime.odd.toFixed(2)}
                    </div>
                    <div className="dz-meta truncate">
                      Alt :{' '}
                      {comparatorAnalysis.exactScoreHalfTime.alternatives
                        .slice(1)
                        .map((a) => `${a.score} (${a.probability}%)`)
                        .join(' · ')}
                    </div>
                    {comparatorAnalysis.exactScoreHalfTime.historicalBasis && (
                      <p className="dz-meta leading-snug">
                        {comparatorAnalysis.exactScoreHalfTime.historicalBasis}
                      </p>
                    )}
                  </div>

                  <div className="p-4 rounded-2xl bg-[#E6EFFC] border border-blue-100 space-y-1.5 text-center">
                    <div className="dz-card-title text-[#0756C9]">
                      Score Exact Final
                    </div>
                    <div className="dz-score-lg">
                      {comparatorAnalysis.exactScoreFullTime.score}
                    </div>
                    <div className="dz-meta">
                      {comparatorAnalysis.exactScoreFullTime.probability}% · {comparatorAnalysis.exactScoreFullTime.confidence}% conf. · @
                      {comparatorAnalysis.exactScoreFullTime.odd.toFixed(2)}
                    </div>
                    <div className="dz-meta truncate">
                      Alt :{' '}
                      {comparatorAnalysis.exactScoreFullTime.alternatives
                        .slice(1)
                        .map((a) => `${a.score} (${a.probability}%)`)
                        .join(' · ')}
                    </div>
                    {comparatorAnalysis.exactScoreFullTime.historicalBasis && (
                      <p className="dz-meta leading-snug">
                        {comparatorAnalysis.exactScoreFullTime.historicalBasis}
                      </p>
                    )}
                  </div>
                </div>

                {/* 4 marchés calculés */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {comparatorAnalysis.markets.map((mk) => (
                    <div
                      key={mk.market}
                      className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5"
                    >
                      <div className="flex items-center justify-between dz-meta">
                        <span className="font-semibold">{mk.title}</span>
                        <span className="tabular-nums font-bold text-[#0756C9]">
                          {mk.probability}%
                        </span>
                      </div>
                      <p className="dz-stat-value">
                        {mk.selection}
                      </p>
                      <p className="dz-meta leading-snug">
                        Confiance {mk.confidence}% · Cote est. @{mk.odd.toFixed(2)}
                      </p>
                    </div>
                  ))}
                </div>

                <SegaProbabilityBarChart
                  comparatorMatch={{
                    team1: compTeam1.trim() || 'France',
                    team2: compTeam2.trim() || 'Brésil',
                    analysis: comparatorAnalysis,
                  }}
                />

                <div className="dz-body space-y-1">
                  {comparatorAnalysis.keyReasons.map((r, i) => (
                    <p key={i}>• {r}</p>
                  ))}
                  <p className="dz-meta pt-1">
                    {comparatorAnalysis.disclaimer}
                  </p>
                </div>
              </>
            )}
          </section>

          {/* Tableau de bord complet des sélections nationales SEGA */}
          <section className="dz-match-card bg-white border border-blue-100 p-5 sm:p-6 space-y-4 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="dz-section-title">
                  Tableau de Bord des Sélections SEGA ({allTeamStats.length})
                </h2>
                <p className="dz-meta">
                  Touchez une équipe pour la charger dans le comparateur ci-dessus.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 dark:text-sky-300/60 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={teamSearch}
                    onChange={(e) => setTeamSearch(e.target.value)}
                    placeholder="Filtrer un pays..."
                    className="w-full sm:w-48 min-h-[44px] pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-[#0B204A] border border-slate-200 dark:border-sky-400/25 text-xs sm:text-sm"
                  />
                </div>
                <select
                  aria-label="Trier les équipes"
                  value={teamSort}
                  onChange={(e) => setTeamSort(e.target.value as TeamSortKey)}
                  className="min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#0B204A] border border-slate-200 dark:border-sky-400/25 text-xs sm:text-sm font-semibold"
                >
                  <option value="attack">Trier : Attaque</option>
                  <option value="defense">Trier : Défense</option>
                  <option value="winRate">Trier : % Victoire</option>
                  <option value="avgGoalsFor">Trier : Buts / match</option>
                  <option value="firstHalfGoalRate">Trier : Buts 1ère MT %</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {allTeamStats.map((st) => (
                <div
                  key={st.team}
                  className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xl shrink-0">{st.flag}</span>
                      <div className="min-w-0">
                        <p className="dz-card-title truncate">
                          {st.team}
                        </p>
                        <p className="dz-meta">
                          {st.fromRecordedHistory
                            ? `Historique réel (${st.matchesSampled} m.)`
                            : `Tempo ${st.tempo}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setCompTeam1(st.team)}
                        className="min-h-[36px] px-2.5 rounded-lg bg-blue-50 text-[#0756C9] border border-blue-100 text-xs font-semibold hover:bg-blue-100 transition"
                      >
                        Éq. 1
                      </button>
                      <button
                        type="button"
                        onClick={() => setCompTeam2(st.team)}
                        className="min-h-[36px] px-2.5 rounded-lg bg-white text-slate-700 border border-slate-200 text-xs font-semibold hover:bg-slate-100 transition"
                      >
                        Éq. 2
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 text-center tabular-nums">
                    <div className="p-2 rounded-xl bg-white border border-slate-100">
                      <div className="dz-stat-label">ATT/DÉF</div>
                      <div className="dz-stat-value">
                        {st.attack}/{st.defense}
                      </div>
                    </div>
                    <div className="p-2 rounded-xl bg-white border border-slate-100">
                      <div className="dz-stat-label">VIC %</div>
                      <div className="dz-stat-value">{st.winRate}%</div>
                    </div>
                    <div className="p-2 rounded-xl bg-white border border-slate-100">
                      <div className="dz-stat-label">BUTS</div>
                      <div className="dz-stat-value">{st.avgGoalsFor}</div>
                    </div>
                    <div className="p-2 rounded-xl bg-white border border-slate-100">
                      <div className="dz-stat-label">1ère MT</div>
                      <div className="dz-stat-value">{st.firstHalfGoalRate}%</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between dz-meta">
                    <span>Over 2.5 : {st.over25Rate}% · BTTS : {st.bttsRate}%</span>
                    <span className="font-semibold text-[#171C2B]">
                      {st.recentForm.join(' ')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ============================================================ */}
      {/* VUE 3 : SAISIE MANUELLE & ANALYSE INSTANTANÉE                 */}
      {/* ============================================================ */}
      {subTab === 'manual' && (
        !hasVipAccess ? (
          <div className="dz-match-card bg-white border border-blue-200 p-6 sm:p-8 text-center space-y-4 max-w-2xl mx-auto shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-[#E6EFFC] border border-blue-100 text-[#0756C9] flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="dz-section-title">
                Générateur prédictif SEGA réservé aux membres VIP
              </h2>
              <p className="dz-body max-w-md mx-auto">
                La saisie manuelle avec calcul instantané des pronostics et scores exacts est verrouillée pour votre compte. Les abonnements sont temporairement désactivés.
              </p>
            </div>
          </div>
        ) : (
        <form
          onSubmit={handleSubmitManualMatch}
          className="dz-match-card bg-white border border-blue-100 p-5 sm:p-6 space-y-5 max-w-3xl mx-auto shadow-xs"
        >
          <div className="space-y-1">
            <h2 className="dz-section-title">
              Saisie Manuelle d'un Match SEGA Football
            </h2>
            <p className="dz-body">
              Si aucun match n'apparaît dans le flux externe, saisissez un match réel observé sur votre bookmaker pour générer immédiatement l'analyse complète des 4 marchés.
            </p>
          </div>

          {manualFeedback && (
            <div
              className={`p-3 rounded-xl text-xs font-bold ${
                manualFeedback.type === 'ok'
                  ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'
                  : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
              }`}
            >
              {manualFeedback.text}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300">Équipe 1 *</span>
              <input
                type="text"
                required
                list="sega-nations-datalist"
                value={manualTeam1}
                onChange={(e) => setManualTeam1(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-sky-400/25 text-sm font-semibold"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300">Équipe 2 *</span>
              <input
                type="text"
                required
                list="sega-nations-datalist"
                value={manualTeam2}
                onChange={(e) => setManualTeam2(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-sky-400/25 text-sm font-semibold"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300">Compétition</span>
              <input
                type="text"
                value={manualLeague}
                onChange={(e) => setManualLeague(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-sky-400/25 text-sm"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300">Statut</span>
              <select
                value={manualStatus}
                onChange={(e) => {
                  const st = e.target.value as SegaMatchStatus;
                  setManualStatus(st);
                  if (st === 'UPCOMING') setManualPeriod('Avant-match');
                  else if (st === 'LIVE') setManualPeriod('1ère mi-temps');
                  else setManualPeriod('Terminé');
                }}
                className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-sky-400/25 text-sm font-semibold"
              >
                <option value="UPCOMING">À venir</option>
                <option value="LIVE">En direct</option>
                <option value="FINISHED">Terminé</option>
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300">Chronomètre / Période</span>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="ex: 14:20"
                  value={manualClock}
                  onChange={(e) => setManualClock(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 rounded-xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-sky-400/25 text-xs font-mono"
                />
                <input
                  type="text"
                  placeholder="1ère MT"
                  value={manualPeriod}
                  onChange={(e) => setManualPeriod(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 rounded-xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-sky-400/25 text-xs"
                />
              </div>
            </label>
          </div>

          {manualStatus !== 'UPCOMING' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="space-y-1 text-xs">
                <span className="text-slate-600 dark:text-slate-400">Score Éq. 1</span>
                <input
                  type="number"
                  min={0}
                  value={manualScoreT1}
                  onChange={(e) => setManualScoreT1(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-sky-400/25 font-mono"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-slate-600 dark:text-slate-400">Score Éq. 2</span>
                <input
                  type="number"
                  min={0}
                  value={manualScoreT2}
                  onChange={(e) => setManualScoreT2(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-sky-400/25 font-mono"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-slate-600 dark:text-slate-400">Score MT Éq. 1</span>
                <input
                  type="number"
                  min={0}
                  value={manualHt1}
                  onChange={(e) => setManualHt1(e.target.value)}
                  placeholder="-"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-sky-400/25 font-mono"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-slate-600 dark:text-slate-400">Score MT Éq. 2</span>
                <input
                  type="number"
                  min={0}
                  value={manualHt2}
                  onChange={(e) => setManualHt2(e.target.value)}
                  placeholder="-"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-sky-400/25 font-mono"
                />
              </label>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Cotes réelles observées (optionnel — affine le calcul bayésien)
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 text-xs">
              <input
                type="number"
                step="0.01"
                min="1.03"
                placeholder="Cote 1"
                value={manualV1}
                onChange={(e) => setManualV1(e.target.value)}
                className="min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-sky-400/25 font-mono"
              />
              <input
                type="number"
                step="0.01"
                min="1.15"
                placeholder="Cote X"
                value={manualVx}
                onChange={(e) => setManualVx(e.target.value)}
                className="min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-sky-400/25 font-mono"
              />
              <input
                type="number"
                step="0.01"
                min="1.03"
                placeholder="Cote 2"
                value={manualV2}
                onChange={(e) => setManualV2(e.target.value)}
                className="min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-sky-400/25 font-mono"
              />
              <input
                type="number"
                step="0.5"
                min="0.5"
                placeholder="Ligne (2.5)"
                value={manualTotalLine}
                onChange={(e) => setManualTotalLine(e.target.value)}
                className="min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-sky-400/25 font-mono"
              />
              <input
                type="number"
                step="0.01"
                min="1.05"
                placeholder="Cote +"
                value={manualTotalOver}
                onChange={(e) => setManualTotalOver(e.target.value)}
                className="min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-sky-400/25 font-mono"
              />
              <input
                type="number"
                step="0.01"
                min="1.05"
                placeholder="Cote -"
                value={manualTotalUnder}
                onChange={(e) => setManualTotalUnder(e.target.value)}
                className="min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-sky-400/25 font-mono"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer min-h-[44px]">
            <input
              type="checkbox"
              checked={manualAutoSaveHistory}
              onChange={(e) => setManualAutoSaveHistory(e.target.checked)}
              className="w-4 h-4 rounded accent-[#0EA5E9]"
            />
            <span>Enregistrer automatiquement cette analyse dans l'historique SEGA</span>
          </label>

          <button
            type="submit"
            disabled={manualSubmitting}
            className="dz-analyse-btn w-full bg-[#0756C9] hover:bg-blue-700 text-white disabled:opacity-60 shadow-sm"
          >
            {manualSubmitting ? 'Calcul des probabilités en cours...' : 'Analyser ce match SEGA'}
          </button>
        </form>
        )
      )}

      {/* ============================================================ */}
      {/* VUE 4 : HISTORIQUE DES ANALYSES SEGA                          */}
      {/* ============================================================ */}
      {subTab === 'history' && (
        <div className="space-y-4">
          {/* Bilan KPI calculé uniquement sur l'historique réel enregistré */}
          {hasVipAccess && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                <div className="dz-match-card p-4 bg-white border border-blue-100 shadow-xs">
                  <div className="dz-stat-label">Total analyses</div>
                  <div className="dz-kpi-value mt-1">
                    {historyKpis.total}
                  </div>
                </div>
                <div className="dz-match-card p-4 bg-white border border-blue-100 shadow-xs">
                  <div className="dz-stat-label">Validés</div>
                  <div className="dz-kpi-value mt-1">
                    {historyKpis.won}
                  </div>
                </div>
                <div className="dz-match-card p-4 bg-white border border-blue-100 shadow-xs">
                  <div className="dz-stat-label">Perdus / Attente</div>
                  <div className="dz-stat-value mt-1">
                    {historyKpis.lost} / {historyKpis.pending}
                  </div>
                </div>
                <div className="dz-match-card p-4 bg-white border border-blue-100 shadow-xs">
                  <div className="dz-stat-label">Taux sur terminés</div>
                  <div className="dz-kpi-value mt-1">
                    {historyKpis.won + historyKpis.lost > 0 ? `${historyKpis.winRate}%` : '—'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                {(
                  [
                    { id: 'ALL', label: `Toutes (${history.length})` },
                    { id: 'WON', label: `Validées (${historyKpis.won})` },
                    { id: 'LOST', label: `Perdues (${historyKpis.lost})` },
                    { id: 'PENDING', label: `En attente (${historyKpis.pending})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setHistoryFilter(f.id)}
                    className={`dz-filter-btn ${
                      historyFilter === f.id
                        ? 'bg-[#0756C9] text-white shadow-xs'
                        : 'bg-white text-slate-700 border border-blue-100 hover:bg-blue-50 hover:text-[#0756C9]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </>
          )}

          {filteredHistory.length === 0 ? (
            <div className="dz-match-card bg-white border border-blue-100 p-8 text-center space-y-2 shadow-xs">
              <p className="dz-card-title">
                Aucune analyse dans cette catégorie pour le moment
              </p>
              <p className="dz-body">
                Les matchs en direct détectés automatiquement ou saisis manuellement apparaîtront ici.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredHistory.map((item) => {
                const isHistoryLocked = !hasVipAccess || Boolean(item.predictionLocked);
                const isValidated = !isHistoryLocked && (item.outcomeStatus === 'WON' || Boolean(item.isAnyValidated));
                const htExact = item.exactScoreHalfTime?.score || item.predictedHalfTime;
                const ftExact = item.exactScoreFullTime?.score || item.predictedFullTime;

                return (
                  <motion.article
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={
                      isValidated
                        ? { opacity: 1, y: 0, scale: [1, 1.012, 1] }
                        : { opacity: 1, y: 0, scale: 1 }
                    }
                    transition={{ duration: 0.38, ease: 'easeOut' }}
                    className={`dz-match-card bg-white border p-5 space-y-3 shadow-xs ${
                      isValidated
                        ? 'border-[#0756C9] ring-1 ring-blue-200'
                        : 'border-blue-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="dz-competition truncate">
                        {item.leagueName} · {item.date} {item.time}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        {isHistoryLocked ? (
                          <span className="dz-status-label text-amber-600">
                            <Lock className="w-3.5 h-3.5" />
                            <span>VIP</span>
                          </span>
                        ) : isValidated ? (
                          <SegaValidatedBadge />
                        ) : item.outcomeStatus === 'LOST' ? (
                          <span className="dz-status-label text-rose-600">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Perdu</span>
                          </span>
                        ) : (
                          <span className="dz-status-label text-amber-600">
                            En attente
                          </span>
                        )}
                        {hasVipAccess && (
                          <button
                            type="button"
                            onClick={() => handleDeleteHistoryItem(item.id)}
                            aria-label={`Supprimer l'analyse ${item.team1} vs ${item.team2}`}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-lg">{item.team1Flag}</span>
                        <span className="dz-team-name truncate">
                          {item.team1}
                        </span>
                      </div>
                      <div className="dz-score px-2 shrink-0">
                        {item.score
                          ? `${item.score.t1} - ${item.score.t2}${
                              typeof item.score.ht1 === 'number'
                                ? ` (MT ${item.score.ht1}-${item.score.ht2 ?? 0})`
                                : ''
                            }`
                          : 'VS'}
                      </div>
                      <div className="flex items-center gap-2 min-w-0 justify-end">
                        <span className="dz-team-name truncate">
                          {item.team2}
                        </span>
                        <span className="text-lg">{item.team2Flag}</span>
                      </div>
                    </div>

                    {isHistoryLocked ? (
                      <div className="p-3 rounded-xl bg-[#E6EFFC] border border-blue-200 flex items-center gap-2.5 dz-meta">
                        <Lock className="w-4 h-4 text-[#0756C9] shrink-0" />
                        <span className="font-semibold text-[#172033]">
                          Pronostic &amp; Scores Exacts archivés verrouillés (VIP)
                        </span>
                      </div>
                    ) : (
                      <>
                        {(htExact || ftExact) && (
                          <div className="grid grid-cols-2 gap-2.5 tabular-nums">
                            <SegaSuccessBox
                              isValidated={item.exactScoreHalfTimeOutcome === 'WON'}
                              className={`p-3 rounded-xl border space-y-1 ${
                                item.exactScoreHalfTimeOutcome === 'WON'
                                  ? 'bg-[#E6EFFC] border-[#0756C9]'
                                  : 'bg-slate-50 border-slate-100'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="dz-stat-label">Exact 1ère MT</span>
                                <span className="inline-flex items-center gap-1 dz-stat-value text-[#0756C9]">
                                  <span>{htExact || '-'}</span>
                                  {item.exactScoreHalfTimeOutcome === 'WON' && <AnimatedConfirmIcon size="sm" />}
                                </span>
                              </div>
                              {item.exactScoreHalfTime && (
                                <div className="dz-meta">
                                  {item.exactScoreHalfTime.probability}% · @{item.exactScoreHalfTime.odd.toFixed(2)}
                                </div>
                              )}
                            </SegaSuccessBox>

                            <SegaSuccessBox
                              isValidated={item.exactScoreFullTimeOutcome === 'WON'}
                              className={`p-3 rounded-xl border space-y-1 ${
                                item.exactScoreFullTimeOutcome === 'WON'
                                  ? 'bg-[#E6EFFC] border-[#0756C9]'
                                  : 'bg-slate-50 border-slate-100'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="dz-stat-label">Exact Final</span>
                                <span className="inline-flex items-center gap-1 dz-stat-value text-[#0756C9]">
                                  <span>{ftExact || '-'}</span>
                                  {item.exactScoreFullTimeOutcome === 'WON' && <AnimatedConfirmIcon size="sm" />}
                                </span>
                              </div>
                              {item.exactScoreFullTime && (
                                <div className="dz-meta">
                                  {item.exactScoreFullTime.probability}% · @{item.exactScoreFullTime.odd.toFixed(2)}
                                </div>
                              )}
                            </SegaSuccessBox>
                          </div>
                        )}

                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 dz-stat-value">
                              <span>{item.primaryPick.selection}</span>
                              {item.outcomeStatus === 'WON' && <AnimatedConfirmIcon size="sm" />}
                            </span>
                            <span className="dz-meta font-semibold text-[#0756C9] shrink-0">
                              {item.globalConfidence}% conf. · @{item.primaryPick.odd.toFixed(2)}
                            </span>
                          </div>
                          <div className="inline-flex items-center gap-1.5 dz-meta">
                            <span>
                              Secondaire : {item.secondaryPick.selection} ({item.secondaryPick.probability}%)
                            </span>
                            {item.secondaryOutcomeStatus === 'WON' && <AnimatedConfirmIcon size="sm" />}
                          </div>
                        </div>

                        {isValidated && item.validatedMarkets && item.validatedMarkets.length > 0 && (
                          <motion.div
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.3 }}
                            className="p-2.5 rounded-xl bg-[#E6EFFC] dz-meta text-[#0756C9] font-semibold"
                          >
                            Pronostic(s) validé(s) : {item.validatedMarkets.join(' · ')}
                          </motion.div>
                        )}

                        {item.keyReasons?.[0] && (
                          <p className="dz-body">
                            {item.keyReasons[0]}
                          </p>
                        )}
                      </>
                    )}
                  </motion.article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Lecteur / Suivi en direct intégré directement sur DENJXZ12 BET */}
      <SegaLiveMatchModal
        initialMatch={activeLiveMatch}
        isPredictionLocked={!hasVipAccess || Boolean(activeLiveMatch?.predictionLocked)}
        onClose={() => setActiveLiveMatch(null)}
        onHistoryUpdated={setHistory}
      />

      <BetSlipReceiptModal
        receipt={activeReceipt}
        isOpen={Boolean(activeReceipt)}
        onClose={() => setActiveReceipt(null)}
      />
    </div>
  );
};
