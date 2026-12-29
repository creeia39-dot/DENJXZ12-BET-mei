import crypto from "crypto";
import { Type } from "@google/genai";
import {
  VideoAiAccentTheme,
  VideoAiAnalysisResult,
  VideoAiAnalyzedMatch,
  VideoAiCaptionSegment,
  VideoAiSelectedMatchInput,
  VideoAiVoiceOption,
  VideoAiVoiceoverResult,
} from "../types";
import { computeDENJXZ12BetPrediction } from "../utils/mathPrediction";
import {
  GEMINI_TEXT_MODELS,
  GEMINI_TTS_MODELS,
  GeminiResilientError,
  classifyGeminiError,
  deduplicateInFlight,
  executeGeminiWithRetryAndFallback,
  getThinkingLevelForModel,
} from "./geminiResilientClient";

export class VideoAiApiError extends Error {
  statusCode: number;
  retryable: boolean;
  code: string;

  constructor(
    message: string,
    statusCode = 500,
    retryable = statusCode >= 500 || statusCode === 429,
    code = "VIDEO_AI_ERROR"
  ) {
    super(message);
    this.statusCode = statusCode;
    this.retryable = retryable;
    this.code = code;
  }
}

function toVideoAiApiError(err: any): VideoAiApiError {
  if (err instanceof VideoAiApiError) return err;
  if (err instanceof GeminiResilientError) {
    return new VideoAiApiError(err.message, err.statusCode, err.retryable, err.code);
  }
  const classified = classifyGeminiError(err);
  return new VideoAiApiError(
    classified.userMessage,
    classified.statusCode,
    classified.retryable,
    classified.code
  );
}

function computeSeedFromMatches(matches: VideoAiSelectedMatchInput[]): number {
  const signature = matches
    .map((m) => `${m.id}:${m.team1}:${m.team2}:${m.league}`)
    .join("|");
  const digest = crypto.createHash("sha256").update(signature).digest();
  return digest.readUInt32BE(0);
}

function computeMatchSelectionSignature(matches: VideoAiSelectedMatchInput[]): string {
  const raw = matches
    .map(
      (m) =>
        `${m.id}:${m.team1}:${m.team2}:${m.odds?.v1 ?? ""}:${m.odds?.vx ?? ""}:${m.odds?.v2 ?? ""}`
    )
    .sort()
    .join("|");
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 20);
}

function pickThemeFromSeed(seed: number): VideoAiAccentTheme {
  const themes: VideoAiAccentTheme[] = [
    "EMERALD_GOLD",
    "CRIMSON_GOLD",
    "CHAMPIONS_ROYAL",
    "SOLAR_AMBER",
  ];
  return themes[seed % themes.length];
}

function normalizeThreeWayProbs(p1Raw: number, pxRaw: number, p2Raw: number): {
  prob1: number;
  probX: number;
  prob2: number;
} {
  const safe1 = Math.max(5, Math.round(p1Raw));
  const safeX = Math.max(5, Math.round(pxRaw));
  const safe2 = Math.max(5, Math.round(p2Raw));
  const sum = safe1 + safeX + safe2;
  const prob1 = Math.round((safe1 / sum) * 100);
  const probX = Math.round((safeX / sum) * 100);
  const prob2 = Math.max(1, 100 - prob1 - probX);
  return { prob1, probX, prob2 };
}

