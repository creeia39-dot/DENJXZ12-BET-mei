/**
 * Utilitaire de partage des pronostics via le Web Share API
 * et fallback presse-papier pour WhatsApp, Telegram, Twitter, etc.
 */

export const OFFICIAL_SITE_URL = 'https://denjxz12bet-pronostics.com';
export const ACTIVE_CLOUD_RUN_URL =
  'https://ais-pre-ykdzem5uksleuxpcxawfkq-163826056348.europe-west2.run.app';

function isLocalOrDevHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host.startsWith('ais-dev-');
}

export function resolvePublicShareUrl(includeSearch = true): string {
  if (typeof window === 'undefined') return `${ACTIVE_CLOUD_RUN_URL}/`;
  const origin = isLocalOrDevHost(window.location.hostname)
    ? ACTIVE_CLOUD_RUN_URL
    : window.location.origin;
  const path = window.location.pathname || '/';
  const search = includeSearch ? window.location.search : '';
  return `${origin}${path}${search}`;
}

export interface FootballSharePayload {
  team1: string;
  team2: string;
  league: string;
  startTime?: string;
  status?: string;
  score?: { t1: number; t2: number; period?: string };
  recommendedBet: string;
  confidencePercent: number;
  odd?: number;
  topExactScore?: { score: string; probPercent: number };
  overUnder?: { label: string; probPercent: number };
  btts?: { recommendation: string; probPercent: number };
  oneXBetId?: string;
}

export interface FifaSharePayload {
  team1: string;
  team2: string;
  leagueName: string;
  startTime?: string;
  status?: string;
  score?: { t1: number; t2: number };
  marketTitle: string;
  predictionTip: string;
  odd: number;
  confidence: number;
  reasoning?: string;
  oneXBetId?: string;
}

/**
 * Construit le texte de partage pour un match de football réel
 */
export function buildFootballShareText(data: FootballSharePayload): { title: string; text: string; url: string } {
  const url = resolvePublicShareUrl(true);
  const title = `⚽ Pronostic IA : ${data.team1} vs ${data.team2}`;

  const statusText =
    data.status === 'LIVE' && data.score
      ? `🔴 EN DIRECT (${data.score.t1} - ${data.score.t2})`
      : data.startTime
      ? `⏰ Coup d'envoi : ${data.startTime}`
      : '📅 Match Programmé';

  let text = `🔥 PRONOSTIC DENJXZ12 AI — L'intelligence du football ⚽et FIFA\n`;
  text += `🏆 ${data.league}\n`;
  text += `⚔️ ${data.team1} vs ${data.team2}\n`;
  text += `${statusText}\n\n`;

  text += `🎯 CONSEIL IA : ${data.recommendedBet}`;
  if (data.odd) {
    text += ` (Cote ~${data.odd.toFixed(2)})`;
  }
  text += `\n`;
  text += `📊 Indice de Confiance : ${data.confidencePercent}%\n`;

  if (data.topExactScore) {
    text += `🔮 Score Exact Probable : ${data.topExactScore.score} (${data.topExactScore.probPercent}%)\n`;
  }

  if (data.overUnder) {
    text += `🥅 Buts : ${data.overUnder.label} (${data.overUnder.probPercent}%)\n`;
  }

  if (data.btts) {
    text += `👥 Les 2 Équipes Marquent : ${data.btts.recommendation} (${data.btts.probPercent}%)\n`;
  }

  if (data.oneXBetId) {
    text += `🏷️ Référence 1xBet : #${data.oneXBetId}\n`;
  }

  text += `\n📲 Découvre tous les pronostics et l'analyse complète ici :`;

  return { title, text, url };
}

/**
 * Construit le texte de partage pour un match FIFA eSports
 */
export function buildFifaShareText(data: FifaSharePayload): { title: string; text: string; url: string } {
  const url = resolvePublicShareUrl(true);
  const title = `🎮 Pronostic FIFA 1xBet : ${data.team1} vs ${data.team2}`;

  const statusText =
    data.status === 'LIVE' && data.score
      ? `🔴 LIVE (${data.score.t1} - ${data.score.t2})`
      : `⏰ Début : ${data.startTime || '24h/24'}`;

  let text = `🎮 PRONOSTIC FIFA eSPORTS · DENJXZ12 AI — L'intelligence du football ⚽et FIFA\n`;
  text += `🏆 ${data.leagueName}\n`;
  text += `⚔️ ${data.team1} vs ${data.team2}\n`;
  text += `${statusText}\n`;

  if (data.oneXBetId) {
    text += `🔢 Match ID 1xBet : #${data.oneXBetId}\n`;
  }
  text += `\n`;

  text += `🎯 MARCHÉ : ${data.marketTitle}\n`;
  text += `💡 PRONOSTIC : ${data.predictionTip}\n`;
  text += `📈 Cote 1xBet : ${data.odd.toFixed(2)} | Confiance : ${data.confidence}%\n`;

  if (data.reasoning) {
    text += `🧠 Analyse IA : ${data.reasoning}\n`;
  }

  text += `\n📲 Plus de pronostics certifiés sur l'app :`;

  return { title, text, url };
}

/**
 * Exécute le partage avec l'API Web Share, avec fallback presse-papier
 */
