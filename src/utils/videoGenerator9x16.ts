import { OPENING_LOGO_SRC } from '../components/OpeningSplashScreen';
import {
  VideoAiAccentTheme,
  VideoAiAnalysisResult,
  VideoAiAnalyzedMatch,
} from '../types';

export interface GeneratedVideoArtifact {
  exportId: string;
  blob: Blob;
  url: string;
  mimeType: 'video/mp4';
  fileExtension: 'mp4';
  durationSec: number;
  videoDurationSec: number;
  audioDurationSec: number;
  browserVerifiedDurationSec: number;
  frameCount: number;
  width: number;
  height: number;
  verified27s: boolean;
}

export interface RenderVideoOptions {
  analysis: VideoAiAnalysisResult;
  audioBase64: string;
  audioMimeType?: string;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  previewCanvas?: HTMLCanvasElement | null;
  includeAmbientBed?: boolean;
  onProgress?: (percent: number, stageLabel: string) => void;
  signal?: AbortSignal;
}

const VIDEO_WIDTH = 720;
const VIDEO_HEIGHT = 1280;

interface ThemePalette {
  bgTop: string;
  bgMid: string;
  bgBottom: string;
  primary: string;
  secondary: string;
  gold: string;
  cardBg: string;
  cardBorder: string;
}

const THEME_PALETTES: Record<VideoAiAccentTheme, ThemePalette> = {
  EMERALD_GOLD: {
    bgTop: '#020817',
    bgMid: '#061329',
    bgBottom: '#0B204A',
    primary: '#0EA5E9',
    secondary: '#1D4ED8',
    gold: '#FBBF24',
    cardBg: 'rgba(6, 19, 41, 0.86)',
    cardBorder: 'rgba(251, 191, 36, 0.45)',
  },
  CRIMSON_GOLD: {
    bgTop: '#020817',
    bgMid: '#081736',
    bgBottom: '#040E24',
    primary: '#38BDF8',
    secondary: '#2563EB',
    gold: '#FBBF24',
    cardBg: 'rgba(8, 23, 54, 0.86)',
    cardBorder: 'rgba(251, 191, 36, 0.5)',
  },
  CHAMPIONS_ROYAL: {
    bgTop: '#020817',
    bgMid: '#081736',
    bgBottom: '#0B204A',
    primary: '#38BDF8',
    secondary: '#2563EB',
    gold: '#FCD34D',
    cardBg: 'rgba(6, 19, 41, 0.86)',
    cardBorder: 'rgba(56, 189, 248, 0.48)',
  },
  SOLAR_AMBER: {
    bgTop: '#020817',
    bgMid: '#0B204A',
    bgBottom: '#040E24',
    primary: '#F59E0B',
    secondary: '#0EA5E9',
    gold: '#FDE047',
    cardBg: 'rgba(6, 19, 41, 0.86)',
    cardBorder: 'rgba(245, 158, 11, 0.5)',
  },
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(x: number): number {
  const t = clamp(x, 0, 1);
  return 1 - Math.pow(1 - t, 3);
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0 || 1234567;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function getTeamMonogram(teamName: string): string {
  const cleaned = teamName.replace(/[^A-Za-zÀ-ÿ0-9 ]/g, ' ').trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 3).toUpperCase() || 'FC';
}

function teamHueFromName(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (h * 31 + name.charCodeAt(i)) % 360;
  }
  return `hsl(${h}, 68%, 42%)`;
}

async function loadSafeCanvasImage(src?: string): Promise<HTMLImageElement | null> {
  if (!src) return null;
  return new Promise((resolve) => {
    const img = new Image();
    const isSameOrigin =
      src.startsWith('/') ||
      (typeof window !== 'undefined' && src.startsWith(window.location.origin));
    if (!isSameOrigin) {
      img.crossOrigin = 'anonymous';
    }
    const timeout = window.setTimeout(() => resolve(null), 3500);
    img.onload = () => {
      window.clearTimeout(timeout);
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(img);
      } else {
        resolve(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timeout);
      resolve(null);
    };
    img.src = src;
  });
}