function buildTimedCaptionsFromScript(script: string): VideoAiCaptionSegment[] {
  const cleaned = script.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const s of sentences) {
    const words = s.split(" ");
    if (words.length <= 11) {
      chunks.push(s);
    } else {
      for (let i = 0; i < words.length; i += 9) {
        chunks.push(words.slice(i, i + 9).join(" "));
      }
    }
  }

  const totalChars = Math.max(
    1,
    chunks.reduce((acc, c) => acc + c.length, 0)
  );

  // Aligne les sous-titres sur la bande voix off (0.04 -> 0.93 de la durée vidéo)
  const startWindow = 0.04;
  const endWindow = 0.93;
  const span = endWindow - startWindow;
  let cursor = startWindow;

  return chunks.map((text, idx) => {
    const portion = (text.length / totalChars) * span;
    const startRatio = Number(cursor.toFixed(4));
    cursor += portion;
    const endRatio =
      idx === chunks.length - 1 ? endWindow : Number(cursor.toFixed(4));
    return {
      text,
      startRatio,
      endRatio: Math.max(startRatio + 0.04, endRatio),
    };
  });
}

function sanitizeMatchInput(raw: any, index: number): VideoAiSelectedMatchInput {
  const team1 = String(raw?.team1 || "").trim().slice(0, 64);
  const team2 = String(raw?.team2 || "").trim().slice(0, 64);
  const league = String(raw?.league || "Match International").trim().slice(0, 64);
  const id = String(raw?.id || `manual_${index}_${team1}_${team2}`).trim().slice(0, 120);
  const startTime = String(raw?.startTime || "20:00").trim().slice(0, 24);
  const startDate = String(raw?.startDate || new Date().toISOString().slice(0, 10)).trim().slice(0, 20);
  const odds =
    raw?.odds && typeof raw.odds === "object"
      ? {
          v1: Number(raw.odds.v1) > 1 ? Number(raw.odds.v1) : undefined,
          vx: Number(raw.odds.vx) > 1 ? Number(raw.odds.vx) : undefined,
          v2: Number(raw.odds.v2) > 1 ? Number(raw.odds.v2) : undefined,
          overTotal: Number(raw.odds.overTotal) > 1 ? Number(raw.odds.overTotal) : undefined,
        }
      : undefined;

  return {
    id,
    team1,
    team2,
    league,
    startTime,
    startDate,
    team1Logo: typeof raw?.team1Logo === "string" ? raw.team1Logo : undefined,
    team2Logo: typeof raw?.team2Logo === "string" ? raw.team2Logo : undefined,
    odds,
    isCustom: Boolean(raw?.isCustom),
  };
}

