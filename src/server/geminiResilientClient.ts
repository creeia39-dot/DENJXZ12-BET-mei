import {
  GenerateContentParameters,
  GenerateContentResponse,
  GoogleGenAI,
  ThinkingLevel,
} from "@google/genai";

export type GeminiErrorCode =
  | "API_KEY_MISSING"
  | "PERMISSION_DENIED"
  | "INVALID_REQUEST_OR_KEY"
  | "RATE_LIMITED"
  | "MODEL_UNAVAILABLE"
  | "UPSTREAM_GATEWAY"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "MODEL_NOT_FOUND"
  | "EMPTY_AI_RESPONSE"
  | "UNKNOWN_AI_ERROR";

export class GeminiResilientError extends Error {
  statusCode: number;
  code: GeminiErrorCode;
  retryable: boolean;
  attempts: number;
  modelsTried: string[];

  constructor(params: {
    message: string;
    statusCode: number;
    code: GeminiErrorCode;
    retryable: boolean;
    attempts?: number;
    modelsTried?: string[];
  }) {
    super(params.message);
    this.name = "GeminiResilientError";
    this.statusCode = params.statusCode;
    this.code = params.code;
    this.retryable = params.retryable;
    this.attempts = params.attempts ?? 1;
    this.modelsTried = params.modelsTried ?? [];
  }
}

export const GEMINI_TEXT_MODELS = {
  PRIMARY_VIDEO: "gemini-4-hydrogen",
  PRIMARY_ANALYSIS: "gemini-3.5-flash-lite",
  FALLBACK_FLASH_LITE: "gemini-3.5-flash-lite",
  FALLBACK_HYDROGEN: "gemini-4-hydrogen",
} as const;

export const GEMINI_TTS_MODELS = {
  PRIMARY: "gemini-3.8-flash-lite-tts",
  FALLBACK: "gemini-3.8-flash-tts",
} as const;

const clientCache = new Map<string, GoogleGenAI>();

export function getGeminiApiKey(): string {
  return (process.env.GEMINI_API_KEY || "").trim();
}

export function validateGeminiServerConfig(): {
  configured: boolean;
  keyLength: number;
  reason?: string;
} {
  const key = getGeminiApiKey();
  if (!key) {
    return {
      configured: false,
      keyLength: 0,
      reason: "Variable d'environnement GEMINI_API_KEY absente.",
    };
  }
  if (key === "MY_GEMINI_API_KEY" || key.length < 20) {
    return {
      configured: false,
      keyLength: key.length,
      reason: "Clé GEMINI_API_KEY invalide ou non renseignée (Settings > Secrets).",
    };
  }
  return {
    configured: true,
    keyLength: key.length,
  };
}

export function requireGeminiApiKey(): string {
  const validation = validateGeminiServerConfig();
  if (!validation.configured) {
    throw new GeminiResilientError({
      message:
        "Connexion au serveur IA non configurée côté serveur. Vérifiez GEMINI_API_KEY dans Settings > Secrets.",
      statusCode: 503,
      code: "API_KEY_MISSING",
      retryable: false,
    });
  }
  return getGeminiApiKey();
}

export function getSharedGeminiClient(apiVersion?: "v1beta"): GoogleGenAI {
  const apiKey = requireGeminiApiKey();
  const cacheKey = `${apiKey}::${apiVersion || "default"}`;
  const existing = clientCache.get(cacheKey);
  if (existing) return existing;

  const client = new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
  clientCache.set(cacheKey, client);
  return client;
}

export function getThinkingLevelForModel(model: string): ThinkingLevel {
  if (model === "gemini-3.5-flash-lite") {
    return ThinkingLevel.MINIMAL;
  }
  // gemini-4-hydrogen / gemini-4-neon ne supportent pas MINIMAL
  return ThinkingLevel.LOW;
}

interface ParsedUpstreamError {
  statusCode: number;
  code: GeminiErrorCode;
  retryable: boolean;
  allowFallback: boolean;
  userMessage: string;
}

function extractEmbeddedStatusCode(err: any, rawMessage: string): number {
  const direct = Number(err?.status || err?.statusCode || err?.code || 0);
  if (Number.isFinite(direct) && direct >= 400 && direct <= 599) {
    return direct;
  }
  const match = rawMessage.match(/"code"\s*:\s*(\d{3})|\b(400|401|403|404|408|429|500|502|503|504)\b/);
  if (match) {
    const parsed = Number(match[1] || match[2]);
    if (Number.isFinite(parsed) && parsed >= 400 && parsed <= 599) {
      return parsed;
    }
  }
  return 0;
}