function verifyBrowserMp4Duration(objectUrl: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    const cleanup = () => {
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute('src');
      video.load();
    };

    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error("Délai dépassé lors de la vérification du fichier MP4 final."));
    }, 10_000);

    video.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const dur = Number(video.duration || 0);
      cleanup();
      if (!Number.isFinite(dur) || dur < 26.5 || dur > 27.5) {
        reject(
          new Error(
            `Vérification MP4 échouée dans le navigateur : durée détectée ${dur.toFixed(2)}s au lieu de 27.00s.`
          )
        );
        return;
      }
      resolve(Number(dur.toFixed(2)));
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      reject(new Error("Impossible de lire les métadonnées du MP4 exporté."));
    };

    video.src = objectUrl;
  });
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

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) {
        break;
      }
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function drawCircularLogo(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  cx: number,
  cy: number,
  radius: number,
  ringColor: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 4, 0, Math.PI * 2);
  ctx.fillStyle = ringColor;
  ctx.shadowColor = ringColor;
  ctx.shadowBlur = 18;
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  if (img) {
    ctx.drawImage(img, cx - radius, cy - radius, radius * 2, radius * 2);
  } else {
    ctx.fillStyle = '#061329';
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.fillStyle = '#FBBF24';
    ctx.font = `900 ${Math.round(radius * 0.52)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DX12', cx, cy);
  }
  ctx.restore();
}

function drawTeamEmblem(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  teamName: string,
  cx: number,
  cy: number,
  radius: number,
  borderColor: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 3, 0, Math.PI * 2);
  ctx.fillStyle = borderColor;
  ctx.shadowColor = borderColor;
  ctx.shadowBlur = 14;
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  if (img) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.drawImage(img, cx - radius * 0.84, cy - radius * 0.84, radius * 1.68, radius * 1.68);
  } else {
    const bg = teamHueFromName(teamName);
    ctx.fillStyle = bg;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.arc(cx - radius * 0.25, cy - radius * 0.25, radius * 0.75, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 ${Math.round(radius * 0.62)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getTeamMonogram(teamName), cx, cy + 2);
  }
  ctx.restore();
}

interface BgParticle {
  x: number;
  y: number;
  vy: number;
  vx: number;
  size: number;
  alpha: number;
  phase: number;
  isGold: boolean;
}

export async function renderPredictionVideo9x16(
  options: RenderVideoOptions
): Promise<GeneratedVideoArtifact> {
  const {
    analysis,
    audioBase64,
    authFetch,
    previewCanvas,
    includeAmbientBed = true,
    onProgress,
    signal,
  } = options;

  if (signal?.aborted) {
    throw new DOMException('Génération vidéo annulée.', 'AbortError');
  }

  onProgress?.(4, 'Chargement du logo DENJXZ12 BET et des écussons...');

  // 1. Préchargement sécurisé des images (zéro CORS taint)
  const appLogoImg = await loadSafeCanvasImage(OPENING_LOGO_SRC);
  const teamLogos = new Map<string, HTMLImageElement | null>();
  await Promise.all(
    analysis.matches.flatMap((m) => [
      loadSafeCanvasImage(m.team1Logo).then((img) => teamLogos.set(`t1_${m.id}`, img)),
      loadSafeCanvasImage(m.team2Logo).then((img) => teamLogos.set(`t2_${m.id}`, img)),
    ])
  );

  if (signal?.aborted) {
    throw new DOMException('Génération vidéo annulée.', 'AbortError');
  }

  // 2. Initialisation de la tâche serveur MP4 H.264/AAC exact 27 secondes
  onProgress?.(8, 'Préparation du moteur MP4 27 secondes...');
  const startRes = await authFetch('/api/video-ai/export/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audioBase64,
      includeAmbientBed,
    }),
    signal,
  });
  const startData = await startRes.json();
  if (!startRes.ok || !startData?.success || !startData?.job?.jobId) {
    throw new Error(startData?.error || "Impossible d'initialiser l'exportation MP4.");
  }

  const {
    jobId,
    fps,
    targetDurationSec: totalDurationSec,
    totalFrames,
    effectiveVoiceDurationSec,
  } = startData.job as {
    jobId: string;
    fps: number;
    targetDurationSec: number;
    totalFrames: number;
    effectiveVoiceDurationSec: number;
  };

  // 3. Préparation Canvas 720x1280 (9:16 strict)
  const canvas = previewCanvas || document.createElement('canvas');
  canvas.width = VIDEO_WIDTH;
  canvas.height = VIDEO_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error("Impossible d'initialiser le moteur graphique Canvas 2D.");
  }

  // Génération des particules uniques par graine de sélection
  const rand = seededRandom(analysis.visualThemeSeed);
  const particles: BgParticle[] = Array.from({ length: 44 }, (_, i) => ({
    x: rand() * VIDEO_WIDTH,
    y: rand() * VIDEO_HEIGHT,
    vy: -(24 + rand() * 52),
    vx: (rand() - 0.5) * 20,
    size: 1.8 + rand() * 3.8,
    alpha: 0.25 + rand() * 0.55,
    phase: rand() * Math.PI * 2,
    isGold: i % 2 === 0,
  }));

  const palette = THEME_PALETTES[analysis.accentTheme] || THEME_PALETTES.EMERALD_GOLD;
  const introEnd = 3.2;
  const outroStart = totalDurationSec - 3.2;
  const matchWindowTotal = Math.max(8, outroStart - introEnd);
  const perMatchDur = matchWindowTotal / Math.max(1, analysis.matches.length);
  const voiceDelaySec = 0.35;
  const voiceSpanSec = Math.max(6, effectiveVoiceDurationSec);

    const renderFrame = (elapsedSec: number) => {
      const progress = clamp(elapsedSec / totalDurationSec, 0, 1);

      // 1. Fond dégradé dynamique
      const bgGrad = ctx.createLinearGradient(0, 0, VIDEO_WIDTH * 0.3, VIDEO_HEIGHT);
      bgGrad.addColorStop(0, palette.bgTop);
      bgGrad.addColorStop(0.52, palette.bgMid);
      bgGrad.addColorStop(1, palette.bgBottom);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);

      // Faisceaux projecteurs stadium animés
      ctx.save();
      const beamSwing = Math.sin(elapsedSec * 0.9) * 90;
      const beam1 = ctx.createLinearGradient(120 + beamSwing, 0, 420, 720);
      beam1.addColorStop(0, `${palette.primary}38`);
      beam1.addColorStop(1, 'transparent');
      ctx.fillStyle = beam1;
      ctx.beginPath();
      ctx.moveTo(40, 0);
      ctx.lineTo(240, 0);
      ctx.lineTo(540 + beamSwing, 820);
      ctx.lineTo(140 + beamSwing, 820);
      ctx.closePath();
      ctx.fill();

      const beam2 = ctx.createLinearGradient(600 - beamSwing, 0, 280, 720);
      beam2.addColorStop(0, `${palette.gold}28`);
      beam2.addColorStop(1, 'transparent');
      ctx.fillStyle = beam2;
      ctx.beginPath();
      ctx.moveTo(480, 0);
      ctx.lineTo(680, 0);
      ctx.lineTo(560 - beamSwing, 820);
      ctx.lineTo(160 - beamSwing, 820);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Grille tactique de terrain subtile
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.04)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(36, 128, VIDEO_WIDTH - 72, VIDEO_HEIGHT - 270);
      ctx.beginPath();
      ctx.arc(VIDEO_WIDTH / 2, VIDEO_HEIGHT * 0.5, 110, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Particules animées
      for (const p of particles) {
        const px = ((p.x + p.vx * elapsedSec + Math.sin(elapsedSec * 1.8 + p.phase) * 14) % VIDEO_WIDTH + VIDEO_WIDTH) % VIDEO_WIDTH;
        const py = ((p.y + p.vy * elapsedSec) % VIDEO_HEIGHT + VIDEO_HEIGHT) % VIDEO_HEIGHT;
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 3.5 + p.phase);
        ctx.save();
        ctx.globalAlpha = p.alpha * pulse;
        ctx.fillStyle = p.isGold ? palette.gold : palette.primary;
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 2. Barre de marque persistante DENJXZ12 BET en haut
      ctx.save();
      drawRoundedRect(ctx, 28, 34, VIDEO_WIDTH - 56, 76, 22);
      ctx.fillStyle = 'rgba(4, 14, 36, 0.84)';
      ctx.fill();
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      drawCircularLogo(ctx, appLogoImg, 74, 72, 24, palette.gold);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 24px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('DENJXZ12', 112, 64);

      ctx.fillStyle = palette.gold;
      ctx.fillText('BET', 236, 64);

      ctx.fillStyle = 'rgba(224, 242, 254, 0.88)';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.fillText('ANALYSE IA · STUDIO VIDÉO 9:16', 112, 87);

      // Pill LIVE / VERIFIED à droite
      drawRoundedRect(ctx, VIDEO_WIDTH - 168, 52, 122, 38, 19);
      ctx.fillStyle = `${palette.secondary}CC`;
      ctx.fill();
      ctx.strokeStyle = `${palette.gold}AA`;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(elapsedSec)}s / ${totalDurationSec}s`, VIDEO_WIDTH - 107, 72);
      ctx.restore();

      // Barre de progression temporelle en haut
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(0, 0, VIDEO_WIDTH, 8);
      const progGrad = ctx.createLinearGradient(0, 0, VIDEO_WIDTH, 0);
      progGrad.addColorStop(0, palette.primary);
      progGrad.addColorStop(0.5, palette.gold);
      progGrad.addColorStop(1, palette.secondary);
      ctx.fillStyle = progGrad;
      ctx.fillRect(0, 0, VIDEO_WIDTH * progress, 8);
      ctx.restore();

      // 3. SCÈNES PRINCIPALES
      if (elapsedSec < introEnd) {
        drawIntroScene(ctx, analysis, appLogoImg, palette, elapsedSec / introEnd, elapsedSec);
      } else if (elapsedSec >= outroStart) {
        const outroProg = clamp((elapsedSec - outroStart) / (totalDurationSec - outroStart), 0, 1);
        drawOutroScene(ctx, analysis, appLogoImg, palette, outroProg, elapsedSec);
      } else {
        const inMatchTime = elapsedSec - introEnd;
        const matchIdx = clamp(Math.floor(inMatchTime / perMatchDur), 0, analysis.matches.length - 1);
        const matchLocalTime = inMatchTime - matchIdx * perMatchDur;
        const localProg = clamp(matchLocalTime / perMatchDur, 0, 1);
        const m = analysis.matches[matchIdx];
        drawMatchScene(
          ctx,
          m,
          matchIdx,
          analysis.matches.length,
          teamLogos.get(`t1_${m.id}`) || null,
          teamLogos.get(`t2_${m.id}`) || null,
          palette,
          localProg,
          elapsedSec
        );
      }

      // 4. SOUS-TITRES SYNCHRONISÉS EXACTEMENT SUR LA VOIX OFF (zone sûre TikTok/Reels)
      const voiceProgress =
        elapsedSec >= voiceDelaySec && elapsedSec <= voiceDelaySec + voiceSpanSec
          ? clamp((elapsedSec - voiceDelaySec) / voiceSpanSec, 0, 1)
          : -1;
      const mappedVoiceRatio =
        voiceProgress >= 0 ? 0.04 + voiceProgress * 0.89 : -1;
      const activeCaption =
        mappedVoiceRatio >= 0
          ? analysis.captions.find(
              (c) => mappedVoiceRatio >= c.startRatio && mappedVoiceRatio <= c.endRatio
            )
          : undefined;
      if (activeCaption) {
        ctx.save();
        ctx.font = '800 24px system-ui, -apple-system, sans-serif';
        const lines = wrapTextLines(ctx, activeCaption.text, VIDEO_WIDTH - 108, 2);
        const boxHeight = lines.length * 32 + 28;
        const boxY = VIDEO_HEIGHT - 165 - boxHeight / 2;

        drawRoundedRect(ctx, 36, boxY, VIDEO_WIDTH - 72, boxHeight, 20);
        ctx.fillStyle = 'rgba(2, 8, 23, 0.90)';
        ctx.fill();
        ctx.strokeStyle = `${palette.gold}90`;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        lines.forEach((line, idx) => {
          const lineY = boxY + 26 + idx * 32;
          ctx.fillText(line, VIDEO_WIDTH / 2, lineY);
        });
        ctx.restore();
      }

      // Pied de page discret
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DENJXZ12 BET · ANALYSE STATISTIQUE IA · FORMAT 9:16', VIDEO_WIDTH / 2, VIDEO_HEIGHT - 36);
      ctx.restore();
    };

    // 4. RENDU IMAGE PAR IMAGE DÉTERMINISTE (648 images = 27.00s complètes sans aucune perte)
    const BATCH_SIZE = 54; // 12 lots propres de 54 images
    for (let batchStart = 0; batchStart < totalFrames; batchStart += BATCH_SIZE) {
      if (signal?.aborted) {
        throw new DOMException('Génération vidéo annulée.', 'AbortError');
      }
      const batchEnd = Math.min(totalFrames, batchStart + BATCH_SIZE);
      const framesBase64: string[] = [];

      for (let i = batchStart; i < batchEnd; i++) {
        if (signal?.aborted) {
          throw new DOMException('Génération vidéo annulée.', 'AbortError');
        }
        const elapsedSec = i / fps;
        renderFrame(elapsedSec);
        framesBase64.push(canvas.toDataURL('image/jpeg', 0.88));

        if ((i - batchStart) % 9 === 0) {
          const pct = Math.round(10 + (i / totalFrames) * 58);
          onProgress?.(
            pct,
            `Rendu complet des scènes (${Math.floor(elapsedSec)}s / ${totalDurationSec}s · ${i + 1}/${totalFrames} images)...`
          );
          await new Promise((r) => window.setTimeout(r, 0));
        }
      }

      const uploadPct = Math.round(10 + (batchEnd / totalFrames) * 65);
      onProgress?.(
        uploadPct,
        `Transmission des séquences vers l'encodeur MP4 (${batchEnd}/${totalFrames})...`
      );

      const chunkRes = await authFetch('/api/video-ai/export/chunk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId,
          startIndex: batchStart,
          framesBase64,
        }),
        signal,
      });
      const chunkData = await chunkRes.json();
      if (!chunkRes.ok || !chunkData?.success) {
        throw new Error(chunkData?.error || 'Erreur lors du transfert des images vers le serveur.');
      }
    }

    // 5. ASSEMBLAGE H.264/AAC COMPLET + VÉRIFICATION FFPROBE 27 SECONDES
    onProgress?.(82, 'Assemblage MP4 H.264 + voix off & vérification durée 27s...');
    const finRes = await authFetch('/api/video-ai/export/finalize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId }),
      signal,
    });
    const finData = await finRes.json();
    if (!finRes.ok || !finData?.success || !finData?.exportResult?.verified27s) {
      throw new Error(
        finData?.error || 'La vérification automatique des 27 secondes a échoué.'
      );
    }

    const exp = finData.exportResult as {
      exportId: string;
      downloadUrl: string;
      durationSec: number;
      videoDurationSec: number;
      audioDurationSec: number;
      frameCount: number;
      sizeBytes: number;
      width: number;
      height: number;
      mimeType: 'video/mp4';
      verified27s: boolean;
    };

    // 6. TÉLÉCHARGEMENT DE L'UNIQUE FICHIER MP4 FINAL POUR APERÇU + DOWNLOAD IDENTIQUE
    onProgress?.(94, 'Téléchargement et contrôle final de la durée (27.00s)...');
    const fileRes = await authFetch(exp.downloadUrl, { signal });
    if (!fileRes.ok) {
      throw new Error('Impossible de récupérer le fichier MP4 final vérifié.');
    }
    const mp4Blob = await fileRes.blob();
    if (mp4Blob.size < 50_000) {
      throw new Error('Le fichier MP4 final reçu est trop petit ou corrompu.');
    }

    const url = URL.createObjectURL(mp4Blob);
    let browserVerifiedDurationSec = exp.durationSec;
    try {
      browserVerifiedDurationSec = await verifyBrowserMp4Duration(url);
    } catch (verifyErr) {
      URL.revokeObjectURL(url);
      throw verifyErr;
    }

    onProgress?.(100, `MP4 complet prêt et vérifié (${browserVerifiedDurationSec}s) !`);

    return {
      exportId: exp.exportId,
      blob: mp4Blob,
      url,
      mimeType: 'video/mp4',
      fileExtension: 'mp4',
      durationSec: exp.durationSec,
      videoDurationSec: exp.videoDurationSec,
      audioDurationSec: exp.audioDurationSec,
      browserVerifiedDurationSec,
      frameCount: exp.frameCount,
      width: exp.width,
      height: exp.height,
      verified27s: true,
    };
}

