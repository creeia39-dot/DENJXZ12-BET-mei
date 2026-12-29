import React from 'react';
import { MatchData } from '../types';
import {
  Star as StarIcon,
  Brain,
  Calendar,
  Clock,
  Tv,
  Users,
  Lock,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { getClubLogo } from '../utils/clubLogos';
import {
  formatRealOddDisplay,
  getOddsSourceLabel,
  hasVerifiedBookmakerOdds,
  UNAVAILABLE_ODD_LABEL,
} from '../utils/oddsVerifier';

interface MatchCardProps {
  match: MatchData;
  isFavorite: boolean;
  onToggleFavorite: (matchId: string) => void;
  onOpenStats?: (match: MatchData) => void;
  onOpenTracker?: (match: MatchData) => void;
  onOpenAiAnalysis?: (match: MatchData) => void;
  index?: number;
  isHighlighted?: boolean;
}

const cardVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: (i: number = 0) => ({
    opacity: 1,
    y: 0,
    transition: {
      delay: Math.min(i * 0.03, 0.2),
      duration: 0.22,
      ease: [0.22, 1, 0.36, 1],
    },
  }),
};

function formatMatchDateBadge(startDate?: string, startTime?: string): string {
  const timeText = startTime || '--:--';
  if (!startDate) return timeText;
  const todayStr = new Date().toISOString().split('T')[0];
  const tomorrowStr = new Date(Date.now() + 86400000).toISOString().split('T')[0];

  if (startDate === todayStr) return `Aujourd'hui · ${timeText}`;
  if (startDate === tomorrowStr) return `Demain · ${timeText}`;

  const parsed = new Date(`${startDate}T12:00:00Z`);
  if (!isNaN(parsed.getTime())) {
    const label = parsed.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
    });
    return `${label} · ${timeText}`;
  }
  return `${startDate} · ${timeText}`;
}

