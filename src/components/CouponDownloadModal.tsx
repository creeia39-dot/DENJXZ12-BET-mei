import React, { useState } from 'react';
import { GeneratedCoupon } from '../types';
import {
  X,
  Check,
  Copy,
  Download,
  ExternalLink,
  ShieldCheck,
  Zap,
  CheckCircle2,
  Clock,
  Layers,
  FileText,
  Share2,
  AlertTriangle
} from 'lucide-react';
import { downloadCouponAsTextFile, generateCouponDownloadText } from '../utils/oneXBetCoupons';
import { computeExactCombinedOdds, formatRealOddDisplay, UNAVAILABLE_ODD_LABEL } from '../utils/oddsVerifier';

interface CouponDownloadModalProps {
  coupon: GeneratedCoupon | null;
  isOpen: boolean;
  onClose: () => void;
  stake?: number;
}

export const CouponDownloadModal: React.FC<CouponDownloadModalProps> = ({
  coupon,
  isOpen,
  onClose,
  stake = 10000
}) => {
  const [selectedBookmaker, setSelectedBookmaker] = useState<'1xBet' | 'PariPesa'>(
    coupon?.bookmaker === 'PariPesa' ? 'PariPesa' : '1xBet'
  );
  const [copied, setCopied] = useState<boolean>(false);
  const [downloaded, setDownloaded] = useState<boolean>(false);
  const [copiedFullTicket, setCopiedFullTicket] = useState<boolean>(false);
  const [copiedGeneratorText, setCopiedGeneratorText] = useState<boolean>(false);

  if (!isOpen || !coupon) return null;

  const verifiedCombined = computeExactCombinedOdds(coupon.items || [], coupon.totalOdds);
  const estimatedWin =
    verifiedCombined.valid && verifiedCombined.totalOdds !== null
      ? Math.round(stake * verifiedCombined.totalOdds)
      : null;

  // Codes réels uniquement (jamais de faux code)
  const currentCode =
    selectedBookmaker === 'PariPesa'
      ? coupon.bookingCodePariPesa || (coupon.bookmaker === 'PariPesa' ? coupon.bookingCode : '')
      : coupon.bookingCode1xBet || (coupon.bookmaker === '1xBet' ? coupon.bookingCode : '');

  const handleCopyCode = () => {
    navigator.clipboard.writeText(currentCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  const handleDownloadFile = () => {
    downloadCouponAsTextFile({ ...coupon, bookingCode: currentCode, bookmaker: selectedBookmaker }, stake);
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 4000);
  };

  const handleCopyFullText = () => {
    const text = generateCouponDownloadText({ ...coupon, bookingCode: currentCode, bookmaker: selectedBookmaker }, stake);
    navigator.clipboard.writeText(text);
    setCopiedFullTicket(true);
    setTimeout(() => setCopiedFullTicket(false), 3000);
  };

  const handleCopyForGenerator = () => {
    let genText = `📱 LISTE DE SÉLECTION RAPIDE (${selectedBookmaker.toUpperCase()})\n`;
    genText += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
    coupon.items.forEach((it, idx) => {
      genText += `${idx + 1}️⃣ Match : ${it.match.team1} vs ${it.match.team2}\n`;
      genText += `   👉 Option : ${it.selectedBet}\n`;
      genText += `   📊 Cote : ${
        it.isRealOddVerified !== false && it.odd !== null && Number(it.odd) > 1
          ? formatRealOddDisplay(it.odd)
          : UNAVAILABLE_ODD_LABEL
      }\n\n`;
    });
    genText += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
    genText += `🎯 Cote Totale : ${verifiedCombined.formatted}${
      verifiedCombined.formula ? ` (${verifiedCombined.formula})` : ''
    }\n`;
    genText += `🎟️ Ticket N° : ${coupon.ticketNumber || coupon.id}`;
    navigator.clipboard.writeText(genText);
    setCopiedGeneratorText(true);
    setTimeout(() => setCopiedGeneratorText(false), 3000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white/95 dark:bg-[#061329] rounded-3xl shadow-2xl border border-sky-200/80 dark:border-blue-800/60 overflow-hidden max-h-[92vh] flex flex-col animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Modale */}
        <div className="p-5 bg-gradient-to-r from-[#020817] via-[#061329] to-[#0B204A] border-b border-amber-400/35 text-white relative shrink-0">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-xs flex items-center justify-center text-amber-300 border border-amber-300/35 shadow-inner">
              <Download className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider bg-amber-400 text-slate-950 px-2 py-0.5 rounded-md">
                  TÉLÉCHARGEMENT OFFICIEL
                </span>
                <span className="text-[10px] font-bold text-amber-200 bg-white/10 px-2 py-0.5 rounded-md">
                  1xBet &amp; PariPesa
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-black text-white mt-1 tracking-tight">
                Télécharger le Code du Coupon
              </h2>
            </div>
          </div>
        </div>

        {/* Corps déroulant */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {/* SÉLECTEUR DE BOOKMAKER : 1XBET OU PARIPESA */}
          <div className="p-3 bg-slate-50 dark:bg-[#081736] rounded-2xl space-y-2 border border-sky-200/70 dark:border-blue-800/60">
            <div className="text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-sky-200/80">
              Choisissez votre bookmaker cible :
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSelectedBookmaker('1xBet')}
                className={`py-2 px-3 rounded-xl font-black text-xs transition flex items-center justify-center gap-1.5 ${
                  selectedBookmaker === '1xBet'
                    ? 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-md ring-2 ring-amber-400/70'
                    : 'bg-white dark:bg-[#061329] text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-[#0B204A]'
                }`}
              >
                <span>🔵 1xBet</span>
                {selectedBookmaker === '1xBet' && <Check className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setSelectedBookmaker('PariPesa')}
                className={`py-2 px-3 rounded-xl font-black text-xs transition flex items-center justify-center gap-1.5 ${
                  selectedBookmaker === 'PariPesa'
                    ? 'bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] text-amber-200 shadow-md ring-2 ring-amber-400/70'
                    : 'bg-white dark:bg-[#061329] text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-[#0B204A]'
                }`}
              >
                <span>🟡 PariPesa</span>
                {selectedBookmaker === 'PariPesa' && <Check className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* AVERTISSEMENT IMPORTANT SERVEURS SÉPARÉS */}
          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/35 text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div className="space-y-1 text-[11px] leading-relaxed">
              <span className="font-bold">Pourquoi les codes 1xBet ne marchent pas sur PariPesa :</span>
              <p className="text-slate-600 dark:text-slate-300">
                1xBet et PariPesa ont des <strong>serveurs indépendants</strong>. Un code créé sur 1xBet est inconnu de PariPesa (et vice-versa).
                De plus, un code expire dès que le match commence. Utilisez le code dédié ci-dessous pour <strong>{selectedBookmaker}</strong>.
              </p>
            </div>
          </div>

          {/* GROS CODE DE PARTAGE AVEC BOUTON COPIER (UNIQUEMENT SI CODE RÉEL DISPONIBLE) */}
          {currentCode && (
            <div className="p-4 rounded-2xl bg-[#040E24] text-white border border-amber-400/40 shadow-inner space-y-3">
              <div className="flex items-center justify-between text-[11px] text-sky-200/80">
                <span className="font-bold uppercase tracking-wider">
                  Code Officiel {selectedBookmaker}
                </span>
                <span className="text-sky-300 font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Vérifié pour {selectedBookmaker}</span>
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 bg-[#020817]/90 p-3 rounded-xl border border-blue-800/70">
                <div className="font-mono text-2xl sm:text-3xl font-black text-amber-300 tracking-widest select-all pl-2">
                  {currentCode}
                </div>

                <button
                  onClick={handleCopyCode}
                  className={`px-4 py-2.5 rounded-xl text-xs font-black transition flex items-center gap-1.5 shadow-md ${
                    copied
                      ? 'bg-emerald-500 text-slate-950 scale-105'
                      : selectedBookmaker === 'PariPesa'
                      ? 'bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#3B82F6] hover:to-[#2563EB] text-white'
                      : 'bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] text-white border border-amber-300/40'
                  }`}
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Copié !</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copier le Code {selectedBookmaker}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* BOUTON COPIER POUR GÉNÉRATEUR AUTOMATIQUE */}
          <button
            onClick={handleCopyForGenerator}
            className="w-full p-3 rounded-2xl bg-sky-500/10 hover:bg-sky-500/20 text-[#0284C7] dark:text-sky-300 border border-sky-500/35 font-black text-xs transition flex items-center justify-center gap-2"
          >
            {copiedGeneratorText ? (
              <>
                <Check className="w-4 h-4 text-emerald-500" />
                <span>Sélections Copiées au Format {selectedBookmaker} !</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-sky-500 dark:text-sky-300" />
                <span>Copier la liste des matchs pour l&apos;outil de {selectedBookmaker}</span>
              </>
            )}
          </button>

          {/* BOUTONS DE TÉLÉCHARGEMENT COMPLETS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              onClick={handleDownloadFile}
              className={`p-3 rounded-2xl font-extrabold text-xs transition flex items-center justify-center gap-2 border shadow-sm ${
                downloaded
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                  : 'bg-slate-50 hover:bg-sky-50 dark:bg-[#081736] dark:hover:bg-[#0B204A] text-slate-900 dark:text-white border-sky-200/70 dark:border-blue-800/60'
              }`}
            >
              {downloaded ? (
                <>
                  <Check className="w-4 h-4 text-slate-950" />
                  <span>Fichier .TXT Téléchargé !</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4 text-[#0284C7] dark:text-amber-300" />
                  <span>Télécharger la Fiche (.txt)</span>
                </>
              )}
            </button>

            <button
              onClick={handleCopyFullText}
              className="p-3 rounded-2xl bg-slate-50 hover:bg-sky-50 dark:bg-[#081736] dark:hover:bg-[#0B204A] text-slate-900 dark:text-white font-extrabold text-xs transition flex items-center justify-center gap-2 border border-sky-200/70 dark:border-blue-800/60 shadow-sm"
            >
              {copiedFullTicket ? (
                <>
                  <Check className="w-4 h-4 text-emerald-500" />
                  <span>Ticket Copié !</span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4 text-sky-500 dark:text-sky-300" />
                  <span>Copier pour WhatsApp</span>
                </>
              )}
            </button>
          </div>

          {/* RÉCAPITULATIF DU COUPON */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#081736] border border-sky-200/70 dark:border-blue-800/60 space-y-2">
            <div className="flex items-center justify-between text-xs pb-2 border-b border-sky-200/60 dark:border-blue-800/60">
              <span className="font-extrabold text-slate-800 dark:text-slate-200">{coupon.title}</span>
              <span className="font-black text-[#0284C7] dark:text-amber-300 text-sm font-mono">
                {verifiedCombined.valid ? `Cote ${verifiedCombined.formatted}` : UNAVAILABLE_ODD_LABEL}
              </span>
            </div>

            <div className="space-y-1.5 pt-1">
              {coupon.items.map((it, idx) => (
                <div key={it.id} className="flex items-center justify-between text-[11px] py-1 border-b border-sky-100/80 dark:border-blue-800/50 last:border-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[10px] font-mono text-slate-400">#{idx + 1}</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                      {it.match.team1} vs {it.match.team2}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-black text-[#0284C7] dark:text-sky-300">{it.selectedBet}</span>
                    <span className="font-mono text-slate-500 dark:text-amber-200 bg-white dark:bg-[#061329] px-1.5 py-0.5 rounded border border-sky-200/70 dark:border-blue-800/60">
                      {it.isRealOddVerified !== false && it.odd !== null && Number(it.odd) > 1
                        ? formatRealOddDisplay(it.odd)
                        : UNAVAILABLE_ODD_LABEL}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 text-xs font-bold text-slate-600 dark:text-slate-300">
              <span>Gain estimé ({stake.toLocaleString('fr-FR')} F) :</span>
              <span className="font-mono font-black text-emerald-600 dark:text-amber-300 text-sm">
                {estimatedWin !== null ? `${estimatedWin.toLocaleString('fr-FR')} FCFA` : UNAVAILABLE_ODD_LABEL}
              </span>
            </div>
          </div>

          {/* TUTORIEL ÉTAPE PAR ÉTAPE SELON LE BOOKMAKER CHOISI */}
          <div className="p-4 rounded-2xl bg-sky-50/70 dark:bg-[#081736] border border-sky-200/70 dark:border-blue-800/60 space-y-2.5">
            <h4 className="font-black text-xs text-[#0284C7] dark:text-amber-300 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-[#2563EB] dark:text-amber-300" />
              <span>Comment charger ce code dans {selectedBookmaker} :</span>
            </h4>
            <ol className="space-y-1.5 text-[11px] text-slate-700 dark:text-slate-300 pl-4 list-decimal marker:font-black marker:text-[#2563EB] dark:marker:text-amber-300">
              <li>
                Ouvrez l&apos;application ou le site de <strong>{selectedBookmaker}</strong>.
              </li>
              <li>
                Appuyez sur le <strong>« Coupon de pari »</strong> (en bas au centre).
              </li>
              <li>
                Appuyez sur le menu (les <strong>3 points ⋮</strong> en haut) puis sélectionnez <strong>« {selectedBookmaker === 'PariPesa' ? 'Charger le coupon' : 'Télécharger le coupon'} »</strong>.
              </li>
              <li>
                Collez le code <strong>{currentCode}</strong> et appuyez sur Valider : vos matchs s&apos;affichent automatiquement !
              </li>
            </ol>
          </div>
        </div>

        {/* Footer Modale */}
        <div className="p-4 bg-slate-50 dark:bg-[#040E24] border-t border-sky-200/80 dark:border-blue-800/60 flex items-center justify-between gap-3 shrink-0">
          <a
            href={selectedBookmaker === 'PariPesa' ? 'https://paripesa.com' : 'https://1xbet.com'}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] font-bold text-[#0284C7] dark:text-amber-300 hover:underline flex items-center gap-1"
          >
            <span>Ouvrir {selectedBookmaker}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyCode}
              className="px-4 py-2 rounded-xl text-white font-black text-xs transition shadow-sm flex items-center gap-1.5 bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] border border-amber-300/40"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copied ? 'Copié !' : 'Copier Code'}</span>
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-200/80 dark:bg-[#081736] text-slate-800 dark:text-slate-200 font-extrabold text-xs hover:bg-sky-100 dark:hover:bg-[#0B204A] transition"
            >
              Fermer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
