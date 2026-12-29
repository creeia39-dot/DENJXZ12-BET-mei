import React, { useState, useMemo, useEffect } from 'react';
import {
  Gamepad2,
  ChevronDown,
  ChevronUp,
  Settings,
  Copy,
  Check,
  Search,
  RefreshCw,
  ShieldCheck,
  BarChart3,
  Clock,
  Info,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useAuth, checkSubscriptionAccess } from '../context/AuthContext';
import { safeReadJson } from '../utils/resilientFetch';
import { cleanFifaTeamName } from '../utils/fifaMatches';
import { FifaMatch, FifaLeague } from '../types';
import { buildFifaShareText, sharePredictionContent } from '../utils/sharePrediction';
import { AppLogo } from './AppLogo';
import { BetSlipReceiptModal, BetSlipReceiptData } from './BetSlipReceiptModal';
import { FifaMatchAnalysisPage } from './FifaMatchAnalysisPage';

function formatFifaCountdown(match: FifaMatch): string {
  if (match.status === 'LIVE') {
    return `En direct · ${match.elapsedTime || match.score?.halfTime || 'Match en cours'}`;
  }
  if (match.status === 'FINISHED') {
    return match.score ? `Terminé · Score final ${match.score.t1}-${match.score.t2}` : 'Match terminé';
  }
  if (match.startTimestamp) {
    const diffMins = Math.round((match.startTimestamp * 1000 - Date.now()) / 60000);
    if (diffMins >= 1 && diffMins <= 180) {
      return `Début dans ${diffMins} minute${diffMins > 1 ? 's' : ''}`;
    }
    if (diffMins >= -2 && diffMins < 1) {
      return "Coup d'envoi imminent";
    }
  }
  return `Aujourd'hui à ${match.startTime}`;
}

function getFifaFormatLabel(match: FifaMatch): string {
  const name = match.leagueName.toLowerCase();
  if (match.isPenalty || name.includes('penalt')) return 'Penalty';
  if (name.includes('rush')) return 'Rush 5x5';
  if (name.includes('4x4')) return 'Format 4x4';
  if (name.includes('3x3')) return 'Format 3x3';
  if (name.includes('simulation') || name.includes('champions')) return 'Simulation';
  return 'eSports FIFA';
}

interface FifaTabProps {
  onOpenSettings?: () => void;
  onSelectCouponMatch?: (match: any) => void;
  onOpenFortune?: () => void;
}

