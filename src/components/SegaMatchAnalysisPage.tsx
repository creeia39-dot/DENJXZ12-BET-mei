import React, { useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Target,
  BarChart3,
  TrendingUp,
  ShieldAlert,
  Lock,
  Tv,
  Save,
  Receipt,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { SegaMatch, SegaMatchAnalysis } from '../types';
import {
  evaluateExactScoreOutcome,
  evaluateSegaMarketSelection,
} from '../utils/segaFootball';

interface SegaMatchAnalysisPageProps {
  match: SegaMatch;
  analysis: SegaMatchAnalysis;
  isLocked: boolean;
  isSaved: boolean;
  onBack: () => void;
  onOpenLive: (match: SegaMatch) => void;
  onSaveToHistory: (match: SegaMatch) => void;
  onOpenReceipt: (match: SegaMatch, analysis: SegaMatchAnalysis) => void;
}

const FlagBox: React.FC<{ name: string; flag: string; imgUrl?: string }> = ({
  name,
  flag,
  imgUrl,
}) => {
  const [failed, setFailed] = useState(false);
  if (imgUrl && !failed) {
    return (
      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-slate-50 border border-blue-100 flex items-center justify-center p-2.5 mx-auto">
        <img
          src={imgUrl}
          alt={`Drapeau ${name}`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }
  return (
    <div
      aria-label={`Drapeau ${name}`}
      className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-3xl sm:text-4xl mx-auto select-none"
    >
      <span>{flag}</span>
    </div>
  );
};

function renderEvalBadge(status: 'WON' | 'LOST' | 'PENDING') {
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

export const SegaMatchAnalysisPage: React.FC<SegaMatchAnalysisPageProps> = ({
  match,
  analysis,
  isLocked,
  isSaved,
  onBack,
  onOpenLive,
  onSaveToHistory,
  onOpenReceipt,
}) => {
  const htCompleted =
    match.status === 'FINISHED' ||
    ((match.periodLabel || '').toLowerCase().includes('2ème') &&
      typeof match.score?.ht1 === 'number');

  const exactHtStatus = isLocked
    ? 'PENDING'
    : evaluateExactScoreOutcome(
        analysis.exactScoreHalfTime.score,
        match.score?.ht1 ?? (match.status === 'FINISHED' ? match.score?.t1 : undefined),
        match.score?.ht2 ?? (match.status === 'FINISHED' ? match.score?.t2 : undefined),
        htCompleted,
        match.status === 'LIVE'
      );

  const exactFtStatus = isLocked
    ? 'PENDING'
    : evaluateExactScoreOutcome(
        analysis.exactScoreFullTime.score,
        match.score?.t1,
        match.score?.t2,
        match.status === 'FINISHED',
        match.status === 'LIVE'
      );

  const primaryEval = isLocked
    ? 'PENDING'
    : evaluateSegaMarketSelection(
        analysis.primaryPick.selection,
        match.score,
        match.status,
        match.team1,
        match.team2,
        match.periodLabel
      );

  const secondaryEval = isLocked
    ? 'PENDING'
    : evaluateSegaMarketSelection(
        analysis.secondaryPick.selection,
        match.score,
        match.status,
        match.team1,
        match.team2,
        match.periodLabel
      );

  return (
    <div className="dz-category-shell dz-typography-scope max-w-4xl mx-auto px-3 sm:px-5 py-5 space-y-6 bg-slate-50 text-slate-900 min-h-[80vh]">
      {/* Barre de navigation retour */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="dz-secondary-btn bg-white hover:bg-blue-50 border border-blue-200 text-blue-700 shadow-xs"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Retour aux matchs SEGA</span>
        </button>

        <div className="dz-meta text-slate-500 flex items-center gap-2">
          <Clock className="w-4 h-4 text-blue-600 shrink-0" />
          <span>{match.clockLabel}</span>
          <span aria-hidden="true">·</span>
          <span>{match.periodLabel}</span>
        </div>
      </div>

      {/* Carte en-tête du match SEGA */}
      <section className="rounded-3xl bg-white border border-slate-200/80 shadow-[0_10px_30px_rgba(15,23,42,0.06)] overflow-hidden pb-5 space-y-4">
        <div className="px-5 text-center space-y-2.5">
          <div className="flex justify-center">
            <div className="inline-flex items-center gap-2 px-5 py-2 rounded-b-2xl bg-gradient-to-r from-[#0044B4] via-[#005CE6] to-[#0044B4] text-white shadow-[0_6px_16px_rgba(0,82,204,0.28)] max-w-full">
              <span className="text-[15px] sm:text-[17px] font-bold tracking-tight truncate">
                {match.leagueName} · SEGA
              </span>
            </div>
          </div>
          <p className="dz-meta">
            {match.startDate} · {match.startTime} ·{' '}
            {match.sourceType === 'API_22BET' ? 'Flux officiel' : 'Saisie manuelle'}
          </p>
        </div>

        <div className="px-4 sm:px-6 pt-1">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6">
            <div className="text-center space-y-2.5 min-w-0">
              <FlagBox name={match.team1} flag={match.team1Flag} imgUrl={match.team1Img} />
              <h1 className="dz-team-name-lg break-words">
                {match.team1}
              </h1>
            </div>

            <div className="text-center px-2">
              {match.score ? (
                <div className="space-y-1">
                  <div className="dz-score-lg">
                    {match.score.t1} - {match.score.t2}
                  </div>
                  {typeof match.score.ht1 === 'number' && (
                    <div className="dz-meta">
                      MT {match.score.ht1} - {match.score.ht2 ?? 0}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="text-[30px] sm:text-[38px] font-extrabold text-[#0756C9] tracking-tight leading-none">
                    VS
                  </div>
                  <div className="dz-meta">{match.startTime}</div>
                </div>
              )}
            </div>

            <div className="text-center space-y-2.5 min-w-0">
              <FlagBox name={match.team2} flag={match.team2Flag} imgUrl={match.team2Img} />
              <h2 className="dz-team-name-lg break-words">
                {match.team2}
              </h2>
            </div>
          </div>
        </div>

        {/* Cotes du marché */}
        {(match.odds.v1 || match.odds.vx || match.odds.v2 || match.odds.totalLine) && (
          <div className="px-4 sm:px-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center tabular-nums">
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 py-3 px-2">
                <div className="dz-stat-label">Victoire 1</div>
                <div className="dz-stat-value mt-0.5">
                  {match.odds.v1 ? match.odds.v1.toFixed(2) : '—'}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 py-3 px-2">
                <div className="dz-stat-label">Match Nul (X)</div>
                <div className="dz-stat-value mt-0.5">
                  {match.odds.vx ? match.odds.vx.toFixed(2) : '—'}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 py-3 px-2">
                <div className="dz-stat-label">Victoire 2</div>
                <div className="dz-stat-value mt-0.5">
                  {match.odds.v2 ? match.odds.v2.toFixed(2) : '—'}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 py-3 px-2">
                <div className="dz-stat-label">
                  Total +{match.odds.totalLine ?? 2.5}
                </div>
                <div className="dz-stat-value mt-0.5">
                  {match.odds.totalOver ? match.odds.totalOver.toFixed(2) : '—'}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Si accès pronostics verrouillé */}
      {isLocked ? (
        <section className="dz-match-card bg-white border border-blue-200 p-6 sm:p-8 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 text-[#0756C9] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="dz-section-title dz-section-title-dark">
            Analyse IA SEGA réservée aux membres autorisés
          </h3>
          <p className="dz-body max-w-md mx-auto">
            Les informations du match et les cotes restent accessibles. Les pronostics et scores
            exacts sont actuellement verrouillés pendant la pause des abonnements VIP.
          </p>
        </section>
      ) : (
        <>
          {/* Scores Exacts (1ère Mi-Temps + Score Final) */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="dz-match-card bg-white border border-slate-200/80 p-5 sm:p-6 space-y-3 shadow-[0_6px_22px_rgba(15,23,42,0.05)]">
              <div className="flex items-center justify-between gap-2">
                <span className="dz-card-title inline-flex items-center gap-2">
                  <Target className="w-4 h-4 text-[#0756C9] shrink-0" />
                  <span>Score exact 1ère mi-temps</span>
                </span>
                {renderEvalBadge(exactHtStatus)}
              </div>

              <div className="rounded-2xl bg-[#E6EFFC] p-4 text-center space-y-1.5">
                <div className="dz-score-lg">
                  {analysis.exactScoreHalfTime.score}
                </div>
                <div className="dz-meta">
                  Cote @{analysis.exactScoreHalfTime.odd.toFixed(2)} · Probabilité{' '}
                  {analysis.exactScoreHalfTime.probability}% · Confiance{' '}
                  {analysis.exactScoreHalfTime.confidence}%
                </div>
              </div>

              {analysis.exactScoreHalfTime.alternatives.length > 0 && (
                <div className="dz-meta">
                  <span>Autres scores possibles : </span>
                  {analysis.exactScoreHalfTime.alternatives
                    .map((a) => `${a.score} (${a.probability}%)`)
                    .join(' · ')}
                </div>
              )}

              {analysis.exactScoreHalfTime.historicalBasis && (
                <p className="dz-meta">
                  {analysis.exactScoreHalfTime.historicalBasis}
                </p>
              )}
            </div>

            <div className="dz-match-card bg-white border border-slate-200/80 p-5 sm:p-6 space-y-3 shadow-[0_6px_22px_rgba(15,23,42,0.05)]">
              <div className="flex items-center justify-between gap-2">
                <span className="dz-card-title inline-flex items-center gap-2">
                  <Target className="w-4 h-4 text-[#0756C9] shrink-0" />
                  <span>Score exact final</span>
                </span>
                {renderEvalBadge(exactFtStatus)}
              </div>

              <div className="rounded-2xl bg-[#E6EFFC] p-4 text-center space-y-1.5">
                <div className="dz-score-lg">
                  {analysis.exactScoreFullTime.score}
                </div>
                <div className="dz-meta">
                  Cote @{analysis.exactScoreFullTime.odd.toFixed(2)} · Probabilité{' '}
                  {analysis.exactScoreFullTime.probability}% · Confiance{' '}
                  {analysis.exactScoreFullTime.confidence}%
                </div>
              </div>

              {analysis.exactScoreFullTime.alternatives.length > 0 && (
                <div className="dz-meta">
                  <span>Autres scores possibles : </span>
                  {analysis.exactScoreFullTime.alternatives
                    .map((a) => `${a.score} (${a.probability}%)`)
                    .join(' · ')}
                </div>
              )}

              {analysis.exactScoreFullTime.historicalBasis && (
                <p className="dz-meta">
                  {analysis.exactScoreFullTime.historicalBasis}
                </p>
              )}
            </div>
          </section>

          {/* Pronostic principal & Option secondaire */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="dz-match-card bg-white border border-blue-200 p-5 space-y-2 shadow-[0_6px_22px_rgba(15,23,42,0.05)]">
              <div className="flex items-center justify-between gap-2 dz-meta text-[#0756C9]">
                <span>Pronostic principal · {analysis.primaryPick.title}</span>
                {renderEvalBadge(primaryEval)}
              </div>
              <div className="dz-kpi-value">
                {analysis.primaryPick.selection}
              </div>
              <div className="flex items-center gap-3 dz-meta">
                <span>Cote @{analysis.primaryPick.odd.toFixed(2)}</span>
                <span aria-hidden="true">·</span>
                <span>Prob. {analysis.primaryPick.probability}%</span>
                <span aria-hidden="true">·</span>
                <span>Conf. {analysis.primaryPick.confidence}%</span>
              </div>
              <p className="dz-body">
                {analysis.primaryPick.reasoning}
              </p>
            </div>

            <div className="dz-match-card bg-white border border-slate-200/80 p-5 space-y-2 shadow-[0_6px_22px_rgba(15,23,42,0.05)]">
              <div className="flex items-center justify-between gap-2 dz-meta">
                <span>Option secondaire · {analysis.secondaryPick.title}</span>
                {renderEvalBadge(secondaryEval)}
              </div>
              <div className="dz-section-title dz-section-title-dark">
                {analysis.secondaryPick.selection}
              </div>
              <div className="flex items-center gap-3 dz-meta">
                <span>Cote @{analysis.secondaryPick.odd.toFixed(2)}</span>
                <span aria-hidden="true">·</span>
                <span>Prob. {analysis.secondaryPick.probability}%</span>
                <span aria-hidden="true">·</span>
                <span>Conf. {analysis.secondaryPick.confidence}%</span>
              </div>
              <p className="dz-body">
                {analysis.secondaryPick.reasoning}
              </p>
            </div>
          </section>

          {/* Probabilités 1X2 & détaillées */}
          <section className="dz-match-card bg-white border border-slate-200/80 p-5 sm:p-6 space-y-5 shadow-[0_6px_22px_rgba(15,23,42,0.05)]">
            <h3 className="dz-section-title dz-section-title-dark flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#0756C9]" />
              <span>Probabilités de Victoire</span>
            </h3>

            <div className="grid grid-cols-3 divide-x divide-slate-200/90 text-center tabular-nums">
              {[
                { label: match.team1, value: analysis.probabilities.prob1, bar: 'bg-[#0756C9]' },
                { label: 'Match Nul', value: analysis.probabilities.probX, bar: 'bg-[#7A9FD4]' },
                { label: match.team2, value: analysis.probabilities.prob2, bar: 'bg-[#F5B700]' },
              ].map((item) => (
                <div key={item.label} className="px-1.5 sm:px-3 space-y-2 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="dz-percent">
                      {item.value}%
                    </div>
                    <div className="dz-stat-label truncate mt-1">{item.label}</div>
                  </div>
                  <div className="h-2 rounded-full bg-[#DCE7F7] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${item.bar} transition-all duration-500`}
                      style={{ width: `${Math.min(100, Math.max(4, item.value))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 tabular-nums">
              <div className="rounded-2xl bg-slate-50 p-3">
                <div className="dz-stat-label">Double Chance</div>
                <div className="dz-stat-value mt-0.5">
                  1X {analysis.probabilities.dc1X}% · X2 {analysis.probabilities.dcX2}%
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 p-3">
                <div className="dz-stat-label">Total Buts</div>
                <div className="dz-stat-value mt-0.5">
                  +1.5 {analysis.probabilities.over15}% · +2.5 {analysis.probabilities.over25}%
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 p-3">
                <div className="dz-stat-label">Les 2 marquent</div>
                <div className="dz-stat-value mt-0.5">
                  OUI {analysis.probabilities.bttsYes}% · NON {analysis.probabilities.bttsNo}%
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 p-3">
                <div className="dz-stat-label">1ère Mi-Temps</div>
                <div className="dz-stat-value mt-0.5">
                  +0.5 {analysis.probabilities.htOver05}% · MT {analysis.predictedHalfTime}
                </div>
              </div>
            </div>
          </section>

          {/* 4 marchés analysés */}
          <section className="dz-match-card bg-white border border-slate-200/80 p-5 sm:p-6 space-y-4 shadow-[0_6px_22px_rgba(15,23,42,0.05)]">
            <h3 className="dz-section-title dz-section-title-dark">Marchés détaillés</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {analysis.markets.map((mk) => {
                const status = evaluateSegaMarketSelection(
                  mk.selection,
                  match.score,
                  match.status,
                  match.team1,
                  match.team2,
                  match.periodLabel
                );
                return (
                  <div
                    key={mk.market}
                    className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 dz-meta">
                      <span>{mk.title}</span>
                      {status !== 'PENDING' ? (
                        renderEvalBadge(status)
                      ) : (
                        <span className="text-[#0756C9] font-semibold">
                          {mk.probability}% · @{mk.odd.toFixed(2)}
                        </span>
                      )}
                    </div>
                    <div className="dz-card-title">{mk.selection}</div>
                    <div className="h-2 rounded-full bg-[#DCE7F7] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0756C9]"
                        style={{ width: `${Math.min(100, Math.max(8, mk.probability))}%` }}
                      />
                    </div>
                    <p className="dz-body">{mk.reasoning}</p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Statistiques historiques des deux équipes */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[analysis.team1Stats, analysis.team2Stats].map((st) => (
              <div
                key={st.team}
                className="dz-match-card bg-white border border-slate-200/80 p-5 space-y-3 shadow-[0_6px_22px_rgba(15,23,42,0.05)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <h4 className="dz-card-title">
                    {st.flag} {st.team}
                  </h4>
                  <span className="dz-meta">
                    {st.fromRecordedHistory
                      ? `${st.matchesSampled} match(s) analysé(s)`
                      : 'Profil statistique de base'}
                  </span>
                </div>

                <div className="space-y-2 tabular-nums">
                  <div className="flex justify-between">
                    <span className="dz-stat-label">Attaque / Défense</span>
                    <span className="dz-stat-value">
                      {st.attack} / {st.defense}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="dz-stat-label">Taux de victoire</span>
                    <span className="dz-stat-value">{st.winRate}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="dz-stat-label">Moy. buts marqués</span>
                    <span className="dz-stat-value">
                      {st.avgGoalsFor.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="dz-stat-label">Moy. buts encaissés</span>
                    <span className="dz-stat-value">
                      {st.avgGoalsAgainst.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="dz-stat-label">But en 1ère mi-temps</span>
                    <span className="dz-stat-value">{st.firstHalfGoalRate}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="dz-stat-label">Plus de 2.5 buts</span>
                    <span className="dz-stat-value">{st.over25Rate}%</span>
                  </div>
                </div>
              </div>
            ))}
          </section>

          {/* Raisons clés & Avertissement */}
          <section className="dz-match-card bg-white border border-slate-200/80 p-5 sm:p-6 space-y-3 shadow-[0_6px_22px_rgba(15,23,42,0.05)]">
            <h3 className="dz-section-title flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-[#0756C9]" />
              <span>
                Analyse IA ({analysis.confidenceLabel} · {analysis.globalConfidence}%)
              </span>
            </h3>
            <ul className="space-y-2 dz-body list-disc pl-5">
              {analysis.keyReasons.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
            <div className="pt-3 flex items-start gap-2 dz-meta border-t border-slate-100">
              <ShieldAlert className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <span>{analysis.disclaimer}</span>
            </div>
          </section>

          {/* Actions secondaires */}
          <div className="flex flex-wrap items-center gap-3 pb-6">
            <button
              type="button"
              onClick={() => onOpenLive(match)}
              className="dz-secondary-btn bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Tv className="w-4 h-4" />
              <span>{match.status === 'LIVE' ? 'Regarder en direct' : 'Suivre le match'}</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenReceipt(match, analysis)}
              className="dz-secondary-btn bg-white hover:bg-blue-50 border border-blue-200 text-blue-700"
            >
              <Receipt className="w-4 h-4" />
              <span>Infos pari</span>
            </button>

            <button
              type="button"
              onClick={() => onSaveToHistory(match)}
              className={`dz-secondary-btn border ${
                isSaved
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              <Save className="w-4 h-4" />
              <span>{isSaved ? 'Enregistré' : 'Historiser'}</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
};
