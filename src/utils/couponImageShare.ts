import { GeneratedCoupon } from '../types';
import { getClubLogo } from './clubLogos';
import { computeExactCombinedOdds, UNAVAILABLE_ODD_LABEL } from './oddsVerifier';

export type CouponMatchStatus = 'VALIDÉ' | 'PERDU' | 'EN ATTENTE';

export interface TicketImageItemStatus {
  id: string;
  status: CouponMatchStatus;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let result = text;
  while (result.length > 2 && ctx.measureText(`${result}…`).width > maxWidth) {
    result = result.slice(0, -1);
  }
  return `${result}…`;
}

function getTeamInitials(name: string): string {
  const words = (name || 'EQ')
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return (words[0] || 'EQ').slice(0, 2).toUpperCase();
}

function loadSafeImage(url?: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 1600);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

function drawTeamBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  teamName: string,
  img: HTMLImageElement | null,
  accentColor: string,
  lightMode: boolean = false
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = lightMode ? '#FFFFFF' : '#0F1A33';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = accentColor;
  ctx.stroke();

  if (img) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 3, 0, Math.PI * 2);
    ctx.clip();
    const size = (radius - 3) * 1.75;
    try {
      ctx.drawImage(img, cx - size / 2, cy - size / 2, size, size);
      ctx.restore();
      return;
    } catch {
      // Fallback vers initiales si canvas tainted
    }
  }

  ctx.fillStyle = lightMode ? '#0F2957' : '#E2E8F0';
  ctx.font = 'bold 15px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(getTeamInitials(teamName), cx, cy + 1);
  ctx.restore();
}

