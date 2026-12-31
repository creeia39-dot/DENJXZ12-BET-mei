import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  UserCheck,
  UserPlus,
  Trophy,
  Award,
  Flame,
  Target,
  CheckCircle2,
  XCircle,
  Clock,
  Users,
  Search,
  Plus,
  Edit3,
  Crown,
  ArrowLeft,
  ShieldCheck,
  RefreshCw,
  ChevronRight,
  BarChart3,
  Eye,
  X,
} from 'lucide-react';
import {
  MatchAiCardSummary,
  MatchAiDetailedAnalysis,
  MatchData,
  TipsterBadge,
  TipsterChallenge,
  TipsterLevelName,
  TipsterPredictionRecord,
  TipsterProfilePayload,
  TipsterPublicSummary,
} from '../types';
import { useAuth } from '../context/AuthContext';
import { getClubLogo } from '../utils/clubLogos';
import { MatchPresentationCard } from './MatchPresentationCard';

interface TipsterProfileTabProps {
  matches: MatchData[];
  onOpenProfileModal: () => void;
  onOpenAiAnalysisForMatch?: (matchId: string) => void;
}

type ProfileSubTab = 'all' | 'predictions' | 'challenges';

const LEVEL_STYLES: Record<
  TipsterLevelName,
  { badgeClass: string; barClass: string; rankLabel: string }
> = {
  Débutant: {
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    barClass: 'bg-slate-400',
    rankLabel: 'Palier 1 / 5',
  },
  Pronostiqueur: {
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    barClass: 'bg-blue-500',
    rankLabel: 'Palier 2 / 5',
  },
  Expert: {
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    barClass: 'bg-emerald-500',
    rankLabel: 'Palier 3 / 5',
  },
  Professionnel: {
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    barClass: 'bg-indigo-600',
    rankLabel: 'Palier 4 / 5',
  },
  Légende: {
    badgeClass: 'bg-blue-600 text-white border-blue-600',
    barClass: 'bg-blue-700',
    rankLabel: 'Palier 5 / 5',
  },
};

function renderBadgeIcon(key: TipsterBadge['iconKey'], unlocked: boolean) {
  const cls = `w-5 h-5 ${unlocked ? 'text-blue-600' : 'text-slate-400'}`;
  switch (key) {
    case 'flame':
      return <Flame className={cls} />;
    case 'trophy':
      return <Trophy className={cls} />;
    case 'users':
      return <Users className={cls} />;
    case 'award':
      return <Award className={cls} />;
    case 'check_circle':
      return <CheckCircle2 className={cls} />;
    default:
      return <Target className={cls} />;
  }
}

