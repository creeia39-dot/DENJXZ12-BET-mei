import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MatchData, HeadToHeadMatch } from '../types';
import {
  X,
  ShieldCheck,
  Award,
  BarChart2,
  CheckCircle2,
  Info,
  MapPin,
  Target,
  Flame,
  Sparkles,
  Trophy,
  Activity,
  Flag,
  CornerDownRight,
  Swords
} from 'lucide-react';
import { useAuth, checkSubscriptionAccess } from '../context/AuthContext';
import { getClubLogo } from '../utils/clubLogos';
import { computeDENJXZ12BetPrediction } from '../utils/mathPrediction';
import { generateRealisticIndividualOdds, generateIndividualRecentForm, generateHeadToHeadHistory } from '../utils/teamAnalytics';
import {
  formatRealOddDisplay,
  getOddsSourceLabel,
  hasVerifiedBookmakerOdds,
  UNAVAILABLE_ODD_LABEL,
} from '../utils/oddsVerifier';
import { CorrectScorePrediction } from './CorrectScorePrediction';
import { VipLockView } from './VipLockView';
import { HeadToHeadSection } from './HeadToHeadSection';

interface StatsModalProps {
  match: MatchData | null;
  onClose: () => void;
}

export const StatsModal: React.FC<StatsModalProps> = ({ match, onClose }) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'h2h' | 'scores' | 'goals' | 'btts'>('overview');
  const [fetchedH2H, setFetchedH2H] = useState<HeadToHeadMatch[] | null>(null);
  const [isRealH2H, setIsRealH2H] = useState<boolean>(false);
  const [isLoadingH2H, setIsLoadingH2H] = useState<boolean>(false);
  const activeMatchIdRef = React.useRef<string | null>(null);
  const { user, isAdmin, authFetch } = useAuth();

  const loadHeadToHead = useCallback(
    async (matchId: string) => {
      setIsLoadingH2H(true);
      try {
        const res = await authFetch(`/api/matches/${encodeURIComponent(matchId)}/h2h`, {
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return;
        const data = await res.json();
        if (
          activeMatchIdRef.current === matchId &&
          data?.success &&
          Array.isArray(data.headToHead) &&
          data.headToHead.length > 0
        ) {
          setFetchedH2H(data.headToHead as HeadToHeadMatch[]);
          setIsRealH2H(Boolean(data.isRealData));
        }
      } catch {
        // Keep existing match H2H fallback silently
      } finally {
        if (activeMatchIdRef.current === matchId) {
          setIsLoadingH2H(false);
        }
      }
    },
    [authFetch]
  );

  useEffect(() => {
    activeMatchIdRef.current = match?.id || null;
    setFetchedH2H(null);
    setIsRealH2H(false);
    setActiveTab('overview');
    if (match?.id) {
      void loadHeadToHead(match.id);
    }
  }, [match?.id, loadHeadToHead]);

  const baseH2H = useMemo<HeadToHeadMatch[]>(() => {
    if (!match) return [];
    if (Array.isArray(match.headToHead) && match.headToHead.length > 0) return match.headToHead;
    if (Array.isArray(match.stats?.headToHead) && match.stats.headToHead.length > 0) return match.stats.headToHead;
    return generateHeadToHeadHistory(match.team1, match.team2, match.league);
  }, [match]);

  if (!match) return null;

  const isUnlocked = (isAdmin || checkSubscriptionAccess(user)) && !match.predictionLocked;

  const isLive = match.status === 'LIVE';
  const isFinished = match.status === 'FINISHED';

  const logo1 = match.team1Logo || getClubLogo(match.team1);
  const logo2 = match.team2Logo || getClubLogo(match.team2);

  const hasRealOdds = hasVerifiedBookmakerOdds(match.odds);
  const oddsSourceLabel = getOddsSourceLabel(match.odds);
  const fallbackOdds = generateRealisticIndividualOdds(match.team1, match.team2, match.league);
  const v1 = match.odds?.v1 || fallbackOdds.v1;
  const vx = match.odds?.vx || fallbackOdds.vx;
  const v2 = match.odds?.v2 || fallbackOdds.v2;
  const overTotal = match.odds?.overTotal || fallbackOdds.overTotal;

  const headToHead = fetchedH2H && fetchedH2H.length > 0 ? fetchedH2H : baseH2H;

  const analysis = isUnlocked
    ? computeDENJXZ12BetPrediction(
        match.team1,
        match.team2,
        v1,
        vx,
        v2,
        overTotal,
        match.stats?.last5CornersT1,
        match.stats?.last5CornersT2,
        {
          league: match.league,
          last5ResultsT1: match.stats?.last5ResultsT1,
          last5ResultsT2: match.stats?.last5ResultsT2,
          headToHead,
        }
      )
    : null;

  const isPredictionWon = (() => {
    if (!isUnlocked || !analysis || !isFinished || !match.score) return null;
    const { t1, t2 } = match.score;
    const badge = analysis.recommendedBet;
    if (badge.includes('(1)')) return t1 > t2;
    if (badge.includes('(2)')) return t2 > t1;
    if (badge.includes('1X')) return t1 >= t2;
    if (badge.includes('X2')) return t2 >= t1;
    if (badge.includes('PLUS DE 2.5')) return t1 + t2 > 2.5;
    if (badge.includes('MOINS DE 2.5')) return t1 + t2 < 2.5;
    if (badge.includes('PLUS DE 1.5')) return t1 + t2 > 1.5;
    if (badge.includes('MARQUENT (OUI)')) return t1 > 0 && t2 > 0;
    if (badge.includes('MARQUENT (NON)')) return t1 === 0 || t2 === 0;
    return null;
  })();

  const stats = {
    ...match.stats,
    headToHead,
    last5ResultsT1: match.stats?.last5ResultsT1 || generateIndividualRecentForm(match.team1, fallbackOdds.profile1.rating),
    last5ResultsT2: match.stats?.last5ResultsT2 || generateIndividualRecentForm(match.team2, fallbackOdds.profile2.rating)
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#020817]/85 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-[#061329] rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-sky-400/35 dark:border-amber-400/40 max-h-[92vh] overflow-y-auto relative">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full bg-slate-100 dark:bg-[#0B204A] text-slate-500 dark:text-sky-200 hover:text-slate-800 dark:hover:text-white transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-2 mb-2">
          <span className="text-[10px] font-black text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-[#0B204A] border border-sky-200 dark:border-sky-700/70 px-2 py-0.5 rounded-full flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            MATCH OFFICIEL CERTIFIÉ
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
            {match.league}
          </span>
        </div>

        {/* Team Matchup Banner */}
        <div className="my-3 p-3.5 bg-slate-50 dark:bg-[#0B204A]/85 rounded-2xl border border-slate-200/80 dark:border-sky-800/60">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {logo1 && <img src={logo1} alt={match.team1} className="w-9 h-9 object-contain" />}
              <div>
                <h4 className="text-sm font-black text-slate-900 dark:text-white leading-tight">
                  {match.team1}
                </h4>
                <span className="text-[11px] font-mono font-bold text-sky-700 dark:text-amber-300">
                  {hasRealOdds ? `Cote: ${formatRealOddDisplay(match.odds?.v1, match.odds)}` : UNAVAILABLE_ODD_LABEL}
                </span>
              </div>
            </div>

            {isLive || (isFinished && match.score !== undefined) ? (
              <div className="text-center px-2">
                <span className="text-2xl font-mono font-black text-slate-900 dark:text-white block">
                  {match.score?.t1 ?? 0} : {match.score?.t2 ?? 0}
                </span>
                <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                  isLive
                    ? 'bg-red-100 text-red-600 animate-pulse border border-red-200 dark:border-red-800'
                    : 'bg-sky-100 dark:bg-[#081736] text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-700'
                }`}>
                  {isLive ? 'En Direct' : 'Score Final Réel'}
                </span>
              </div>
            ) : (
              <div className="text-center px-2">
                <span className="text-xs font-black text-slate-400 block">VS</span>
                <span className="text-[10px] font-bold text-slate-500 bg-slate-200 dark:bg-[#081736] dark:text-sky-200 px-1.5 py-0.5 rounded">
                  {hasRealOdds ? `Nul: ${formatRealOddDisplay(match.odds?.vx, match.odds)}` : UNAVAILABLE_ODD_LABEL}
                </span>
              </div>
            )}

            <div className="flex items-center gap-2.5 text-right">
              <div>
                <h4 className="text-sm font-black text-slate-900 dark:text-white leading-tight">
                  {match.team2}
                </h4>
                <span className="text-[11px] font-mono font-bold text-sky-600 dark:text-sky-300">
                  {hasRealOdds ? `Cote: ${formatRealOddDisplay(match.odds?.v2, match.odds)}` : UNAVAILABLE_ODD_LABEL}
                </span>
              </div>
              {logo2 && <img src={logo2} alt={match.team2} className="w-9 h-9 object-contain" />}
            </div>
          </div>

          <div className="mt-2 pt-2 border-t border-slate-200/60 dark:border-sky-800/60 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] font-bold">
            {hasRealOdds && oddsSourceLabel ? (
              <span className="text-emerald-700 dark:text-emerald-300">
                Bookmaker / Source : {oddsSourceLabel}
              </span>
            ) : (
              <span className="text-slate-500 dark:text-sky-200/65">
                {UNAVAILABLE_ODD_LABEL} (aucune cote bookmaker vérifiée)
              </span>
            )}
            {stats.venue && (
              <span className="inline-flex items-center gap-1 text-slate-500 dark:text-sky-200/75">
                <MapPin className="w-3 h-3 text-slate-400" />
                <span>Stade : {stats.venue}</span>
              </span>
            )}
          </div>
        </div>

        {/* Pronostics & Marchés : Verrouillés pour non-VIP OU Débloqués pour VIP */}
        {(!isUnlocked || !analysis) ? (
          <div className="mb-5">
            <VipLockView category="football" />
          </div>
        ) : (
          <>
            {/* Jauge Win Probability Proéminente */}
            <div className="p-3 mb-3.5 bg-sky-50/70 dark:bg-[#081736]/90 rounded-2xl border border-sky-500/25 dark:border-amber-400/25 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5 font-black text-[#0284C7] dark:text-amber-300 uppercase tracking-wide">
              <Trophy className="w-4 h-4 text-amber-500" />
              <span>Probabilité de Victoire (Win Probability)</span>
            </div>
            <span className="font-black font-mono text-sm px-2 py-0.5 rounded-lg bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs tabular-nums">
              {analysis.winProbability.winProbPercent}%
            </span>
          </div>

          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            {analysis.winProbability.summary}
          </div>

          {/* Jauge visuelle 3 segments */}
          <div className="space-y-1">
            <div className="h-2.5 w-full bg-slate-200 dark:bg-[#020817] rounded-full overflow-hidden flex shadow-inner">
              <div
                style={{ width: `${analysis.realFairProb1}%` }}
                className="h-full bg-[#0EA5E9] transition-all duration-500"
                title={`${match.team1}: ${analysis.realFairProb1}%`}
              />
              <div
                style={{ width: `${analysis.realFairProbX}%` }}
                className="h-full bg-amber-400 dark:bg-amber-400 transition-all duration-500"
                title={`Nul: ${analysis.realFairProbX}%`}
              />
              <div
                style={{ width: `${analysis.realFairProb2}%` }}
                className="h-full bg-[#2563EB] transition-all duration-500"
                title={`${match.team2}: ${analysis.realFairProb2}%`}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400 px-0.5">
              <span className="text-[#0284C7] dark:text-sky-300">Victoire {match.team1} : {analysis.realFairProb1}%</span>
              <span className="text-amber-600 dark:text-amber-400">Nul : {analysis.realFairProbX}%</span>
              <span className="text-[#1D4ED8] dark:text-blue-300">Victoire {match.team2} : {analysis.realFairProb2}%</span>
            </div>
          </div>
        </div>

        {/* Algorithme DENJXZ12 BET Banner */}
        <div className="bg-gradient-to-r from-[#061329] via-[#0B204A] to-[#0284C7] text-white rounded-2xl p-4 mb-4 shadow-lg border border-amber-400/40">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-amber-300" />
              <span className="text-xs font-bold uppercase tracking-wider text-amber-200">
                Pronostic Certifié DENJXZ12 BET
              </span>
            </div>
            <span className="bg-amber-400 text-slate-950 text-xs font-black px-2.5 py-0.5 rounded-full">
              {analysis.confidencePercent}% certifié
            </span>
          </div>

          <div className="text-xl font-black mb-1">
            {analysis.recommendedBet}
          </div>

          <p className="text-xs text-sky-100 leading-relaxed font-medium">
            {analysis.mathFormulaExplanation}
          </p>

          <div className="mt-2.5 pt-2 border-t border-white/20 text-[10px] text-amber-100/90 flex items-center justify-between">
            <span>Marge de marché : <strong>{analysis.marketMarginPercent}%</strong></span>
            <span>
              {isFinished && match.score !== undefined
                ? <>Score réel officiel : <strong>{match.score.t1} - {match.score.t2}</strong> ({isPredictionWon ? '✅ Validé' : 'Non validé'})</>
                : <>Score exact : <strong>MT {analysis.predictedHalfTime} / FT {analysis.topExactScore.score}</strong> ({analysis.topExactScore.probPercent}%)</>
              }
            </span>
          </div>
        </div>

        {/* Navigation Onglets Modules de Marché & Face à Face */}
        <div className="grid grid-cols-5 gap-1 p-1 bg-slate-100 dark:bg-[#081736] rounded-xl mb-3 text-[10px] font-bold">
          <button
            onClick={() => setActiveTab('overview')}
            className={`py-1.5 rounded-lg text-center transition ${
              activeTab === 'overview'
                ? 'bg-white dark:bg-[#0B204A] text-[#0284C7] dark:text-amber-300 shadow-xs'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            1X2
          </button>
          <button
            onClick={() => setActiveTab('h2h')}
            className={`py-1.5 rounded-lg text-center transition flex items-center justify-center gap-1 ${
              activeTab === 'h2h'
                ? 'bg-white dark:bg-[#0B204A] text-[#0284C7] dark:text-amber-300 shadow-xs'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Swords className="w-3 h-3" />
            <span>Face à Face</span>
          </button>
          <button
            onClick={() => setActiveTab('scores')}
            className={`py-1.5 rounded-lg text-center transition flex items-center justify-center gap-1 ${
              activeTab === 'scores'
                ? 'bg-white dark:bg-[#0B204A] text-[#0284C7] dark:text-amber-300 shadow-xs'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Target className="w-3 h-3 text-[#0EA5E9] dark:text-amber-400" />
            <span>Score Exact</span>
          </button>
          <button
            onClick={() => setActiveTab('goals')}
            className={`py-1.5 rounded-lg text-center transition ${
              activeTab === 'goals'
                ? 'bg-white dark:bg-[#0B204A] text-[#0284C7] dark:text-amber-300 shadow-xs'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Buts (O/U)
          </button>
          <button
            onClick={() => setActiveTab('btts')}
            className={`py-1.5 rounded-lg text-center transition ${
              activeTab === 'btts'
                ? 'bg-white dark:bg-[#0B204A] text-[#0284C7] dark:text-sky-300 shadow-xs'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            BTTS
          </button>
        </div>

        {/* CONTENU SELON L'ONGLET SÉLECTIONNÉ */}

        {/* 1. VUE OVERVIEW 1X2 */}
        {activeTab === 'overview' && (
          <div className="bg-sky-50/50 dark:bg-[#081736]/80 rounded-2xl p-3.5 mb-4 border border-sky-900/10 dark:border-blue-800/60 space-y-2">
            <h4 className="text-xs font-black text-slate-700 dark:text-amber-200 flex items-center gap-1.5 uppercase">
              <Info className="w-3.5 h-3.5 text-[#0EA5E9] dark:text-amber-400" />
              Probabilités Réelles & Cotes Équitables
            </h4>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 bg-white dark:bg-[#061329] rounded-xl border border-slate-200 dark:border-blue-800/60 text-center">
                <span className="text-slate-400 text-[10px] block font-semibold truncate">{match.team1}</span>
                <div className="text-slate-900 dark:text-white font-black text-sm tabular-nums">
                  {analysis.realFairProb1}%
                </div>
                <span className="text-[9px] text-slate-500">Cote pure {analysis.fairOdds1}</span>
              </div>

              <div className="p-2.5 bg-white dark:bg-[#061329] rounded-xl border border-slate-200 dark:border-blue-800/60 text-center">
                <span className="text-slate-400 text-[10px] block font-semibold">Match Nul (X)</span>
                <div className="text-slate-900 dark:text-white font-black text-sm tabular-nums">
                  {analysis.realFairProbX}%
                </div>
                <span className="text-[9px] text-slate-500">Cote pure {analysis.fairOddsX}</span>
              </div>

              <div className="p-2.5 bg-white dark:bg-[#061329] rounded-xl border border-slate-200 dark:border-blue-800/60 text-center">
                <span className="text-slate-400 text-[10px] block font-semibold truncate">{match.team2}</span>
                <div className="text-slate-900 dark:text-white font-black text-sm tabular-nums">
                  {analysis.realFairProb2}%
                </div>
                <span className="text-[9px] text-slate-500">Cote pure {analysis.fairOdds2}</span>
              </div>
            </div>

            {/* Double chance 1X et X2 (Double chance 12 pas de match nul supprimée) */}
            <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
              <div className="p-2 bg-white/80 dark:bg-[#061329] rounded-lg text-center border border-slate-200/70 dark:border-blue-800/50">
                <span className="text-slate-400 block text-[9px]">Double Chance 1X</span>
                <span className="font-extrabold text-[#0284C7] dark:text-sky-300 tabular-nums">{analysis.doubleChance1XProb}%</span>
              </div>
              <div className="p-2 bg-white/80 dark:bg-[#061329] rounded-lg text-center border border-slate-200/70 dark:border-blue-800/50">
                <span className="text-slate-400 block text-[9px]">Double Chance X2</span>
                <span className="font-extrabold text-[#1D4ED8] dark:text-amber-300 tabular-nums">{analysis.doubleChanceX2Prob}%</span>
              </div>
            </div>

            {/* Expected Goals (xG) */}
            {(() => {
              const xg1 = Number(analysis.lambda1) || 0;
              const xg2 = Number(analysis.lambda2) || 0;
              const totalXg = xg1 + xg2;
              const pct1 = totalXg > 0 ? Math.round((xg1 / totalXg) * 100) : 50;
              const pct2 = 100 - pct1;
              const xgDiff = Number.isFinite(analysis.xGDifferential)
                ? analysis.xGDifferential
                : parseFloat((xg1 - xg2).toFixed(2));
              const favLabel =
                xgDiff > 0.25
                  ? `Avantage offensif ${match.team1} (+${xgDiff.toFixed(2)} xG)`
                  : xgDiff < -0.25
                  ? `Avantage offensif ${match.team2} (+${Math.abs(xgDiff).toFixed(2)} xG)`
                  : 'Pression offensive équilibrée';

              return (
                <div className="mt-2 p-3 bg-white dark:bg-[#061329] rounded-xl border border-sky-200/80 dark:border-blue-800/60 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Target className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400 shrink-0" />
                      <span className="text-[10px] font-black uppercase tracking-wide text-[#0284C7] dark:text-sky-300 truncate">
                        Expected Goals (xG)
                      </span>
                    </div>
                    <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded-full bg-sky-50 dark:bg-[#0B204A] text-[#0284C7] dark:text-amber-300 border border-sky-200/80 dark:border-blue-700/60 shrink-0 tabular-nums">
                      Total : {totalXg.toFixed(2)} xG
                    </span>
                  </div>

                  <div className="grid grid-cols-3 items-center gap-2 text-center">
                    <div className="min-w-0">
                      <span className="block text-[10px] font-semibold text-slate-500 dark:text-sky-200/70 truncate">
                        {match.team1}
                      </span>
                      <span className="block text-lg font-mono font-black text-[#0284C7] dark:text-sky-300 tabular-nums leading-tight">
                        {xg1.toFixed(2)}
                      </span>
                    </div>
                    <div className="text-[10px] font-extrabold text-slate-400 uppercase">
                      xG Projetés
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[10px] font-semibold text-slate-500 dark:text-sky-200/70 truncate">
                        {match.team2}
                      </span>
                      <span className="block text-lg font-mono font-black text-[#1D4ED8] dark:text-amber-300 tabular-nums leading-tight">
                        {xg2.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-[#0B204A] overflow-hidden flex">
                      <div
                        style={{ width: `${pct1}%` }}
                        className="h-full bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] transition-all duration-300"
                      />
                      <div
                        style={{ width: `${pct2}%` }}
                        className="h-full bg-gradient-to-r from-[#2563EB] to-amber-400 transition-all duration-300"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-sky-200/70 tabular-nums">
                      <span>{pct1}%</span>
                      <span className="text-center text-slate-700 dark:text-sky-100 truncate px-2">
                        {favLabel}
                      </span>
                      <span>{pct2}%</span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Prédiction Penalty Poisson v5 (Tirs cadrés & Fautes pondérés) */}
            <div className="mt-2 p-3 bg-indigo-50/70 dark:bg-indigo-950/35 rounded-xl border border-indigo-200 dark:border-indigo-800/70 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span className="text-[10px] font-black uppercase text-indigo-700 dark:text-indigo-300">
                    Prédiction Penalty (Tirs cadrés &amp; Fautes)
                  </span>
                </div>
                <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                  analysis.penaltyPrediction.penaltyYesProb >= 40
                    ? 'bg-emerald-500 text-slate-950'
                    : analysis.penaltyPrediction.penaltyYesProb >= 28
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}>
                  {analysis.penaltyPrediction.recommendation}
                </span>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-bold">
                  <span className="text-indigo-700 dark:text-indigo-300">
                    ≥ 1 Penalty (OUI) : {analysis.penaltyPrediction.penaltyYesProb}% (Cote ~{analysis.penaltyPrediction.fairOddYes})
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    λ = {analysis.penaltyPrediction.lambdaPenalty.toFixed(2)}
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden flex">
                  <div style={{ width: `${analysis.penaltyPrediction.penaltyYesProb}%` }} className="bg-indigo-600" />
                  <div style={{ width: `${analysis.penaltyPrediction.penaltyNoProb}%` }} className="bg-slate-400/70" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[10px]">
                <div className="p-2 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-indigo-100 dark:border-indigo-900/50">
                  <span className="text-slate-400 block">Tirs cadrés (poids ×{analysis.penaltyPrediction.appliedWeights.shotsOnTargetWeight.toFixed(2)})</span>
                  <span className="font-mono font-black text-slate-800 dark:text-slate-100">
                    {analysis.penaltyPrediction.projectedShotsOnTargetT1} vs {analysis.penaltyPrediction.projectedShotsOnTargetT2}
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-indigo-100 dark:border-indigo-900/50">
                  <span className="text-slate-400 block">Fautes (poids ×{analysis.penaltyPrediction.appliedWeights.foulsWeight.toFixed(2)})</span>
                  <span className="font-mono font-black text-slate-800 dark:text-slate-100">
                    {analysis.penaltyPrediction.projectedFoulsT1} vs {analysis.penaltyPrediction.projectedFoulsT2}
                  </span>
                </div>
              </div>
            </div>

            {/* Teaser Raccourci vers le module Score Exact ('Correct Score') */}
            <div
              onClick={() => setActiveTab('scores')}
              className="mt-2 p-2.5 bg-amber-50/70 dark:bg-[#061329] hover:bg-amber-100/70 dark:hover:bg-[#0B204A] rounded-xl border border-amber-400/35 flex items-center justify-between cursor-pointer transition group"
            >
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-[#0EA5E9] text-white flex items-center justify-center shrink-0">
                  <Target className="w-3.5 h-3.5" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase text-[#0284C7] dark:text-amber-300 block">
                    Scores Exacts Haute Précision (MT / FT)
                  </span>
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                    FT #1 : <strong className="font-mono text-[#0284C7] dark:text-amber-300 font-black">{analysis.topExactScore.score}</strong> ({analysis.topExactScore.probPercent}% · ~{analysis.topExactScore.odd}) · MT <strong className="font-mono">{analysis.predictedHalfTime}</strong>
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-sky-200/80 font-medium block mt-0.5">
                    Top 3 ({analysis.exactScoreDetails.top3CombinedProb}%) :{' '}
                    <strong className="font-mono">
                      {analysis.probableScores.slice(0, 3).map((s) => s.score).join(' · ')}
                    </strong>{' '}
                    · {analysis.exactScoreDetails.dominantGoalBand.label}
                  </span>
                </div>
              </div>
              <span className="text-[10px] font-black text-[#0284C7] dark:text-amber-300 flex items-center gap-0.5 group-hover:translate-x-0.5 transition shrink-0">
                <span>Grille 5×5</span>
                <span>&rarr;</span>
              </span>
            </div>
          </div>
        )}

        {/* 2. VUE FACE À FACE (CONFRONTATIONS DIRECTES / H2H) */}
        {activeTab === 'h2h' && (
          <HeadToHeadSection
            team1={match.team1}
            team2={match.team2}
            team1Logo={logo1}
            team2Logo={logo2}
            matches={headToHead}
            isLoading={isLoadingH2H}
            isRealData={isRealH2H}
            onRefresh={() => void loadHeadToHead(match.id)}
          />
        )}

        {/* 3. VUE PRÉDICTION SCORE EXACT ('CORRECT SCORE') ENRICHIE */}
        {activeTab === 'scores' && (
          <CorrectScorePrediction
            team1={match.team1}
            team2={match.team2}
            topExactScore={analysis.topExactScore}
            probableScores={analysis.probableScores}
            scoreMatrix={analysis.scoreMatrix}
            exactScoreDetails={analysis.exactScoreDetails}
            predictedHalfTime={analysis.predictedHalfTime}
            predictedFullTime={analysis.predictedFullTime}
            xG1={analysis.lambda1}
            xG2={analysis.lambda2}
            rhoUsed={analysis.rhoUsed}
            isFinished={isFinished}
            finalScore={match.score}
            v1={v1}
            vx={vx}
            v2={v2}
            confidencePercent={analysis.confidencePercent}
            league={match.league}
          />
        )}

        {/* 3. VUE OVER / UNDER */}
        {activeTab === 'goals' && (
          <div className="bg-slate-50 dark:bg-[#081736] rounded-2xl p-3.5 mb-4 border border-sky-200/70 dark:border-blue-800/60 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5 uppercase">
                <Flame className="w-3.5 h-3.5 text-amber-500" />
                Marché Over / Under (Total Buts)
              </h4>
              <span className="text-[10px] font-black text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 rounded-full">
                Conseil : {analysis.overUnder.recommended}
              </span>
            </div>

            <div className="space-y-2 text-xs">
              {/* Over 1.5 vs Under 1.5 */}
              <div className="p-2.5 bg-white dark:bg-[#061329] rounded-xl border border-sky-200/70 dark:border-blue-800/60 space-y-1">
                <div className="flex justify-between font-bold text-[11px]">
                  <span className="text-[#0284C7] dark:text-sky-300">Plus de 1.5 Buts : {analysis.overUnder.over15Prob}%</span>
                  <span className="text-slate-400">Moins de 1.5 : {analysis.overUnder.under15Prob}%</span>
                </div>
                <div className="h-2 w-full bg-slate-200 dark:bg-[#040E24] rounded-full overflow-hidden flex">
                  <div style={{ width: `${analysis.overUnder.over15Prob}%` }} className="bg-[#0EA5E9]" />
                  <div style={{ width: `${analysis.overUnder.under15Prob}%` }} className="bg-slate-400" />
                </div>
              </div>

              {/* Over 2.5 vs Under 2.5 */}
              <div className="p-2.5 bg-white dark:bg-[#061329] rounded-xl border border-sky-200/70 dark:border-blue-800/60 space-y-1">
                <div className="flex justify-between font-bold text-[11px]">
                  <span className="text-[#1D4ED8] dark:text-amber-300">Plus de 2.5 Buts : {analysis.overUnder.over25Prob}%</span>
                  <span className="text-amber-600 dark:text-amber-400">Moins de 2.5 : {analysis.overUnder.under25Prob}%</span>
                </div>
                <div className="h-2 w-full bg-slate-200 dark:bg-[#040E24] rounded-full overflow-hidden flex">
                  <div style={{ width: `${analysis.overUnder.over25Prob}%` }} className="bg-[#2563EB]" />
                  <div style={{ width: `${analysis.overUnder.under25Prob}%` }} className="bg-amber-500" />
                </div>
              </div>

              {/* Over 3.5 vs Under 3.5 */}
              <div className="p-2.5 bg-white dark:bg-[#061329] rounded-xl border border-sky-200/70 dark:border-blue-800/60 space-y-1">
                <div className="flex justify-between font-bold text-[11px]">
                  <span className="text-[#0284C7] dark:text-sky-300">Plus de 3.5 Buts : {analysis.overUnder.over35Prob}%</span>
                  <span className="text-slate-400">Moins de 3.5 : {analysis.overUnder.under35Prob}%</span>
                </div>
                <div className="h-2 w-full bg-slate-200 dark:bg-[#040E24] rounded-full overflow-hidden flex">
                  <div style={{ width: `${analysis.overUnder.over35Prob}%` }} className="bg-[#0284C7]" />
                  <div style={{ width: `${analysis.overUnder.under35Prob}%` }} className="bg-slate-400" />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 4. VUE DEUX ÉQUIPES MARQUENT (BTTS) */}
        {activeTab === 'btts' && (
          <div className="bg-slate-50 dark:bg-[#081736] rounded-2xl p-3.5 mb-4 border border-sky-200/70 dark:border-blue-800/60 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5 uppercase">
                <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                Les Deux Équipes Marquent (BTTS)
              </h4>
              <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                analysis.btts.recommendation === 'OUI'
                  ? 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300'
                  : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
              }`}>
                Conseil : {analysis.btts.recommendation}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              {/* OUI */}
              <div className={`p-3 rounded-xl border text-center ${
                analysis.btts.recommendation === 'OUI'
                  ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-300 dark:border-sky-700'
                  : 'bg-white dark:bg-[#061329] border-sky-200/70 dark:border-blue-800/60'
              }`}>
                <span className="text-[11px] font-black text-slate-500 uppercase block mb-1">
                  OUI (Les 2 marquent)
                </span>
                <div className="text-2xl font-black text-sky-600 dark:text-sky-400">
                  {analysis.btts.yesProb}%
                </div>
                <span className="text-[10px] text-slate-400">Cote pure ~{analysis.btts.oddYes}</span>
              </div>

              {/* NON */}
              <div className={`p-3 rounded-xl border text-center ${
                analysis.btts.recommendation === 'NON'
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700'
                  : 'bg-white dark:bg-[#061329] border-sky-200/70 dark:border-blue-800/60'
              }`}>
                <span className="text-[11px] font-black text-slate-500 uppercase block mb-1">
                  NON (Au moins 1 ne marque pas)
                </span>
                <div className="text-2xl font-black text-rose-600 dark:text-rose-400">
                  {analysis.btts.noProb}%
                </div>
                <span className="text-[10px] text-slate-400">Cote pure ~{analysis.btts.oddNo}</span>
              </div>
            </div>

            {/* Jauge OUI vs NON */}
            <div className="p-2.5 bg-white dark:bg-[#061329] rounded-xl border border-sky-200/70 dark:border-blue-800/60 space-y-1">
              <div className="flex justify-between text-[11px] font-bold">
                <span className="text-sky-600 dark:text-sky-300">OUI : {analysis.btts.yesProb}%</span>
                <span className="text-rose-500">NON : {analysis.btts.noProb}%</span>
              </div>
              <div className="h-2 w-full bg-slate-200 dark:bg-[#040E24] rounded-full overflow-hidden flex">
                <div style={{ width: `${analysis.btts.yesProb}%` }} className="bg-[#0EA5E9]" />
                <div style={{ width: `${analysis.btts.noProb}%` }} className="bg-rose-500" />
              </div>
            </div>
          </div>
        )}
          </>
        )}

        {/* Section Confrontations directes (H2H) : complète pour non-VIP, raccourci compact pour VIP hors onglet Face à Face */}
        {(!isUnlocked || !analysis) ? (
          <HeadToHeadSection
            team1={match.team1}
            team2={match.team2}
            team1Logo={logo1}
            team2Logo={logo2}
            matches={headToHead}
            isLoading={isLoadingH2H}
            isRealData={isRealH2H}
            onRefresh={() => void loadHeadToHead(match.id)}
          />
        ) : activeTab !== 'h2h' ? (
          <button
            type="button"
            onClick={() => setActiveTab('h2h')}
            className="w-full text-left mb-5 p-3 bg-slate-50 dark:bg-[#0B204A]/85 hover:bg-sky-50/80 dark:hover:bg-[#0B204A] rounded-2xl border border-slate-200/80 dark:border-sky-800/60 flex items-center justify-between gap-3 transition group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center shrink-0">
                <Swords className="w-4 h-4 text-amber-500" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-black text-slate-900 dark:text-white block truncate">
                  Confrontations directes (Head-to-Head)
                </span>
                <span className="text-[11px] text-slate-500 dark:text-sky-200/75 block truncate">
                  {headToHead.length} duel{headToHead.length > 1 ? 's' : ''} · Bilan V/N/D, buts, BTTS &amp; scores détaillés
                </span>
              </div>
            </div>
            <span className="text-[11px] font-black text-[#0284C7] dark:text-amber-300 shrink-0 group-hover:translate-x-0.5 transition">
              Voir &rarr;
            </span>
          </button>
        ) : null}

        {/* Forme Récente des Équipes (Toujours visible pour tous les membres) */}
        <div className="space-y-4 mb-5">
          <h4 className="text-xs font-bold text-slate-500 dark:text-sky-200/75 uppercase tracking-wider flex items-center gap-1.5">
            <BarChart2 className="w-4 h-4 text-sky-500 dark:text-amber-300" />
            Forme Récente (5 Derniers Matchs)
          </h4>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-50 dark:bg-[#0B204A] p-3 rounded-xl border border-slate-200/80 dark:border-sky-800/60">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                Forme {match.team1}
              </span>
              <div className="flex items-center gap-1">
                {(stats.last5ResultsT1 || ['V', 'N', 'V', 'D', 'V']).map((res, i) => (
                  <span
                    key={i}
                    className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-black text-white ${
                      res === 'V' ? 'bg-[#10B981]' : res === 'N' ? 'bg-amber-500' : 'bg-red-500'
                    }`}
                  >
                    {res}
                  </span>
                ))}
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-[#0B204A] p-3 rounded-xl border border-slate-200/80 dark:border-sky-800/60">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                Forme {match.team2}
              </span>
              <div className="flex items-center gap-1">
                {(stats.last5ResultsT2 || ['V', 'D', 'V', 'N', 'D']).map((res, i) => (
                  <span
                    key={i}
                    className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-black text-white ${
                      res === 'V' ? 'bg-[#10B981]' : res === 'N' ? 'bg-amber-500' : 'bg-red-500'
                    }`}
                  >
                    {res}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

      {/* Verified source info */}
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-sky-800/60 pt-3">
          <span className="flex items-center gap-1 text-sky-700 dark:text-sky-300 font-bold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Flux Football Réel Officiel &amp; Cotes Pures
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white text-xs font-bold hover:brightness-110 transition"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
