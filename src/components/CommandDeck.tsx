import React, { useState } from 'react';
import { StatusFilter, MatchData } from '../types';
import { Calendar, Search, X, Filter, Snowflake, Trophy } from 'lucide-react';

interface CommandDeckProps {
  selectedDateStr: string;
  onSelectDate: (dateStr: string) => void;
  currentFilter: StatusFilter;
  onFilterChange: (filter: StatusFilter) => void;
  matches: MatchData[];
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedLeague: string;
  onSelectLeague: (league: string) => void;
  leagues: string[];
  onGoToLeagues?: () => void;
}

export const CommandDeck: React.FC<CommandDeckProps> = ({
  selectedDateStr,
  onSelectDate,
  currentFilter,
  onFilterChange,
  matches,
  searchQuery,
  onSearchChange,
  selectedLeague,
  onSelectLeague,
  leagues,
  onGoToLeagues,
}) => {
  const [showLeagueFilter, setShowLeagueFilter] = useState(false);

  const todayStr = (() => {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Abidjan',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
    } catch {
      return new Date().toISOString().split('T')[0];
    }
  })();
  const todayFormatted = new Date().toLocaleDateString('fr-FR', {
    timeZone: 'Africa/Abidjan',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const counts = {
    all: matches.length,
    live: matches.filter((m) => m.status === 'LIVE').length,
    upcoming: matches.filter((m) => m.status === 'UPCOMING').length,
    finished: matches.filter((m) => m.status === 'FINISHED').length,
  };

  const statusOptions: { id: StatusFilter; label: string; count: number; isLive?: boolean }[] = [
    { id: 'all', label: 'Tous', count: counts.all },
    { id: 'live', label: 'En direct', count: counts.live, isLive: true },
    { id: 'upcoming', label: 'Avant-matchs', count: counts.upcoming },
    { id: 'finished', label: 'Terminés', count: counts.finished },
  ];

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-5 pt-2 pb-1 space-y-2.5">
      {/* 1. Bandeau Aujourd'hui + accès rapide Championnats Mondiaux */}
      <div className="flex flex-wrap items-center justify-between gap-2 py-1 pr-14 sm:pr-0">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectDate(todayStr)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] border border-amber-300/45 text-white shadow-sm shrink-0 whitespace-nowrap denjxz-btn-luminous active:scale-95 transition"
          >
            <Calendar className="w-3.5 h-3.5 text-amber-200" />
            <span className="capitalize">Aujourd&apos;hui · {todayFormatted}</span>
            <Snowflake className="w-3 h-3 text-amber-200/80" />
          </button>

          {onGoToLeagues && (
            <button
              type="button"
              onClick={onGoToLeagues}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black bg-[#081736] hover:bg-[#0B204A] text-white border border-sky-400/40 shadow-sm shrink-0 whitespace-nowrap active:scale-95 transition"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-300" />
              <span>Championnats</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Control Deck Sub-Row : Status Segments + Search + League Quick Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        {/* Status Segments */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-white/90 dark:bg-[#061329] border border-sky-900/15 dark:border-blue-800/50 overflow-x-auto no-scrollbar shadow-xs">
          {statusOptions.map((opt) => {
            const isActive = currentFilter === opt.id;
            return (
              <button
                key={opt.id}
                onClick={() => onFilterChange(opt.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap active:scale-95 ${
                  isActive
                    ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-[0_0_14px_rgba(14,165,233,0.3)] font-black border border-amber-300/45 denjxz-btn-luminous'
                    : 'text-slate-600 dark:text-sky-100/70 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.isLive && (
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-500" />
                  </span>
                )}
                <span>{opt.label}</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded-md tabular-nums ${
                    isActive
                      ? 'bg-black/25 text-amber-200 font-black'
                      : 'text-slate-400 dark:text-sky-200/50'
                  }`}
                >
                  {opt.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search input + League filter trigger */}
        <div className="flex items-center gap-1.5 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-sky-300/60 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Rechercher une équipe..."
              className="w-full pl-8 pr-7 py-2 rounded-xl bg-white dark:bg-[#061329] border border-sky-900/15 dark:border-blue-800/50 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-sky-200/40 focus:outline-hidden focus:ring-2 focus:ring-amber-400/50"
            />
            {searchQuery && (
              <button
                onClick={() => onSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <button
            onClick={() => setShowLeagueFilter(!showLeagueFilter)}
            className={`p-2 rounded-xl border text-xs font-bold transition flex items-center gap-1 shrink-0 active:scale-95 whitespace-nowrap ${
              selectedLeague !== 'all' || showLeagueFilter
                ? 'bg-sky-50 dark:bg-[#0B204A] border-[#0EA5E9] dark:border-amber-400/60 text-[#0284C7] dark:text-amber-300'
                : 'bg-white dark:bg-[#061329] border-sky-900/15 dark:border-blue-800/50 text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-[#0B204A]'
            }`}
            title="Filtrer par ligue"
          >
            <Filter className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Ligues</span>
          </button>
        </div>
      </div>

      {/* 3. Collapsible League Filter Chips */}
      {showLeagueFilter && leagues.length > 0 && (
        <div className="p-2.5 rounded-2xl bg-white/95 dark:bg-[#061329]/95 border border-sky-900/15 dark:border-blue-800/60 shadow-sm space-y-1.5 animate-slide-up backdrop-blur-sm">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-sky-200/70 pb-1 border-b border-slate-100 dark:border-blue-900/60">
            <span className="font-bold">Filtrer par compétition</span>
            {selectedLeague !== 'all' && (
              <button
                onClick={() => onSelectLeague('all')}
                className="text-[#0284C7] dark:text-amber-300 font-bold hover:underline"
              >
                Réinitialiser ({selectedLeague})
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto no-scrollbar pt-1">
            <button
              onClick={() => onSelectLeague('all')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                selectedLeague === 'all'
                  ? 'bg-[#2563EB] text-white font-bold border border-amber-300/40'
                  : 'bg-slate-100 dark:bg-[#081736] text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-blue-900/60'
              }`}
            >
              Toutes les ligues
            </button>
            {leagues.map((lg) => (
              <button
                key={lg}
                onClick={() => onSelectLeague(lg)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                  selectedLeague === lg
                    ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white font-bold border border-amber-300/40'
                    : 'bg-slate-100 dark:bg-[#081736] text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-blue-900/60'
                }`}
              >
                {lg}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
