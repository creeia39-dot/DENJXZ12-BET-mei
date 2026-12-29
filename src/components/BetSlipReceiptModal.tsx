import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  MoreHorizontal,
  Check,
  X,
  Clock,
  Copy,
  Share2,
} from 'lucide-react';
import {
  FifaMatch,
  GeneratedCoupon,
  SegaMatch,
  SegaMatchAnalysis,
} from '../types';
import { evaluatePredictionOutcome } from '../utils/predictionEvaluator';
import {
  evaluateExactScoreOutcome,
  evaluateSegaMarketSelection,
} from '../utils/segaFootball';

export type ReceiptStatus = 'WON' | 'LOST' | 'PENDING';

export interface BetSlipReceiptItem {
  id: string;
  sportBadge: string;
  leagueLabel: string;
  matchDateTime: string;
  team1: string;
  team2: string;
  team1Logo?: string;
  team2Logo?: string;
  scoreMain: string;
  scoreSub?: string;
  marketLabel: string;
  odd: number;
  status: ReceiptStatus;
  extraInfo: string;
}

export interface BetSlipReceiptData {
  sportBadge: string; // 'FIFA' | 'FOOT' | 'SEGA'
  createdAtLabel: string; // ex: 07.12.2026 (19:11)
  betTypeLabel: 'Simple' | 'Combiné';
  ticketNumber: string; // ex: 92039135179 or DXZ-261207-4812
  totalOdds: number;
  defaultStake: number;
  status: ReceiptStatus;
  items: BetSlipReceiptItem[];
  shareText?: string;
}

interface BetSlipReceiptModalProps {
  receipt: BetSlipReceiptData | null;
  isOpen: boolean;
  onClose: () => void;
}

const formatFcfa = (val: number): string =>
  `${Math.round(val).toLocaleString('fr-FR')} F`;

const formatDotDateTime = (dateStr?: string, timeStr?: string): string => {
  const now = new Date();
  let day = String(now.getDate()).padStart(2, '0');
  let month = String(now.getMonth() + 1).padStart(2, '0');
  let year = String(now.getFullYear());

  if (dateStr && /^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    const [y, m, d] = dateStr.split('T')[0].split('-');
    year = y;
    month = m;
    day = d;
  }

  const hhmm =
    timeStr && /^\d{1,2}:\d{2}/.test(timeStr)
      ? timeStr.slice(0, 5)
      : `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  return `${day}.${month}.${year} (${hhmm})`;
};

const formatFrMatchDateTime = (dateStr?: string, timeStr?: string): string => {
  const monthsFr = [
    'janv.',
    'févr.',
    'mars',
    'avr.',
    'mai',
    'juin',
    'juil.',
    'août',
    'sept.',
    'oct.',
    'nov.',
    'déc.',
  ];
  const now = new Date();
  let day = now.getDate();
  let monthIdx = now.getMonth();
  let year = now.getFullYear();

  if (dateStr && /^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    const [y, m, d] = dateStr.split('T')[0].split('-').map(Number);
    if (y && m && d) {
      year = y;
      monthIdx = Math.max(0, Math.min(11, m - 1));
      day = d;
    }
  }

  const hhmm =
    timeStr && /^\d{1,2}:\d{2}/.test(timeStr)
      ? timeStr.slice(0, 5)
      : `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  return `${String(day).padStart(2, '0')} ${monthsFr[monthIdx]} ${year} (${hhmm})`;
};

const TeamMiniCrest: React.FC<{
  name: string;
  logo?: string;
}> = ({ name, logo }) => {
  const [failed, setFailed] = useState(false);

  if (logo && !failed) {
    return (
      <img
        src={logo}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-8 h-8 sm:w-9 sm:h-9 object-contain shrink-0"
      />
    );
  }

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-slate-100 border border-slate-200 text-slate-700 font-black text-[11px] flex items-center justify-center shrink-0">
      {initials || 'EQ'}
    </div>
  );
};