function drawIntroScene(
  ctx: CanvasRenderingContext2D,
  analysis: VideoAiAnalysisResult,
  logoImg: HTMLImageElement | null,
  palette: ThemePalette,
  sceneProg: number,
  elapsedSec: number
) {
  const ease = easeOutCubic(sceneProg * 1.45);
  const fadeOut = sceneProg > 0.84 ? 1 - (sceneProg - 0.84) / 0.16 : 1;

  ctx.save();
  ctx.globalAlpha = clamp(ease * fadeOut, 0, 1);

  // Anneaux orbitaux autour du grand logo central
  const cx = VIDEO_WIDTH / 2;
  const cy = 360;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(elapsedSec * 0.9);
  ctx.strokeStyle = `${palette.gold}99`;
  ctx.lineWidth = 3;
  ctx.setLineDash([28, 18]);
  ctx.beginPath();
  ctx.arc(0, 0, 126, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-elapsedSec * 1.2);
  ctx.strokeStyle = `${palette.primary}88`;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([16, 24]);
  ctx.beginPath();
  ctx.arc(0, 0, 148, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const logoScale = 0.72 + 0.28 * ease;
  drawCircularLogo(ctx, logoImg, cx, cy, 94 * logoScale, palette.gold);

  // Badge Intro
  drawRoundedRect(ctx, cx - 190, 520, 380, 44, 22);
  ctx.fillStyle = `${palette.secondary}DD`;
  ctx.fill();
  ctx.strokeStyle = palette.gold;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(analysis.introLine.toUpperCase(), cx, 543);

  // Titre principal
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 44px system-ui, -apple-system, sans-serif';
  const titleLines = wrapTextLines(ctx, analysis.title.toUpperCase(), VIDEO_WIDTH - 96, 3);
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, cx, 625 + idx * 54);
  });

  // Sous-titre
  ctx.fillStyle = palette.gold;
  ctx.font = '700 22px system-ui, sans-serif';
  const subLines = wrapTextLines(ctx, analysis.subtitle, VIDEO_WIDTH - 110, 2);
  const subStartY = 635 + titleLines.length * 54;
  subLines.forEach((line, idx) => {
    ctx.fillText(line, cx, subStartY + idx * 30);
  });

  // Aperçu rapide des matchs sélectionnés
  const listTop = subStartY + 84;
  analysis.matches.slice(0, 5).forEach((m, idx) => {
    const itemDelay = clamp((sceneProg - idx * 0.08) * 3.2, 0, 1);
    const y = listTop + idx * 58;
    ctx.save();
    ctx.globalAlpha *= itemDelay;
    drawRoundedRect(ctx, 76, y, VIDEO_WIDTH - 152, 46, 14);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.strokeStyle = `${palette.primary}70`;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = palette.gold;
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`0${idx + 1}`, 96, y + 24);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 17px system-ui, sans-serif';
    const label = `${m.team1} vs ${m.team2}`;
    ctx.fillText(label.length > 34 ? `${label.slice(0, 32)}…` : label, 134, y + 24);
    ctx.restore();
  });

  ctx.restore();
}