export const TipsterProfileTab: React.FC<TipsterProfileTabProps> = ({
  matches,
  onOpenProfileModal,
  onOpenAiAnalysisForMatch,
}) => {
  const { user, authFetch } = useAuth();
  const [selectedUserId, setSelectedUserId] = useState<string>('me');
  const [activeSubTab, setActiveSubTab] = useState<ProfileSubTab>('all');
  const [directoryOpen, setDirectoryOpen] = useState<boolean>(false);
  const [directorySearch, setDirectorySearch] = useState<string>('');

  const [payload, setPayload] = useState<TipsterProfilePayload | null>(null);
  const [directory, setDirectory] = useState<TipsterPublicSummary[]>([]);
  const [availableMatches, setAvailableMatches] = useState<MatchAiCardSummary[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Publication de pronostic + fiche visuelle automatique + prévisualisation
  const [showPublishBox, setShowPublishBox] = useState<boolean>(false);
  const [publishMatchId, setPublishMatchId] = useState<string>('');
  const [publishMarketType, setPublishMarketType] = useState<string>('1');
  const [publishExactScore, setPublishExactScore] = useState<string>('2 - 1');
  const [publishNote, setPublishNote] = useState<string>('');
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [showPreviewModal, setShowPreviewModal] = useState<boolean>(false);

  // Cache local des analyses détaillées réelles par matchId
  const [analysisCache, setAnalysisCache] = useState<Record<string, MatchAiDetailedAnalysis>>({});
  const [isLoadingMatchAnalysis, setIsLoadingMatchAnalysis] = useState<boolean>(false);

  // Liste abonnés / abonnements
  const [socialListModal, setSocialListModal] = useState<'followers' | 'following' | null>(null);

  // Suivi / Défis états en cours
  const [followLoadingId, setFollowLoadingId] = useState<string | null>(null);
  const [claimingChallengeId, setClaimingChallengeId] = useState<string | null>(null);

  const loadData = useCallback(
    async (targetId: string) => {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const [profRes, dirRes, matchListRes] = await Promise.all([
          authFetch(`/api/tipsters/profile/${encodeURIComponent(targetId)}`),
          authFetch('/api/tipsters/directory'),
          authFetch('/api/match-ai/list'),
        ]);

        const profJson = await profRes.json();
        if (!profRes.ok || !profJson?.success) {
          throw new Error(profJson?.error || 'Impossible de charger ce profil.');
        }

        setPayload({
          profile: profJson.profile,
          xpBreakdown: profJson.xpBreakdown,
          badges: profJson.badges || [],
          predictions: profJson.predictions || [],
          challenges: profJson.challenges || [],
          followersList: profJson.followersList || [],
          followingList: profJson.followingList || [],
        });

        const dirJson = await dirRes.json().catch(() => null);
        if (dirRes.ok && dirJson?.success && Array.isArray(dirJson.tipsters)) {
          setDirectory(dirJson.tipsters);
        }

        const mJson = await matchListRes.json().catch(() => null);
        if (matchListRes.ok && mJson?.success && Array.isArray(mJson.matches)) {
          setAvailableMatches(mJson.matches);
        } else if (matches.length > 0) {
          setAvailableMatches(
            matches.map((m) => ({
              matchId: m.id,
              team1: m.team1,
              team2: m.team2,
              team1Logo: m.team1Logo,
              team2Logo: m.team2Logo,
              league: m.league,
              startDate: m.startDate,
              startTime: m.startTime,
              status: m.status,
              liveScore: m.score ? `${m.score.t1} - ${m.score.t2}` : null,
              probableScore: m.prediction?.predictedFullTime || '',
              formT1: m.stats?.last5ResultsT1?.length ? m.stats.last5ResultsT1 : null,
              formT2: m.stats?.last5ResultsT2?.length ? m.stats.last5ResultsT2 : null,
              h2hCount: m.stats?.headToHead?.length || m.headToHead?.length || 0,
              h2hSummaryText:
                (m.stats?.headToHead?.length || m.headToHead?.length || 0) > 0
                  ? `${m.stats?.headToHead?.length || m.headToHead?.length} confrontation(s)`
                  : 'Donnée indisponible',
              xGT1: null,
              xGT2: null,
              probHome: m.prediction?.winProbability?.t1 ?? 0,
              probDraw: m.prediction?.winProbability?.draw ?? 0,
              probAway: m.prediction?.winProbability?.t2 ?? 0,
              recommendedBet: m.prediction?.badge || '',
              confidencePercent: m.prediction?.confidence || 0,
              hasRealOdds: Boolean(m.odds?.v1),
            }))
          );
        }
      } catch (err: any) {
        setErrorMessage(err?.message || 'Erreur lors du chargement du profil pronostiqueur.');
      } finally {
        setIsLoading(false);
      }
    },
    [authFetch, matches]
  );

  useEffect(() => {
    loadData(selectedUserId);
  }, [selectedUserId, loadData]);

  const publishableMatches = useMemo(
    () => availableMatches.filter((m) => m.status !== 'FINISHED'),
    [availableMatches]
  );

  useEffect(() => {
    if (!publishMatchId && publishableMatches.length > 0) {
      setPublishMatchId(publishableMatches[0].matchId);
    }
  }, [publishMatchId, publishableMatches]);

  const selectedMatchForPublish = useMemo(
    () => publishableMatches.find((m) => m.matchId === publishMatchId) || null,
    [publishableMatches, publishMatchId]
  );

  const selectedFullMatch = useMemo(
    () => matches.find((m) => m.id === publishMatchId) || null,
    [matches, publishMatchId]
  );

  // Chargement automatique des données réelles détaillées lorsqu'un match est sélectionné
  useEffect(() => {
    if (!showPublishBox || !publishMatchId) return;
    if (analysisCache[publishMatchId]) return;

    let cancelled = false;
    const fetchDetailed = async () => {
      setIsLoadingMatchAnalysis(true);
      try {
        const res = await authFetch(
          `/api/match-ai/analyze/${encodeURIComponent(publishMatchId)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ forceRefresh: false }),
          }
        );
        const json = await res.json().catch(() => null);
        if (!cancelled && res.ok && json?.success && json?.analysis) {
          setAnalysisCache((prev) => ({
            ...prev,
            [publishMatchId]: json.analysis as MatchAiDetailedAnalysis,
          }));
        }
      } catch {
        // Fallback gracieux vers les données réelles déjà présentes dans le résumé du match
      } finally {
        if (!cancelled) {
          setIsLoadingMatchAnalysis(false);
        }
      }
    };

    fetchDetailed();
    return () => {
      cancelled = true;
    };
  }, [showPublishBox, publishMatchId, analysisCache, authFetch]);

  const filteredDirectory = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    if (!q) return directory;
    return directory.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.handle.toLowerCase().includes(q) ||
        t.levelInfo.level.toLowerCase().includes(q)
    );
  }, [directory, directorySearch]);

  const handleToggleFollow = async (targetId: string) => {
    setFollowLoadingId(targetId);
    setActionFeedback(null);
    try {
      const res = await authFetch(`/api/tipsters/${encodeURIComponent(targetId)}/follow`, {
        method: 'POST',
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Impossible de modifier le suivi.');
      }
      setActionFeedback({
        type: 'success',
        text: json.following
          ? 'Vous suivez désormais ce pronostiqueur.'
          : 'Vous ne suivez plus ce pronostiqueur.',
      });
      await loadData(selectedUserId);
    } catch (err: any) {
      setActionFeedback({
        type: 'error',
        text: err?.message || 'Erreur lors de la mise à jour du suivi.',
      });
    } finally {
      setFollowLoadingId(null);
    }
  };

  const resolveMarketLabel = (): string => {
    const m = selectedMatchForPublish;
    const t1 = m?.team1 || 'Domicile';
    const t2 = m?.team2 || 'Extérieur';
    switch (publishMarketType) {
      case '1':
        return `Victoire (1) - ${t1}`;
      case 'X':
        return 'Match Nul (X)';
      case '2':
        return `Victoire (2) - ${t2}`;
      case '1X':
        return 'Double Chance : 1X';
      case 'X2':
        return 'Double Chance : X2';
      case '12':
        return 'Double Chance : 12';
      case 'OVER25':
        return 'Plus de 2.5 Buts';
      case 'UNDER25':
        return 'Moins de 2.5 Buts';
      case 'BTTS_YES':
        return 'Les 2 Équipes Marquent : OUI';
      case 'BTTS_NO':
        return 'Les 2 Équipes Marquent : NON';
      case 'EXACT':
        return `Score exact : ${publishExactScore.trim() || '1 - 1'}`;
      default:
        return `Victoire (1) - ${t1}`;
    }
  };

  const handleOpenPreview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!publishMatchId || !selectedMatchForPublish) return;
    setActionFeedback(null);
    setShowPreviewModal(true);
  };

  const handleConfirmPublish = async () => {
    if (!publishMatchId || isPublishing) return;
    setIsPublishing(true);
    setActionFeedback(null);
    try {
      const marketLabel = resolveMarketLabel();
      const res = await authFetch('/api/tipsters/predictions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          matchId: publishMatchId,
          marketLabel,
          note: publishNote.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Publication impossible.');
      }
      setActionFeedback({
        type: 'success',
        text: 'Pronostic publié ! Il sera vérifié automatiquement dès la fin du match.',
      });
      setPublishNote('');
      setShowPreviewModal(false);
      setShowPublishBox(false);
      await loadData('me');
    } catch (err: any) {
      setShowPreviewModal(false);
      setActionFeedback({
        type: 'error',
        text: err?.message || 'Erreur lors de la publication.',
      });
    } finally {
      setIsPublishing(false);
    }
  };

  const handleClaimChallenge = async (challengeId: string) => {
    setClaimingChallengeId(challengeId);
    setActionFeedback(null);
    try {
      const res = await authFetch(
        `/api/tipsters/challenges/${encodeURIComponent(challengeId)}/claim`,
        { method: 'POST' }
      );
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Validation impossible.');
      }
      setActionFeedback({
        type: 'success',
        text: `Défi validé ! +${json.challenge?.xpReward || 0} XP vérifiés ajoutés.`,
      });
      await loadData(selectedUserId);
    } catch (err: any) {
      setActionFeedback({
        type: 'error',
        text: err?.message || 'Impossible de valider ce défi.',
      });
    } finally {
      setClaimingChallengeId(null);
    }
  };

  const profile = payload?.profile;
  const levelStyle = profile ? LEVEL_STYLES[profile.levelInfo.level] : LEVEL_STYLES['Débutant'];
  const currentDetailedAnalysis = publishMatchId ? analysisCache[publishMatchId] || null : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-14">
      <div className="max-w-5xl mx-auto px-3 sm:px-6 pt-5 space-y-6">
        {/* Barre supérieure : Titre module + Accès Annuaire Communauté */}
        <div className="rounded-3xl bg-white border border-slate-200/80 p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {selectedUserId !== 'me' && profile && !profile.isOwnProfile ? (
              <button
                type="button"
                onClick={() => setSelectedUserId('me')}
                className="min-h-[44px] px-3.5 rounded-2xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-sm font-medium flex items-center gap-1.5 transition"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Mon Profil</span>
              </button>
            ) : (
              <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
                <Trophy className="w-5 h-5 text-blue-600" />
              </div>
            )}

            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-medium tracking-tight text-slate-900 truncate">
                Profil Pronostiqueur
              </h1>
              <p className="text-sm text-slate-500 truncate">
                Statistiques vérifiées sur scores officiels · Publications et défis
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDirectoryOpen((v) => !v)}
              className={`min-h-[44px] px-4 py-2 rounded-2xl text-sm font-medium flex items-center gap-2 border transition ${
                directoryOpen
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white hover:bg-blue-50 text-blue-700 border-blue-200'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Communauté ({directory.length})</span>
            </button>

            <button
              type="button"
              onClick={() => loadData(selectedUserId)}
              aria-label="Actualiser le profil"
              className="min-w-[44px] min-h-[44px] rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 flex items-center justify-center transition"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-blue-600' : ''}`} />
            </button>
          </div>
        </div>

        {/* Feedback Actions */}
        <AnimatePresence>
          {actionFeedback && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className={`rounded-2xl px-4 py-3.5 text-sm border flex items-center justify-between gap-3 ${
                actionFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <span>{actionFeedback.text}</span>
              <button
                type="button"
                onClick={() => setActionFeedback(null)}
                className="text-sm opacity-75 hover:opacity-100 px-2 py-1"
              >
                Fermer
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Annuaire des Pronostiqueurs */}
        <AnimatePresence>
          {directoryOpen && (
            <motion.section
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="rounded-3xl bg-white border border-blue-100 p-5 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-medium text-slate-900">
                      Annuaire des Pronostiqueurs
                    </h2>
                    <p className="text-sm text-slate-500">
                      Consultez les profils publics et suivez les membres selon leurs résultats vérifiés.
                    </p>
                  </div>
                  <div className="relative w-full sm:w-72">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={directorySearch}
                      onChange={(e) => setDirectorySearch(e.target.value)}
                      placeholder="Rechercher un membre..."
                      className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                </div>

                {filteredDirectory.length === 0 ? (
                  <p className="text-sm text-slate-500 py-6 text-center">
                    Aucun pronostiqueur ne correspond à votre recherche.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[380px] overflow-y-auto pr-1">
                    {filteredDirectory.map((member) => (
                      <div
                        key={member.userId}
                        className={`rounded-2xl p-3.5 border transition flex items-center justify-between gap-3 ${
                          profile?.userId === member.userId
                            ? 'bg-blue-50/70 border-blue-300'
                            : 'bg-slate-50/70 border-slate-200/80 hover:border-blue-200'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedUserId(member.isOwnProfile ? 'me' : member.userId);
                            setDirectoryOpen(false);
                          }}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left"
                        >
                          {member.avatarUrl ? (
                            <img
                              src={member.avatarUrl}
                              alt={member.name}
                              referrerPolicy="no-referrer"
                              className="w-11 h-11 rounded-full object-cover border border-blue-100 shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center text-sm font-medium text-blue-700 shrink-0">
                              {member.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[15px] font-medium text-slate-900 truncate">
                                {member.name}
                              </span>
                              {member.isVip && <Crown className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                            </div>
                            <div className="text-xs text-slate-500 truncate tabular-nums">
                              {member.handle} · {member.levelInfo.level} · {member.levelInfo.xp} XP
                            </div>
                            <div className="text-xs text-slate-600 tabular-nums mt-0.5">
                              {member.stats.winRatePercent !== null
                                ? `${member.stats.winRatePercent}% réussite (${member.stats.wonCount}G/${member.stats.lostCount}P)`
                                : `${member.stats.publishedCount} prono(s) · En attente`}
                            </div>
                          </div>
                        </button>

                        {!member.isOwnProfile ? (
                          <button
                            type="button"
                            disabled={followLoadingId === member.userId}
                            onClick={() => handleToggleFollow(member.userId)}
                            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-sm font-medium shrink-0 border transition ${
                              member.isFollowedByMe
                                ? 'bg-white hover:bg-red-50 text-slate-700 hover:text-red-700 border-slate-200 hover:border-red-200'
                                : 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600'
                            }`}
                          >
                            {member.isFollowedByMe ? 'Suivi(e)' : 'Suivre'}
                          </button>
                        ) : (
                          <span className="text-xs px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-100 shrink-0">
                            Vous
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Contenu Principal du Profil */}
        {isLoading && !profile ? (
          <div className="rounded-3xl bg-white border border-slate-200/80 p-12 text-center space-y-3">
            <div className="w-9 h-9 border-3 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm text-slate-500">
              Chargement et vérification des statistiques...
            </p>
          </div>
        ) : errorMessage && !profile ? (
          <div className="rounded-3xl bg-white border border-red-200 p-8 text-center space-y-3">
            <p className="text-base text-red-700">{errorMessage}</p>
            <button
              type="button"
              onClick={() => loadData(selectedUserId)}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 text-white text-sm font-medium"
            >
              Réessayer
            </button>
          </div>
        ) : (
          profile &&
          payload && (
            <>
              {/* CARTE PROFIL BLANCHE & BLEUE */}
              <section className="rounded-3xl bg-white border border-slate-200/80 shadow-xs p-5 sm:p-7 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="relative shrink-0">
                      {profile.avatarUrl ? (
                        <img
                          src={profile.avatarUrl}
                          alt={profile.name}
                          referrerPolicy="no-referrer"
                          className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover border-2 border-blue-100"
                        />
                      ) : (
                        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-blue-50 border-2 border-blue-100 flex items-center justify-center text-2xl font-medium text-blue-700">
                          {profile.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      {profile.isOwnProfile && (
                        <button
                          type="button"
                          onClick={onOpenProfileModal}
                          title="Modifier ma photo et mon nom"
                          aria-label="Modifier ma photo et mon nom"
                          className="absolute -bottom-1 -right-1 w-9 h-9 rounded-full bg-blue-600 hover:bg-blue-700 text-white border-2 border-white flex items-center justify-center shadow-sm transition"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl sm:text-2xl font-medium text-slate-900 truncate">
                          {profile.name}
                        </h2>
                        {profile.isVip && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-medium">
                            <Crown className="w-3.5 h-3.5" />
                            <span>{profile.role === 'OWNER' || profile.role === 'admin' ? 'Officiel' : 'VIP'}</span>
                          </span>
                        )}
                      </div>

                      <div className="text-sm text-slate-500 truncate">
                        {profile.handle} · ID {profile.userId.slice(-6).toUpperCase()}
                      </div>

                      <div className="pt-1">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-medium ${levelStyle.badgeClass}`}
                        >
                          <span>{profile.levelInfo.level}</span>
                          <span className="opacity-75">· {levelStyle.rankLabel}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Actions principales */}
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {profile.isOwnProfile ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setShowPublishBox((v) => !v)}
                          className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium flex items-center gap-2 shadow-sm transition"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Publier un pronostic</span>
                        </button>
                        <button
                          type="button"
                          onClick={onOpenProfileModal}
                          className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-medium flex items-center gap-1.5 transition"
                        >
                          <Edit3 className="w-4 h-4 text-blue-600" />
                          <span>Éditer profil</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={followLoadingId === profile.userId}
                        onClick={() => handleToggleFollow(profile.userId)}
                        className={`min-h-[44px] px-5 py-2.5 rounded-2xl text-sm font-medium flex items-center gap-2 border transition ${
                          profile.isFollowedByMe
                            ? 'bg-white hover:bg-red-50 text-slate-700 hover:text-red-700 border-slate-200 hover:border-red-200'
                            : 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600'
                        }`}
                      >
                        {profile.isFollowedByMe ? (
                          <>
                            <UserCheck className="w-4 h-4 text-emerald-600" />
                            <span>Ne plus suivre</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-4 h-4" />
                            <span>Suivre</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Compteurs Sociaux */}
                <div className="grid grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => setSocialListModal('followers')}
                    className="rounded-2xl bg-slate-50 hover:bg-blue-50/70 border border-slate-200/80 p-3.5 text-center transition"
                  >
                    <div className="text-xl sm:text-2xl font-medium text-slate-900 tabular-nums">
                      {profile.followersCount}
                    </div>
                    <div className="text-sm text-slate-500">Abonnés</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSocialListModal('following')}
                    className="rounded-2xl bg-slate-50 hover:bg-blue-50/70 border border-slate-200/80 p-3.5 text-center transition"
                  >
                    <div className="text-xl sm:text-2xl font-medium text-slate-900 tabular-nums">
                      {profile.followingCount}
                    </div>
                    <div className="text-sm text-slate-500">Abonnements</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSubTab('predictions')}
                    className="rounded-2xl bg-blue-50 hover:bg-blue-100/70 border border-blue-100 p-3.5 text-center transition"
                  >
                    <div className="text-xl sm:text-2xl font-medium text-blue-700 tabular-nums">
                      {profile.stats.publishedCount}
                    </div>
                    <div className="text-sm text-blue-700/80">Pronostics</div>
                  </button>
                </div>

                {/* Barre de progression XP */}
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="text-slate-800 font-medium">
                      Niveau : <span className="text-blue-700">{profile.levelInfo.level}</span>
                    </span>
                    <span className="text-blue-700 font-medium tabular-nums">
                      {profile.levelInfo.xp} XP
                      {profile.levelInfo.nextLevelMinXp !== null && (
                        <span className="text-slate-500 font-normal">
                          {' '}
                          / {profile.levelInfo.nextLevelMinXp} XP ({profile.levelInfo.nextLevelName})
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="h-2.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${profile.levelInfo.progressPercent}%` }}
                      transition={{ duration: 0.6, ease: 'easeOut' }}
                      className={`h-full rounded-full ${levelStyle.barClass}`}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                    <span>
                      XP vérifié : {payload.xpBreakdown.fromSettledPredictions} (réglés) +{' '}
                      {payload.xpBreakdown.fromWonPredictions} (gagnés) +{' '}
                      {payload.xpBreakdown.fromFollowers} (abonnés) +{' '}
                      {payload.xpBreakdown.fromClaimedChallenges} (défis)
                    </span>
                    <span className="text-blue-700">
                      {profile.levelInfo.nextLevelName
                        ? `${profile.levelInfo.xpToNextLevel} XP restants`
                        : 'Niveau maximum atteint'}
                    </span>
                  </div>
                </div>

                {/* Statistiques vérifiées */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200/80 p-3.5 space-y-0.5">
                    <div className="flex items-center justify-between text-xs text-emerald-700">
                      <span>Pronos justes</span>
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div className="text-2xl font-medium text-emerald-700 tabular-nums">
                      {profile.stats.wonCount}
                    </div>
                    <div className="text-xs text-emerald-700/75">Vérifiés gagnés</div>
                  </div>

                  <div className="rounded-2xl bg-red-50/70 border border-red-200/80 p-3.5 space-y-0.5">
                    <div className="flex items-center justify-between text-xs text-red-700">
                      <span>Pronos faux</span>
                      <XCircle className="w-4 h-4" />
                    </div>
                    <div className="text-2xl font-medium text-red-700 tabular-nums">
                      {profile.stats.lostCount}
                    </div>
                    <div className="text-xs text-red-700/75">Vérifiés perdus</div>
                  </div>

                  <div className="rounded-2xl bg-blue-50/70 border border-blue-200/80 p-3.5 space-y-0.5">
                    <div className="flex items-center justify-between text-xs text-blue-700">
                      <span>Taux de réussite</span>
                      <BarChart3 className="w-4 h-4" />
                    </div>
                    <div className="text-2xl font-medium text-blue-700 tabular-nums">
                      {profile.stats.winRatePercent !== null
                        ? `${profile.stats.winRatePercent}%`
                        : '—'}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {profile.stats.settledCount > 0
                        ? `Sur ${profile.stats.settledCount} vérifié${profile.stats.settledCount > 1 ? 's' : ''}`
                        : 'Aucune donnée vérifiée'}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-0.5">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>En attente / Série</span>
                      <Flame className="w-4 h-4 text-blue-600" />
                    </div>
                    <div className="text-2xl font-medium text-slate-900 tabular-nums">
                      {profile.stats.pendingCount}{' '}
                      <span className="text-sm text-slate-500 font-normal">
                        · {profile.stats.currentWinStreak} série
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      Meilleure série : {profile.stats.bestWinStreak}
                    </div>
                  </div>
                </div>
              </section>

              {/* ESPACE DE PUBLICATION + PRÉSENTATION AUTOMATIQUE STYLE IMAGE 3 */}
              <AnimatePresence>
                {showPublishBox && profile.isOwnProfile && (
                  <motion.section
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    className="rounded-3xl bg-white border border-blue-200 p-5 sm:p-6 space-y-6 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <h3 className="text-lg font-medium text-slate-900">
                          Publier un pronostic
                        </h3>
                        <p className="text-sm text-slate-500">
                          Sélectionnez un match officiel pour générer automatiquement sa fiche de
                          présentation, puis prévisualisez avant de publier.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowPublishBox(false)}
                        aria-label="Fermer le formulaire de publication"
                        className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition shrink-0"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    {publishableMatches.length === 0 ? (
                      <div className="rounded-2xl bg-slate-50 border border-slate-200 p-6 text-sm text-slate-600 text-center">
                        Aucun match à venir ou en direct n’est actuellement disponible pour le moment.
                      </div>
                    ) : (
                      <form onSubmit={handleOpenPreview} className="space-y-6">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <label className="block text-sm text-slate-700">
                              Match officiel ({publishableMatches.length} disponibles)
                            </label>
                            <select
                              value={publishMatchId}
                              onChange={(e) => setPublishMatchId(e.target.value)}
                              className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            >
                              {publishableMatches.map((m) => (
                                <option key={m.matchId} value={m.matchId}>
                                  [{m.startTime}] {m.team1} vs {m.team2} · {m.league}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="space-y-1.5">
                            <label className="block text-sm text-slate-700">
                              Marché &amp; Pronostic
                            </label>
                            <select
                              value={publishMarketType}
                              onChange={(e) => setPublishMarketType(e.target.value)}
                              className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            >
                              <option value="1">
                                Victoire (1) - {selectedMatchForPublish?.team1 || 'Domicile'}
                              </option>
                              <option value="X">Match Nul (X)</option>
                              <option value="2">
                                Victoire (2) - {selectedMatchForPublish?.team2 || 'Extérieur'}
                              </option>
                              <option value="1X">Double Chance : 1X</option>
                              <option value="X2">Double Chance : X2</option>
                              <option value="12">Double Chance : 12</option>
                              <option value="OVER25">Plus de 2.5 Buts</option>
                              <option value="UNDER25">Moins de 2.5 Buts</option>
                              <option value="BTTS_YES">Les 2 Équipes Marquent : OUI</option>
                              <option value="BTTS_NO">Les 2 Équipes Marquent : NON</option>
                              <option value="EXACT">Score exact</option>
                            </select>
                          </div>

                          {publishMarketType === 'EXACT' && (
                            <div className="space-y-1.5">
                              <label className="block text-sm text-slate-700">
                                Score exact visé (ex : 2 - 1)
                              </label>
                              <input
                                type="text"
                                value={publishExactScore}
                                onChange={(e) => setPublishExactScore(e.target.value)}
                                placeholder="2 - 1"
                                className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                              />
                            </div>
                          )}

                          <div
                            className={
                              publishMarketType === 'EXACT'
                                ? 'space-y-1.5'
                                : 'sm:col-span-2 space-y-1.5'
                            }
                          >
                            <label className="block text-sm text-slate-700">
                              Commentaire ou justification (optionnel)
                            </label>
                            <input
                              type="text"
                              maxLength={200}
                              value={publishNote}
                              onChange={(e) => setPublishNote(e.target.value)}
                              placeholder="Ex : Équipe solide à domicile selon les statistiques disponibles..."
                              className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            />
                          </div>
                        </div>

                        {/* Fiche visuelle automatique inspirée de l'image 3 */}
                        {selectedMatchForPublish && (
                          <div className="space-y-2.5">
                            <div className="text-sm text-slate-600">
                              Fiche générée automatiquement à partir des données réelles du match
                            </div>
                            <MatchPresentationCard
                              matchSummary={selectedMatchForPublish}
                              fullMatch={selectedFullMatch}
                              detailedAnalysis={currentDetailedAnalysis}
                              isLoadingAnalysis={isLoadingMatchAnalysis}
                              selectedMarketType={publishMarketType}
                              selectedMarketLabel={resolveMarketLabel()}
                              userNote={publishNote}
                              authorName={profile.name}
                            />
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                          <button
                            type="button"
                            onClick={() => setShowPublishBox(false)}
                            className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-medium transition"
                          >
                            Annuler
                          </button>
                          <button
                            type="submit"
                            className="min-h-[46px] px-6 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium flex items-center gap-2 transition"
                          >
                            <Eye className="w-4 h-4" />
                            <span>Prévisualiser le pronostic</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </motion.section>
                )}
              </AnimatePresence>

              {/* 3 ONGLETS : TOUS | PRONOSTICS | DÉFIS */}
              <div
                role="tablist"
                aria-label="Sections du profil pronostiqueur"
                className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-white border border-slate-200/80 shadow-xs"
              >
                {(
                  [
                    { id: 'all', label: 'Tous' },
                    {
                      id: 'predictions',
                      label: `Pronostics (${payload.predictions.length})`,
                    },
                    {
                      id: 'challenges',
                      label: `Défis (${payload.challenges.filter((c) => c.completed).length}/${payload.challenges.length})`,
                    },
                  ] as const
                ).map((t) => {
                  const active = activeSubTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveSubTab(t.id)}
                      className={`min-h-[44px] rounded-xl text-sm font-medium transition px-2 truncate ${
                        active
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-blue-700 hover:bg-blue-50/70'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {/* SECTION BADGES */}
              {activeSubTab === 'all' && (
                <section className="rounded-3xl bg-white border border-slate-200/80 p-5 sm:p-6 space-y-4 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Award className="w-5 h-5 text-blue-600" />
                      <h3 className="text-base sm:text-lg font-medium text-slate-900">
                        Badges &amp; Distinctions ({profile.unlockedBadgesCount}/{payload.badges.length})
                      </h3>
                    </div>
                    <span className="text-sm text-slate-500">
                      Débloqués sur résultats réels
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {payload.badges.map((badge) => (
                      <div
                        key={badge.id}
                        className={`rounded-2xl p-4 border flex items-start gap-3 ${
                          badge.unlocked
                            ? 'bg-blue-50/60 border-blue-200'
                            : 'bg-slate-50 border-slate-200/70 opacity-75'
                        }`}
                      >
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                            badge.unlocked
                              ? 'bg-white border-blue-200'
                              : 'bg-white border-slate-200'
                          }`}
                        >
                          {renderBadgeIcon(badge.iconKey, badge.unlocked)}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-medium text-slate-900 truncate">
                              {badge.title}
                            </span>
                            {badge.unlocked && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            )}
                          </div>
                          <p className="text-xs text-slate-600 leading-snug">
                            {badge.description}
                          </p>
                          <div
                            className={`text-xs tabular-nums ${
                              badge.unlocked ? 'text-blue-700 font-medium' : 'text-slate-500'
                            }`}
                          >
                            {badge.progressText}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* SECTION HISTORIQUE DES PRONOSTICS */}
              {(activeSubTab === 'all' || activeSubTab === 'predictions') && (
                <section className="rounded-3xl bg-white border border-slate-200/80 p-5 sm:p-6 space-y-4 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Target className="w-5 h-5 text-blue-600" />
                      <h3 className="text-base sm:text-lg font-medium text-slate-900">
                        Historique des Pronostics
                      </h3>
                    </div>
                    {activeSubTab === 'all' && payload.predictions.length > 3 && (
                      <button
                        type="button"
                        onClick={() => setActiveSubTab('predictions')}
                        className="text-sm text-blue-700 hover:underline flex items-center gap-1"
                      >
                        <span>Tout voir</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {payload.predictions.length === 0 ? (
                    <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-8 text-center space-y-2">
                      <p className="text-base text-slate-700">
                        Aucun pronostic publié pour le moment.
                      </p>
                      <p className="text-sm text-slate-500 max-w-md mx-auto">
                        {profile.isOwnProfile
                          ? 'Publiez votre premier pronostic sur un match officiel pour commencer à cumuler des statistiques vérifiées.'
                          : 'Ce membre n’a pas encore publié de pronostic vérifié.'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {(activeSubTab === 'all'
                        ? payload.predictions.slice(0, 4)
                        : payload.predictions
                      ).map((pred: TipsterPredictionRecord) => {
                        const logo1 = pred.team1Logo || getClubLogo(pred.team1);
                        const logo2 = pred.team2Logo || getClubLogo(pred.team2);
                        return (
                          <div
                            key={pred.id}
                            className={`rounded-2xl p-4 border space-y-2.5 ${
                              pred.status === 'WON'
                                ? 'bg-emerald-50/50 border-emerald-200'
                                : pred.status === 'LOST'
                                ? 'bg-red-50/50 border-red-200'
                                : 'bg-slate-50/80 border-slate-200/80'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                              <span className="text-slate-500 tabular-nums">
                                {pred.league} · {pred.matchDate} {pred.matchTime}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                                  pred.status === 'WON'
                                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                    : pred.status === 'LOST'
                                    ? 'bg-red-100 text-red-800 border-red-200'
                                    : 'bg-blue-50 text-blue-700 border-blue-200'
                                }`}
                              >
                                {pred.status === 'WON' ? (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                ) : pred.status === 'LOST' ? (
                                  <XCircle className="w-3.5 h-3.5" />
                                ) : (
                                  <Clock className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {pred.status === 'WON'
                                    ? 'Gagné'
                                    : pred.status === 'LOST'
                                    ? 'Perdu'
                                    : 'En attente'}
                                </span>
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                {logo1 && (
                                  <img
                                    src={logo1}
                                    alt={pred.team1}
                                    referrerPolicy="no-referrer"
                                    className="w-7 h-7 object-contain shrink-0"
                                  />
                                )}
                                <span className="text-base font-medium text-slate-900 truncate">
                                  {pred.team1} vs {pred.team2}
                                </span>
                                {logo2 && (
                                  <img
                                    src={logo2}
                                    alt={pred.team2}
                                    referrerPolicy="no-referrer"
                                    className="w-7 h-7 object-contain shrink-0"
                                  />
                                )}
                              </div>

                              {pred.verifiedScore && (
                                <span className="px-3 py-1 rounded-xl bg-white border border-slate-200 font-medium text-sm text-slate-900 tabular-nums shrink-0">
                                  {pred.verifiedScore}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 text-sm">
                              <div className="flex flex-wrap items-center gap-2.5">
                                <span className="px-3 py-1 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 font-medium">
                                  {pred.marketLabel}
                                </span>
                                {typeof pred.odd === 'number' && (
                                  <span className="text-slate-600 tabular-nums">
                                    Cote {pred.odd.toFixed(2)}
                                  </span>
                                )}
                              </div>

                              {onOpenAiAnalysisForMatch && (
                                <button
                                  type="button"
                                  onClick={() => onOpenAiAnalysisForMatch(pred.matchId)}
                                  className="text-sm text-blue-700 hover:underline transition"
                                >
                                  Analyse du match →
                                </button>
                              )}
                            </div>

                            {pred.note && (
                              <p className="text-sm text-slate-600">« {pred.note} »</p>
                            )}
                            {pred.settlementExplanation && (
                              <p className="text-xs text-slate-500">
                                Vérification officielle : {pred.settlementExplanation}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* SECTION DÉFIS VÉRIFIÉS */}
              {(activeSubTab === 'all' || activeSubTab === 'challenges') && (
                <section className="rounded-3xl bg-white border border-slate-200/80 p-5 sm:p-6 space-y-4 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Trophy className="w-5 h-5 text-blue-600" />
                      <h3 className="text-base sm:text-lg font-medium text-slate-900">
                        Défis Officiels Vérifiés
                      </h3>
                    </div>
                    <span className="text-sm text-slate-500">
                      Progression automatique sur résultats réels
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {payload.challenges.map((ch: TipsterChallenge) => (
                      <div
                        key={ch.id}
                        className={`rounded-2xl p-4 border space-y-3 ${
                          ch.claimed
                            ? 'bg-emerald-50/50 border-emerald-200'
                            : ch.completed
                            ? 'bg-blue-50/60 border-blue-200'
                            : 'bg-slate-50 border-slate-200/80'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="text-[15px] font-medium text-slate-900">
                              {ch.title}
                            </h4>
                            <p className="text-sm text-slate-600 mt-0.5">{ch.description}</p>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-white border border-blue-200 text-blue-700 text-xs font-medium tabular-nums shrink-0">
                            +{ch.xpReward} XP
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs tabular-nums">
                            <span className="text-slate-500">{ch.verificationRule}</span>
                            <span className={ch.completed ? 'text-emerald-700' : 'text-blue-700'}>
                              {ch.currentValue}/{ch.targetValue}
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-slate-200/80 overflow-hidden">
                            <div
                              style={{ width: `${ch.progressPercent}%` }}
                              className={`h-full rounded-full transition-all duration-500 ${
                                ch.completed ? 'bg-emerald-600' : 'bg-blue-600'
                              }`}
                            />
                          </div>
                        </div>

                        {profile.isOwnProfile && (
                          <div className="pt-1 flex justify-end">
                            {ch.claimed ? (
                              <span className="inline-flex items-center gap-1.5 text-sm text-emerald-700">
                                <CheckCircle2 className="w-4 h-4" />
                                <span>Récompense XP validée</span>
                              </span>
                            ) : ch.completed ? (
                              <button
                                type="button"
                                disabled={claimingChallengeId === ch.id}
                                onClick={() => handleClaimChallenge(ch.id)}
                                className="min-h-[42px] px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition"
                              >
                                {claimingChallengeId === ch.id
                                  ? 'Validation...'
                                  : `Valider (+${ch.xpReward} XP)`}
                              </button>
                            ) : (
                              <span className="text-xs text-slate-500">En cours</span>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )
        )}
      </div>

      {/* Modale Prévisualisation & Confirmation de publication */}
      <AnimatePresence>
        {showPreviewModal && selectedMatchForPublish && profile && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/55 backdrop-blur-xs overflow-y-auto"
            onClick={() => !isPublishing && setShowPreviewModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-3xl bg-white border border-blue-100 shadow-2xl overflow-hidden text-slate-900"
            >
              <div className="px-5 py-4 bg-white border-b border-slate-200/80 flex items-center justify-between gap-3 shrink-0">
                <div>
                  <h3 className="text-lg font-medium text-slate-900">
                    Prévisualisation avant publication
                  </h3>
                  <p className="text-sm text-slate-500">
                    Vérifiez la fiche et votre pronostic avant de confirmer.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isPublishing}
                  onClick={() => setShowPreviewModal(false)}
                  aria-label="Fermer la prévisualisation"
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 sm:p-5 overflow-y-auto bg-slate-50/70">
                <MatchPresentationCard
                  matchSummary={selectedMatchForPublish}
                  fullMatch={selectedFullMatch}
                  detailedAnalysis={currentDetailedAnalysis}
                  isLoadingAnalysis={isLoadingMatchAnalysis}
                  selectedMarketType={publishMarketType}
                  selectedMarketLabel={resolveMarketLabel()}
                  userNote={publishNote}
                  authorName={profile.name}
                />
              </div>

              <div className="px-5 py-4 bg-white border-t border-slate-200/80 flex flex-wrap items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  disabled={isPublishing}
                  onClick={() => setShowPreviewModal(false)}
                  className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-medium transition"
                >
                  Modifier
                </button>
                <button
                  type="button"
                  disabled={isPublishing}
                  onClick={handleConfirmPublish}
                  className="min-h-[46px] px-6 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium flex items-center gap-2 transition"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {isPublishing ? 'Publication en cours...' : 'Confirmer la publication'}
                  </span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modale liste Abonnés / Abonnements */}
      <AnimatePresence>
        {socialListModal && payload && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs"
            onClick={() => setSocialListModal(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-white border border-slate-200 p-5 text-slate-900 space-y-4 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-medium text-slate-900">
                  {socialListModal === 'followers'
                    ? `Abonnés (${payload.followersList.length})`
                    : `Abonnements (${payload.followingList.length})`}
                </h3>
                <button
                  type="button"
                  onClick={() => setSocialListModal(null)}
                  className="text-sm text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-xl bg-slate-100"
                >
                  Fermer
                </button>
              </div>

              {(socialListModal === 'followers'
                ? payload.followersList
                : payload.followingList
              ).length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">
                  {socialListModal === 'followers'
                    ? 'Aucun abonné pour le moment.'
                    : 'Aucun abonnement pour le moment.'}
                </p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {(socialListModal === 'followers'
                    ? payload.followersList
                    : payload.followingList
                  ).map((m) => (
                    <button
                      key={m.userId}
                      type="button"
                      onClick={() => {
                        setSelectedUserId(m.userId === user?.id ? 'me' : m.userId);
                        setSocialListModal(null);
                      }}
                      className="w-full p-3 rounded-2xl bg-slate-50 hover:bg-blue-50 border border-slate-200/80 flex items-center justify-between gap-2.5 text-left transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {m.avatarUrl ? (
                          <img
                            src={m.avatarUrl}
                            alt={m.name}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-full object-cover border border-blue-100 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center text-sm font-medium text-blue-700 shrink-0">
                            {m.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 truncate">
                            {m.name}
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            {m.handle} · {m.level}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
