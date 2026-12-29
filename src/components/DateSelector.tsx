import React from 'react';
import { Calendar, Sparkles } from 'lucide-react';

interface DateOption {
  label: string;
  dateStr: string; // YYYY-MM-DD
  isToday?: boolean;
}

interface DateSelectorProps {
  selectedDateStr: string;
  onSelectDate: (dateStr: string) => void;
}

export const DateSelector: React.FC<DateSelectorProps> = ({
  selectedDateStr,
  onSelectDate,
}) => {
  // Generate date range relative to today
  const generateDates = (): DateOption[] => {
    const dates: DateOption[] = [];
    const today = new Date();
    
    // 2 days ago to 4 days ahead
    for (let i = -2; i <= 4; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      const dateStr = d.toISOString().split('T')[0];
      
      let label = d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
      label = label.charAt(0).toUpperCase() + label.slice(1);

      if (i === 0) {
        label = "Aujourd'hui";
      } else if (i === 1) {
        label = "Demain";
      } else if (i === -1) {
        label = "Hier";
      }

      dates.push({
        label,
        dateStr,
        isToday: i === 0,
      });
    }
    return dates;
  };

  const dates = generateDates();

  const isTodayAndTomorrowSelected = selectedDateStr === 'TODAY_AND_TOMORROW';

  return (
    <div className="w-full bg-white/95 dark:bg-[#061329] border-b border-slate-200/80 dark:border-blue-800/60 py-2.5 px-4 overflow-x-auto no-scrollbar">
      <div className="max-w-4xl mx-auto flex items-center gap-2 min-w-max">
        {/* Bouton IA : Aujourd'hui et Demain */}
        <button
          onClick={() => onSelectDate('TODAY_AND_TOMORROW')}
          className={`dz-filter-btn border ${
            isTodayAndTomorrowSelected
              ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white border-amber-300/50 shadow-sm shadow-sky-900/20'
              : 'bg-sky-50 dark:bg-[#081736] text-[#0284C7] dark:text-sky-300 border-sky-300 dark:border-blue-700/70 hover:bg-sky-100 dark:hover:bg-[#0B204A]'
          }`}
          title="L'IA filtre les matchs qui se jouent aujourd'hui et demain"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span>Aujourd'hui & Demain</span>
        </button>

        <div className="h-4 w-px bg-slate-200 dark:bg-blue-800/60 mx-1"></div>

        <div className="pr-1 text-[#0284C7] dark:text-amber-300">
          <Calendar className="w-4 h-4" />
        </div>
        {dates.map((item) => {
          const isSelected = selectedDateStr === item.dateStr;
          return (
            <button
              key={item.dateStr}
              onClick={() => onSelectDate(item.dateStr)}
              className={`dz-filter-btn border ${
                isSelected
                  ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-sm shadow-sky-900/20 border-amber-300/40'
                  : 'bg-slate-100 dark:bg-[#081736] text-slate-600 dark:text-sky-100/80 border-transparent dark:border-blue-800/40 hover:bg-slate-200 dark:hover:bg-[#0B204A]'
              }`}
            >
              {item.isToday && !isSelected && (
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#0EA5E9] dark:bg-amber-400 mr-1.5"></span>
              )}
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
