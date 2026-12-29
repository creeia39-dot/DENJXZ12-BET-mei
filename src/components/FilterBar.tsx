import React from 'react';
import { StatusFilter, MatchData } from '../types';
import { Radio } from 'lucide-react';

interface FilterBarProps {
  currentFilter: StatusFilter;
  onFilterChange: (filter: StatusFilter) => void;
  matches: MatchData[];
}

export const FilterBar: React.FC<FilterBarProps> = ({
  currentFilter,
  onFilterChange,
  matches,
}) => {
  const counts = {
    all: matches.length,
    top_fiable: matches.filter((m) => (m.prediction?.confidence || 0) >= 85 || (m.prediction?.reliabilityScore || 0) >= 85).length,
    live: matches.filter((m) => m.status === 'LIVE').length,
    upcoming: matches.filter((m) => m.status === 'UPCOMING').length,
    finished: matches.filter((m) => m.status === 'FINISHED').length,
  };

  const filters: { id: StatusFilter; label: string; count: number; isLive?: boolean; isHighlight?: boolean }[] = [
    { id: 'all', label: 'Tous', count: counts.all },
    { id: 'top_fiable', label: '🛡️ Top Fiables (85%+)', count: counts.top_fiable, isHighlight: true },
    { id: 'live', label: 'En direct', count: counts.live, isLive: true },
    { id: 'upcoming', label: 'Avant-matchs', count: counts.upcoming },
    { id: 'finished', label: 'Terminés', count: counts.finished },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 my-3">
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {filters.map((f) => {
          const isActive = currentFilter === f.id;
          return (
            <button
              key={f.id}
              onClick={() => onFilterChange(f.id)}
              className={`dz-filter-btn border ${
                isActive
                  ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white border-amber-300/50 shadow-sm shadow-sky-900/20'
                  : f.isHighlight
                  ? 'bg-sky-500/10 dark:bg-[#081736] text-[#0284C7] dark:text-amber-300 border-sky-500/35 dark:border-amber-400/35 hover:bg-sky-500/20'
                  : 'bg-white/95 dark:bg-[#061329] text-slate-600 dark:text-sky-100/80 border-slate-200/80 dark:border-blue-800/60 hover:border-amber-400/50'
              }`}
            >
              {f.isLive && (
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-500"></span>
                </span>
              )}
              <span>{f.label}</span>
              <span
                className={`dz-meta px-1.5 py-0.5 rounded-full ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 dark:bg-[#0B204A] text-slate-500 dark:text-sky-300'
                }`}
              >
                {f.count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
