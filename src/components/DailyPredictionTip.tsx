import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  ShieldCheck,
  Clock,
  Radio,
  Copy,
  Check,
  ChevronRight,
  TrendingUp,
  Flame,
  Info,
  ExternalLink,
  Gamepad2,
  RefreshCw,
  Share2,
  Target,
  CheckCircle2,
  XCircle,
  Lock
} from 'lucide-react';
import { FifaMatch } from '../types';
import { useAuth, checkSubscriptionAccess } from '../context/AuthContext';
import { buildFifaShareText, sharePredictionContent } from '../utils/sharePrediction';
import { evaluatePredictionOutcome } from '../utils/predictionEvaluator';

interface DailyPredictionTipProps {
  onGoToFifaTab?: () => void;
  onSelectCouponMatch?: (match: any) => void;
}

export const DailyPredictionTip: React.FC<DailyPredictionTipProps> = ({
  onGoToFifaTab,
  onSelectCouponMatch
}) => {
  const { user, isAdmin, authFetch } = useAuth();
  const [tip, setTip] = useState<FifaMatch | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);
  const [isShared, setIsShared] = useState<boolean>(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchDailyTip = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/daily-penalty-tip');
      if (res.ok) {
        const data = await res.json();
        if (data.tip) {
          setTip(data.tip);
        } else {
          // Si tip null, fetch tous les fifa-matches
          const allRes = await authFetch('/api/fifa-matches');
          const allData = await allRes.json();
          setTip(allData.dailyPenaltyTip || allData.matches?.[0] || null);
        }
      }
    } catch (err: any) {
      console.warn('Erreur chargement Daily Penalty Tip:', err);
      setError('Impossible de charger le conseil du jour');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDailyTip();
    // Rafraîchir toutes les 45 secondes pour suivre l'évolution des tirs au but
    const timer = setInterval(fetchDailyTip, 45000);
    return () => clearInterval(timer);
  }, [authFetch]);

  const handleCopyOneXBetId = () => {
    if (!tip?.oneXBetId) return;
    navigator.clipboard?.writeText(tip.oneXBetId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleShareTip = async () => {
    if (!tip) return;
    const payload = buildFifaShareText({
      team1: tip.team1,
      team2: tip.team2,
      leagueName: tip.leagueName,
      startTime: tip.startTime,
      status: tip.status,
      score: tip.score,
      marketTitle: tip.prediction.marketTitle,
      predictionTip: tip.prediction.predictionTip,
      odd: tip.prediction.odd,
      confidence: tip.prediction.confidence,
      reasoning: tip.prediction.reasoning,
      oneXBetId: tip.oneXBetId,
    });

    const res = await sharePredictionContent(payload);
    if (res.success) {
      setIsShared(true);
      setShareFeedback(res.method === 'clipboard' ? 'Copié !' : 'Partagé !');
      setTimeout(() => {
        setIsShared(false);
        setShareFeedback(null);
      }, 2500);
    }
  };

  if (isLoading && !tip) {
    return (
      <div className="bg-gradient-to-br from-[#061329] via-[#0B204A] to-[#020817] rounded-3xl p-5 border border-sky-500/30 text-white animate-pulse">
        <div className="h-4 bg-sky-700/40 rounded w-1/3 mb-3"></div>
        <div className="h-6 bg-sky-600/30 rounded w-2/3 mb-4"></div>
        <div className="h-20 bg-sky-900/40 rounded-2xl"></div>
      </div>
    );
  }

  if (!tip) return null;

  const isLocked = !(isAdmin || checkSubscriptionAccess(user)) || Boolean(tip.predictionLocked);
  const isLive = tip.status === 'LIVE';
  const isFinished = tip.status === 'FINISHED';

  const predictionOutcome = !isLocked
    ? evaluatePredictionOutcome(
        tip.prediction.predictionTip,
        tip.score,
        isFinished,
        isLive,
        tip.team1,
        tip.team2
      )
    : null;

  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#061329] via-[#0B204A] to-[#081736] text-white p-5 sm:p-6 shadow-xl border border-amber-400/45">
      {/* Halo décoratif d'arrière-plan */}
      <div className="absolute -right-8 -top-8 w-44 h-44 rounded-full bg-sky-500/20 blur-2xl pointer-events-none" />
      <div className="absolute -left-8 -bottom-8 w-44 h-44 rounded-full bg-amber-400/12 blur-2xl pointer-events-none" />

      <div className="relative z-10 space-y-4">
        {/* Entête avec badge Haute Confiance */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-3 py-1 rounded-full bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white border border-sky-300/45 text-[10px] font-black tracking-wider uppercase flex items-center gap-1.5 shadow-md shadow-sky-900/30">
              <Flame className="w-3.5 h-3.5 fill-current text-amber-300" />
              <span>DENJXZ12 AI · CONSEIL DU JOUR FIFA PENALTY</span>
            </span>

            {isLocked ? (
              <span className="text-[11px] font-extrabold text-amber-300 bg-[#020817]/80 px-2.5 py-0.5 rounded-full border border-amber-400/35 flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" />
                <span>Pronostic Verrouillé</span>
              </span>
            ) : predictionOutcome?.status === 'WON' ? (
              <span className="text-[11px] font-extrabold text-slate-950 bg-emerald-400 px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-sm animate-pulse">
                <CheckCircle2 className="w-3.5 h-3.5 text-slate-950" />
                <span>VALIDÉ ✅</span>
              </span>
            ) : predictionOutcome?.status === 'LOST' ? (
              <span className="text-[11px] font-extrabold text-white bg-rose-600 px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-sm">
                <XCircle className="w-3.5 h-3.5" />
                <span>PERDU ❌</span>
              </span>
            ) : (
              <span className="text-[11px] font-extrabold text-sky-300 bg-[#020817]/75 px-2.5 py-0.5 rounded-full border border-sky-400/30 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{tip.prediction.confidence}% Confiance</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!isLocked && (
              <button
                onClick={handleShareTip}
                className={`text-[11px] flex items-center gap-1 px-2.5 py-1 rounded-lg border transition ${
                  isShared
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-black'
                    : 'bg-white/10 hover:bg-white/20 text-sky-300 border-white/10'
                }`}
                title="Partager ce pronostic penalty via Web Share API"
              >
                {isShared ? (
                  <>
                    <Check className="w-3 h-3 text-slate-950" />
                    <span>{shareFeedback || 'Partagé !'}</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3 h-3 text-sky-300" />
                    <span>Partager</span>
                  </>
                )}
              </button>
            )}

            <button
              onClick={fetchDailyTip}
              disabled={isLoading}
              className="text-[11px] text-slate-300 hover:text-white flex items-center gap-1 opacity-75 hover:opacity-100 transition"
              title="Actualiser le conseil"
            >
              <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        {/* Détails du Championnat & Référence 1xBet & Heure exacte */}
        <div className="flex items-center justify-between text-xs pt-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-base">{tip.leagueFlag}</span>
            <span className="font-extrabold text-slate-100 text-xs">
              {tip.leagueName}
            </span>
            <span className="text-[10px] text-sky-300 font-bold bg-[#020817]/65 px-2.5 py-0.5 rounded-md border border-sky-400/25 shadow-2xs">
              {isLive ? `EN DIRECT · Début : ${tip.startTime}` : `Heure du match : ${tip.startTime}`}
            </span>
          </div>

          {tip.oneXBetId && (
            <button
              onClick={handleCopyOneXBetId}
              className="group flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-sky-500/20 text-slate-200 hover:text-sky-300 text-[11px] font-mono font-bold transition border border-white/10 hover:border-sky-400/35"
              title="Copier le numéro du match pour le retrouver instantanément sur 1xBet"
            >
              <span>1xBet #{tip.oneXBetId}</span>
              {copied ? (
                <Check className="w-3 h-3 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3 opacity-60 group-hover:opacity-100" />
              )}
              {copied && <span className="text-[9px] text-emerald-400 font-sans">Copié</span>}
            </button>
          )}
        </div>

        {/* Affiche du Match (Logos + VS) */}
        <div className="bg-[#020817]/50 backdrop-blur-xs rounded-2xl p-3.5 sm:p-4 border border-sky-400/20 flex items-center justify-between">
          {/* Équipe 1 */}
          <div className="flex-1 flex flex-col items-center text-center gap-1.5">
            {tip.team1Logo ? (
              <img
                src={tip.team1Logo}
                alt={tip.team1}
                className="w-12 h-12 object-contain drop-shadow-md"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-[#0B204A] text-sky-200 font-black text-xs flex items-center justify-center">
                {tip.team1.slice(0, 3).toUpperCase()}
              </div>
            )}
            <span className="font-extrabold text-xs sm:text-sm text-white leading-tight">
              {tip.team1}
            </span>
          </div>

          {/* VS Pill */}
          <div className="px-3 flex flex-col items-center">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#0EA5E9] to-[#FBBF24] text-[#020817] font-black text-[11px] flex items-center justify-center shadow-lg shadow-sky-900/40 border border-amber-300/45">
              VS
            </div>
            {isLive && tip.score && (
              <span className="mt-1 font-mono font-black text-sky-300 text-xs">
                {tip.score.t1} - {tip.score.t2}
              </span>
            )}
          </div>

          {/* Équipe 2 */}
          <div className="flex-1 flex flex-col items-center text-center gap-1.5">
            {tip.team2Logo ? (
              <img
                src={tip.team2Logo}
                alt={tip.team2}
                className="w-12 h-12 object-contain drop-shadow-md"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-[#0B204A] text-sky-200 font-black text-xs flex items-center justify-center">
                {tip.team2.slice(0, 3).toUpperCase()}
              </div>
            )}
            <span className="font-extrabold text-xs sm:text-sm text-white leading-tight">
              {tip.team2}
            </span>
          </div>
        </div>

        {isLocked ? (
          <div className="bg-[#020817]/70 rounded-2xl p-4 border border-sky-400/30 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs sm:text-sm font-black text-white">
                Pronostic &amp; Score Exact FIFA Penalty verrouillés 🔒
              </p>
              <p className="text-[11px] text-sky-200/80 leading-snug">
                Match 1xBet {tip.oneXBetId ? `#${tip.oneXBetId}` : 'du jour'} visible. L&apos;accès aux pronostics est réservé aux membres VIP actifs.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Bloc Prédiction IA Mise en Avant */}
            <div className="bg-gradient-to-r from-[#0B204A]/70 via-amber-400/10 to-sky-500/20 rounded-2xl p-4 border border-amber-400/40 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase text-amber-300 tracking-wider flex items-center justify-center sm:justify-start gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>{tip.prediction.marketTitle}</span>
                </span>
                <div className="text-lg sm:text-xl font-black text-white tracking-tight">
                  {tip.prediction.predictionTip}
                </div>
                <p className="text-[11px] text-sky-100/90 leading-tight">
                  {tip.prediction.reasoning}
                </p>
              </div>

              <div className="shrink-0 flex sm:flex-col items-center justify-center gap-2 bg-[#020817]/75 px-4 py-2.5 rounded-xl border border-amber-400/35">
                <span className="text-[10px] text-amber-100/80 uppercase font-black">Cote 1xBet</span>
                <span className="text-xl sm:text-2xl font-black font-mono tabular-nums text-amber-300">
                  {tip.prediction.odd.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Score Exact Suggéré pour ce Conseil FIFA */}
            {tip.prediction.exactScore && (
              <div className="bg-[#020817]/50 backdrop-blur-xs rounded-2xl p-3 border border-amber-400/25 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-amber-300" />
                  <span className="text-[11px] text-sky-100 font-semibold">Score Exact Prédit :</span>
                  <span className="font-mono font-black text-white bg-white/10 px-2 py-0.5 rounded-lg border border-amber-300/30">
                    {tip.prediction.exactScore.score}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-sky-100/90">
                    Cote 1xBet : <strong className="text-amber-300 font-mono">{tip.prediction.exactScore.odd.toFixed(2)}</strong>
                  </span>
                  <span className="text-[10px] font-bold text-sky-200 bg-[#061329] px-2 py-0.5 rounded-full border border-sky-400/30">
                    {tip.prediction.exactScore.probPercent}% proba
                  </span>
                </div>
              </div>
            )}
          </>
        )}

        {/* Boutons d'Action */}
        <div className="pt-1 flex flex-wrap items-center gap-2">
          {!isLocked && (
            <button
              onClick={handleShareTip}
              className={`py-2.5 px-3 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 border ${
                isShared
                  ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-md'
                  : 'bg-[#0B204A]/70 hover:bg-[#0B204A] text-amber-200 border-amber-400/35'
              }`}
              title="Partager le pronostic du jour via Web Share API"
            >
              {isShared ? (
                <>
                  <Check className="w-4 h-4 text-slate-950" />
                  <span>{shareFeedback || 'Partagé !'}</span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4 text-amber-300" />
                  <span>Partager le pronostic</span>
                </>
              )}
            </button>
          )}

          {tip.oneXBetId && (
            <button
              onClick={handleCopyOneXBetId}
              className="flex-1 py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 border border-white/10"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>ID 1xBet Copié</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-amber-300" />
                  <span>Copier ID 1xBet ({tip.oneXBetId})</span>
                </>
              )}
            </button>
          )}

          {onGoToFifaTab && (
            <button
              onClick={onGoToFifaTab}
              className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-110 text-white font-black text-xs border border-sky-300/40 shadow-md shadow-sky-900/30 flex items-center justify-center gap-1.5 transition active:scale-95"
            >
              <Gamepad2 className="w-4 h-4 text-amber-300" />
              <span>Voir tous les FIFA</span>
              <ChevronRight className="w-4 h-4 text-amber-300" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