export function classifyGeminiError(err: any): ParsedUpstreamError {
  if (err instanceof GeminiResilientError) {
    return {
      statusCode: err.statusCode,
      code: err.code,
      retryable: err.retryable,
      allowFallback:
        err.code === "MODEL_UNAVAILABLE" ||
        err.code === "UPSTREAM_GATEWAY" ||
        err.code === "RATE_LIMITED" ||
        err.code === "TIMEOUT" ||
        err.code === "MODEL_NOT_FOUND" ||
        err.code === "NETWORK_ERROR" ||
        err.code === "EMPTY_AI_RESPONSE",
      userMessage: err.message,
    };
  }

  const rawMessage = String(err?.message || err || "Erreur IA inconnue");
  const lower = rawMessage.toLowerCase();
  const status = extractEmbeddedStatusCode(err, rawMessage);

  if (
    status === 403 ||
    lower.includes("permission_denied") ||
    lower.includes("unauthorized")
  ) {
    return {
      statusCode: 403,
      code: "PERMISSION_DENIED",
      retryable: false,
      allowFallback: false,
      userMessage:
        "Accès refusé par le service IA (403). Vérifiez votre clé GEMINI_API_KEY dans Settings > Secrets.",
    };
  }

  if (
    status === 400 ||
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("invalid_argument")
  ) {
    return {
      statusCode: 400,
      code: "INVALID_REQUEST_OR_KEY",
      retryable: false,
      allowFallback: false,
      userMessage:
        "Clé API ou requête IA invalide côté serveur. Vérifiez GEMINI_API_KEY dans Settings > Secrets.",
    };
  }

  if (
    status === 429 ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("too many requests")
  ) {
    return {
      statusCode: 429,
      code: "RATE_LIMITED",
      retryable: true,
      allowFallback: true,
      userMessage:
        "Le serveur IA reçoit trop de requêtes simultanées (429). Patientez quelques secondes puis cliquez sur « Réessayer ».",
    };
  }

  if (
    err?.name === "AbortError" ||
    status === 408 ||
    status === 504 ||
    lower.includes("gemini_timeout") ||
    lower.includes("timed out") ||
    lower.includes("timeout") ||
    lower.includes("deadline_exceeded")
  ) {
    return {
      statusCode: 504,
      code: "TIMEOUT",
      retryable: true,
      allowFallback: true,
      userMessage:
        "Le serveur IA met plus de temps que prévu à répondre. Vos matchs sélectionnés restent prêts : cliquez sur « Réessayer ».",
    };
  }

  if (
    status === 503 ||
    lower.includes("unavailable") ||
    lower.includes("high demand") ||
    lower.includes("overloaded") ||
    lower.includes("temporarily")
  ) {
    return {
      statusCode: 503,
      code: "MODEL_UNAVAILABLE",
      retryable: true,
      allowFallback: true,
      userMessage:
        "Le serveur d’analyse IA est momentanément saturé par une forte demande. Veuillez cliquer sur « Réessayer » dans quelques instants.",
    };
  }

  if (status === 502 || status === 500 || lower.includes("bad gateway") || lower.includes("internal")) {
    return {
      statusCode: 502,
      code: "UPSTREAM_GATEWAY",
      retryable: true,
      allowFallback: true,
      userMessage:
        "Le serveur IA est temporairement indisponible (erreur passerelle). Cliquez sur « Réessayer » pour relancer l’analyse.",
    };
  }

  if (status === 404 || lower.includes("not_found")) {
    return {
      statusCode: 502,
      code: "MODEL_NOT_FOUND",
      retryable: false,
      allowFallback: true,
      userMessage:
        "Le modèle IA principal est temporairement indisponible. Cliquez sur « Réessayer ».",
    };
  }

  if (
    lower.includes("econnreset") ||
    lower.includes("etimedout") ||
    lower.includes("enotfound") ||
    lower.includes("eai_again") ||
    lower.includes("fetch failed") ||
    lower.includes("socket hang up") ||
    lower.includes("network")
  ) {
    return {
      statusCode: 503,
      code: "NETWORK_ERROR",
      retryable: true,
      allowFallback: true,
      userMessage:
        "Connexion réseau instable avec le serveur IA. Vos matchs sont conservés : cliquez sur « Réessayer ».",
    };
  }

  return {
    statusCode: 502,
    code: "UNKNOWN_AI_ERROR",
    retryable: true,
    allowFallback: true,
    userMessage:
      "Le service IA est momentanément indisponible. Vos matchs sélectionnés ont été conservés : cliquez sur « Réessayer ».",
  };
}

class AsyncSemaphore {
  private readonly maxConcurrent: number;
  private activeCount = 0;
  private waitQueue: Array<() => void> = [];

  constructor(maxConcurrent: number) {
    this.maxConcurrent = Math.max(1, maxConcurrent);
  }