export const BetSlipReceiptModal: React.FC<BetSlipReceiptModalProps> = ({
  receipt,
  isOpen,
  onClose,
}) => {
  const [stake, setStake] = useState<number>(50000);
  const [editingStake, setEditingStake] = useState<boolean>(false);
  const [stakeDraft, setStakeDraft] = useState<string>('50000');
  const [showActionsMenu, setShowActionsMenu] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<boolean>(false);
  const [sharedOk, setSharedOk] = useState<boolean>(false);

  useEffect(() => {
    if (receipt) {
      const nextStake = receipt.defaultStake > 0 ? receipt.defaultStake : 50000;
      setStake(nextStake);
      setStakeDraft(String(nextStake));
      setEditingStake(false);
      setShowActionsMenu(false);
    }
  }, [receipt]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !receipt) return null;

  const computedGain =
    receipt.status === 'LOST' ? 0 : Math.round(stake * receipt.totalOdds);

  const headerStatusTheme =
    receipt.status === 'WON'
      ? {
          badgeBg: 'bg-[#16A34A]',
          gainColor: 'text-[#16A34A]',
          statusLabel: 'Payé',
          statusColor: 'text-[#16A34A]',
          wavePrimary: '#16A34A',
          waveSecondary: '#22C55E',
          waveLight: '#86EFAC',
        }
      : receipt.status === 'LOST'
      ? {
          badgeBg: 'bg-[#DC2626]',
          gainColor: 'text-[#DC2626]',
          statusLabel: 'Perdu',
          statusColor: 'text-[#DC2626]',
          wavePrimary: '#DC2626',
          waveSecondary: '#EF4444',
          waveLight: '#FCA5A5',
        }
      : {
          badgeBg: 'bg-[#0EA5E9]',
          gainColor: 'text-[#1D4ED8]',
          statusLabel: 'En attente',
          statusColor: 'text-[#0EA5E9]',
          wavePrimary: '#061329',
          waveSecondary: '#0EA5E9',
          waveLight: '#FCD34D',
        };

  const commitStakeDraft = () => {
    const num = Number(stakeDraft.replace(/\s+/g, ''));
    if (Number.isFinite(num) && num >= 100) {
      setStake(Math.round(num));
      setStakeDraft(String(Math.round(num)));
    } else {
      setStakeDraft(String(stake));
    }
    setEditingStake(false);
  };

  const handleCopyTicketNumber = async () => {
    try {
      await navigator.clipboard.writeText(receipt.ticketNumber);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // ignore clipboard errors
    }
    setShowActionsMenu(false);
  };

  const handleShareReceipt = async () => {
    const shareUrl =
      typeof window !== 'undefined' &&
      !['localhost', '127.0.0.1'].includes(window.location.hostname.toLowerCase()) &&
      !window.location.hostname.toLowerCase().startsWith('ais-dev-')
        ? window.location.origin
        : 'https://ais-pre-ykdzem5uksleuxpcxawfkq-163826056348.europe-west2.run.app';
    const text =
      receipt.shareText ||
      `DENJXZ12 BET · ${receipt.betTypeLabel} № ${receipt.ticketNumber}\nCote totale: ${receipt.totalOdds.toFixed(2)}\nMise: ${formatFcfa(stake)}\nGains: ${formatFcfa(computedGain)}\nStatut: ${headerStatusTheme.statusLabel}\n${shareUrl}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'DENJXZ12 BET · Informations sur le pari',
          text,
          url: shareUrl,
        });
      } else {
        await navigator.clipboard.writeText(text);
      }
      setSharedOk(true);
      setTimeout(() => setSharedOk(false), 2000);
    } catch {
      // ignore
    }
    setShowActionsMenu(false);
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-[#020817]/80 backdrop-blur-xs flex items-center justify-center sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Informations sur le pari"
    >
      <div
        className="w-full h-full sm:h-auto sm:max-h-[92vh] sm:max-w-[440px] bg-white text-slate-900 sm:rounded-[28px] shadow-2xl border border-amber-400/40 overflow-hidden flex flex-col justify-between relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Barre supérieure façon Deuxième image */}
        <header className="h-14 px-2 sm:px-3 bg-white border-b border-slate-100 flex items-center justify-between shrink-0 relative z-20">
          <button
            type="button"
            onClick={onClose}
            aria-label="Retour"
            className="min-w-[44px] min-h-[44px] rounded-full hover:bg-slate-100 active:scale-95 flex items-center justify-center text-slate-900 transition"
          >
            <ChevronLeft className="w-6 h-6 stroke-[2]" />
          </button>

          <h2 className="text-[17px] font-medium text-slate-900 tracking-tight truncate px-2">
            Informations sur le pari
          </h2>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowActionsMenu((v) => !v)}
              aria-label="Options du ticket"
              className="min-w-[44px] min-h-[44px] rounded-full hover:bg-slate-100 active:scale-95 flex items-center justify-center text-slate-900 transition"
            >
              <MoreHorizontal className="w-6 h-6" />
            </button>

            {showActionsMenu && (
              <div className="absolute right-1 top-12 w-52 rounded-2xl bg-white border border-slate-200 shadow-xl py-1.5 z-30 text-xs">
                <button
                  type="button"
                  onClick={handleCopyTicketNumber}
                  className="w-full min-h-[40px] px-3.5 py-2 text-left font-semibold text-slate-800 hover:bg-slate-50 flex items-center gap-2"
                >
                  <Copy className="w-4 h-4 text-[#0066FF]" />
                  <span>{copiedId ? 'Numéro copié !' : `Copier № ${receipt.ticketNumber}`}</span>
                </button>
                <button
                  type="button"
                  onClick={handleShareReceipt}
                  className="w-full min-h-[40px] px-3.5 py-2 text-left font-semibold text-slate-800 hover:bg-slate-50 flex items-center gap-2"
                >
                  <Share2 className="w-4 h-4 text-emerald-600" />
                  <span>{sharedOk ? 'Ticket partagé !' : 'Partager le ticket'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingStake(true);
                    setShowActionsMenu(false);
                  }}
                  className="w-full min-h-[40px] px-3.5 py-2 text-left font-semibold text-slate-800 hover:bg-slate-50 flex items-center gap-2 border-t border-slate-100"
                >
                  <span>Modifier la mise ({formatFcfa(stake)})</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Contenu défilant */}
        <div className="flex-1 overflow-y-auto bg-white">
          {/* En-tête du pari : Badge sport + check + date/type/№ */}
          <div className="px-4 pt-3 pb-3.5 flex items-center gap-3.5">
            <div className="relative shrink-0">
              <div className="w-14 h-14 rounded-full bg-[#EAF1FB] flex items-center justify-center text-[#1B3554] font-black text-sm tracking-tight">
                {receipt.sportBadge}
              </div>
              <div
                className={`absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full ${headerStatusTheme.badgeBg} ring-2 ring-white flex items-center justify-center text-white`}
              >
                {receipt.status === 'WON' ? (
                  <Check className="w-3 h-3 stroke-[3]" />
                ) : receipt.status === 'LOST' ? (
                  <X className="w-3 h-3 stroke-[3]" />
                ) : (
                  <Clock className="w-3 h-3 stroke-[2.5]" />
                )}
              </div>
            </div>

            <div className="min-w-0 space-y-0.5">
              <p className="text-[12px] text-slate-500 font-normal tabular-nums">
                {receipt.createdAtLabel}
              </p>
              <p className="text-[20px] font-bold text-slate-950 leading-tight">
                {receipt.betTypeLabel}
              </p>
              <p className="text-[12px] text-slate-700 font-medium tabular-nums truncate">
                № {receipt.ticketNumber}
              </p>
            </div>
          </div>

          {/* Séparateur plein largeur */}
          <div className="h-[2px] bg-[#EDF2F7] w-full" />

          {/* Tableau récapitulatif : Cotes / Mise / Gains / Statut */}
          <div className="px-4 py-3.5 space-y-2.5 text-[15px]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 font-normal">Cotes:</span>
              <span className="font-bold text-slate-950 tabular-nums">
                {receipt.totalOdds.toFixed(2)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 font-normal">Mise:</span>
              {editingStake ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={100}
                    step={500}
                    autoFocus
                    value={stakeDraft}
                    onChange={(e) => setStakeDraft(e.target.value)}
                    onBlur={commitStakeDraft}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitStakeDraft();
                    }}
                    className="w-28 px-2.5 py-1 rounded-lg border border-blue-400 bg-blue-50/50 text-right font-bold text-slate-950 text-sm tabular-nums outline-none"
                  />
                  <button
                    type="button"
                    onClick={commitStakeDraft}
                    className="px-2 py-1 rounded-lg bg-[#0066FF] text-white text-xs font-bold"
                  >
                    OK
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingStake(true)}
                  title="Touchez pour modifier la mise"
                  className="font-bold text-slate-950 tabular-nums hover:text-[#0066FF] transition"
                >
                  {formatFcfa(stake)}
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 font-normal">
                {receipt.status === 'PENDING' ? 'Gains potentiels:' : 'Gains:'}
              </span>
              <span className={`font-bold tabular-nums ${headerStatusTheme.gainColor}`}>
                {formatFcfa(computedGain)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 font-normal">Statut:</span>
              <span className={`font-bold ${headerStatusTheme.statusColor}`}>
                {headerStatusTheme.statusLabel}
              </span>
            </div>
          </div>

          {/* Cartes détaillées par événement (style Deuxième image) */}
          <div className="px-3.5 pb-6 space-y-3">
            {receipt.items.map((item) => {
              const cardTheme =
                item.status === 'WON'
                  ? {
                      border: 'border-[#9AE6B4]',
                      stripBg: 'bg-[#EEFBF1]',
                      badgeBg: 'bg-[#16A34A]',
                      scoreColor: 'text-[#16A34A]',
                      statusColor: 'text-[#16A34A]',
                      statusText: 'Gagné',
                      infoTitleColor: 'text-[#65A30D]',
                    }
                  : item.status === 'LOST'
                  ? {
                      border: 'border-[#FCA5A5]',
                      stripBg: 'bg-[#FEF2F2]',
                      badgeBg: 'bg-[#DC2626]',
                      scoreColor: 'text-[#DC2626]',
                      statusColor: 'text-[#DC2626]',
                      statusText: 'Perdu',
                      infoTitleColor: 'text-[#DC2626]',
                    }
                  : {
                      border: 'border-[#93C5FD]',
                      stripBg: 'bg-[#EFF6FF]',
                      badgeBg: 'bg-[#2563EB]',
                      scoreColor: 'text-[#1D4ED8]',
                      statusColor: 'text-[#2563EB]',
                      statusText: 'En attente',
                      infoTitleColor: 'text-[#1D4ED8]',
                    };

              return (
                <article
                  key={item.id}
                  className={`rounded-2xl bg-white border-[1.5px] ${cardTheme.border} overflow-hidden shadow-[0_2px_10px_rgba(15,23,42,0.04)]`}
                >
                  {/* En-tête de la carte match */}
                  <div
                    className={`${cardTheme.stripBg} px-3.5 py-2.5 flex items-center justify-between gap-2.5`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-[#DCE6F3] text-[#1B3554] font-black text-[10px] flex items-center justify-center shrink-0">
                        {item.sportBadge}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[12.5px] font-normal text-slate-600 truncate leading-snug">
                          {item.leagueLabel}
                        </p>
                        <p className="text-[12.5px] font-normal text-slate-600 tabular-nums leading-snug">
                          {item.matchDateTime}
                        </p>
                      </div>
                    </div>

                    <div
                      className={`w-7 h-7 rounded-full ${cardTheme.badgeBg} text-white flex items-center justify-center shrink-0 shadow-xs`}
                    >
                      {item.status === 'WON' ? (
                        <Check className="w-4 h-4 stroke-[3]" />
                      ) : item.status === 'LOST' ? (
                        <X className="w-4 h-4 stroke-[3]" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 stroke-[2.5]" />
                      )}
                    </div>
                  </div>

                  {/* Affiche centrale Équipe 1 [Logo] Score [Logo] Équipe 2 */}
                  <div className="px-3 pt-4 pb-3 space-y-2">
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                      <div className="flex items-center justify-end gap-2 min-w-0">
                        <span className="text-[13.5px] font-bold text-slate-950 text-right truncate">
                          {item.team1}
                        </span>
                        <TeamMiniCrest name={item.team1} logo={item.team1Logo} />
                      </div>

                      <div
                        className={`px-1.5 text-center font-bold text-[22px] leading-none tabular-nums ${cardTheme.scoreColor}`}
                      >
                        {item.scoreMain}
                      </div>

                      <div className="flex items-center justify-start gap-2 min-w-0">
                        <TeamMiniCrest name={item.team2} logo={item.team2Logo} />
                        <span className="text-[13.5px] font-bold text-slate-950 text-left truncate">
                          {item.team2}
                        </span>
                      </div>
                    </div>

                    {item.scoreSub && (
                      <p className="text-center text-[12.5px] text-slate-600 font-normal tabular-nums">
                        {item.scoreSub}
                      </p>
                    )}
                  </div>

                  {/* Ligne Marché sélectionné + Cote */}
                  <div
                    className={`${cardTheme.stripBg} px-3.5 py-2 flex items-center justify-between gap-3 text-[14.5px]`}
                  >
                    <span className="font-bold text-slate-950 truncate">
                      {item.marketLabel}
                    </span>
                    <span className="font-bold text-slate-950 tabular-nums shrink-0">
                      {item.odd.toFixed(2)}
                    </span>
                  </div>

                  {/* Statut du match */}
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[14.5px] border-b border-slate-100">
                    <span className="text-slate-600 font-normal">Statut:</span>
                    <span className={`font-bold ${cardTheme.statusColor}`}>
                      {cardTheme.statusText}
                    </span>
                  </div>

                  {/* Informations supplémentaires */}
                  <div className="px-3.5 py-2.5 space-y-0.5">
                    <p className={`text-[13.5px] font-bold ${cardTheme.infoTitleColor}`}>
                      Informations supplémentaires
                    </p>
                    <p className="text-[13.5px] font-bold text-slate-950 tabular-nums">
                      {item.extraInfo}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Bas de présentation : Vague verte + ballon façon Deuxième image */}
        <div className="relative h-14 bg-white overflow-hidden shrink-0 select-none pointer-events-none">
          <svg
            viewBox="0 0 440 64"
            preserveAspectRatio="none"
            className="w-full h-full block"
            aria-hidden="true"
          >
            <path
              d="M0,26 C85,56 175,52 220,38 C265,24 355,6 440,34 L440,64 L0,64 Z"
              fill={headerStatusTheme.waveLight}
              opacity="0.55"
            />
            <path
              d="M0,40 C95,60 175,46 230,30 C295,12 365,14 440,42 L440,64 L0,64 Z"
              fill={headerStatusTheme.wavePrimary}
            />
            <path
              d="M0,52 C110,64 210,40 310,36 C360,34 405,42 440,50 L440,64 L0,64 Z"
              fill={headerStatusTheme.waveSecondary}
              opacity="0.85"
            />
          </svg>

          {/* Ballon centré en bas */}
          <div className="absolute left-1/2 -translate-x-1/2 -bottom-2 w-12 h-12 rounded-full bg-white shadow-md border-2 border-white flex items-center justify-center">
            <svg viewBox="0 0 48 48" className="w-11 h-11" aria-hidden="true">
              <circle cx="24" cy="24" r="22" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.5" />
              <polygon
                points="24,14 31,19 28,28 20,28 17,19"
                fill={headerStatusTheme.wavePrimary}
              />
              <polygon points="24,3 29,9 19,9" fill={headerStatusTheme.wavePrimary} />
              <polygon points="6,19 13,16 12,24 6,24" fill={headerStatusTheme.wavePrimary} />
              <polygon points="42,19 35,16 36,24 42,24" fill={headerStatusTheme.wavePrimary} />
              <polygon points="13,40 16,33 21,37" fill={headerStatusTheme.wavePrimary} />
              <polygon points="35,40 32,33 27,37" fill={headerStatusTheme.wavePrimary} />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// CONSTRUCTEURS DE DONNÉES POUR COUPONS RÉELS, FIFA & SEGA
// ============================================================================

export function buildReceiptFromCoupon(
  coupon: GeneratedCoupon,
  activeStake: number,
  ticketNumber: string
): BetSlipReceiptData {
  let wonCount = 0;
  let lostCount = 0;

  const items: BetSlipReceiptItem[] = coupon.items.map((item, idx) => {
    const m = item.match;
    const isFinished =
      m.status === 'FINISHED' ||
      m.isFinished === true ||
      Boolean(m.rawStatus && /ft|aet|pen|fin|termin/i.test(m.rawStatus));
    const hasScore =
      m.score && typeof m.score.t1 === 'number' && typeof m.score.t2 === 'number';

    const isLive = m.status === 'LIVE' || Boolean(m.isLive);
    let itemStatus: ReceiptStatus = 'PENDING';
    if (hasScore || isFinished) {
      const outcome = evaluatePredictionOutcome(
        item.selectedBet,
        m.score,
        isFinished,
        isLive,
        m.team1,
        m.team2
      );
      if (outcome?.status === 'WON') {
        itemStatus = 'WON';
        wonCount++;
      } else if (outcome?.status === 'LOST') {
        itemStatus = 'LOST';
        lostCount++;
      }
    }

    const scoreMain = hasScore ? `${m.score!.t1}:${m.score!.t2}` : 'VS';
    const scoreSub =
      hasScore && typeof m.score?.ht1 === 'number' && typeof m.score?.ht2 === 'number'
        ? `${m.score!.t1}:${m.score!.t2} (MT ${m.score.ht1}-${m.score.ht2})`
        : item.marketDescription || `Confiance estimée ${Math.round(item.confidence)}%`;

    const codeHint =
      coupon.bookingCode1xBet || coupon.bookingCode || coupon.bookingCodePariPesa;

    return {
      id: item.id || `${coupon.id}-${idx}`,
      sportBadge: 'FOOT',
      leagueLabel: m.league || 'Football',
      matchDateTime: formatFrMatchDateTime(m.startDate, m.startTime),
      team1: m.team1,
      team2: m.team2,
      team1Logo: m.team1Logo,
      team2Logo: m.team2Logo,
      scoreMain,
      scoreSub,
      marketLabel: item.selectedBet,
      odd: Number(item.odd) || 1.15,
      status: itemStatus,
      extraInfo: codeHint ? `${codeHint} · #${m.id.slice(-4)}` : `${m.id}`,
    };
  });

  const ticketStatus: ReceiptStatus =
    lostCount > 0
      ? 'LOST'
      : items.length > 0 && wonCount === items.length
      ? 'WON'
      : 'PENDING';

  const firstMatch = coupon.items[0]?.match;

  return {
    sportBadge: 'FOOT',
    createdAtLabel: formatDotDateTime(firstMatch?.startDate, coupon.createdTime),
    betTypeLabel: coupon.items.length === 1 || coupon.couponType === 'SIMPLE' ? 'Simple' : 'Combiné',
    ticketNumber: ticketNumber.replace(/^№\s*/i, ''),
    totalOdds: coupon.totalOdds,
    defaultStake: activeStake > 0 ? activeStake : 10000,
    status: ticketStatus,
    items,
  };
}