export const FifaTab: React.FC<FifaTabProps> = ({ onOpenSettings, onOpenFortune }) => {
  const [data, setData] = useState<{ leagues: FifaLeague[]; allMatches: FifaMatch[] }>({
    leagues: [],
    allMatches: [],
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'ALL' | 'LIVE' | 'UPCOMING' | 'FINISHED'>('LIVE');
  const [expandedLeagueId, setExpandedLeagueId] = useState<string | null>(null);
  const [selectedAnalysisMatchId, setSelectedAnalysisMatchId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'PENALTY' | 'RUSH' | '4x4' | 'CHAMPIONS'>('ALL');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sharedMatchId, setSharedMatchId] = useState<string | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<BetSlipReceiptData | null>(null);

  const { user, isAdmin, checkSubscriptionAccess: checkAccessCtx, authFetch } = useAuth();
  const hasVipAccess = isAdmin || (checkSubscriptionAccess(user) && checkAccessCtx(user));

  const fetchMatches = async (silent = false) => {
    if (!user) {
      setData({ leagues: [], allMatches: [] });
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }
    if (!silent) setIsRefreshing(true);
    try {
      const res = await authFetch('/api/fifa-matches');
      if (res.ok) {
        const json = await safeReadJson<{ leagues?: FifaLeague[]; matches?: FifaMatch[] }>(res);
        if (json?.leagues && json?.matches) {
          const seenPairs = new Set<string>();
          const uniqueMatches: FifaMatch[] = [];
          for (const m of json.matches) {
            const cleanT1 = cleanFifaTeamName(m.team1);
            const cleanT2 = cleanFifaTeamName(m.team2);
            const pairKey = [cleanT1.toLowerCase(), cleanT2.toLowerCase()].sort().join('___');
            if (!seenPairs.has(pairKey)) {
              seenPairs.add(pairKey);
              uniqueMatches.push(m);
            }
          }

          const uniqueMatchIds = new Set(uniqueMatches.map((m) => m.id));
          const cleanLeagues = json.leagues
            .map((l: FifaLeague) => {
              const matches = l.matches.filter((m) => uniqueMatchIds.has(m.id));
              return {
                ...l,
                matches,
                count: matches.length,
              };
            })
            .filter((l: FifaLeague) => l.matches.length > 0);

          setData({
            leagues: cleanLeagues,
            allMatches: uniqueMatches,
          });

          if (!expandedLeagueId && cleanLeagues.length > 0) {
            const firstWithLive = cleanLeagues.find((l: FifaLeague) =>
              l.matches.some((m) => m.status === 'LIVE')
            );
            setExpandedLeagueId(firstWithLive ? firstWithLive.id : cleanLeagues[0].id);
          }
        }
      }
    } catch (err) {
      console.warn('Erreur chargement matchs FIFA réels:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    if (!user) {
      setData({ leagues: [], allMatches: [] });
      setIsLoading(false);
      return;
    }
    fetchMatches();
    const timer = setInterval(() => fetchMatches(true), 25000);
    return () => clearInterval(timer);
  }, [user?.id, authFetch]);

  const handleCopyOneXBetId = (oneXBetId: string) => {
    navigator.clipboard?.writeText(oneXBetId);
    setCopiedId(oneXBetId);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleShareFifaMatch = async (match: FifaMatch, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const payload = buildFifaShareText({
      team1: match.team1,
      team2: match.team2,
      leagueName: match.leagueName,
      startTime: match.startTime,
      status: match.status,
      score: match.score,
      marketTitle: match.prediction.marketTitle,
      predictionTip: match.prediction.predictionTip,
      odd: match.prediction.odd,
      confidence: match.prediction.confidence,
      reasoning: match.prediction.reasoning,
      oneXBetId: match.oneXBetId,
    });

    const res = await sharePredictionContent(payload);
    if (res.success) {
      setSharedMatchId(match.id);
      setShareToast(res.method === 'clipboard' ? 'Copié !' : 'Partagé !');
      setTimeout(() => {
        setSharedMatchId(null);
        setShareToast(null);
      }, 2500);
    }
  };

  const openMatchAnalysis = (matchId: string) => {
    setSelectedAnalysisMatchId(matchId);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const selectedAnalysisMatch = useMemo(
    () =>
      selectedAnalysisMatchId
        ? data.allMatches.find((m) => m.id === selectedAnalysisMatchId) || null
        : null,
    [data.allMatches, selectedAnalysisMatchId]
  );

  const filteredLeagues = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return data.leagues
      .map((league) => {
        if (categoryFilter === 'PENALTY' && !league.name.toLowerCase().includes('penalt')) {
          return { ...league, matches: [], count: 0 };
        }
        if (categoryFilter === 'RUSH' && !league.name.toLowerCase().includes('rush')) {
          return { ...league, matches: [], count: 0 };
        }
        if (
          categoryFilter === '4x4' &&
          !league.name.toLowerCase().includes('4x4') &&
          !league.name.toLowerCase().includes('3x3')
        ) {
          return { ...league, matches: [], count: 0 };
        }
        if (
          categoryFilter === 'CHAMPIONS' &&
          !league.name.toLowerCase().includes('champions') &&
          !league.name.toLowerCase().includes('simulation')
        ) {
          return { ...league, matches: [], count: 0 };
        }

        const matches = league.matches.filter((m) => {
          let matchesTab = true;
          if (activeTab === 'LIVE') matchesTab = m.status === 'LIVE';
          else if (activeTab === 'UPCOMING') matchesTab = m.status === 'UPCOMING';
          else if (activeTab === 'FINISHED') matchesTab = m.status === 'FINISHED';
          if (!matchesTab) return false;

          if (!query) return true;
          return (
            m.team1.toLowerCase().includes(query) ||
            m.team2.toLowerCase().includes(query) ||
            m.leagueName.toLowerCase().includes(query) ||
            (m.oneXBetId && m.oneXBetId.includes(query))
          );
        });

        return {
          ...league,
          matches,
          count: matches.length,
        };
      })
      .filter((league) => league.count > 0);
  }, [data.leagues, activeTab, categoryFilter, searchQuery]);

  const totalAll = useMemo(() => data.allMatches.length, [data.allMatches]);
  const totalLive = useMemo(
    () => data.allMatches.filter((m) => m.status === 'LIVE').length,
    [data.allMatches]
  );
  const totalUpcoming = useMemo(
    () => data.allMatches.filter((m) => m.status === 'UPCOMING').length,
    [data.allMatches]
  );
  const totalFinished = useMemo(
    () => data.allMatches.filter((m) => m.status === 'FINISHED').length,
    [data.allMatches]
  );

  const toggleLeague = (leagueId: string) => {
    setExpandedLeagueId((prev) => (prev === leagueId ? null : leagueId));
  };

  if (selectedAnalysisMatch) {
    const isMatchLocked = !hasVipAccess || Boolean((selectedAnalysisMatch as any).predictionLocked);
    return (
      <>
        <FifaMatchAnalysisPage
          match={selectedAnalysisMatch}
          isLocked={isMatchLocked}
          isCopied={copiedId === selectedAnalysisMatch.oneXBetId}
          isShared={sharedMatchId === selectedAnalysisMatch.id}
          shareToast={shareToast}
          onBack={() => setSelectedAnalysisMatchId(null)}
          onCopyOneXBetId={handleCopyOneXBetId}
          onShare={handleShareFifaMatch}
          onOpenReceipt={(receipt) => setActiveReceipt(receipt)}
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
    <div className="dz-category-shell dz-typography-scope max-w-6xl mx-auto px-3 sm:px-5 py-5 space-y-5 text-slate-900">
      {/* 1. En-tête blanc et bleu FIFA */}
      <div className="flex items-center justify-between pt-1 pb-1">
        <div className="flex items-center gap-3">
          <AppLogo size="sm" />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="dz-card-title leading-none">
                DENJXZ12 BET
              </span>
              <span className="dz-status-label px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                FIFA 1xBet
              </span>
            </div>
            <span className="dz-meta text-blue-600 block mt-0.5">
              Rencontres FIFA synchronisées · Espace dédié
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => fetchMatches(false)}
            disabled={isRefreshing}
            className="min-h-[42px] min-w-[42px] p-2.5 rounded-xl bg-white border border-blue-100 text-blue-600 hover:bg-blue-50 transition flex items-center justify-center"
            title="Rafraîchir les matchs en direct 1xBet"
            aria-label="Rafraîchir les matchs FIFA"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[42px] min-w-[42px] p-2.5 rounded-xl bg-white border border-blue-100 text-slate-600 hover:text-blue-700 hover:bg-blue-50 transition flex items-center justify-center"
            aria-label="Réglages"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* 2. Bandeau FIFA blanc et bleu */}
      <div className="dz-match-card bg-white p-5 sm:p-6 border border-blue-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <Gamepad2 className="w-7 h-7" />
          </div>

          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="dz-page-title text-slate-900">
                FIFA
              </h2>
              <span className="dz-status-label px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                1xBet Vérifié
              </span>
            </div>
            <p className="dz-body text-slate-600 mt-0.5">
              Matchs FIFA réels 24h/24 · Séparé de SEGA et du Football réel
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap sm:justify-end">
          {onOpenFortune && (
            <button
              type="button"
              onClick={onOpenFortune}
              className="dz-secondary-btn bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100"
            >
              <Gamepad2 className="w-4 h-4" />
              <span>DENJXGAME</span>
            </button>
          )}
          <span className="dz-meta text-blue-700 bg-blue-50 border border-blue-100 px-3.5 py-2 rounded-xl">
            {data.allMatches.length} match{data.allMatches.length > 1 ? 's' : ''}
          </span>
        </div>
      </div>

      {/* Note neutre : les pronostics ne sont jamais affichés directement */}
      <div className="rounded-2xl bg-blue-50/80 border border-blue-200 px-4 py-3 dz-body text-blue-900 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-blue-600 shrink-0 mt-1" />
        <p>
          Les pronostics et scores exacts FIFA sont masqués sur cette page. Cliquez sur{' '}
          <span className="text-blue-700">ANALYSE</span> sous un match pour afficher l'analyse complète dédiée à cette rencontre.
        </p>
      </div>

      {/* 3. Barre de recherche */}
      <div className="relative">
        <Search className="w-4 h-4 text-blue-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Rechercher une équipe, une ligue ou un ID 1xBet..."
          className="w-full min-h-[48px] pl-11 pr-10 py-2.5 rounded-2xl bg-white border border-blue-200 text-sm sm:text-base text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Effacer la recherche"
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-blue-600 dz-meta p-1"
          >
            ✕
          </button>
        )}
      </div>

      {/* 4. Filtres de catégories */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {[
          { key: 'ALL', label: 'Tous les championnats' },
          { key: 'PENALTY', label: 'Penalty' },
          { key: 'RUSH', label: 'Rush 5x5' },
          { key: '4x4', label: '4x4 & 3x3' },
          { key: 'CHAMPIONS', label: 'Simulation' },
        ].map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setCategoryFilter(f.key as any)}
            className={`dz-filter-btn ${
              categoryFilter === f.key
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white text-slate-700 border border-blue-100 hover:bg-blue-50 hover:text-blue-700'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* 5. Onglets de statut neutres */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => {
            setActiveTab('LIVE');
            const first = data.leagues.find((l) => l.matches.some((m) => m.status === 'LIVE'));
            if (first) setExpandedLeagueId(first.id);
          }}
          className={`dz-filter-btn ${
            activeTab === 'LIVE'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'bg-white text-slate-700 border border-blue-100 hover:bg-blue-50 hover:text-blue-700'
          }`}
        >
          <span className={`w-2 h-2 rounded-full ${activeTab === 'LIVE' ? 'bg-white' : 'bg-blue-500'} animate-pulse`} />
          <span>En direct</span>
          <span
            className={`dz-meta px-2 py-0.5 rounded-full ${
              activeTab === 'LIVE' ? 'bg-white/20 text-white' : 'bg-blue-50 text-blue-700'
            }`}
          >
            {totalLive}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('UPCOMING');
            const first = data.leagues.find((l) => l.matches.some((m) => m.status === 'UPCOMING'));
            if (first) setExpandedLeagueId(first.id);
          }}
          className={`dz-filter-btn ${
            activeTab === 'UPCOMING'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'bg-white text-slate-700 border border-blue-100 hover:bg-blue-50 hover:text-blue-700'
          }`}
        >
          <span>À venir</span>
          <span
            className={`dz-meta px-2 py-0.5 rounded-full ${
              activeTab === 'UPCOMING' ? 'bg-white/20 text-white' : 'bg-blue-50 text-blue-700'
            }`}
          >
            {totalUpcoming}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('FINISHED');
            const first = data.leagues.find((l) => l.matches.some((m) => m.status === 'FINISHED'));
            if (first) setExpandedLeagueId(first.id);
          }}
          className={`dz-filter-btn ${
            activeTab === 'FINISHED'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'bg-white text-slate-700 border border-blue-100 hover:bg-blue-50 hover:text-blue-700'
          }`}
        >
          <span>Terminés</span>
          <span
            className={`dz-meta px-2 py-0.5 rounded-full ${
              activeTab === 'FINISHED' ? 'bg-white/20 text-white' : 'bg-blue-50 text-blue-700'
            }`}
          >
            {totalFinished}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('ALL');
            if (data.leagues.length > 0) setExpandedLeagueId(data.leagues[0].id);
          }}
          className={`dz-filter-btn ${
            activeTab === 'ALL'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'bg-white text-slate-700 border border-blue-100 hover:bg-blue-50 hover:text-blue-700'
          }`}
        >
          <span>Tous</span>
          <span
            className={`dz-meta px-2 py-0.5 rounded-full ${
              activeTab === 'ALL' ? 'bg-white/20 text-white' : 'bg-blue-50 text-blue-700'
            }`}
          >
            {totalAll}
          </span>
        </button>
      </div>

      {/* 6. Info correspondance 1xBet */}
      <div className="flex items-center justify-between px-1 dz-meta text-slate-600">
        <span className="flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-blue-600" />
          <span>Chaque match porte son ID officiel 1xBet</span>
        </span>
        <span className="text-blue-700">Mise à jour 24h/24</span>
      </div>

      {/* 7. Liste Accordéon des Ligues FIFA */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="dz-match-card py-14 text-center space-y-3 bg-white border border-blue-100">
            <div className="w-9 h-9 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin mx-auto" />
            <p className="dz-body text-slate-600">Synchronisation des matchs FIFA en cours...</p>
          </div>
        ) : filteredLeagues.length === 0 ? (
          <div className="dz-match-card p-8 text-center bg-white border border-blue-100 space-y-3">
            <p className="dz-body text-slate-700">
              Aucun match FIFA ne correspond aux filtres pour le moment.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCategoryFilter('ALL');
                setActiveTab('ALL');
              }}
              className="dz-secondary-btn bg-blue-600 hover:bg-blue-700 text-white"
            >
              Afficher tous les matchs FIFA
            </button>
          </div>
        ) : (
          filteredLeagues.map((league) => {
            const isExpanded = expandedLeagueId === league.id;

            return (
              <div
                key={league.id}
                className="dz-match-card bg-white border border-blue-100 shadow-xs overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleLeague(league.id)}
                  className="w-full py-3 px-4 flex items-center justify-between text-left hover:bg-blue-50/50 transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-lg shrink-0">{league.flag}</span>
                    <span className="dz-league-title truncate">
                      {league.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-100 tabular-nums">
                      {league.count}
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-blue-500" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="p-3.5 sm:p-4 bg-slate-50/80 border-t border-blue-100 grid grid-cols-1 md:grid-cols-2 gap-4">
                    {league.matches.map((match, matchIdx) => {
                      const hasCopied = copiedId === match.oneXBetId;
                      const isLive = match.status === 'LIVE';
                      const isFinished = match.status === 'FINISHED';
                      const countdownText = formatFifaCountdown(match);
                      const formatLabel = getFifaFormatLabel(match);

                      const oddV1 = match.odds.v1 && match.odds.v1 > 1 ? match.odds.v1.toFixed(2) : '—';
                      const oddVx = match.odds.vx && match.odds.vx > 1 ? match.odds.vx.toFixed(2) : '—';
                      const oddV2 = match.odds.v2 && match.odds.v2 > 1 ? match.odds.v2.toFixed(2) : '—';

                      return (
                        <motion.article
                          key={match.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: Math.min(matchIdx * 0.03, 0.16), duration: 0.22 }}
                          className="dz-match-card bg-white p-5 border border-blue-100 shadow-xs space-y-4 hover:border-blue-300 hover:shadow-md"
                        >
                          {/* En-tête : ligue + statut + ID 1xBet */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-base shrink-0">{match.leagueFlag}</span>
                              <span className="dz-competition text-blue-700 truncate">
                                {match.leagueName}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`dz-status-label px-2.5 py-0.5 rounded-full ${
                                  isLive
                                    ? 'bg-blue-600 text-white'
                                    : isFinished
                                    ? 'bg-slate-100 text-slate-700'
                                    : 'bg-blue-50 text-blue-700 border border-blue-100'
                                }`}
                              >
                                {isLive && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                                )}
                                <span>{isLive ? 'En direct' : isFinished ? 'Terminé' : 'À venir'}</span>
                              </span>

                              {match.oneXBetId && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyOneXBetId(match.oneXBetId!)}
                                  className="dz-meta flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-slate-700 transition"
                                  title="Copier le numéro du match 1xBet"
                                >
                                  <span>#{match.oneXBetId}</span>
                                  {hasCopied ? (
                                    <Check className="w-3 h-3 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3 h-3 opacity-60" />
                                  )}
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Équipes + logos + heure / score */}
                          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-1">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-11 h-11 rounded-2xl bg-slate-50 border border-blue-100 shrink-0 flex items-center justify-center p-1.5">
                                {match.team1Logo ? (
                                  <img
                                    src={match.team1Logo}
                                    alt={match.team1}
                                    className="w-full h-full object-contain"
                                  />
                                ) : (
                                  <span className="dz-meta text-blue-700">
                                    {match.team1.slice(0, 2).toUpperCase()}
                                  </span>
                                )}
                              </div>
                              <span className="dz-team-name text-slate-900 truncate">
                                {match.team1}
                              </span>
                            </div>

                            <div className="shrink-0 px-3 py-2 rounded-2xl bg-blue-50/70 border border-blue-100 min-w-[74px] flex flex-col items-center justify-center">
                              {match.score ? (
                                <>
                                  <span className="dz-score text-blue-700">
                                    {match.score.t1} - {match.score.t2}
                                  </span>
                                  <span className="dz-meta text-slate-600 mt-1">
                                    {match.startTime}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span className="dz-score-vs text-blue-700">
                                    VS
                                  </span>
                                  <span className="dz-meta text-slate-600 mt-1">
                                    {match.startTime}
                                  </span>
                                </>
                              )}
                            </div>

                            <div className="flex items-center justify-end gap-3 min-w-0 text-right">
                              <span className="dz-team-name text-slate-900 truncate">
                                {match.team2}
                              </span>
                              <div className="w-11 h-11 rounded-2xl bg-slate-50 border border-blue-100 shrink-0 flex items-center justify-center p-1.5">
                                {match.team2Logo ? (
                                  <img
                                    src={match.team2Logo}
                                    alt={match.team2}
                                    className="w-full h-full object-contain"
                                  />
                                ) : (
                                  <span className="dz-meta text-blue-700">
                                    {match.team2.slice(0, 2).toUpperCase()}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Infos générales : horaire & format */}
                          <div className="flex items-center justify-between gap-2 dz-meta text-slate-600 bg-slate-50 rounded-2xl px-3.5 py-2.5 border border-slate-100">
                            <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                              <Clock className="w-4 h-4 text-blue-500 shrink-0" />
                              <span className="truncate">{countdownText}</span>
                            </span>
                            <span className="text-blue-700 shrink-0">
                              {formatLabel}
                            </span>
                          </div>

                          {/* Cotes 1X2 neutres (données réelles uniquement) */}
                          <div className="grid grid-cols-3 gap-2.5">
                            <div className="dz-odd-cell bg-slate-50 border border-slate-200">
                              <span className="dz-stat-label text-slate-500">V1</span>
                              <span className="dz-stat-value text-slate-900">
                                {oddV1}
                              </span>
                            </div>

                            <div className="dz-odd-cell bg-slate-50 border border-slate-200">
                              <span className="dz-stat-label text-slate-500">X</span>
                              <span className="dz-stat-value text-slate-900">
                                {oddVx}
                              </span>
                            </div>

                            <div className="dz-odd-cell bg-slate-50 border border-slate-200">
                              <span className="dz-stat-label text-slate-500">V2</span>
                              <span className="dz-stat-value text-slate-900">
                                {oddV2}
                              </span>
                            </div>
                          </div>

                          {/* Grand bouton bleu ANALYSE */}
                          <button
                            type="button"
                            onClick={() => openMatchAnalysis(match.id)}
                            className="dz-analyse-btn w-full bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
                          >
                            <BarChart3 className="w-5 h-5" />
                            <span>ANALYSE</span>
                          </button>
                        </motion.article>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Note d'information */}
      <div className="dz-match-card bg-blue-50/70 p-5 border border-blue-200 space-y-1.5">
        <div className="dz-card-title flex items-center gap-2 text-blue-800">
          <ShieldCheck className="w-4 h-4 text-blue-600" />
          <span>Flux officiel FIFA 1xBet / BetB2B</span>
        </div>
        <p className="dz-body text-slate-700">
          Toutes les rencontres affichées proviennent directement des serveurs eSports de 1xBet. Utilisez le bouton{' '}
          <span className="text-blue-700">ANALYSE</span> pour consulter les pronostics IA, probabilités et scores exacts de chaque match.
        </p>
      </div>

      <BetSlipReceiptModal
        receipt={activeReceipt}
        isOpen={Boolean(activeReceipt)}
        onClose={() => setActiveReceipt(null)}
      />
    </div>
  );
};