function drawMatchScene(
  ctx: CanvasRenderingContext2D,
  match: VideoAiAnalyzedMatch,
  matchIdx: number,
  totalMatches: number,
  t1Img: HTMLImageElement | null,
  t2Img: HTMLImageElement | null,
  palette: ThemePalette,
  localProg: number,
  elapsedSec: number
) {
  const enter = easeOutCubic(localProg / 0.16);
  const exit = localProg > 0.88 ? 1 - (localProg - 0.88) / 0.12 : 1;
  const slideOffset = (1 - enter) * 55;

  ctx.save();
  ctx.globalAlpha = clamp(enter * exit, 0, 1);
  ctx.translate(0, slideOffset);

  // 1. En-tête Compétition + Badge Match Index
  drawRoundedRect(ctx, 36, 136, VIDEO_WIDTH - 72, 54, 18);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = palette.gold;
  ctx.font = '900 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`MATCH ${matchIdx + 1}/${totalMatches} · ${match.league.toUpperCase().slice(0, 26)}`, 56, 163);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 15px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`${match.startTime}`, VIDEO_WIDTH - 56, 163);

  // 2. Carte Duel Équipes + Logos + Forme
  drawRoundedRect(ctx, 36, 208, VIDEO_WIDTH - 72, 236, 26);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.strokeStyle = `${palette.primary}88`;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Tag highlight centré en haut de la carte
  drawRoundedRect(ctx, VIDEO_WIDTH / 2 - 125, 192, 250, 32, 16);
  ctx.fillStyle = palette.secondary;
  ctx.fill();
  ctx.strokeStyle = palette.gold;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(match.highlightTag.toUpperCase(), VIDEO_WIDTH / 2, 209);

  // Team 1
  drawTeamEmblem(ctx, t1Img, match.team1, 168, 304, 48, palette.primary);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 22px system-ui, sans-serif';
  const t1Lines = wrapTextLines(ctx, match.team1, 210, 2);
  t1Lines.forEach((l, i) => ctx.fillText(l, 168, 376 + i * 25));

  // VS Central pulsant
  const vsScale = 1 + Math.sin(elapsedSec * 4) * 0.05;
  ctx.save();
  ctx.translate(VIDEO_WIDTH / 2, 304);
  ctx.scale(vsScale, vsScale);
  ctx.beginPath();
  ctx.arc(0, 0, 32, 0, Math.PI * 2);
  ctx.fillStyle = `${palette.gold}24`;
  ctx.fill();
  ctx.strokeStyle = palette.gold;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = palette.gold;
  ctx.font = '900 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VS', 0, 2);
  ctx.restore();

  // Team 2
  drawTeamEmblem(ctx, t2Img, match.team2, VIDEO_WIDTH - 168, 304, 48, palette.secondary);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 22px system-ui, sans-serif';
  const t2Lines = wrapTextLines(ctx, match.team2, 210, 2);
  t2Lines.forEach((l, i) => ctx.fillText(l, VIDEO_WIDTH - 168, 376 + i * 25));

  // 3. Graphique Probabilités 1 / X / 2 animé
  drawRoundedRect(ctx, 36, 464, VIDEO_WIDTH - 72, 214, 24);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = palette.gold;
  ctx.font = '900 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('PROBABILITÉS IA (1 / X / 2)', 60, 494);

  const barProgress = easeOutCubic(localProg / 0.35);
  const probRows = [
    { label: `1 · ${match.team1.slice(0, 14)}`, val: match.prob1, color: palette.primary },
    { label: 'X · Match Nul', val: match.probX, color: palette.gold },
    { label: `2 · ${match.team2.slice(0, 14)}`, val: match.prob2, color: '#38BDF8' },
  ];
  const maxProb = Math.max(match.prob1, match.probX, match.prob2);

  probRows.forEach((row, i) => {
    const ry = 532 + i * 48;
    const isBest = row.val === maxProb;
    ctx.fillStyle = isBest ? '#FFFFFF' : 'rgba(255,255,255,0.78)';
    ctx.font = isBest ? '900 17px system-ui, sans-serif' : '700 16px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(row.label, 60, ry);

    ctx.textAlign = 'right';
    ctx.fillStyle = isBest ? palette.gold : '#FFFFFF';
    ctx.font = '900 18px monospace';
    ctx.fillText(`${Math.round(row.val * barProgress)}%`, VIDEO_WIDTH - 60, ry);

    // Piste de barre
    const trackX = 60;
    const trackY = ry + 14;
    const trackW = VIDEO_WIDTH - 120;
    drawRoundedRect(ctx, trackX, trackY, trackW, 13, 6.5);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();

    // Barre animée
    const fillW = Math.max(14, (trackW * row.val * barProgress) / 100);
    drawRoundedRect(ctx, trackX, trackY, fillW, 13, 6.5);
    ctx.fillStyle = row.color;
    ctx.fill();
  });

  // 4. Score Exact Estimé + Jauge Confiance
  drawRoundedRect(ctx, 36, 696, (VIDEO_WIDTH - 88) / 2, 166, 22);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.strokeStyle = `${palette.gold}88`;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  const leftCardCenterX = 36 + (VIDEO_WIDTH - 88) / 4;
  ctx.fillStyle = palette.gold;
  ctx.font = '900 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SCORE EXACT ESTIMÉ', leftCardCenterX, 728);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 54px monospace';
  ctx.fillText(match.exactScoreFT, leftCardCenterX, 785);

  ctx.fillStyle = 'rgba(209, 250, 229, 0.85)';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText(`Mi-temps : ${match.exactScoreHT}`, leftCardCenterX, 834);

  // Carte droite : Jauge circulaire Confiance IA & Pronostic
  const rightCardX = 36 + (VIDEO_WIDTH - 88) / 2 + 16;
  const rightCardW = (VIDEO_WIDTH - 88) / 2;
  const rightCenterX = rightCardX + rightCardW / 2;
  drawRoundedRect(ctx, rightCardX, 696, rightCardW, 166, 22);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.strokeStyle = `${palette.primary}88`;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  const gaugePct = (match.confidence / 100) * barProgress;
  ctx.beginPath();
  ctx.arc(rightCenterX, 764, 42, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 9;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(rightCenterX, 764, 42, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * gaugePct);
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 22px monospace';
  ctx.fillText(`${Math.round(match.confidence * barProgress)}%`, rightCenterX, 766);

  ctx.fillStyle = palette.primary;
  ctx.font = '900 13px system-ui, sans-serif';
  ctx.fillText('INDICE DE CONFIANCE', rightCenterX, 832);

  // 5. Statistiques Pertinentes & Pronostic Principal
  drawRoundedRect(ctx, 36, 880, VIDEO_WIDTH - 72, 182, 24);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 3 mini-stats en haut du bloc
  const miniMetrics = [
    { k: 'xG ATTENDUS', v: `${match.expectedGoalsT1.toFixed(1)} - ${match.expectedGoalsT2.toFixed(1)}` },
    { k: '+2.5 BUTS', v: `${match.over25Prob}%` },
    { k: 'BTTS (OUI)', v: `${match.bttsProb}%` },
  ];
  miniMetrics.forEach((mm, idx) => {
    const mx = 62 + idx * 208;
    drawRoundedRect(ctx, mx, 898, 186, 58, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(mm.k, mx + 93, 917);
    ctx.fillStyle = palette.gold;
    ctx.font = '900 19px monospace';
    ctx.fillText(mm.v, mx + 93, 941);
  });

  // Pronostic principal lumineux
  drawRoundedRect(ctx, 56, 974, VIDEO_WIDTH - 112, 68, 16);
  const pickGrad = ctx.createLinearGradient(56, 974, VIDEO_WIDTH - 56, 1042);
  pickGrad.addColorStop(0, `${palette.primary}D8`);
  pickGrad.addColorStop(1, `${palette.secondary}D8`);
  ctx.fillStyle = pickGrad;
  ctx.fill();
  ctx.strokeStyle = palette.gold;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`★ ${match.primaryPick.toUpperCase()}`, VIDEO_WIDTH / 2, 1000);

  ctx.fillStyle = 'rgba(254, 243, 199, 0.95)';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText(`Sécurité : ${match.safetyPick}  •  ${match.keyInsights[0] || ''}`, VIDEO_WIDTH / 2, 1026);

  ctx.restore();
}

