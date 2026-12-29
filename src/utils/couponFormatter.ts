import { CouponItem, GeneratedCoupon, TelegramMatchOutcome } from '../types';
import { computeExactCombinedOdds, formatRealOddDisplay, UNAVAILABLE_ODD_LABEL } from './oddsVerifier';

export interface EvaluatedFormatItem {
  item: CouponItem;
  status?: TelegramMatchOutcome;
  scoreLabel?: string;
}

const KEYCAP_NUMBERS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];

function getNumberEmoji(index: number): string {
  return KEYCAP_NUMBERS[index] || `${index + 1}️⃣`;
}

export function formatTimeHhMm(rawTime?: string): string {
  const clean = (rawTime || '').trim();
  if (!clean) return 'À venir';
  const match = /^(\d{1,2}):(\d{2})/.exec(clean);
  if (match) {
    return `${match[1].padStart(2, '0')}h${match[2]}`;
  }
  return clean;
}

function escapeHtmlSafe(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatResultBadge(status?: TelegramMatchOutcome): string {
  switch (status) {
    case 'VALIDÉ':
      return 'GAGNÉ ✅';
    case 'PERDU':
      return 'PERDU ❌';
    case 'EN_COURS':
      return 'EN ATTENTE ⏳';
    case 'ANNULÉ':
      return 'ANNULÉ ⚪';
    default:
      return 'EN ATTENTE ⏳';
  }
}

export interface FormatCouponOptions {
  coupon: GeneratedCoupon;
  evaluatedItems?: EvaluatedFormatItem[];
  mode?: 'COUPON' | 'RESULT';
  slotBannerText?: string;
  ticketNumber?: string;
  summaryStatus?: TelegramMatchOutcome;
  html?: boolean;
}

/**
 * Formate tout coupon DENJXZ12 BET exactement selon le modèle officiel :
 * En-tête session, numéro de ticket, liste numérotée (1️⃣ ...),
 * ligue & heure, pronostic, cote, confiance estimée, statut (EN ATTENTE / GAGNÉ / PERDU),
 * récapitulatif et pied de page.
 */
export function formatCouponExactText(params: FormatCouponOptions): string {
  const {
    coupon,
    evaluatedItems,
    mode = 'COUPON',
    slotBannerText,
    ticketNumber,
    summaryStatus,
    html = false,
  } = params;

  const esc = (v: string) => (html ? escapeHtmlSafe(v) : v);
  const bold = (v: string) => (html ? `<b>${v}</b>` : v);
  const code = (v: string) => (html ? `<code>${v}</code>` : v);

  const rows: EvaluatedFormatItem[] =
    evaluatedItems && evaluatedItems.length > 0
      ? evaluatedItems
      : coupon.items.map((item) => ({ item }));

  const resolveSessionBadge = (): { emoji: string; label: string; shortName: string } => {
    const idLower = (coupon.id || '').toLowerCase();
    const bannerUpper = (slotBannerText || '').toUpperCase();
    if (
      coupon.sessionCategory === 'SEGA' ||
      idLower.startsWith('coupon-sega-') ||
      coupon.categoryKey === 'SEGA'
    ) {
      return {
        emoji: '🕹️',
        label: 'CATÉGORIE : SEGA FOOTBALL',
        shortName: 'SEGA FOOTBALL',
      };
    }
    if (
      coupon.sessionCategory === 'FIFA' ||
      idLower.startsWith('coupon-fifa-') ||
      coupon.categoryKey === 'FIFA'
    ) {
      return {
        emoji: '🎮',
        label: 'CATÉGORIE : FIFA E-SPORTS',
        shortName: 'FIFA E-SPORTS',
      };
    }
    if (bannerUpper.includes('17H00') || idLower.includes('pronostics-soir')) {
      return {
        emoji: '🌙',
        label: 'SESSION 17H00 : PRONOSTICS DU SOIR',
        shortName: 'PRONOSTICS DU SOIR',
      };
    }
    if (bannerUpper.includes('12H00') || idLower.includes('coupon-du-jour')) {
      return {
        emoji: '🎟️',
        label: 'SESSION 12H00 : COUPON DU JOUR',
        shortName: 'COUPON DU JOUR',
      };
    }
    if (bannerUpper.includes('09H00') || idLower.includes('pronostics-football') || idLower.includes('football-reel')) {
      return {
        emoji: '⚽',
        label: 'SESSION 09H00 : PRONOSTICS FOOTBALL RÉEL',
        shortName: 'FOOTBALL RÉEL',
      };
    }
    if (bannerUpper.includes('07H00') || idLower.includes('selection-du-jour')) {
      return {
        emoji: '☀️',
        label: 'SESSION 07H00 : SÉLECTION DU JOUR',
        shortName: 'SÉLECTION DU JOUR',
      };
    }
    return {
      emoji: '⚽',
      label: 'CATÉGORIE : FOOTBALL RÉEL',
      shortName: 'FOOTBALL RÉEL',
    };
  };

  const sessionMeta = resolveSessionBadge();
  const resolvedTicket = ticketNumber || coupon.ticketNumber || `DXZ-${coupon.id.slice(-6).toUpperCase()}`;
  const headline = (slotBannerText || coupon.title || sessionMeta.shortName).toUpperCase();
  const subHeader =
    mode === 'RESULT'
      ? summaryStatus === 'VALIDÉ'
        ? `✅ BILAN ${sessionMeta.shortName} – GAGNÉ`
        : summaryStatus === 'PERDU'
        ? `❌ BILAN ${sessionMeta.shortName} – PERDU`
        : `📊 BILAN OFFICIEL – ${sessionMeta.shortName}`
      : `📊 SÉLECTIONS ${sessionMeta.shortName} – DENJXZ12 BET`;

  const lines: string[] = [
    `${sessionMeta.emoji} ${bold(esc(sessionMeta.label))}`,
    `🔥 ${bold(esc(headline))}`,
    esc(subHeader),
    ``,
    `🎟️ Ticket N° : ${code(esc(resolvedTicket))}`,
    `⚽ Nombre de matchs : ${rows.length}`,
    `📌 Statut : ${bold(esc(mode === 'RESULT' ? formatResultBadge(summaryStatus) : 'EN ATTENTE ⏳'))}`,
    ``,
    `━━━━━━━━━━━━━━`,
    ``,
  ];

  rows.forEach((ev, idx) => {
    const it = ev.item;
    const m = it.match;
    const numEmoji = getNumberEmoji(idx);
    const teamsLine = `${numEmoji} ${esc(m.team1)} 🆚 ${esc(m.team2)}${ev.scoreLabel ? ` (${esc(ev.scoreLabel)})` : ''}`;
    const leagueName = m.league || 'Football';
    const timeLabel = formatTimeHhMm(m.startTime);
    const conf = Math.round(
      Number(it.confidence || m.prediction?.confidence || coupon.confidencePercent || 85)
    );
    const resultTag = mode === 'RESULT' ? formatResultBadge(ev.status) : 'EN ATTENTE ⏳';

    lines.push(
      html ? bold(teamsLine) : teamsLine,
      `🏆 ${esc(leagueName)} · 🕒 ${esc(timeLabel)}`,
      ``,
      `🎯 Pronostic : ${bold(esc(it.selectedBet))} · ${esc(resultTag)}`,
      `📈 Cote : ${bold(
        it.isRealOddVerified !== false && it.odd !== null && Number(it.odd) > 1
          ? `${formatRealOddDisplay(it.odd)}${it.bookmaker ? ` (${esc(it.bookmaker)})` : ''}`
          : UNAVAILABLE_ODD_LABEL
      )}`,
      `🔒 Confiance estimée : ${conf}%`,
      ``
    );
  });

  const code1x =
    coupon.bookingCode1xBet || (coupon.bookmaker === '1xBet' ? coupon.bookingCode : '');
  const codePP =
    coupon.bookingCodePariPesa || (coupon.bookmaker === 'PariPesa' ? coupon.bookingCode : '');
  const verifiedCombined = computeExactCombinedOdds(coupon.items || [], coupon.totalOdds);

  lines.push(
    `━━━━━━━━━━━━━━`,
    ``,
    `💎 ${bold('RÉCAPITULATIF DU TICKET')}`,
    ``,
    `🎯 Cote totale vérifiée : ${bold(verifiedCombined.formatted)}${verifiedCombined.formula ? ` (${verifiedCombined.formula})` : ''}`,
    `⚽ Matchs sélectionnés : ${rows.length}`
  );

  lines.push(
    `🏁 Statut officiel : ${bold(esc(mode === 'RESULT' ? formatResultBadge(summaryStatus) : 'EN ATTENTE ⏳'))}`
  );
  if (code1x) {
    lines.push(`🔵 Code 1xBet : ${code(esc(code1x))}`);
  }
  if (codePP) {
    lines.push(`🔴 Code PariPesa : ${code(esc(codePP))}`);
  }

  lines.push(
    ``,
    `⚠️ Les pourcentages sont des estimations du modèle, pas des garanties de victoire.`,
    ``,
    `━━━━━━━━━━━━━━`,
    ``,
    `📲 REJOIGNEZ l'IA DENJXZ12 BET 🔥`,
    `📊 Des analyses football régulières.`,
    `🎯 Des sélections étudiées avant chaque rencontre.`,
    ``,
    `🤝 Jouez toujours de manière responsable.`
  );

  return lines.join('\n');
}
