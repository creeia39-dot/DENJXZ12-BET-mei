import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Gift,
  ShieldCheck,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Calendar,
  TrendingUp,
  Users,
  Activity,
  HeartPulse,
  Search,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface WelcomeBonusPrediction {
  matchId: string;
  team1: string;
  team2: string;
  team1Logo?: string;
  team2Logo?: string;
  league: string;
  startDate?: string;
  startTime?: string;
  pickLabel: string;
  marketType: '1X2' | 'DOUBLE_CHANCE';
  realOdd: number;
  oddSource: string;
  estimatedProbability: number;
  reliabilityScore: number;
  exactScoreHint: {
    ft: string;
    mt: string;
    probPercent: number;
  };
  analysis: {
    recentForm: string;
    headToHead: string;
    homeAwayPerformance: string;
    absences: string;
  };
  dataSources: string[];
  selectedAt: string;
  selectionMode?: 'AUTO_SAFE' | 'USER_SELECTED';
  disclaimer: string;
}

interface WelcomeBonusSelectableMatch {
  id: string;
  team1: string;
  team2: string;
  team1Logo?: string;
  team2Logo?: string;
  league: string;
  startDate?: string;
  startTime?: string;
  status: string;
  odds: {
    v1: number;
    vx: number;
    v2: number;
    dc1x?: number;
    dcx2?: number;
    dc12?: number;
  };
}

interface WelcomeBonusStatus {
  eligible: boolean;
  claimed: boolean;
  grantedAt: string | null;
  claimedAt: string | null;
  minOdd: number;
  maxOdd: number;
  prediction: WelcomeBonusPrediction | null;
  disclaimer: string;
}

const DEFAULT_DISCLAIMER =
  "Estimation statistique indicative basée sur les données réellement disponibles. Aucun pronostic sportif ne garantit un gain et aucun résultat n'est certain.";

