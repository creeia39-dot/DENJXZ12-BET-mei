import crypto from "crypto";
import fs from "fs";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export const TARGET_VIDEO_DURATION_SEC = 27;
export const EXPORT_FPS = 24;
export const EXPECTED_TOTAL_FRAMES = TARGET_VIDEO_DURATION_SEC * EXPORT_FPS; // 648 frames

const EXPORT_ROOT_DIR = "/tmp/denjxz12_video_exports";
const JOB_TTL_MS = 45 * 60 * 1000;

if (!fs.existsSync(EXPORT_ROOT_DIR)) {
  fs.mkdirSync(EXPORT_ROOT_DIR, { recursive: true });
}

export interface VideoExportJobMeta {
  jobId: string;
  userId: string;
  dirPath: string;
  mp4Path: string;
  wavPath: string;
  fps: number;
  targetDurationSec: number;
  totalFrames: number;
  includeAmbientBed: boolean;
  voiceDurationSec: number;
  effectiveVoiceDurationSec: number;
  receivedFrames: Set<number>;
  finalized: boolean;
  verified27s: boolean;
  verifiedDurationSec: number;
  verifiedVideoDurationSec: number;
  verifiedAudioDurationSec: number;
  verifiedFrameCount: number;
  sizeBytes: number;
  width: number;
  height: number;
  createdAt: number;
}

const jobsMap = new Map<string, VideoExportJobMeta>();

function cleanupExpiredJobs(): void {
  const now = Date.now();
  for (const [id, meta] of jobsMap.entries()) {
    if (now - meta.createdAt > JOB_TTL_MS) {
      jobsMap.delete(id);
      try {
        fs.rmSync(meta.dirPath, { recursive: true, force: true });
      } catch {
        // ignore cleanup errors
      }
    }
  }
}

export function isValidExportId(raw: string): boolean {
  return /^[a-zA-Z0-9_-]{12,64}$/.test(raw);
}

async function probeMediaFile(filePath: string): Promise<any> {
  const { stdout } = await execFileAsync(
    "ffprobe",
    [
      "-v",
      "quiet",
      "-print_format",
      "json",
      "-show_format",
      "-show_streams",
      filePath,
    ],
    { maxBuffer: 4 * 1024 * 1024 }
  );
  return JSON.parse(stdout || "{}");
}

function estimateWavDurationFromBuffer(wavBuffer: Buffer): number {
  if (wavBuffer.length <= 44) return 0;
  const isRiff =
    wavBuffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    wavBuffer.subarray(8, 12).toString("ascii") === "WAVE";
  if (isRiff) {
    const byteRate = wavBuffer.readUInt32LE(28);
    if (byteRate > 0) {
      return (wavBuffer.length - 44) / byteRate;
    }
  }
  return (wavBuffer.length - 44) / 48000;
}

