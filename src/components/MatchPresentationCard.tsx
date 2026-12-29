import React, { useState } from 'react';
import { Calendar, BarChart3, ShieldAlert, TrendingUp } from 'lucide-react';
import { HeadToHeadMatch, MatchAiCardSummary, MatchAiDetailedAnalysis, MatchData } from '../types';
import { getClubLogo } from '../utils/clubLogos';

export interface MatchPresentationCardProps {
  matchSummary: MatchAiCardSummary;
  fullMatch?: MatchData | null;
  detailedAnalysis?: MatchAiDetailedAnalysis | null;
  isLoadingAnalysis?: boolean;
  selectedMarketType: string;
  selectedMarketLabel: string;
  userNote?: string;
  authorName?: string;
}

function formatOutcomeSubtitle(score: string, team1: string, team2: string): string {
  const parts = score.split('-').map((p) => parseInt(p.trim(), 10));
  if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
    return 'Estimation statistique';
  }
  if (parts[0] > parts[1]) return `Avantage statistique ${team1}`;
  if (parts[1] > parts[0]) return `Avantage statistique ${team2}`;
  return 'Tendance vers un match nul';
}

function normalizeFormBadge(raw: string): { letter: 'V' | 'N' | 'D'; label: string; className: string } {
  const c = raw.trim().toUpperCase();
  if (c === 'V' || c === 'W') {
    return { letter: 'V', label: 'Victoire', className: 'bg-emerald-600 text-white' };
  }
  if (c === 'N') {
    return { letter: 'N', label: 'Nul', className: 'bg-amber-500 text-white' };
  }
  return { letter: 'D', label: 'Défaite', className: 'bg-red-500 text-white' };
}

function computeRealH2HAverages(
  h2h: HeadToHeadMatch[],
  teamName: string
): { avgFor: number; avgAgainst: number; count: number } | null {
  if (!Array.isArray(h2h) || h2h.length === 0) return null;
  const target = teamName.trim().toLowerCase();
  let goalsFor = 0;
  let goalsAgainst = 0;
  let count = 0;

  for (const row of h2h) {
    const home = (row.homeTeam || '').trim().toLowerCase();
    const away = (row.awayTeam || '').trim().toLowerCase();
    if (home.includes(target) || target.includes(home)) {
      goalsFor += row.homeScore;
      goalsAgainst += row.awayScore;
      count += 1;
    } else if (away.includes(target) || target.includes(away)) {
      goalsFor += row.awayScore;
      goalsAgainst += row.homeScore;
      count += 1;
    }
  }

  if (count === 0) return null;
  return {
    avgFor: goalsFor / count,
    avgAgainst: goalsAgainst / count,
    count,
  };
}

function resolveRealOdd(
  marketType: string,
  fullMatch?: MatchData | null,
  detailed?: MatchAiDetailedAnalysis | null
): number | null {
  const v1 = detailed?.odds?.v1 ?? fullMatch?.odds?.v1 ?? null;
  const vx = detailed?.odds?.vx ?? fullMatch?.odds?.vx ?? null;
  const v2 = detailed?.odds?.v2 ?? fullMatch?.odds?.v2 ?? null;
  switch (marketType) {
    case '1':
      return typeof v1 === 'number' && v1 > 1 ? v1 : null;
    case 'X':
      return typeof vx === 'number' && vx > 1 ? vx : null;
    case '2':
      return typeof v2 === 'number' && v2 > 1 ? v2 : null;
    case '1X':
      return typeof fullMatch?.odds?.dc1x === 'number' && fullMatch.odds.dc1x > 1
        ? fullMatch.odds.dc1x
        : null;
    case 'X2':
      return typeof fullMatch?.odds?.dcx2 === 'number' && fullMatch.odds.dcx2 > 1
        ? fullMatch.odds.dcx2
        : null;
    case '12':
      return typeof fullMatch?.odds?.dc12 === 'number' && fullMatch.odds.dc12 > 1
        ? fullMatch.odds.dc12
        : null;
    case 'OVER25': {
      if (
        fullMatch?.odds?.overTotal === 2.5 &&
        typeof fullMatch.odds.overVal === 'number' &&
        fullMatch.odds.overVal > 1
      ) {
        return fullMatch.odds.overVal;
      }
      return null;
    }
    case 'UNDER25':
      return null;
    case 'BTTS_YES':
      return typeof fullMatch?.prediction?.btts?.oddYes === 'number' &&
        fullMatch.prediction.btts.oddYes > 1
        ? fullMatch.prediction.btts.oddYes
        : null;
    case 'BTTS_NO':
      return typeof fullMatch?.prediction?.btts?.oddNo === 'number' &&
        fullMatch.prediction.btts.oddNo > 1
        ? fullMatch.prediction.btts.oddNo
        : null;
    default:
      return null;
  }
}