export const MatchCard: React.FC<MatchCardProps> = ({
  match,
  isFavorite,
  onToggleFavorite,
  onOpenStats,
  onOpenTracker,
  onOpenAiAnalysis,
  index = 0,
  isHighlighted = false,
}) => {
  const isLive = match.status === 'LIVE';
  const isFinished = match.status === 'FINISHED';

  const logo1 = match.team1Logo || getClubLogo(match.team1);
  const logo2 = match.team2Logo || getClubLogo(match.team2);

  const statusLabel = isLive
    ? `En direct${match.score?.period ? ` · ${match.score.period}` : ''}`
    : isFinished
    ? 'Terminé'
    : 'À venir';

  const statusBadgeClass = isLive
    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/35'
    : isFinished
    ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-300/70 dark:border-slate-700'
    : 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60';

  const dateTimeLabel = formatMatchDateBadge(match.startDate, match.startTime);
  const hasRealOdds = hasVerifiedBookmakerOdds(match.odds);
  const oddsSourceLabel = getOddsSourceLabel(match.odds);

  return (
    <motion.div
      id={`match-card-${match.id}`}
      custom={index}
      initial="hidden"
      animate="visible"
      variants={cardVariants}
      className={`dz-match-card bg-white/95 dark:bg-[#061329]/95 border shadow-xs hover:-translate-y-0.5 overflow-hidden backdrop-blur-xs ${
        isHighlighted
          ? 'border-[#38BDF8] ring-2 ring-sky-400/40 shadow-lg'
          : isLive
          ? 'border-rose-400/55 dark:border-rose-500/45 shadow-sm'
          : 'border-slate-200/90 dark:border-sky-800/55 hover:border-sky-500/60 dark:hover:border-amber-400/60'
      }`}
    >
      {/* En-tête de carte : Championnat + Statut + Étoile Favoris */}
      <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-sky-900/55">
        <div className="flex items-center gap-2 min-w-0">
          {match.isBigClubMatch && (
            <span
              className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300/70 dark:border-amber-400/40 text-[10px] font-black uppercase tracking-wide shrink-0"
              title={(match.bigClubNames || []).join(' vs ')}
            >
              Grand club
            </span>
          )}
          <span className="dz-competition text-slate-700 dark:text-sky-100/90 truncate">
            {match.league}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {match.predictionLocked && (
            <span
              className="dz-status-label px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-[#0B204A] border border-slate-200 dark:border-amber-400/35 text-slate-600 dark:text-amber-300"
              title="Pronostic verrouillé"
            >
              <Lock className="w-3 h-3 shrink-0" />
              <span>Pronostic</span>
            </span>
          )}

          <span
            className={`dz-status-label px-2.5 py-0.5 rounded-full border ${statusBadgeClass}`}
          >
            {isLive && (
              <span className="relative flex h-1.5 w-1.5 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-rose-500" />
              </span>
            )}
            <span>{statusLabel}</span>
          </span>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(match.id);
            }}
            aria-label={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            className="min-w-[38px] min-h-[38px] rounded-full flex items-center justify-center text-slate-400 hover:bg-sky-50 dark:hover:bg-[#0B204A] transition"
            title={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          >
            <StarIcon
              className={`w-4 h-4 ${
                isFavorite
                  ? 'fill-sky-500 text-sky-500 dark:fill-amber-400 dark:text-amber-400'
                  : 'text-slate-300 dark:text-slate-600 hover:text-sky-500'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Corps de carte : Équipe Domicile | VS / Score | Équipe Extérieure */}
      <div className="px-4 py-4 space-y-4">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          {/* Équipe Domicile */}
          <div className="flex flex-col items-center text-center gap-2 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-slate-50 dark:bg-[#0B204A] border border-slate-200/80 dark:border-sky-800/60 p-1.5 flex items-center justify-center shrink-0">
              {logo1 ? (
                <img
                  src={logo1}
                  alt={match.team1}
                  className="w-full h-full object-contain"
                  loading="lazy"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              ) : (
                <span className="dz-meta text-slate-700 dark:text-sky-100">
                  {match.team1.slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <span className="dz-team-name text-slate-900 dark:text-white line-clamp-2 w-full">
              {match.team1}
            </span>
          </div>

          {/* Centre : VS ou Score officiel + Date/Heure */}
          <div className="flex flex-col items-center justify-center px-2 shrink-0">
            {isLive || (isFinished && match.score) ? (
              <div
                className={`px-3 py-1.5 rounded-xl dz-score border ${
                  isLive
                    ? 'bg-rose-500/10 text-rose-600 dark:text-rose-300 border-rose-400/35'
                    : 'bg-slate-100 dark:bg-[#0B204A] text-slate-900 dark:text-white border-slate-200 dark:border-sky-800/60'
                }`}
              >
                {match.score?.t1 ?? 0} - {match.score?.t2 ?? 0}
              </div>
            ) : (
              <div className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#0B204A] border border-slate-200/80 dark:border-sky-800/60 dz-score-vs text-slate-700 dark:text-sky-100">
                VS
              </div>
            )}

            <div className="mt-2 inline-flex items-center gap-1 dz-meta text-slate-500 dark:text-sky-200/75 whitespace-nowrap">
              {isLive ? (
                <Clock className="w-3.5 h-3.5 text-rose-500 shrink-0" />
              ) : (
                <Calendar className="w-3.5 h-3.5 text-sky-600 dark:text-amber-300 shrink-0" />
              )}
              <span>{dateTimeLabel}</span>
            </div>
          </div>

          {/* Équipe Extérieure */}
          <div className="flex flex-col items-center text-center gap-2 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-slate-50 dark:bg-[#0B204A] border border-slate-200/80 dark:border-sky-800/60 p-1.5 flex items-center justify-center shrink-0">
              {logo2 ? (
                <img
                  src={logo2}
                  alt={match.team2}
                  className="w-full h-full object-contain"
                  loading="lazy"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              ) : (
                <span className="dz-meta text-slate-700 dark:text-sky-100">
                  {match.team2.slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <span className="dz-team-name text-slate-900 dark:text-white line-clamp-2 w-full">
              {match.team2}
            </span>
          </div>
        </div>

        {/* Cotes réelles bookmaker (1 / X / 2) + Source ou Cote indisponible */}
        <div className="rounded-xl bg-slate-50/90 dark:bg-[#081736]/90 border border-slate-200/80 dark:border-sky-800/50 px-2.5 py-2 flex flex-col gap-1.5">
          {hasRealOdds ? (
            <>
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-lg bg-white dark:bg-[#0B204A] border border-slate-200/70 dark:border-sky-800/50 py-1 px-1.5">
                  <span className="block text-[9px] font-bold text-slate-400">1</span>
                  <span className="block text-xs font-mono font-black text-slate-900 dark:text-white tabular-nums">
                    {formatRealOddDisplay(match.odds?.v1, match.odds)}
                  </span>
                </div>
                <div className="rounded-lg bg-white dark:bg-[#0B204A] border border-slate-200/70 dark:border-sky-800/50 py-1 px-1.5">
                  <span className="block text-[9px] font-bold text-slate-400">X</span>
                  <span className="block text-xs font-mono font-black text-slate-900 dark:text-white tabular-nums">
                    {formatRealOddDisplay(match.odds?.vx, match.odds)}
                  </span>
                </div>
                <div className="rounded-lg bg-white dark:bg-[#0B204A] border border-slate-200/70 dark:border-sky-800/50 py-1 px-1.5">
                  <span className="block text-[9px] font-bold text-slate-400">2</span>
                  <span className="block text-xs font-mono font-black text-slate-900 dark:text-white tabular-nums">
                    {formatRealOddDisplay(match.odds?.v2, match.odds)}
                  </span>
                </div>
              </div>
              {oddsSourceLabel && (
                <div className="text-[10px] font-semibold text-slate-500 dark:text-sky-200/70 text-center truncate">
                  Source : {oddsSourceLabel}
                </div>
              )}
            </>
          ) : (
            <div className="text-center text-[11px] font-bold text-slate-500 dark:text-sky-200/70 py-0.5">
              {UNAVAILABLE_ODD_LABEL}
            </div>
          )}
        </div>

        {/* Résumé IA & Pronostics (affiché uniquement si autorisé / non verrouillé) */}
        {!match.predictionLocked && match.prediction && match.prediction.confidence > 0 && (
          <div className="rounded-xl bg-slate-50 dark:bg-[#0B204A]/70 border border-slate-200/80 dark:border-sky-800/55 p-2.5 space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold text-slate-900 dark:text-white truncate">
                {match.prediction.badge}
              </span>
              <span className="font-mono font-black text-[#0052CC] dark:text-amber-300 shrink-0 tabular-nums">
                {Math.round(match.prediction.confidence)}% conf.
              </span>
            </div>
            {(match.prediction.secondaryBet?.label ||
              match.prediction.safeAlternative?.bet ||
              match.prediction.topExactScore?.score) && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-slate-600 dark:text-sky-200/80">
                {match.prediction.secondaryBet?.label && (
                  <span className="truncate">
                    Alt : <strong className="text-slate-800 dark:text-sky-100">{match.prediction.secondaryBet.label}</strong>
                  </span>
                )}
                {!match.prediction.secondaryBet?.label && match.prediction.safeAlternative?.bet && (
                  <span className="truncate">
                    Sécurité : <strong className="text-slate-800 dark:text-sky-100">{match.prediction.safeAlternative.bet}</strong>
                  </span>
                )}
                {match.prediction.topExactScore?.score && (
                  <span className="font-mono shrink-0">
                    Score : <strong className="text-slate-800 dark:text-sky-100">{match.prediction.topExactScore.score}</strong>
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Barre d'actions : VOIR L'ANALYSE (Bouton principal) + options neutres */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            data-tour="match-analysis-btn"
            onClick={(e) => {
              e.stopPropagation();
              onOpenAiAnalysis?.(match);
            }}
            className="flex-1 dz-analyse-btn bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-110 text-white shadow-sm shadow-sky-600/20"
          >
            <Brain className="w-4 h-4 shrink-0" />
            <span>ANALYSE</span>
          </button>

          {isLive && onOpenTracker && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenTracker(match);
              }}
              title="Direct 2D"
              aria-label="Ouvrir le suivi en direct 2D"
              className="dz-secondary-btn bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 hover:bg-rose-100 dark:hover:bg-rose-900/50 shrink-0"
            >
              <Tv className="w-4 h-4" />
              <span className="hidden xs:inline">Direct 2D</span>
            </button>
          )}

          {onOpenStats && (
            <button
              type="button"
              data-tour="match-stats-btn"
              onClick={(e) => {
                e.stopPropagation();
                onOpenStats(match);
              }}
              title="Face-à-face"
              aria-label="Voir les confrontations directes"
              className="min-h-[48px] min-w-[48px] px-2.5 rounded-xl bg-slate-100 dark:bg-[#0B204A] text-slate-700 dark:text-sky-100 border border-slate-200 dark:border-sky-800/60 inline-flex items-center justify-center hover:bg-slate-200 dark:hover:bg-[#102C64] transition shrink-0"
            >
              <Users className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
};
