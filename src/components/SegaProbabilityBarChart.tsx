import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LabelList,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { SegaMatch, SegaMatchAnalysis } from '../types';

interface SegaProbabilityBarChartProps {
  matches?: SegaMatch[];
  comparatorMatch?: {
    team1: string;
    team2: string;
    analysis: SegaMatchAnalysis;
  };
}

interface ChartPoint {
  name: string;
  fullLabel: string;
  miTemps: number;
  matchComplet: number;
  htDetail: string;
  ftDetail: string;
}

const shortTeam = (name: string) => (name.length > 9 ? `${name.slice(0, 8)}.` : name);

const CustomChartTooltip: React.FC<{ active?: boolean; payload?: any[] }> = ({
  active,
  payload,
}) => {
  if (!active || !payload || !payload.length) return null;
  const pt: ChartPoint = payload[0].payload;

  return (
    <div className="bg-slate-900/95 backdrop-blur-md text-white p-3 rounded-xl border border-slate-700 shadow-xl space-y-1.5 text-xs max-w-[260px]">
      <p className="font-black text-white truncate">{pt.fullLabel}</p>
      <div className="space-y-1 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-3 text-cyan-300">
          <span className="font-sans">1ère Mi-Temps :</span>
          <span className="font-bold">{pt.miTemps}%</span>
        </div>
        <p className="font-sans text-[11px] text-slate-300">{pt.htDetail}</p>
        <div className="flex items-center justify-between gap-3 text-blue-300 pt-1 border-t border-slate-800">
          <span className="font-sans">Match Complet :</span>
          <span className="font-bold">{pt.matchComplet}%</span>
        </div>
        <p className="font-sans text-[11px] text-slate-300">{pt.ftDetail}</p>
      </div>
    </div>
  );
};