function estimateMarketProbability(
  marketType: string,
  probHome: number,
  probDraw: number,
  probAway: number,
  detailed?: MatchAiDetailedAnalysis | null
): number | null {
  switch (marketType) {
    case '1':
      return probHome;
    case 'X':
      return probDraw;
    case '2':
      return probAway;
    case '1X':
      return Math.min(99, Math.round(probHome + probDraw));
    case 'X2':
      return Math.min(99, Math.round(probAway + probDraw));
    case '12':
      return Math.min(99, Math.round(probHome + probAway));
    case 'OVER25':
      return typeof detailed?.metrics?.over25Prob === 'number'
        ? Math.round(detailed.metrics.over25Prob)
        : null;
    case 'UNDER25':
      return typeof detailed?.metrics?.under25Prob === 'number'
        ? Math.round(detailed.metrics.under25Prob)
        : null;
    case 'BTTS_YES':
      return typeof detailed?.metrics?.bttsYesProb === 'number'
        ? Math.round(detailed.metrics.bttsYesProb)
        : null;
    case 'BTTS_NO':
      return typeof detailed?.metrics?.bttsNoProb === 'number'
        ? Math.round(detailed.metrics.bttsNoProb)
        : null;
    case 'EXACT':
      return null;
    default:
      return null;
  }
}

function resolveRiskLevel(
  marketType: string,
  prob: number | null
): { label: string; colorClass: string } {
  if (marketType === 'EXACT') {
    return { label: 'Élevé', colorClass: 'text-red-600' };
  }
  if (prob === null) {
    return { label: 'Modéré', colorClass: 'text-amber-600' };
  }
  if (prob >= 62) {
    return { label: 'Faible', colorClass: 'text-emerald-600' };
  }
  if (prob >= 42) {
    return { label: 'Modéré', colorClass: 'text-amber-600' };
  }
  return { label: 'Élevé', colorClass: 'text-red-600' };
}

