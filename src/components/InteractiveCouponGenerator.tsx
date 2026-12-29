import React, { useState, useMemo } from 'react';
import { MatchData, FifaMatch, GeneratedCoupon } from '../types';
import {
  Dice5,
  Copy,
  Check,
  ShieldAlert,
  Clock,
  Search,
  Smartphone,
  Info,
  Image as ImageIcon,
  Ticket,
  Zap
} from 'lucide-react';
import { generateUniqueTicketNumber } from '../utils/oneXBetCoupons';
import { getRealBookmakerOddForMarket, hasVerifiedBookmakerOdds } from '../utils/oddsVerifier';
import {
  shareOrDownloadCouponImage,
  CouponMatchStatus
} from '../utils/couponImageShare';

interface InteractiveCouponGeneratorProps {
  realMatches: MatchData[];
  fifaMatches: FifaMatch[];
}

export interface GeneratedSelection {
  id: string;
  equipes: string;
  team1: string;
  team2: string;
  searchTeam: string;
  type: 'Football Réel' | 'FIFA Virtuel';
  prono: string;
  cote: number;
  confidence: number;
  league: string;
  country?: string;
}

export const InteractiveCouponGenerator: React.FC<InteractiveCouponGeneratorProps> = ({
  realMatches,
  fifaMatches
}) => {
  const [bookmaker, setBookmaker] = useState<'1xBet' | 'Paripesa'>('1xBet');
  const [matchTypeFilter, setMatchTypeFilter] = useState<
    'Tous' | 'Football Réel uniquement' | 'FIFA Virtuel uniquement'
  >('Tous');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedSelections, setGeneratedSelections] = useState<GeneratedSelection[] | null>(
    null
  );
  const [totalOdds, setTotalOdds] = useState<number>(1.0);
  const [copied, setCopied] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [copiedSearchTeam, setCopiedSearchTeam] = useState<number | null>(null);
  const [generationTimestamp, setGenerationTimestamp] = useState<string>('');
  const [ticketNumber, setTicketNumber] = useState<string>('');
  const [isExportingPng, setIsExportingPng] = useState(false);

  const availableCandidates = useMemo(() => {
    const list: GeneratedSelection[] = [];

    for (const m of realMatches) {
      if (m.status === 'FINISHED' || m.isFinished) continue;
      if (!hasVerifiedBookmakerOdds(m.odds)) continue;

      const v1 = getRealBookmakerOddForMarket(m, 'V1');
      const v2 = getRealBookmakerOddForMarket(m, 'V2');
      const dc1x = getRealBookmakerOddForMarket(m, 'DC1X');
      const dcx2 = getRealBookmakerOddForMarket(m, 'DCX2');
      const over = getRealBookmakerOddForMarket(m, 'OVER');

      const homeFav = Boolean(v1 && v2 && v1.odd <= v2.odd);
      let realPick: { odd: number; bookmaker: string } | null = null;
      let prono = '';

      if (homeFav && dc1x) {
        realPick = dc1x;
        prono = `${m.team1} ou Nul (1X)`;
      } else if (!homeFav && dcx2) {
        realPick = dcx2;
        prono = `Nul ou ${m.team2} (X2)`;
      } else if (v1 && (!v2 || v1.odd <= v2.odd)) {
        realPick = v1;
        prono = `Victoire ${m.team1} (V1)`;
      } else if (v2) {
        realPick = v2;
        prono = `Victoire ${m.team2} (V2)`;
      } else if (over && typeof m.odds?.overTotal === 'number') {
        realPick = over;
        prono = `Total Plus de ${m.odds.overTotal} Buts`;
      }

      if (!realPick) continue;

      const conf = Number(m.prediction?.safetyConfidence ?? m.prediction?.reliabilityScore ?? m.prediction?.confidence ?? 80);

      list.push({
        id: m.id,
        equipes: `${m.team1} vs ${m.team2}`,
        team1: m.team1,
        team2: m.team2,
        searchTeam: m.team1,
        type: 'Football Réel',
        prono,
        cote: realPick.odd,
        confidence: conf,
        league: `${m.league || 'Football'} · ${realPick.bookmaker}`,
        country: m.leagueCategory,
      });
    }

    for (const f of fifaMatches) {
      if (f.status === 'FINISHED') continue;
      const odd = f.prediction?.odd || 1.75;
      const prono = f.prediction?.predictionTip || 'Total Plus de 2.5 Buts';
      const conf = Number(f.prediction?.confidence ?? 78);

      list.push({
        id: f.id,
        equipes: `${f.team1} (FIFA) vs ${f.team2} (FIFA)`,
        team1: `${f.team1} (FIFA)`,
        team2: `${f.team2} (FIFA)`,
        searchTeam: f.team1,
        type: 'FIFA Virtuel',
        prono,
        cote: Number(odd) || 1.75,
        confidence: conf,
        league: f.leagueName || 'FIFA E-Sports',
      });
    }

    return list;
  }, [realMatches, fifaMatches]);

  const handleGenerateCoupon = () => {
    setIsGenerating(true);

    window.setTimeout(() => {
      let filtered = [...availableCandidates];
      if (matchTypeFilter === 'Football Réel uniquement') {
        filtered = filtered.filter((m) => m.type === 'Football Réel');
      } else if (matchTypeFilter === 'FIFA Virtuel uniquement') {
        filtered = filtered.filter((m) => m.type === 'FIFA Virtuel');
      }

      if (filtered.length < 2) {
        filtered = availableCandidates.length > 0 ? availableCandidates : filtered;
      }

      const count = Math.min(Math.floor(Math.random() * 2) + 2, filtered.length);
      const shuffled = [...filtered].sort(() => 0.5 - Math.random());
      const selected = shuffled.slice(0, count);

      let multOdds = 1.0;
      selected.forEach((item) => {
        multOdds *= item.cote;
      });

      const nowStr = new Date().toLocaleString('fr-FR', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      const roundedOdds = Math.round(multOdds * 100) / 100;
      setGeneratedSelections(selected);
      setTotalOdds(roundedOdds);
      setGenerationTimestamp(nowStr);
      setTicketNumber(generateUniqueTicketNumber());
      setIsGenerating(false);
      setCopied(false);
    }, 220);
  };

  const handleGenerateExpressTopConfidence = () => {
    let filtered = [...availableCandidates];
    if (matchTypeFilter === 'Football Réel uniquement') {
      filtered = filtered.filter((m) => m.type === 'Football Réel');
    } else if (matchTypeFilter === 'FIFA Virtuel uniquement') {
      filtered = filtered.filter((m) => m.type === 'FIFA Virtuel');
    }
    if (filtered.length === 0) return;

    const topSelected = [...filtered]
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, Math.min(3, filtered.length));

    let multOdds = 1.0;
    topSelected.forEach((item) => {
      multOdds *= item.cote;
    });

    const nowStr = new Date().toLocaleString('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    setGeneratedSelections(topSelected);
    setTotalOdds(Math.round(multOdds * 100) / 100);
    setGenerationTimestamp(nowStr);
    setTicketNumber(generateUniqueTicketNumber().replace(/^DXZ-/, 'DXZ-EXP-'));
    setCopied(false);
  };

  const quickSelectionListText = useMemo(() => {
    if (!generatedSelections) return '';

    let text = `DENJXZ12 BET · SÉLECTION RAPIDE (${bookmaker.toUpperCase()})\n`;
    text += `Ticket N° : ${ticketNumber}\n`;
    text += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
    generatedSelections.forEach((m, idx) => {
      text += `${idx + 1}. Match : ${m.equipes}\n`;
      text += `   Option : ${m.prono}\n`;
      text += `   Cote : ${m.cote.toFixed(2)}\n\n`;
    });
    text += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
    text += `Cote Totale : ${totalOdds.toFixed(2)}\n`;
    text += `Généré le : ${generationTimestamp}`;
    return text;
  }, [
    generatedSelections,
    bookmaker,
    totalOdds,
    generationTimestamp,
    ticketNumber,
  ]);

  const handleCopyQuickList = () => {
    if (!quickSelectionListText) return;
    navigator.clipboard.writeText(quickSelectionListText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2600);
  };

  const handleCopySingleItem = (m: GeneratedSelection, idx: number) => {
    const text = `Match: ${m.equipes} | Option: ${m.prono} | Cote: ${m.cote.toFixed(2)}`;
    navigator.clipboard.writeText(text);
    setCopiedIndex(idx);
    window.setTimeout(() => setCopiedIndex(null), 2200);
  };

  const handleCopySearchTeam = (teamName: string, idx: number) => {
    navigator.clipboard.writeText(teamName);
    setCopiedSearchTeam(idx);
    window.setTimeout(() => setCopiedSearchTeam(null), 2200);
  };

  const handleExportSelectionImage = async () => {
    if (!generatedSelections || generatedSelections.length === 0) return;
    setIsExportingPng(true);
    try {
      const syntheticCoupon: GeneratedCoupon = {
        id: ticketNumber || `quick-${Date.now()}`,
        ticketNumber,
        bookingCode: '',
        isShareCodeObtained: false,
        shareCodeStatus: 'GENERATED_LOCAL',
        bookmaker: bookmaker === 'Paripesa' ? 'PariPesa' : '1xBet',
        title: `Sélection Rapide (${generatedSelections.length} Matchs)`,
        confidenceTag: 'Sélection Rapide',
        confidencePercent: 85,
        totalOdds,
        riskLevel: 'EQUILIBRE',
        isFree: true,
        createdTime: generationTimestamp,
        status: 'ACTIF',
        items: generatedSelections.map((sel, idx) => ({
          id: `${sel.id}-${idx}`,
          selectedBet: sel.prono,
          odd: sel.cote,
          confidence: 85,
          isValidated: false,
          match: {
            id: sel.id,
            league: sel.league,
            leagueCategory: sel.country || sel.type,
            team1: sel.team1,
            team2: sel.team2,
            startTime: '',
            startDate: '',
            status: 'UPCOMING',
            isVerified: true,
            prediction: {
              badge: sel.prono,
              confidence: 85,
              riskLevel: 'EQUILIBRE',
              explanation: '',
            },
          },
        })),
      };

      const statusMap = new Map<string, CouponMatchStatus>();
      syntheticCoupon.items.forEach((it) => statusMap.set(it.id, 'EN ATTENTE'));

      await shareOrDownloadCouponImage({
        coupon: syntheticCoupon,
        stake: 1000,
        selectedBookmaker: bookmaker === 'Paripesa' ? 'PariPesa' : '1xBet',
        ticketNumber: ticketNumber || generateUniqueTicketNumber(),
        itemStatuses: statusMap,
      });
    } finally {
      setIsExportingPng(false);
    }
  };

  return (
    <div className="rounded-3xl bg-gradient-to-br from-[#020817] via-[#061329] to-[#0B204A] text-white p-4 sm:p-6 border border-amber-400/35 shadow-[0_12px_36px_rgba(2,8,23,0.45)] space-y-5">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-400/20 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-xl bg-sky-500/20 text-amber-300 border border-amber-400/35">
              <Smartphone className="w-4 h-4" />
            </span>
            <span className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
              Sélection rapide mobile · Noël
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-black text-white mt-1">
            Générateur de Sélections Rapides
          </h3>
          <p className="text-xs text-sky-100/80 mt-0.5">
            Assemblez rapidement un combiné à partir des matchs disponibles pour saisie directe dans 1xBet et PariPesa.
          </p>
        </div>

        {/* Sélecteur Plateforme */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="inline-flex rounded-xl p-1 bg-[#040E24] border border-amber-400/30">
            {(['1xBet', 'Paripesa'] as const).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBookmaker(b)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
                  bookmaker === b
                    ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-sm'
                    : 'text-sky-200/75 hover:text-white'
                }`}
              >
                {b === '1xBet' ? '1xBet' : 'PariPesa'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Information transparente sur les codes bookmakers */}
      <div className="p-3.5 rounded-2xl bg-[#040E24]/90 border border-blue-800/60 text-xs leading-relaxed flex items-start gap-3">
        <Info className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
        <p className="text-sky-100/85 text-[11px]">
          <strong className="text-white">Transparence bookmaker :</strong> 1xBet et PariPesa sécurisent la génération de codes sur leurs serveurs privés. Dès que le module automatique IA récupère un vrai code vérifié, il est affiché directement sur le coupon officiel.
        </p>
      </div>

      {/* Filtre */}
      <div className="space-y-2">
        <label className="text-xs font-bold text-amber-100 block">
          Type de matchs à inclure :
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(
            [
              { id: 'Tous', label: 'Football Réel & FIFA' },
              { id: 'Football Réel uniquement', label: 'Football Réel' },
              { id: 'FIFA Virtuel uniquement', label: 'FIFA Virtuel' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMatchTypeFilter(item.id)}
              className={`min-h-[44px] p-3 rounded-xl border text-left transition flex items-center gap-2.5 text-xs font-bold ${
                matchTypeFilter === item.id
                  ? 'border-amber-400 bg-[#0B204A] text-white'
                  : 'border-blue-800/60 bg-[#081736] text-sky-200/75 hover:text-white'
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                  matchTypeFilter === item.id
                    ? 'border-amber-300 bg-[#0EA5E9]'
                    : 'border-blue-700'
                }`}
              >
                {matchTypeFilter === item.id && (
                  <div className="w-1.5 h-1.5 rounded-full bg-white" />
                )}
              </div>
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Boutons Principaux */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={handleGenerateExpressTopConfidence}
          disabled={isGenerating || availableCandidates.length === 0}
          className="w-full min-h-[48px] py-3.5 px-5 rounded-2xl bg-gradient-to-r from-amber-400 via-amber-300 to-yellow-300 hover:brightness-105 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 border border-amber-100/70 shadow-[0_8px_24px_rgba(251,191,36,0.3)] transition active:scale-[0.99] disabled:opacity-50"
        >
          <Zap className="w-4 h-4 fill-slate-950 shrink-0" />
          <span>Express Top Confiances (1 clic)</span>
        </button>

        <button
          type="button"
          onClick={handleGenerateCoupon}
          disabled={isGenerating || availableCandidates.length === 0}
          className="w-full min-h-[48px] py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#0EA5E9] via-[#2563EB] to-[#1D4ED8] hover:from-[#38BDF8] hover:to-[#1D4ED8] text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 border border-amber-300/40 shadow-[0_8px_24px_rgba(14,165,233,0.3)] transition active:scale-[0.99] disabled:opacity-50"
        >
          <Dice5 className={`w-5 h-5 text-amber-200 ${isGenerating ? 'animate-spin' : ''}`} />
          <span>
            {isGenerating
              ? 'Calcul de la sélection...'
              : 'Sélection Rapide Aléatoire'}
          </span>
        </button>
      </div>

      {/* Résultat */}
      {generatedSelections && generatedSelections.length > 0 && (
        <div className="space-y-4 pt-3 border-t border-amber-400/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Ticket className="w-4 h-4 text-amber-300" />
                <span className="font-mono text-xs font-bold text-amber-300">
                  {ticketNumber}
                </span>
              </div>
              <h4 className="text-base sm:text-lg font-black text-white mt-0.5">
                Sélections prêtes pour {bookmaker} ({generatedSelections.length} matchs)
              </h4>
            </div>

            <div className="bg-[#040E24] border border-amber-400/35 rounded-2xl px-4 py-2 text-right">
              <span className="text-[10px] uppercase font-bold text-sky-200/75 block">
                Cote Totale
              </span>
              <span className="text-2xl font-black font-mono tabular-nums text-amber-300">
                {totalOdds.toFixed(2)}
              </span>
            </div>
          </div>

          {/* Cartes matchs */}
          <div className="space-y-2.5">
            {generatedSelections.map((m, idx) => (
              <div
                key={`${m.id}-${idx}`}
                className="p-3.5 rounded-2xl bg-[#081736] border border-amber-400/25 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] text-sky-200/75 font-bold uppercase block">
                      {m.league} · {m.type}
                    </span>
                    <span className="font-extrabold text-sm text-white truncate block">
                      {m.equipes}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopySearchTeam(m.searchTeam, idx)}
                    className="min-h-[34px] shrink-0 px-2.5 py-1 rounded-lg bg-[#040E24] hover:bg-[#0B204A] text-amber-200 text-[11px] font-bold flex items-center gap-1.5 border border-amber-400/25"
                  >
                    {copiedSearchTeam === idx ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-sky-400" />
                        <span className="text-sky-400">Copié</span>
                      </>
                    ) : (
                      <>
                        <Search className="w-3.5 h-3.5" />
                        <span>Match</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 bg-[#040E24] p-2.5 rounded-xl border border-blue-800/50">
                  <span className="text-xs font-bold text-amber-100 truncate">
                    {m.prono}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopySingleItem(m, idx)}
                      className="text-[11px] font-bold text-sky-200/75 hover:text-white flex items-center gap-1"
                    >
                      {copiedIndex === idx ? (
                        <Check className="w-3.5 h-3.5 text-sky-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <span className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white font-mono text-xs font-black tabular-nums border border-amber-300/35">
                      {m.cote.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] text-sky-200/75">
              <Clock className="w-3.5 h-3.5 text-amber-300" />
              <span>Généré le {generationTimestamp}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isExportingPng}
                onClick={handleExportSelectionImage}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] text-white font-black text-xs flex items-center gap-1.5 border border-amber-300/35 transition"
              >
                <ImageIcon className="w-4 h-4 text-amber-200" />
                <span>{isExportingPng ? 'Export...' : 'Partager en Image'}</span>
              </button>

              <button
                type="button"
                onClick={handleCopyQuickList}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1.5 transition"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Liste copiée' : 'Copier la liste'}</span>
              </button>
            </div>
          </div>

        </div>
      )}

      <div className="pt-3 border-t border-amber-400/15 text-[11px] text-sky-100/75 leading-relaxed flex items-start gap-2">
        <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
        <span>
          Jeu responsable : les analyses statistiques estiment des probabilités sans garantie de résultat. Misez de façon modérée.
        </span>
      </div>
    </div>
  );
};
