import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Clock,
  Radio,
  XCircle,
  Target,
  Activity,
  Tv,
  RefreshCw,
  Lock,
} from 'lucide-react';
import { SegaMatch, SegaHistoryEntry, PitchMatchEvent } from '../types';
import {
  evaluateExactScoreOutcome,
  evaluateSegaMarketSelection,
} from '../utils/segaFootball';
import { useAuth } from '../context/AuthContext';
import { SegaSuccessBox, SegaValidatedBadge } from './SegaSuccessMotion';
import { LivePitchTracker } from './LivePitchTracker';

interface SegaLiveMatchModalProps {
  initialMatch: SegaMatch | null;
  onClose: () => void;
  onHistoryUpdated?: (history: SegaHistoryEntry[]) => void;
  isPredictionLocked?: boolean;
}

interface LiveTimelineEvent {
  id: string;
  clock: string;
  text: string;
  kind: 'goal' | 'period' | 'info';
}

function formatSecClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const SegaLiveMatchModal: React.FC<SegaLiveMatchModalProps> = ({
  initialMatch,
  onClose,
  onHistoryUpdated,
  isPredictionLocked = false,
}) => {
  const { authFetch } = useAuth();
  const [match, setMatch] = useState<SegaMatch | null>(initialMatch);
  const [displaySeconds, setDisplaySeconds] = useState<number>(initialMatch?.elapsedSeconds ?? 0);
  const [lastSyncTime, setLastSyncTime] = useState<string>(new Date().toLocaleTimeString('fr-FR'));
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [goalFlash, setGoalFlash] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<LiveTimelineEvent[]>([]);

  const prevScoreRef = useRef<{ t1: number; t2: number } | null>(
    initialMatch?.score ? { t1: initialMatch.score.t1, t2: initialMatch.score.t2 } : null
  );
  const prevPeriodRef = useRef<string | undefined>(initialMatch?.periodLabel);

  useEffect(() => {
    setMatch(initialMatch);
    setDisplaySeconds(initialMatch?.elapsedSeconds ?? 0);
    prevScoreRef.current = initialMatch?.score
      ? { t1: initialMatch.score.t1, t2: initialMatch.score.t2 }
      : null;
    prevPeriodRef.current = initialMatch?.periodLabel;
    if (initialMatch) {
      setTimeline([
        {
          id: `init-${initialMatch.id}`,
          clock: initialMatch.clockLabel,
          text: `Suivi en direct ouvert sur DENJXZ12 BET (${initialMatch.periodLabel || initialMatch.status})`,
          kind: 'info',
        },
      ]);
    } else {
      setTimeline([]);
    }
  }, [initialMatch?.id]);

  // Synchronisation serveur haute fréquence toutes les 3 secondes sans quitter l'application
  useEffect(() => {
    if (!initialMatch) return;
    let active = true;

    const syncLive = async (manual = false) => {
      if (manual) setIsSyncing(true);
      try {
        const res = await authFetch(`/api/sega-matches/${encodeURIComponent(initialMatch.id)}/live`);
        if (!res.ok) return;
        const data = await res.json();
        if (!active || !data?.success || !data.match) return;

        const next: SegaMatch = data.match;
        setMatch(next);
        setLastSyncTime(data.fetchedAt || new Date().toLocaleTimeString('fr-FR'));

        if (typeof next.elapsedSeconds === 'number') {
          setDisplaySeconds(next.elapsedSeconds);
        }

        if (Array.isArray(data.history) && onHistoryUpdated) {
          onHistoryUpdated(data.history);
        }

        // Détection de buts réels & changements de mi-temps
        if (next.score) {
          const prev = prevScoreRef.current;
          if (prev) {
            if (next.score.t1 > prev.t1) {
              const msg = `But pour ${next.team1} (${next.score.t1} - ${next.score.t2})`;
              setGoalFlash(msg);
              setTimeline((t) => [
                { id: `g1-${Date.now()}`, clock: next.clockLabel, text: msg, kind: 'goal' },
                ...t.slice(0, 14),
              ]);
              setTimeout(() => setGoalFlash(null), 5000);
            }
            if (next.score.t2 > prev.t2) {
              const msg = `But pour ${next.team2} (${next.score.t1} - ${next.score.t2})`;
              setGoalFlash(msg);
              setTimeline((t) => [
                { id: `g2-${Date.now()}`, clock: next.clockLabel, text: msg, kind: 'goal' },
                ...t.slice(0, 14),
              ]);
              setTimeout(() => setGoalFlash(null), 5000);
            }
          }
          prevScoreRef.current = { t1: next.score.t1, t2: next.score.t2 };
        }

        if (next.periodLabel && next.periodLabel !== prevPeriodRef.current) {
          setTimeline((t) => [
            {
              id: `per-${Date.now()}`,
              clock: next.clockLabel,
              text: `Changement de période : ${next.periodLabel}`,
              kind: 'period',
            },
            ...t.slice(0, 14),
          ]);
          prevPeriodRef.current = next.periodLabel;
        }
      } catch {
        // Ignore transient poll error and keep current match state
      } finally {
        if (manual) setIsSyncing(false);
      }
    };

    syncLive(false);
    const pollTimer = setInterval(() => syncLive(false), 3000);
    return () => {
      active = false;
      clearInterval(pollTimer);
    };
  }, [initialMatch?.id, authFetch, onHistoryUpdated]);

  // Horloge fluide seconde par seconde pendant que le match est LIVE
  useEffect(() => {
    if (!match || match.status !== 'LIVE') return;
    const tick = setInterval(() => {
      setDisplaySeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(tick);
  }, [match?.status, match?.id]);

  if (!match) return null;

  const isLive = match.status === 'LIVE';
  const liveClockStr =
    isLive && typeof match.elapsedSeconds === 'number'
      ? formatSecClock(displaySeconds)
      : match.clockLabel;

  const t1 = match.score?.t1 ?? 0;
  const t2 = match.score?.t2 ?? 0;
  const htT1 = match.score?.ht1;
  const htT2 = match.score?.ht2;

  const primaryEval = evaluateSegaMarketSelection(
    match.analysis.primaryPick.selection,
    match.score,
    match.status,
    match.team1,
    match.team2,
    match.periodLabel
  );
  const secondaryEval = evaluateSegaMarketSelection(
    match.analysis.secondaryPick.selection,
    match.score,
    match.status,
    match.team1,
    match.team2,
    match.periodLabel
  );

  const htCompleted =
    match.status === 'FINISHED' ||
    ((match.periodLabel || '').toLowerCase().includes('2ème') && typeof htT1 === 'number');

  const exactHtEval = evaluateExactScoreOutcome(
    match.analysis.exactScoreHalfTime.score,
    htT1 ?? (match.status === 'FINISHED' ? t1 : undefined),
    htT2 ?? (match.status === 'FINISHED' ? t2 : undefined),
    htCompleted,
    isLive
  );
  const exactFtEval = evaluateExactScoreOutcome(
    match.analysis.exactScoreFullTime.score,
    match.score?.t1,
    match.score?.t2,
    match.status === 'FINISHED',
    isLive
  );

  // Dérivation de la zone du ballon et de l'événement actif sur le terrain 2D depuis les données réelles SEGA
  const possStat = (match.liveStats || []).find((s) =>
    s.label.toLowerCase().includes('poss')
  );
  const p1Poss = possStat ? parseFloat(possStat.t1) : NaN;
  const p2Poss = possStat ? parseFloat(possStat.t2) : NaN;
  const segaActiveTeam: 'HOME' | 'AWAY' | 'NEUTRAL' =
    Number.isFinite(p1Poss) && Number.isFinite(p2Poss) && Math.abs(p1Poss - p2Poss) >= 4
      ? p1Poss > p2Poss
        ? 'HOME'
        : 'AWAY'
      : t1 > t2
      ? 'HOME'
      : t2 > t1
      ? 'AWAY'
      : 'NEUTRAL';
  const segaBallX =
    segaActiveTeam === 'HOME' ? 68 : segaActiveTeam === 'AWAY' ? 32 : 50;
  const segaBallY = 50;
  const segaZoneLabel =
    segaActiveTeam === 'HOME'
      ? `Pression ${match.team1}${Number.isFinite(p1Poss) ? ` (${Math.round(p1Poss)}%)` : ''}`
      : segaActiveTeam === 'AWAY'
      ? `Pression ${match.team2}${Number.isFinite(p2Poss) ? ` (${Math.round(p2Poss)}%)` : ''}`
      : match.status === 'FINISHED'
      ? 'Match terminé'
      : 'Milieu de terrain';

  const latestTimelineEv = timeline[0];
  const segaActiveEvent: PitchMatchEvent | null = latestTimelineEv
    ? {
        id: latestTimelineEv.id,
        matchId: match.id,
        category: 'SEGA_VIRTUAL',
        minute: Math.floor((displaySeconds || 0) / 60),
        clockLabel: latestTimelineEv.clock,
        eventType: latestTimelineEv.kind === 'goal' ? 'GOAL' : 'ATTACK',
        playerName:
          segaActiveTeam === 'HOME'
            ? match.team1
            : segaActiveTeam === 'AWAY'
            ? match.team2
            : `${match.team1} - ${match.team2}`,
        detail: latestTimelineEv.text,
        team: segaActiveTeam,
        posX: segaBallX,
        posY: segaBallY,
      }
    : null;

  const renderOutcomeChip = (status: 'WON' | 'LOST' | 'PENDING') => {
    if (status === 'WON') {
      return <SegaValidatedBadge compact darkSurface />;
    }
    if (status === 'LOST') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-400">
          <XCircle className="w-3.5 h-3.5" />
          <span>Perdu</span>
        </span>
      );
    }
    return <span className="text-[11px] font-semibold text-amber-300">En cours</span>;
  };

  const locked = isPredictionLocked || Boolean((match as any).predictionLocked);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Suivi direct ${match.team1} contre ${match.team2}`}
      className="fixed inset-0 z-50 bg-[#020817]/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-2xl max-h-[94vh] overflow-y-auto bg-[#061329] text-white border border-amber-400/35 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col">
        {/* Barre supérieure du lecteur direct DENJXZ12 BET */}
        <div className="sticky top-0 z-20 bg-[#040D21]/95 backdrop-blur-md border-b border-sky-800/60 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Tv className="w-4 h-4 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-black truncate">{match.leagueName}</p>
              <p className="text-[11px] text-sky-200/75 truncate">
                Suivi Direct DENJXZ12 BET · Synchro {lastSyncTime}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                setIsSyncing(true);
                try {
                  const res = await authFetch(`/api/sega-matches/${encodeURIComponent(match.id)}/live`);
                  const d = await res.json();
                  if (d?.success && d.match) {
                    setMatch(d.match);
                    setLastSyncTime(d.fetchedAt || new Date().toLocaleTimeString('fr-FR'));
                  }
                } finally {
                  setIsSyncing(false);
                }
              }}
              aria-label="Rafraîchir le score en direct"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-[#0B204A] hover:bg-[#133270] border border-sky-800/60 flex items-center justify-center transition"
            >
              <RefreshCw className={`w-4 h-4 text-amber-300 ${isSyncing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer le suivi du match"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-[#0B204A] hover:bg-[#133270] border border-sky-800/60 flex items-center justify-center transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {goalFlash && (
            <div className="p-3 rounded-xl bg-sky-600/90 text-white text-xs sm:text-sm font-black text-center shadow-lg">
              ⚽ {goalFlash}
            </div>
          )}

          {/* Terrain Visuel Tactique & Tableau de Score en Direct */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-b from-[#081A3E] via-[#061329] to-[#040D21] border border-sky-500/35 p-4 sm:p-5 space-y-4">
            {/* Lignes épurées du terrain en arrière-plan */}
            <svg
              aria-hidden="true"
              viewBox="0 0 400 180"
              className="absolute inset-0 w-full h-full opacity-15 pointer-events-none"
              preserveAspectRatio="none"
            >
              <rect x="10" y="10" width="380" height="160" fill="none" stroke="#34d399" strokeWidth="2" />
              <line x1="200" y1="10" x2="200" y2="170" stroke="#34d399" strokeWidth="2" />
              <circle cx="200" cy="90" r="32" fill="none" stroke="#34d399" strokeWidth="2" />
              <rect x="10" y="45" width="48" height="90" fill="none" stroke="#34d399" strokeWidth="2" />
              <rect x="342" y="45" width="48" height="90" fill="none" stroke="#34d399" strokeWidth="2" />
            </svg>

            <div className="relative z-10 flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5 font-bold">
                {isLive ? (
                  <>
                    <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                    <span className="text-emerald-300">EN DIRECT</span>
                  </>
                ) : (
                  <span className="text-slate-300">{match.status === 'FINISHED' ? 'TERMINÉ' : 'À VENIR'}</span>
                )}
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="text-slate-200">{match.periodLabel || 'Suivi live'}</span>
              </div>

              <div className="flex items-center gap-1.5 font-mono tabular-nums font-black text-cyan-300">
                <Clock className="w-3.5 h-3.5" />
                <span>{liveClockStr}</span>
              </div>
            </div>

            <div className="relative z-10 grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-2">
              <div className="flex flex-col items-center text-center gap-1.5 min-w-0">
                <span className="text-3xl sm:text-4xl">{match.team1Flag}</span>
                <span className="font-black text-sm sm:text-base text-white truncate max-w-full">
                  {match.team1}
                </span>
              </div>

              <div className="text-center px-3">
                <div className="text-3xl sm:text-4xl font-black font-mono tabular-nums tracking-tight text-white">
                  {match.score ? `${t1} - ${t2}` : '0 - 0'}
                </div>
                <div className="mt-1 text-xs font-mono tabular-nums text-slate-300">
                  {typeof htT1 === 'number' && typeof htT2 === 'number'
                    ? `1ère MT : ${htT1}-${htT2}`
                    : 'Score temps réel'}
                  {typeof match.score?.sh1 === 'number' && typeof match.score?.sh2 === 'number'
                    ? ` · 2ème MT : ${match.score.sh1}-${match.score.sh2}`
                    : ''}
                </div>
              </div>

              <div className="flex flex-col items-center text-center gap-1.5 min-w-0">
                <span className="text-3xl sm:text-4xl">{match.team2Flag}</span>
                <span className="font-black text-sm sm:text-base text-white truncate max-w-full">
                  {match.team2}
                </span>
              </div>
            </div>

            {match.videoId && (
              <div className="relative z-10 pt-2 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-300">
                <span>Flux officiel identifié : {match.videoId}</span>
                <span>Télémétrie live active (3s)</span>
              </div>
            )}
          </div>

          {/* Terrain 2D animé en temps réel (mouvements du ballon + zone d'action) */}
          <LivePitchTracker
            team1={match.team1}
            team2={match.team2}
            ballX={segaBallX}
            ballY={segaBallY}
            activeTeam={segaActiveTeam}
            zoneLabel={segaZoneLabel}
            activeEvent={segaActiveEvent}
            status={match.status}
          />

          {/* Deux Scores Exacts IA + Pronostics (Masqués si verrouillés pour non-VIP) */}
          {locked ? (
            <div className="rounded-2xl bg-[#081736] border border-amber-400/45 p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-black text-amber-300">
                  Pronostics SEGA &amp; Scores Exacts verrouillés 🔒
                </p>
                <p className="text-[11px] text-sky-200/80 leading-snug mt-0.5">
                  Suivez librement le score en direct, le terrain tactique et les événements du match. Les pronostics IA restent réservés aux comptes VIP.
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SegaSuccessBox
              isValidated={exactHtEval === 'WON'}
              className={`p-3.5 rounded-2xl border space-y-1.5 ${
                exactHtEval === 'WON'
                  ? 'bg-emerald-950/50 border-emerald-400/75 ring-1 ring-emerald-500/25'
                  : 'bg-[#081736] border-sky-800/60'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5 font-bold text-amber-300">
                  <Target className="w-3.5 h-3.5" />
                  <span>Score Exact 1ère Mi-Temps</span>
                </span>
                {renderOutcomeChip(exactHtEval)}
              </div>
              <div className="flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-xl font-black text-white">
                  {match.analysis.exactScoreHalfTime.score}
                </span>
                <span className="text-xs text-slate-400">
                  {match.analysis.exactScoreHalfTime.probability}% · @{match.analysis.exactScoreHalfTime.odd.toFixed(2)}
                </span>
              </div>
              {match.analysis.exactScoreHalfTime.alternatives.length > 0 && (
                <p className="text-[11px] font-mono tabular-nums text-slate-300 truncate">
                  Top 3 :{' '}
                  {match.analysis.exactScoreHalfTime.alternatives
                    .map((a) => `${a.score} (${a.probability}%)`)
                    .join(' · ')}
                </p>
              )}
              {match.analysis.exactScoreHalfTime.historicalBasis && (
                <p className="text-[11px] text-slate-400 leading-snug">
                  {match.analysis.exactScoreHalfTime.historicalBasis}
                </p>
              )}
            </SegaSuccessBox>

            <SegaSuccessBox
              isValidated={exactFtEval === 'WON'}
              className={`p-3.5 rounded-2xl border space-y-1.5 ${
                exactFtEval === 'WON'
                  ? 'bg-emerald-950/50 border-emerald-400/75 ring-1 ring-emerald-500/25'
                  : 'bg-[#081736] border-sky-800/60'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5 font-bold text-sky-300">
                  <Target className="w-3.5 h-3.5" />
                  <span>Score Exact Final</span>
                </span>
                {renderOutcomeChip(exactFtEval)}
              </div>
              <div className="flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-xl font-black text-white">
                  {match.analysis.exactScoreFullTime.score}
                </span>
                <span className="text-xs text-slate-400">
                  {match.analysis.exactScoreFullTime.probability}% · @{match.analysis.exactScoreFullTime.odd.toFixed(2)}
                </span>
              </div>
              {match.analysis.exactScoreFullTime.alternatives.length > 0 && (
                <p className="text-[11px] font-mono tabular-nums text-slate-300 truncate">
                  Top 3 :{' '}
                  {match.analysis.exactScoreFullTime.alternatives
                    .map((a) => `${a.score} (${a.probability}%)`)
                    .join(' · ')}
                </p>
              )}
              {match.analysis.exactScoreFullTime.historicalBasis && (
                <p className="text-[11px] text-slate-400 leading-snug">
                  {match.analysis.exactScoreFullTime.historicalBasis}
                </p>
              )}
            </SegaSuccessBox>
          </div>

          {/* Statut en direct des pronostics principaux */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SegaSuccessBox
              isValidated={primaryEval === 'WON'}
              className={`p-3 rounded-xl border space-y-1 ${
                primaryEval === 'WON'
                  ? 'bg-emerald-950/50 border-emerald-400/75 ring-1 ring-emerald-500/25'
                  : 'bg-[#081736] border-sky-800/60'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Pronostic Principal</span>
                {renderOutcomeChip(primaryEval)}
              </div>
              <p className="text-sm font-black text-white">{match.analysis.primaryPick.selection}</p>
            </SegaSuccessBox>
            <SegaSuccessBox
              isValidated={secondaryEval === 'WON'}
              className={`p-3 rounded-xl border space-y-1 ${
                secondaryEval === 'WON'
                  ? 'bg-emerald-950/50 border-emerald-400/75 ring-1 ring-emerald-500/25'
                  : 'bg-[#081736] border-sky-800/60'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Option Secondaire</span>
                {renderOutcomeChip(secondaryEval)}
              </div>
              <p className="text-sm font-black text-white">{match.analysis.secondaryPick.selection}</p>
            </SegaSuccessBox>
          </div>
            </>
          )}

          {/* Statistiques en direct du flux officiel si fournies */}
          {match.liveStats && match.liveStats.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-[#081736] border border-sky-800/60 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                <Activity className="w-4 h-4 text-amber-300" />
                <span>Statistiques du match en direct</span>
              </div>
              <div className="space-y-1.5 text-xs font-mono tabular-nums">
                {match.liveStats.map((st, idx) => (
                  <div key={idx} className="grid grid-cols-[48px_1fr_48px] items-center text-center">
                    <span className="font-bold text-white">{st.t1}</span>
                    <span className="font-sans text-slate-400 text-[11px]">{st.label}</span>
                    <span className="font-bold text-white">{st.t2}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Fil d'événements en direct */}
          <div className="p-3.5 rounded-2xl bg-[#081736] border border-sky-800/60 space-y-2">
            <p className="text-xs font-bold text-slate-200">Fil du match en direct</p>
            <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
              {timeline.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-2 py-1 border-b border-sky-800/50 last:border-0"
                >
                  <span
                    className={
                      ev.kind === 'goal'
                        ? 'font-bold text-sky-300'
                        : ev.kind === 'period'
                        ? 'font-semibold text-amber-300'
                        : 'text-slate-300'
                    }
                  >
                    {ev.text}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                    {ev.clock}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