  async acquire(): Promise<() => void> {
    if (this.activeCount < this.maxConcurrent) {
      this.activeCount += 1;
      return () => this.release();
    }
    await new Promise<void>((resolve) => {
      this.waitQueue.push(resolve);
    });
    this.activeCount += 1;
    return () => this.release();
  }

  private release() {
    this.activeCount = Math.max(0, this.activeCount - 1);
    const next = this.waitQueue.shift();
    if (next) next();
  }

  getStats() {
    return {
      active: this.activeCount,
      queued: this.waitQueue.length,
      maxConcurrent: this.maxConcurrent,
    };
  }
}

const textSemaphore = new AsyncSemaphore(2);
const ttsSemaphore = new AsyncSemaphore(1);

const inFlightRequests = new Map<string, Promise<unknown>>();

export async function deduplicateInFlight<T>(
  key: string,
  factory: () => Promise<T>
): Promise<T> {
  const existing = inFlightRequests.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }
  const promise = (async () => {
    try {
      return await factory();
    } finally {
      inFlightRequests.delete(key);
    }
  })();
  inFlightRequests.set(key, promise);
  return promise;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function computeBackoffDelayMs(attemptIndex: number, code: GeminiErrorCode): number {
  const base = code === "RATE_LIMITED" ? 1300 : 800;
  const jitter = Math.floor(Math.random() * 260);
  return Math.min(4200, base * Math.pow(2, attemptIndex) + jitter);
}

export interface ResilientGeminiCallOptions<T> {
  operationName: string;
  models: string[];
  apiVersion?: "v1beta";
  queueKind?: "text" | "tts";
  maxAttemptsPerModel?: number;
  timeoutMs?: number;
  buildRequest: (model: string) => Omit<GenerateContentParameters, "model"> & { model?: string };
  parseResponse: (response: GenerateContentResponse, model: string) => T;
}

export interface ResilientGeminiCallSuccess<T> {
  data: T;
  modelUsed: string;
  fallbackUsed: boolean;
  attempts: number;
}

export async function executeGeminiWithRetryAndFallback<T>(
  options: ResilientGeminiCallOptions<T>
): Promise<ResilientGeminiCallSuccess<T>> {
  const models = Array.from(new Set(options.models.filter(Boolean)));
  if (models.length === 0) {
    throw new GeminiResilientError({
      message: "Aucun modèle IA valide configuré.",
      statusCode: 500,
      code: "UNKNOWN_AI_ERROR",
      retryable: false,
    });
  }

  const client = getSharedGeminiClient(options.apiVersion);
  const semaphore = options.queueKind === "tts" ? ttsSemaphore : textSemaphore;
  const maxAttemptsPerModel = Math.max(1, options.maxAttemptsPerModel ?? 2);
  const timeoutMs = Math.max(3000, options.timeoutMs ?? 12000);

  const release = await semaphore.acquire();
  let totalAttempts = 0;
  const modelsTried: string[] = [];
  let lastParsedError: ParsedUpstreamError | null = null;

  try {
    for (let modelIdx = 0; modelIdx < models.length; modelIdx++) {
      const model = models[modelIdx];
      modelsTried.push(model);

      for (let attempt = 0; attempt < maxAttemptsPerModel; attempt++) {
        totalAttempts += 1;
        let timerId: NodeJS.Timeout | null = null;
        const abortController = new AbortController();

        try {
          const baseReq = options.buildRequest(model);
          const mergedConfig: any = {
            ...(baseReq.config || {}),
            abortSignal: abortController.signal,
          };

          const callPromise = client.models.generateContent({
            ...baseReq,
            model,
            config: mergedConfig,
          });

          const timeoutPromise = new Promise<never>((_, reject) => {
            timerId = setTimeout(() => {
              abortController.abort();
              reject(new Error(`GEMINI_TIMEOUT_${timeoutMs}MS`));
            }, timeoutMs);
          });

          const response = await Promise.race([callPromise, timeoutPromise]);
          const parsedData = options.parseResponse(response, model);

          return {
            data: parsedData,
            modelUsed: model,
            fallbackUsed: modelIdx > 0,
            attempts: totalAttempts,
          };
        } catch (err: any) {
          const classified = classifyGeminiError(err);
          lastParsedError = classified;

          console.warn(
            `[Gemini AI][${options.operationName}] Échec modèle=${model} tentative=${
              attempt + 1
            }/${maxAttemptsPerModel} status=${classified.statusCode} code=${classified.code}`
          );

          // Erreurs bloquantes de clé/permission : arrêt immédiat sans retry ni fallback inutile
          if (!classified.allowFallback && !classified.retryable) {
            throw new GeminiResilientError({
              message: classified.userMessage,
              statusCode: classified.statusCode,
              code: classified.code,
              retryable: false,
              attempts: totalAttempts,
              modelsTried,
            });
          }

          const hasMoreAttemptsOnSameModel =
            classified.retryable && attempt + 1 < maxAttemptsPerModel;
          const hasFallbackModel = classified.allowFallback && modelIdx + 1 < models.length;

          if (hasMoreAttemptsOnSameModel) {
            const delayMs = computeBackoffDelayMs(attempt, classified.code);
            await sleep(delayMs);
            continue;
          }

          if (hasFallbackModel) {
            await sleep(350);
            break; // Passe au modèle de secours suivant
          }
        } finally {
          if (timerId) clearTimeout(timerId);
        }
      }
    }
  } finally {
    release();
  }

  const finalErr = lastParsedError || {
    statusCode: 503,
    code: "MODEL_UNAVAILABLE" as GeminiErrorCode,
    retryable: true,
    userMessage:
      "Le serveur d’analyse IA est temporairement indisponible. Vos matchs sélectionnés sont conservés : cliquez sur « Réessayer ».",
  };

  throw new GeminiResilientError({
    message: finalErr.userMessage,
    statusCode: finalErr.statusCode,
    code: finalErr.code,
    retryable: finalErr.retryable,
    attempts: totalAttempts,
    modelsTried,
  });
}

