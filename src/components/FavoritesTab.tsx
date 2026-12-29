import React, { useState } from 'react';
import { MatchData } from '../types';
import { MatchCard } from './MatchCard';
import { Heart, Trophy, ArrowRight, Bell } from 'lucide-react';
import { PushNotificationBanner } from './PushNotificationBanner';
import { PushNotificationModal } from './PushNotificationModal';

interface FavoritesTabProps {
  favoriteMatchIds: string[];
  favoriteLeagueIds: string[];
  matches: MatchData[];
  onToggleFavoriteMatch: (matchId: string) => void;
  onOpenStats: (match: MatchData) => void;
  onOpenTracker?: (match: MatchData) => void;
  onOpenAiAnalysis?: (match: MatchData) => void;
  onGoToLeagues: () => void;
}

const KNOWN_COMPETITION_NAMES: Record<string, string> = {
  'ger.1': 'Bundesliga',
  'ger.2': '2. Bundesliga',
  'ger.dfb_pokal': 'DFB Pokal',
  'eng.1': 'Premier League',
  'eng.2': 'Championship',
  'eng.3': 'League One',
  'eng.4': 'League Two',
  'eng.5': 'National League',
  'eng.fa': 'FA Cup',
  'eng.league_cup': 'League Cup (Carabao Cup)',
  'esp.1': 'La Liga',
  'esp.2': 'Segunda División',
  'esp.copa_del_rey': 'Copa del Rey',
  'ita.1': 'Serie A',
  'ita.2': 'Serie B',
  'ita.3': 'Serie C',
  'ita.coppa_italia': 'Coppa Italia',
  'fra.1': 'Ligue 1',
  'fra.2': 'Ligue 2',
  'fra.coupe_de_france': 'Coupe de France',
  'uefa.champions': 'Ligue des champions UEFA',
  'uefa.europa': 'Ligue Europa',
  'uefa.europa.conf': 'Ligue Conférence UEFA',
  'uefa.nations': 'Ligue des nations UEFA',
  'caf.nations': "Coupe d'Afrique des nations",
  'caf.champions': 'Ligue des champions CAF',
  'caf.confed': 'Coupe de la Confédération CAF',
};

export const FavoritesTab: React.FC<FavoritesTabProps> = ({
  favoriteMatchIds,
  favoriteLeagueIds,
  matches,
  onToggleFavoriteMatch,
  onOpenStats,
  onOpenTracker,
  onOpenAiAnalysis,
  onGoToLeagues,
}) => {
  const [isPushModalOpen, setIsPushModalOpen] = useState(false);

  const favoriteMatches = matches.filter((m) => favoriteMatchIds.includes(m.id));

  const isEmpty = favoriteMatches.length === 0 && favoriteLeagueIds.length === 0;

  if (isEmpty) {
    return (
      <div className="max-w-md mx-auto px-4 py-12 text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-sky-50 dark:bg-[#0B204A] text-sky-600 dark:text-amber-300 border border-sky-200 dark:border-amber-400/40 flex items-center justify-center mx-auto shadow-sm">
          <Heart className="w-8 h-8" />
        </div>

        <div>
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mb-1">
            Aucun favori enregistré
          </h3>
          <p className="text-xs text-slate-500 dark:text-sky-100/75 leading-relaxed max-w-xs mx-auto">
            Ajoutez vos rencontres et championnats préférés en cliquant sur l&apos;icône étoile ⭐ ou cœur pour recevoir des alertes push 30 minutes avant le coup d&apos;envoi.
          </p>
        </div>

        <button
          onClick={onGoToLeagues}
          className="px-5 py-3 rounded-2xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-110 text-white text-xs font-bold shadow-md shadow-sky-900/25 border border-sky-300/40 inline-flex items-center gap-2 transition"
        >
          <span>Explorer les championnats</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-4 space-y-5">
      {/* 1. Bannière d'alerte Web Push 30 min avant le coup d'envoi */}
      <PushNotificationBanner
        favoriteMatchIds={favoriteMatchIds}
        onOpenSettingsModal={() => setIsPushModalOpen(true)}
      />

      {/* 2. Favorite Leagues Summary */}
      {favoriteLeagueIds.length > 0 && (
        <div className="bg-white/95 dark:bg-[#061329] rounded-2xl p-4 border border-slate-200/80 dark:border-sky-800/60 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-xs font-extrabold text-slate-500 dark:text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-sky-600 dark:text-amber-400" />
              Championnats Favoris ({favoriteLeagueIds.length})
            </h3>
            <button
              type="button"
              onClick={onGoToLeagues}
              className="text-xs font-bold text-sky-600 dark:text-amber-300 hover:underline"
            >
              Ouvrir Championnats
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {favoriteLeagueIds.map((league) => (
              <button
                key={league}
                type="button"
                onClick={onGoToLeagues}
                className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-[#0B204A] text-sky-700 dark:text-amber-300 border border-sky-200 dark:border-sky-700/70 text-xs font-bold flex items-center gap-1.5 hover:bg-sky-100 transition"
              >
                {KNOWN_COMPETITION_NAMES[league] || league}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 3. Favorite Matches */}
      {favoriteMatches.length > 0 ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold text-slate-500 dark:text-sky-200/80 uppercase tracking-wider flex items-center gap-1.5">
              <Heart className="w-4 h-4 text-sky-500 dark:text-amber-300" />
              <span>Matchs en Favoris ({favoriteMatches.length})</span>
            </h3>

            <button
              onClick={() => setIsPushModalOpen(true)}
              className="text-[11px] font-bold text-sky-600 dark:text-amber-300 hover:underline flex items-center gap-1"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Gérer les alertes 30 min</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {favoriteMatches.map((match, idx) => (
              <div key={match.id} className="relative group">
                <MatchCard
                  index={idx}
                  match={match}
                  isFavorite={true}
                  onToggleFavorite={onToggleFavoriteMatch}
                  onOpenStats={onOpenStats}
                  onOpenTracker={onOpenTracker}
                  onOpenAiAnalysis={onOpenAiAnalysis}
                />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="p-6 text-center text-xs text-slate-500 dark:text-sky-200/70 bg-white/95 dark:bg-[#061329] rounded-2xl border border-slate-200/80 dark:border-sky-800/60">
          Aucun match en favori pour l&apos;instant.
        </div>
      )}

      {/* Modal de configuration & test des notifications push */}
      <PushNotificationModal
        isOpen={isPushModalOpen}
        onClose={() => setIsPushModalOpen(false)}
        favoriteMatchIds={favoriteMatchIds}
      />
    </div>
  );
};
