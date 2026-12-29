import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  MatchData,
  TemporalFilterId,
  WorldChampionshipsOverviewPayload,
  WorldCompetitionDetailPayload,
  WorldRegionId,
} from '../types';
import {
  ArrowLeft,
  Search,
  Star,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Clock,
  RefreshCw,
  Brain,
  Trophy,
  Calendar,
  BarChart3,
  Award,
  Globe,
  X,
  Radio,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { CircularFlag } from '../utils/countryFlags';
import { getClubLogo } from '../utils/clubLogos';

interface LeaguesTabProps {
  matches: MatchData[];
  favoriteLeagueIds: string[];
  onToggleFavoriteLeague: (competitionId: string) => void;
  onBackHome?: () => void;
  onOpenAiAnalysis?: (match: MatchData) => void;
  onOpenStats?: (match: MatchData) => void;
  onOpenTracker?: (match: MatchData) => void;
}

const TEMPORAL_FILTERS: Array<{ id: TemporalFilterId; label: string }> = [
  { id: 'all', label: 'Tout' },
  { id: '1xdrive', label: '1xDrive' },
  { id: '30m', label: '30 minutes' },
  { id: '1h', label: '1 heure' },
  { id: '3h', label: '3 heures' },
  { id: '6h', label: '6 heures' },
  { id: '12h', label: '12 heures' },
  { id: '24h', label: '24 heures' },
];

const REGION_OPTIONS: Array<{ id: WorldRegionId | 'favorites'; label: string }> = [
  { id: 'all', label: 'Toutes régions' },
  { id: 'europe', label: 'Europe' },
  { id: 'africa', label: 'Afrique' },
  { id: 'international', label: 'Compétitions Internationales' },
  { id: 'americas', label: 'Amériques' },
  { id: 'asia_oceania', label: 'Asie & Océanie' },
  { id: 'favorites', label: 'Favoris' },
];

let cachedOverviewPayload: WorldChampionshipsOverviewPayload | null = null;
let cachedOverviewTimestamp = 0;
const CLIENT_OVERVIEW_CACHE_TTL_MS = 180_000;

function getMatchStartMs(m: MatchData): number | null {
  if (typeof m.startTimestamp === 'number' && !isNaN(m.startTimestamp) && m.startTimestamp > 0) {
    return m.startTimestamp;
  }
  if (m.startDate && m.startTime && /^\d{1,2}:\d{2}/.test(m.startTime)) {
    const parsed = Date.parse(`${m.startDate}T${m.startTime}:00Z`);
    if (!isNaN(parsed)) return parsed;
  }
  return null;
}

function matchPassesTemporalFilter(
  match: MatchData,
  tabMode: 'LIVE' | 'UPCOMING' | 'FINISHED',
  temporalFilter: TemporalFilterId,
  nowMs: number
): boolean {
  if (tabMode === 'LIVE') {
    if (match.status !== 'LIVE') return false;
    if (temporalFilter === 'all' || temporalFilter === '1xdrive') return true;
    const startMs = getMatchStartMs(match);
    if (!startMs) return true;
    const elapsedMs = Math.max(0, nowMs - startMs);
    const maxMap: Record<Exclude<TemporalFilterId, 'all' | '1xdrive'>, number> = {
      '30m': 30 * 60000,
      '1h': 60 * 60000,
      '3h': 3 * 3600000,
      '6h': 6 * 3600000,
      '12h': 12 * 3600000,
      '24h': 24 * 3600000,
    };
    return elapsedMs <= maxMap[temporalFilter];
  }

  if (tabMode === 'FINISHED') {
    if (match.status !== 'FINISHED') return false;
    if (temporalFilter === 'all' || temporalFilter === '1xdrive') return true;
    const startMs = getMatchStartMs(match);
    if (!startMs) return true;
    const ageMs = Math.max(0, nowMs - startMs);
    const maxMap: Record<Exclude<TemporalFilterId, 'all' | '1xdrive'>, number> = {
      '30m': 30 * 60000,
      '1h': 60 * 60000,
      '3h': 3 * 3600000,
      '6h': 6 * 3600000,
      '12h': 12 * 3600000,
      '24h': 24 * 3600000,
    };
    return ageMs <= maxMap[temporalFilter];
  }

  // AVANT-MATCH (UPCOMING)
  if (match.status !== 'UPCOMING') return false;
  if (temporalFilter === 'all') return true;

  const startMs = getMatchStartMs(match);
  if (!startMs) return false;
  const diffMs = startMs - nowMs;

  if (temporalFilter === '1xdrive') {
    // Imminent / express window (kickoff within next 90 minutes)
    return diffMs >= -10 * 60000 && diffMs <= 90 * 60000;
  }

  const maxMap: Record<Exclude<TemporalFilterId, 'all' | '1xdrive'>, number> = {
    '30m': 30 * 60000,
    '1h': 60 * 60000,
    '3h': 3 * 3600000,
    '6h': 6 * 3600000,
    '12h': 12 * 3600000,
    '24h': 24 * 3600000,
  };
  return diffMs >= -5 * 60000 && diffMs <= maxMap[temporalFilter];
}

function matchBelongsToSummary(
  match: MatchData,
  compName: string,
  compId: string
): boolean {
  const mLeague = (match.league || '').trim().toLowerCase();
  const cName = compName.trim().toLowerCase();
  if (!mLeague) return false;
  if (mLeague === cName) return true;
  const norm = (s: string) => s.replace(/[^a-z0-9]/g, '');
  if (norm(mLeague) === norm(cName)) return true;
  if (compId === 'esp.2' && (mLeague === 'la liga 2' || mLeague === 'laliga 2' || mLeague.includes('segunda'))) return true;
  if (compId === 'uefa.champions' && (mLeague.includes('champions league') || mLeague === 'ligue des champions' || mLeague.includes('uefa champions'))) return true;
  if (compId === 'uefa.europa' && mLeague.includes('europa league') && !mLeague.includes('conference')) return true;
  if (compId === 'uefa.europa.conf' && mLeague.includes('conference')) return true;
  if (compId === 'caf.champions' && mLeague.includes('caf') && mLeague.includes('champion')) return true;
  if (compId === 'ger.1' && (mLeague === 'german bundesliga' || mLeague === 'bundesliga')) return true;
  if (compId === 'ger.2' && (mLeague.includes('2. bundesliga') || mLeague.includes('bundesliga 2'))) return true;
  if (compId === 'ger.dfb_pokal' && (mLeague.includes('dfb') || mLeague.includes('pokal'))) return true;
  if (compId === 'eng.1' && (mLeague === 'english premier league' || mLeague === 'premier league')) return true;
  if (compId === 'eng.2' && (mLeague === 'english league championship' || mLeague === 'championship')) return true;
  if (compId === 'eng.fa' && mLeague.includes('fa cup')) return true;
  if (compId === 'eng.league_cup' && (mLeague.includes('carabao') || mLeague.includes('efl cup') || mLeague.includes('league cup'))) return true;
  if (compId === 'esp.1' && (mLeague === 'spanish laliga' || mLeague === 'la liga' || mLeague === 'primera division')) return true;
  if (compId === 'esp.copa_del_rey' && (mLeague.includes('copa del rey') || mLeague.includes('coupe du roi'))) return true;
  if (compId === 'ita.1' && (mLeague === 'italian serie a' || mLeague === 'serie a')) return true;
  if (compId === 'ita.2' && (mLeague === 'italian serie b' || mLeague === 'serie b')) return true;
  if (compId === 'ita.3' && (mLeague.includes('serie c') || mLeague.includes('lega pro'))) return true;
  if (compId === 'ita.coppa_italia' && (mLeague.includes('coppa italia') || mLeague.includes('coupe d\'italie'))) return true;
  if (compId === 'fra.1' && (mLeague === 'french ligue 1' || mLeague === 'ligue 1')) return true;
  if (compId === 'fra.2' && (mLeague === 'french ligue 2' || mLeague === 'ligue 2')) return true;
  if (compId === 'fra.coupe_de_france' && (mLeague.includes('coupe de france') || mLeague.includes('french cup'))) return true;
  if (compId === 'ned.1' && mLeague.includes('eredivisie')) return true;
  if (compId === 'por.1' && (mLeague.includes('primeira liga') || mLeague.includes('liga portugal'))) return true;
  if (compId === 'bel.1' && (mLeague.includes('pro league') || mLeague.includes('jupiler'))) return true;
  if (compId === 'tur.1' && (mLeague.includes('süper lig') || mLeague.includes('super lig'))) return true;
  if (compId === 'tur.turkiye_kupasi' && (mLeague.includes('turkish cup') || mLeague.includes('coupe de turquie') || mLeague.includes('kupasi'))) return true;
  if (compId === 'sco.1' && mLeague.includes('scottish premiership')) return true;
  if (compId === 'sco.2' && mLeague.includes('championship') && mLeague.includes('écosse')) return true;
  if (compId === 'gre.1' && (mLeague.includes('superligue') || mLeague.includes('ellàda') || mLeague.includes('ellada') || mLeague.includes('greek super') || (mLeague.includes('super league') && mLeague.includes('grèce')))) return true;
  if (compId === 'gre.cup' && (mLeague.includes('greek cup') || mLeague.includes('coupe de grèce') || mLeague.includes('kypello'))) return true;
  if (compId === 'eg.1' && (mLeague.includes('egypt') || mLeague.includes('égypte'))) return true;
  if (compId === 'ksa.1' && (mLeague.includes('saudi pro') || (mLeague.includes('arabie') && !mLeague.includes('super')))) return true;
  if (compId === 'ksa.super_cup' && (mLeague.includes('saudi super') || (mLeague.includes('super coupe') && mLeague.includes('arabie')) || (mLeague.includes('supercoupe') && mLeague.includes('arabie')))) return true;
  if (compId === 'rsa.1' && (mLeague.includes('afrique du sud') || mLeague.includes('south african'))) return true;
  if (compId === 'fifa.world' && (mLeague.includes('world cup') || mLeague.includes('coupe du monde'))) return true;
  return false;
}

function formatDateLabel(dateStr?: string): string {
  if (!dateStr) return 'Date à confirmer';
  const today = new Date().toISOString().split('T')[0];
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
  if (dateStr === today) return "Aujourd'hui";
  if (dateStr === tomorrow) return 'Demain';
  const d = new Date(`${dateStr}T12:00:00Z`);
  if (isNaN(d.getTime())) return dateStr;
  const formatted = d.toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

interface CleanMatchRowProps {
  match: MatchData;
  onOpenAiAnalysis?: (match: MatchData) => void;
}

const CleanMatchRow: React.FC<CleanMatchRowProps> = ({ match, onOpenAiAnalysis }) => {
  const isLive = match.status === 'LIVE';
  const isFinished = match.status === 'FINISHED';
  const logo1 = match.team1Logo || getClubLogo(match.team1);
  const logo2 = match.team2Logo || getClubLogo(match.team2);

  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-3.5 sm:p-4 shadow-xs hover:border-blue-400 transition space-y-3">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-bold text-slate-500 truncate">{match.league}</span>
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-black whitespace-nowrap border ${
            isLive
              ? 'bg-rose-50 text-rose-600 border-rose-200'
              : isFinished
              ? 'bg-slate-100 text-slate-600 border-slate-200'
              : 'bg-blue-50 text-blue-700 border-blue-200'
          }`}
        >
          {isLive && (
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping" />
          )}
          <span>
            {isLive
              ? `En direct${match.score?.period ? ` · ${match.score.period}` : ''}`
              : isFinished
              ? 'Terminé'
              : 'À venir'}
          </span>
        </span>
      </div>

      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-full bg-slate-50 border border-slate-200 p-1 flex items-center justify-center shrink-0">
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
              <span className="text-[10px] font-black text-slate-600">
                {match.team1.slice(0, 2).toUpperCase()}
              </span>
            )}
          </div>
          <span className="font-bold text-xs sm:text-sm text-slate-900 truncate">
            {match.team1}
          </span>
        </div>

        <div className="flex flex-col items-center justify-center px-2 shrink-0">
          {isLive || (isFinished && match.score) ? (
            <span
              className={`font-mono font-black text-base sm:text-lg tabular-nums ${
                isLive ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {match.score?.t1 ?? 0} - {match.score?.t2 ?? 0}
            </span>
          ) : (
            <span className="font-black text-sm text-slate-700">VS</span>
          )}
          <span className="text-[10.5px] font-semibold text-slate-500 tabular-nums whitespace-nowrap">
            {formatDateLabel(match.startDate)} · {match.startTime || '--:--'}
          </span>
        </div>

        <div className="flex items-center justify-end gap-2 min-w-0 text-right">
          <span className="font-bold text-xs sm:text-sm text-slate-900 truncate">
            {match.team2}
          </span>
          <div className="w-8 h-8 rounded-full bg-slate-50 border border-slate-200 p-1 flex items-center justify-center shrink-0">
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
              <span className="text-[10px] font-black text-slate-600">
                {match.team2.slice(0, 2).toUpperCase()}
              </span>
            )}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onOpenAiAnalysis?.(match)}
        className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center justify-center gap-2 transition active:scale-[0.98]"
      >
        <Brain className="w-4 h-4 shrink-0" />
        <span>VOIR L&apos;ANALYSE</span>
      </button>
    </div>
  );
};