export async function createVideoExportJob(params: {
  userId: string;
  audioBase64: string;
  includeAmbientBed?: boolean;
}): Promise<{
  jobId: string;
  fps: number;
  targetDurationSec: number;
  totalFrames: number;
  voiceDurationSec: number;
  effectiveVoiceDurationSec: number;
}> {
  cleanupExpiredJobs();

  const cleanAudio = String(params.audioBase64 || "").replace(/^data:[^;]+;base64,/, "");
  if (cleanAudio.length < 100) {
    throw new Error("Piste audio voix off invalide ou manquante pour l'exportation.");
  }

  const jobId = `exp_${Date.now().toString(36)}_${crypto.randomBytes(6).toString("hex")}`;
  const dirPath = path.join(EXPORT_ROOT_DIR, jobId);
  fs.mkdirSync(dirPath, { recursive: true });

  const wavPath = path.join(dirPath, "voiceover.wav");
  const mp4Path = path.join(dirPath, "denjxz12_final_27s.mp4");
  const wavBuffer = Buffer.from(cleanAudio, "base64");
  fs.writeFileSync(wavPath, wavBuffer);

  let voiceDurationSec = estimateWavDurationFromBuffer(wavBuffer);
  try {
    const probe = await probeMediaFile(wavPath);
    const probedDur = Number(probe?.format?.duration || 0);
    if (Number.isFinite(probedDur) && probedDur > 0) {
      voiceDurationSec = probedDur;
    }
  } catch {
    // Fallback sur la durée RIFF estimée
  }

  if (!Number.isFinite(voiceDurationSec) || voiceDurationSec <= 0.5) {
    fs.rmSync(dirPath, { recursive: true, force: true });
    throw new Error("Durée de la voix off invalide pour l'assemblage MP4.");
  }

  const maxVoiceSlot = TARGET_VIDEO_DURATION_SEC - 1.4; // laisse marge intro 0.35s + fin propre 1.05s
  const tempo = voiceDurationSec > maxVoiceSlot
    ? Math.min(1.65, Math.max(1.0, voiceDurationSec / (maxVoiceSlot - 0.3)))
    : 1.0;
  const effectiveVoiceDurationSec = Number((voiceDurationSec / tempo).toFixed(2));

  const meta: VideoExportJobMeta = {
    jobId,
    userId: params.userId,
    dirPath,
    mp4Path,
    wavPath,
    fps: EXPORT_FPS,
    targetDurationSec: TARGET_VIDEO_DURATION_SEC,
    totalFrames: EXPECTED_TOTAL_FRAMES,
    includeAmbientBed: params.includeAmbientBed !== false,
    voiceDurationSec: Number(voiceDurationSec.toFixed(2)),
    effectiveVoiceDurationSec,
    receivedFrames: new Set<number>(),
    finalized: false,
    verified27s: false,
    verifiedDurationSec: 0,
    verifiedVideoDurationSec: 0,
    verifiedAudioDurationSec: 0,
    verifiedFrameCount: 0,
    sizeBytes: 0,
    width: 720,
    height: 1280,
    createdAt: Date.now(),
  };

  jobsMap.set(jobId, meta);

  return {
    jobId,
    fps: EXPORT_FPS,
    targetDurationSec: TARGET_VIDEO_DURATION_SEC,
    totalFrames: EXPECTED_TOTAL_FRAMES,
    voiceDurationSec: meta.voiceDurationSec,
    effectiveVoiceDurationSec,
  };
}

export function appendVideoExportFramesChunk(params: {
  jobId: string;
  userId: string;
  startIndex: number;
  framesBase64: string[];
}): { receivedCount: number; totalFrames: number } {
  if (!isValidExportId(params.jobId)) {
    throw new Error("Identifiant de tâche vidéo invalide.");
  }
  const meta = jobsMap.get(params.jobId);
  if (!meta) {
    throw new Error("Tâche d'exportation expirée ou introuvable.");
  }
  if (meta.userId !== params.userId) {
    throw new Error("Accès refusé à cette tâche vidéo.");
  }
  if (meta.finalized) {
    throw new Error("Cette exportation est déjà finalisée.");
  }
  if (!Array.isArray(params.framesBase64) || params.framesBase64.length === 0) {
    throw new Error("Lot d'images vide reçu par le serveur.");
  }

  const start = Math.floor(Number(params.startIndex));
  if (!Number.isFinite(start) || start < 0 || start + params.framesBase64.length > meta.totalFrames) {
    throw new Error(`Indices d'images hors plage (${start}, lot=${params.framesBase64.length}).`);
  }

  for (let i = 0; i < params.framesBase64.length; i++) {
    const idx = start + i;
    const raw = String(params.framesBase64[i] || "").replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "");
    const buf = Buffer.from(raw, "base64");
    if (buf.length < 500) {
      throw new Error(`Image #${idx} corrompue ou vide lors du transfert.`);
    }
    const frameFile = path.join(meta.dirPath, `frame_${String(idx).padStart(5, "0")}.jpg`);
    fs.writeFileSync(frameFile, buf);
    meta.receivedFrames.add(idx);
  }

  return {
    receivedCount: meta.receivedFrames.size,
    totalFrames: meta.totalFrames,
  };
}