let cachedHealthCheck: {
  ok: boolean;
  checkedAt: number;
  latencyMs: number;
  model: string;
  error?: string;
} | null = null;

export function getGeminiConfigStatus() {
  const validation = validateGeminiServerConfig();
  return {
    configured: validation.configured,
    keyLength: validation.keyLength,
    reason: validation.reason || null,
    models: {
      videoPrimary: GEMINI_TEXT_MODELS.PRIMARY_VIDEO,
      videoFallback: GEMINI_TEXT_MODELS.FALLBACK_FLASH_LITE,
      matchAnalysisPrimary: GEMINI_TEXT_MODELS.PRIMARY_ANALYSIS,
      matchAnalysisFallback: GEMINI_TEXT_MODELS.FALLBACK_HYDROGEN,
      ttsPrimary: GEMINI_TTS_MODELS.PRIMARY,
      ttsFallback: GEMINI_TTS_MODELS.FALLBACK,
    },
    queues: {
      text: textSemaphore.getStats(),
      tts: ttsSemaphore.getStats(),
      inFlightCount: inFlightRequests.size,
    },
    lastHealthCheck: cachedHealthCheck,
  };
}

export async function verifyGeminiApiConnection(force = false): Promise<{
  ok: boolean;
  configured: boolean;
  latencyMs: number;
  model: string;
  fallbackUsed?: boolean;
  error?: string;
}> {
  const validation = validateGeminiServerConfig();
  if (!validation.configured) {
    return {
      ok: false,
      configured: false,
      latencyMs: 0,
      model: "none",
      error: validation.reason,
    };
  }

  if (
    !force &&
    cachedHealthCheck &&
    Date.now() - cachedHealthCheck.checkedAt < 45_000
  ) {
    return {
      ok: cachedHealthCheck.ok,
      configured: true,
      latencyMs: cachedHealthCheck.latencyMs,
      model: cachedHealthCheck.model,
      error: cachedHealthCheck.error,
    };
  }

  const startedAt = Date.now();
  try {
    const result = await executeGeminiWithRetryAndFallback({
      operationName: "HealthPing",
      models: [GEMINI_TEXT_MODELS.PRIMARY_ANALYSIS, GEMINI_TEXT_MODELS.FALLBACK_HYDROGEN],
      maxAttemptsPerModel: 1,
      timeoutMs: 6500,
      buildRequest: (model) => ({
        contents: "Réponds uniquement OK.",
        config: {
          thinkingConfig: { thinkingLevel: getThinkingLevelForModel(model) },
        },
      }),
      parseResponse: (res) => (res.text || "").trim() || "OK",
    });

    const latencyMs = Date.now() - startedAt;
    cachedHealthCheck = {
      ok: true,
      checkedAt: Date.now(),
      latencyMs,
      model: result.modelUsed,
    };
    return {
      ok: true,
      configured: true,
      latencyMs,
      model: result.modelUsed,
      fallbackUsed: result.fallbackUsed,
    };
  } catch (err: any) {
    const classified = classifyGeminiError(err);
    const latencyMs = Date.now() - startedAt;
    cachedHealthCheck = {
      ok: false,
      checkedAt: Date.now(),
      latencyMs,
      model: "unavailable",
      error: classified.userMessage,
    };
    return {
      ok: false,
      configured: true,
      latencyMs,
      model: "unavailable",
      error: classified.userMessage,
    };
  }
}