export const LeaguesTab: React.FC<LeaguesTabProps> = ({
  matches: propMatches,
  favoriteLeagueIds,
  onToggleFavoriteLeague,
  onBackHome,
  onOpenAiAnalysis,
}) => {
  const { authFetch } = useAuth();

  const [overview, setOverview] = useState<WorldChampionshipsOverviewPayload | null>(() => {
    if (
      cachedOverviewPayload &&
      Date.now() - cachedOverviewTimestamp < CLIENT_OVERVIEW_CACHE_TTL_MS
    ) {
      return cachedOverviewPayload;
    }
    return null;
  });
  const [isLoadingOverview, setIsLoadingOverview] = useState<boolean>(() => {
    return !(
      cachedOverviewPayload &&
      Date.now() - cachedOverviewTimestamp < CLIENT_OVERVIEW_CACHE_TTL_MS
    );
  });
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [tabMode, setTabMode] = useState<'LIVE' | 'UPCOMING' | 'FINISHED'>('UPCOMING');
  const [timeFilter, setTimeFilter] = useState<TemporalFilterId>('all');
  const [regionFilter, setRegionFilter] = useState<WorldRegionId | 'favorites'>('all');
  const [selectedCountryId, setSelectedCountryId] = useState<string>('all');
  const [showSearchBar, setShowSearchBar] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedCountryIds, setExpandedCountryIds] = useState<Record<string, boolean>>({
    int: true,
    'gb-eng': true,
    es: true,
    de: true,
    it: true,
    fr: true,
  });

  // Vue Détail d'une compétition
  const [selectedCompId, setSelectedCompId] = useState<string | null>(null);
  const [compDetail, setCompDetail] = useState<WorldCompetitionDetailPayload | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);
  const [detailTab, setDetailTab] = useState<
    'live' | 'upcoming' | 'finished' | 'calendar' | 'standings' | 'stats' | 'scorers'
  >('upcoming');

  const loadOverview = useCallback(
    async (refresh = false) => {
      const hasFreshCache =
        !refresh &&
        cachedOverviewPayload &&
        Date.now() - cachedOverviewTimestamp < CLIENT_OVERVIEW_CACHE_TTL_MS;
      if (hasFreshCache) {
        setOverview(cachedOverviewPayload);
        setIsLoadingOverview(false);
        return;
      }

      if (!cachedOverviewPayload) {
        setIsLoadingOverview(true);
      }
      setOverviewError(null);
      try {
        const url = refresh
          ? '/api/championships/overview?refresh=1'
          : '/api/championships/overview';
        const res = await authFetch(url);
        const data = await res.json();
        const resolvedOverview: WorldChampionshipsOverviewPayload | null =
          data?.overview ||
          (Array.isArray(data?.countries) ? (data as WorldChampionshipsOverviewPayload) : null);
        if (!res.ok || !data?.success || !resolvedOverview) {
          setOverviewError(data?.error || 'Impossible de charger les championnats.');
          return;
        }
        cachedOverviewPayload = resolvedOverview;
        cachedOverviewTimestamp = Date.now();
        setOverview(resolvedOverview);
        const liveMatchesCount = resolvedOverview.matches.filter((m) => m.status === 'LIVE').length;
        const upcomingMatchesCount = resolvedOverview.matches.filter((m) => m.status === 'UPCOMING').length;
        const finishedMatchesCount = resolvedOverview.matches.filter((m) => m.status === 'FINISHED').length;
        if (upcomingMatchesCount === 0 && liveMatchesCount > 0) {
          setTabMode('LIVE');
        } else if (upcomingMatchesCount === 0 && liveMatchesCount === 0 && finishedMatchesCount > 0) {
          setTabMode('FINISHED');
        }
      } catch {
        setOverviewError('Erreur réseau lors du chargement des championnats mondiaux.');
      } finally {
        setIsLoadingOverview(false);
      }
    },
    [authFetch]
  );

  useEffect(() => {
    void loadOverview(false);
  }, [loadOverview]);

  const loadCompetitionDetail = useCallback(
    async (compId: string) => {
      setSelectedCompId(compId);
      setIsLoadingDetail(true);
      try {
        const res = await authFetch(`/api/championships/${encodeURIComponent(compId)}`);
        const data = await res.json();
        if (res.ok && data?.success && data.detail) {
          setCompDetail(data.detail);
          const d: WorldCompetitionDetailPayload = data.detail;
          if (d.liveMatches.length > 0 && tabMode === 'LIVE') {
            setDetailTab('live');
          } else if (d.upcomingMatches.length > 0) {
            setDetailTab('upcoming');
          } else if (d.standingsAvailable) {
            setDetailTab('standings');
          } else if (d.finishedMatches.length > 0) {
            setDetailTab('finished');
          } else {
            setDetailTab('stats');
          }
        }
      } catch {
        // garde l'état précédent si indisponible
      } finally {
        setIsLoadingDetail(false);
      }
    },
    [authFetch, tabMode]
  );

  const allSourceMatches = useMemo(() => {
    if (overview?.matches && overview.matches.length > 0) return overview.matches;
    return propMatches;
  }, [overview, propMatches]);

  const nowMs = Date.now();

  const totalLiveCount = useMemo(
    () => allSourceMatches.filter((m) => m.status === 'LIVE').length,
    [allSourceMatches]
  );
  const totalUpcomingCount = useMemo(
    () => allSourceMatches.filter((m) => m.status === 'UPCOMING').length,
    [allSourceMatches]
  );
  const totalFinishedCount = useMemo(
    () => allSourceMatches.filter((m) => m.status === 'FINISHED').length,
    [allSourceMatches]
  );

  const matchesInTabAndTime = useMemo(() => {
    return allSourceMatches.filter((m) =>
      matchPassesTemporalFilter(m, tabMode, timeFilter, nowMs)
    );
  }, [allSourceMatches, tabMode, timeFilter, nowMs]);

  const isFavoriteCompetition = useCallback(
    (compId: string, compName: string) => {
      return favoriteLeagueIds.includes(compId) || favoriteLeagueIds.includes(compName);
    },
    [favoriteLeagueIds]
  );

  // Calcul des pays filtrés et de leurs compétitions + compteurs temps réel
  const filteredCountries = useMemo(() => {
    if (!overview) return [];
    const q = searchQuery.trim().toLowerCase();

    return overview.countries
      .map((country) => {
        if (selectedCountryId !== 'all' && country.id !== selectedCountryId) {
          return null;
        }
        if (
          regionFilter !== 'all' &&
          regionFilter !== 'favorites' &&
          country.region !== regionFilter
        ) {
          return null;
        }

        const countryMatchesQuery =
          !q ||
          country.name.toLowerCase().includes(q) ||
          country.code.toLowerCase().includes(q);

        const enrichedCompetitions = country.competitions
          .map((comp) => {
            const compMatches = matchesInTabAndTime.filter((m) =>
              matchBelongsToSummary(m, comp.name, comp.id)
            );
            const isFav = isFavoriteCompetition(comp.id, comp.name);
            return {
              ...comp,
              filteredMatches: compMatches,
              filteredCount: compMatches.length,
              isFav,
            };
          })
          .filter((comp) => {
            if (regionFilter === 'favorites' && !comp.isFav) return false;
            if (!q) return true;
            if (countryMatchesQuery) return true;
            if (comp.name.toLowerCase().includes(q)) return true;
            return comp.filteredMatches.some(
              (m) =>
                m.team1.toLowerCase().includes(q) ||
                m.team2.toLowerCase().includes(q)
            );
          });

        if (enrichedCompetitions.length === 0) return null;

        const totalFilteredMatches = enrichedCompetitions.reduce(
          (sum, c) => sum + c.filteredCount,
          0
        );

        return {
          ...country,
          competitions: enrichedCompetitions,
          filteredMatchesCount: totalFilteredMatches,
        };
      })
      .filter((c): c is NonNullable<typeof c> => c !== null);
  }, [
    overview,
    regionFilter,
    selectedCountryId,
    searchQuery,
    matchesInTabAndTime,
    isFavoriteCompetition,
  ]);

  // Matchs directs correspondants à la recherche instantanée (équipes)
  const searchedDirectMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    return matchesInTabAndTime
      .filter(
        (m) =>
          m.team1.toLowerCase().includes(q) ||
          m.team2.toLowerCase().includes(q) ||
          m.league.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [matchesInTabAndTime, searchQuery]);

  const toggleCountryExpand = (countryId: string) => {
    setExpandedCountryIds((prev) => ({
      ...prev,
      [countryId]: !prev[countryId],
    }));
  };

  // ========================================================
  // VUE DÉTAIL D'UNE COMPÉTITION
  // ========================================================
  if (selectedCompId) {
    const comp = compDetail?.competition;
    const isFav = comp ? isFavoriteCompetition(comp.id, comp.name) : false;

    return (
      <div className="max-w-4xl mx-auto px-3 sm:px-4 py-4">
        <div className="rounded-[28px] bg-slate-50 text-slate-900 border border-slate-200 shadow-lg overflow-hidden">
          {/* Header Blanc + Bleu */}
          <div className="bg-white border-b border-slate-200 px-4 py-3.5 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedCompId(null);
                setCompDetail(null);
              }}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Championnats</span>
            </button>

            {comp && (
              <button
                type="button"
                onClick={() => onToggleFavoriteLeague(comp.id)}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap ${
                  isFav
                    ? 'bg-blue-50 border-blue-500 text-blue-700'
                    : 'bg-white border-slate-200 text-slate-600 hover:border-blue-400'
                }`}
              >
                <Star
                  className={`w-4 h-4 ${
                    isFav ? 'fill-blue-600 text-blue-600' : 'text-slate-400'
                  }`}
                />
                <span>{isFav ? 'Favori' : 'Ajouter favori'}</span>
              </button>
            )}
          </div>

          {isLoadingDetail || !compDetail || !comp ? (
            <div className="p-12 text-center space-y-3 bg-white">
              <div className="w-9 h-9 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-bold text-slate-500">
                Chargement des données officielles de la compétition...
              </p>
            </div>
          ) : (
            <div className="p-4 sm:p-5 space-y-4">
              {/* Carte identité compétition */}
              <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <CircularFlag code={comp.countryCode} name={comp.countryName} size={44} />
                  <div className="min-w-0">
                    <h2 className="text-lg sm:text-xl font-black text-slate-900 truncate">
                      {comp.name}
                    </h2>
                    <p className="text-xs text-slate-500 font-semibold tabular-nums">
                      {comp.countryName} · {compDetail.liveMatches.length} en direct ·{' '}
                      {compDetail.upcomingMatches.length} à venir ·{' '}
                      {compDetail.finishedMatches.length} terminé(s)
                    </p>
                  </div>
                </div>

                {!comp.feedAvailable && (
                  <span className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                    Flux national indisponible actuellement
                  </span>
                )}
              </div>

              {compDetail.feedDiagnostics?.status === 'ERROR' && (
                <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-black block">Erreur de récupération du flux officiel</span>
                    <span className="font-medium">
                      {compDetail.feedDiagnostics.message || 'Source momentanément indisponible.'}
                    </span>
                  </div>
                </div>
              )}

              {compDetail.feedDiagnostics?.status === 'NO_MATCHES' && compDetail.feedDiagnostics.message && (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="font-medium">{compDetail.feedDiagnostics.message}</span>
                </div>
              )}

              {/* Onglets de la compétition */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {(
                  [
                    { id: 'live', label: `En direct (${compDetail.liveMatches.length})`, icon: Radio },
                    { id: 'upcoming', label: `À venir (${compDetail.upcomingMatches.length})`, icon: Clock },
                    { id: 'finished', label: `Résultats (${compDetail.finishedMatches.length})`, icon: Trophy },
                    { id: 'calendar', label: 'Calendrier', icon: Calendar },
                    { id: 'standings', label: 'Classement', icon: BarChart3 },
                    { id: 'stats', label: 'Statistiques', icon: Globe },
                    { id: 'scorers', label: 'Meilleurs buteurs', icon: Award },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  const active = detailTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setDetailTab(t.id)}
                      className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition border ${
                        active
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Contenu : En direct / À venir / Résultats */}
              {(detailTab === 'live' ||
                detailTab === 'upcoming' ||
                detailTab === 'finished') && (
                <div className="space-y-3">
                  {(() => {
                    const list =
                      detailTab === 'live'
                        ? compDetail.liveMatches
                        : detailTab === 'upcoming'
                        ? compDetail.upcomingMatches
                        : compDetail.finishedMatches;

                    if (list.length === 0) {
                      return (
                        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs font-semibold text-slate-500">
                          {compDetail.feedDiagnostics?.status === 'ERROR'
                            ? `Erreur du flux officiel : ${compDetail.feedDiagnostics.message || 'source indisponible'}`
                            : compDetail.feedDiagnostics?.message
                            ? compDetail.feedDiagnostics.message
                            : 'Aucun match dans cette section pour le moment.'}
                        </div>
                      );
                    }

                    return (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {list.map((m) => (
                          <CleanMatchRow
                            key={m.id}
                            match={m}
                            onOpenAiAnalysis={onOpenAiAnalysis}
                          />
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Contenu : Calendrier groupé par date */}
              {detailTab === 'calendar' && (
                <div className="space-y-4">
                  {compDetail.upcomingMatches.length === 0 ? (
                    <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs font-semibold text-slate-500">
                      Aucun match programmé au calendrier pour l&apos;instant.
                    </div>
                  ) : (
                    (Object.entries(
                      compDetail.upcomingMatches.reduce<Record<string, MatchData[]>>(
                        (acc, m) => {
                          const k = m.startDate || 'À confirmer';
                          if (!acc[k]) acc[k] = [];
                          acc[k].push(m);
                          return acc;
                        },
                        {}
                      )
                    ) as [string, MatchData[]][]).map(([dateKey, dayMatches]) => (
                      <div key={dateKey} className="space-y-2.5">
                        <div className="px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-xs font-black text-blue-700 inline-flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>{formatDateLabel(dateKey)}</span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {dayMatches.map((m) => (
                            <CleanMatchRow
                              key={m.id}
                              match={m}
                              onOpenAiAnalysis={onOpenAiAnalysis}
                            />
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Contenu : Classement officiel */}
              {detailTab === 'standings' && (
                <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
                  {!compDetail.standingsAvailable || compDetail.standings.length === 0 ? (
                    <div className="p-8 text-center text-xs font-semibold text-slate-500">
                      Classement indisponible pour cette compétition (donnée non fournie par la source officielle).
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-black border-b border-slate-200">
                          <tr>
                            <th className="py-2.5 px-3 text-center w-10">#</th>
                            <th className="py-2.5 px-3">Équipe</th>
                            <th className="py-2.5 px-2 text-center">J</th>
                            <th className="py-2.5 px-2 text-center">G</th>
                            <th className="py-2.5 px-2 text-center">N</th>
                            <th className="py-2.5 px-2 text-center">P</th>
                            <th className="py-2.5 px-2 text-center">Diff</th>
                            <th className="py-2.5 px-3 text-center text-blue-700">Pts</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {compDetail.standings.map((row) => (
                            <tr key={`${row.rank}-${row.team}`} className="hover:bg-blue-50/40">
                              <td className="py-2.5 px-3 text-center font-black text-slate-700 tabular-nums">
                                {row.rank}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="flex items-center gap-2 min-w-0">
                                  {row.teamLogo && (
                                    <img
                                      src={row.teamLogo}
                                      alt={row.team}
                                      className="w-5 h-5 object-contain shrink-0"
                                      loading="lazy"
                                    />
                                  )}
                                  <span className="font-bold text-slate-900 truncate">
                                    {row.team}
                                  </span>
                                </div>
                              </td>
                              <td className="py-2.5 px-2 text-center tabular-nums text-slate-600">
                                {row.played}
                              </td>
                              <td className="py-2.5 px-2 text-center tabular-nums text-slate-600">
                                {row.won}
                              </td>
                              <td className="py-2.5 px-2 text-center tabular-nums text-slate-600">
                                {row.drawn}
                              </td>
                              <td className="py-2.5 px-2 text-center tabular-nums text-slate-600">
                                {row.lost}
                              </td>
                              <td className="py-2.5 px-2 text-center tabular-nums font-semibold text-slate-700">
                                {row.diff}
                              </td>
                              <td className="py-2.5 px-3 text-center tabular-nums font-black text-blue-700">
                                {row.points}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Contenu : Statistiques */}
              {detailTab === 'stats' && (
                <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[11px] font-bold text-slate-500 block">
                        Total suivis
                      </span>
                      <span className="text-xl font-black text-slate-900 tabular-nums">
                        {compDetail.statsSummary.totalMatches}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200">
                      <span className="text-[11px] font-bold text-rose-700 block">
                        En direct
                      </span>
                      <span className="text-xl font-black text-rose-700 tabular-nums">
                        {compDetail.statsSummary.liveCount}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200">
                      <span className="text-[11px] font-bold text-blue-700 block">
                        À venir
                      </span>
                      <span className="text-xl font-black text-blue-700 tabular-nums">
                        {compDetail.statsSummary.upcomingCount}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[11px] font-bold text-slate-500 block">
                        Moy. buts / match
                      </span>
                      <span className="text-xl font-black text-slate-900 tabular-nums">
                        {compDetail.statsSummary.avgGoalsPerFinishedMatch !== null
                          ? compDetail.statsSummary.avgGoalsPerFinishedMatch.toFixed(2)
                          : 'Donnée indisponible'}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 font-medium">
                    Source des données : {compDetail.statsSummary.dataSourceLabel}
                  </p>
                </div>
              )}

              {/* Contenu : Meilleurs buteurs */}
              {detailTab === 'scorers' && (
                <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
                  {!compDetail.topScorersAvailable || compDetail.topScorers.length === 0 ? (
                    <div className="p-8 text-center text-xs font-semibold text-slate-500">
                      Meilleurs buteurs : Donnée indisponible pour cette compétition.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {compDetail.topScorers.map((sc) => (
                        <div
                          key={`${sc.rank}-${sc.playerName}`}
                          className="px-4 py-3 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-6 text-center font-black text-xs text-slate-500 tabular-nums">
                              {sc.rank}
                            </span>
                            <div className="min-w-0">
                              <div className="font-bold text-sm text-slate-900 truncate">
                                {sc.playerName}
                              </div>
                              <div className="text-xs text-slate-500 truncate">
                                {sc.teamName}
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 font-black text-xs tabular-nums">
                              {sc.goals} buts
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ========================================================
  // VUE PRINCIPALE : PAGE CHAMPIONNATS MONDIAUX
  // ========================================================
  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-4 py-4">
      <div className="rounded-[28px] bg-slate-50 text-slate-900 border border-slate-200 shadow-lg overflow-hidden">
        {/* 1. EN-TÊTE : Bouton retour + Titre Championnats + Recherche + Sélecteur Pays/Régions */}
        <div className="bg-white border-b border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {onBackHome && (
                <button
                  type="button"
                  onClick={onBackHome}
                  aria-label="Retour à l'accueil"
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center transition shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight truncate">
                  Championnats
                </h1>
                <p className="text-[11px] font-semibold text-slate-500 truncate">
                  Compétitions mondiales · Filtres temps réel &amp; Analyse IA
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowSearchBar((s) => !s)}
                aria-label="Rechercher"
                className={`min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center transition ${
                  showSearchBar || searchQuery
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
                }`}
              >
                <Search className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => void loadOverview(true)}
                disabled={isLoadingOverview}
                aria-label="Actualiser les championnats"
                className="min-w-[40px] min-h-[40px] rounded-xl bg-white border border-slate-200 hover:border-blue-400 text-slate-700 flex items-center justify-center transition disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-4 h-4 ${isLoadingOverview ? 'animate-spin text-blue-600' : ''}`}
                />
              </button>
            </div>
          </div>

          {/* Barre de recherche instantanée */}
          {(showSearchBar || searchQuery.length > 0) && (
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un pays, une compétition ou une équipe..."
                className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-hidden focus:border-blue-600 focus:bg-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Effacer la recherche"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          {/* Sélecteur de pays et de régions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {REGION_OPTIONS.map((reg) => {
                const active = regionFilter === reg.id;
                return (
                  <button
                    key={reg.id}
                    type="button"
                    onClick={() => {
                      setRegionFilter(reg.id);
                      setSelectedCountryId('all');
                    }}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 border transition ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-blue-400'
                    }`}
                  >
                    {reg.label}
                  </button>
                );
              })}
            </div>

            {overview && (
              <select
                value={selectedCountryId}
                onChange={(e) => setSelectedCountryId(e.target.value)}
                aria-label="Sélectionner un pays"
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-800 focus:outline-hidden focus:border-blue-600 shrink-0"
              >
                <option value="all">Tous les pays ({overview.countries.length})</option>
                {overview.countries.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* 2. ONGLETS PRINCIPAUX : EN DIRECT | AVANT-MATCH | TERMINÉS */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-100 border border-slate-200">
            <button
              type="button"
              onClick={() => setTabMode('LIVE')}
              className={`min-h-[42px] px-2 py-2 rounded-xl text-[11px] sm:text-xs font-black flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                tabMode === 'LIVE'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  tabMode === 'LIVE' ? 'bg-white animate-pulse' : 'bg-rose-500'
                }`}
              />
              <span>EN DIRECT</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums ${
                  tabMode === 'LIVE' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {totalLiveCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTabMode('UPCOMING')}
              className={`min-h-[42px] px-2 py-2 rounded-xl text-[11px] sm:text-xs font-black flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                tabMode === 'UPCOMING'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0 hidden sm:block" />
              <span>AVANT-MATCH</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums ${
                  tabMode === 'UPCOMING' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {totalUpcomingCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTabMode('FINISHED')}
              className={`min-h-[42px] px-2 py-2 rounded-xl text-[11px] sm:text-xs font-black flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                tabMode === 'FINISHED'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Trophy className="w-3.5 h-3.5 shrink-0 hidden sm:block" />
              <span>TERMINÉS</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums ${
                  tabMode === 'FINISHED' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {totalFinishedCount}
              </span>
            </button>
          </div>

          {/* 3. FILTRES TEMPORELS HORIZONTAUX */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
            {TEMPORAL_FILTERS.map((tf) => {
              const active = timeFilter === tf.id;
              return (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => setTimeFilter(tf.id)}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 border transition ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
                  }`}
                >
                  {tf.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* CONTENU PRINCIPAL */}
        <div className="p-4 space-y-4">
          {overviewError && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 flex items-center justify-between gap-3 text-xs text-rose-800">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span className="font-semibold">{overviewError}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadOverview(true)}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold shrink-0"
              >
                Réessayer
              </button>
            </div>
          )}

          {isLoadingOverview && !overview ? (
            <div className="p-12 text-center space-y-3 bg-white rounded-2xl border border-slate-200">
              <div className="w-9 h-9 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-bold text-slate-500">
                Synchronisation des championnats mondiaux...
              </p>
            </div>
          ) : (
            <>
              {/* Résultats directs de matchs si recherche d'équipe active */}
              {searchedDirectMatches.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-black uppercase tracking-wider text-blue-700">
                      Matchs correspondants ({searchedDirectMatches.length})
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {searchedDirectMatches.map((m) => (
                      <CleanMatchRow
                        key={m.id}
                        match={m}
                        onOpenAiAnalysis={onOpenAiAnalysis}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* 4. LISTE ORGANISÉE PAR PAYS */}
              {filteredCountries.length === 0 ? (
                <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-3">
                  <p className="font-bold text-sm text-slate-900">
                    Aucune compétition trouvée pour ce filtre
                  </p>
                  <p className="text-xs text-slate-500">
                    Essayez de modifier le filtre horaire, la région ou votre recherche.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {(regionFilter !== 'all' || selectedCountryId !== 'all' || timeFilter !== 'all' || searchQuery) && (
                      <button
                        type="button"
                        onClick={() => {
                          setRegionFilter('all');
                          setSelectedCountryId('all');
                          setTimeFilter('all');
                          setSearchQuery('');
                        }}
                        className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition"
                      >
                        Réinitialiser les filtres
                      </button>
                    )}
                    {tabMode === 'UPCOMING' && totalLiveCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setTabMode('LIVE')}
                        className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black transition"
                      >
                        Voir les {totalLiveCount} matchs EN DIRECT
                      </button>
                    )}
                    {tabMode !== 'UPCOMING' && totalUpcomingCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setTabMode('UPCOMING')}
                        className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black transition"
                      >
                        Voir les {totalUpcomingCount} matchs AVANT-MATCH
                      </button>
                    )}
                    {tabMode !== 'FINISHED' && totalFinishedCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setTabMode('FINISHED')}
                        className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-black transition"
                      >
                        Voir les {totalFinishedCount} résultats TERMINÉS
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredCountries.map((country) => {
                    const isExpanded =
                      searchQuery.trim().length > 0 ||
                      selectedCountryId !== 'all' ||
                      Boolean(expandedCountryIds[country.id]);

                    return (
                      <div
                        key={country.id}
                        className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xs"
                      >
                        {/* En-tête Pays : Drapeau circulaire + Nom + Nombre de matchs + Bouton développer/réduire */}
                        <button
                          type="button"
                          onClick={() => toggleCountryExpand(country.id)}
                          className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 transition text-left"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <CircularFlag
                              code={country.code}
                              name={country.name}
                              size={36}
                            />
                            <div className="min-w-0">
                              <div className="font-black text-sm text-slate-900 truncate">
                                {country.name}
                              </div>
                              <div className="text-[11px] font-semibold text-slate-500 tabular-nums">
                                {country.competitions.length} compétition(s) ·{' '}
                                <span
                                  className={
                                    country.filteredMatchesCount > 0
                                      ? 'text-blue-600 font-bold'
                                      : 'text-slate-400'
                                  }
                                >
                                  {country.filteredMatchesCount} match(s) disponible(s)
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {country.filteredMatchesCount > 0 && (
                              <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 font-black text-xs tabular-nums">
                                {country.filteredMatchesCount}
                              </span>
                            )}
                            <span className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600">
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                            </span>
                          </div>
                        </button>

                        {/* Compétitions du pays */}
                        {isExpanded && (
                          <div className="border-t border-slate-100 divide-y divide-slate-100 bg-slate-50/40">
                            {country.competitions.map((comp) => (
                              <div
                                key={`${comp.id}::${comp.name}`}
                                onClick={() => void loadCompetitionDetail(comp.id)}
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    void loadCompetitionDetail(comp.id);
                                  }
                                }}
                                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-blue-50/60 transition cursor-pointer"
                              >
                                <div className="min-w-0 flex-1 pl-1">
                                  <div className="font-bold text-xs sm:text-sm text-slate-900 truncate">
                                    {comp.name}
                                  </div>
                                  <div className="text-[11px] font-medium text-slate-500 tabular-nums mt-0.5">
                                    {comp.feedStatus === 'ERROR' ? (
                                      <span className="text-rose-600 font-bold">
                                        Erreur flux : {comp.feedError || 'indisponible'}
                                      </span>
                                    ) : !comp.feedAvailable ? (
                                      <span className="text-amber-700">
                                        Flux national indisponible
                                      </span>
                                    ) : comp.filteredCount > 0 ? (
                                      <span className="text-blue-600 font-bold">
                                        {comp.filteredCount} match(s){' '}
                                        {tabMode === 'LIVE'
                                          ? 'en direct'
                                          : tabMode === 'FINISHED'
                                          ? 'terminé(s)'
                                          : 'à venir'}
                                      </span>
                                    ) : tabMode === 'UPCOMING' && comp.finishedCount > 0 ? (
                                      <span className="text-slate-600 font-semibold">
                                        {comp.finishedCount} résultat(s) récent(s)
                                      </span>
                                    ) : (
                                      <span>Aucun match dans cette fenêtre</span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onToggleFavoriteLeague(comp.id);
                                    }}
                                    aria-label={
                                      comp.isFav
                                        ? `Retirer ${comp.name} des favoris`
                                        : `Ajouter ${comp.name} aux favoris`
                                    }
                                    className="min-w-[38px] min-h-[38px] rounded-full flex items-center justify-center hover:bg-blue-100 transition"
                                  >
                                    <Star
                                      className={`w-4 h-4 ${
                                        comp.isFav
                                          ? 'fill-blue-600 text-blue-600'
                                          : 'text-slate-300 hover:text-blue-500'
                                      }`}
                                    />
                                  </button>
                                  <ChevronRight className="w-4 h-4 text-slate-400" />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