export async function renderCouponTicketImageBlob(params: {
  coupon: GeneratedCoupon;
  stake: number;
  selectedBookmaker: '1xBet' | 'PariPesa';
  ticketNumber: string;
  itemStatuses: Map<string, CouponMatchStatus>;
}): Promise<Blob> {
  const { coupon, stake, selectedBookmaker, ticketNumber, itemStatuses } = params;
  const items = coupon.items || [];
  const totalMatches = items.length;
  const combinedCheck = computeExactCombinedOdds(items, coupon.totalOdds);
  const totalOddsDisplay = combinedCheck.valid ? combinedCheck.formatted : UNAVAILABLE_ODD_LABEL;
  const potentialWin =
    combinedCheck.valid && combinedCheck.totalOdds !== null
      ? Math.round(stake * combinedCheck.totalOdds)
      : null;

  const isCouponValidated =
    items.length > 0 && items.every((it) => (itemStatuses.get(it.id) || 'EN ATTENTE') === 'VALIDÉ');
  const hasLostItem = items.some((it) => itemStatuses.get(it.id) === 'PERDU');
  const isPendingTheme = !isCouponValidated && !hasLostItem;

  const width = 1080;
  const paddingX = isPendingTheme ? 38 : 56;
  const innerWidth = width - paddingX * 2;
  const cardHeight = isPendingTheme ? 164 : 148;
  const cardGap = isPendingTheme ? 16 : 18;
  const headerHeight = isPendingTheme ? 172 : 232;
  const summaryHeight = isPendingTheme ? 132 : 196;
  const footerHeight = isPendingTheme ? 156 : 190;
  const height =
    headerHeight +
    Math.max(1, totalMatches) * (cardHeight + cardGap) +
    summaryHeight +
    footerHeight +
    (isPendingTheme ? 24 : 64);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexte graphique indisponible');
  }

  // Préchargement léger des logos (non bloquant si CORS refuse)
  const logoPairs = await Promise.all(
    items.map(async (it) => {
      const l1 = it.match.team1Logo || getClubLogo(it.match.team1);
      const l2 = it.match.team2Logo || getClubLogo(it.match.team2);
      const [img1, img2] = await Promise.all([loadSafeImage(l1), loadSafeImage(l2)]);
      return { img1, img2 };
    })
  );

  const code1x = coupon.bookingCode1xBet || (coupon.bookmaker === '1xBet' ? coupon.bookingCode : '');
  const codePP = coupon.bookingCodePariPesa || (coupon.bookmaker === 'PariPesa' ? coupon.bookingCode : '');
  const primaryCode =
    selectedBookmaker === 'PariPesa'
      ? codePP || code1x
      : code1x || codePP;

  if (isPendingTheme) {
    const cardPad = 24;
    const matchBoxHeight = 204;
    const matchGap = 16;
    const bannerH = 98;
    const ticketStripH = 74;
    const codeStripH = 76;
    const sumStripH = 92;
    const footBarH = 56;
    const whiteCardH =
      ticketStripH +
      codeStripH +
      16 +
      Math.max(1, totalMatches) * (matchBoxHeight + matchGap) +
      sumStripH +
      36;
    const totalPendingHeight = 36 + bannerH + whiteCardH + footBarH + 44;

    canvas.height = totalPendingHeight;

    // 1. Fond Stade Bleu Nuit Profond
    const bgGrad = ctx.createLinearGradient(0, 0, 0, totalPendingHeight);
    bgGrad.addColorStop(0, '#020817');
    bgGrad.addColorStop(0.45, '#081736');
    bgGrad.addColorStop(1, '#040E24');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, totalPendingHeight);

    const stadiumGlow = ctx.createRadialGradient(width / 2, 110, 30, width / 2, 110, 580);
    stadiumGlow.addColorStop(0, 'rgba(14, 165, 233, 0.34)');
    stadiumGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = stadiumGlow;
    ctx.fillRect(0, 0, width, 460);

    // 2. Cadre extérieur Bleu Lumineux
    const outerX = paddingX - 8;
    const outerY = 20;
    const outerW = innerWidth + 16;
    const outerH = totalPendingHeight - 40;
    drawRoundedRect(ctx, outerX, outerY, outerW, outerH, 36);
    const frameGrad = ctx.createLinearGradient(outerX, outerY, outerX, outerY + outerH);
    frameGrad.addColorStop(0, '#38BDF8');
    frameGrad.addColorStop(0.5, '#0EA5E9');
    frameGrad.addColorStop(1, '#1D4ED8');
    ctx.fillStyle = frameGrad;
    ctx.fill();
    ctx.strokeStyle = '#93C5FD';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // 3. Bannière haute Bleu Nuit / Bleu Lumineux avec Titre + Ballon
    const banX = outerX + 6;
    const banY = outerY + 6;
    const banW = outerW - 12;
    drawRoundedRect(ctx, banX, banY, banW, bannerH, 30);
    const banGrad = ctx.createLinearGradient(banX, banY, banX + banW, banY + bannerH);
    banGrad.addColorStop(0, '#0B204A');
    banGrad.addColorStop(0.55, '#0EA5E9');
    banGrad.addColorStop(1, '#1D4ED8');
    ctx.fillStyle = banGrad;
    ctx.fill();

    // Icône Ticket + Titre
    drawRoundedRect(ctx, banX + 26, banY + 28, 46, 34, 8);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.fillStyle = '#0EA5E9';
    ctx.fillRect(banX + 36, banY + 42, 26, 6);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '900 30px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(truncateText(ctx, coupon.title.toUpperCase(), banW - 220), banX + 88, banY + 52);

    ctx.font = '700 15px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#E0F2FE';
    ctx.fillText(`DENJXZ12 BET  ·  ${totalMatches} Sélection${totalMatches > 1 ? 's' : ''}`, banX + 88, banY + 78);

    // Ballon décoratif à droite
    ctx.save();
    ctx.beginPath();
    ctx.arc(banX + banW - 58, banY + 52, 36, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#0B204A';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(banX + banW - 58, banY + 52, 12, 0, Math.PI * 2);
    ctx.fillStyle = '#0F172A';
    ctx.fill();
    ctx.restore();

    // 4. Corps Blanc Nacré du Ticket
    const whiteX = outerX + 6;
    const whiteY = banY + bannerH - 8;
    const whiteW = outerW - 12;
    drawRoundedRect(ctx, whiteX, whiteY, whiteW, whiteCardH, 28);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    let cursorY = whiteY + 20;

    // En-tête TICKET UNIQUE + Badge EN ATTENTE
    ctx.textAlign = 'left';
    ctx.font = '800 14px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.fillText('TICKET UNIQUE', whiteX + cardPad, cursorY + 18);

    ctx.font = '900 28px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#020617';
    ctx.fillText(ticketNumber, whiteX + cardPad, cursorY + 50);

    const waitW = 248;
    const waitH = 48;
    const waitX = whiteX + whiteW - cardPad - waitW;
    const waitY = cursorY + 6;
    drawRoundedRect(ctx, waitX, waitY, waitW, waitH, 24);
    ctx.fillStyle = '#FEF3C7';
    ctx.fill();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(waitX + 30, waitY + 24, 12, 0, Math.PI * 2);
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(waitX + 30, waitY + 17);
    ctx.lineTo(waitX + 30, waitY + 24);
    ctx.lineTo(waitX + 36, waitY + 27);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '900 19px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#D97706';
    ctx.fillText('EN ATTENTE', waitX + 142, waitY + 31);

    cursorY += ticketStripH;

    // Barre CODE 1XBET / PARIPESA toujours visible
    const cBoxX = whiteX + cardPad;
    const cBoxW = whiteW - cardPad * 2;
    drawRoundedRect(ctx, cBoxX, cursorY, cBoxW, codeStripH - 12, 16);
    ctx.fillStyle = code1x || codePP ? '#EFF6FF' : '#F8FAFC';
    ctx.fill();
    ctx.strokeStyle = code1x || codePP ? '#38BDF8' : '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.font = '800 13px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#1D4ED8';
    ctx.fillText(`CODE ${selectedBookmaker.toUpperCase()}`, cBoxX + 18, cursorY + 24);

    ctx.font = '900 24px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#020617';
    ctx.fillText(
      primaryCode ? primaryCode : 'À saisir sur 1xBet (sélections prêtes)',
      cBoxX + 18,
      cursorY + 52
    );

    if (code1x && codePP) {
      ctx.textAlign = 'right';
      ctx.font = '800 14px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = '#0B204A';
      ctx.fillText(`1xBet: ${code1x}  |  PariPesa: ${codePP}`, cBoxX + cBoxW - 18, cursorY + 42);
    }

    cursorY += codeStripH;

    // 5. Cartes Matchs style Maquette (Logo 1 — VS Bleu — Logo 2 + Bande Azur Ligue + Pill Pronostic)
    items.forEach((it, index) => {
      const pair = logoPairs[index] || { img1: null, img2: null };
      const mX = whiteX + cardPad;
      const mW = whiteW - cardPad * 2;

      drawRoundedRect(ctx, mX, cursorY, mW, matchBoxHeight - 38, 20);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Team 1
      drawTeamBadge(ctx, mX + 160, cursorY + 48, 34, it.match.team1, pair.img1, '#0EA5E9', true);
      ctx.textAlign = 'center';
      ctx.font = '900 20px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#0F172A';
      ctx.fillText(truncateText(ctx, it.match.team1, 280), mX + 160, cursorY + 106);

      // VS Bleu Lumineux Italique + Swoosh
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = 'italic 900 36px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#0EA5E9';
      ctx.fillText('VS', mX + mW / 2, cursorY + 62);

      ctx.strokeStyle = '#0EA5E9';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(mX + mW / 2 - 42, cursorY + 86);
      ctx.lineTo(mX + mW / 2 + 12, cursorY + 72);
      ctx.lineTo(mX + mW / 2 + 38, cursorY + 44);
      ctx.stroke();
      ctx.restore();

      // Team 2
      drawTeamBadge(ctx, mX + mW - 160, cursorY + 48, 34, it.match.team2, pair.img2, '#0EA5E9', true);
      ctx.textAlign = 'center';
      ctx.font = '900 20px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#0F172A';
      ctx.fillText(truncateText(ctx, it.match.team2, 280), mX + mW - 160, cursorY + 106);

      // Bande Azur Ligue
      const bandY = cursorY + 124;
      drawRoundedRect(ctx, mX + 2, bandY, mW - 4, 38, 14);
      ctx.fillStyle = '#E0F2FE';
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.font = '800 17px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#0B204A';
      const timeSuffix = it.match.startTime ? `  ·  ${it.match.startTime}` : '';
      ctx.fillText(
        truncateText(ctx, `⚽  ${it.match.league || 'Football'}${timeSuffix}`, mW - 40),
        mX + mW / 2,
        bandY + 25
      );

      // Pill Pronostic + Cote centrée
      const pillLabel = `${it.selectedBet}  ·  ${Number(it.odd).toFixed(2)}`;
      ctx.font = '900 18px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
      const pillW = Math.min(mW - 24, Math.max(200, ctx.measureText(pillLabel).width + 56));
      const pillX = mX + (mW - pillW) / 2;
      const pillY = cursorY + 170;
      drawRoundedRect(ctx, pillX, pillY, pillW, 34, 17);
      ctx.fillStyle = '#EFF6FF';
      ctx.fill();
      ctx.strokeStyle = '#7DD3FC';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#0369A1';
      ctx.fillText(truncateText(ctx, pillLabel, pillW - 24), pillX + pillW / 2, pillY + 23);

      cursorY += matchBoxHeight + matchGap;
    });

    // 6. Barre Résumé Cote / Mise / Gain
    const sX = whiteX + cardPad;
    const sW = whiteW - cardPad * 2;
    drawRoundedRect(ctx, sX, cursorY, sW, sumStripH, 18);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    const cols = [
      { k: 'MATCHS', v: String(totalMatches), c: '#0F172A' },
      { k: 'COTE TOTALE', v: totalOddsDisplay, c: combinedCheck.valid ? '#0284C7' : '#64748B' },
      { k: 'MISE', v: `${stake.toLocaleString('fr-FR')} F`, c: '#0F172A' },
      { k: 'GAIN POTENTIEL', v: potentialWin !== null ? `${potentialWin.toLocaleString('fr-FR')} F` : 'N/A', c: '#1D4ED8' },
    ];
    const cw = sW / 4;
    cols.forEach((col, i) => {
      const cx = sX + cw * i + cw / 2;
      ctx.textAlign = 'center';
      ctx.font = '800 12px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#64748B';
      ctx.fillText(col.k, cx, cursorY + 32);
      ctx.font = '900 24px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = col.c;
      ctx.fillText(truncateText(ctx, col.v, cw - 16), cx, cursorY + 68);
    });

    // 7. Pied de carte Telegram
    const footY = whiteY + whiteCardH + 10;
    drawRoundedRect(ctx, whiteX, footY, whiteW, footBarH, 18);
    ctx.fillStyle = '#061329';
    ctx.fill();
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = '800 16px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(
      'DENJXZ12 BET  ·  https://t.me/denjxz15  ·  Analyses & Coupons Officiels',
      width / 2,
      footY + 34
    );

    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Impossible de générer le PNG'));
        },
        'image/png',
        1.0
      );
    });
  }

  const isCouponLost = !isCouponValidated && hasLostItem;

  // 1. Fond principal (Noir & Vert Lumineux si validé, Noir & Rouge Lumineux si perdu)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  if (isCouponValidated) {
    bgGrad.addColorStop(0, '#020B05');
    bgGrad.addColorStop(0.5, '#062E11');
    bgGrad.addColorStop(1, '#031A09');
  } else if (isCouponLost) {
    bgGrad.addColorStop(0, '#0B0204');
    bgGrad.addColorStop(0.5, '#2A060B');
    bgGrad.addColorStop(1, '#120305');
  } else {
    bgGrad.addColorStop(0, '#040814');
    bgGrad.addColorStop(0.5, '#081126');
    bgGrad.addColorStop(1, '#040711');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Halo lumineux discret en haut
  const glow = ctx.createRadialGradient(width / 2, 110, 20, width / 2, 110, 520);
  glow.addColorStop(
    0,
    isCouponValidated
      ? 'rgba(34, 255, 68, 0.34)'
      : isCouponLost
      ? 'rgba(255, 46, 67, 0.32)'
      : 'rgba(0, 102, 255, 0.22)'
  );
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, 460);

  // Cadre extérieur
  drawRoundedRect(ctx, 20, 20, width - 40, height - 40, 34);
  ctx.strokeStyle = isCouponValidated
    ? '#22FF44'
    : isCouponLost
    ? '#FF2E43'
    : 'rgba(59, 130, 246, 0.28)';
  ctx.lineWidth = isCouponValidated || isCouponLost ? 3 : 2;
  ctx.stroke();

  // 2. En-tête Premium DENJXZ12 BET + Grand Pill COUPON VALIDÉ / COUPON PERDU
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.font = '900 44px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('DENJXZ12', paddingX, 82);
  const brandWidth = ctx.measureText('DENJXZ12 ').width;
  ctx.fillStyle = isCouponValidated ? '#22FF44' : isCouponLost ? '#FF3B4E' : '#38BDF8';
  ctx.fillText('BET', paddingX + brandWidth, 82);

  // Grand Pill COUPON VALIDÉ / COUPON PERDU en haut droite
  const bannerPillW = 420;
  const bannerPillH = 58;
  const bannerPillX = width - paddingX - bannerPillW;
  const bannerPillY = 42;
  drawRoundedRect(ctx, bannerPillX, bannerPillY, bannerPillW, bannerPillH, 29);
  const bPillGrad = ctx.createLinearGradient(0, bannerPillY, 0, bannerPillY + bannerPillH);
  if (isCouponValidated) {
    bPillGrad.addColorStop(0, '#16A34A');
    bPillGrad.addColorStop(1, '#064E3B');
  } else if (isCouponLost) {
    bPillGrad.addColorStop(0, '#DC2626');
    bPillGrad.addColorStop(1, '#7F1D1D');
  } else {
    bPillGrad.addColorStop(0, '#1D4ED8');
    bPillGrad.addColorStop(1, '#0F2957');
  }
  ctx.fillStyle = bPillGrad;
  ctx.fill();
  ctx.strokeStyle = isCouponValidated ? '#22FF44' : isCouponLost ? '#FF2E43' : '#60A5FA';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = '900 26px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(
    isCouponValidated ? '✓ COUPON VALIDÉ' : isCouponLost ? '✕ COUPON PERDU' : 'BILAN TICKET',
    bannerPillX + bannerPillW / 2,
    bannerPillY + 38
  );

  // Subtitle & Title
  ctx.textAlign = 'left';
  ctx.font = '800 22px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText(truncateText(ctx, coupon.title.toUpperCase(), innerWidth - 280), paddingX, 134);

  const dateText = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  ctx.font = '700 17px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillStyle = isCouponValidated ? '#BBF7D0' : isCouponLost ? '#FECDD3' : '#94A3B8';
  ctx.fillText(
    `${dateText}  ·  Ticket ${ticketNumber}  ·  ${coupon.items.length > 1 ? 'TICKET COMBINÉ' : 'TICKET SIMPLE'}`,
    paddingX,
    168
  );

  // Ligne séparatrice
  ctx.beginPath();
  ctx.moveTo(paddingX, 198);
  ctx.lineTo(width - paddingX, 198);
  ctx.strokeStyle = isCouponValidated
    ? 'rgba(34, 255, 68, 0.55)'
    : isCouponLost
    ? 'rgba(255, 46, 67, 0.55)'
    : 'rgba(59, 130, 246, 0.22)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 3. Cartes individuelles : Surface blanche haute lisibilité + Score EN GROS AU MILIEU sur fond vert/rouge
  let cursorY = headerHeight;
  items.forEach((it, index) => {
    const status = itemStatuses.get(it.id) || 'EN ATTENTE';
    const isItemWon = status === 'VALIDÉ';
    const isItemLost = status === 'PERDU';
    const pair = logoPairs[index] || { img1: null, img2: null };

    drawRoundedRect(ctx, paddingX, cursorY, innerWidth, cardHeight, 22);
    const wCardGrad = ctx.createLinearGradient(0, cursorY, 0, cursorY + cardHeight);
    wCardGrad.addColorStop(0, '#FFFFFF');
    wCardGrad.addColorStop(1, isItemWon ? '#ECFDF5' : isItemLost ? '#FFF1F2' : '#F8FAFC');
    ctx.fillStyle = wCardGrad;
    ctx.fill();
    ctx.strokeStyle = isItemWon ? '#22C55E' : isItemLost ? '#EF4444' : '#60A5FA';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Championnat en haut gauche
    ctx.textAlign = 'left';
    ctx.font = '800 14px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#0F2957';
    const leagueLabel = (it.match.league || 'Football').toUpperCase();
    ctx.fillText(truncateText(ctx, leagueLabel, innerWidth - 260), paddingX + 24, cursorY + 26);

    // Logos + Équipe 1 + GROS SCORE AU MILIEU (FOND VERT / ROUGE) + Équipe 2
    const ringCol = isItemWon ? '#16A34A' : isItemLost ? '#DC2626' : '#2563EB';
    drawTeamBadge(ctx, paddingX + 46, cursorY + 68, 25, it.match.team1, pair.img1, ringCol, true);
    ctx.textAlign = 'left';
    ctx.font = '900 22px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#050C07';
    ctx.fillText(truncateText(ctx, it.match.team1, 210), paddingX + 82, cursorY + 75);

    const scoreNum =
      it.match.score && typeof it.match.score.t1 === 'number' && typeof it.match.score.t2 === 'number'
        ? `${it.match.score.t1} : ${it.match.score.t2}`
        : isItemWon
        ? '✓'
        : isItemLost
        ? '✕'
        : '— : —';

    const scW = 132;
    const scH = 48;
    const scX = paddingX + 312;
    const scY = cursorY + 44;
    drawRoundedRect(ctx, scX, scY, scW, scH, 14);
    ctx.fillStyle = isItemWon ? '#16A34A' : isItemLost ? '#DC2626' : '#1D4ED8';
    ctx.fill();
    ctx.strokeStyle = isItemWon ? '#86EFAC' : isItemLost ? '#FCA5A5' : '#93C5FD';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '900 30px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(scoreNum, scX + scW / 2, scY + 34);

    ctx.textAlign = 'right';
    ctx.font = '900 22px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#050C07';
    ctx.fillText(truncateText(ctx, it.match.team2, 200), paddingX + 706, cursorY + 75);
    drawTeamBadge(ctx, paddingX + 742, cursorY + 68, 25, it.match.team2, pair.img2, ringCol, true);

    // Cote individuelle verte / rouge à droite
    const oddW = 138;
    const oddH = 88;
    const oddX = width - paddingX - oddW - 18;
    const oddY = cursorY + 34;
    drawRoundedRect(ctx, oddX, oddY, oddW, oddH, 16);
    ctx.fillStyle = isItemWon ? '#16A34A' : isItemLost ? '#DC2626' : '#1D4ED8';
    ctx.fill();
    ctx.strokeStyle = isItemWon ? '#4ADE80' : isItemLost ? '#FDA4AF' : '#60A5FA';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '800 15px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Cote', oddX + oddW / 2, oddY + 26);
    ctx.font = '900 34px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(Number(it.odd).toFixed(2), oddX + oddW / 2, oddY + 68);

    // Ligne Pronostic + Verdict en bas de carte
    ctx.textAlign = 'left';
    ctx.font = '900 18px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#050C07';
    const verdictSuffix = isItemWon ? '  |  VALIDÉ' : isItemLost ? '  |  PERDU' : '';
    ctx.fillText(
      truncateText(ctx, `${isItemWon ? '✓' : isItemLost ? '✕' : '•'} Pronostic : ${it.selectedBet}${verdictSuffix}`, oddX - paddingX - 36),
      paddingX + 24,
      cursorY + 128
    );

    cursorY += cardHeight + cardGap;
  });

  // 4. Résumé du combiné (Matchs, Cote Totale, Mise, Statut)
  cursorY += 12;
  drawRoundedRect(ctx, paddingX, cursorY, innerWidth, 168, 24);
  ctx.fillStyle = isCouponValidated ? '#05240D' : isCouponLost ? '#1D0609' : '#09142B';
  ctx.fill();
  ctx.strokeStyle = isCouponValidated
    ? '#22FF44'
    : isCouponLost
    ? '#FF2E43'
    : 'rgba(0, 102, 255, 0.45)';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  const colW = innerWidth / 4;
  const metrics = [
    { label: 'MATCHS', value: String(totalMatches), color: '#E2E8F0' },
    {
      label: 'COTE TOTALE',
      value: totalOddsDisplay,
      color: isCouponValidated ? '#FACC15' : isCouponLost ? '#FF6B7A' : '#38BDF8',
    },
    { label: 'MISE', value: `${stake.toLocaleString('fr-FR')} F`, color: '#FFFFFF' },
    {
      label: isCouponValidated
        ? 'GAIN CONFIRMÉ'
        : isCouponLost
        ? 'STATUT PERDU'
        : 'GAIN POTENTIEL',
      value: isCouponValidated
        ? potentialWin !== null
          ? `${potentialWin.toLocaleString('fr-FR')} F`
          : 'N/A'
        : isCouponLost
        ? 'PERDU'
        : potentialWin !== null
        ? `${potentialWin.toLocaleString('fr-FR')} F`
        : 'N/A',
      color: isCouponValidated ? '#39FF5A' : isCouponLost ? '#FF4D5E' : '#10B981',
    },
  ];

  metrics.forEach((m, i) => {
    const colCenterX = paddingX + colW * i + colW / 2;
    if (i > 0) {
      ctx.beginPath();
      ctx.moveTo(paddingX + colW * i, cursorY + 34);
      ctx.lineTo(paddingX + colW * i, cursorY + 134);
      ctx.strokeStyle = isCouponValidated
        ? 'rgba(34, 255, 68, 0.25)'
        : isCouponLost
        ? 'rgba(255, 46, 67, 0.25)'
        : 'rgba(148, 163, 184, 0.18)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.font = '700 15px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillStyle = isCouponValidated ? '#BBF7D0' : isCouponLost ? '#FECDD3' : '#94A3B8';
    ctx.fillText(m.label, colCenterX, cursorY + 56);

    ctx.font = '900 30px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = m.color;
    ctx.fillText(truncateText(ctx, m.value, colW - 22), colCenterX, cursorY + 114);
  });

  // 5. Bas de l'image : Code du coupon en évidence
  cursorY += 190;

  drawRoundedRect(ctx, paddingX, cursorY, innerWidth, 138, 22);
  const footGrad = ctx.createLinearGradient(paddingX, cursorY, width - paddingX, cursorY);
  if (isCouponValidated) {
    footGrad.addColorStop(0, '#061509');
    footGrad.addColorStop(1, '#0B2711');
  } else if (isCouponLost) {
    footGrad.addColorStop(0, '#180608');
    footGrad.addColorStop(1, '#28090D');
  } else {
    footGrad.addColorStop(0, '#071635');
    footGrad.addColorStop(1, '#0C2454');
  }
  ctx.fillStyle = footGrad;
  ctx.fill();
  ctx.strokeStyle = isCouponValidated
    ? '#22FF44'
    : isCouponLost
    ? '#FF2E43'
    : primaryCode
    ? '#38BDF8'
    : 'rgba(59, 130, 246, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = '800 16px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = isCouponValidated ? '#39FF5A' : isCouponLost ? '#FF4D5E' : '#38BDF8';
  ctx.fillText(
    primaryCode
      ? `CODE DU COUPON (${selectedBookmaker.toUpperCase()})`
      : 'RÉFÉRENCE TICKET DENJXZ12 BET',
    paddingX + 28,
    cursorY + 46
  );

  ctx.font = '600 17px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#CBD5E1';
  const secondaryLine =
    code1x && codePP
      ? `1xBet : ${code1x}   ·   PariPesa : ${codePP}`
      : primaryCode
      ? `Ticket : ${ticketNumber}   ·   Prêt à charger sur ${selectedBookmaker}`
      : `À saisir sur ${selectedBookmaker} · Lier le code bookmaker après validation`;
  ctx.fillText(truncateText(ctx, secondaryLine, innerWidth - 360), paddingX + 28, cursorY + 88);

  // Code box right
  const codeValue = primaryCode || ticketNumber;
  const codeBoxW = 300;
  const codeBoxH = 82;
  const codeBoxX = width - paddingX - codeBoxW - 24;
  const codeBoxY = cursorY + 28;
  drawRoundedRect(ctx, codeBoxX, codeBoxY, codeBoxW, codeBoxH, 16);
  ctx.fillStyle = isCouponValidated ? '#16A34A' : isCouponLost ? '#DC2626' : '#0066FF';
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.font = '900 32px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(
    truncateText(ctx, codeValue, codeBoxW - 24),
    codeBoxX + codeBoxW / 2,
    codeBoxY + 52
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Impossible de générer le PNG'));
      },
      'image/png',
      1.0
    );
  });
}