export async function analyzeSelectedMatchesForVideo(
  rawMatches: unknown[]
): Promise<VideoAiAnalysisResult> {
  if (!Array.isArray(rawMatches) || rawMatches.length === 0) {
    throw new VideoAiApiError(
      "Aucun match sélectionné. Veuillez choisir manuellement entre 1 et 5 matchs.",
      400,
      false,
      "NO_MATCH_SELECTED"
    );
  }
  if (rawMatches.length > 5) {
    throw new VideoAiApiError(
      "Maximum 5 matchs par vidéo de 20 à 30 secondes afin de garantir un rythme lisible.",
      400,
      false,
      "TOO_MANY_MATCHES"
    );
  }

  const selectedMatches = rawMatches.map((m, idx) => sanitizeMatchInput(m, idx));
  for (const m of selectedMatches) {
    if (!m.team1 || !m.team2 || m.team1.toLowerCase() === m.team2.toLowerCase()) {
      throw new VideoAiApiError(
        "Chaque match sélectionné doit comporter deux équipes distinctes et valides.",
        400,
        false,
        "INVALID_MATCH_INPUT"
      );
    }
  }

  const selectionSignature = computeMatchSelectionSignature(selectedMatches);

  return deduplicateInFlight(`video-analyze:${selectionSignature}`, async () => {
    const baselineStats = selectedMatches.map((m) => {
      const v1 = m.odds?.v1 || 2.15;
      const vx = m.odds?.vx || 3.3;
      const v2 = m.odds?.v2 || 3.2;
      const overTotal = m.odds?.overTotal || 1.85;
      const math = computeDENJXZ12BetPrediction(m.team1, m.team2, v1, vx, v2, overTotal);
      return {
        match: m,
        math,
        v1,
        vx,
        v2,
      };
    });

    const visualThemeSeed = computeSeedFromMatches(selectedMatches);
    const accentTheme = pickThemeFromSeed(visualThemeSeed);
    const durationTargetSec = 27;

    const promptContext = baselineStats.map((entry, idx) => ({
      index: idx + 1,
      id: entry.match.id,
      league: entry.match.league,
      team1: entry.match.team1,
      team2: entry.match.team2,
      startTime: entry.match.startTime,
      odds: { v1: entry.v1, vx: entry.vx, v2: entry.v2 },
      mathModel: {
        prob1: Math.round(entry.math.winProbability.probT1),
        probX: Math.round(entry.math.winProbability.probDraw),
        prob2: Math.round(entry.math.winProbability.probT2),
        predictedFullTime: entry.math.predictedFullTime,
        predictedHalfTime: entry.math.predictedHalfTime,
        over25Prob: Math.round(entry.math.overUnder.over25Prob),
        bttsProb: Math.round(entry.math.btts.yesProb),
        confidence: Math.round(entry.math.confidencePercent),
        xgT1: Number(entry.math.lambda1.toFixed(2)),
        xgT2: Number(entry.math.lambda2.toFixed(2)),
        primaryTip: entry.math.recommendedBet,
        safetyTip: entry.math.safetyBet,
      },
    }));

    const prompt = `Tu es l'analyste football IA et présentateur studio de DENJXZ12 BET.
L'utilisateur a choisi MANUELLEMENT exactement ${selectedMatches.length} match(s) ci-dessous. Tu ne dois JAMAIS ajouter ou remplacer un match.

MATCHS SÉLECTIONNÉS PAR L'UTILISATEUR (JSON) :
${JSON.stringify(promptContext, null, 2)}

CONSIGNES STRICTES :
1. Analyse chaque match individuellement en français avec des données précises cohérentes avec les cotes et le modèle mathématique fourni.
2. Pour chaque match, fournis :
   - prob1, probX, prob2 (entiers qui totalisent 100)
   - exactScoreFT (ex: "2-1") et exactScoreHT (ex: "1-0")
   - primaryPick (pronostic principal court et clair, ex: "Victoire Real Madrid", "1X & +1.5 Buts")
   - safetyPick (option sécurité courte, ex: "Double Chance 1X")
   - confidence (entier 62..94)
   - over25Prob et bttsProb (entiers 20..92)
   - expectedGoalsT1 et expectedGoalsT2 (nombres décimaux réalistes ex: 1.85)
   - formT1 et formT2 (5 lettres parmi V, N, D séparées par tiret, ex: "V-V-N-V-D")
   - keyInsights (exactement 3 phrases courtes max 48 caractères chacune avec des stats utiles pour affichage vidéo)
   - highlightTag (badge court max 22 caractères ex: "CHOC EUROPÉEN" ou "DUEL OFFENSIF")
3. Génère un titre vidéo court (max 34 caractères) et un sous-titre (max 56 caractères) spécifiques à cette affiche.
4. Génère "voiceoverScript" en FRANÇAIS naturel, énergique et fluide de présentateur sportif (STRICTEMENT entre 45 et 62 mots pour durer environ 21 à 26 secondes à l'oral). Il doit citer les matchs choisis, les probabilités clés 1 X 2 ou tendances, les scores exacts estimés, et se terminer par "Analyse signée DENJXZ12 BET." N'utilise AUCUN emoji, astérisque, crochet ou symbole spécial dans voiceoverScript pour que la synthèse vocale soit parfaite.`;

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        subtitle: { type: Type.STRING },
        introLine: { type: Type.STRING },
        outroLine: { type: Type.STRING },
        voiceoverScript: { type: Type.STRING },
        matches: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              index: { type: Type.INTEGER },
              prob1: { type: Type.INTEGER },
              probX: { type: Type.INTEGER },
              prob2: { type: Type.INTEGER },
              exactScoreFT: { type: Type.STRING },
              exactScoreHT: { type: Type.STRING },
              primaryPick: { type: Type.STRING },
              safetyPick: { type: Type.STRING },
              confidence: { type: Type.INTEGER },
              over25Prob: { type: Type.INTEGER },
              bttsProb: { type: Type.INTEGER },
              expectedGoalsT1: { type: Type.NUMBER },
              expectedGoalsT2: { type: Type.NUMBER },
              formT1: { type: Type.STRING },
              formT2: { type: Type.STRING },
              highlightTag: { type: Type.STRING },
              keyInsights: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              "index",
              "prob1",
              "probX",
              "prob2",
              "exactScoreFT",
              "exactScoreHT",
              "primaryPick",
              "safetyPick",
              "confidence",
              "over25Prob",
              "bttsProb",
              "expectedGoalsT1",
              "expectedGoalsT2",
              "formT1",
              "formT2",
              "highlightTag",
              "keyInsights",
            ],
          },
        },
      },
      required: ["title", "subtitle", "introLine", "outroLine", "voiceoverScript", "matches"],
    };

    try {
      const aiResult = await executeGeminiWithRetryAndFallback({
        operationName: "VideoAnalyze",
        models: [
          GEMINI_TEXT_MODELS.PRIMARY_VIDEO,
          GEMINI_TEXT_MODELS.FALLBACK_FLASH_LITE,
        ],
        queueKind: "text",
        maxAttemptsPerModel: 2,
        timeoutMs: 14000,
        buildRequest: (model) => ({
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: getThinkingLevelForModel(model) },
            responseMimeType: "application/json",
            responseSchema,
          },
        }),
        parseResponse: (response) => {
          const rawText = (response.text || "").trim();
          if (!rawText) {
            throw new GeminiResilientError({
              message: "Réponse vide reçue du modèle d'analyse IA.",
              statusCode: 502,
              code: "EMPTY_AI_RESPONSE",
              retryable: true,
            });
          }

          let parsed: any;
          try {
            parsed = JSON.parse(rawText);
          } catch {
            throw new GeminiResilientError({
              message: "Réponse JSON invalide reçue du modèle d'analyse IA.",
              statusCode: 502,
              code: "EMPTY_AI_RESPONSE",
              retryable: true,
            });
          }

          const aiMatchesList: any[] = Array.isArray(parsed?.matches) ? parsed.matches : [];
          const voiceoverScript = String(parsed?.voiceoverScript || "")
            .replace(/[*#_`~]/g, "")
            .replace(/\s+/g, " ")
            .trim();

          if (!voiceoverScript || aiMatchesList.length < baselineStats.length) {
            throw new GeminiResilientError({
              message: "Analyse IA incomplète reçue du serveur.",
              statusCode: 502,
              code: "EMPTY_AI_RESPONSE",
              retryable: true,
            });
          }

          // Vérification stricte : ne jamais inventer de pronostic si l'IA a omis un match ou un pick
          const analyzedMatches: VideoAiAnalyzedMatch[] = baselineStats.map((base, idx) => {
            const aiMatch =
              aiMatchesList.find((item) => Number(item?.index) === idx + 1) ||
              aiMatchesList[idx];

            if (
              !aiMatch ||
              !String(aiMatch.primaryPick || "").trim() ||
              !String(aiMatch.exactScoreFT || "").trim() ||
              !Number.isFinite(Number(aiMatch.prob1)) ||
              !Number.isFinite(Number(aiMatch.probX)) ||
              !Number.isFinite(Number(aiMatch.prob2))
            ) {
              throw new GeminiResilientError({
                message: "Pronostics IA incomplets sur au moins une rencontre.",
                statusCode: 502,
                code: "EMPTY_AI_RESPONSE",
                retryable: true,
              });
            }

            const probs = normalizeThreeWayProbs(
              Number(aiMatch.prob1),
              Number(aiMatch.probX),
              Number(aiMatch.prob2)
            );

            const rawInsights: string[] = Array.isArray(aiMatch.keyInsights)
              ? aiMatch.keyInsights.map((s: unknown) => String(s || "").trim()).filter(Boolean)
              : [];

            return {
              id: base.match.id,
              team1: base.match.team1,
              team2: base.match.team2,
              league: base.match.league,
              startTime: base.match.startTime || "20:00",
              team1Logo: base.match.team1Logo,
              team2Logo: base.match.team2Logo,
              prob1: probs.prob1,
              probX: probs.probX,
              prob2: probs.prob2,
              exactScoreFT: String(aiMatch.exactScoreFT).trim().slice(0, 12),
              exactScoreHT: String(aiMatch.exactScoreHT || "-").trim().slice(0, 12),
              primaryPick: String(aiMatch.primaryPick).trim().slice(0, 42),
              safetyPick: String(aiMatch.safetyPick || aiMatch.primaryPick).trim().slice(0, 42),
              confidence: Math.min(96, Math.max(50, Math.round(Number(aiMatch.confidence || 68)))),
              over25Prob: Math.min(95, Math.max(15, Math.round(Number(aiMatch.over25Prob || 50)))),
              bttsProb: Math.min(95, Math.max(15, Math.round(Number(aiMatch.bttsProb || 50)))),
              expectedGoalsT1: Number(
                Number(aiMatch.expectedGoalsT1 ?? base.math.lambda1).toFixed(2)
              ),
              expectedGoalsT2: Number(
                Number(aiMatch.expectedGoalsT2 ?? base.math.lambda2).toFixed(2)
              ),
              formT1: String(aiMatch.formT1 || "Donnée N/D").slice(0, 12),
              formT2: String(aiMatch.formT2 || "Donnée N/D").slice(0, 12),
              keyInsights: rawInsights.slice(0, 3).map((s) => s.slice(0, 56)),
              highlightTag: String(aiMatch.highlightTag || "ANALYSE IA").slice(0, 24),
              colorPaletteIndex: (visualThemeSeed + idx) % 4,
            };
          });

          return {
            parsed,
            analyzedMatches,
            voiceoverScript,
          };
        },
      });

      const { parsed, analyzedMatches, voiceoverScript } = aiResult.data;
      const captions = buildTimedCaptionsFromScript(voiceoverScript);

      const matchLines = analyzedMatches
        .map(
          (m, i) =>
            `${i + 1}. ${m.team1} vs ${m.team2} (${m.league})\n` +
            `   • Probabilités 1/X/2 : ${m.prob1}% / ${m.probX}% / ${m.prob2}%\n` +
            `   • Score exact estimé : ${m.exactScoreFT} (MT ${m.exactScoreHT})\n` +
            `   • Pronostic : ${m.primaryPick} (${m.confidence}% confiance)`
        )
        .join("\n\n");

      const title = String(parsed?.title || "PRONOSTICS IA DENJXZ12 BET")
        .trim()
        .slice(0, 46);
      const subtitle = String(
        parsed?.subtitle ||
          `${analyzedMatches.length} affiche(s) sélectionnée(s) · Analyse statistique`
      )
        .trim()
        .slice(0, 80);

      const telegramCaption = `🎬 ${title}\n${subtitle}\n\n${matchLines}\n\n🔥 Généré via le Studio Vidéo IA DENJXZ12 BET`;

      return {
        analysisId: `vid_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`,
        title,
        subtitle,
        durationTargetSec,
        visualThemeSeed,
        accentTheme,
        introLine: String(parsed?.introLine || "ANALYSE STATISTIQUE SUR MESURE").slice(0, 60),
        outroLine: String(
          parsed?.outroLine || "DENJXZ12 BET · VOTRE PASSION, NOTRE PRIORITÉ"
        ).slice(0, 64),
        voiceoverScript,
        matches: analyzedMatches,
        captions,
        telegramCaption,
        createdAt: new Date().toISOString(),
        modelUsed: aiResult.modelUsed,
        fallbackUsed: aiResult.fallbackUsed,
      };
    } catch (err: any) {
      throw toVideoAiApiError(err);
    }
  });
}