function TeamCrest({ name, logoUrl }: { name: string; logoUrl?: string }) {
  const [imgFailed, setImgFailed] = useState(false);
  const src = logoUrl || getClubLogo(name) || '';

  if (src && !imgFailed) {
    return (
      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-slate-50 border border-blue-100 flex items-center justify-center p-2.5 mx-auto">
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-blue-50 border border-blue-100 text-blue-700 flex items-center justify-center text-lg font-medium mx-auto">
      {name.slice(0, 2).toUpperCase()}
    </div>
  );
}

export const MatchPresentationCard: React.FC<MatchPresentationCardProps> = ({
  matchSummary,
  fullMatch,
  detailedAnalysis,
  isLoadingAnalysis = false,
  selectedMarketType,
  selectedMarketLabel,
  userNote,
  authorName,
}) => {
  const team1 = detailedAnalysis?.team1 || matchSummary.team1;
  const team2 = detailedAnalysis?.team2 || matchSummary.team2;
  const team1Logo = detailedAnalysis?.team1Logo || matchSummary.team1Logo || fullMatch?.team1Logo;
  const team2Logo = detailedAnalysis?.team2Logo || matchSummary.team2Logo || fullMatch?.team2Logo;
  const league = detailedAnalysis?.league || matchSummary.league;
  const startDate = detailedAnalysis?.startDate || matchSummary.startDate;
  const startTime = detailedAnalysis?.startTime || matchSummary.startTime;

  const probHome = Math.round(detailedAnalysis?.metrics?.probHome ?? matchSummary.probHome ?? 0);
  const probDraw = Math.round(detailedAnalysis?.metrics?.probDraw ?? matchSummary.probDraw ?? 0);
  const probAway = Math.round(detailedAnalysis?.metrics?.probAway ?? matchSummary.probAway ?? 0);

  const probableScore = detailedAnalysis?.metrics?.probableScore || matchSummary.probableScore || '';
  const xGT1 = detailedAnalysis?.metrics?.xGT1 ?? matchSummary.xGT1 ?? null;
  const xGT2 = detailedAnalysis?.metrics?.xGT2 ?? matchSummary.xGT2 ?? null;

  const formT1Raw =
    detailedAnalysis?.realDossier?.formT1 ||
    matchSummary.formT1 ||
    (fullMatch?.stats?.last5ResultsT1?.length ? fullMatch.stats.last5ResultsT1 : null);
  const formT2Raw =
    detailedAnalysis?.realDossier?.formT2 ||
    matchSummary.formT2 ||
    (fullMatch?.stats?.last5ResultsT2?.length ? fullMatch.stats.last5ResultsT2 : null);

  const h2hList =
    detailedAnalysis?.realDossier?.headToHead?.length
      ? detailedAnalysis.realDossier.headToHead
      : fullMatch?.stats?.headToHead || fullMatch?.headToHead || [];

  const h2hT1 = computeRealH2HAverages(h2hList, team1);
  const h2hT2 = computeRealH2HAverages(h2hList, team2);

  const standingT1 = detailedAnalysis?.realDossier?.team1Standing || null;
  const standingT2 = detailedAnalysis?.realDossier?.team2Standing || null;
  const statsSummaryT1 = detailedAnalysis?.realDossier?.team1StatsSummary || null;
  const statsSummaryT2 = detailedAnalysis?.realDossier?.team2StatsSummary || null;

  const realOdd = resolveRealOdd(selectedMarketType, fullMatch, detailedAnalysis);
  const marketProb = estimateMarketProbability(
    selectedMarketType,
    probHome,
    probDraw,
    probAway,
    detailedAnalysis
  );
  const risk = resolveRiskLevel(selectedMarketType, marketProb);

  // Construction factuelle de l'analyse (aucune invention, aucune certitude)
  const buildHonestAnalysisText = (): string => {
    const detailedText = detailedAnalysis?.sections?.aiPrediction?.trim();
    if (detailedText) return detailedText;

    const formNote =
      formT1Raw && formT2Raw
        ? 'La forme récente vérifiée est disponible pour les deux équipes.'
        : 'L’historique complet des 5 derniers matchs n’est pas encore remonté par le flux officiel pour au moins une équipe.';

    const standingNote =
      standingT1 || standingT2
        ? ` Classements enregistrés : ${[
            standingT1 ? `${team1} (${standingT1})` : null,
            standingT2 ? `${team2} (${standingT2})` : null,
          ]
            .filter(Boolean)
            .join(', ')}.`
        : '';

    const oddsNote =
      detailedAnalysis?.odds?.hasRealOdds || matchSummary.hasRealOdds
        ? ' Les probabilités affichées s’appuient sur les cotes officielles et les données disponibles du flux sportif.'
        : ' Les cotes bookmaker ne sont pas encore disponibles ; les pourcentages reposent sur une estimation statistique préliminaire.';

    return `Selon l’estimation statistique actuelle (${team1} : ${probHome}%, Nul : ${probDraw}%, ${team2} : ${probAway}%), le scénario le plus fréquent du modèle est ${probableScore || 'en cours de calcul'}. ${formNote}${standingNote}${oddsNote}`;
  };

  const dataSources = detailedAnalysis?.realDossier?.dataSourcesUsed || [];

  return (
    <article className="bg-white rounded-3xl border border-blue-100 shadow-sm overflow-hidden text-slate-900">
      {/* En-tête : Compétition + Date/Heure */}
      <div className="px-5 pt-6 pb-4 text-center border-b border-slate-100 space-y-2">
        <div className="inline-flex items-center justify-center px-4 py-1.5 rounded-full bg-blue-600 text-white text-xs sm:text-sm font-medium tracking-wide">
          {league}
        </div>
        <div className="flex items-center justify-center gap-2 text-sm text-slate-500 tabular-nums">
          <Calendar className="w-4 h-4 text-blue-500 shrink-0" />
          <span>
            {startDate}
            {startTime ? ` · ${startTime}` : ''}
          </span>
        </div>
      </div>

      {/* Confrontation Équipe 1 VS Équipe 2 */}
      <div className="px-5 py-6">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-5">
          <div className="text-center space-y-2.5 min-w-0">
            <TeamCrest name={team1} logoUrl={team1Logo} />
            <h4 className="text-base sm:text-lg font-medium text-slate-900 leading-snug break-words">
              {team1}
            </h4>
          </div>

          <div className="text-xl sm:text-2xl font-medium text-blue-600 px-1 select-none">
            VS
          </div>

          <div className="text-center space-y-2.5 min-w-0">
            <TeamCrest name={team2} logoUrl={team2Logo} />
            <h4 className="text-base sm:text-lg font-medium text-slate-900 leading-snug break-words">
              {team2}
            </h4>
          </div>
        </div>
      </div>

      {/* Bloc central : Score Exact Probable enrichi */}
      <div className="px-5 pb-6">
        <div className="rounded-2xl bg-blue-50 border border-blue-100 px-5 py-5 text-center space-y-1.5">
          <p className="text-xs sm:text-sm text-blue-700 font-medium tracking-wide">
            Score Exact Probable (estimation statistique)
          </p>
          <p className="text-4xl sm:text-5xl font-medium text-blue-700 tabular-nums tracking-tight py-1">
            {probableScore || '—'}
          </p>
          <p className="text-sm text-slate-600">
            {probableScore
              ? formatOutcomeSubtitle(probableScore, team1, team2)
              : 'En attente de données suffisantes'}
          </p>
          {(fullMatch?.prediction?.predictedHalfTime ||
            (detailedAnalysis?.metrics?.topExactScores &&
              detailedAnalysis.metrics.topExactScores.length > 0)) && (
            <div className="pt-2 mt-2 border-t border-blue-200/70 space-y-1.5">
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-blue-800">
                {fullMatch?.prediction?.predictedHalfTime && (
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-blue-200 font-medium tabular-nums">
                    Mi-temps : {fullMatch.prediction.predictedHalfTime}
                  </span>
                )}
                {detailedAnalysis?.metrics?.topExactScores?.[0] && (
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-blue-200 font-medium tabular-nums">
                    Prob. {detailedAnalysis.metrics.topExactScores[0].probPercent}% · Cote ~{detailedAnalysis.metrics.topExactScores[0].odd}
                  </span>
                )}
              </div>
              {detailedAnalysis?.metrics?.topExactScores &&
                detailedAnalysis.metrics.topExactScores.length > 1 && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] text-slate-600">
                    <span className="font-medium">Alternatives :</span>
                    {detailedAnalysis.metrics.topExactScores.slice(1, 3).map((alt) => (
                      <span
                        key={alt.score}
                        className="px-2 py-0.5 rounded-md bg-white/80 border border-blue-100 tabular-nums"
                      >
                        {alt.score} ({alt.probPercent}%)
                      </span>
                    ))}
                  </div>
                )}
            </div>
          )}
        </div>
      </div>

      {/* Probabilités de Victoire */}
      <div className="px-5 pb-6 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h5 className="text-base font-medium text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-blue-600 shrink-0" />
            <span>Probabilités estimées</span>
          </h5>
          {isLoadingAnalysis && (
            <span className="text-xs text-blue-600">Actualisation des données...</span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="text-center">
              <div className="text-xl sm:text-2xl font-medium text-blue-700 tabular-nums">
                {probHome}%
              </div>
              <div className="text-xs sm:text-sm text-slate-600 truncate" title={team1}>
                {team1}
              </div>
            </div>
            <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-500"
                style={{ width: `${Math.max(0, Math.min(100, probHome))}%` }}
              />
            </div>
          </div>

          <div className="space-y-1.5 min-w-0">
            <div className="text-center">
              <div className="text-xl sm:text-2xl font-medium text-slate-700 tabular-nums">
                {probDraw}%
              </div>
              <div className="text-xs sm:text-sm text-slate-600 truncate">Match Nul</div>
            </div>
            <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-slate-400 transition-all duration-500"
                style={{ width: `${Math.max(0, Math.min(100, probDraw))}%` }}
              />
            </div>
          </div>

          <div className="space-y-1.5 min-w-0">
            <div className="text-center">
              <div className="text-xl sm:text-2xl font-medium text-sky-700 tabular-nums">
                {probAway}%
              </div>
              <div className="text-xs sm:text-sm text-slate-600 truncate" title={team2}>
                {team2}
              </div>
            </div>
            <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-sky-500 transition-all duration-500"
                style={{ width: `${Math.max(0, Math.min(100, probAway))}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Statistiques comparées des 2 équipes (strictement données réelles vérifiables) */}
      <div className="px-5 pb-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {[
          {
            name: team1,
            form: formT1Raw,
            h2h: h2hT1,
            xG: xGT1,
            standing: standingT1,
            statsSummary: statsSummaryT1,
          },
          {
            name: team2,
            form: formT2Raw,
            h2h: h2hT2,
            xG: xGT2,
            standing: standingT2,
            statsSummary: statsSummaryT2,
          },
        ].map((side) => (
          <div
            key={side.name}
            className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h6 className="text-sm sm:text-[15px] font-medium text-slate-900 truncate">
                {side.name}
              </h6>
              {side.standing && (
                <span className="text-xs text-blue-700 shrink-0 tabular-nums">
                  {side.standing}
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="text-xs text-slate-500">5 derniers matchs</div>
              {side.form && side.form.length > 0 ? (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {side.form.slice(-5).map((item, idx) => {
                    const badge = normalizeFormBadge(item);
                    return (
                      <span
                        key={`${side.name}-form-${idx}`}
                        title={badge.label}
                        className={`w-7 h-7 rounded-lg text-xs font-medium flex items-center justify-center ${badge.className}`}
                      >
                        {badge.letter}
                      </span>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-500">Données récentes indisponibles</p>
              )}
            </div>

            <div className="pt-2 border-t border-slate-200/70 space-y-1.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600">
                  Moy. buts marqués{side.h2h ? ` (H2H: ${side.h2h.count})` : ''}
                </span>
                <span className="text-slate-900 font-medium tabular-nums">
                  {side.h2h ? side.h2h.avgFor.toFixed(2) : 'Indisponible'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600">
                  Moy. buts encaissés{side.h2h ? ` (H2H: ${side.h2h.count})` : ''}
                </span>
                <span className="text-slate-900 font-medium tabular-nums">
                  {side.h2h ? side.h2h.avgAgainst.toFixed(2) : 'Indisponible'}
                </span>
              </div>
              {side.xG !== null && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Buts attendus (xG)</span>
                  <span className="text-blue-700 font-medium tabular-nums">
                    {side.xG.toFixed(2)}
                  </span>
                </div>
              )}
              {side.statsSummary && (
                <p className="text-xs text-slate-500 pt-1 leading-snug">{side.statsSummary}</p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Bloc Analyse */}
      <div className="px-5 pb-6 space-y-3">
        <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm sm:text-[15px] font-medium text-slate-900">
            <TrendingUp className="w-4 h-4 text-blue-600 shrink-0" />
            <span>Analyse</span>
          </div>
          <p className="text-sm sm:text-[15px] text-slate-700 leading-relaxed">
            {buildHonestAnalysisText()}
          </p>

          {userNote && userNote.trim() && (
            <div className="pt-2.5 mt-2 border-t border-slate-200/70">
              <p className="text-xs text-blue-700 mb-0.5">
                Note de {authorName || 'l’auteur'}
              </p>
              <p className="text-sm text-slate-800 leading-relaxed">
                « {userNote.trim()} »
              </p>
            </div>
          )}

          <div className="pt-2 flex items-start gap-2 text-xs text-slate-500 leading-snug">
            <ShieldAlert className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <span>
              Ces indicateurs sont des estimations statistiques issues des données disponibles
              {dataSources.length > 0 ? ` (${dataSources.join(', ')})` : ''}. Un résultat sportif
              n’est jamais garanti.
            </span>
          </div>
        </div>
      </div>

      {/* Barre inférieure : Mon Pronostic | Cote | Niveau de Risque (style Image 3) */}
      <div className="bg-blue-50/80 border-t border-blue-100 px-5 py-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 text-center sm:divide-x divide-blue-200/70">
          <div className="space-y-0.5">
            <div className="text-xs text-slate-500">Mon Pronostic</div>
            <div className="text-base sm:text-lg font-medium text-blue-700 leading-snug">
              {selectedMarketLabel}
            </div>
          </div>

          <div className="space-y-0.5 sm:pl-4">
            <div className="text-xs text-slate-500">Cote officielle</div>
            <div className="text-base sm:text-lg font-medium text-slate-900 tabular-nums">
              {realOdd !== null ? realOdd.toFixed(2) : 'Non disponible'}
            </div>
          </div>

          <div className="space-y-0.5 sm:pl-4">
            <div className="text-xs text-slate-500">Niveau de Risque</div>
            <div className={`text-base sm:text-lg font-medium ${risk.colorClass}`}>
              {risk.label}
              {marketProb !== null ? (
                <span className="text-xs text-slate-500 font-normal ml-1.5 tabular-nums">
                  ({marketProb}%)
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
};