function drawOutroScene(
  ctx: CanvasRenderingContext2D,
  analysis: VideoAiAnalysisResult,
  logoImg: HTMLImageElement | null,
  palette: ThemePalette,
  outroProg: number,
  elapsedSec: number
) {
  const ease = easeOutCubic(outroProg * 1.8);
  ctx.save();
  ctx.globalAlpha = clamp(ease, 0, 1);

  const cx = VIDEO_WIDTH / 2;
  const pulse = 1 + Math.sin(elapsedSec * 4.5) * 0.03;
  drawCircularLogo(ctx, logoImg, cx, 260, 74 * pulse, palette.gold);

  ctx.fillStyle = palette.gold;
  ctx.font = '900 32px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('RÉCAPITULATIF COMPLET', cx, 376);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText(analysis.outroLine, cx, 412);

  // Cartes récapitulatives de tous les matchs sélectionnés
  const startY = 460;
  analysis.matches.slice(0, 5).forEach((m, idx) => {
    const y = startY + idx * 102;
    drawRoundedRect(ctx, 42, y, VIDEO_WIDTH - 84, 86, 20);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 19px system-ui, sans-serif';
    ctx.textAlign = 'left';
    const titleStr = `${m.team1} vs ${m.team2}`;
    ctx.fillText(titleStr.length > 32 ? `${titleStr.slice(0, 30)}…` : titleStr, 64, y + 30);

    ctx.fillStyle = palette.primary;
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillText(`Pick : ${m.primaryPick}`, 64, y + 59);

    drawRoundedRect(ctx, VIDEO_WIDTH - 178, y + 18, 114, 50, 14);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
    ctx.fill();
    ctx.strokeStyle = palette.gold;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = palette.gold;
    ctx.font = '900 22px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(m.exactScoreFT, VIDEO_WIDTH - 121, y + 44);
  });

  ctx.restore();
}