const ALLOWED_VOICES: VideoAiVoiceOption[] = ["Charon", "Fenrir", "Kore", "Puck", "Zephyr"];

function estimateWavDurationSec(wavBuffer: Buffer): number {
  if (wavBuffer.length <= 44) return 0;
  const isRiff =
    wavBuffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    wavBuffer.subarray(8, 12).toString("ascii") === "WAVE";

  if (isRiff) {
    const byteRate = wavBuffer.readUInt32LE(28);
    if (byteRate > 0) {
      const dataBytes = wavBuffer.length - 44;
      return Number((dataBytes / byteRate).toFixed(2));
    }
  }
  return Number(((wavBuffer.length - 44) / 48000).toFixed(2));
}

export async function generateFrenchVoiceoverAudio(params: {
  scriptText: string;
  voiceName?: string;
}): Promise<VideoAiVoiceoverResult> {
  const scriptText = String(params.scriptText || "")
    .replace(/[*#_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!scriptText || scriptText.length < 10) {
    throw new VideoAiApiError(
      "Le texte de voix off est trop court pour être synthétisé.",
      400,
      false,
      "INVALID_SCRIPT"
    );
  }
  if (scriptText.length > 1200) {
    throw new VideoAiApiError(
      "Le script dépasse la limite autorisée (1200 caractères).",
      400,
      false,
      "SCRIPT_TOO_LONG"
    );
  }

  const chosenVoice: VideoAiVoiceOption = ALLOWED_VOICES.includes(
    params.voiceName as VideoAiVoiceOption
  )
    ? (params.voiceName as VideoAiVoiceOption)
    : "Charon";

  const ttsKey = crypto
    .createHash("sha256")
    .update(`${chosenVoice}:${scriptText}`)
    .digest("hex")
    .slice(0, 20);

  return deduplicateInFlight(`video-tts:${ttsKey}`, async () => {
    try {
      const aiResult = await executeGeminiWithRetryAndFallback({
        operationName: "VideoTTS",
        models: [GEMINI_TTS_MODELS.PRIMARY, GEMINI_TTS_MODELS.FALLBACK],
        apiVersion: "v1beta",
        queueKind: "tts",
        maxAttemptsPerModel: 2,
        timeoutMs: 16000,
        buildRequest: () => ({
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: scriptText,
                  speechMetadata: {
                    style:
                      "Commentateur sportif français professionnel, ton dynamique, articulation nette, rythme fluide de format vidéo vertical 20 à 30 secondes.",
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: chosenVoice,
                },
              },
            },
          },
        }),
        parseResponse: (response) => {
          const part = response.candidates?.[0]?.content?.parts?.[0];
          const base64Audio = part?.inlineData?.data;
          const mimeType = part?.inlineData?.mimeType || "audio/wav";

          if (!base64Audio) {
            throw new GeminiResilientError({
              message: "Aucune piste audio n'a été générée par le serveur vocal IA.",
              statusCode: 502,
              code: "EMPTY_AI_RESPONSE",
              retryable: true,
            });
          }

          return { base64Audio, mimeType };
        },
      });

      const wavBuffer = Buffer.from(aiResult.data.base64Audio, "base64");
      const durationSec = estimateWavDurationSec(wavBuffer);

      return {
        audioBase64: aiResult.data.base64Audio,
        mimeType: aiResult.data.mimeType,
        durationSec,
        voiceName: chosenVoice,
        modelUsed: aiResult.modelUsed,
        fallbackUsed: aiResult.fallbackUsed,
      };
    } catch (err: any) {
      throw toVideoAiApiError(err);
    }
  });
}