export function buildReceiptFromFifaMatch(
  match: FifaMatch,
  selectedMarket: string,
  odd: number,
  status: ReceiptStatus,
  defaultStake = 50000
): BetSlipReceiptData {
  const dateStr = match.startTimestamp
    ? new Date(match.startTimestamp * 1000).toISOString().split('T')[0]
    : undefined;
  const hasScore =
    match.score && typeof match.score.t1 === 'number' && typeof match.score.t2 === 'number';
  const scoreMain = hasScore ? `${match.score!.t1}:${match.score!.t2}` : 'VS';
  const scoreSub = hasScore
    ? match.score?.halfTime
      ? `${scoreMain} (MT ${match.score.halfTime})`
      : `${scoreMain}`
    : `Début ${match.startTime}`;

  const rawTicketNum =
    match.betSlipExample?.betNumber?.replace(/[^\dA-Z-]/gi, '') ||
    match.oneXBetId ||
    match.id.replace(/\D+/g, '').slice(-10) ||
    '92039135179';

  return {
    sportBadge: 'FIFA',
    createdAtLabel: formatDotDateTime(dateStr, match.startTime),
    betTypeLabel: 'Simple',
    ticketNumber: rawTicketNum,
    totalOdds: odd,
    defaultStake: match.betSlipExample?.stake || defaultStake,
    status,
    items: [
      {
        id: match.id,
        sportBadge: 'FIFA',
        leagueLabel: match.leagueName || 'FIFA. Penalty',
        matchDateTime: formatFrMatchDateTime(dateStr, match.startTime),
        team1: match.team1,
        team2: match.team2,
        team1Logo: match.team1Logo,
        team2Logo: match.team2Logo,
        scoreMain,
        scoreSub,
        marketLabel: selectedMarket,
        odd,
        status,
        extraInfo: match.oneXBetId || match.id,
      },
    ],
  };
}

