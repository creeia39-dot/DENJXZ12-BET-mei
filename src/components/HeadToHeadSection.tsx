import React, { useMemo, useState } from 'react';
import { Swords, Trophy, Calendar, Goal, Sparkles, Flame, RefreshCw } from 'lucide-react';
import { HeadToHeadMatch } from '../types';

interface HeadToHeadSectionProps {
  team1: string;
  team2: string;
  team1Logo?: string;
  team2Logo?: string;
  matches: HeadToHeadMatch[];
  isLoading?: boolean;
  isRealData?: boolean;
  onRefresh?: () => void;
}

type H2HFilterMode = 'all' | 'last3' | 'home' | 'away';

function normalizeTeamKey(name: string): string {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(fc|cf|afc|sc|ac|as|ss|ssc|cd|ud|rc|rcd|ec|cr|fk|sk|sv)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function teamsMatch(a: string, b: string): boolean {
  const na = normalizeTeamKey(a);
  const nb = normalizeTeamKey(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

function formatH2HDate(rawDate: string): string {
  const str = String(rawDate || '').trim();
  if (!str) return '—';
  // YYYY-MM-DD -> DD/MM/YYYY
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  return str;
}

interface ResolvedH2HRecord {
  raw: HeadToHeadMatch;
  outcomeForT1: 'T1' | 'T2' | 'DRAW';
  t1Goals: number;
  t2Goals: number;
  totalGoals: number;
  isT1Home: boolean;
  isBtts: boolean;
  isOver25: boolean;
  winnerLabel: string;
}

export const HeadToHeadSection: React.FC<HeadToHeadSectionProps> = ({
  team1,
  team2,
  team1Logo,
  team2Logo,
  matches,
  isLoading = false,
  isRealData = false,
  onRefresh,
}) => {
  const [filterMode, setFilterMode] = useState<H2HFilterMode>('all');

  const resolvedAll = useMemo<ResolvedH2HRecord[]>(() => {
    return (matches || []).map((h) => {
      const exactT1Home =
        normalizeTeamKey(h.homeTeam) === normalizeTeamKey(team1) &&
        normalizeTeamKey(h.awayTeam) === normalizeTeamKey(team2);
      const exactT2Home =
        normalizeTeamKey(h.homeTeam) === normalizeTeamKey(team2) &&
        normalizeTeamKey(h.awayTeam) === normalizeTeamKey(team1);
      const homeIsT1 = exactT1Home || (!exactT2Home && (teamsMatch(h.homeTeam, team1) || teamsMatch(h.awayTeam, team2)));
      const homeIsT2 = exactT2Home || (!exactT1Home && (teamsMatch(h.homeTeam, team2) || teamsMatch(h.awayTeam, team1)));
      const isT1Home = exactT1Home ? true : exactT2Home ? false : homeIsT1 ? true : homeIsT2 ? false : h.homeTeam === team1;

      const t1Goals = isT1Home ? Number(h.homeScore) : Number(h.awayScore);
      const t2Goals = isT1Home ? Number(h.awayScore) : Number(h.homeScore);

      let outcomeForT1: 'T1' | 'T2' | 'DRAW' = 'DRAW';
      if (t1Goals > t2Goals) {
        outcomeForT1 = 'T1';
      } else if (t2Goals > t1Goals) {
        outcomeForT1 = 'T2';
      } else if (h.winner === 'T1' || h.winner === 'T2') {
        outcomeForT1 = h.winner;
      }

      const winnerLabel =
        outcomeForT1 === 'DRAW'
          ? 'Match nul'
          : outcomeForT1 === 'T1'
          ? team1
          : team2;

      const totalGoals = Number(h.homeScore) + Number(h.awayScore);
      return {
        raw: h,
        outcomeForT1,
        t1Goals: Number.isFinite(t1Goals) ? t1Goals : 0,
        t2Goals: Number.isFinite(t2Goals) ? t2Goals : 0,
        totalGoals: Number.isFinite(totalGoals) ? totalGoals : 0,
        isT1Home,
        isBtts: Number(h.homeScore) > 0 && Number(h.awayScore) > 0,
        isOver25: totalGoals >= 3,
        winnerLabel,
      };
    });
  }, [matches, team1, team2]);

  const homeDuelsCount = useMemo(
    () => resolvedAll.filter((r) => r.isT1Home).length,
    [resolvedAll]
  );
  const awayDuelsCount = useMemo(
    () => resolvedAll.filter((r) => !r.isT1Home).length,
    [resolvedAll]
  );

  const visibleRecords = useMemo(() => {
    if (filterMode === 'last3') return resolvedAll.slice(0, 3);
    if (filterMode === 'home') return resolvedAll.filter((r) => r.isT1Home);
    if (filterMode === 'away') return resolvedAll.filter((r) => !r.isT1Home);
    return resolvedAll;
  }, [resolvedAll, filterMode]);

  const summary = useMemo(() => {
    const total = visibleRecords.length;
    if (total === 0) {
      return {
        total: 0,
        t1Wins: 0,
        draws: 0,
        t2Wins: 0,
        t1Pct: 0,
        drawPct: 0,
        t2Pct: 0,
        t1Goals: 0,
        t2Goals: 0,
        avgGoals: '0.0',
        bttsCount: 0,
        bttsPct: 0,
        over25Count: 0,
        over25Pct: 0,
      };
    }

    const t1Wins = visibleRecords.filter((r) => r.outcomeForT1 === 'T1').length;
    const draws = visibleRecords.filter((r) => r.outcomeForT1 === 'DRAW').length;
    const t2Wins = visibleRecords.filter((r) => r.outcomeForT1 === 'T2').length;

    const t1Pct = Math.round((t1Wins / total) * 100);
    const drawPct = Math.round((draws / total) * 100);
    const t2Pct = Math.max(0, 100 - t1Pct - drawPct);

    const t1Goals = visibleRecords.reduce((acc, r) => acc + r.t1Goals, 0);
    const t2Goals = visibleRecords.reduce((acc, r) => acc + r.t2Goals, 0);
    const totalGoals = t1Goals + t2Goals;
    const avgGoals = (totalGoals / total).toFixed(1);

    const bttsCount = visibleRecords.filter((r) => r.isBtts).length;
    const over25Count = visibleRecords.filter((r) => r.isOver25).length;

    return {
      total,
      t1Wins,
      draws,
      t2Wins,
      t1Pct,
      drawPct,
      t2Pct,
      t1Goals,
      t2Goals,
      avgGoals,
      bttsCount,
      bttsPct: Math.round((bttsCount / total) * 100),
      over25Count,
      over25Pct: Math.round((over25Count / total) * 100),
    };
  }, [visibleRecords]);

  const showFilterBar = resolvedAll.length > 0 && (resolvedAll.length > 3 || (homeDuelsCount > 0 && awayDuelsCount > 0));

  return (
    <section
      aria-label="Historique des confrontations directes"
      className="bg-slate-50/90 dark:bg-[#081736] rounded-2xl p-3.5 sm:p-4 mb-4 border border-sky-200/80 dark:border-blue-800/60 space-y-3.5"
    >
      {/* En-tête de la section */}
      <div className="flex items-start sm:items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-xs font-black text-slate-800 dark:text-white flex items-center gap-1.5 uppercase tracking-wide">
            <Swords className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="truncate">Confrontations directes (H2H)</span>
          </h4>
          <p className="text-[10px] text-slate-500 dark:text-sky-200/70 font-medium mt-0.5">
            {resolvedAll.length > 0
              ? `${resolvedAll.length} duel${resolvedAll.length > 1 ? 's' : ''} analysé${resolvedAll.length > 1 ? 's' : ''}`
              : 'Historique récent entre les deux équipes'}
            {isRealData && resolvedAll.length > 0 ? ' · Résultats officiels' : ''}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isRealData && resolvedAll.length > 0 && (
            <span className="text-[9px] font-black uppercase tracking-wide px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              Vérifié
            </span>
          )}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              aria-label="Actualiser l'historique des confrontations"
              className="p-1.5 rounded-lg bg-white dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 text-slate-500 dark:text-sky-200 hover:text-sky-600 dark:hover:text-amber-300 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {/* Filtres compacts (Tout / 3 derniers / Dom. / Ext.) */}
      {showFilterBar && (
        <div
          role="tablist"
          aria-label="Filtrer les confrontations directes"
          className="grid grid-cols-4 gap-1 p-1 bg-slate-200/70 dark:bg-[#040E24] rounded-xl text-[10px] font-bold"
        >
          {(
            [
              { id: 'all', label: `Tout (${resolvedAll.length})` },
              { id: 'last3', label: '3 derniers' },
              { id: 'home', label: `Dom. (${homeDuelsCount})` },
              { id: 'away', label: `Ext. (${awayDuelsCount})` },
            ] as Array<{ id: H2HFilterMode; label: string }>
          ).map((item) => {
            const disabled =
              (item.id === 'home' && homeDuelsCount === 0) ||
              (item.id === 'away' && awayDuelsCount === 0);
            const active = filterMode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={disabled}
                onClick={() => setFilterMode(item.id)}
                className={`py-1.5 px-1 rounded-lg text-center transition truncate ${
                  active
                    ? 'bg-white dark:bg-[#0B204A] text-[#0284C7] dark:text-amber-300 shadow-2xs'
                    : disabled
                    ? 'text-slate-400/50 dark:text-slate-600 cursor-not-allowed'
                    : 'text-slate-600 dark:text-sky-200/75 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Chargement discret */}
      {isLoading && resolvedAll.length === 0 ? (
        <div className="space-y-2 py-2">
          <div className="h-14 rounded-xl bg-slate-200/70 dark:bg-[#061329] animate-pulse" />
          <div className="h-16 rounded-xl bg-slate-200/70 dark:bg-[#061329] animate-pulse" />
          <div className="h-16 rounded-xl bg-slate-200/70 dark:bg-[#061329] animate-pulse" />
        </div>
      ) : resolvedAll.length === 0 ? (
        <div className="p-4 rounded-xl bg-white dark:bg-[#061329] border border-dashed border-sky-200 dark:border-blue-800/70 text-center space-y-1">
          <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
            Aucune confrontation directe récente disponible
          </p>
          <p className="text-[11px] text-slate-500 dark:text-sky-200/70">
            Les duels précédents entre {team1} et {team2} s&apos;afficheront dès qu&apos;ils sont disponibles.
          </p>
        </div>
      ) : (
        <>
          {/* Bilan synthétique V / N / D + barre proportionnelle */}
          <div className="p-3 bg-white dark:bg-[#061329] rounded-xl border border-sky-200/70 dark:border-blue-800/60 space-y-2.5">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center justify-center gap-1">
                  {team1Logo && (
                    <img src={team1Logo} alt="" className="w-4 h-4 object-contain shrink-0" />
                  )}
                  <span className="text-[10px] font-bold text-slate-500 dark:text-sky-200/80 truncate">
                    {team1}
                  </span>
                </div>
                <div className="text-lg font-black text-[#0284C7] dark:text-sky-300 font-mono leading-tight tabular-nums">
                  {summary.t1Wins}
                </div>
                <div className="text-[10px] font-semibold text-slate-400 tabular-nums">
                  {summary.t1Pct}% victoire{summary.t1Wins > 1 ? 's' : ''}
                </div>
              </div>

              <div className="space-y-0.5 border-x border-slate-100 dark:border-blue-900/50 px-1">
                <span className="text-[10px] font-bold text-slate-500 dark:text-sky-200/80 block">
                  Nuls
                </span>
                <div className="text-lg font-black text-amber-500 font-mono leading-tight tabular-nums">
                  {summary.draws}
                </div>
                <div className="text-[10px] font-semibold text-slate-400 tabular-nums">
                  {summary.drawPct}%
                </div>
              </div>

              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center justify-center gap-1">
                  {team2Logo && (
                    <img src={team2Logo} alt="" className="w-4 h-4 object-contain shrink-0" />
                  )}
                  <span className="text-[10px] font-bold text-slate-500 dark:text-sky-200/80 truncate">
                    {team2}
                  </span>
                </div>
                <div className="text-lg font-black text-indigo-600 dark:text-indigo-300 font-mono leading-tight tabular-nums">
                  {summary.t2Wins}
                </div>
                <div className="text-[10px] font-semibold text-slate-400 tabular-nums">
                  {summary.t2Pct}% victoire{summary.t2Wins > 1 ? 's' : ''}
                </div>
              </div>
            </div>

            {/* Barre de répartition */}
            <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-[#020817] overflow-hidden flex shadow-inner">
              {summary.t1Pct > 0 && (
                <div
                  style={{ width: `${summary.t1Pct}%` }}
                  className="h-full bg-[#0EA5E9] transition-all duration-500"
                  title={`${team1} : ${summary.t1Wins}V (${summary.t1Pct}%)`}
                />
              )}
              {summary.drawPct > 0 && (
                <div
                  style={{ width: `${summary.drawPct}%` }}
                  className="h-full bg-amber-400 transition-all duration-500"
                  title={`Nuls : ${summary.draws} (${summary.drawPct}%)`}
                />
              )}
              {summary.t2Pct > 0 && (
                <div
                  style={{ width: `${summary.t2Pct}%` }}
                  className="h-full bg-indigo-500 transition-all duration-500"
                  title={`${team2} : ${summary.t2Wins}V (${summary.t2Pct}%)`}
                />
              )}
            </div>

            {/* 4 indicateurs statistiques clés */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1.5 border-t border-slate-100 dark:border-blue-900/50 text-center">
              <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#081736]">
                <span className="text-[9px] font-bold uppercase text-slate-400 flex items-center justify-center gap-1">
                  <Goal className="w-3 h-3 text-sky-500" />
                  Buts
                </span>
                <span className="font-mono font-black text-xs text-slate-900 dark:text-white tabular-nums">
                  {summary.t1Goals} - {summary.t2Goals}
                </span>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#081736]">
                <span className="text-[9px] font-bold uppercase text-slate-400 flex items-center justify-center gap-1">
                  <Flame className="w-3 h-3 text-amber-500" />
                  Moy./match
                </span>
                <span className="font-mono font-black text-xs text-slate-900 dark:text-amber-300 tabular-nums">
                  {summary.avgGoals}
                </span>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#081736]">
                <span className="text-[9px] font-bold uppercase text-slate-400 flex items-center justify-center gap-1">
                  <Sparkles className="w-3 h-3 text-sky-500" />
                  BTTS (Oui)
                </span>
                <span className="font-mono font-black text-xs text-slate-900 dark:text-sky-300 tabular-nums">
                  {summary.bttsPct}% <span className="text-[10px] font-semibold text-slate-400">({summary.bttsCount}/{summary.total})</span>
                </span>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#081736]">
                <span className="text-[9px] font-bold uppercase text-slate-400 block">
                  +2.5 Buts
                </span>
                <span className="font-mono font-black text-xs text-slate-900 dark:text-emerald-300 tabular-nums">
                  {summary.over25Pct}% <span className="text-[10px] font-semibold text-slate-400">({summary.over25Count}/{summary.total})</span>
                </span>
              </div>
            </div>
          </div>

          {/* Liste chronologique des confrontations */}
          <div className="space-y-2">
            {visibleRecords.map((item, idx) => {
              const h = item.raw;
              const isT1Win = item.outcomeForT1 === 'T1';
              const isT2Win = item.outcomeForT1 === 'T2';
              const homeWon = Number(h.homeScore) > Number(h.awayScore);
              const awayWon = Number(h.awayScore) > Number(h.homeScore);

              return (
                <div
                  key={`${h.date}-${h.homeTeam}-${h.awayTeam}-${idx}`}
                  className="p-3 bg-white dark:bg-[#061329] rounded-xl border border-sky-200/70 dark:border-blue-800/60 shadow-2xs space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400 font-semibold border-b border-slate-100 dark:border-blue-900/50 pb-1.5">
                    <span className="flex items-center gap-1 min-w-0 truncate">
                      <Calendar className="w-3 h-3 shrink-0" />
                      <span className="tabular-nums shrink-0">{formatH2HDate(h.date)}</span>
                      <span className="text-slate-300 dark:text-slate-600">•</span>
                      <span className="truncate">{h.competition}</span>
                    </span>
                    <span className="font-mono uppercase tracking-wider shrink-0 text-[9px] text-slate-500 dark:text-sky-200/70">
                      {item.isT1Home ? 'Dom.' : 'Ext.'} #{idx + 1}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex-1 text-left min-w-0">
                      <span
                        className={`text-xs truncate block ${
                          homeWon
                            ? 'font-black text-slate-900 dark:text-white'
                            : 'font-semibold text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {h.homeTeam}
                      </span>
                    </div>

                    <div className="px-3 py-1 rounded-lg bg-sky-50 dark:bg-[#081736] font-mono text-sm sm:text-base font-black text-slate-900 dark:text-amber-300 tracking-wider shrink-0 border border-sky-200/70 dark:border-blue-800/60 tabular-nums">
                      {h.homeScore} : {h.awayScore}
                    </div>

                    <div className="flex-1 text-right min-w-0">
                      <span
                        className={`text-xs truncate block ${
                          awayWon
                            ? 'font-black text-slate-900 dark:text-white'
                            : 'font-semibold text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {h.awayTeam}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-slate-100 dark:border-blue-900/40 text-[10px]">
                    <span
                      className={`px-2 py-0.5 rounded-md font-black inline-flex items-center gap-1 border ${
                        isT1Win
                          ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/80'
                          : isT2Win
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/80'
                          : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/80'
                      }`}
                    >
                      {item.outcomeForT1 === 'DRAW' ? (
                        <span>Match nul</span>
                      ) : (
                        <>
                          <Trophy className="w-3 h-3 text-amber-500 shrink-0" />
                          <span className="truncate max-w-[160px]">{item.winnerLabel}</span>
                        </>
                      )}
                    </span>

                    <div className="flex items-center gap-1.5 text-[9px] font-bold text-slate-500 dark:text-sky-200/75 tabular-nums">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#081736]">
                        {item.totalGoals} but{item.totalGoals > 1 ? 's' : ''}
                      </span>
                      {item.isBtts && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-700 dark:text-sky-300">
                          BTTS
                        </span>
                      )}
                      {item.isOver25 && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                          +2.5
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
};
