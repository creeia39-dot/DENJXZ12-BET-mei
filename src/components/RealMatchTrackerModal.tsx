import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Radio,
  Clock,
  RefreshCw,
  Tv,
  Activity,
  Users,
  ShieldAlert,
  ArrowLeft,
  Target,
  AlertTriangle,
  Flag,
  Video,
  ExternalLink,
} from 'lucide-react';
import { MatchData, MatchTrackerData, PitchMatchEvent, TrackerPlayerStat } from '../types';
import { LivePitchTracker } from './LivePitchTracker';
import { getClubLogo } from '../utils/clubLogos';

interface LiveMatchTrackerPanelProps {
  matchId: string;
  initialMatch?: Pick<
    MatchData,
    'id' | 'team1' | 'team2' | 'team1Logo' | 'team2Logo' | 'league' | 'status' | 'score' | 'startTime'
  > | null;
}

function getEventIcon(ev: PitchMatchEvent) {
  switch (ev.eventType) {
    case 'GOAL':
      return <span className="text-sm leading-none">⚽</span>;
    case 'CARD':
      return <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
    case 'CORNER':
      return <Flag className="w-3.5 h-3.5 text-cyan-400 shrink-0" />;
    case 'SHOT_ON_TARGET':
      return <Target className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    default:
      return <Activity className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
  }
}

interface StatRowProps {
  label: string;
  v1?: number;
  v2?: number;
  isPercent?: boolean;
}

const StatComparisonBar: React.FC<StatRowProps> = ({ label, v1, v2, isPercent }) => {
  if (v1 === undefined && v2 === undefined) return null;
  const n1 = v1 ?? 0;
  const n2 = v2 ?? 0;
  const total = n1 + n2;
  const pct1 = total > 0 ? Math.round((n1 / total) * 100) : 50;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
        <span className="font-black text-yellow-300">
          {n1}
          {isPercent ? '%' : ''}
        </span>
        <span className="font-sans text-[11px] font-semibold text-slate-300">{label}</span>
        <span className="font-black text-cyan-300">
          {n2}
          {isPercent ? '%' : ''}
        </span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden flex">
        <div
          className="h-full bg-yellow-400 transition-all duration-300"
          style={{ width: `${pct1}%` }}
        />
        <div
          className="h-full bg-cyan-400 transition-all duration-300"
          style={{ width: `${100 - pct1}%` }}
        />
      </div>
    </div>
  );
};