export const SegaProbabilityBarChart: React.FC<SegaProbabilityBarChartProps> = ({
  matches,
  comparatorMatch,
}) => {
  const [chartMode, setChartMode] = useState<'markets' | 'exact'>('markets');

  const data = useMemo<ChartPoint[]>(() => {
    if (comparatorMatch) {
      const { team1, team2, analysis } = comparatorMatch;
      const p = analysis.probabilities;
      const bestHtSide = Math.max(p.htProb1, p.htProb2);
      const bestFtSide = Math.max(p.prob1, p.prob2);
      const bestHtTeam = p.htProb1 >= p.htProb2 ? team1 : team2;
      const bestFtTeam = p.prob1 >= p.prob2 ? team1 : team2;

      return [
        {
          name: 'Vainqueur',
          fullLabel: `${team1} vs ${team2} · Vainqueur`,
          miTemps: bestHtSide,
          matchComplet: bestFtSide,
          htDetail: `1ère MT : ${bestHtTeam} (${bestHtSide}%)`,
          ftDetail: `Match complet : ${bestFtTeam} (${bestFtSide}%)`,
        },
        {
          name: 'Match Nul',
          fullLabel: `${team1} vs ${team2} · Match Nul (X)`,
          miTemps: p.htProbX,
          matchComplet: p.probX,
          htDetail: `Nul à la pause (${p.htProbX}%)`,
          ftDetail: `Nul final (${p.probX}%)`,
        },
        {
          name: 'Buts',
          fullLabel: `${team1} vs ${team2} · Seuil de Buts`,
          miTemps: p.htOver05,
          matchComplet: p.over15,
          htDetail: `+0.5 but 1ère MT (${p.htOver05}%)`,
          ftDetail: `+1.5 buts Match (${p.over15}%)`,
        },
        {
          name: 'Score Exact',
          fullLabel: `${team1} vs ${team2} · Score Exact IA`,
          miTemps: analysis.exactScoreHalfTime.probability,
          matchComplet: analysis.exactScoreFullTime.probability,
          htDetail: `Score exact MT : ${analysis.exactScoreHalfTime.score} (@${analysis.exactScoreHalfTime.odd.toFixed(2)})`,
          ftDetail: `Score exact Final : ${analysis.exactScoreFullTime.score} (@${analysis.exactScoreFullTime.odd.toFixed(2)})`,
        },
      ];
    }

    if (!matches || matches.length === 0) return [];

    return matches.slice(0, 6).map((m) => {
      const { analysis } = m;
      const htMarket = analysis.markets.find((mk) => mk.market === 'MI_TEMPS');
      const ftCandidates = analysis.markets.filter((mk) => mk.market !== 'MI_TEMPS');
      const bestFtMarket =
        [...ftCandidates].sort((a, b) => b.probability - a.probability)[0] ||
        analysis.primaryPick;

      if (chartMode === 'exact') {
        return {
          name: `${shortTeam(m.team1)}-${shortTeam(m.team2)}`,
          fullLabel: `${m.team1} vs ${m.team2} · Scores Exacts`,
          miTemps: analysis.exactScoreHalfTime.probability,
          matchComplet: analysis.exactScoreFullTime.probability,
          htDetail: `Exact 1ère MT : ${analysis.exactScoreHalfTime.score} (@${analysis.exactScoreHalfTime.odd.toFixed(2)})`,
          ftDetail: `Exact Final : ${analysis.exactScoreFullTime.score} (@${analysis.exactScoreFullTime.odd.toFixed(2)})`,
        };
      }

      return {
        name: `${shortTeam(m.team1)}-${shortTeam(m.team2)}`,
        fullLabel: `${m.team1} vs ${m.team2} · Probabilités IA`,
        miTemps: htMarket?.probability ?? analysis.probabilities.htOver05,
        matchComplet: bestFtMarket.probability,
        htDetail: `${htMarket?.selection || '1ère MT'} (@${(htMarket?.odd ?? 1.5).toFixed(2)})`,
        ftDetail: `${bestFtMarket.selection} (@${bestFtMarket.odd.toFixed(2)})`,
      };
    });
  }, [matches, comparatorMatch, chartMode]);

  if (data.length === 0) return null;

  return (
    <section
      aria-label="Graphique comparatif des probabilités Mi-temps vs Match complet"
      className="rounded-2xl bg-white dark:bg-[#0B1528] border border-slate-200 dark:border-slate-800 p-4 space-y-3 shadow-xs"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
            <BarChart3 className="w-4 h-4 text-[#0066FF] dark:text-cyan-400 shrink-0" />
            <span>Probabilité de Réussite IA : Mi-temps vs Match complet</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {comparatorMatch
              ? `Comparaison directe ${comparatorMatch.team1} vs ${comparatorMatch.team2} par période.`
              : 'Comparaison visuelle des probabilités calculées par le moteur d’analyse DENJXZ12 BET sur chaque affiche.'}
          </p>
        </div>

        {!comparatorMatch && (
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800 self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setChartMode('markets')}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold transition ${
                chartMode === 'markets'
                  ? 'bg-[#0066FF] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Marchés (%)
            </button>
            <button
              type="button"
              onClick={() => setChartMode('exact')}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold transition ${
                chartMode === 'exact'
                  ? 'bg-[#0066FF] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Scores Exacts (%)
            </button>
          </div>
        )}
      </div>

      <div className="w-full h-[240px] sm:h-[260px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 18, right: 12, left: -16, bottom: 4 }}
            barGap={6}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.22} vertical={false} />
            <XAxis
              dataKey="name"
              tick={{ fill: '#94A3B8', fontSize: 11, fontWeight: 600 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              domain={[0, 100]}
              tickFormatter={(v) => `${v}%`}
              tick={{ fill: '#94A3B8', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<CustomChartTooltip />} cursor={{ fill: 'rgba(148,163,184,0.08)' }} />
            <Legend
              wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }}
              formatter={(value) => (
                <span className="text-slate-700 dark:text-slate-300 font-semibold">{value}</span>
              )}
            />
            <Bar
              dataKey="miTemps"
              name="1ère Mi-Temps (%)"
              fill="#06B6D4"
              radius={[6, 6, 0, 0]}
              maxBarSize={36}
            >
              <LabelList
                dataKey="miTemps"
                position="top"
                formatter={(val: unknown) => `${val}%`}
                style={{ fill: '#06B6D4', fontSize: 10, fontWeight: 700 }}
              />
            </Bar>
            <Bar
              dataKey="matchComplet"
              name="Match Complet (%)"
              fill="#0066FF"
              radius={[6, 6, 0, 0]}
              maxBarSize={36}
            >
              <LabelList
                dataKey="matchComplet"
                position="top"
                formatter={(val: unknown) => `${val}%`}
                style={{ fill: '#3B82F6', fontSize: 10, fontWeight: 700 }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
};