export function buildReceiptFromSegaMatch(
  match: SegaMatch,
  analysis: SegaMatchAnalysis,
  defaultStake = 50000
): BetSlipReceiptData {
  const hasScore =
    match.score && typeof match.score.t1 === 'number' && typeof match.score.t2 === 'number';
  const scoreMain = hasScore ? `${match.score!.t1}:${match.score!.t2}` : 'VS';
  const scoreSub =
    hasScore && typeof match.score?.ht1 === 'number'
      ? `${scoreMain} (MT ${match.score.ht1}-${match.score.ht2 ?? 0})`
      : `${match.clockLabel || match.startTime} · ${match.periodLabel || 'SEGA'}`;

  const primaryEval = evaluateSegaMarketSelection(
    analysis.primaryPick.selection,
    match.score,
    match.status,
    match.team1,
    match.team2,
    match.periodLabel
  );
  const exactFtEval = evaluateExactScoreOutcome(
    analysis.exactScoreFullTime.score,
    match.score?.t1,
    match.score?.t2,
    match.status === 'FINISHED',
    match.status === 'LIVE'
  );

  const status: ReceiptStatus =
    primaryEval === 'WON' || exactFtEval === 'WON'
      ? 'WON'
      : primaryEval === 'LOST'
      ? 'LOST'
      : 'PENDING';

  return {
    sportBadge: 'SEGA',
    createdAtLabel: formatDotDateTime(match.startDate, match.startTime),
    betTypeLabel: 'Simple',
    ticketNumber: match.id.replace(/[^A-Z0-9-]/gi, '').slice(-11).toUpperCase(),
    totalOdds: analysis.primaryPick.odd,
    defaultStake,
    status,
    items: [
      {
        id: match.id,
        sportBadge: 'SEGA',
        leagueLabel: match.leagueName || 'SEGA Soccer League',
        matchDateTime: formatFrMatchDateTime(match.startDate, match.startTime),
        team1: match.team1,
        team2: match.team2,
        team1Logo: match.team1Img,
        team2Logo: match.team2Img,
        scoreMain,
        scoreSub,
        marketLabel: analysis.primaryPick.selection,
        odd: analysis.primaryPick.odd,
        status,
        extraInfo: `Score exact IA ${analysis.exactScoreFullTime.score} (@${analysis.exactScoreFullTime.odd.toFixed(2)})`,
      },
    ],
  };
}