export async function sharePredictionContent(shareData: {
  title: string;
  text: string;
  url: string;
}): Promise<{ success: boolean; method: 'share' | 'clipboard' | 'aborted' | 'error'; message: string }> {
  const fullTextToShare = `${shareData.text}\n${shareData.url}`;

  // 1. Tenter le Web Share API natif si disponible
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: shareData.title,
        text: shareData.text,
        url: shareData.url,
      });
      return {
        success: true,
        method: 'share',
        message: 'Pronostic partagé avec succès !',
      };
    } catch (err: any) {
      // Si l'utilisateur a simplement fermé la fenêtre de partage (AbortError), ne pas afficher d'erreur
      if (err.name === 'AbortError') {
        return {
          success: false,
          method: 'aborted',
          message: 'Partage annulé.',
        };
      }
      console.warn('Web Share API a échoué, passage au fallback presse-papier :', err);
    }
  }

  // 2. Fallback dans le presse-papier
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(fullTextToShare);
      return {
        success: true,
        method: 'clipboard',
        message: 'Pronostic copié dans le presse-papier ! Vous pouvez le coller sur WhatsApp, Telegram ou X.',
      };
    } else {
      // Fallback ancien navigateur
      const textArea = document.createElement('textarea');
      textArea.value = fullTextToShare;
      textArea.style.position = 'fixed';
      textArea.style.left = '-9999px';
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textArea);
      if (copied) {
        return {
          success: true,
          method: 'clipboard',
          message: 'Pronostic copié dans le presse-papier !',
        };
      }
    }
  } catch (clipErr) {
    console.error('Erreur de copie presse-papier :', clipErr);
  }

  return {
    success: false,
    method: 'error',
    message: 'Impossible de partager le pronostic sur cet appareil.',
  };
}

export interface TelegramPenaltyShareInput {
  matchId: string;
  team1: string;
  team2: string;
  league: string;
  startTime?: string;
  status?: string;
  score?: { t1: number; t2: number; period?: string };
  primaryBet: string;
  primaryConfidence: number;
  primaryOdd?: number;
  penalty: {
    lambdaPenalty: number;
    penaltyYesProb: number;
    penaltyNoProb: number;
    team1PenaltyShare: number;
    team2PenaltyShare: number;
    projectedShotsOnTargetT1: number;
    projectedShotsOnTargetT2: number;
    projectedFoulsT1: number;
    projectedFoulsT2: number;
    recommendation: string;
    confidencePercent: number;
    fairOddYes: number;
    summary?: string;
  };
  oddsVolatility?: {
    isPenaltyAlert?: boolean;
    maxShiftPct?: number;
  };
}

export function buildMatchDeepLinkUrl(matchId: string): string {
  const baseUrl = resolvePublicShareUrl(false);
  try {
    const u = new URL(baseUrl);
    u.searchParams.set('tab', 'home');
    u.searchParams.set('matchId', matchId);
    return u.toString();
  } catch {
    return `${baseUrl.split('?')[0]}?tab=home&matchId=${encodeURIComponent(matchId)}`;
  }
}

export function buildTelegramPenaltyShareSnippet(data: TelegramPenaltyShareInput): {
  text: string;
  deepLinkUrl: string;
  telegramShareUrl: string;
} {
  const deepLinkUrl = buildMatchDeepLinkUrl(data.matchId);
  const statusLine =
    data.status === 'LIVE' && data.score
      ? `🔴 EN DIRECT (${data.score.t1} - ${data.score.t2})`
      : data.status === 'FINISHED' && data.score
      ? `🏁 Score final (${data.score.t1} - ${data.score.t2})`
      : data.startTime
      ? `⏰ Coup d'envoi : ${data.startTime}`
      : '📅 Match à venir';

  const lines: string[] = [
    `⚽ ${data.team1} vs ${data.team2}`,
    `🏆 ${data.league} · ${statusLine}`,
    ``,
    `🚨 PRÉDICTION PENALTY (IA Poisson v5)`,
    `• Verdict : ${data.penalty.recommendation}`,
    `• Penalty OUI : ${data.penalty.penaltyYesProb}% (Cote juste ~${data.penalty.fairOddYes.toFixed(2)}) · NON : ${data.penalty.penaltyNoProb}%`,
    `• Intensité λ = ${data.penalty.lambdaPenalty.toFixed(2)} | Répartition : ${data.team1} ${data.penalty.team1PenaltyShare}% / ${data.team2} ${data.penalty.team2PenaltyShare}%`,
    `• Tirs cadrés projetés : ${data.penalty.projectedShotsOnTargetT1} vs ${data.penalty.projectedShotsOnTargetT2} · Fautes : ${data.penalty.projectedFoulsT1} vs ${data.penalty.projectedFoulsT2}`,
  ];

  if (data.oddsVolatility?.isPenaltyAlert && typeof data.oddsVolatility.maxShiftPct === 'number') {
    lines.push(`• Alerte volatilité des cotes : Δ ${data.oddsVolatility.maxShiftPct}%`);
  }

  lines.push(
    ``,
    `🎯 Pronostic principal : ${data.primaryBet} (${data.primaryConfidence}%${data.primaryOdd ? ` · Cote ${data.primaryOdd.toFixed(2)}` : ''})`,
    `📲 Ouvrir ce match directement dans DENJXZ12 BET :`
  );

  const text = lines.join('\n');
  const telegramShareUrl = `https://t.me/share/url?url=${encodeURIComponent(deepLinkUrl)}&text=${encodeURIComponent(text)}`;

  return { text, deepLinkUrl, telegramShareUrl };
}

export async function copyTextQuietly(content: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(content);
      return true;
    }
    const textArea = document.createElement('textarea');
    textArea.value = content;
    textArea.style.position = 'fixed';
    textArea.style.left = '-9999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textArea);
    return ok;
  } catch {
    return false;
  }
}