export async function finalizeAndVerifyVideoExport(params: {
  jobId: string;
  userId: string;
}): Promise<{
  exportId: string;
  downloadUrl: string;
  durationSec: number;
  videoDurationSec: number;
  audioDurationSec: number;
  frameCount: number;
  sizeBytes: number;
  width: number;
  height: number;
  mimeType: string;
  verified27s: boolean;
}> {
  if (!isValidExportId(params.jobId)) {
    throw new Error("Identifiant d'exportation invalide.");
  }
  const meta = jobsMap.get(params.jobId);
  if (!meta) {
    throw new Error("Tâche d'exportation introuvable ou expirée.");
  }
  if (meta.userId !== params.userId) {
    throw new Error("Accès refusé à cette tâche vidéo.");
  }

  if (meta.finalized && meta.verified27s && fs.existsSync(meta.mp4Path)) {
    return {
      exportId: meta.jobId,
      downloadUrl: `/api/video-ai/export/${meta.jobId}/video.mp4`,
      durationSec: meta.verifiedDurationSec,
      videoDurationSec: meta.verifiedVideoDurationSec,
      audioDurationSec: meta.verifiedAudioDurationSec,
      frameCount: meta.verifiedFrameCount,
      sizeBytes: meta.sizeBytes,
      width: meta.width,
      height: meta.height,
      mimeType: "video/mp4",
      verified27s: true,
    };
  }

  // 1. Vérifier que TOUTES les 648 images sont présentes (aucune séquence manquante)
  for (let i = 0; i < meta.totalFrames; i++) {
    const framePath = path.join(meta.dirPath, `frame_${String(i).padStart(5, "0")}.jpg`);
    if (!fs.existsSync(framePath)) {
      throw new Error(
        `Exportation bloquée : image manquante (${i + 1}/${meta.totalFrames}). Toutes les scènes doivent être complètes.`
      );
    }
  }

  const maxVoiceSlot = meta.targetDurationSec - 1.4;
  const tempo = meta.voiceDurationSec > maxVoiceSlot
    ? Math.min(1.65, Math.max(1.0, meta.voiceDurationSec / (maxVoiceSlot - 0.3)))
    : 1.0;
  const tempoFilter = tempo > 1.005 ? `atempo=${tempo.toFixed(4)},` : "";

  const framePattern = path.join(meta.dirPath, "frame_%05d.jpg");
  const args: string[] = [
    "-y",
    "-framerate",
    String(meta.fps),
    "-start_number",
    "0",
    "-i",
    framePattern,
    "-i",
    meta.wavPath,
  ];

  let filterComplex: string;
  if (meta.includeAmbientBed) {
    args.push("-f", "lavfi", "-t", String(meta.targetDurationSec), "-i", "sine=f=110:r=44100");
    filterComplex =
      `[1:a]${tempoFilter}adelay=350|350,aformat=sample_rates=44100:channel_layouts=stereo,apad=whole_dur=${meta.targetDurationSec},atrim=0:${meta.targetDurationSec}[v];` +
      `[2:a]aformat=sample_rates=44100:channel_layouts=stereo,lowpass=f=420,volume=0.04,afade=t=in:st=0:d=0.6,afade=t=out:st=${meta.targetDurationSec - 2}:d=2.0[bed];` +
      `[v][bed]amix=inputs=2:duration=first:normalize=0[aout]`;
  } else {
    filterComplex = `[1:a]${tempoFilter}adelay=350|350,aformat=sample_rates=44100:channel_layouts=stereo,apad=whole_dur=${meta.targetDurationSec},atrim=0:${meta.targetDurationSec}[aout]`;
  }

  args.push(
    "-filter_complex",
    filterComplex,
    "-map",
    "0:v",
    "-map",
    "[aout]",
    "-c:v",
    "libx264",
    "-profile:v",
    "main",
    "-level",
    "3.1",
    "-preset",
    "veryfast",
    "-crf",
    "21",
    "-pix_fmt",
    "yuv420p",
    "-r",
    String(meta.fps),
    "-c:a",
    "aac",
    "-b:a",
    "128k",
    "-ar",
    "44100",
    "-movflags",
    "+faststart",
    "-t",
    String(meta.targetDurationSec),
    meta.mp4Path,
    "-loglevel",
    "error"
  );

  // 2. Assemblage FFmpeg H.264 / AAC complet
  await execFileAsync("ffmpeg", args, { maxBuffer: 8 * 1024 * 1024, timeout: 120_000 });

  if (!fs.existsSync(meta.mp4Path)) {
    throw new Error("Le fichier MP4 final n'a pas été créé par l'encodeur.");
  }

  // 3. Vérification automatique FFprobe de la durée réelle du fichier MP4 exporté
  const probe = await probeMediaFile(meta.mp4Path);
  const streams: any[] = Array.isArray(probe?.streams) ? probe.streams : [];
  const videoStream = streams.find((s) => s.codec_type === "video");
  const audioStream = streams.find((s) => s.codec_type === "audio");

  const formatDuration = Number(probe?.format?.duration || 0);
  const videoDuration = Number(videoStream?.duration || formatDuration || 0);
  const audioDuration = Number(audioStream?.duration || formatDuration || 0);
  const nbFrames = Number(videoStream?.nb_frames || 0);
  const width = Number(videoStream?.width || 720);
  const height = Number(videoStream?.height || 1280);
  const stat = fs.statSync(meta.mp4Path);

  const isDurationExact =
    Math.abs(formatDuration - meta.targetDurationSec) <= 0.35 &&
    Math.abs(videoDuration - meta.targetDurationSec) <= 0.35 &&
    Math.abs(audioDuration - meta.targetDurationSec) <= 0.45 &&
    nbFrames >= meta.totalFrames - 2 &&
    nbFrames <= meta.totalFrames + 2 &&
    stat.size > 50_000;

  if (!isDurationExact) {
    try {
      fs.unlinkSync(meta.mp4Path);
    } catch {
      // ignore
    }
    throw new Error(
      `Vérification automatique échouée : le fichier MP4 mesurait ${formatDuration.toFixed(2)}s (${nbFrames} images) au lieu des ${meta.targetDurationSec}s requis. Exportation annulée.`
    );
  }

  // 4. Nettoyer les images intermédiaires et ne conserver QUE la vidéo finale complète
  for (let i = 0; i < meta.totalFrames; i++) {
    const framePath = path.join(meta.dirPath, `frame_${String(i).padStart(5, "0")}.jpg`);
    try {
      if (fs.existsSync(framePath)) fs.unlinkSync(framePath);
    } catch {
      // ignore
    }
  }
  try {
    if (fs.existsSync(meta.wavPath)) fs.unlinkSync(meta.wavPath);
  } catch {
    // ignore
  }

  meta.finalized = true;
  meta.verified27s = true;
  meta.verifiedDurationSec = Number(formatDuration.toFixed(2));
  meta.verifiedVideoDurationSec = Number(videoDuration.toFixed(2));
  meta.verifiedAudioDurationSec = Number(audioDuration.toFixed(2));
  meta.verifiedFrameCount = nbFrames;
  meta.sizeBytes = stat.size;
  meta.width = width;
  meta.height = height;

  return {
    exportId: meta.jobId,
    downloadUrl: `/api/video-ai/export/${meta.jobId}/video.mp4`,
    durationSec: meta.verifiedDurationSec,
    videoDurationSec: meta.verifiedVideoDurationSec,
    audioDurationSec: meta.verifiedAudioDurationSec,
    frameCount: meta.verifiedFrameCount,
    sizeBytes: meta.sizeBytes,
    width: meta.width,
    height: meta.height,
    mimeType: "video/mp4",
    verified27s: true,
  };
}

export function getVerifiedExportFileMeta(params: {
  exportId: string;
  userId: string;
  isAdmin?: boolean;
}): VideoExportJobMeta {
  if (!isValidExportId(params.exportId)) {
    throw new Error("Identifiant d'exportation invalide.");
  }
  const meta = jobsMap.get(params.exportId);
  if (!meta) {
    throw new Error("Vidéo exportée introuvable ou expirée.");
  }
  if (meta.userId !== params.userId && !params.isAdmin) {
    throw new Error("Accès refusé à cette vidéo.");
  }
  if (!meta.finalized || !meta.verified27s || !fs.existsSync(meta.mp4Path)) {
    throw new Error("La vidéo finale complète de 27 secondes n'est pas encore prête.");
  }
  return meta;
}