export const WelcomeBonusCard: React.FC = () => {
  const { user, authFetch } = useAuth();
  const [status, setStatus] = useState<WelcomeBonusStatus | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isLoadingMatches, setIsLoadingMatches] = useState<boolean>(false);
  const [matches, setMatches] = useState<WelcomeBonusSelectableMatch[]>([]);
  const [matchesError, setMatchesError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedMatchId, setSelectedMatchId] = useState<string>('');
  const [isClaiming, setIsClaiming] = useState<boolean>(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    if (!user?.id) {
      setStatus(null);
      return;
    }
    setIsLoading(true);
    try {
      const res = await authFetch('/api/welcome-bonus', { method: 'GET' });
      if (!res.ok) {
        setStatus(null);
        return;
      }
      const data = await res.json();
      if (data?.success) {
        setStatus({
          eligible: Boolean(data.eligible),
          claimed: Boolean(data.claimed),
          grantedAt: data.grantedAt || null,
          claimedAt: data.claimedAt || null,
          minOdd: Number(data.minOdd) || 1.2,
          maxOdd: Number(data.maxOdd) || 1.42,
          prediction: data.prediction || null,
          disclaimer: data.disclaimer || DEFAULT_DISCLAIMER,
        });
      }
    } catch {
      // ignore silently
    } finally {
      setIsLoading(false);
    }
  }, [user?.id, authFetch]);

  const loadSelectableMatches = useCallback(async () => {
    if (!user?.id) return;
    setIsLoadingMatches(true);
    setMatchesError(null);
    try {
      const res = await authFetch('/api/welcome-bonus/matches', { method: 'GET' });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setMatchesError(data?.error || 'Impossible de charger la liste des matchs.');
        setMatches([]);
        return;
      }
      const list = Array.isArray(data.matches) ? data.matches : [];
      setMatches(list);
      if (list.length === 0) {
        setMatchesError('Aucun match réel disponible pour analyse pour le moment.');
      }
    } catch {
      setMatchesError('Erreur réseau lors du chargement des matchs.');
      setMatches([]);
    } finally {
      setIsLoadingMatches(false);
    }
  }, [user?.id, authFetch]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (status?.eligible && !status.claimed) {
      void loadSelectableMatches();
    }
  }, [status?.eligible, status?.claimed, loadSelectableMatches]);

  const filteredMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const source = !q
      ? matches
      : matches.filter(
          (m) =>
            m.team1.toLowerCase().includes(q) ||
            m.team2.toLowerCase().includes(q) ||
            m.league.toLowerCase().includes(q)
        );
    return source.slice(0, 60);
  }, [matches, searchQuery]);

  const selectedMatch = useMemo(
    () => matches.find((m) => m.id === selectedMatchId) || null,
    [matches, selectedMatchId]
  );

  const handleClaimBonus = async () => {
    if (!selectedMatchId) {
      setFeedbackMsg('Veuillez choisir un match dans la liste avant de lancer votre analyse gratuite.');
      return;
    }
    setIsClaiming(true);
    setFeedbackMsg(null);
    try {
      const res = await authFetch('/api/welcome-bonus/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ matchId: selectedMatchId }),
      });
      const data = await res.json();

      if (data?.success && data.available && data.prediction) {
        setStatus((prev) => ({
          eligible: true,
          claimed: true,
          grantedAt: prev?.grantedAt || new Date().toISOString(),
          claimedAt: data.claimedAt || new Date().toISOString(),
          minOdd: 1.2,
          maxOdd: 1.42,
          prediction: data.prediction,
          disclaimer: data.disclaimer || DEFAULT_DISCLAIMER,
        }));
      } else {
        setFeedbackMsg(
          data?.message || data?.error || "Impossible d'analyser ce match pour le moment."
        );
      }
    } catch {
      setFeedbackMsg("Erreur réseau lors de l'analyse. Votre bonus reste intact.");
    } finally {
      setIsClaiming(false);
    }
  };

  if (!user || isLoading || !status || !status.eligible) {
    return null;
  }

  const pred = status.prediction;
  const isOddValidForAuto =
    pred &&
    pred.selectionMode !== 'USER_SELECTED'
      ? typeof pred.realOdd === 'number' && pred.realOdd >= 1.2 && pred.realOdd <= 1.42 && pred.realOdd < 2.0
      : true;

  return (
    <div className="rounded-3xl bg-gradient-to-br from-[#040E24] via-[#0B204A] to-[#020817] border border-amber-400/50 text-white p-4 sm:p-5 shadow-lg space-y-4">
      {/* En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-amber-400/20 border border-amber-300/50 flex items-center justify-center shrink-0">
            <Gift className="w-5 h-5 text-amber-300" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-black text-white leading-tight">
              Bonus d&apos;inscription · 1 Analyse Gratuite
            </h3>
            <p className="text-[11px] text-sky-200/85 font-medium">
              Choisissez vous-même le match à analyser · Offre unique non renouvelable
            </p>
          </div>
        </div>

        <span
          className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wide shrink-0 ${
            status.claimed
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
              : 'bg-amber-400 text-slate-950'
          }`}
        >
          {status.claimed ? 'Utilisé (1/1)' : '1 analyse gratuite'}
        </span>
      </div>

      {/* État 1 : Analyse déjà réclamée et enregistrée */}
      {status.claimed && pred && isOddValidForAuto ? (
        <div className="space-y-3.5">
          <div className="rounded-2xl bg-black/30 border border-sky-400/30 p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-sky-200/85">
              <span className="font-bold truncate">{pred.league}</span>
              {(pred.startDate || pred.startTime) && (
                <span className="flex items-center gap-1 font-mono text-[10px] shrink-0">
                  <Calendar className="w-3 h-3 text-amber-300" />
                  <span>
                    {pred.startDate || ''} {pred.startTime || ''}
                  </span>
                </span>
              )}
            </div>

            <div className="text-sm sm:text-base font-black text-white">
              {pred.team1} <span className="text-amber-300 mx-1">vs</span> {pred.team2}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
              <div className="space-y-0.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  {pred.selectionMode === 'USER_SELECTED'
                    ? 'Analyse Gratuite (Match choisi par vous)'
                    : 'Sélection Statistique Gratuite'}
                </div>
                <div className="text-base sm:text-lg font-black text-amber-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{pred.pickLabel}</span>
                </div>
                <div className="text-[11px] text-sky-100/80">
                  Probabilité estimée : <strong>{pred.estimatedProbability}%</strong> · Score indicatif :{' '}
                  <strong className="font-mono">
                    MT {pred.exactScoreHint.mt} / FT {pred.exactScoreHint.ft}
                  </strong>
                </div>
              </div>

              <div className="px-4 py-2 rounded-2xl bg-amber-400/15 border border-amber-300/50 text-center shrink-0">
                <div className="text-[9px] uppercase font-black text-amber-200">Cote réelle</div>
                <div className="text-2xl font-mono font-black text-amber-300 tabular-nums">
                  {Number(pred.realOdd).toFixed(2)}
                </div>
                <div className="text-[9px] text-sky-200/80 truncate max-w-[110px]">
                  {pred.oddSource}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
            <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 space-y-1">
              <div className="font-black text-sky-300 flex items-center gap-1.5 uppercase text-[10px]">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Forme récente</span>
              </div>
              <p className="text-slate-200 leading-snug">{pred.analysis.recentForm}</p>
            </div>

            <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 space-y-1">
              <div className="font-black text-sky-300 flex items-center gap-1.5 uppercase text-[10px]">
                <Users className="w-3.5 h-3.5" />
                <span>Confrontations (H2H)</span>
              </div>
              <p className="text-slate-200 leading-snug">{pred.analysis.headToHead}</p>
            </div>

            <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 space-y-1">
              <div className="font-black text-sky-300 flex items-center gap-1.5 uppercase text-[10px]">
                <Activity className="w-3.5 h-3.5" />
                <span>Domicile / Extérieur</span>
              </div>
              <p className="text-slate-200 leading-snug">{pred.analysis.homeAwayPerformance}</p>
            </div>

            <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 space-y-1">
              <div className="font-black text-sky-300 flex items-center gap-1.5 uppercase text-[10px]">
                <HeartPulse className="w-3.5 h-3.5" />
                <span>Absences &amp; Blessures</span>
              </div>
              <p className="text-slate-200 leading-snug">{pred.analysis.absences}</p>
            </div>
          </div>

          <p className="text-[10px] text-sky-200/75 leading-relaxed flex items-start gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
            <span>
              {pred.disclaimer} Ce bonus de bienvenue est unique et ne peut pas être renouvelé sur plusieurs sessions.
            </span>
          </p>
        </div>
      ) : (
        /* État 2 : Sélection manuelle du match par l'utilisateur */
        <div className="space-y-3">
          {feedbackMsg && (
            <div className="rounded-2xl p-3 flex items-start gap-2.5 text-xs border bg-rose-500/15 border-rose-400/45 text-rose-100">
              <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
              <p className="font-semibold">{feedbackMsg}</p>
            </div>
          )}

          <p className="text-xs text-sky-100/90 leading-relaxed">
            Sélectionnez <strong>le match de votre choix</strong> parmi les rencontres réelles disponibles pour obtenir votre <strong>unique analyse gratuite d&apos;inscription</strong> (forme récente, confrontations, domicile/extérieur, absences et score indicatif).
          </p>

          {/* Barre de recherche + actualiser */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-sky-300/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher une équipe ou un championnat..."
                className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-black/35 border border-white/15 focus:border-amber-400 focus:outline-none text-xs sm:text-sm text-white placeholder:text-sky-200/50"
              />
            </div>
            <button
              type="button"
              onClick={loadSelectableMatches}
              disabled={isLoadingMatches}
              aria-label="Actualiser la liste des matchs"
              className="min-w-[42px] min-h-[42px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 flex items-center justify-center text-sky-200 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isLoadingMatches ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Liste des matchs réels */}
          <div className="max-h-60 overflow-y-auto rounded-2xl bg-black/30 border border-white/10 divide-y divide-white/10">
            {isLoadingMatches ? (
              <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-sky-200/80">
                <Loader2 className="w-5 h-5 animate-spin text-amber-300" />
                <span>Chargement des matchs réels disponibles...</span>
              </div>
            ) : matchesError ? (
              <div className="p-4 text-center text-xs text-amber-200">{matchesError}</div>
            ) : filteredMatches.length === 0 ? (
              <div className="p-4 text-center text-xs text-sky-200/75">
                Aucun match ne correspond à « {searchQuery} ».
              </div>
            ) : (
              filteredMatches.map((m) => {
                const isSelected = m.id === selectedMatchId;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setSelectedMatchId(m.id);
                      setFeedbackMsg(null);
                    }}
                    className={`w-full text-left px-3 py-2.5 flex items-center justify-between gap-3 transition ${
                      isSelected
                        ? 'bg-amber-400/20 border-l-4 border-amber-400'
                        : 'hover:bg-white/5 border-l-4 border-transparent'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] text-sky-300/85 font-semibold truncate">
                        {m.league}
                        {m.startTime ? ` · ${m.startTime}` : ''}
                        {m.status === 'LIVE' ? ' · EN DIRECT' : ''}
                      </div>
                      <div className="text-xs sm:text-sm font-bold text-white truncate">
                        {m.team1} <span className="text-amber-300 font-semibold">vs</span> {m.team2}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] font-mono shrink-0">
                      <span className="px-1.5 py-0.5 rounded bg-white/10 text-sky-100">
                        1:{m.odds.v1.toFixed(2)}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-white/10 text-sky-100">
                        X:{m.odds.vx.toFixed(2)}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-white/10 text-sky-100">
                        2:{m.odds.v2.toFixed(2)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Match sélectionné + CTA */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
            <div className="text-[11px] text-sky-200/90 min-w-0 truncate">
              {selectedMatch ? (
                <>
                  Match sélectionné :{' '}
                  <strong className="text-amber-300">
                    {selectedMatch.team1} vs {selectedMatch.team2}
                  </strong>
                </>
              ) : (
                'Touchez un match ci-dessus pour activer votre analyse gratuite.'
              )}
            </div>

            <button
              type="button"
              disabled={isClaiming || !selectedMatchId}
              onClick={handleClaimBonus}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md transition active:scale-95 disabled:opacity-50 shrink-0"
            >
              {isClaiming ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Analyse en cours...</span>
                </>
              ) : (
                <>
                  <Gift className="w-4 h-4" />
                  <span>Analyser mon match choisi (1/1 gratuit)</span>
                </>
              )}
            </button>
          </div>

          <p className="text-[10px] text-sky-200/75 leading-relaxed flex items-start gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
            <span>{status.disclaimer}</span>
          </p>
        </div>
      )}
    </div>
  );
};