export async function shareOrDownloadCouponImage(params: {
  coupon: GeneratedCoupon;
  stake: number;
  selectedBookmaker: '1xBet' | 'PariPesa';
  ticketNumber: string;
  itemStatuses: Map<string, CouponMatchStatus>;
  forceDownloadOnly?: boolean;
}): Promise<'shared' | 'downloaded'> {
  const blob = await renderCouponTicketImageBlob(params);
  const codeRef =
    params.coupon.bookingCode1xBet ||
    params.coupon.bookingCodePariPesa ||
    params.coupon.bookingCode ||
    params.ticketNumber;
  const fileName = `DENJXZ12-Ticket-${codeRef}.png`;

  if (!params.forceDownloadOnly && typeof navigator !== 'undefined' && navigator.share) {
    try {
      const file = new File([blob], fileName, { type: 'image/png' });
      const canShareFiles =
        typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
      if (canShareFiles) {
        const sharedOdds = computeExactCombinedOdds(params.coupon.items || [], params.coupon.totalOdds);
        await navigator.share({
          title: `DENJXZ12 BET · ${params.coupon.title}`,
          text: `Ticket ${params.ticketNumber} · Cote totale ${sharedOdds.formatted}`,
          files: [file],
        });
        return 'shared';
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return 'downloaded';
}