export const LiveMatchTrackerPanel: React.FC<LiveMatchTrackerPanelProps> = ({
  matchId,
  initialMatch,
}) => {
  const [tracker, setTracker] = useState<MatchTrackerData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rosterTab, setRosterTab] = useState<'HOME' | 'AWAY'>('HOME');
  const reconnectAttemptRef = useRef<number>(0);

  const fetchSnapshot = useCallback(
    async (manual = false) => {
      if (manual) setIsRefreshing(true);
      try {
        const res = await fetch(`/api/tracker/${encodeURIComponent(matchId)}`, {
          headers: { Accept: 'application/json' },
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success || !data.tracker) {
          setErrorMsg(
            data?.error || "Impossible de récupérer le flux en direct de ce match."
          );
          return;
        }
        setTracker(data.tracker);
        setErrorMsg(null);
      } catch {
        setErrorMsg("Erreur de connexion au serveur de direct.");
      } finally {
        setIsLoading(false);
        if (manual) setIsRefreshing(false);
      }
    },
    [matchId]
  );

  useEffect(() => {
    let cancelled = false;
    let eventSource: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let fallbackPoll: ReturnType<typeof setInterval> | null = null;

    setIsLoading(true);
    setErrorMsg(null);
    reconnectAttemptRef.current = 0;
    fetchSnapshot(false);

    const startPolling = () => {
      if (fallbackPoll) return;
      fallbackPoll = setInterval(() => {
        if (!cancelled) fetchSnapshot(false);
      }, 4500);
    };

    const connectStream = () => {
      if (cancelled || typeof EventSource === 'undefined') {
        startPolling();
        return;
      }

      eventSource = new EventSource(`/api/tracker/${encodeURIComponent(matchId)}/stream`);
      eventSource.onopen = () => {
        if (!cancelled) reconnectAttemptRef.current = 0;
      };
      eventSource.onmessage = (msg) => {
        if (cancelled) return;
        try {
          const parsed = JSON.parse(msg.data);
          if (parsed?.success && parsed.tracker) {
            setTracker(parsed.tracker);
            setIsLoading(false);
            setErrorMsg(null);
          }
        } catch {
          // ignore malformed SSE packet
        }
      };
      eventSource.onerror = () => {
        eventSource?.close();
        eventSource = null;
        if (cancelled) return;
        reconnectAttemptRef.current += 1;
        if (reconnectAttemptRef.current <= 3) {
          reconnectTimer = setTimeout(connectStream, 2000 * reconnectAttemptRef.current);
        } else {
          startPolling();
        }
      };
    };

    connectStream();

    return () => {
      cancelled = true;
      eventSource?.close();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (fallbackPoll) clearInterval(fallbackPoll);
    };
  }, [matchId, fetchSnapshot]);

  const team1 = tracker?.team1 || initialMatch?.team1 || 'Équipe Domicile';
  const team2 = tracker?.team2 || initialMatch?.team2 || 'Équipe Extérieur';
  const team1Logo = tracker?.team1Logo || initialMatch?.team1Logo || getClubLogo(team1);
  const team2Logo = tracker?.team2Logo || initialMatch?.team2Logo || getClubLogo(team2);
  const status = tracker?.status || initialMatch?.status || 'UPCOMING';
  const isLive = status === 'LIVE';
  const scoreT1 = tracker?.score?.t1 ?? initialMatch?.score?.t1 ?? 0;
  const scoreT2 = tracker?.score?.t2 ?? initialMatch?.score?.t2 ?? 0;

  const hasTeamStats = useMemo(() => {
    if (!tracker?.teamStats) return false;
    const s = tracker.teamStats;
    return [
      s.possessionT1,
      s.shotsT1,
      s.shotsOnTargetT1,
      s.cornersT1,
      s.foulsT1,
      s.yellowCardsT1,
      s.savesT1,
    ].some((v) => v !== undefined);
  }, [tracker?.teamStats]);

  const filteredPlayers: TrackerPlayerStat[] = useMemo(() => {
    const list = tracker?.players || [];
    return list
      .filter((p) => p.team === rosterTab)
      .sort((a, b) => {
        if (a.starter !== b.starter) return a.starter ? -1 : 1;
        return (a.formationPlace ?? 99) - (b.formationPlace ?? 99);
      });
  }, [tracker?.players, rosterTab]);

  return (
    <div className="space-y-4">
      {/* Tableau de Score & Chaînes TV / Streaming officielles */}
      <div className="rounded-2xl bg-gradient-to-b from-[#081A3E] via-[#061329] to-[#040E24] border border-amber-400/35 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 min-w-0">
            {isLive ? (
              <span className="inline-flex items-center gap-1 font-black text-emerald-400">
                <Radio className="w-3.5 h-3.5 animate-pulse" />
                DIRECT
              </span>
            ) : (
              <span className="font-bold text-slate-300">
                {status === 'FINISHED' ? 'TERMINÉ' : 'À VENIR'}
              </span>
            )}
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span className="text-slate-300 font-semibold truncate">
              {tracker?.leagueName || initialMatch?.league || 'Match Officiel'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1 font-mono font-black text-amber-300 text-xs tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              {tracker?.clockLabel || initialMatch?.startTime || '--:--'}
            </span>
            <button
              type="button"
              onClick={() => fetchSnapshot(true)}
              aria-label="Actualiser le match"
              className="p-1.5 rounded-lg bg-[#081736] hover:bg-[#0B204A] border border-blue-800/60 text-amber-300 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-1">
          <div className="flex flex-col items-center text-center gap-1.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-slate-900/70 border border-yellow-400/30 p-1.5 flex items-center justify-center">
              {team1Logo ? (
                <img
                  src={team1Logo}
                  alt={team1}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              ) : (
                <span className="text-xs font-black text-yellow-300">
                  {team1.slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <span className="text-xs sm:text-sm font-black text-white truncate max-w-full">
              {team1}
            </span>
          </div>

          <div className="text-center px-2">
            <div className="text-3xl sm:text-4xl font-black font-mono tabular-nums text-white tracking-tight">
              {status === 'UPCOMING' && !tracker?.score ? 'VS' : `${scoreT1} - ${scoreT2}`}
            </div>
            <p className="text-[11px] text-slate-300 font-medium mt-0.5">
              {tracker?.periodLabel || (status === 'LIVE' ? 'En direct' : 'Suivi officiel')}
            </p>
          </div>

          <div className="flex flex-col items-center text-center gap-1.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-slate-900/70 border border-cyan-400/30 p-1.5 flex items-center justify-center">
              {team2Logo ? (
                <img
                  src={team2Logo}
                  alt={team2}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              ) : (
                <span className="text-xs font-black text-cyan-300">
                  {team2.slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <span className="text-xs sm:text-sm font-black text-white truncate max-w-full">
              {team2}
            </span>
          </div>
        </div>

        {tracker?.broadcasts && tracker.broadcasts.length > 0 && (
          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Tv className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>Diffusion officielle : {tracker.broadcasts.join(' · ')}</span>
            </span>
            <span className="font-mono tabular-nums text-slate-400">
              Synchro {tracker.fetchedAt}
            </span>
          </div>
        )}
      </div>

      {/* Terrain 2D Animé sur les Actions Réelles ESPN */}
      <LivePitchTracker
        team1={team1}
        team2={team2}
        ballX={tracker?.ballPos?.x ?? 50}
        ballY={tracker?.ballPos?.y ?? 50}
        activeTeam={tracker?.ballPos?.activeTeam ?? 'NEUTRAL'}
        zoneLabel={tracker?.ballPos?.zoneLabel}
        activeEvent={tracker?.activeEvent}
        players={tracker?.players}
        ballTrajectory={tracker?.ballPos?.trajectory}
        status={status}
      />

      {/* Vidéos & Temps Forts Officiels ESPN si disponibles sur la rencontre */}
      {tracker?.videos && tracker.videos.length > 0 && (
        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
          <p className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
            <Video className="w-4 h-4 text-emerald-400" />
            <span>Vidéos & Temps forts officiels</span>
          </p>
          <div className="space-y-3">
            {tracker.videos.slice(0, 2).map((vid) => (
              <div key={vid.id} className="space-y-1.5">
                <p className="text-xs font-semibold text-white">{vid.headline}</p>
                {vid.videoUrl ? (
                  <video
                    controls
                    playsInline
                    poster={vid.thumbnail}
                    src={vid.videoUrl}
                    className="w-full rounded-xl bg-black max-h-60"
                  />
                ) : vid.webUrl ? (
                  <a
                    href={vid.webUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-300 hover:underline"
                  >
                    <span>Voir la vidéo officielle</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      )}

      {errorMsg && !tracker && (
        <div className="p-3.5 rounded-2xl bg-amber-950/40 border border-amber-500/40 text-amber-200 text-xs flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {isLoading && !tracker && (
        <div className="py-6 text-center text-xs text-slate-400">
          Chargement du direct et des actions officielles...
        </div>
      )}

      {/* Statistiques Comparées des Équipes */}
      {hasTeamStats && tracker?.teamStats && (
        <div className="rounded-2xl bg-[#081736]/90 border border-blue-800/60 p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-bold text-slate-200">
            <span className="inline-flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-sky-400" />
              Statistiques officielles en direct
            </span>
            <span className="text-[10px] font-mono tabular-nums font-normal text-slate-400">
              Synchro {tracker.fetchedAt}
            </span>
          </div>
          <div className="space-y-2.5">
            <StatComparisonBar
              label="Possession"
              v1={tracker.teamStats.possessionT1}
              v2={tracker.teamStats.possessionT2}
              isPercent
            />
            <StatComparisonBar
              label="Tirs totaux"
              v1={tracker.teamStats.shotsT1}
              v2={tracker.teamStats.shotsT2}
            />
            <StatComparisonBar
              label="Tirs cadrés"
              v1={tracker.teamStats.shotsOnTargetT1}
              v2={tracker.teamStats.shotsOnTargetT2}
            />
            <StatComparisonBar
              label="Corners"
              v1={tracker.teamStats.cornersT1}
              v2={tracker.teamStats.cornersT2}
            />
            <StatComparisonBar
              label="Fautes commises"
              v1={tracker.teamStats.foulsT1}
              v2={tracker.teamStats.foulsT2}
            />
            <StatComparisonBar
              label="Cartons jaunes"
              v1={tracker.teamStats.yellowCardsT1}
              v2={tracker.teamStats.yellowCardsT2}
            />
            <StatComparisonBar
              label="Arrêts gardien"
              v1={tracker.teamStats.savesT1}
              v2={tracker.teamStats.savesT2}
            />
          </div>
        </div>
      )}

      {/* Fil d'Actions Minute par Minute (ESPN Commentary + Événements Clés) */}
      <div className="rounded-2xl bg-[#081736]/90 border border-blue-800/60 p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold text-slate-200">
            Commentaires &amp; Actions en direct ({tracker?.events?.length ?? 0})
          </p>
          {tracker?.sourceLabel && (
            <span className="text-[10px] text-slate-400 truncate max-w-[55%]">
              {tracker.sourceLabel}
            </span>
          )}
        </div>

        {!tracker?.events || tracker.events.length === 0 ? (
          <p className="text-xs text-slate-400 py-2">
            {status === 'UPCOMING'
              ? 'Les actions minute par minute apparaîtront ici dès le coup d’envoi officiel.'
              : 'Aucune action enregistrée sur le flux officiel pour le moment.'}
          </p>
        ) : (
          <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
            {tracker.events.map((ev) => (
              <div
                key={ev.id}
                className={`flex items-start justify-between gap-2.5 px-2.5 py-2 rounded-xl border text-xs ${
                  ev.eventType === 'GOAL'
                    ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-100'
                    : ev.eventType === 'SHOT_ON_TARGET'
                    ? 'bg-amber-950/30 border-amber-500/30 text-slate-100'
                    : 'bg-[#061329]/80 border-blue-800/60 text-slate-200'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  <span className="mt-0.5 shrink-0">{getEventIcon(ev)}</span>
                  <div className="min-w-0">
                    <p className="font-bold text-white truncate">
                      {ev.playerName}
                      {ev.team !== 'NEUTRAL' && (
                        <span
                          className={`ml-1.5 text-[10px] font-semibold ${
                            ev.team === 'HOME' ? 'text-yellow-300' : 'text-cyan-300'
                          }`}
                        >
                          ({ev.team === 'HOME' ? team1 : team2})
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-300 leading-snug">{ev.detail}</p>
                  </div>
                </div>
                <span className="font-mono font-bold text-[11px] text-amber-300 shrink-0 tabular-nums">
                  {ev.clockLabel}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Compositions & Statistiques Individuelles des Joueurs */}
      {tracker?.players && tracker.players.length > 0 && (
        <div className="rounded-2xl bg-[#081736]/90 border border-blue-800/60 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-200">
              <Users className="w-4 h-4 text-amber-300" />
              Joueurs &amp; Statistiques en direct
            </span>

            <div className="inline-flex rounded-xl bg-[#040E24] p-0.5 border border-blue-800/60 text-[11px]">
              <button
                type="button"
                onClick={() => setRosterTab('HOME')}
                className={`px-2.5 py-1 rounded-lg font-bold transition ${
                  rosterTab === 'HOME'
                    ? 'bg-yellow-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {team1}
              </button>
              <button
                type="button"
                onClick={() => setRosterTab('AWAY')}
                className={`px-2.5 py-1 rounded-lg font-bold transition ${
                  rosterTab === 'AWAY'
                    ? 'bg-cyan-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {team2}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px] font-mono tabular-nums">
              <thead>
                <tr className="text-slate-400 border-b border-slate-800 font-sans">
                  <th className="py-1.5 pr-2">#</th>
                  <th className="py-1.5 pr-2">Joueur</th>
                  <th className="py-1.5 px-1.5 text-center">Pos</th>
                  <th className="py-1.5 px-1.5 text-center">Buts</th>
                  <th className="py-1.5 px-1.5 text-center">PD</th>
                  <th className="py-1.5 px-1.5 text-center">Tirs</th>
                  <th className="py-1.5 px-1.5 text-center">Cadrés</th>
                  <th className="py-1.5 pl-1.5 text-center">CJ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredPlayers.map((p) => (
                  <tr key={p.id} className="text-slate-200">
                    <td className="py-1.5 pr-2 text-slate-400 font-bold">{p.jersey}</td>
                    <td className="py-1.5 pr-2 font-sans font-semibold text-white whitespace-nowrap">
                      {p.name}
                      {!p.starter && (
                        <span className="ml-1 text-[9px] text-slate-400">(Rempl.)</span>
                      )}
                    </td>
                    <td className="py-1.5 px-1.5 text-center text-slate-400">{p.position}</td>
                    <td
                      className={`py-1.5 px-1.5 text-center font-bold ${
                        p.goals > 0 ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    >
                      {p.goals}
                    </td>
                    <td
                      className={`py-1.5 px-1.5 text-center font-bold ${
                        p.assists > 0 ? 'text-cyan-300' : 'text-slate-500'
                      }`}
                    >
                      {p.assists}
                    </td>
                    <td className="py-1.5 px-1.5 text-center text-slate-300">{p.shots}</td>
                    <td className="py-1.5 px-1.5 text-center text-slate-300">{p.shotsOnTarget}</td>
                    <td
                      className={`py-1.5 pl-1.5 text-center font-bold ${
                        p.yellowCards > 0 ? 'text-amber-400' : 'text-slate-500'
                      }`}
                    >
                      {p.yellowCards}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

interface RealMatchTrackerModalProps {
  match: MatchData | null;
  onClose: () => void;
}

export const RealMatchTrackerModal: React.FC<RealMatchTrackerModalProps> = ({ match, onClose }) => {
  if (!match) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Direct 2D ${match.team1} contre ${match.team2}`}
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-2xl max-h-[94vh] overflow-y-auto bg-[#061329] text-white border border-amber-400/35 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col">
        <div className="sticky top-0 z-20 bg-[#040E24]/95 backdrop-blur-md border-b border-blue-800/60 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Tv className="w-4 h-4 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-black truncate">
                Direct 2D · {match.team1} vs {match.team2}
              </p>
              <p className="text-[11px] text-sky-200/75 truncate">
                Suivi temps réel DENJXZ12 BET · {match.league}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le direct du match"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#081736] hover:bg-[#0B204A] border border-blue-800/60 flex items-center justify-center transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5">
          <LiveMatchTrackerPanel matchId={match.id} initialMatch={match} />
        </div>
      </div>
    </div>
  );
};

interface StandaloneTrackerPageProps {
  matchId: string;
}

export const StandaloneTrackerPage: React.FC<StandaloneTrackerPageProps> = ({ matchId }) => {
  return (
    <div className="min-h-screen bg-[#020817] text-white p-3 sm:p-6">
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-3">
          <a
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-200 hover:text-white px-3 py-2 rounded-xl bg-[#061329] border border-blue-800/60 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>DENJXZ12 BET</span>
          </a>
          <span className="inline-flex items-center gap-1.5 text-xs font-black text-amber-300">
            <Radio className="w-3.5 h-3.5 animate-pulse text-emerald-400" />
            Direct 2D Officiel
          </span>
        </div>

        {matchId ? (
          <LiveMatchTrackerPanel matchId={matchId} />
        ) : (
          <div className="rounded-2xl bg-[#061329] border border-blue-800/60 p-6 text-center text-xs text-slate-300">
            Paramètre <code className="font-mono text-amber-300">matchId</code> manquant dans l’URL (ex.{' '}
            <code className="font-mono text-amber-300">/tracker?matchId=...</code>).
          </div>
        )}
      </div>
    </div>
  );
};
