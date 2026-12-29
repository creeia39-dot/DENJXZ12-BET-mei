import React, { useState } from 'react';
import {
  ArrowLeft,
  Target,
  BarChart3,
  TrendingUp,
  ShieldAlert,
  Lock,
  Copy,
  Check,
  Share2,
  Receipt,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { FifaMatch } from '../types';
import { computeFifaExactScores } from '../utils/fifaMatches';
import { evaluatePredictionOutcome } from '../utils/predictionEvaluator';
import { BetSlipReceiptData, ReceiptStatus, buildReceiptFromFifaMatch } from './BetSlipReceiptModal';

interface FifaMatchAnalysisPageProps {
  match: FifaMatch;
  isLocked: boolean;
  isCopied: boolean;
  isShared: boolean;
  shareToast: string | null;
  onBack: () => void;
  onCopyOneXBetId: (id: string) => void;
  onShare: (match: FifaMatch, e?: React.MouseEvent) => void;
  onOpenReceipt: (receipt: BetSlipReceiptData) => void;
}

const TeamLogoBox: React.FC<{ name: string; logo?: string }> = ({ name, logo }) => {
  const [failed, setFailed] = useState(false);
  if (logo && !failed) {
    return (
      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-slate-50 border border-blue-100 flex items-center justify-center p-2.5 mx-auto">
        <img
          src={logo}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }
  return (
    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-blue-50 border border-blue-100 text-blue-700 flex items-center justify-center dz-section-title mx-auto">
      {name.slice(0, 2).toUpperCase()}
    </div>
  );
};

function renderOutcomePill(status?: 'WON' | 'LOST' | 'PENDING') {
  if (status === 'WON') {
    return (
      <span className="dz-status-label px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>Validé</span>
      </span>
    );
  }
  if (status === 'LOST') {
    return (
      <span className="dz-status-label px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-700">
        <XCircle className="w-3.5 h-3.5" />
        <span>Non validé</span>
      </span>
    );
  }
  return null;
}

export const FifaMatchAnalysisPage: React.FC<FifaMatchAnalysisPageProps> = ({
  match,
  isLocked,
  isCopied,
  isShared,
  shareToast,
  onBack,
  onCopyOneXBetId,
  onShare,
  onOpenReceipt,
}) => {
  const isFinished = match.status === 'FINISHED';
  const isLive = match.status === 'LIVE';
  const isPenalty = Boolean(match.isPenalty || match.leagueName.toLowerCase().includes('penalt'));
  const isSmallFormat =
    match.leagueName.toLowerCase().includes('rush') ||
    match.leagueName.toLowerCase().includes('4x4') ||
    match.leagueName.toLowerCase().includes('3x3');

  const seed = parseInt(match.oneXBetId || '1', 10) || 1;
  const fallbackExact = computeFifaExactScores(seed, isPenalty, isSmallFormat);
  const exactScoreData = match.prediction.exactScore || fallbackExact.exactScore;
  const exactScoresTop3 = match.prediction.exactScoresTop3 || fallbackExact.exactScoresTop3;

  const ftScore = match.prediction.predictedFullTime || exactScoreData.score.replace(/\s+/g, '');
  const mtScore =
    match.prediction.predictedHalfTime ||
    (() => {
      const parts = ftScore.split('-').map((n) => parseInt(n, 10));
      const f1 = Number.isNaN(parts[0]) ? 2 : parts[0];
      const f2 = Number.isNaN(parts[1]) ? 1 : parts[1];
      return `${Math.round(f1 * 0.48)}-${Math.round(f2 * 0.48)}`;
    })();

  const p1Tip = match.prediction.predictionTip;
  const p1Odd = match.prediction.odd;
  const p1Conf = match.prediction.confidence;
  const p1RelLabel =
    match.prediction.reliabilityLabel ||
    (p1Conf >= 84 ? 'Ultra Fiable' : p1Conf >= 74 ? 'Très Fiable' : 'Fiable');

  const p2Tip = match.prediction.secondaryBet?.predictionTip || `${match.team1} ou Nul (1X)`;
  const p2Odd = match.prediction.secondaryBet?.odd || match.odds.doubleChance1X || 1.28;
  const p2Conf =
    match.prediction.secondaryBet?.confidence || Math.max(66, Math.min(89, p1Conf - 3));
  const p2RelLabel =
    match.prediction.secondaryBet?.reliabilityLabel ||
    (p2Conf >= 84 ? 'Ultra Fiable' : p2Conf >= 74 ? 'Très Fiable' : 'Fiable');

  const outcome1 = isLocked
    ? null
    : evaluatePredictionOutcome(p1Tip, match.score, isFinished, isLive, match.team1, match.team2);
  const outcome2 = isLocked
    ? null
    : evaluatePredictionOutcome(p2Tip, match.score, isFinished, isLive, match.team1, match.team2);

  const displayV1 =
    match.odds.v1 && match.odds.v1 > 1 ? match.odds.v1 : null;
  const displayVx =
    match.odds.vx && match.odds.vx > 1 ? match.odds.vx : null;
  const displayV2 =
    match.odds.v2 && match.odds.v2 > 1 ? match.odds.v2 : null;

  const openReceipt = () => {
    const slipStatus: ReceiptStatus =
      outcome1?.status === 'WON' || outcome2?.status === 'WON'
        ? 'WON'
        : outcome1?.status === 'LOST' && outcome2?.status === 'LOST'
        ? 'LOST'
        : match.betSlipExample?.status === 'Payé' || match.betSlipExample?.status === 'Gain'
        ? 'WON'
        : match.betSlipExample?.status === 'Perdu' || match.betSlipExample?.status === 'Non payé'
        ? 'LOST'
        : 'PENDING';
    const marketStr =
      exactScoreData?.score && isPenalty
        ? `Score exact ${exactScoreData.score} (${p1Tip})`
        : p1Tip;
    const slipOdd =
      exactScoreData?.score && isPenalty && exactScoreData.odd ? exactScoreData.odd : p1Odd;
    onOpenReceipt(buildReceiptFromFifaMatch(match, marketStr, slipOdd, slipStatus));
  };

  return (
    <div className="dz-category-shell dz-typography-scope max-w-4xl mx-auto px-3 sm:px-5 py-5 space-y-6 bg-slate-50 text-slate-900 min-h-[80vh]">
      {/* Barre navigation retour */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="dz-secondary-btn bg-white hover:bg-blue-50 border border-blue-200 text-blue-700 shadow-xs"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Retour aux matchs FIFA</span>
        </button>

        {match.oneXBetId && (
          <button
            type="button"
            onClick={() => onCopyOneXBetId(match.oneXBetId!)}
            className="dz-secondary-btn bg-white border border-slate-200 hover:border-blue-300 text-slate-700 tabular-nums"
          >
            <span>ID 1xBet #{match.oneXBetId}</span>
            {isCopied ? (
              <Check className="w-4 h-4 text-emerald-600" />
            ) : (
              <Copy className="w-4 h-4 text-slate-400" />
            )}
          </button>
        )}
      </div>

      {/* En-tête du match FIFA */}
      <section className="dz-match-card bg-white border border-blue-100 shadow-xs overflow-hidden">
        <div className="px-5 pt-6 pb-4 text-center border-b border-slate-100 space-y-2">
          <div className="dz-status-label px-4 py-1.5 rounded-full bg-blue-600 text-white">
            <span>{match.leagueFlag}</span>
            <span>{match.leagueName}</span>
          </div>
          <p className="dz-meta text-slate-500">
            {isLive
              ? `En direct · ${match.elapsedTime || match.score?.halfTime || 'En cours'}`
              : isFinished
              ? 'Match terminé'
              : `Début prévu à ${match.startTime}`}
          </p>
        </div>

        <div className="px-5 py-6">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6">
            <div className="text-center space-y-2.5 min-w-0">
              <TeamLogoBox name={match.team1} logo={match.team1Logo} />
              <h1 className="dz-team-name-lg break-words">
                {match.team1}
              </h1>
            </div>

            <div className="text-center px-2">
              {match.score ? (
                <div className="space-y-1">
                  <div className="dz-score-lg text-blue-700">
                    {match.score.t1} - {match.score.t2}
                  </div>
                  {match.score.halfTime && (
                    <div className="dz-meta text-slate-500">
                      {match.score.halfTime}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="dz-score-vs text-blue-600">VS</div>
                  <div className="dz-meta text-slate-500">{match.startTime}</div>
                </div>
              )}
            </div>

            <div className="text-center space-y-2.5 min-w-0">
              <TeamLogoBox name={match.team2} logo={match.team2Logo} />
              <h2 className="dz-team-name-lg break-words">
                {match.team2}
              </h2>
            </div>
          </div>
        </div>

        {/* Cotes officielles 1X2 */}
        <div className="px-5 pb-5">
          <div className="grid grid-cols-3 gap-2.5 text-center tabular-nums">
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 py-3 px-2">
              <div className="dz-stat-label text-slate-500">Victoire 1</div>
              <div className="dz-stat-value text-slate-900 mt-0.5">
                {displayV1 !== null ? displayV1.toFixed(2) : '—'}
              </div>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 py-3 px-2">
              <div className="dz-stat-label text-slate-500">Match Nul (X)</div>
              <div className="dz-stat-value text-slate-900 mt-0.5">
                {displayVx !== null ? displayVx.toFixed(2) : '—'}
              </div>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 py-3 px-2">
              <div className="dz-stat-label text-slate-500">Victoire 2</div>
              <div className="dz-stat-value text-slate-900 mt-0.5">
                {displayV2 !== null ? displayV2.toFixed(2) : '—'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Si verrouillé */}
      {isLocked ? (
        <section className="dz-match-card bg-white border border-blue-200 p-6 sm:p-8 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="dz-section-title text-slate-900">
            Pronostics IA FIFA verrouillés
          </h3>
          <p className="dz-body text-slate-600 max-w-md mx-auto">
            Les détails du match et les cotes 1X2 restent ouverts. Les pronostics et scores exacts
            sont actuellement réservés pendant la pause des abonnements VIP.
          </p>
        </section>
      ) : (
        <>
          {/* Score exact probable + Top 3 */}
          <section className="dz-match-card bg-white border border-blue-100 p-5 sm:p-6 space-y-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="dz-section-title text-slate-900 flex items-center gap-2">
                <Target className="w-5 h-5 text-blue-600" />
                <span>Scores exacts estimés</span>
              </h3>
              <span className="dz-meta text-blue-700">
                MT {mtScore} · Final {ftScore}
              </span>
            </div>

            <div className="rounded-2xl bg-blue-50 border border-blue-100 p-5 text-center space-y-1">
              <p className="dz-meta text-blue-700">
                Score exact principal (estimation statistique)
              </p>
              <p className="dz-score-lg text-blue-700">
                {exactScoreData.score}
              </p>
              <p className="dz-meta text-slate-600">
                Cote @{exactScoreData.odd.toFixed(2)} · Probabilité {exactScoreData.probPercent}%
              </p>
            </div>

            {exactScoresTop3.length > 0 && (
              <div className="grid grid-cols-3 gap-3 text-center">
                {exactScoresTop3.map((sc, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-0.5 tabular-nums"
                  >
                    <div className="dz-score text-slate-900">{sc.score}</div>
                    <div className="dz-meta text-slate-500">Cote @{sc.odd.toFixed(2)}</div>
                    <div className="dz-meta text-blue-700">{sc.probPercent}%</div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Options de paris : Pronostic 1 & Pronostic 2 */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="dz-match-card bg-white border border-blue-200 p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between gap-2 dz-meta text-blue-700">
                <span>Pronostic principal · {p1RelLabel}</span>
                {renderOutcomePill(outcome1?.status)}
              </div>
              <div className="dz-section-title text-slate-900">{p1Tip}</div>
              <div className="space-y-1.5">
                <div className="flex justify-between dz-meta text-slate-600">
                  <span>Indice de confiance</span>
                  <span className="text-blue-700">{p1Conf}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-blue-600"
                    style={{ width: `${Math.min(100, Math.max(8, p1Conf))}%` }}
                  />
                </div>
              </div>
              <div className="dz-meta text-slate-600">
                Cote @{p1Odd.toFixed(2)} · MT {mtScore} · FT {ftScore}
              </div>
            </div>

            <div className="dz-match-card bg-white border border-slate-200 p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between gap-2 dz-meta text-slate-600">
                <span>Option secondaire · {p2RelLabel}</span>
                {renderOutcomePill(outcome2?.status)}
              </div>
              <div className="dz-section-title text-slate-900">{p2Tip}</div>
              <div className="space-y-1.5">
                <div className="flex justify-between dz-meta text-slate-600">
                  <span>Indice de confiance</span>
                  <span className="text-slate-800">{p2Conf}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-sky-500"
                    style={{ width: `${Math.min(100, Math.max(8, p2Conf))}%` }}
                  />
                </div>
              </div>
              <div className="dz-meta text-slate-600">
                Cote @{p2Odd.toFixed(2)} · MT {mtScore} · FT {ftScore}
              </div>
            </div>
          </section>

          {/* Probabilités & Marchés disponibles */}
          {(match.odds.doubleChance1X ||
            match.odds.doubleChanceX2 ||
            match.odds.totalGoalsOver25 ||
            match.odds.totalGoalsUnder35) && (
            <section className="dz-match-card bg-white border border-blue-100 p-5 sm:p-6 space-y-4 shadow-xs">
              <h3 className="dz-section-title text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-blue-600" />
                <span>Autres cotes et options</span>
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center tabular-nums">
                {match.odds.doubleChance1X && (
                  <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3">
                    <div className="dz-stat-label text-slate-500">Double Chance 1X</div>
                    <div className="dz-stat-value text-slate-900 mt-0.5">
                      {match.odds.doubleChance1X.toFixed(2)}
                    </div>
                  </div>
                )}
                {match.odds.doubleChanceX2 && (
                  <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3">
                    <div className="dz-stat-label text-slate-500">Double Chance X2</div>
                    <div className="dz-stat-value text-slate-900 mt-0.5">
                      {match.odds.doubleChanceX2.toFixed(2)}
                    </div>
                  </div>
                )}
                {match.odds.totalGoalsOver25 && (
                  <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3">
                    <div className="dz-stat-label text-slate-500">Plus de 2.5 buts</div>
                    <div className="dz-stat-value text-slate-900 mt-0.5">
                      {match.odds.totalGoalsOver25.toFixed(2)}
                    </div>
                  </div>
                )}
                {match.odds.totalGoalsUnder35 && (
                  <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3">
                    <div className="dz-stat-label text-slate-500">Moins de 3.5 buts</div>
                    <div className="dz-stat-value text-slate-900 mt-0.5">
                      {match.odds.totalGoalsUnder35.toFixed(2)}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Analyse IA & Avertissement */}
          <section className="dz-match-card bg-white border border-blue-100 p-5 sm:p-6 space-y-3 shadow-xs">
            <h3 className="dz-section-title text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-blue-600" />
              <span>Analyse du match</span>
            </h3>
            <p className="dz-body text-slate-700">
              {match.prediction.reasoning}
            </p>
            <div className="pt-3 flex items-start gap-2 dz-meta text-slate-500 border-t border-slate-100">
              <ShieldAlert className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <span>
                Ces indications reposent sur une estimation statistique issue du flux officiel
                1xBet. Aucun résultat n’est garanti.
              </span>
            </div>
          </section>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-3 pb-6">
            <button
              type="button"
              onClick={openReceipt}
              className="dz-secondary-btn bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Receipt className="w-4 h-4" />
              <span>Infos pari</span>
            </button>

            <button
              type="button"
              onClick={(e) => onShare(match, e)}
              className="dz-secondary-btn bg-white hover:bg-blue-50 border border-blue-200 text-blue-700"
            >
              {isShared ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span>{shareToast || 'Partagé !'}</span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4" />
                  <span>Partager</span>
                </>
              )}
            </button>
          </div>
        </>
      )}
    </div>
  );
};
