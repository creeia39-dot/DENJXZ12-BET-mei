import express from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { MatchData, TelegramScheduleSlotKey, GeneratedCoupon } from "./src/types";
import {
  ADMIN_EMAIL,
  OWNER_ACCOUNT_ID,
  getConfiguredOwnerSecurityPin,
  isOwnerAccount,
  isOwnerId,
} from "./src/server/adminConfig";
import {
  recordSecurityAudit,
  getSecurityAuditLogs,
  getSecurityAuditStats,
  getOwnerSecuritySettings,
  updateOwnerSecuritySettings,
  createOwnerStepUpToken,
  verifyOwnerStepUpToken,
  extractClientIp,
  isRateLimited,
  recordFailedAttempt,
  clearFailedAttempts,
} from "./src/server/securityAuditManager";
import {
  getDenjxGameOverview,
  getDenjxGameModuleDetail,
  refreshDenjxGameAnalysis,
  addDenjxGameEntries,
  clearDenjxGameUserEntries,
  getDenjxGameAdminOverview,
  updateDenjxGameModuleAdmin,
  createDenjxGameModuleAdmin,
  deleteDenjxGameModuleAdmin,
  deleteDenjxGameAnalysisAdmin,
} from "./src/server/denjxGameEngine";
import { computeDENJXZ12BetPrediction, setGlobalPoissonConfig } from "./src/utils/mathPrediction";
import { generateRealisticIndividualOdds, generateIndividualRecentForm, generateHeadToHeadHistory } from "./src/utils/teamAnalytics";
import { buildVerifiedOneXBetCoupons, createCustomOneXBetCoupon } from "./src/utils/oneXBetCoupons";
import {
  getMergedOneXBetCoupons,
  readStoredCoupons,
  updateCouponBookingCode,
  addOrReplaceStoredCoupon,
  deleteStoredCoupon
} from "./src/server/couponManager";
import { readPartnerConfig, savePartnerConfig } from "./src/server/partnerManager";
import { readPoissonConfig, savePoissonConfig } from "./src/server/poissonConfigManager";
import {
  grantWelcomeBonusOnSignup,
  getWelcomeBonusStatus,
  claimWelcomeBonus,
  listWelcomeBonusSelectableMatches,
} from "./src/server/welcomeBonusManager";
import {
  getFinishedMatchesToday,
  recordFinishedMatch,
  fetchRealOfficialFinishedMatches,
  fetchOfficialFinishedMatchesByMonth,
  getArchivedMatchesForYear,
  getAvailableHistoryYears,
} from "./src/server/historyManager";
import {
  startDailyHistoryAutoResetScheduler,
  getDailyHistorySnapshot,
  recordAnalyzedMatchesBatch,
  recordDetailedAiAnalysisInDailyHistory,
  syncLiveScoresInDailyHistory,
} from "./src/server/dailyHistoryManager";
import {
  getPublicAppUpdateInfo,
  getNextSuggestedVersion,
  loadAppVersionState,
  publishAppUpdate,
  verifyRemoteApkReachability,
  updateReleaseNotifiedCount,
  getLiveWebBuildInfo,
  isRunningProductionBuild,
} from "./src/server/appUpdateManager";
import { getUserAiCreditsWallet } from "./src/server/aiCreditsManager";
import {
  getChallengeOverview,
  startChallengeSession,
  submitChallengeAnswer,
  acknowledgeNextQuestionStart,
} from "./src/server/footballChallengeManager";
import {
  listUserConversations,
  getUserConversation,
  createUserConversation,
  deleteUserConversation,
  sendAiSupportMessage,
  listAllConversationsForAdmin,
  getConversationForAdmin,
  appendAdminReply,
  deleteConversationForAdmin,
} from "./src/server/aiSupportManager";
import {
  getPublicReviewsPayload,
  getAdminReviewsPayload,
  upsertUserReview,
  deleteReviewByAdmin,
} from "./src/server/reviewsManager";
import {
  getUserInboxPayload,
  getUserUnreadInboxCount,
  markInboxMessageReadForUser,
  markAllInboxMessagesReadForUser,
  deleteInboxMessageForUser,
  addUserReplyToInboxMessage,
  createInboxMessage,
  listAllInboxMessagesForAdmin,
  addAdminReplyToInboxMessage,
  deleteInboxMessageByAdmin,
  markInboxMessageReadByAdmin,
  type InboxCategory,
  type InboxFilterCategory,
} from "./src/server/internalInboxManager";
import { getRealPastMatchesForBacktest } from "./src/server/backtestManager";
import {
  fetchRealSegaFeed,
  fetchRealSegaMatchLiveDetail,
  createManualSegaMatch,
  updateManualSegaMatch,
  deleteManualSegaMatch,
  readSegaHistory,
  upsertSegaHistoryEntry,
  deleteSegaHistoryEntry,
} from "./src/server/segaManager";
import { buildLiveTrackerData } from "./src/server/liveTracker";
import {
  getTelegramPublicStatus,
  updateTelegramConfig,
  verifyTelegramBotConnection,
  sendTelegramTestMessage,
  generateTelegramPosterPreview,
  publishCouponToTelegram,
  publishVirtualCouponToTelegram,
  publishSessionToTelegram,
  publishScheduleSlotNow,
  listVirtualCouponsForAdmin,
  listCouponsForAdminPreview,
  runTelegramAutomationCycle,
  resetTelegramDedupKey,
  findSnapshotCouponById,
  buildFifaVirtualCoupon,
  buildSegaVirtualCoupon,
  detectCouponCategory,
  sanitizeCouponForSession,
  setTelegramAdminSelectedMatches,
  toggleTelegramAdminMatchSelection,
  clearTelegramAdminSelectedMatches,
  isMatchBelongingToSession,
} from "./src/server/telegramPublisher";
import {
  extractOneXBetShareCode,
  verifyOneXBetShareCode,
  getOneXBetAndroidState,
  saveOneXBetAndroidRecord,
  publishOneXBetAndroidRecordToTelegram,
  deleteOneXBetAndroidRecord,
  listVerifiedOneXBetAndroidCodesBySession,
  upsertLinkedOneXBetCodeRecord,
} from "./src/server/oneXBetAndroidModule";
import {
  attemptAutoRetrieveOneXBetCode,
  getAutoRetrieverConfigStatus,
} from "./src/server/oneXBetAutoRetriever";
import {
  generateBookingCodesWithManageBetCodes,
  getManageBetCodesUsage,
  isManageBetCodesConfigured,
  SupportedBookmakerTarget,
} from "./src/server/manageBetCodesClient";
import {
  fetchSourceSafely,
  getBrowserSourceArchitectureStatus,
} from "./src/server/browserSourceService";
import { parseOneXBetFifaFeed, findDailyPenaltyTip, generateFallbackFifaData, generateDynamicFifaData, cleanFifaTeamName } from "./src/utils/fifaMatches";
import { getCanonicalTeamName, getMatchDeduplicationKey, deduplicateMatchList, areSameMatchFixture } from "./src/utils/teamNormalizer";
import { selectPriorityMatches, MAX_SELECTED_MATCHES, isExcludedSpecialFixture } from "./src/utils/matchSelection";
import {
  getAllUsers,
  getUserById,
  getUserByEmail,
  registerUser,
  loginUser,
  loginWithGoogle,
  updateUserStatus,
  updateUserCoins,
  setUserVipAccess,
  consumeCoin,
  deleteUser,
  updateUserProfile,
  purgeTestAccounts,
  logoutUser,
  setUserOnline,
  restoreUserSession,
  isUserDeletedByAdmin,
  getUserFavoriteLeagues,
  updateUserFavoriteLeagues,
  getUserTokenVersion,
  isUserPasswordScryptHashed,
  verifyUserPassword,
  updateUserPassword,
  incrementUserTokenVersion,
} from "./src/server/userManager";
import {
  sanitizeMessageText,
  getUserOwnThread,
  sendUserMessage,
  listAllThreadsForAdmin,
  markThreadReadByAdmin,
  sendAdminReply,
  deleteThreadByAdmin,
} from "./src/server/messagesManager";
import {
  canViewPredictions,
  redactFootballMatch,
  redactFifaMatch,
  redactSegaMatch,
  redactSegaHistoryEntry,
  redactMatchAiSummary,
  redactMatchAiDetail,
  redactWorldOverview,
  redactWorldCompetitionDetail,
} from "./src/server/predictionAccess";
import { evaluateVipAccess } from "./src/utils/vipAccess";
import {
  getVapidPublicKey,
  registerSubscription,
  removeSubscription,
  updateFavoritedMatches,
  updatePushPreferences,
  sendTestNotification,
  checkAndSendUpcomingMatchAlerts,
  checkAndSendPeriodicAlerts,
  getSubscriptionCount,
  sendWelcomeBonusPushNotification,
  getAdminPushOverview,
  sendAdminBroadcastPush,
  sendAdminUserPush,
  PushNotificationCategory
} from "./src/server/pushNotificationService";
import { registerFcmToken } from "./src/server/fcmNativeBridge";
import {
  getFortuneState,
  startFortuneRound,
  pickFortuneCell,
  cashoutFortuneRound,
  autoPlayFortuneRound,
  updateFortuneSettings,
  refillFortuneDemoBalance,
} from "./src/server/appleFortuneEngine";
import {
  getCrashStateForUser,
  addCrashMultipliersForUser,
  deleteCrashEntryForUser,
  clearCrashHistoryForUser,
  createCrashReportForUser,
  deleteCrashReportForUser,
} from "./src/server/crashEngine";
import {
  getFortunePommeStateForUser,
  recordFortunePommeSimulationRound,
  runAndSaveFortunePommeAnalysis,
  toggleFortunePommeAutoAnalysis,
  deleteFortunePommeAnalysis,
  clearFortunePommeLocalData,
} from "./src/server/fortunePommeEngine";
import {
  getAviatorOverviewForUser,
  syncAllAviatorSourcesForUser,
  importAuthorizedAviatorDataForUser,
  deleteAuthorizedAviatorTableForUser,
  getAviatorTableAnalysisForUser,
  getAviatorTableHistoryForUser,
  getAviatorComparisonForUser,
  getAviatorSyncLogs,
} from "./src/server/aviatorMultiSourceEngine";
import {
  getAviatorStatsPublicData,
  getAllCrashPublicSourcesData,
  getCrashPublicSourceData,
  isCrashPublicSourceId,
  startAviatorStatsAutoRefresh,
} from "./src/server/aviatorStatsConnector";
import {
  fetchRealFc26PenaltyFeed,
  fetchRealFc26PenaltyMatchDetail,
  getFc26PenaltyConnectorHealth,
  invalidateFc26PenaltyCache,
} from "./src/server/oneXBetFc26PenaltyConnector";
import {
  recordVisitorActivity,
  getAdminVisitorAnalytics,
  flushVisitorAnalyticsNow,
} from "./src/server/visitorAnalytics";
import {
  getEffectiveVipConfig,
  updateVipConfig,
  buildPublicVipPayload,
} from "./src/server/vipConfigManager";
import {
  analyzeSelectedMatchesForVideo,
  generateFrenchVoiceoverAudio,
  VideoAiApiError,
} from "./src/server/videoAiEngine";
import {
  createVideoExportJob,
  appendVideoExportFramesChunk,
  finalizeAndVerifyVideoExport,
  getVerifiedExportFileMeta,
} from "./src/server/videoExportManager";
import { publishVideoToTelegramManual } from "./src/server/telegramPublisher";
import {
  getTipsterDirectory,
  getTipsterProfilePayload,
  toggleFollowTipster,
  publishTipsterPrediction,
  claimTipsterChallenge,
  syncAndSettleTipsterPredictions,
} from "./src/server/tipsterManager";
import {
  buildMatchAiCardSummaries,
  analyzeMatchWithAi,
  getCachedMatchAiAnalysis,
  getMatchRealDossierQuick,
  MatchAiApiError,
} from "./src/server/matchAiAnalyzer";
import {
  fetchExtendedWorldChampionshipMatches,
  getCachedExtendedChampionshipMatches,
  buildWorldChampionshipsOverview,
  getWorldCompetitionDetail,
} from "./src/server/championshipsManager";
import { getApiFootballDiagnostics } from "./src/server/apiFootballV3Client";
import {
  fetchAllOneXBetFootballData,
  fetchOneXBetLiveFootball,
  getOneXBetFootballDiagnostics,
  getOneXBetTrackedFinishedToday,
} from "./src/server/oneXBetFootballConnector";
import {
  getGeminiConfigStatus,
  validateGeminiServerConfig,
  verifyGeminiApiConnection,
} from "./src/server/geminiResilientClient";
import {
  recordHttpRequest,
  recordUpstreamHealth,
  recordServerCrashOrException,
  recordClientMonitoringEvent,
  getPublicHealthSnapshot,
  getAdminMonitoringReport,
} from "./src/server/systemMonitor";

dotenv.config();
setGlobalPoissonConfig(readPoissonConfig(), { persistLocal: false, emitEvent: false });

const geminiStartupConfig = validateGeminiServerConfig();
if (geminiStartupConfig.configured) {
  console.log(`[Gemini AI] Clé API configurée côté serveur (longueur=${geminiStartupConfig.keyLength}).`);
} else {
  console.warn(`[Gemini AI] ATTENTION : ${geminiStartupConfig.reason}`);
}

const app = express();
app.set("trust proxy", 1);
const PORT = 3000;

// Redirection HTTP -> HTTPS et www -> domaine principal en production (hôtes officiels uniquement)
const CANONICAL_PUBLIC_HOSTS = new Set([
  "denjxz12bet-pronostics.com",
  "www.denjxz12bet-pronostics.com",
]);
app.use((req, res, next) => {
  if (process.env.NODE_ENV !== "production") return next();
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  const host = String(req.hostname || "").toLowerCase();
  if (
    CANONICAL_PUBLIC_HOSTS.has(host) &&
    (forwardedProto === "http" || host === "www.denjxz12bet-pronostics.com")
  ) {
    return res.redirect(301, `https://denjxz12bet-pronostics.com${req.originalUrl}`);
  }
  if (forwardedProto === "https" && CANONICAL_PUBLIC_HOSTS.has(host)) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
});

// Clé API sportive officielle fournie par l'administrateur pour Football Réel
export const FOOTBALL_DATA_API_KEY =
  process.env.FOOTBALL_DATA_API_KEY || "c7b5f856282c4e9f89743a5c9710c370";

app.use(express.json({ limit: "25mb" }));
app.use(express.urlencoded({ extended: true, limit: "25mb" }));

// En-têtes CORS pour autoriser les requêtes cross-origin ou iframe avec cookies de session
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.header("Access-Control-Allow-Origin", origin);
    res.header("Access-Control-Allow-Credentials", "true");
    res.header("Vary", "Origin");
  } else {
    res.header("Access-Control-Allow-Origin", "*");
  }
  res.header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  res.header(
    "Access-Control-Allow-Headers",
    "Origin, X-Requested-With, Content-Type, Accept, Authorization, X-Session-Token, X-App-Version, X-App-Build-Id"
  );
  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  next();
});

// Moniteur temps réel des requêtes /api/* & garde anti-504 Gateway Timeout
app.use((req, res, next) => {
  if (!req.path.startsWith("/api/")) {
    return next();
  }

  const startMs = Date.now();
  let recorded = false;
  const finalizeMetric = () => {
    if (recorded) return;
    recorded = true;
    if (req.path === "/api/monitoring/client-error" || req.path === "/api/health") {
      return;
    }
    recordHttpRequest({
      method: req.method,
      path: req.path,
      statusCode: res.statusCode || 200,
      durationMs: Date.now() - startMs,
    });
  };

  res.on("finish", finalizeMetric);
  res.on("close", () => {
    if (!res.writableEnded) {
      finalizeMetric();
    }
  });

  // Exempter les flux SSE live de la coupure automatique
  if (req.path.includes("/stream")) {
    return next();
  }

  const isLongRoute =
    req.path.startsWith("/api/video-ai/") ||
    req.path.startsWith("/api/match-ai/") ||
    req.path.startsWith("/api/coupons/generate-booking-codes") ||
    req.path.startsWith("/api/admin/source/");
  const timeoutLimitMs = isLongRoute ? 55000 : 28000;

  // Filet anti-ERR_HTTP_HEADERS_SENT : neutralise proprement les écritures tardives
  // si le garde-fou 504 ou une réponse précédente a déjà envoyé les en-têtes.
  let timedOut = false;
  const origSetHeader = res.setHeader.bind(res);
  const origSet = res.set.bind(res);
  const origHeader = res.header.bind(res);
  const origStatus = res.status.bind(res);
  const origJson = res.json.bind(res);
  const origSend = res.send.bind(res);
  const origSendFile = res.sendFile.bind(res);
  const origRedirect = res.redirect.bind(res);
  const origEnd = res.end.bind(res);

  const isLocked = () => timedOut || res.headersSent || res.writableEnded;

  res.setHeader = ((name: string, value: number | string | readonly string[]) => {
    if (isLocked()) return res;
    return origSetHeader(name, value);
  }) as typeof res.setHeader;

  res.set = ((...args: any[]) => {
    if (isLocked()) return res;
    return (origSet as any)(...args);
  }) as typeof res.set;

  res.header = ((...args: any[]) => {
    if (isLocked()) return res;
    return (origHeader as any)(...args);
  }) as typeof res.header;

  res.status = ((code: number) => {
    if (isLocked()) return res;
    return origStatus(code);
  }) as typeof res.status;

  res.json = ((body?: any) => {
    if (isLocked()) return res;
    return origJson(body);
  }) as typeof res.json;

  res.send = ((body?: any) => {
    if (isLocked()) return res;
    return origSend(body);
  }) as typeof res.send;

  res.sendFile = ((...args: any[]) => {
    if (isLocked()) return;
    return (origSendFile as any)(...args);
  }) as typeof res.sendFile;

  res.redirect = ((...args: any[]) => {
    if (isLocked()) return;
    return (origRedirect as any)(...args);
  }) as typeof res.redirect;

  res.end = ((...args: any[]) => {
    if (timedOut || res.writableEnded) return res;
    return (origEnd as any)(...args);
  }) as typeof res.end;

  const guardTimer = setTimeout(() => {
    if (!res.headersSent && !res.writableEnded) {
      recordHttpRequest({
        method: req.method,
        path: req.path,
        statusCode: 504,
        durationMs: Date.now() - startMs,
      });
      recorded = true;
      origStatus(504);
      origJson({
        success: false,
        errorCode: "GATEWAY_TIMEOUT",
        error: "Délai de réponse dépassé côté serveur. Veuillez réessayer dans un instant.",
      });
      timedOut = true;
    }
  }, timeoutLimitMs);

  res.on("finish", () => clearTimeout(guardTimer));
  res.on("close", () => clearTimeout(guardTimer));

  next();
});

// ==========================================
// GESTION DE SESSION PERSISTANTE SIGNÉE (HMAC-SHA256)
function formatAbidjanDateParts(dateInput?: string | number | Date): { dateISO: string; timeHHMM: string } {
  const dt = dateInput ? new Date(dateInput) : new Date();
  const safeDt = Number.isNaN(dt.getTime()) ? new Date() : dt;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Abidjan",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(safeDt);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "00";
  const hh = String(Number(get("hour")) % 24).padStart(2, "0");
  return {
    dateISO: `${get("year")}-${get("month")}-${get("day")}`,
    timeHHMM: `${hh}:${get("minute")}`,
  };
}

// ==========================================
const SESSION_COOKIE_NAME = "denjxz12_session";
const SESSION_MAX_AGE_SECONDS = 365 * 24 * 60 * 60; // 1 an de persistance permanente
const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  crypto
    .createHash("sha256")
    .update(`${FOOTBALL_DATA_API_KEY}::denjxz12-bet-persistent-session-v1`)
    .digest("hex");

function createSessionToken(user: { id: string; email: string; tokenVersion?: number }): string {
  const tv = Number(user.tokenVersion || getUserTokenVersion(user.id) || 1);
  const payload = Buffer.from(
    JSON.stringify({
      userId: user.id,
      email: (user.email || "").trim().toLowerCase(),
      tv,
      iat: Date.now(),
    })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function verifySessionToken(
  token: string | undefined
): { userId: string; email: string; tv: number | null } | null {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  try {
    const expectedSig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!decoded?.userId) return null;
    return {
      userId: String(decoded.userId || ""),
      email: String(decoded.email || "").trim().toLowerCase(),
      tv: decoded.tv !== undefined && Number.isFinite(Number(decoded.tv)) ? Number(decoded.tv) : null,
    };
  } catch {
    return null;
  }
}

function auditReq(
  req: express.Request,
  input: Omit<Parameters<typeof recordSecurityAudit>[0], "ip" | "userAgent" | "route" | "method">
) {
  recordSecurityAudit({
    ...input,
    route: req.path,
    method: req.method,
    ip: extractClientIp(req.headers as Record<string, unknown>, req.socket?.remoteAddress),
    userAgent: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"] : undefined,
  });
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      try {
        map[key] = decodeURIComponent(val);
      } catch {
        map[key] = val;
      }
    }
  }
  return map;
}

function extractSessionTokenFromReq(req: express.Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  const customHeader = req.headers["x-session-token"];
  if (typeof customHeader === "string" && customHeader.trim()) {
    return customHeader.trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME];
}

function isHttpsRequest(req: express.Request): boolean {
  const proto = String(req.headers["x-forwarded-proto"] || "").toLowerCase();
  const origin = String(req.headers.origin || "").toLowerCase();
  const referer = String(req.headers.referer || "").toLowerCase();
  return (
    req.secure ||
    proto.includes("https") ||
    origin.startsWith("https://") ||
    referer.startsWith("https://")
  );
}

function setSessionCookie(req: express.Request, res: express.Response, token: string): void {
  const https = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
    "HttpOnly",
    https ? "SameSite=None" : "SameSite=Lax",
  ];
  if (https) {
    parts.push("Secure");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}

function clearSessionCookie(req: express.Request, res: express.Response): void {
  const https = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "Max-Age=0",
    "HttpOnly",
    https ? "SameSite=None" : "SameSite=Lax",
  ];
  if (https) {
    parts.push("Secure");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}

/**
 * Résout l'utilisateur authentifié strictement par identifiant de compte serveur
 * depuis le cookie HttpOnly signé ou le header Bearer / X-Session-Token.
 * Vérifie aussi la version de session (tokenVersion) pour supporter la révocation instantanée.
 */
function resolveAuthenticatedUser(req: express.Request) {
  const tokenData = verifySessionToken(extractSessionTokenFromReq(req));
  if (!tokenData || !tokenData.userId) return null;
  const user = getUserById(tokenData.userId);
  if (!user) return null;
  if (tokenData.tv !== null && Number(user.tokenVersion || 1) !== tokenData.tv) {
    return null;
  }
  return user;
}

/**
 * Middleware strict anti-contournement :
 * Bloque tout accès direct aux pronostics Football Réel et Jeux Virtuels FIFA
 * si l'utilisateur n'est pas membre VIP actif (ou propriétaire unique).
 */
function requireVipMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  const user = resolveAuthenticatedUser(req);
  if (!user) {
    return res.status(403).json({
      success: false,
      vipRequired: true,
      vipExpired: false,
      error: "Accès réservé aux membres VIP. Veuillez activer un abonnement VIP valide.",
      matches: [],
      leagues: [],
      coupons: [],
    });
  }

  const vipInfo = evaluateVipAccess(user);
  if (!vipInfo.isVipActive) {
    return res.status(403).json({
      success: false,
      vipRequired: true,
      vipExpired: vipInfo.isExpired,
      error: vipInfo.isExpired
        ? "Votre abonnement VIP a expiré. Veuillez renouveler votre accès pour débloquer Football Réel et FIFA Virtuel."
        : "Accès exclusivement réservé aux membres VIP. Activez un abonnement VIP pour consulter les matchs et pronostics.",
      matches: [],
      leagues: [],
      coupons: [],
    });
  }

  next();
}

/**
 * Middleware PROPRIÉTAIRE UNIQUE (OWNER) :
 * Seul le compte dont l'identifiant serveur immuable correspond à OWNER_ACCOUNT_ID
 * ET dont le rôle serveur est strictement 'OWNER' est autorisé.
 * Tout autre compte (utilisateur ou administrateur secondaire) est bloqué et journalisé.
 */
function requireOwnerMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  const user = resolveAuthenticatedUser(req);
  if (!user) {
    auditReq(req, {
      action: "UNAUTHORIZED_OWNER_ACCESS",
      severity: "warning",
      actorId: null,
      actorRole: null,
      summary: `Accès propriétaire refusé (non authentifié) sur ${req.method} ${req.path}`,
    });
    return res.status(401).json({
      success: false,
      error: "Authentification propriétaire requise.",
    });
  }

  if (!isOwnerAccount(user)) {
    auditReq(req, {
      action: "UNAUTHORIZED_OWNER_ACCESS",
      severity: "critical",
      actorId: user.id,
      actorRole: user.role,
      summary: `Tentative d'accès non autorisé à une ressource propriétaire par ${user.id} (${user.role})`,
    });
    return res.status(403).json({
      success: false,
      error: "Accès strictement réservé au propriétaire unique de DENJXZ12 BET.",
    });
  }

  (req as any).authUser = user;
  (req as any).user = user;
  next();
}

// Alias conservé pour toutes les routes sensibles existantes : elles exigent désormais strictement le rôle OWNER unique.
const requireAdminMiddleware = requireOwnerMiddleware;

/**
 * Vérification d'authentification renforcée (Step-Up) du propriétaire pour les actions sensibles.
 */
function hasValidOwnerStepUp(req: express.Request, ownerUser: { id: string; tokenVersion?: number }): {
  ok: boolean;
  expiresAt?: string;
} {
  const settings = getOwnerSecuritySettings();
  if (!settings.requireStepUpForSensitiveActions) {
    return { ok: true };
  }
  const rawToken =
    typeof req.headers["x-owner-stepup-token"] === "string"
      ? req.headers["x-owner-stepup-token"].trim()
      : undefined;
  const check = verifyOwnerStepUpToken(
    SESSION_SECRET,
    rawToken,
    ownerUser.id,
    Number(ownerUser.tokenVersion || 1)
  );
  return { ok: check.valid, expiresAt: check.expiresAt };
}

function requireOwnerStepUpMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const user = resolveAuthenticatedUser(req);
  if (!user || !isOwnerAccount(user)) {
    return res.status(403).json({
      success: false,
      error: "Accès strictement réservé au propriétaire unique.",
    });
  }
  const check = hasValidOwnerStepUp(req, user);
  if (!check.ok) {
    return res.status(403).json({
      success: false,
      stepUpRequired: true,
      error: "Authentification renforcée requise : confirmez votre mot de passe propriétaire pour exécuter cette action sensible.",
    });
  }
  next();
}

/**
 * Middleware d'authentification utilisateur actif (utilisateur normal ou propriétaire).
 */
function requireAuthMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  const user = resolveAuthenticatedUser(req);
  if (!user) {
    return res.status(401).json({
      success: false,
      error: "Connexion requise pour accéder à cette fonctionnalité.",
    });
  }

  if (!isOwnerAccount(user) && user.status === "SUSPENDED") {
    return res.status(403).json({
      success: false,
      error: "Compte suspendu par le propriétaire.",
    });
  }
  (req as any).authUser = user;
  next();
}

// Stockage dynamique en mémoire des matchs réels
let cachedFootballMatches: MatchData[] = [];
let lastFootballFetchTime: number = 0;
let lastFdSourceOk: boolean = true;
let lastEspnSourceOk: boolean = true;
let lastOneXBetSourceOk: boolean = true;
let lastOneXBetMirror: string | null = null;
let lastOneXBetError: string | undefined;
let lastSourceAvailable: boolean = true;
let lastFdError: string | undefined;
let lastEspnError: string | undefined;

// Registre en mémoire des cotes d'ouverture (détection de volatilité ouverture -> direct)
const openingOddsRegistry = new Map<string, { v1: number; vx: number; v2: number }>();

function captureOrGetOpeningOdds(key: string, candidate: { v1: number; vx: number; v2: number }) {
  const existing = openingOddsRegistry.get(key);
  if (existing) return existing;
  openingOddsRegistry.set(key, { ...candidate });
  return candidate;
}

// File des matchs personnalisés ajoutés via l'administration (vide par défaut, ZÉRO match forcé ou inventé)
let customUserMatches: MatchData[] = [];

// Correspondance des compétitions Football-Data.org vers nos libellés officiels
const FOOTBALL_DATA_COMPETITIONS: Record<string, { name: string; category: string; emblem?: string }> = {
  PL: { name: "Premier League", category: "Angleterre", emblem: "🦁" },
  CL: { name: "Ligue des Champions", category: "Europe", emblem: "🏆" },
  FL1: { name: "Ligue 1", category: "France", emblem: "⚽" },
  PD: { name: "La Liga", category: "Espagne", emblem: "🇪🇸" },
  SA: { name: "Serie A", category: "Italie", emblem: "🇮🇹" },
  BL1: { name: "Bundesliga", category: "Allemagne", emblem: "🇩🇪" },
  ELC: { name: "Championship", category: "Angleterre", emblem: "🏴󠁧󠁢󠁥󠁮󠁧󠁿" },
  DED: { name: "Eredivisie", category: "Pays-Bas", emblem: "🇳🇱" },
  PPL: { name: "Primeira Liga", category: "Portugal", emblem: "🇵🇹" },
  BSA: { name: "Série A Brasil", category: "Brésil", emblem: "🇧🇷" },
  CLI: { name: "Copa Libertadores", category: "Amérique du Sud", emblem: "🏆" },
  WC: { name: "Coupe du Monde", category: "International", emblem: "🌍" },
  EC: { name: "Euro / Nations", category: "Europe", emblem: "⭐" },
  UNL: { name: "Ligue des Nations UEFA", category: "Équipes Nationales", emblem: "🇪🇺" },
  INT_FRIENDLY: { name: "Matchs Amicaux Internationaux", category: "Équipes Nationales", emblem: "🌍" }
};

// Grands championnats de football réel officiels 1xBet (ESPN & flux direct)
const REAL_FOOTBALL_LEAGUES = [
  // Compétitions Internationales & Équipes Nationales Phares
  { slug: "uefa.nations", name: "Ligue des Nations UEFA", category: "Équipes Nationales", emblem: "🇪🇺" },
  { slug: "fifa.friendly", name: "Matchs Amicaux Internationaux", category: "Équipes Nationales", emblem: "🌍" },

  // Coupes Européennes & Internationales
  { slug: "uefa.champions", name: "Ligue des Champions", category: "Europe", emblem: "🏆" },
  { slug: "uefa.europa", name: "Europa League", category: "Europe", emblem: "⭐" },
  { slug: "uefa.europa.conf", name: "Conference League", category: "Europe", emblem: "🏅" },
  { slug: "conmebol.libertadores", name: "Copa Libertadores", category: "Amérique du Sud", emblem: "🏆" },
  { slug: "caf.champions", name: "CAF Ligue des Champions", category: "Afrique", emblem: "🌍" },

  // Top 5 Championnats Européens (1xBet Stars)
  { slug: "eng.1", name: "Premier League", category: "Angleterre", emblem: "🦁" },
  { slug: "esp.1", name: "La Liga", category: "Espagne", emblem: "🇪🇸" },
  { slug: "esp.copa_del_rey", name: "Copa del Rey", category: "Espagne", emblem: "🏆" },
  { slug: "esp.super_cup", name: "Supercoupe d'Espagne", category: "Espagne", emblem: "🇪🇸" },
  { slug: "ita.1", name: "Serie A", category: "Italie", emblem: "🇮🇹" },
  { slug: "ita.coppa_italia", name: "Coppa Italia", category: "Italie", emblem: "🇮🇹" },
  { slug: "ger.1", name: "Bundesliga", category: "Allemagne", emblem: "🇩🇪" },
  { slug: "ger.dfb_pokal", name: "Coupe d'Allemagne (DFB-Pokal)", category: "Allemagne", emblem: "🇩🇪" },
  { slug: "fra.1", name: "Ligue 1", category: "France", emblem: "⚽" },
  { slug: "fra.coupe_de_france", name: "Coupe de France", category: "France", emblem: "🇫🇷" },
  { slug: "eng.fa", name: "FA Cup", category: "Angleterre", emblem: "🦁" },
  { slug: "eng.league_cup", name: "EFL Carabao Cup", category: "Angleterre", emblem: "🏴󠁧󠁢󠁥󠁮󠁧󠁿" },

  // Deuxièmes divisions majeures très prisées sur 1xBet
  { slug: "eng.2", name: "Championship", category: "Angleterre", emblem: "🏴󠁧󠁢󠁥󠁮󠁧󠁿" },
  { slug: "esp.2", name: "La Liga 2", category: "Espagne", emblem: "🇪🇸" },
  { slug: "ita.2", name: "Serie B", category: "Italie", emblem: "🇮🇹" },
  { slug: "ger.2", name: "2. Bundesliga", category: "Allemagne", emblem: "🇩🇪" },
  { slug: "fra.2", name: "Ligue 2", category: "France", emblem: "🇫🇷" },

  // Autres Championnats Européens Phares
  { slug: "ned.1", name: "Eredivisie", category: "Pays-Bas", emblem: "🇳🇱" },
  { slug: "por.1", name: "Primeira Liga", category: "Portugal", emblem: "🇵🇹" },
  { slug: "tur.1", name: "Süper Lig", category: "Turquie", emblem: "🇹🇷" },
  { slug: "bel.1", name: "Pro League", category: "Belgique", emblem: "🇧🇪" },
  { slug: "sco.1", name: "Premiership", category: "Écosse", emblem: "🏴󠁧󠁢󠁳󠁣󠁴󠁿" },
  { slug: "sco.2", name: "Championship (Écosse)", category: "Écosse", emblem: "🏴󠁧󠁢󠁳󠁣󠁴󠁿" },
  { slug: "gre.1", name: "Superligue Ellàda (Grèce)", category: "Grèce", emblem: "🇬🇷" },
  { slug: "rsa.1", name: "Premiership (Afrique du Sud)", category: "Afrique du Sud", emblem: "🇿🇦" },

  // Amériques, Arabie Saoudite & International
  { slug: "bra.1", name: "Série A Brasil", category: "Brésil", emblem: "🇧🇷" },
  { slug: "arg.1", name: "Primera División", category: "Argentine", emblem: "🇦🇷" },
  { slug: "usa.1", name: "MLS", category: "États-Unis", emblem: "🇺🇸" },
  { slug: "ksa.1", name: "Saudi Pro League", category: "Arabie Saoudite", emblem: "🇸🇦" },
  { slug: "mex.1", name: "Liga MX", category: "Mexique", emblem: "🇲🇽" },
];

function cleanTeamName(name: string): string {
  if (!name) return "Équipe";
  return name
    .replace(/\s+FC$/, "")
    .replace(/\s+CF$/, "")
    .replace(/^FC\s+/, "")
    .replace(/^SSC\s+/, "")
    .replace(/^AFC\s+/, "")
    .replace(/^CD\s+/, "")
    .replace(/^CR\s+/, "")
    .replace(/^EC\s+/, "")
    .trim();
}

function parseOdd(val: any): number | undefined {
  if (val === undefined || val === null) return undefined;
  const s = String(val).trim();
  const n = parseFloat(s.replace("+", ""));
  if (isNaN(n)) return undefined;
  if (n > 0) return parseFloat((1 + n / 100).toFixed(2));
  if (n < 0) return parseFloat((1 + 100 / Math.abs(n)).toFixed(2));
  return undefined;
}

/**
 * Récupère les matchs directement depuis Football-Data.org avec la clé sportive fournie
 */
async function fetchFromFootballDataOrg(): Promise<MatchData[]> {
  try {
    const today = new Date().toISOString().split("T")[0];
    const tenDaysAhead = new Date(Date.now() + 10 * 86400000).toISOString().split("T")[0];
    const url = `https://api.football-data.org/v4/matches?dateFrom=${today}&dateTo=${tenDaysAhead}`;

    const fdStart = Date.now();
    const res = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      headers: {
        "X-Auth-Token": FOOTBALL_DATA_API_KEY,
        "User-Agent": "DENJXZ12BET/1.0"
      }
    });

    if (!res.ok) {
      lastFdSourceOk = false;
      lastFdError = `Football-Data HTTP ${res.status}`;
      recordUpstreamHealth({
        service: "footballData",
        ok: false,
        latencyMs: Date.now() - fdStart,
        error: lastFdError,
      });
      return [];
    }

    const data = await res.json();
    lastFdSourceOk = true;
    lastFdError = undefined;
    recordUpstreamHealth({
      service: "footballData",
      ok: true,
      latencyMs: Date.now() - fdStart,
    });
    const rawMatches = data.matches || [];
    const parsedMatches: MatchData[] = [];

    for (const m of rawMatches) {
      const compInfo = FOOTBALL_DATA_COMPETITIONS[m.competition?.code] || {
        name: m.competition?.name || "Football Pro",
        category: m.area?.name || "Mondial",
        emblem: "⚽"
      };

      const team1 = cleanTeamName(m.homeTeam?.shortName || m.homeTeam?.name || "Équipe 1");
      const team2 = cleanTeamName(m.awayTeam?.shortName || m.awayTeam?.name || "Équipe 2");

      const abidjanParts = formatAbidjanDateParts(m.utcDate);
      const startTime = abidjanParts.timeHHMM;
      const startDate = m.utcDate ? abidjanParts.dateISO : today;

      const rawStatus = m.status;
      const isLive = rawStatus === "IN_PLAY" || rawStatus === "PAUSED";
      const isFinished = rawStatus === "FINISHED" || rawStatus === "AWARDED";
      const status: 'LIVE' | 'UPCOMING' | 'FINISHED' = isLive ? "LIVE" : isFinished ? "FINISHED" : "UPCOMING";

      const scoreT1 = m.score?.fullTime?.home ?? m.score?.halfTime?.home ?? (isLive ? 0 : undefined);
      const scoreT2 = m.score?.fullTime?.away ?? m.score?.halfTime?.away ?? (isLive ? 0 : undefined);

      // Cotes de marché individualisées & réalistes calculées selon les profils d'équipes et différentiel de force
      const indStats = generateRealisticIndividualOdds(team1, team2, compInfo.name);
      const v1 = indStats.v1;
      const vx = indStats.vx;
      const v2 = indStats.v2;
      const overTotal = indStats.overTotal;

      const fdRegKey = getMatchDeduplicationKey(getCanonicalTeamName(team1), getCanonicalTeamName(team2), startDate);
      const trackedOpen = captureOrGetOpeningOdds(fdRegKey, { v1, vx, v2 });

      const last5ResultsT1 = generateIndividualRecentForm(team1, indStats.profile1.rating);
      const last5ResultsT2 = generateIndividualRecentForm(team2, indStats.profile2.rating);
      const headToHead = generateHeadToHeadHistory(team1, team2, compInfo.name);

      const mathAnalysis = computeDENJXZ12BetPrediction(
        team1,
        team2,
        v1,
        vx,
        v2,
        overTotal,
        undefined,
        undefined,
        {
          league: compInfo.name,
          last5ResultsT1,
          last5ResultsT2,
          headToHead,
        }
      );

      const startTimestamp = m.utcDate ? new Date(m.utcDate).getTime() : Date.now();
      parsedMatches.push({
        id: `fd-${m.id}`,
        league: compInfo.name,
        leagueCategory: compInfo.category,
        team1,
        team2,
        team1Logo: m.homeTeam?.crest || undefined,
        team2Logo: m.awayTeam?.crest || undefined,
        startTime,
        startDate,
        startTimestamp: !isNaN(startTimestamp) ? startTimestamp : Date.now(),
        status,
        sportType: "football",
        source: "DENJXZ12 BET",
        headToHead,
        score: (isLive || isFinished) && scoreT1 !== undefined && scoreT2 !== undefined ? {
          t1: scoreT1,
          t2: scoreT2,
          period: isLive ? (rawStatus === "PAUSED" ? "Mi-temps" : "En direct") : "Terminé"
        } : undefined,
        odds: undefined,
        isVerified: true,
        prediction: {
          badge: mathAnalysis.recommendedBet,
          confidence: mathAnalysis.confidencePercent,
          riskLevel: mathAnalysis.riskLevel,
          explanation: mathAnalysis.mathFormulaExplanation,
          reliabilityScore: mathAnalysis.reliabilityScore,
          reliabilityTier: mathAnalysis.reliabilityTier,
          reliabilityBadge: mathAnalysis.reliabilityBadge,
          reliabilityLabel: mathAnalysis.reliabilityLabel,
          predictedHalfTime: mathAnalysis.predictedHalfTime,
          predictedFullTime: mathAnalysis.predictedFullTime,
          secondaryBet: mathAnalysis.secondaryBet,
          keyFactors: mathAnalysis.keyFactors,
          xGDifferential: mathAnalysis.xGDifferential,
          safeAlternative: mathAnalysis.safeAlternative,
          safetyBet: mathAnalysis.safetyBet,
          safetyOdd: mathAnalysis.safetyOdd,
          safetyConfidence: mathAnalysis.safetyConfidence,
          isValueBet: mathAnalysis.isValueBet,
          expectedValue: mathAnalysis.expectedValue,
          primaryBetOdd: mathAnalysis.primaryBetOdd,
          expertPick: mathAnalysis.expertPick,
          winProbability: mathAnalysis.winProbability,
          probableScores: mathAnalysis.probableScores,
          topExactScore: mathAnalysis.topExactScore,
          overUnder: mathAnalysis.overUnder,
          btts: mathAnalysis.btts,
          corners: mathAnalysis.corners,
          penaltyPrediction: mathAnalysis.penaltyPrediction,
          isAiCertified: mathAnalysis.isAiCertified,
          certificationReason: mathAnalysis.certificationReason
        },
        stats: {
          probT1: mathAnalysis.realFairProb1,
          probDraw: mathAnalysis.realFairProbX,
          probT2: mathAnalysis.realFairProb2,
          over25Prob: mathAnalysis.over25ProbPercent,
          expertPick: mathAnalysis.expertPick,
          winProbability: mathAnalysis.winProbability,
          probableScores: mathAnalysis.probableScores,
          topExactScore: mathAnalysis.topExactScore,
          overUnder: mathAnalysis.overUnder,
          btts: mathAnalysis.btts,
          corners: mathAnalysis.corners,
          last5CornersT1: mathAnalysis.corners.last5CornersT1,
          last5CornersT2: mathAnalysis.corners.last5CornersT2,
          headToHead,
          venue: undefined,
          last5ResultsT1,
          last5ResultsT2
        }
      });
    }

    return parsedMatches;
  } catch (err: any) {
    lastFdSourceOk = false;
    lastFdError = err?.message || "Erreur réseau Football-Data";
    return [];
  }
}

/**
 * Récupère les matchs directement depuis ESPN Scoreboard (pour compléter ou secourir)
 */
async function fetchFromESPN(): Promise<MatchData[]> {
  const matches: MatchData[] = [];
  const espnStart = Date.now();
  try {
    const todayCompact = formatAbidjanDateParts(new Date()).dateISO.replace(/-/g, "");
    const leagueRequests = REAL_FOOTBALL_LEAGUES.map(async (l) => {
      const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${l.slug}/scoreboard`, {
        signal: AbortSignal.timeout(6500),
        headers: { "User-Agent": "DENJXZ12BET/1.0" }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      return { league: l, events: (data.events || []) as any[], isGlobal: false };
    });

    const globalTodayRequest = (async () => {
      const res = await fetch(
        `https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard?dates=${todayCompact}&limit=200`,
        {
          signal: AbortSignal.timeout(7000),
          headers: { "User-Agent": "DENJXZ12BET/1.0" }
        }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      return {
        league: { slug: "all", name: "Football Mondial", category: "International" },
        events: (data.events || []) as any[],
        isGlobal: true,
      };
    })();

    const results = await Promise.allSettled([...leagueRequests, globalTodayRequest]);

    const seenEspnEventIds = new Set<string>();
    let fulfilledCount = 0;
    for (const r of results) {
      if (r.status !== "fulfilled") continue;
      fulfilledCount++;
      const { league, events, isGlobal } = r.value;

      for (const ev of events) {
        const evIdStr = String(ev?.id || "");
        if (evIdStr && seenEspnEventIds.has(evIdStr)) continue;
        if (evIdStr) seenEspnEventIds.add(evIdStr);

        const statusName = String(ev?.status?.type?.name || "");
        const statusDesc = String(ev?.status?.type?.shortDetail || ev?.status?.type?.description || "");
        if (/CANCEL|POSTPON|ABANDON/i.test(statusName) || /cancel|postpon|annul|report/i.test(statusDesc)) {
          continue;
        }

        const comp = ev.competitions?.[0];
        if (!comp) continue;
        const resolvedLeagueName = isGlobal
          ? (ev.leagues?.[0]?.name || comp.notes?.[0]?.headline || ev.season?.slug?.replace(/^\d{4}(-\d{2})?-/, "").replace(/-/g, " ") || "Matchs du jour")
          : league.name;
        const resolvedLeagueLabel =
          typeof resolvedLeagueName === "string" && resolvedLeagueName.trim()
            ? resolvedLeagueName.trim().replace(/^club friendly$/i, "Matchs amicaux des clubs")
            : league.name;

        const competitors = comp.competitors || [];
        const t1Obj = competitors.find((c: any) => c.homeAway === "home") || competitors[0];
        const t2Obj = competitors.find((c: any) => c.homeAway === "away") || competitors[1];
        if (!t1Obj || !t2Obj) continue;

        const team1 = cleanTeamName(t1Obj.team?.name || t1Obj.team?.displayName || "Équipe 1");
        const team2 = cleanTeamName(t2Obj.team?.name || t2Obj.team?.displayName || "Équipe 2");

        const o = comp.odds?.[0];
        const espnOpenV1 = parseOdd(o?.moneyline?.home?.open?.odds);
        const espnOpenVx = parseOdd(o?.moneyline?.draw?.open?.odds);
        const espnOpenV2 = parseOdd(o?.moneyline?.away?.open?.odds);

        const espnCloseV1 = parseOdd(o?.moneyline?.home?.current?.odds || o?.moneyline?.home?.close?.odds || o?.moneyline?.home?.open?.odds);
        const espnCloseVx = parseOdd(o?.moneyline?.draw?.current?.odds || o?.moneyline?.draw?.close?.odds || o?.drawOdds?.moneyLine || o?.moneyline?.draw?.open?.odds);
        const espnCloseV2 = parseOdd(o?.moneyline?.away?.current?.odds || o?.moneyline?.away?.close?.odds || o?.moneyline?.away?.open?.odds);

        const indStats = generateRealisticIndividualOdds(team1, team2, league.name);
        const hasRealEspnOdds = Boolean(espnCloseV1 || espnCloseVx || espnCloseV2);
        const espnBookmaker = hasRealEspnOdds
          ? String(o?.provider?.name || "ESPN Bet").trim() || "ESPN Bet"
          : undefined;
        const v1 = espnCloseV1 || indStats.v1;
        const vx = espnCloseVx || indStats.vx;
        const v2 = espnCloseV2 || indStats.v2;
        const overTotal = Number(o?.overUnder) || indStats.overTotal;

        const matchDateKey = ev.date ? String(ev.date).split("T")[0] : new Date().toISOString().split("T")[0];
        const regKey = getMatchDeduplicationKey(getCanonicalTeamName(team1), getCanonicalTeamName(team2), matchDateKey);
        const trackedOpen = hasRealEspnOdds
          ? captureOrGetOpeningOdds(regKey, {
              v1: espnOpenV1 || espnCloseV1 || 0,
              vx: espnOpenVx || espnCloseVx || 0,
              v2: espnOpenV2 || espnCloseV2 || 0,
            })
          : { v1: undefined, vx: undefined, v2: undefined };
        const openingV1 = espnOpenV1 || (trackedOpen.v1 && trackedOpen.v1 > 1 ? trackedOpen.v1 : undefined);
        const openingVx = espnOpenVx || (trackedOpen.vx && trackedOpen.vx > 1 ? trackedOpen.vx : undefined);
        const openingV2 = espnOpenV2 || (trackedOpen.v2 && trackedOpen.v2 > 1 ? trackedOpen.v2 : undefined);

        const last5ResultsT1 = generateIndividualRecentForm(team1, indStats.profile1.rating);
        const last5ResultsT2 = generateIndividualRecentForm(team2, indStats.profile2.rating);
        const headToHead = generateHeadToHeadHistory(team1, team2, league.name);

        const mathAnalysis = computeDENJXZ12BetPrediction(
          team1,
          team2,
          v1,
          vx,
          v2,
          overTotal,
          undefined,
          undefined,
          {
            league: league.name,
            last5ResultsT1,
            last5ResultsT2,
            headToHead,
          }
        );

        const abidjanParts = formatAbidjanDateParts(ev.date);
        const startTime = abidjanParts.timeHHMM;
        const startDate = abidjanParts.dateISO;

        const state = ev.status?.type?.state;
        const isLive = state === "in";
        const isFinished = state === "post";
        const status = isLive ? "LIVE" : isFinished ? "FINISHED" : "UPCOMING";

        const scoreT1 = parseInt(t1Obj.score, 10);
        const scoreT2 = parseInt(t2Obj.score, 10);

        const espnTimestamp = ev.date ? new Date(ev.date).getTime() : Date.now();
        matches.push({
          id: `espn-${ev.id}`,
          league: resolvedLeagueLabel,
          leagueCategory: league.category,
          team1,
          team2,
          team1Logo: t1Obj.team?.logo || undefined,
          team2Logo: t2Obj.team?.logo || undefined,
          startTime,
          startDate,
          startTimestamp: !isNaN(espnTimestamp) ? espnTimestamp : Date.now(),
          status,
          sportType: 'football',
          source: 'DENJXZ12 BET',
          headToHead,
          score: (isLive || isFinished) && !isNaN(scoreT1) ? {
            t1: scoreT1,
            t2: scoreT2,
            period: ev.status?.type?.detail || ev.status?.displayClock || (isLive ? "En direct" : "Terminé")
          } : undefined,
          odds: hasRealEspnOdds
            ? {
                v1: espnCloseV1 || undefined,
                vx: espnCloseVx || undefined,
                v2: espnCloseV2 || undefined,
                openingV1,
                openingVx,
                openingV2,
                overTotal: Number(o?.overUnder) > 0 ? Number(o?.overUnder) : undefined,
                bookmaker: espnBookmaker,
                source: "ESPN",
                isRealBookmakerOdds: true,
                updatedAt: new Date().toISOString(),
              }
            : undefined,
          isVerified: true,
          prediction: {
            badge: mathAnalysis.recommendedBet,
            confidence: mathAnalysis.confidencePercent,
            riskLevel: mathAnalysis.riskLevel,
            explanation: mathAnalysis.mathFormulaExplanation,
            reliabilityScore: mathAnalysis.reliabilityScore,
            reliabilityTier: mathAnalysis.reliabilityTier,
            reliabilityBadge: mathAnalysis.reliabilityBadge,
            reliabilityLabel: mathAnalysis.reliabilityLabel,
            predictedHalfTime: mathAnalysis.predictedHalfTime,
            predictedFullTime: mathAnalysis.predictedFullTime,
            secondaryBet: mathAnalysis.secondaryBet,
            keyFactors: mathAnalysis.keyFactors,
            xGDifferential: mathAnalysis.xGDifferential,
            safeAlternative: mathAnalysis.safeAlternative,
            safetyBet: mathAnalysis.safetyBet,
            safetyOdd: mathAnalysis.safetyOdd,
            safetyConfidence: mathAnalysis.safetyConfidence,
            isValueBet: mathAnalysis.isValueBet,
            expectedValue: mathAnalysis.expectedValue,
            primaryBetOdd: mathAnalysis.primaryBetOdd,
            expertPick: mathAnalysis.expertPick,
            winProbability: mathAnalysis.winProbability,
            probableScores: mathAnalysis.probableScores,
            topExactScore: mathAnalysis.topExactScore,
            overUnder: mathAnalysis.overUnder,
            btts: mathAnalysis.btts,
            corners: mathAnalysis.corners,
            penaltyPrediction: mathAnalysis.penaltyPrediction,
            isAiCertified: mathAnalysis.isAiCertified,
            certificationReason: mathAnalysis.certificationReason
          },
          stats: {
            probT1: mathAnalysis.realFairProb1,
            probDraw: mathAnalysis.realFairProbX,
            probT2: mathAnalysis.realFairProb2,
            over25Prob: mathAnalysis.over25ProbPercent,
            expertPick: mathAnalysis.expertPick,
            winProbability: mathAnalysis.winProbability,
            probableScores: mathAnalysis.probableScores,
            topExactScore: mathAnalysis.topExactScore,
            overUnder: mathAnalysis.overUnder,
            btts: mathAnalysis.btts,
            corners: mathAnalysis.corners,
            penaltyPrediction: mathAnalysis.penaltyPrediction,
            last5CornersT1: mathAnalysis.corners.last5CornersT1,
            last5CornersT2: mathAnalysis.corners.last5CornersT2,
            headToHead,
            venue: comp.venue?.fullName || undefined,
            last5ResultsT1,
            last5ResultsT2
          }
        });
      }
    }
    lastEspnSourceOk = fulfilledCount > 0;
    lastEspnError = fulfilledCount > 0 ? undefined : "Flux ESPN inaccessible";
    recordUpstreamHealth({
      service: "espn",
      ok: fulfilledCount > 0,
      latencyMs: Date.now() - espnStart,
      error: lastEspnError,
    });
    return matches;
  } catch (err: any) {
    lastEspnSourceOk = false;
    lastEspnError = err?.message || "Erreur réseau ESPN";
    recordUpstreamHealth({
      service: "espn",
      ok: false,
      latencyMs: Date.now() - espnStart,
      error: lastEspnError,
    });
    return [];
  }
}

let inFlightFootballPromise: Promise<{
  matches: MatchData[];
  sourceAvailable: boolean;
  error?: string;
}> | null = null;

function overlayLiveUpdatesOnMatches(baseMatches: MatchData[], liveMatches: MatchData[]): MatchData[] {
  if (liveMatches.length === 0) return baseMatches;
  const byId = new Map<string, MatchData>();
  const result: MatchData[] = [];

  for (const m of baseMatches) {
    byId.set(m.id, m);
  }
  for (const live of liveMatches) {
    const existing = byId.get(live.id);
    if (existing) {
      byId.set(live.id, {
        ...existing,
        status: live.status,
        isLive: live.isLive,
        isFinished: live.isFinished,
        rawStatus: live.rawStatus,
        score: live.score || existing.score,
        odds: live.odds || existing.odds,
        source: live.source || existing.source,
        team1Logo: live.team1Logo || existing.team1Logo,
        team2Logo: live.team2Logo || existing.team2Logo,
      });
    } else {
      byId.set(live.id, live);
    }
  }
  for (const m of byId.values()) result.push(m);
  return deduplicateMatchList(result);
}

/**
 * Récupère tous les matchs de FOOTBALL RÉEL en combinant prioritairement le flux officiel 1xBet
 * (LiveFeed 15s + LineFeed paginé sur tous les championnats 60s), enrichi avec Football-Data.org et ESPN.
 */
export async function fetchRealFootballMatches(): Promise<{
  matches: MatchData[];
  sourceAvailable: boolean;
  error?: string;
}> {
  const nowMs = Date.now();
  // Cache Line/FD/ESPN de 60 secondes avec actualisation rapide 15s du LiveFeed 1xBet
  if (lastSourceAvailable && cachedFootballMatches.length > 0 && nowMs - lastFootballFetchTime < 60000) {
    const liveQuick = await fetchOneXBetLiveFootball(false);
    if (liveQuick.sourceAvailable) {
      lastOneXBetSourceOk = true;
      lastOneXBetMirror = liveQuick.activeMirror;
      cachedFootballMatches = overlayLiveUpdatesOnMatches(cachedFootballMatches, liveQuick.matches);
    }
    const finishedToday = [...getFinishedMatchesToday(), ...getOneXBetTrackedFinishedToday()];
    return {
      matches: deduplicateMatchList([...customUserMatches, ...cachedFootballMatches, ...finishedToday]),
      sourceAvailable: true,
    };
  }

  if (inFlightFootballPromise) {
    return inFlightFootballPromise;
  }

  inFlightFootballPromise = (async () => {
    try {
      const [oneXBetRes, fdMatches, espnMatches] = await Promise.all([
        fetchAllOneXBetFootballData(),
        fetchFromFootballDataOrg(),
        fetchFromESPN(),
      ]);

      lastOneXBetSourceOk = oneXBetRes.sourceAvailable;
      lastOneXBetMirror = oneXBetRes.activeMirror;
      lastOneXBetError = oneXBetRes.error;

      if (!lastOneXBetSourceOk && !lastFdSourceOk && !lastEspnSourceOk) {
        lastSourceAvailable = false;
        return {
          matches: [],
          sourceAvailable: false,
          error:
            oneXBetRes.error ||
            "Sources sportives indisponibles (1xBet, Football-Data et ESPN hors ligne) : l’affichage des matchs est suspendu par sécurité.",
        };
      }
      lastSourceAvailable = true;

      // Fusion intelligente :
      // 1. Priorité au flux 1xBet (live temps réel, cotes réelles, tous championnats y compris coupes/femmes/jeunes/D2)
      // 2. Enrichissement et matchs complémentaires (terminés notamment) depuis Football-Data.org
      // 3. Enrichissement et matchs complémentaires depuis ESPN
      const mergedMap = new Map<string, MatchData>();
      const currentMergedList: MatchData[] = [];

      const upsertMatch = (candidate: MatchData, preferCandidateScore = false) => {
        candidate.team1 = getCanonicalTeamName(candidate.team1);
        candidate.team2 = getCanonicalTeamName(candidate.team2);
        const key = getMatchDeduplicationKey(candidate.team1, candidate.team2, candidate.startDate);
        const existing =
          mergedMap.get(key) || currentMergedList.find((m) => areSameMatchFixture(m, candidate));

        if (!existing) {
          mergedMap.set(key, candidate);
          currentMergedList.push(candidate);
          return;
        }

        // Enrichir sans jamais dupliquer
        if (!existing.team1Logo && candidate.team1Logo) existing.team1Logo = candidate.team1Logo;
        if (!existing.team2Logo && candidate.team2Logo) existing.team2Logo = candidate.team2Logo;
        if (
          (!existing.odds?.isRealBookmakerOdds && candidate.odds?.isRealBookmakerOdds) ||
          (!existing.odds?.v1 && candidate.odds?.isRealBookmakerOdds && candidate.odds?.v1)
        ) {
          existing.odds = candidate.odds;
        }
        if (!existing.stats?.venue && candidate.stats?.venue) {
          existing.stats = { ...(existing.stats || {}), venue: candidate.stats.venue };
        }
        if (!existing.headToHead?.length && candidate.headToHead?.length) {
          existing.headToHead = candidate.headToHead;
        }
        // Conserver le statut FINISHED / score officiel si déjà terminé ou si la source préférée est terminée
        if (candidate.status === 'FINISHED' && existing.status !== 'LIVE') {
          existing.status = 'FINISHED';
          existing.isFinished = true;
          existing.isLive = false;
          if (candidate.score) existing.score = candidate.score;
        } else if (preferCandidateScore && candidate.status === 'LIVE') {
          existing.status = 'LIVE';
          existing.isLive = true;
          existing.isFinished = false;
          if (candidate.score) existing.score = candidate.score;
        }
      };

      // 1. 1xBet Football (live + line paginé + terminés suivis)
      for (const m of oneXBetRes.matches) {
        upsertMatch(m, true);
      }

      // 2. Football-Data.org
      for (const m of fdMatches) {
        const key = getMatchDeduplicationKey(getCanonicalTeamName(m.team1), getCanonicalTeamName(m.team2), m.startDate);
        const matchedEspn = espnMatches.find((e) => {
          const espnKey = getMatchDeduplicationKey(e.team1, e.team2, e.startDate);
          return espnKey === key || areSameMatchFixture(m, e);
        });
        if (!m.odds?.v1 && matchedEspn?.odds?.v1) {
          m.odds = matchedEspn.odds;
        }
        upsertMatch(m, false);
      }

      // 3. ESPN
      for (const e of espnMatches) {
        upsertMatch(e, false);
      }

      const combined = deduplicateMatchList(Array.from(mergedMap.values())).filter((m) => !isExcludedSpecialFixture(m));

      for (const m of combined) {
        if (m.status === 'FINISHED') {
          recordFinishedMatch(m);
        }
      }

      if (combined.length > 0) {
        cachedFootballMatches = combined;
        lastFootballFetchTime = nowMs;
      }

      const finishedToday = [...getFinishedMatchesToday(), ...getOneXBetTrackedFinishedToday()];
      return {
        matches: deduplicateMatchList([...customUserMatches, ...cachedFootballMatches, ...finishedToday]),
        sourceAvailable: true,
      };
    } catch (err: any) {
      lastSourceAvailable = false;
      return {
        matches: [],
        sourceAvailable: false,
        error: err?.message || "Flux football réel temporairement indisponible : affichage des matchs arrêté.",
      };
    }
  })().finally(() => {
    inFlightFootballPromise = null;
  });

  return inFlightFootballPromise;
}

// Endpoint rapide (15s) pour synchroniser uniquement les matchs EN DIRECT depuis 1xBet
app.get("/api/matches/live", requireAuthMiddleware, async (req, res) => {
  const liveRes = await fetchOneXBetLiveFootball(false);
  const cachedLiveFallback = cachedFootballMatches.filter((m) => m.status === 'LIVE');
  const mergedLive = (liveRes.sourceAvailable
    ? deduplicateMatchList([...liveRes.matches, ...cachedLiveFallback.filter((m) => !m.id.startsWith('1xb-'))])
    : cachedLiveFallback
  ).filter((m) => !isExcludedSpecialFixture(m));

  // Mettre à jour automatiquement les scores/statuts dans l'historique quotidien
  try {
    syncLiveScoresInDailyHistory(mergedLive);
  } catch {
    // non-blocking
  }

  if (!liveRes.sourceAvailable && mergedLive.length === 0) {
    return res.status(503).json({
      success: false,
      sourceAvailable: false,
      liveMatches: [],
      error: liveRes.error || "Flux en direct 1xBet temporairement indisponible.",
    });
  }

  const authUser = resolveAuthenticatedUser(req);
  const allowPredictions = canViewPredictions(authUser);
  const payloadLive = allowPredictions ? mergedLive : mergedLive.map(redactFootballMatch);
  const todayStr = formatAbidjanDateParts(new Date()).dateISO;

  return res.json({
    success: true,
    sourceAvailable: liveRes.sourceAvailable || mergedLive.length > 0,
    activeMirror: liveRes.activeMirror || lastOneXBetMirror,
    predictionsLocked: !allowPredictions,
    todayDate: todayStr,
    liveMatches: payloadLive,
    counts: {
      live: payloadLive.filter((m) => m.status === 'LIVE').length,
      finishedTrackedToday: getOneXBetTrackedFinishedToday().length,
    },
    syncedAt: new Date().toISOString(),
  });
});

// Diagnostics admin détaillés du connecteur 1xBet Football
app.get("/api/1xbet-football/diagnostics", requireAdminMiddleware, (_req, res) => {
  return res.json({
    success: true,
    diagnostics: getOneXBetFootballDiagnostics(),
  });
});

// Historique des confrontations directes (Head-to-Head) pour la modale de statistiques détaillées
app.get("/api/matches/:matchId/h2h", requireAuthMiddleware, async (req, res) => {
  try {
    const matchId = decodeURIComponent(String(req.params.matchId || "")).trim();
    if (!matchId || matchId.length > 160) {
      return res.status(400).json({ success: false, error: "Identifiant de match invalide." });
    }

    const pool = deduplicateMatchList([
      ...cachedFootballMatches,
      ...getCachedExtendedChampionshipMatches(),
      ...getFinishedMatchesToday(),
    ]);
    const match = pool.find((m) => m.id === matchId);
    if (!match) {
      return res.json({
        success: true,
        headToHead: [],
        isRealData: false,
        total: 0,
      });
    }

    const dossier = await getMatchRealDossierQuick(match, FOOTBALL_DATA_API_KEY);
    const hasOfficialSource = dossier.dataSourcesUsed.some((s) =>
      /summary|h2h|head/i.test(String(s || ""))
    );
    const list = Array.isArray(dossier.headToHead) ? dossier.headToHead : [];

    return res.json({
      success: true,
      headToHead: list,
      isRealData: hasOfficialSource && list.length > 0,
      total: list.length,
    });
  } catch {
    return res.status(500).json({
      success: false,
      error: "Impossible de charger l'historique des confrontations pour le moment.",
    });
  }
});

// Endpoint principal pour le frontend DENJXZ12 BET (Matchs visibles par tous les membres actifs, pronostics réservés VIP)
app.get("/api/matches", requireAuthMiddleware, async (req, res) => {
  const { matches, sourceAvailable, error } = await fetchRealFootballMatches();
  if (!sourceAvailable) {
    return res.status(503).json({
      success: false,
      sourceAvailable: false,
      verified: false,
      matches: [],
      error: error || "Sources sportives indisponibles : affichage des matchs suspendu.",
    });
  }

  const todayStr = formatAbidjanDateParts(new Date()).dateISO;
  const tomorrowStr = formatAbidjanDateParts(Date.now() + 86400000).dateISO;

  // Retourne les matchs d'aujourd'hui, les matchs LIVE, et les matchs programmés à venir (pour Accueil / Ligues)
  const filtered = matches.filter(m => {
    if (m.status === 'LIVE') return true;
    if (!m.startDate) return true;
    return m.startDate >= todayStr;
  });

  const selection = selectPriorityMatches(filtered, {
    maxMatches: MAX_SELECTED_MATCHES,
    todayDate: todayStr,
    prioritizeTodayPool: true,
  });
  const selectedMatches = selection.selected;

  // Enregistrer automatiquement les matchs analysés/sélectionnés dans l'historique du jour (Africa/Abidjan)
  try {
    recordAnalyzedMatchesBatch(selectedMatches, { aiAnalyzed: true });
  } catch {
    // non-blocking
  }

  const authUser = resolveAuthenticatedUser(req);
  const allowPredictions = canViewPredictions(authUser);
  const payloadMatches = allowPredictions ? selectedMatches : selectedMatches.map(redactFootballMatch);
  const oneXBetDiag = getOneXBetFootballDiagnostics();

  const liveCount = payloadMatches.filter(m => m.status === 'LIVE').length;
  const upcomingTodayCount = payloadMatches.filter(m => m.startDate === todayStr && m.status === 'UPCOMING').length;
  const finishedTodayCount = payloadMatches.filter(m => m.startDate === todayStr && m.status === 'FINISHED').length;

  return res.json({
    success: true,
    sourceAvailable: true,
    verified: payloadMatches.length > 0,
    predictionsLocked: !allowPredictions,
    matches: payloadMatches,
    selectionMeta: selection.meta,
    todayDate: todayStr,
    tomorrowDate: tomorrowStr,
    timezone: 'Africa/Abidjan',
    source: 'DENJXZ12 BET',
    counts: {
      total: payloadMatches.length,
      football: payloadMatches.length,
      totalAvailableBeforeLimit: selection.meta.totalAvailable,
      bigClubSelected: selection.meta.bigClubSelectedCount,
      complementSelected: selection.meta.complementSelectedCount,
      live: liveCount,
      upcomingToday: upcomingTodayCount,
      today: payloadMatches.filter(m => m.startDate === todayStr || m.status === 'LIVE').length,
      finishedToday: finishedTodayCount,
      tomorrow: payloadMatches.filter(m => m.startDate === tomorrowStr).length,
      upcomingProgrammed: payloadMatches.filter(m => m.status === 'UPCOMING' && m.startDate > todayStr).length,
      championshipsCount: oneXBetDiag.totalChampionshipsFiltered,
    },
    lastUpdated: new Date().toLocaleTimeString('fr-FR', { timeZone: 'Africa/Abidjan' }),
    fromCache: false,
    error: payloadMatches.length === 0 ? error : undefined
  });
});

// État de santé de la source (détails internes réservés strictement au propriétaire unique)
app.get("/api/source/health", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!isOwnerAccount(user)) {
    return res.json({
      success: true,
      sourceAvailable: lastSourceAvailable,
    });
  }

  return res.json({
    success: true,
    sourceAvailable: lastSourceAvailable,
    upstream: {
      oneXBetOk: lastOneXBetSourceOk,
      oneXBetMirror: lastOneXBetMirror,
      lastOneXBetError,
      footballDataOk: lastFdSourceOk,
      espnOk: lastEspnSourceOk,
      lastFdError,
      lastEspnError,
    },
    browserArchitecture: getBrowserSourceArchitectureStatus(),
  });
});

// Collecte sécurisée à la demande via Playwright + rotation de proxies (Admin uniquement)
app.post("/api/admin/source/fetch", requireAdminMiddleware, async (req, res) => {
  try {
    const { url, waitForSelector, timeoutMs, parseJsonResponse } = req.body || {};
    if (typeof url !== "string" || !url.trim()) {
      return res.status(400).json({
        success: false,
        available: false,
        matches: [],
        error: "Paramètre url requis.",
      });
    }
    const result = await fetchSourceSafely({
      url,
      waitForSelector: typeof waitForSelector === "string" ? waitForSelector : undefined,
      timeoutMs: typeof timeoutMs === "number" ? timeoutMs : undefined,
      parseJsonResponse: Boolean(parseJsonResponse),
    });

    if (!result.available) {
      return res.status(503).json({
        success: false,
        ...result,
        matches: [],
      });
    }

    return res.json({
      success: true,
      ...result,
    });
  } catch (err: any) {
    return res.status(503).json({
      success: false,
      available: false,
      matches: [],
      error: err?.message || "Source externe indisponible.",
    });
  }
});

// Endpoint spécifique pour tous les matchs réels déjà joués (Historique 100% Officiel - matchs visibles, pronostics verrouillés si non-VIP)
app.get("/api/history-matches", requireAuthMiddleware, async (req, res) => {
  const rawYear = typeof req.query.year === "string" ? req.query.year.trim() : "";
  const rawMonth = typeof req.query.month === "string" ? req.query.month.trim().toUpperCase() : "";
  const rawMode = typeof req.query.mode === "string" ? req.query.mode.trim().toLowerCase() : "";
  const allowPredictions = canViewPredictions(resolveAuthenticatedUser(req));
  const availableYears = getAvailableHistoryYears();
  const maxYear = new Date().getUTCFullYear() + 1;

  // Mode par défaut / quotidien : historique strictement de la journée Africa/Abidjan (réinitialisé à 00h00 UTC+0)
  if (rawMode === "daily" || !rawYear) {
    const daily = getDailyHistorySnapshot();
    const payload = allowPredictions ? daily.entries : daily.entries.map(redactFootballMatch);
    return res.json({
      success: true,
      mode: "daily",
      total: payload.length,
      predictionsLocked: !allowPredictions,
      matches: payload,
      dailyDate: daily.date,
      timezone: daily.timezone,
      lastResetAt: daily.lastResetAt,
      nextResetAt: daily.nextResetAt,
      resetCount: daily.resetCount,
      futureScheduledCount: daily.futureScheduledCount,
      counts: {
        total: daily.total,
        live: daily.liveCount,
        upcoming: daily.upcomingCount,
        finished: daily.finishedCount,
      },
      availableYears,
      date: daily.date,
      timestamp: new Date().toLocaleTimeString('fr-FR', { timeZone: 'Africa/Abidjan' }),
      source: "Historique quotidien automatique DENJXZ12 BET (Africa/Abidjan · 00h00 UTC+0)",
    });
  }

  if (rawYear) {
    const year = Number(rawYear);
    if (!Number.isInteger(year) || year < 2020 || year > maxYear) {
      return res.status(400).json({ success: false, error: "Année invalide." });
    }

    if (rawMonth && rawMonth !== "ALL") {
      const month = Number(rawMonth);
      if (!Number.isInteger(month) || month < 1 || month > 12) {
        return res.status(400).json({ success: false, error: "Mois invalide (1 à 12 attendu)." });
      }
      const result = await fetchOfficialFinishedMatchesByMonth(year, month);
      const payload = allowPredictions ? result.matches : result.matches.map(redactFootballMatch);
      return res.json({
        success: true,
        total: payload.length,
        predictionsLocked: !allowPredictions,
        matches: payload,
        year,
        month,
        availableYears,
        date: `${year}-${String(month).padStart(2, "0")}`,
        timestamp: new Date().toLocaleTimeString('fr-FR'),
        source: result.source,
        notice: result.notice,
      });
    }

    const result = await getArchivedMatchesForYear(year);
    const payload = allowPredictions ? result.matches : result.matches.map(redactFootballMatch);
    return res.json({
      success: true,
      total: payload.length,
      predictionsLocked: !allowPredictions,
      matches: payload,
      year,
      month: "ALL",
      availableYears,
      date: String(year),
      timestamp: new Date().toLocaleTimeString('fr-FR'),
      source: result.source,
      notice: result.notice,
    });
  }

  const realFinished = await fetchRealOfficialFinishedMatches();
  const payload = allowPredictions ? realFinished : realFinished.map(redactFootballMatch);
  return res.json({
    success: true,
    total: payload.length,
    predictionsLocked: !allowPredictions,
    matches: payload,
    availableYears,
    date: new Date().toISOString().split("T")[0],
    timestamp: new Date().toLocaleTimeString('fr-FR'),
    source: "Historique officiel DENJXZ12 BET"
  });
});

// Endpoint dédié Football Réel (Matchs visibles, pronostics verrouillés si non-VIP)
app.get("/api/real-football-matches", requireAuthMiddleware, async (req, res) => {
  const { matches, error } = await fetchRealFootballMatches();
  const todayStr = formatAbidjanDateParts(new Date()).dateISO;
  const eligible = matches.filter((m) => m.status === 'LIVE' || !m.startDate || m.startDate >= todayStr);
  const selection = selectPriorityMatches(eligible, {
    maxMatches: MAX_SELECTED_MATCHES,
    todayDate: todayStr,
    prioritizeTodayPool: true,
  });
  const allowPredictions = canViewPredictions(resolveAuthenticatedUser(req));
  const payload = allowPredictions ? selection.selected : selection.selected.map(redactFootballMatch);
  return res.json({
    success: true,
    verified: payload.length > 0,
    predictionsLocked: !allowPredictions,
    matches: payload,
    selectionMeta: selection.meta,
    total: payload.length,
    timestamp: new Date().toLocaleTimeString('fr-FR'),
    error
  });
});

// Endpoint rétrocompatible (Matchs visibles, pronostics verrouillés si non-VIP)
app.get("/api/fc26-matches", requireAuthMiddleware, async (req, res) => {
  const { matches } = await fetchRealFootballMatches();
  const todayStr = formatAbidjanDateParts(new Date()).dateISO;
  const eligible = matches.filter((m) => m.status === 'LIVE' || !m.startDate || m.startDate >= todayStr);
  const selection = selectPriorityMatches(eligible, {
    maxMatches: MAX_SELECTED_MATCHES,
    todayDate: todayStr,
    prioritizeTodayPool: true,
  });
  const allowPredictions = canViewPredictions(resolveAuthenticatedUser(req));
  const payload = allowPredictions ? selection.selected : selection.selected.map(redactFootballMatch);
  return res.json({
    success: true,
    predictionsLocked: !allowPredictions,
    matches: payload,
    selectionMeta: selection.meta,
    source: "DENJXZ12 BET Real Football Feed",
    timestamp: new Date().toLocaleTimeString('fr-FR')
  });
});

// Endpoint officiel d'état de la Clé API Sportive Football
app.get("/api/football-api-info", async (req, res) => {
  const { matches, error } = await fetchRealFootballMatches();
  return res.json({
    success: true,
    provider: "Football-Data.org (Flux Officiel)",
    clientName: "Ye Amadou",
    apiKeyMasked: "c7b5••••••••••••••••••••••••••••c370",
    status: "ACTIF & CONNECTÉ",
    totalMatchesLoaded: matches.length,
    competitionsCount: REAL_FOOTBALL_LEAGUES.length,
    supportedLeagues: REAL_FOOTBALL_LEAGUES.map((l) => l.name),
    lastSync: new Date().toLocaleTimeString('fr-FR'),
    error
  });
});

// Endpoint officiel pour obtenir les vrais codes de coupon du bookmaker 1xBet (Réservé VIP)
app.get("/api/1xbet-coupons", requireVipMiddleware, async (req, res) => {
  try {
    const { matches, sourceAvailable, error } = await fetchRealFootballMatches();
    if (!sourceAvailable) {
      return res.status(503).json({
        success: false,
        sourceAvailable: false,
        coupons: [],
        count: 0,
        error: error || "Source indisponible : génération de coupons suspendue.",
      });
    }
    const allMatches = deduplicateMatchList([...customUserMatches, ...matches]);
    // Fusionne les vrais codes enregistrés (comme UD3UL) avec les templates algorithmiques
    const coupons = getMergedOneXBetCoupons(allMatches);

    return res.json({
      success: true,
      sourceAvailable: true,
      bookmaker: "1xBet",
      count: coupons.length,
      coupons,
      timestamp: new Date().toLocaleTimeString('fr-FR')
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Endpoint pour générer un code de coupon 1xBet sur-mesure à partir de matchs choisis (Réservé VIP)
app.post("/api/1xbet-coupons/custom", requireVipMiddleware, async (req, res) => {
  try {
    const { matchIds = [], riskLevel = "EQUILIBRE", autoGenerateCodes = true } = req.body || {};
    if (!Array.isArray(matchIds) || matchIds.length === 0) {
      return res.status(400).json({ success: false, error: "Aucun match valide sélectionné." });
    }
    const safeMatchIds = matchIds.slice(0, 12).map((id) => String(id));
    const { matches } = await fetchRealFootballMatches();
    const allMatches = deduplicateMatchList([...customUserMatches, ...matches]);

    const selected = allMatches.filter((m) => safeMatchIds.includes(m.id));
    if (selected.length === 0) {
      return res.status(400).json({ success: false, error: "Aucun match valide sélectionné." });
    }

    const coupon = createCustomOneXBetCoupon(selected, riskLevel);
    let bookingCodeGeneration: {
      attempted: boolean;
      success: boolean;
      errorCode?: string;
      error?: string;
      remainingCredits?: number;
      warnings?: string[];
    } = { attempted: false, success: false };

    if (autoGenerateCodes !== false && isManageBetCodesConfigured()) {
      bookingCodeGeneration.attempted = true;
      const mbcRes = await generateBookingCodesWithManageBetCodes({
        items: coupon.items,
        bookmakers: ["1xBet", "PariPesa"],
      });
      bookingCodeGeneration.remainingCredits = mbcRes.remainingCredits;
      bookingCodeGeneration.warnings = mbcRes.warnings;

      if (mbcRes.success && (mbcRes.bookingCode1xBet || mbcRes.bookingCodePariPesa)) {
        bookingCodeGeneration.success = true;
        coupon.bookingCode1xBet = mbcRes.bookingCode1xBet;
        coupon.bookingCodePariPesa = mbcRes.bookingCodePariPesa;
        coupon.bookingCode = mbcRes.bookingCode1xBet || mbcRes.bookingCodePariPesa || "";
        coupon.bookmaker = mbcRes.bookingCode1xBet ? "1xBet" : "PariPesa";
        coupon.isShareCodeObtained = true;
        coupon.isRealVerifiedOneXBet = true;
        coupon.shareCodeStatus = "OBTAINED_AND_VERIFIED";
        coupon.shareCodeObtainedAt = new Date().toLocaleTimeString("fr-FR");
        coupon.shareCodeSource = "Manage Bet Codes (1xBet & PariPesa)";

        addOrReplaceStoredCoupon({
          ...coupon,
          isRealVerifiedOneXBet: true,
        });

        if (mbcRes.bookingCode1xBet) {
          await upsertLinkedOneXBetCodeRecord({
            sessionCategory: "FOOTBALL",
            title: coupon.title,
            items: coupon.items,
            shareCode: mbcRes.bookingCode1xBet,
          });
        }
      } else {
        bookingCodeGeneration.errorCode = mbcRes.errorCode;
        bookingCodeGeneration.error = mbcRes.error;
      }
      (bookingCodeGeneration as any).bookmakerResults = mbcRes.bookmakerResults;
    }

    return res.json({ success: true, coupon, bookingCodeGeneration });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// État de connexion & crédits Manage Bet Codes (Réservé VIP, 0 crédit consommé)
app.get("/api/coupons/booking-status", requireVipMiddleware, async (_req, res) => {
  try {
    const usage = await getManageBetCodesUsage();
    return res.json({
      success: true,
      ...usage,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      configured: isManageBetCodesConfigured(),
      reachable: false,
      authVerified: false,
      planName: "Erreur",
      remainingCredits: 0,
      error: err?.message || "Erreur vérification Manage Bet Codes.",
    });
  }
});

// Génération automatisée de codes de réservation 1xBet (onexbet) & PariPesa (paripesa) via Manage Bet Codes (Réservé VIP)
const DEMO_COUPON_PLACEHOLDERS = new Set([
  "SP162",
  "PPS16",
  "SF202",
  "PPSAF",
  "CF95X",
  "PPCNF",
  "GR864",
  "PPGRS",
]);

const inFlightBookingRequests = new Map<string, Promise<any>>();

app.get("/api/coupons/generate-booking-codes", (_req, res) => {
  return res.status(405).json({
    success: false,
    errorCode: "METHOD_NOT_ALLOWED",
    error:
      "Utilisez la méthode POST sur /api/coupons/generate-booking-codes avec les sélections du coupon.",
  });
});

app.post("/api/coupons/generate-booking-codes", requireVipMiddleware, async (req, res) => {
  try {
    const {
      couponId,
      title,
      categoryKey,
      items,
      bookmakers,
      forceRefresh = false,
    } = req.body || {};

    if (!Array.isArray(items) || items.length === 0 || items.length > 20) {
      return res.status(400).json({
        success: false,
        errorCode: "INVALID_ITEMS",
        error: "Le coupon doit contenir entre 1 et 20 matchs valides.",
      });
    }

    const sanitizedItems = items.filter(
      (it: any) =>
        it &&
        it.match &&
        typeof it.match.team1 === "string" &&
        it.match.team1.trim().length > 0 &&
        typeof it.match.team2 === "string" &&
        it.match.team2.trim().length > 0 &&
        typeof it.selectedBet === "string" &&
        it.selectedBet.trim().length > 0
    );

    if (sanitizedItems.length === 0) {
      return res.status(400).json({
        success: false,
        errorCode: "INVALID_ITEMS",
        error: "Aucune sélection de match valide trouvée dans le coupon.",
      });
    }

    const allowedTargets: SupportedBookmakerTarget[] = ["1xBet", "PariPesa"];
    const targetBookmakers: SupportedBookmakerTarget[] = Array.isArray(bookmakers)
      ? bookmakers.filter((b: any): b is SupportedBookmakerTarget => allowedTargets.includes(b))
      : ["1xBet", "PariPesa"];
    const effectiveTargets: SupportedBookmakerTarget[] =
      targetBookmakers.length > 0 ? targetBookmakers : ["1xBet", "PariPesa"];

    const safeCouponId =
      typeof couponId === "string" && couponId.trim().length > 0
        ? couponId.trim().slice(0, 120)
        : `custom-${Date.now()}`;

    // Éviter de consommer un crédit ou de créer des doublons si des codes réels sont déjà enregistrés
    const storedList = readStoredCoupons();
    const existing = storedList.find((c) => c.id === safeCouponId);
    const existing1x =
      !forceRefresh &&
      existing?.bookingCode1xBet &&
      !DEMO_COUPON_PLACEHOLDERS.has(existing.bookingCode1xBet.toUpperCase())
        ? existing.bookingCode1xBet.toUpperCase()
        : undefined;
    const existingPP =
      !forceRefresh &&
      existing?.bookingCodePariPesa &&
      !DEMO_COUPON_PLACEHOLDERS.has(existing.bookingCodePariPesa.toUpperCase())
        ? existing.bookingCodePariPesa.toUpperCase()
        : undefined;

    const hasAllRequested =
      (!effectiveTargets.includes("1xBet") || Boolean(existing1x)) &&
      (!effectiveTargets.includes("PariPesa") || Boolean(existingPP));

    if (!forceRefresh && existing && existing.isRealVerifiedOneXBet && hasAllRequested) {
      const usage = await getManageBetCodesUsage();
      return res.json({
        success: true,
        cached: true,
        couponId: safeCouponId,
        bookingCode1xBet: existing1x,
        bookingCodePariPesa: existingPP,
        bookmakerResults: {
          ...(existing1x
            ? {
                "1xBet": {
                  bookmaker: "1xBet",
                  bookmakerKey: "onexbet",
                  status: "VERIFIED",
                  code: existing1x,
                },
              }
            : {}),
          ...(existingPP
            ? {
                PariPesa: {
                  bookmaker: "PariPesa",
                  bookmakerKey: "paripesa",
                  status: "VERIFIED",
                  code: existingPP,
                },
              }
            : {}),
        },
        remainingCredits: usage.reachable ? usage.remainingCredits : undefined,
      });
    }

    // Verrou anti-doublon si l'utilisateur clique plusieurs fois rapidement sur le même ticket
    const lockKey = `${safeCouponId}:${effectiveTargets.join(",")}`;
    let pendingJob = inFlightBookingRequests.get(lockKey);
    if (!pendingJob) {
      pendingJob = generateBookingCodesWithManageBetCodes({
        items: sanitizedItems,
        bookmakers: effectiveTargets,
        existing1xBetCode: existing1x,
        existingPariPesaCode: existingPP,
      }).finally(() => {
        inFlightBookingRequests.delete(lockKey);
      });
      inFlightBookingRequests.set(lockKey, pendingJob);
    }

    const mbcRes = await pendingJob;

    // Fallback automatique vers relais/proxy si Manage Bet Codes n'a plus de crédits et qu'un relais/proxy est configuré
    const hasExternalFallback =
      Boolean((process.env.ONEXBET_CODE_RELAY_URL || '').trim()) ||
      Boolean((process.env.SCRAPER_PROXY_LIST || '').trim());

    if (
      (!mbcRes.success || (!mbcRes.bookingCode1xBet && !mbcRes.bookingCodePariPesa)) &&
      effectiveTargets.includes("1xBet") &&
      hasExternalFallback
    ) {
      const fallbackAttempt = await attemptAutoRetrieveOneXBetCode({
        sessionCategory:
          categoryKey === "FIFA" ? "FIFA" : categoryKey === "SEGA" ? "SEGA" : "FOOTBALL",
        coupon: {
          id: safeCouponId,
          title: typeof title === "string" && title.trim() ? title.trim() : "Combiné DENJXZ12 BET",
          items: sanitizedItems,
          totalOdds: parseFloat(
            sanitizedItems
              .reduce((acc: number, it: any) => acc * (Number(it?.odd) || 1), 1)
              .toFixed(2)
          ),
          bookingCode: "",
          isShareCodeObtained: false,
          shareCodeStatus: "PENDING_SYNC",
          bookmaker: "1xBet",
          confidenceTag: "Analyse DENJXZ12 BET",
          confidencePercent: 90,
          riskLevel: "EQUILIBRE",
          isFree: true,
          createdTime: new Date().toISOString(),
          status: "ACTIF",
        },
      });
      if (fallbackAttempt.success && fallbackAttempt.code) {
        mbcRes.success = true;
        mbcRes.bookingCode1xBet = fallbackAttempt.code;
        if (fallbackAttempt.codePariPesa) {
          mbcRes.bookingCodePariPesa = fallbackAttempt.codePariPesa;
        }
        mbcRes.bookmakerResults["1xBet"] = {
          bookmaker: "1xBet",
          bookmakerKey: "onexbet",
          status: "VERIFIED",
          code: fallbackAttempt.code,
          matchedEventsCount: sanitizedItems.length,
          resolvedPicksCount: sanitizedItems.length,
          totalRequestedCount: sanitizedItems.length,
        };
      }
    }

    if (!mbcRes.success || (!mbcRes.bookingCode1xBet && !mbcRes.bookingCodePariPesa)) {
      const httpStatus =
        mbcRes.errorCode === "INSUFFICIENT_CREDITS"
          ? 402
          : mbcRes.errorCode === "EVENTS_NOT_FOUND" || mbcRes.errorCode === "MARKETS_UNAVAILABLE"
          ? 422
          : mbcRes.errorCode === "RATE_LIMITED"
          ? 429
          : mbcRes.errorCode === "BOOK_FAILED"
          ? 502
          : 503;

      return res.status(httpStatus).json({
        success: false,
        couponId: safeCouponId,
        errorCode: mbcRes.errorCode || "BOOK_FAILED",
        error:
          mbcRes.error ||
          "Impossible de générer les codes 1xBet et PariPesa pour ce combiné.",
        remainingCredits: mbcRes.remainingCredits,
        matchedEventsCount: mbcRes.matchedEventsCount,
        totalRequestedCount: mbcRes.totalRequestedCount,
        bookmakerResults: mbcRes.bookmakerResults,
        warnings: mbcRes.warnings,
      });
    }

    const clean1xBet = mbcRes.bookingCode1xBet?.trim().toUpperCase();
    const cleanPariPesa = mbcRes.bookingCodePariPesa?.trim().toUpperCase();
    const primaryCode = clean1xBet || cleanPariPesa || "";
    const primaryBookmaker: "1xBet" | "PariPesa" = clean1xBet ? "1xBet" : "PariPesa";

    // Persister les vrais codes dans coupons.json + module 1xBet Android
    const updated = updateCouponBookingCode(
      safeCouponId,
      primaryCode,
      true,
      primaryBookmaker,
      cleanPariPesa
    );

    if (!updated) {
      const allowedCats = new Set([
        "SIMPLE",
        "SAFE",
        "CONFIANCE",
        "GROS_COTE",
        "EQUILIBRE",
        "BTTS",
        "GOALS",
        "JACKPOT",
        "FIFA",
        "SEGA",
      ]);
      const validCat =
        typeof categoryKey === "string" && allowedCats.has(categoryKey)
          ? (categoryKey as GeneratedCoupon["categoryKey"])
          : undefined;

      addOrReplaceStoredCoupon({
        id: safeCouponId,
        categoryKey: validCat,
        bookingCode: primaryCode,
        bookingCode1xBet: clean1xBet,
        bookingCodePariPesa: cleanPariPesa,
        isShareCodeObtained: true,
        isRealVerifiedOneXBet: true,
        shareCodeStatus: "OBTAINED_AND_VERIFIED",
        shareCodeObtainedAt: new Date().toLocaleTimeString("fr-FR"),
        shareCodeSource: "Manage Bet Codes (1xBet & PariPesa)",
        bookmaker: primaryBookmaker,
        title:
          typeof title === "string" && title.trim()
            ? title.trim().slice(0, 120)
            : `Coupon Officiel (${primaryCode})`,
        confidenceTag: "Codes Officiels 1xBet & PariPesa",
        confidencePercent: 95,
        totalOdds: parseFloat(
          sanitizedItems
            .reduce((acc: number, it: any) => acc * (Number(it?.odd) || 1), 1)
            .toFixed(2)
        ),
        riskLevel: "EQUILIBRE",
        isFree: true,
        createdTime: "Aujourd'hui • En direct",
        status: "ACTIF",
        items: sanitizedItems,
      });
    }

    if (clean1xBet) {
      const targetSession =
        categoryKey === "FIFA" || safeCouponId.startsWith("coupon-fifa-")
          ? "FIFA"
          : categoryKey === "SEGA" || safeCouponId.startsWith("coupon-sega-")
          ? "SEGA"
          : "FOOTBALL";
      await upsertLinkedOneXBetCodeRecord({
        sessionCategory: targetSession,
        title: typeof title === "string" ? title : undefined,
        items: sanitizedItems,
        shareCode: clean1xBet,
      });
    }

    return res.json({
      success: true,
      couponId: safeCouponId,
      bookingCode1xBet: clean1xBet,
      bookingCodePariPesa: cleanPariPesa,
      bookmakerResults: mbcRes.bookmakerResults,
      remainingCredits: mbcRes.remainingCredits,
      matchedEventsCount: mbcRes.matchedEventsCount,
      totalRequestedCount: mbcRes.totalRequestedCount,
      warnings: mbcRes.warnings,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      errorCode: "INTERNAL_ERROR",
      error: err?.message || "Erreur serveur lors de la génération des codes.",
    });
  }
});

// Admin: Obtenir tous les coupons réels enregistrés
app.get("/api/admin/coupons", requireAdminMiddleware, (req, res) => {
  try {
    const coupons = readStoredCoupons();
    return res.json({ success: true, coupons });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Admin: Mettre à jour le vrai code 1xBet & PariPesa d'un coupon (ex: 8KT4M et PP24X)
app.put("/api/admin/coupons/:id/code", requireAdminMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const {
      bookingCode,
      isRealVerified = true,
      bookmaker = "1xBet",
      bookingCodePariPesa,
      items,
      categoryKey,
      title,
    } = req.body || {};
    if (!bookingCode && !bookingCodePariPesa) {
      return res.status(400).json({ success: false, error: "Code requis." });
    }
    const clean1xBet = (bookingCode || "").trim().toUpperCase();
    const cleanPariPesa = (bookingCodePariPesa || "").trim().toUpperCase();
    const safeItems = Array.isArray(items) ? items : [];

    // Synchroniser aussi dans le module 1xBet Android pour que Telegram l'utilise automatiquement
    if (clean1xBet && safeItems.length > 0) {
      const targetSession =
        categoryKey === "FIFA" || id.startsWith("coupon-fifa-")
          ? "FIFA"
          : categoryKey === "SEGA" || id.startsWith("coupon-sega-")
          ? "SEGA"
          : "FOOTBALL";
      await upsertLinkedOneXBetCodeRecord({
        sessionCategory: targetSession,
        title: typeof title === "string" ? title : undefined,
        items: safeItems,
        shareCode: clean1xBet,
      });
    }

    const updated = updateCouponBookingCode(
      id,
      (bookingCode || bookingCodePariPesa || "").trim(),
      isRealVerified,
      bookmaker,
      bookingCodePariPesa
    );
    if (!updated) {
      const allowedCats = new Set([
        "SIMPLE",
        "SAFE",
        "CONFIANCE",
        "GROS_COTE",
        "EQUILIBRE",
        "BTTS",
        "GOALS",
        "JACKPOT",
        "FIFA",
        "SEGA",
      ]);
      const validCat =
        typeof categoryKey === "string" && allowedCats.has(categoryKey)
          ? (categoryKey as GeneratedCoupon["categoryKey"])
          : undefined;
      const newCoupon = addOrReplaceStoredCoupon({
        id,
        categoryKey: validCat,
        bookingCode: clean1xBet || cleanPariPesa,
        bookingCode1xBet: clean1xBet || undefined,
        bookingCodePariPesa: cleanPariPesa || undefined,
        isShareCodeObtained: true,
        isRealVerifiedOneXBet: true,
        shareCodeStatus: "OBTAINED_AND_VERIFIED",
        shareCodeObtainedAt: new Date().toLocaleTimeString("fr-FR"),
        shareCodeSource: "Codes Officiels 1xBet & PariPesa (Vérifiés)",
        bookmaker: "1xBet",
        title: typeof title === "string" && title.trim() ? title.trim() : `Coupon Réel (${clean1xBet || cleanPariPesa})`,
        confidenceTag: "Vrai Code Certifié",
        confidencePercent: 99,
        totalOdds:
          safeItems.length > 0
            ? parseFloat(safeItems.reduce((acc: number, it: any) => acc * (Number(it?.odd) || 1), 1).toFixed(2))
            : 1.5,
        riskLevel: "PRUDENT",
        isFree: true,
        createdTime: "Aujourd'hui • En direct",
        status: "ACTIF",
        items: safeItems,
      });
      return res.json({ success: true, coupon: newCoupon });
    }
    return res.json({ success: true, coupon: updated });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Admin: Ajouter ou remplacer un coupon avec un vrai code 1xBet
app.post("/api/admin/coupons", requireAdminMiddleware, (req, res) => {
  try {
    const { coupon } = req.body;
    if (!coupon || !coupon.bookingCode) {
      return res.status(400).json({ success: false, error: "Code booking 1xBet requis." });
    }
    const cleanCoupon = {
      ...coupon,
      bookingCode: coupon.bookingCode.trim().toUpperCase(),
      isRealVerifiedOneXBet: true,
      isShareCodeObtained: true,
      shareCodeStatus: "OBTAINED_AND_VERIFIED" as const,
      shareCodeSource: "Application Officielle 1xBet (Code Réel Enregistré)"
    };
    const saved = addOrReplaceStoredCoupon(cleanCoupon);
    return res.json({ success: true, coupon: saved });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Admin: Supprimer un coupon stocké
app.delete("/api/admin/coupons/:id", requireAdminMiddleware, (req, res) => {
  try {
    const { id } = req.params;
    const deleted = deleteStoredCoupon(id);
    return res.json({ success: deleted });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// ROUTES PARTENAIRES OFFICIELS (1XBET)
// ==========================================

app.get("/api/partner-config", (_req, res) => {
  try {
    const config = readPartnerConfig();
    return res.json({ success: true, config });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

const handleUpdatePartnerConfig = (req: express.Request, res: express.Response) => {
  try {
    const { partnerUserId, promoCode, minDeposit, status, registrationUrl, conditions } = req.body || {};
    const config = savePartnerConfig({
      partnerUserId,
      promoCode,
      minDeposit,
      status,
      registrationUrl,
      conditions,
    });
    return res.json({ success: true, config });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
};

app.put("/api/admin/partner-config", requireAdminMiddleware, handleUpdatePartnerConfig);
app.post("/api/admin/partner-config", requireAdminMiddleware, handleUpdatePartnerConfig);

// ==========================================
// ROUTES CONFIGURATION AVANCÉE POISSON v5 (PENALTYS)
// ==========================================

app.get("/api/poisson-config", (_req, res) => {
  try {
    const config = readPoissonConfig();
    return res.json({ success: true, config });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

const handleUpdatePoissonConfig = (req: express.Request, res: express.Response) => {
  try {
    const {
      shotsOnTargetWeight,
      foulsWeight,
      penaltySensitivity,
      boxDominanceBoost,
    } = req.body || {};

    const config = savePoissonConfig({
      shotsOnTargetWeight,
      foulsWeight,
      penaltySensitivity,
      boxDominanceBoost,
    });

    setGlobalPoissonConfig(config, { persistLocal: false, emitEvent: false });
    invalidateFc26PenaltyCache();
    lastFootballFetchTime = 0;

    return res.json({ success: true, config });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
};

app.put("/api/admin/poisson-config", requireAdminMiddleware, handleUpdatePoissonConfig);
app.post("/api/admin/poisson-config", requireAdminMiddleware, handleUpdatePoissonConfig);

// ==========================================
// ROUTES PUBLICATION AUTOMATIQUE TELEGRAM (ADMIN UNIQUEMENT)
// ==========================================

const TELEGRAM_VALID_SLOTS: TelegramScheduleSlotKey[] = [
  "SELECTION_DU_JOUR",
  "PRONOSTICS_FOOTBALL",
  "COUPON_DU_JOUR",
  "PRONOSTICS_SOIR",
  "RESULTATS_BILAN",
  "FOOTBALL_REEL",
  "SEGA",
  "JEUX_VIRTUELS",
];

app.get("/api/admin/telegram/status", requireAdminMiddleware, async (_req, res) => {
  try {
    const [{ matches, sourceAvailable: footballSourceAvailable }, fifaData, segaFeed] = await Promise.all([
      fetchRealFootballMatches(),
      fetchRealFifaMatches(),
      fetchRealSegaFeed(),
    ]);
    const allMatches = [...customUserMatches, ...matches];
    const segaSourceAvailable = Boolean(segaFeed?.apiAvailable || (segaFeed?.manualMatches?.length || 0) > 0);
    const previewCoupons = listCouponsForAdminPreview({
      liveMatches: allMatches,
      fifaMatches: fifaData?.allMatches || [],
      segaMatches: segaFeed?.matches || [],
      footballSourceAvailable,
      fifaSourceAvailable: Boolean(fifaData?.sourceAvailable),
      segaSourceAvailable,
    });
    const tgStatus = getTelegramPublicStatus();
    const publishedTodaySet = new Set(tgStatus.publishedMatchIdsToday || []);

    const selectableFootball = deduplicateMatchList(
      allMatches.filter(
        (m) =>
          m &&
          m.id &&
          isMatchBelongingToSession(m.id, "FOOTBALL") &&
          m.status === "UPCOMING" &&
          !m.isFinished &&
          Boolean(m.team1?.trim() && m.team2?.trim())
      )
    )
      .slice(0, 60)
      .map((m) => ({
        matchId: m.id,
        category: "FOOTBALL" as const,
        team1: m.team1,
        team2: m.team2,
        league: m.league || "Football",
        startDate: m.startDate || tgStatus.currentLocalDateISO || "",
        startTime: m.startTime || "00:00",
        selectedBet: m.prediction?.badge || m.prediction?.safetyBet || "1X",
        odd: Number(m.prediction?.primaryBetOdd || m.prediction?.safetyOdd || m.odds?.dc1x || m.odds?.v1 || 1.45),
        confidence: Math.round(Number(m.prediction?.reliabilityScore || m.prediction?.confidence || 75)),
        alreadyPublishedToday: publishedTodaySet.has(m.id),
      }));

    const seenFifaPairs = new Set<string>();
    const selectableFifa = (fifaData?.allMatches || [])
      .filter((fm) => {
        if (!fm || !fm.id || fm.id.startsWith("fifa-dyn-")) return false;
        if (fm.status !== "UPCOMING" && fm.status !== "LIVE") return false;
        const pairKey = getMatchDeduplicationKey(fm.team1, fm.team2);
        if (seenFifaPairs.has(pairKey)) return false;
        seenFifaPairs.add(pairKey);
        return true;
      })
      .slice(0, 30)
      .map((fm) => ({
        matchId: fm.id,
        category: "FIFA" as const,
        team1: fm.team1,
        team2: fm.team2,
        league: fm.leagueName || "FIFA e-Sports",
        startDate: tgStatus.currentLocalDateISO || "",
        startTime: fm.startTime || "00:00",
        selectedBet: fm.prediction?.predictionTip || "1X",
        odd: Number(fm.prediction?.odd || 1.45),
        confidence: Math.round(Number(fm.prediction?.confidence || 80)),
        alreadyPublishedToday: publishedTodaySet.has(fm.id),
      }));

    const seenSegaPairs = new Set<string>();
    const selectableSega = (segaFeed?.matches || [])
      .filter((sm) => {
        if (!sm || !sm.id) return false;
        if (sm.status !== "UPCOMING" && sm.status !== "LIVE") return false;
        const pairKey = getMatchDeduplicationKey(sm.team1, sm.team2);
        if (seenSegaPairs.has(pairKey)) return false;
        seenSegaPairs.add(pairKey);
        return true;
      })
      .slice(0, 30)
      .map((sm) => ({
        matchId: sm.id,
        category: "SEGA" as const,
        team1: sm.team1,
        team2: sm.team2,
        league: sm.leagueName || "SEGA Football",
        startDate: sm.startDate || tgStatus.currentLocalDateISO || "",
        startTime: sm.startTime || "00:00",
        selectedBet: sm.analysis?.primaryPick?.selection || "1X",
        odd: Number(sm.analysis?.primaryPick?.odd || 1.45),
        confidence: Math.round(Number(sm.analysis?.primaryPick?.confidence || 78)),
        alreadyPublishedToday: publishedTodaySet.has(sm.id),
      }));

    const mergedMap = new Map<string, {
      id: string;
      title: string;
      totalOdds: number;
      matchCount: number;
      ticketNumber?: string;
      categoryKey?: string;
    }>();
    for (const c of previewCoupons) {
      mergedMap.set(c.id, {
        id: c.id,
        title: c.title,
        totalOdds: c.totalOdds,
        matchCount: c.items.length,
        ticketNumber: c.ticketNumber,
        categoryKey: c.categoryKey,
      });
    }
    for (const rec of tgStatus.history) {
      if (!mergedMap.has(rec.couponId)) {
        const snapCoupon = findSnapshotCouponById(rec.couponId);
        if (snapCoupon) {
          mergedMap.set(snapCoupon.id, {
            id: snapCoupon.id,
            title: `${snapCoupon.title} (Archive)`,
            totalOdds: snapCoupon.totalOdds,
            matchCount: snapCoupon.items.length,
            ticketNumber: snapCoupon.ticketNumber,
            categoryKey: snapCoupon.categoryKey,
          });
        }
      }
    }
    return res.json({
      success: true,
      status: tgStatus,
      availableCoupons: Array.from(mergedMap.values()),
      selectableMatches: [...selectableFootball, ...selectableFifa, ...selectableSega],
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur statut Telegram." });
  }
});

app.put("/api/admin/telegram/selected-matches", requireAdminMiddleware, (req, res) => {
  try {
    const rawItems = req.body?.matches;
    if (!Array.isArray(rawItems) || rawItems.length > 120) {
      return res.status(400).json({
        success: false,
        error: "Liste de sélections invalide (tableau attendu, max 120 matchs).",
      });
    }
    const adminEmail = String((req as any).user?.email || ADMIN_EMAIL);
    const normalized = rawItems
      .filter((item: any) => item && typeof item.matchId === "string" && item.matchId.trim().length > 0)
      .map((item: any) => ({
        matchId: String(item.matchId).trim().slice(0, 120),
        category: item.category === "FIFA" || item.category === "SEGA" ? item.category : "FOOTBALL",
        team1: String(item.team1 || "").trim().slice(0, 80),
        team2: String(item.team2 || "").trim().slice(0, 80),
        league: String(item.league || "Football").trim().slice(0, 80),
        startDate: String(item.startDate || "").trim().slice(0, 20),
        startTime: String(item.startTime || "00:00").trim().slice(0, 10),
        selectedBet: typeof item.selectedBet === "string" ? item.selectedBet.trim().slice(0, 80) : undefined,
        slotPreference: item.slotPreference,
        selectedBy: adminEmail,
      }));
    const status = setTelegramAdminSelectedMatches(normalized);
    return res.json({ success: true, status });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur sauvegarde sélection admin." });
  }
});

app.post("/api/admin/telegram/selected-matches/toggle", requireAdminMiddleware, (req, res) => {
  try {
    const body = req.body || {};
    const matchId = typeof body.matchId === "string" ? body.matchId.trim().slice(0, 120) : "";
    const team1 = typeof body.team1 === "string" ? body.team1.trim().slice(0, 80) : "";
    const team2 = typeof body.team2 === "string" ? body.team2.trim().slice(0, 80) : "";
    if (!matchId || !team1 || !team2) {
      return res.status(400).json({
        success: false,
        error: "Paramètres de match incomplets (matchId, team1, team2 requis).",
      });
    }
    const adminEmail = String((req as any).user?.email || ADMIN_EMAIL);
    const category = body.category === "FIFA" || body.category === "SEGA" ? body.category : "FOOTBALL";
    const status = toggleTelegramAdminMatchSelection(
      {
        matchId,
        category,
        team1,
        team2,
        league: typeof body.league === "string" ? body.league.trim().slice(0, 80) : "Football",
        startDate: typeof body.startDate === "string" ? body.startDate.trim().slice(0, 20) : "",
        startTime: typeof body.startTime === "string" ? body.startTime.trim().slice(0, 10) : "00:00",
        selectedBet: typeof body.selectedBet === "string" ? body.selectedBet.trim().slice(0, 80) : undefined,
        slotPreference: body.slotPreference || "AUTO",
        selectedBy: adminEmail,
      },
      body.selected !== false
    );
    return res.json({ success: true, status });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur modification sélection admin." });
  }
});

app.delete("/api/admin/telegram/selected-matches", requireAdminMiddleware, (req, res) => {
  try {
    const rawCat = typeof req.query.category === "string" ? req.query.category.toUpperCase() : "";
    const category =
      rawCat === "FOOTBALL" || rawCat === "FIFA" || rawCat === "SEGA" ? rawCat : undefined;
    const status = clearTelegramAdminSelectedMatches(category);
    return res.json({ success: true, status });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur suppression sélection admin." });
  }
});

app.put("/api/admin/telegram/config", requireAdminMiddleware, (req, res) => {
  try {
    const status = updateTelegramConfig(req.body || {});
    return res.json({ success: true, status });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur configuration Telegram." });
  }
});

app.post("/api/admin/telegram/verify", requireAdminMiddleware, async (_req, res) => {
  try {
    const verification = await verifyTelegramBotConnection();
    return res.json({
      success: verification.success,
      verification,
      status: getTelegramPublicStatus(),
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur test connexion Telegram." });
  }
});

app.post("/api/admin/telegram/test-message", requireAdminMiddleware, async (_req, res) => {
  try {
    const result = await sendTelegramTestMessage();
    return res.status(result.success ? 200 : 400).json({
      ...result,
      status: getTelegramPublicStatus(),
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur envoi message test Telegram." });
  }
});

app.get("/api/admin/telegram/preview", requireAdminMiddleware, async (req, res) => {
  try {
    const couponId = typeof req.query.couponId === "string" ? req.query.couponId : undefined;
    const mode = req.query.mode === "RESULT" ? "RESULT" : "COUPON";
    const rawSlot = typeof req.query.slotKey === "string" ? req.query.slotKey : undefined;
    const slotKey = rawSlot && TELEGRAM_VALID_SLOTS.includes(rawSlot as TelegramScheduleSlotKey)
      ? (rawSlot as TelegramScheduleSlotKey)
      : undefined;
    const rawOutcome = typeof req.query.forceOutcome === "string" ? req.query.forceOutcome : undefined;
    const forceOutcome =
      rawOutcome === "VALIDÉ" || rawOutcome === "PERDU" ? rawOutcome : undefined;
    const [{ matches, sourceAvailable: footballSourceAvailable }, fifaData, segaFeed] = await Promise.all([
      fetchRealFootballMatches(),
      fetchRealFifaMatches(),
      fetchRealSegaFeed(),
    ]);
    const allMatches = [...customUserMatches, ...matches];
    const segaSourceAvailable = Boolean(segaFeed?.apiAvailable || (segaFeed?.manualMatches?.length || 0) > 0);

    const preview = await generateTelegramPosterPreview({
      couponId,
      mode,
      slotKey,
      forceOutcome,
      liveMatches: allMatches,
      fifaMatches: fifaData?.allMatches || [],
      segaMatches: segaFeed?.matches || [],
      segaHistory: readSegaHistory(),
      footballSourceAvailable,
      fifaSourceAvailable: Boolean(fifaData?.sourceAvailable),
      segaSourceAvailable,
    });

    if (!preview) {
      return res.status(404).json({ success: false, error: "Aucun coupon disponible pour l'aperçu." });
    }

    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "no-store");
    return res.send(preview.pngBuffer);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur génération aperçu PNG." });
  }
});

app.post("/api/admin/telegram/publish-coupon", requireAdminMiddleware, async (req, res) => {
  try {
    const { couponId, force = false } = req.body || {};
    const [{ matches, sourceAvailable: footballSourceAvailable }, fifaData, segaFeed] = await Promise.all([
      fetchRealFootballMatches(),
      fetchRealFifaMatches(),
      fetchRealSegaFeed(),
    ]);
    const allMatches = [...customUserMatches, ...matches];
    const segaSourceAvailable = Boolean(segaFeed?.apiAvailable || (segaFeed?.manualMatches?.length || 0) > 0);
    const coupons = listCouponsForAdminPreview({
      liveMatches: allMatches,
      fifaMatches: fifaData?.allMatches || [],
      segaMatches: segaFeed?.matches || [],
      footballSourceAvailable,
      fifaSourceAvailable: Boolean(fifaData?.sourceAvailable),
      segaSourceAvailable,
    });
    const target =
      coupons.find((c) => c.id === couponId) ||
      coupons.find((c) => c.categoryKey === "SAFE") ||
      coupons[0];

    if (!target) {
      return res.status(404).json({ success: false, error: "Aucun coupon vérifié trouvé pour publication." });
    }

    const result = await publishCouponToTelegram({
      coupon: target,
      mode: "COUPON",
      liveMatches: allMatches,
      fifaMatches: fifaData?.allMatches || [],
      segaMatches: segaFeed?.matches || [],
      segaHistory: readSegaHistory(),
      force: Boolean(force),
    });

    return res.status(result.success ? 200 : result.skippedDuplicate ? 409 : 400).json({
      ...result,
      status: getTelegramPublicStatus(),
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur publication coupon Telegram." });
  }
});

app.post("/api/admin/telegram/publish-result", requireAdminMiddleware, async (req, res) => {
  try {
    const { couponId, force = false } = req.body || {};
    const [{ matches, sourceAvailable: footballSourceAvailable }, fifaData, segaFeed] = await Promise.all([
      fetchRealFootballMatches(),
      fetchRealFifaMatches(),
      fetchRealSegaFeed(),
    ]);
    const allMatches = [...customUserMatches, ...matches];
    const segaSourceAvailable = Boolean(segaFeed?.apiAvailable || (segaFeed?.manualMatches?.length || 0) > 0);
    const coupons = listCouponsForAdminPreview({
      liveMatches: allMatches,
      fifaMatches: fifaData?.allMatches || [],
      segaMatches: segaFeed?.matches || [],
      footballSourceAvailable,
      fifaSourceAvailable: Boolean(fifaData?.sourceAvailable),
      segaSourceAvailable,
    });
    const target =
      coupons.find((c) => c.id === couponId) ||
      (typeof couponId === "string" ? findSnapshotCouponById(couponId) : undefined) ||
      coupons.find((c) => c.categoryKey === "SAFE") ||
      coupons[0];

    if (!target) {
      return res.status(404).json({ success: false, error: "Aucun coupon trouvé pour le bilan résultats." });
    }

    const result = await publishCouponToTelegram({
      coupon: target,
      mode: "RESULT",
      liveMatches: allMatches,
      fifaMatches: fifaData?.allMatches || [],
      segaMatches: segaFeed?.matches || [],
      segaHistory: readSegaHistory(),
      force: Boolean(force),
    });

    return res.status(result.success ? 200 : result.skippedDuplicate ? 409 : 400).json({
      ...result,
      status: getTelegramPublicStatus(),
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur publication bilan Telegram." });
  }
});

app.post("/api/admin/telegram/publish-virtual", requireAdminMiddleware, async (req, res) => {
  try {
    const { source, mode = "COUPON", force = false } = req.body || {};
    if (source !== "FIFA" && source !== "SEGA") {
      return res.status(400).json({ success: false, error: "Source virtuelle invalide (FIFA ou SEGA)." });
    }
    const [{ matches }, fifaData, segaFeed] = await Promise.all([
      fetchRealFootballMatches(),
      fetchRealFifaMatches(),
      fetchRealSegaFeed(),
    ]);
    const allMatches = [...customUserMatches, ...matches];
    const segaSourceAvailable = Boolean(segaFeed?.apiAvailable || (segaFeed?.manualMatches?.length || 0) > 0);
    const result = await publishVirtualCouponToTelegram({
      source,
      mode: mode === "RESULT" ? "RESULT" : "COUPON",
      liveMatches: allMatches,
      fifaMatches: fifaData?.allMatches || [],
      segaMatches: segaFeed?.matches || [],
      segaHistory: readSegaHistory(),
      fifaSourceAvailable: Boolean(fifaData?.sourceAvailable),
      segaSourceAvailable,
      force: Boolean(force),
    });

    return res.status(result.success ? 200 : result.skippedDuplicate ? 409 : 400).json({
      ...result,
      status: getTelegramPublicStatus(),
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur publication virtuelle Telegram." });
  }
});

app.post("/api/admin/telegram/publish-slot", requireAdminMiddleware, async (req, res) => {
  try {
    const { slotKey, couponId, force = false } = req.body || {};
    if (!TELEGRAM_VALID_SLOTS.includes(slotKey)) {
      return res.status(400).json({ success: false, error: "Session horaire Telegram invalide." });
    }
    const [{ matches, sourceAvailable: footballSourceAvailable }, fifaData, segaFeed] = await Promise.all([
      fetchRealFootballMatches(),
      fetchRealFifaMatches(),
      fetchRealSegaFeed(),
    ]);
    const allMatches = [...customUserMatches, ...matches];
    const segaSourceAvailable = Boolean(segaFeed?.apiAvailable || (segaFeed?.manualMatches?.length || 0) > 0);
    const result = await publishScheduleSlotNow({
      slotKey,
      couponId: typeof couponId === "string" ? couponId : undefined,
      liveMatches: allMatches,
      fifaMatches: fifaData?.allMatches || [],
      segaMatches: segaFeed?.matches || [],
      segaHistory: readSegaHistory(),
      footballSourceAvailable,
      fifaSourceAvailable: Boolean(fifaData?.sourceAvailable),
      segaSourceAvailable,
      force: Boolean(force),
    });

    return res.status(result.success ? 200 : result.skippedDuplicate ? 409 : 400).json({
      ...result,
      status: getTelegramPublicStatus(),
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur publication du créneau Telegram." });
  }
});

app.post("/api/admin/telegram/run-cycle", requireAdminMiddleware, async (_req, res) => {
  try {
    const [{ matches, sourceAvailable: footballSourceAvailable }, fifaData, segaFeed] = await Promise.all([
      fetchRealFootballMatches(),
      fetchRealFifaMatches(),
      fetchRealSegaFeed(),
    ]);
    const allMatches = [...customUserMatches, ...matches];
    const segaSourceAvailable = Boolean(segaFeed?.apiAvailable || (segaFeed?.manualMatches?.length || 0) > 0);
    const cycle = await runTelegramAutomationCycle({
      liveMatches: allMatches,
      fifaMatches: fifaData?.allMatches || [],
      segaMatches: segaFeed?.matches || [],
      segaHistory: readSegaHistory(),
      footballSourceAvailable,
      fifaSourceAvailable: Boolean(fifaData?.sourceAvailable),
      segaSourceAvailable,
      manualTrigger: true,
    });
    return res.json({
      success: true,
      cycle,
      status: getTelegramPublicStatus(),
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur exécution cycle Telegram." });
  }
});

app.post("/api/admin/telegram/publish-session", requireAdminMiddleware, async (req, res) => {
  try {
    const { session, mode = "COUPON", couponId, slotKey, force = false } = req.body || {};
    if (session !== "FOOTBALL" && session !== "FIFA" && session !== "SEGA") {
      return res.status(400).json({
        success: false,
        error: "Session invalide (attendu : FOOTBALL, FIFA ou SEGA).",
      });
    }
    const [{ matches, sourceAvailable: footballSourceAvailable }, fifaData, segaFeed] = await Promise.all([
      fetchRealFootballMatches(),
      fetchRealFifaMatches(),
      fetchRealSegaFeed(),
    ]);
    const allMatches = [...customUserMatches, ...matches];
    const segaSourceAvailable = Boolean(segaFeed?.apiAvailable || (segaFeed?.manualMatches?.length || 0) > 0);
    const safeSlotKey =
      typeof slotKey === "string" && TELEGRAM_VALID_SLOTS.includes(slotKey as TelegramScheduleSlotKey)
        ? (slotKey as TelegramScheduleSlotKey)
        : undefined;

    const result = await publishSessionToTelegram({
      session,
      mode: mode === "RESULT" ? "RESULT" : "COUPON",
      liveMatches: allMatches,
      fifaMatches: fifaData?.allMatches || [],
      segaMatches: segaFeed?.matches || [],
      segaHistory: readSegaHistory(),
      footballSourceAvailable,
      fifaSourceAvailable: Boolean(fifaData?.sourceAvailable),
      segaSourceAvailable,
      couponId: typeof couponId === "string" ? couponId : undefined,
      slotKey: safeSlotKey,
      force: Boolean(force),
    });

    return res.status(result.success ? 200 : result.skippedDuplicate ? 409 : 400).json({
      ...result,
      status: getTelegramPublicStatus(),
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Erreur publication session Telegram.",
    });
  }
});

app.delete("/api/admin/telegram/history/:dedupKey", requireAdminMiddleware, (req, res) => {
  try {
    const dedupKey = decodeURIComponent(req.params.dedupKey || "");
    const status = resetTelegramDedupKey(dedupKey);
    return res.json({ success: true, status });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur suppression historique Telegram." });
  }
});

// ==========================================
// MODULE INTÉGRATION 1XBET ANDROID – DENJXZ12 BET
// ==========================================

app.get("/api/onexbet-android/verified-codes", requireAuthMiddleware, (_req, res) => {
  try {
    const grouped = listVerifiedOneXBetAndroidCodesBySession();
    return res.json({ success: true, codesBySession: grouped });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Erreur lecture des codes 1xBet vérifiés.",
    });
  }
});

app.get("/api/admin/onexbet-android/state", requireAdminMiddleware, async (_req, res) => {
  try {
    const [{ matches }, fifaData, segaFeed] = await Promise.all([
      fetchRealFootballMatches(),
      fetchRealFifaMatches(),
      fetchRealSegaFeed(),
    ]);
    const allMatches = [...customUserMatches, ...matches];
    const footballCoupons = getMergedOneXBetCoupons(allMatches)
      .filter((c) => detectCouponCategory(c) === "FOOTBALL")
      .map((c) => sanitizeCouponForSession(c, "FOOTBALL"))
      .filter((c) => c.items.length > 0);
    const fifaCoupon = buildFifaVirtualCoupon(fifaData?.allMatches || [], "Africa/Abidjan", "android");
    const segaCoupon = buildSegaVirtualCoupon(segaFeed?.matches || [], "Africa/Abidjan");

    const preparedBySession = {
      FOOTBALL: footballCoupons.slice(0, 4).map((c) => ({
        id: c.id,
        title: c.title,
        totalOdds: c.totalOdds,
        confidencePercent: c.confidencePercent,
        items: c.items,
      })),
      FIFA: fifaCoupon && fifaCoupon.items.length > 0 ? [{
        id: fifaCoupon.id,
        title: fifaCoupon.title,
        totalOdds: fifaCoupon.totalOdds,
        confidencePercent: fifaCoupon.confidencePercent,
        items: fifaCoupon.items,
      }] : [],
      SEGA: segaCoupon && segaCoupon.items.length > 0 ? [{
        id: segaCoupon.id,
        title: segaCoupon.title,
        totalOdds: segaCoupon.totalOdds,
        confidencePercent: segaCoupon.confidencePercent,
        items: segaCoupon.items,
      }] : [],
    };

    const androidState = getOneXBetAndroidState();
    return res.json({
      success: true,
      records: androidState.records,
      auditLogs: androidState.auditLogs,
      preparedBySession,
      autoRetrieverStatus: getAutoRetrieverConfigStatus(),
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Erreur chargement module 1xBet Android.",
    });
  }
});

app.post("/api/admin/onexbet-android/extract", requireAdminMiddleware, (req, res) => {
  try {
    const rawInput = typeof req.body?.rawInput === "string" ? req.body.rawInput : "";
    const result = extractOneXBetShareCode(rawInput);
    return res.status(result.shareCode ? 200 : 400).json({
      success: Boolean(result.shareCode),
      ...result,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Erreur extraction code 1xBet Android.",
    });
  }
});

app.post("/api/admin/onexbet-android/verify", requireAdminMiddleware, async (req, res) => {
  try {
    const rawInput = typeof req.body?.rawInput === "string" ? req.body.rawInput : "";
    const extracted = extractOneXBetShareCode(rawInput);
    if (!extracted.shareCode) {
      return res.status(400).json({
        success: false,
        error: extracted.reason,
        extracted,
      });
    }
    const verification = await verifyOneXBetShareCode(extracted.shareCode, true);
    return res.json({
      success:
        verification.status !== "INVALID_FORMAT" &&
        verification.status !== "REJECTED_REMOTE",
      shareCode: extracted.shareCode,
      extractedFrom: extracted.extractedFrom,
      verification,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Erreur vérification code 1xBet.",
    });
  }
});

app.post("/api/admin/onexbet-android/save", requireAdminMiddleware, async (req, res) => {
  try {
    const {
      sessionCategory,
      title,
      items,
      rawShareInput,
      retrievalMethod,
      checkRemote = true,
    } = req.body || {};
    if (sessionCategory !== "FOOTBALL" && sessionCategory !== "FIFA" && sessionCategory !== "SEGA") {
      return res.status(400).json({
        success: false,
        error: "Catégorie de session invalide (FOOTBALL, FIFA ou SEGA).",
      });
    }
    const result = await saveOneXBetAndroidRecord({
      sessionCategory,
      title: typeof title === "string" ? title : undefined,
      items: Array.isArray(items) ? items : [],
      rawShareInput: typeof rawShareInput === "string" ? rawShareInput : "",
      retrievalMethod:
        retrievalMethod === "ANDROID_SHARE_INTENT" || retrievalMethod === "CLIPBOARD_EXTRACT"
          ? retrievalMethod
          : "MANUAL_PASTE",
      checkRemote: Boolean(checkRemote),
    });

    const androidState = getOneXBetAndroidState();
    return res.status(result.success ? 200 : 400).json({
      ...result,
      records: androidState.records,
      auditLogs: androidState.auditLogs,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Erreur enregistrement coupon 1xBet Android.",
    });
  }
});

app.post("/api/admin/onexbet-android/:id/publish", requireAdminMiddleware, async (req, res) => {
  try {
    const { force = false } = req.body || {};
    const [{ matches }, fifaData, segaFeed] = await Promise.all([
      fetchRealFootballMatches(),
      fetchRealFifaMatches(),
      fetchRealSegaFeed(),
    ]);
    const allMatches = [...customUserMatches, ...matches];
    const result = await publishOneXBetAndroidRecordToTelegram({
      recordId: req.params.id,
      liveMatches: allMatches,
      fifaMatches: fifaData?.allMatches || [],
      segaMatches: segaFeed?.matches || [],
      segaHistory: readSegaHistory(),
      force: Boolean(force),
    });
    const androidState = getOneXBetAndroidState();
    return res.status(result.success ? 200 : 400).json({
      ...result,
      records: androidState.records,
      auditLogs: androidState.auditLogs,
      telegramStatus: getTelegramPublicStatus(),
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Erreur publication code 1xBet Android sur Telegram.",
    });
  }
});

app.post("/api/admin/onexbet-android/auto-retrieve", requireAdminMiddleware, async (req, res) => {
  try {
    const rawSession = req.body?.sessionCategory;
    const sessionCategory: "FOOTBALL" | "FIFA" | "SEGA" =
      rawSession === "FIFA" || rawSession === "SEGA" ? rawSession : "FOOTBALL";
    const couponId = typeof req.body?.couponId === "string" ? req.body.couponId : undefined;

    const [{ matches }, fifaData, segaFeed] = await Promise.all([
      fetchRealFootballMatches(),
      fetchRealFifaMatches(),
      fetchRealSegaFeed(),
    ]);
    const allMatches = [...customUserMatches, ...matches];
    const footballCoupons = getMergedOneXBetCoupons(allMatches)
      .filter((c) => detectCouponCategory(c) === "FOOTBALL")
      .map((c) => sanitizeCouponForSession(c, "FOOTBALL"))
      .filter((c) => c.items.length > 0);
    const fifaCoupon = buildFifaVirtualCoupon(fifaData?.allMatches || [], "Africa/Abidjan", "android");
    const segaCoupon = buildSegaVirtualCoupon(segaFeed?.matches || [], "Africa/Abidjan");

    const candidates =
      sessionCategory === "FIFA"
        ? fifaCoupon
          ? [fifaCoupon]
          : []
        : sessionCategory === "SEGA"
        ? segaCoupon
          ? [segaCoupon]
          : []
        : footballCoupons;

    const target =
      (couponId && candidates.find((c) => c.id === couponId)) || candidates[0];

    if (!target || !target.items || target.items.length === 0) {
      return res.status(404).json({
        success: false,
        error: `Aucun coupon préparé actif dans la session ${sessionCategory}.`,
      });
    }

    const result = await attemptAutoRetrieveOneXBetCode({
      sessionCategory,
      coupon: target,
    });

    const androidState = getOneXBetAndroidState();
    return res.status(result.success ? 200 : 200).json({
      ...result,
      records: androidState.records,
      auditLogs: androidState.auditLogs,
      autoRetrieverStatus: getAutoRetrieverConfigStatus(),
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Erreur tentative récupération auto 1xBet.",
    });
  }
});

app.delete("/api/admin/onexbet-android/:id", requireAdminMiddleware, (req, res) => {
  try {
    const deleted = deleteOneXBetAndroidRecord(req.params.id);
    const androidState = getOneXBetAndroidState();
    return res.status(deleted ? 200 : 404).json({
      success: deleted,
      records: androidState.records,
      auditLogs: androidState.auditLogs,
      error: deleted ? undefined : "Enregistrement introuvable.",
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Erreur suppression coupon 1xBet Android.",
    });
  }
});

// Backtesting temps réel Poisson v5 sur données de matchs réels passés
app.get("/api/admin/backtest-matches", requireAdminMiddleware, async (req, res) => {
  try {
    const days = Number(req.query.days) || 7;
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
    const result = await getRealPastMatchesForBacktest(days, forceRefresh);
    const telemetryCount = result.matches.filter((m) => m.stats?.hasRealMatchStats).length;
    return res.json({
      success: true,
      matches: result.matches,
      total: result.matches.length,
      telemetryCount,
      days: Math.max(3, Math.min(14, Math.round(days))),
      fetchedAt: result.fetchedAt,
      fromCache: result.fromCache,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Erreur lors du chargement des matchs historiques.",
      matches: [],
    });
  }
});

// ==========================================
// ROUTES AUTHENTIFICATION & UTILISATEURS
// ==========================================

// Inscription Email / Mot de passe (rôle strictement 'user', refuse la prise de contrôle d'un compte existant)
app.post("/api/auth/register", (req, res) => {
  try {
    const { email, password, name, phone } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ success: false, error: "Email et mot de passe requis." });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    const bucket = `reg:${extractClientIp(req.headers as Record<string, unknown>, req.socket?.remoteAddress)}:${cleanEmail}`;
    if (isRateLimited(bucket)) {
      return res.status(429).json({ success: false, error: "Trop de tentatives. Veuillez réessayer plus tard." });
    }
    const user = registerUser(cleanEmail, String(password), String(name || ""), phone);
    grantWelcomeBonusOnSignup(user);
    void sendWelcomeBonusPushNotification(user.id).catch(() => {});
    const sessionToken = createSessionToken(user);
    setSessionCookie(req, res, sessionToken);
    return res.json({ success: true, user, sessionToken, welcomeBonusGranted: true });
  } catch (err: any) {
    const cleanEmail = String(req.body?.email || "").trim().toLowerCase();
    const bucket = `reg:${extractClientIp(req.headers as Record<string, unknown>, req.socket?.remoteAddress)}:${cleanEmail}`;
    recordFailedAttempt(bucket);
    return res.status(400).json({ success: false, error: err.message });
  }
});

// Connexion Email / Mot de passe avec vérification stricte scrypt + protection anti-brute-force
app.post("/api/auth/login", (req, res) => {
  const cleanEmail = String(req.body?.email || "").trim().toLowerCase();
  const bucket = `login:${extractClientIp(req.headers as Record<string, unknown>, req.socket?.remoteAddress)}:${cleanEmail}`;
  if (isRateLimited(bucket)) {
    return res.status(429).json({
      success: false,
      error: "Trop de tentatives échouées. Veuillez patienter quelques minutes.",
    });
  }
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ success: false, error: "Email et mot de passe requis." });
    }
    const user = loginUser(String(email), String(password));
    clearFailedAttempts(bucket);
    if (isOwnerAccount(user)) {
      auditReq(req, {
        action: "OWNER_LOGIN_OK",
        severity: "info",
        actorId: user.id,
        actorRole: user.role,
        summary: "Connexion réussie du propriétaire unique.",
      });
    }
    const sessionToken = createSessionToken(user);
    setSessionCookie(req, res, sessionToken);
    return res.json({ success: true, user, sessionToken });
  } catch (err: any) {
    recordFailedAttempt(bucket);
    const maybeUser = getUserByEmail(cleanEmail);
    if (maybeUser && isOwnerId(maybeUser.id)) {
      auditReq(req, {
        action: "OWNER_LOGIN_FAILED",
        severity: "critical",
        actorId: maybeUser.id,
        actorRole: null,
        summary: "Tentative de connexion échouée sur le compte propriétaire unique.",
      });
    }
    return res.status(401).json({ success: false, error: err.message });
  }
});

// Connexion rapide Google (refuse strictement de se substituer au propriétaire ou à un compte protégé par mot de passe)
app.post("/api/auth/google", (req, res) => {
  try {
    const { email, name, avatarUrl } = req.body || {};
    if (!email) {
      return res.status(400).json({ success: false, error: "Compte Google non valide." });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    const existedBefore = Boolean(getUserByEmail(cleanEmail));
    const user = loginWithGoogle(cleanEmail, String(name || ""), avatarUrl);
    if (!existedBefore) {
      grantWelcomeBonusOnSignup(user);
      void sendWelcomeBonusPushNotification(user.id).catch(() => {});
    }
    const sessionToken = createSessionToken(user);
    setSessionCookie(req, res, sessionToken);
    return res.json({ success: true, user, sessionToken, welcomeBonusGranted: !existedBefore });
  } catch (err: any) {
    const cleanEmail = String(req.body?.email || "").trim().toLowerCase();
    const maybeOwner = getUserByEmail(cleanEmail);
    if (maybeOwner && isOwnerId(maybeOwner.id)) {
      auditReq(req, {
        action: "SPOOF_ATTEMPT_BLOCKED",
        severity: "critical",
        actorId: null,
        actorRole: null,
        targetType: "owner_account",
        targetId: maybeOwner.id,
        summary: "Tentative bloquée de contournement de mot de passe via connexion rapide sur le compte propriétaire.",
      });
      return res.status(403).json({ success: false, error: err.message });
    }
    return res.status(403).json({ success: false, error: err.message });
  }
});

// Déconnexion volontaire : agit strictement sur le compte authentifié par jeton signé
app.post("/api/auth/logout", (req, res) => {
  try {
    const authUser = resolveAuthenticatedUser(req);
    if (authUser) {
      logoutUser(authUser.id);
    }
    clearSessionCookie(req, res);
    return res.json({ success: true, message: "Session terminée avec succès." });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Signal de présence en direct : agit strictement sur le compte authentifié par jeton signé
app.post("/api/auth/heartbeat", (req, res) => {
  try {
    const authUser = resolveAuthenticatedUser(req);
    if (authUser) {
      setUserOnline(authUser.id, true);
    }
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Vérifier la session actuelle STRICTEMENT à partir du cookie HttpOnly ou Bearer signé.
// Ignore totalement tout paramètre ?userId= ou ?email= falsifiable.
app.get("/api/auth/me", (req, res) => {
  const tokenData = verifySessionToken(extractSessionTokenFromReq(req));
  const queryUserId = typeof req.query.userId === "string" ? req.query.userId.trim() : "";
  if (!tokenData || !tokenData.userId) {
    if (queryUserId && isOwnerId(queryUserId)) {
      auditReq(req, {
        action: "SPOOF_ATTEMPT_BLOCKED",
        severity: "critical",
        actorId: null,
        actorRole: null,
        targetId: queryUserId,
        summary: "Tentative non authentifiée de usurpation via /api/auth/me?userId= bloquée.",
      });
    }
    return res.status(401).json({ success: false, error: "Aucune session active." });
  }

  if (queryUserId && queryUserId !== tokenData.userId) {
    auditReq(req, {
      action: "SPOOF_ATTEMPT_BLOCKED",
      severity: "warning",
      actorId: tokenData.userId,
      actorRole: null,
      targetId: queryUserId,
      summary: "Paramètre userId discordant ignoré sur /api/auth/me.",
    });
  }

  const user = getUserById(tokenData.userId);
  if (!user) {
    const deletedByAdmin = isUserDeletedByAdmin(tokenData.userId, tokenData.email);
    clearSessionCookie(req, res);
    return res.status(404).json({
      success: false,
      deletedByAdmin,
      error: "Utilisateur non trouvé.",
    });
  }

  if (tokenData.tv !== null && Number(user.tokenVersion || 1) !== tokenData.tv) {
    clearSessionCookie(req, res);
    return res.status(401).json({
      success: false,
      error: "Session expirée ou révoquée. Veuillez vous reconnecter.",
    });
  }

  setUserOnline(user.id, true);
  const freshUser = getUserById(user.id) || user;
  const sessionToken = createSessionToken(freshUser);
  setSessionCookie(req, res, sessionToken);
  return res.json({ success: true, user: freshUser, sessionToken });
});

// Restauration sécurisée : exige un jeton signé valide côté serveur.
// Ne fait jamais confiance aux données de profil ou de rôle envoyées par le client.
app.post("/api/auth/restore", (req, res) => {
  try {
    const { sessionToken: bodyToken } = req.body || {};
    const tokenData = verifySessionToken(bodyToken || extractSessionTokenFromReq(req));
    if (!tokenData || !tokenData.userId) {
      return res.status(401).json({ success: false, error: "Jeton de session invalide ou manquant." });
    }

    const existing = getUserById(tokenData.userId);
    if (!existing) {
      const deletedByAdmin = isUserDeletedByAdmin(tokenData.userId, tokenData.email);
      clearSessionCookie(req, res);
      return res.status(404).json({
        success: false,
        deletedByAdmin,
        error: "Compte introuvable ou supprimé.",
      });
    }

    if (tokenData.tv !== null && Number(existing.tokenVersion || 1) !== tokenData.tv) {
      clearSessionCookie(req, res);
      return res.status(401).json({
        success: false,
        error: "Session révoquée. Veuillez vous reconnecter.",
      });
    }

    const restored = restoreUserSession(tokenData.userId);
    if (!restored) {
      return res.status(404).json({ success: false, error: "Impossible de restaurer la session." });
    }

    const sessionToken = createSessionToken(restored);
    setSessionCookie(req, res, sessionToken);
    return res.json({ success: true, user: restored, sessionToken });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Débiter une pièce d'analyse strictement sur le compte authentifié
app.post("/api/user/consume-coin", requireAuthMiddleware, (req, res) => {
  try {
    const authUser = resolveAuthenticatedUser(req);
    if (!authUser) {
      return res.status(401).json({ success: false, error: "Authentification requise." });
    }
    const { matchId } = req.body || {};
    const result = consumeCoin(authUser.id, matchId);
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(403).json({ success: false, error: err.message });
  }
});

// ==========================================
// ROUTES PROPRIÉTAIRE UNIQUE (OWNER EXCLUSIF)
// ==========================================

// Liste de tous les utilisateurs (réservé au propriétaire unique)
app.get("/api/admin/users", requireOwnerMiddleware, (req, res) => {
  try {
    const users = getAllUsers();
    const vipCount = users.filter((u) => evaluateVipAccess(u).isVipActive).length;
    return res.json({ success: true, users, vipCount });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Modifier le statut d'un compte (ACTIVE / SUSPENDED / PENDING)
app.post("/api/admin/users/:id/status", requireOwnerMiddleware, (req, res) => {
  try {
    const owner = (req as any).authUser;
    const { status } = req.body || {};
    if (!["PENDING", "ACTIVE", "SUSPENDED"].includes(status)) {
      return res.status(400).json({ error: "Statut invalide." });
    }
    const user = updateUserStatus(req.params.id, status);
    auditReq(req, {
      action: "USER_STATUS_CHANGED",
      severity: status === "SUSPENDED" ? "warning" : "info",
      actorId: owner.id,
      actorRole: owner.role,
      targetType: "user",
      targetId: req.params.id,
      summary: `Statut du compte ${req.params.id} modifié en ${status}`,
    });
    return res.json({ success: true, user });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

// Activer / Désactiver l'accès VIP unifié (Football Réel + Jeux Virtuels FIFA)
app.post("/api/admin/users/:id/vip", requireOwnerMiddleware, (req, res) => {
  try {
    const owner = (req as any).authUser;
    const { isVip, durationDays, vipExpiresAt, vipPlan } = req.body || {};
    if (typeof isVip !== "boolean") {
      return res.status(400).json({ success: false, error: "Le paramètre isVip (booléen) est requis." });
    }
    const user = setUserVipAccess(req.params.id, {
      isVip,
      durationDays: durationDays !== undefined && durationDays !== null ? Number(durationDays) : undefined,
      vipExpiresAt,
      vipPlan,
    });
    auditReq(req, {
      action: "USER_VIP_CHANGED",
      severity: "info",
      actorId: owner.id,
      actorRole: owner.role,
      targetType: "user",
      targetId: req.params.id,
      summary: `VIP ${isVip ? "activé" : "désactivé"} pour ${req.params.id}`,
    });
    return res.json({ success: true, user });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

// Attribuer des pièces ou activer l'illimité après réception du paiement WhatsApp
app.post("/api/admin/users/:id/coins", requireOwnerMiddleware, (req, res) => {
  try {
    const owner = (req as any).authUser;
    const { coins = 0, isUnlimited = false, planPurchased } = req.body || {};
    const user = updateUserCoins(req.params.id, Number(coins), Boolean(isUnlimited), planPurchased);
    auditReq(req, {
      action: "USER_COINS_CHANGED",
      severity: "info",
      actorId: owner.id,
      actorRole: owner.role,
      targetType: "user",
      targetId: req.params.id,
      summary: `Solde pièces mis à jour pour ${req.params.id} (${isUnlimited ? "Illimité" : coins})`,
    });
    return res.json({ success: true, user });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

// Créer manuellement un utilisateur depuis le tableau de bord propriétaire
app.post("/api/admin/users/create", requireOwnerMiddleware, (req, res) => {
  try {
    const owner = (req as any).authUser;
    const {
      email,
      name,
      phone,
      initialStatus = "ACTIVE",
      coins = 0,
      isUnlimited = false,
      isVip = false,
      durationDays,
      vipExpiresAt,
      vipPlan,
    } = req.body || {};
    if (!email) {
      return res.status(400).json({ success: false, error: "Email requis." });
    }
    const tempPassword = crypto.randomBytes(9).toString("base64url");
    let user = registerUser(email, tempPassword, name || "Utilisateur", phone, { allowExistingReturn: false });
    if (isVip || isUnlimited) {
      user = setUserVipAccess(user.id, {
        isVip: true,
        durationDays: durationDays !== undefined && durationDays !== null ? Number(durationDays) : undefined,
        vipExpiresAt,
        vipPlan,
      });
    } else if (coins > 0) {
      user = updateUserCoins(user.id, coins, false);
    }
    if (initialStatus && ["PENDING", "ACTIVE", "SUSPENDED"].includes(initialStatus)) {
      user = updateUserStatus(user.id, initialStatus);
    }
    auditReq(req, {
      action: "USER_CREATED",
      severity: "info",
      actorId: owner.id,
      actorRole: owner.role,
      targetType: "user",
      targetId: user.id,
      summary: `Création manuelle d'un compte membre (${user.id})`,
    });
    return res.json({ success: true, user });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

app.delete("/api/admin/users/:id", requireOwnerMiddleware, requireOwnerStepUpMiddleware, (req, res) => {
  try {
    const owner = (req as any).authUser;
    const ok = deleteUser(req.params.id);
    auditReq(req, {
      action: "USER_DELETED",
      severity: "critical",
      actorId: owner.id,
      actorRole: owner.role,
      targetType: "user",
      targetId: req.params.id,
      summary: `Suppression du compte ${req.params.id} (résultat: ${ok ? "ok" : "absent"})`,
    });
    return res.json({ success: ok });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

// Purger tous les comptes de test (action sensible : authentification renforcée requise)
app.delete("/api/admin/users-test-purge", requireOwnerMiddleware, requireOwnerStepUpMiddleware, (req, res) => {
  try {
    const owner = (req as any).authUser;
    const result = purgeTestAccounts();
    auditReq(req, {
      action: "TEST_ACCOUNTS_PURGED",
      severity: "warning",
      actorId: owner.id,
      actorRole: owner.role,
      summary: `Purge des comptes de test (${result.deletedCount} supprimé(s))`,
    });
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Mettre à jour le profil de l'utilisateur (nom, avatar/photo, téléphone) — jamais le rôle !
app.post("/api/user/profile", requireAuthMiddleware, (req, res) => {
  try {
    const authUser = resolveAuthenticatedUser(req);
    if (!authUser) {
      return res.status(401).json({ success: false, error: "Authentification requise." });
    }
    const { userId, name, phoneOrWhatsApp, avatarUrl, role: attemptedRole } = req.body || {};
    if (attemptedRole !== undefined && !isOwnerAccount(authUser)) {
      auditReq(req, {
        action: "SPOOF_ATTEMPT_BLOCKED",
        severity: "critical",
        actorId: authUser.id,
        actorRole: authUser.role,
        summary: `Tentative de modification de rôle via /api/user/profile bloquée.`,
      });
    }
    const targetId = String(userId || authUser.id);
    if (targetId !== authUser.id && !isOwnerAccount(authUser)) {
      return res.status(403).json({ success: false, error: "Modification non autorisée sur un autre profil." });
    }
    let validatedAvatarUrl: string | undefined = undefined;
    if (avatarUrl !== undefined) {
      if (typeof avatarUrl !== "string") {
        return res.status(400).json({ success: false, error: "Format d'image invalide." });
      }
      const trimmedAvatar = avatarUrl.trim();
      const isValidAvatar =
        trimmedAvatar === "" ||
        /^https?:\/\/\S+$/i.test(trimmedAvatar) ||
        /^data:image\/(jpeg|jpg|png|webp|gif|bmp|avif|svg\+xml)(;charset=[^;,]+)?(;base64|,)/i.test(trimmedAvatar);
      if (!isValidAvatar) {
        return res.status(400).json({
          success: false,
          error:
            "Impossible d'utiliser cette valeur comme photo de profil. Importez un fichier image (JPG, PNG, WEBP) ou collez un lien commençant par https://.",
        });
      }
      validatedAvatarUrl = trimmedAvatar;
    }
    const user = updateUserProfile(targetId, {
      name,
      phoneOrWhatsApp,
      avatarUrl: validatedAvatarUrl,
    });
    return res.json({ success: true, user });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err.message });
  }
});


// Endpoint pour l'historique quotidien (réinitialisé automatiquement à 00h00 Africa/Abidjan)
app.get("/api/history", requireAuthMiddleware, async (req, res) => {
  try {
    const daily = getDailyHistorySnapshot();
    const allowPredictions = canViewPredictions(resolveAuthenticatedUser(req));
    const payloadMatches = allowPredictions ? daily.entries : daily.entries.map(redactFootballMatch);

    return res.json({
      success: true,
      mode: "daily",
      dailyDate: daily.date,
      timezone: daily.timezone,
      lastResetAt: daily.lastResetAt,
      nextResetAt: daily.nextResetAt,
      resetCount: daily.resetCount,
      futureScheduledCount: daily.futureScheduledCount,
      predictionsLocked: !allowPredictions,
      algorithm: "DENJXZ12 BET Algorithm v4.8",
      verifiedSource: "Historique quotidien automatique (00h00 UTC+0 · Africa/Abidjan)",
      summary: {
        totalMatchesNow: payloadMatches.length,
        liveCount: daily.liveCount,
        upcomingCount: daily.upcomingCount,
        finishedCount: daily.finishedCount,
        confidenceAvg:
          allowPredictions && payloadMatches.length > 0
            ? Math.round(
                (payloadMatches.reduce((acc, m) => acc + (m.prediction?.confidence || 0), 0) / payloadMatches.length) * 10
              ) / 10
            : 0,
      },
      matches: payloadMatches
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// CONNECTEUR OFFICIEL TEMPS RÉEL 1XBET — FC26 PENALTY & FIFA eSPORTS
// ==========================================
async function fetchRealFifaMatches(options?: { forceRefresh?: boolean; onlyPenalty?: boolean }) {
  const feed = await fetchRealFc26PenaltyFeed({
    forceRefresh: Boolean(options?.forceRefresh),
    onlyPenalty: Boolean(options?.onlyPenalty),
  });
  return {
    leagues: feed.leagues,
    allMatches: feed.allMatches,
    penaltyMatches: feed.penaltyMatches,
    dailyPenaltyTip: feed.dailyPenaltyTip,
    sourceAvailable: feed.sourceAvailable,
    isEmpty: feed.isEmpty,
    feedState: feed.feedState,
    provider: feed.provider,
    activeMirror: feed.activeMirror,
    statisticsAvailable: feed.statisticsAvailable,
    fetchedAt: feed.fetchedAt,
    latencyMs: feed.latencyMs,
    fromCache: feed.fromCache,
    error: feed.error,
  };
}

// Endpoint dédié : FC26 Penalty temps réel (matchs, scores, stats) avec fail-safe état vide strict
app.get("/api/fc26-penalty/matches", requireAuthMiddleware, async (req, res) => {
  try {
    const onlyPenalty = String(req.query.onlyPenalty ?? "true").toLowerCase() !== "false";
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
    const feed = await fetchRealFifaMatches({ forceRefresh, onlyPenalty });
    const allowPredictions = canViewPredictions(resolveAuthenticatedUser(req));

    const leagues = allowPredictions
      ? feed.leagues
      : feed.leagues.map((league) => ({
          ...league,
          matches: (league.matches || []).map(redactFifaMatch),
        }));
    const matches = allowPredictions
      ? feed.allMatches
      : feed.allMatches.map(redactFifaMatch);
    const dailyPenaltyTip = allowPredictions ? feed.dailyPenaltyTip : null;

    return res.status(feed.sourceAvailable ? 200 : 503).json({
      success: feed.sourceAvailable,
      sourceAvailable: feed.sourceAvailable,
      isEmpty: matches.length === 0,
      feedState: feed.feedState,
      predictionsLocked: !allowPredictions,
      provider: feed.provider,
      activeMirror: feed.activeMirror,
      statisticsAvailable: feed.statisticsAvailable,
      fetchedAt: feed.fetchedAt,
      latencyMs: feed.latencyMs,
      fromCache: feed.fromCache,
      totalLeagues: leagues.length,
      totalMatches: matches.length,
      dailyPenaltyTip,
      leagues,
      matches,
      ...(feed.error ? { error: feed.error } : {}),
    });
  } catch (err: any) {
    return res.status(503).json({
      success: false,
      sourceAvailable: false,
      isEmpty: true,
      feedState: "EMPTY_FEED_DOWN",
      totalLeagues: 0,
      totalMatches: 0,
      dailyPenaltyTip: null,
      leagues: [],
      matches: [],
      error: err?.message || "Flux officiel 1xBet FC26 Penalty indisponible.",
    });
  }
});

// Endpoint dédié : détail temps réel d'un match FC26 Penalty (scores par période & statistiques réelles GetGameZip)
app.get("/api/fc26-penalty/matches/:gameId", requireAuthMiddleware, async (req, res) => {
  try {
    const detail = await fetchRealFc26PenaltyMatchDetail(String(req.params.gameId || ""));
    const allowPredictions = canViewPredictions(resolveAuthenticatedUser(req));
    const match =
      detail.match && !allowPredictions ? redactFifaMatch(detail.match) : detail.match;

    const statusCode = detail.sourceAvailable
      ? 200
      : detail.error?.includes("invalide")
      ? 400
      : 503;

    return res.status(statusCode).json({
      ...detail,
      predictionsLocked: !allowPredictions,
      match,
    });
  } catch (err: any) {
    return res.status(503).json({
      success: false,
      sourceAvailable: false,
      isEmpty: true,
      feedState: "EMPTY_FEED_DOWN",
      gameId: String(req.params.gameId || ""),
      match: null,
      activeMirror: null,
      fetchedAt: new Date().toISOString(),
      error: err?.message || "Détails du match indisponibles.",
    });
  }
});

// Endpoint santé du connecteur 1xBet FC26 Penalty (miroirs, circuit breaker, latences)
app.get("/api/fc26-penalty/health", requireAuthMiddleware, (_req, res) => {
  return res.json({
    success: true,
    ...getFc26PenaltyConnectorHealth(),
  });
});

// Endpoint pour les matchs virtuels eSports FIFA 24h/24 officiels synchronisés 1xBet (Matchs visibles, pronostics verrouillés si non-VIP)
app.get("/api/fifa-matches", requireAuthMiddleware, async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
    const fifaData = await fetchRealFifaMatches({ forceRefresh, onlyPenalty: false });
    const allowPredictions = canViewPredictions(resolveAuthenticatedUser(req));
    const leagues = allowPredictions
      ? fifaData.leagues
      : fifaData.leagues.map((league) => ({
          ...league,
          matches: (league.matches || []).map(redactFifaMatch),
        }));
    const allMatches = allowPredictions
      ? fifaData.allMatches
      : fifaData.allMatches.map(redactFifaMatch);
    const dailyPenaltyTip = allowPredictions ? fifaData.dailyPenaltyTip : null;
    return res.json({
      success: true,
      sourceAvailable: fifaData.sourceAvailable,
      isEmpty: allMatches.length === 0,
      feedState: fifaData.feedState,
      activeMirror: fifaData.activeMirror,
      statisticsAvailable: fifaData.statisticsAvailable,
      fetchedAt: fifaData.fetchedAt,
      predictionsLocked: !allowPredictions,
      category: "FIFA 24h/24 Matchs Virtuels Rapides 1xBet",
      provider: fifaData.provider,
      totalLeagues: leagues.length,
      totalMatches: allMatches.length,
      dailyPenaltyTip,
      leagues,
      matches: allMatches,
      ...(fifaData.error ? { error: fifaData.error } : {}),
    });
  } catch (err: any) {
    return res.status(503).json({
      success: false,
      sourceAvailable: false,
      isEmpty: true,
      feedState: "EMPTY_FEED_DOWN",
      totalLeagues: 0,
      totalMatches: 0,
      dailyPenaltyTip: null,
      leagues: [],
      matches: [],
      error: err?.message || "Flux 1xBet indisponible.",
    });
  }
});

// Endpoint dédié pour le Conseil du Jour Penalty FIFA (Pronostic verrouillé si non-VIP)
app.get("/api/daily-penalty-tip", requireAuthMiddleware, async (req, res) => {
  try {
    const allowPredictions = canViewPredictions(resolveAuthenticatedUser(req));
    if (!allowPredictions) {
      return res.json({
        success: true,
        predictionsLocked: true,
        tip: null,
      });
    }
    const fifaData = await fetchRealFifaMatches();
    return res.json({
      success: true,
      predictionsLocked: false,
      tip: fifaData.dailyPenaltyTip
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Endpoint direct de téléchargement du fichier APK Android officiel
app.get(["/api/download/apk", "/download/denjxz12-bet.apk"], (req, res) => {
  if (req.headers.accept && req.headers.accept.includes("application/json")) {
    return res.status(200).json({
      success: true,
      installMethod: "pwa",
      installUrl: "/?install=1",
      message: "Installation mobile directe via Google Chrome (Android) ou Safari (iPhone)."
    });
  }
  return res.redirect(302, "/?install=1");
});

// Endpoint pour analyser immédiatement n'importe quelle cote 1X2 saisie par l'utilisateur (Réservé VIP)
app.post("/api/analyze-odds", requireVipMiddleware, (req, res) => {
  const { team1 = "Équipe 1", team2 = "Équipe 2", v1, vx, v2 } = req.body;
  if (!v1 || isNaN(Number(v1))) {
    return res.status(400).json({ error: "Veuillez fournir des cotes valides." });
  }

  const analysis = computeDENJXZ12BetPrediction(
    team1,
    team2,
    Number(v1),
    Number(vx) || 3.30,
    Number(v2) || 3.10
  );

  return res.json({ success: true, mode: '3-way-football', analysis });
});

// Endpoint pour ajouter manuellement un match de football réel (Réservé VIP)
app.post("/api/matches/custom", requireVipMiddleware, (req, res) => {
  const { team1, team2, v1, vx, v2, league = "Match Amical / International", startTime } = req.body;

  if (!team1 || !team2 || !v1) {
    return res.status(400).json({ error: "Données de match incomplètes." });
  }

  const indStats = generateRealisticIndividualOdds(team1, team2, league);
  const numV1 = Number(v1) || indStats.v1;
  const numVx = Number(vx) || indStats.vx;
  const numV2 = Number(v2) || indStats.v2;

  const last5ResultsT1 = generateIndividualRecentForm(team1, indStats.profile1.rating);
  const last5ResultsT2 = generateIndividualRecentForm(team2, indStats.profile2.rating);
  const headToHead = generateHeadToHeadHistory(team1, team2, league);

  const mathAnalysis = computeDENJXZ12BetPrediction(
    team1,
    team2,
    numV1,
    numVx,
    numV2,
    indStats.overTotal,
    undefined,
    undefined,
    {
      league,
      last5ResultsT1,
      last5ResultsT2,
      headToHead,
    }
  );
  const abidjanNow = formatAbidjanDateParts(Date.now() + 15 * 60 * 1000);
  const timeStr = startTime || abidjanNow.timeHHMM;

  const newMatch: MatchData = {
    id: `custom-football-${Date.now()}`,
    league,
    leagueCategory: "Matchs Analysés",
    team1,
    team2,
    startTime: timeStr,
    startDate: abidjanNow.dateISO,
    status: 'UPCOMING',
    sportType: 'football',
    source: 'Analyse Directe Utilisateur DENJXZ12 BET',
    headToHead,
    odds: {
      v1: numV1,
      vx: numVx,
      v2: numV2,
      overTotal: indStats.overTotal
    },
    isVerified: true,
    prediction: {
      badge: mathAnalysis.recommendedBet,
      confidence: mathAnalysis.confidencePercent,
      riskLevel: mathAnalysis.riskLevel,
      explanation: mathAnalysis.mathFormulaExplanation,
      winProbability: mathAnalysis.winProbability,
      probableScores: mathAnalysis.probableScores,
      topExactScore: mathAnalysis.topExactScore,
      overUnder: mathAnalysis.overUnder,
      btts: mathAnalysis.btts,
      corners: mathAnalysis.corners,
      penaltyPrediction: mathAnalysis.penaltyPrediction,
      isAiCertified: mathAnalysis.isAiCertified,
      certificationReason: mathAnalysis.certificationReason
    },
    stats: {
      probT1: mathAnalysis.realFairProb1,
      probDraw: mathAnalysis.realFairProbX,
      probT2: mathAnalysis.realFairProb2,
      over25Prob: mathAnalysis.over25ProbPercent,
      winProbability: mathAnalysis.winProbability,
      probableScores: mathAnalysis.probableScores,
      topExactScore: mathAnalysis.topExactScore,
      overUnder: mathAnalysis.overUnder,
      btts: mathAnalysis.btts,
      corners: mathAnalysis.corners,
      penaltyPrediction: mathAnalysis.penaltyPrediction,
      last5CornersT1: mathAnalysis.corners.last5CornersT1,
      last5CornersT2: mathAnalysis.corners.last5CornersT2,
      headToHead,
      last5ResultsT1,
      last5ResultsT2
    }
  };

  customUserMatches.unshift(newMatch);

  return res.json({ success: true, match: newMatch });
});

// ==========================================
// ROUTES WEB PUSH NOTIFICATIONS (Alertes Matchs Favoris 30 min)
// ==========================================

// Clé publique VAPID pour initialiser le PushManager du navigateur
app.get("/api/push/vapid-public-key", (_req, res) => {
  return res.json({
    success: true,
    publicKey: getVapidPublicKey()
  });
});

// Enregistrement d'une souscription Web Push avec la liste des matchs favoris, fréquence, son & vibration
app.post("/api/push/subscribe", (req, res) => {
  const {
    subscription,
    favoritedMatchIds = [],
    userId,
    frequencyMinutes = 10,
    soundEnabled = true,
    vibrationEnabled = true,
  } = req.body || {};
  if (!subscription || !subscription.endpoint || typeof subscription.endpoint !== "string") {
    return res.status(400).json({ success: false, error: "Souscription invalide" });
  }
  const tokenData = verifySessionToken(extractSessionTokenFromReq(req));
  const resolvedUserId = tokenData?.userId || (typeof userId === "string" ? userId.trim() : undefined);
  const record = registerSubscription(
    subscription,
    Array.isArray(favoritedMatchIds) ? favoritedMatchIds : [],
    resolvedUserId,
    Number(frequencyMinutes) || 10,
    soundEnabled !== false,
    vibrationEnabled !== false
  );
  return res.json({
    success: true,
    id: record.id,
    favoritedCount: record.favoritedMatchIds.length,
    frequencyMinutes: record.frequencyMinutes || 10,
    soundEnabled: record.soundEnabled !== false,
    vibrationEnabled: record.vibrationEnabled !== false,
  });
});

// Mise à jour des préférences son / vibration / fréquence / userId pour une souscription
app.post("/api/push/preferences", (req, res) => {
  const { endpoint, soundEnabled, vibrationEnabled, frequencyMinutes, userId } = req.body || {};
  if (!endpoint || typeof endpoint !== "string") {
    return res.status(400).json({ success: false, error: "Endpoint manquant" });
  }
  const tokenData = verifySessionToken(extractSessionTokenFromReq(req));
  const resolvedUserId = tokenData?.userId || (typeof userId === "string" ? userId.trim() : undefined);
  const updated = updatePushPreferences(endpoint, {
    soundEnabled: typeof soundEnabled === "boolean" ? soundEnabled : undefined,
    vibrationEnabled: typeof vibrationEnabled === "boolean" ? vibrationEnabled : undefined,
    frequencyMinutes: typeof frequencyMinutes === "number" ? frequencyMinutes : undefined,
    userId: resolvedUserId,
  });
  return res.json({ success: true, updated });
});

// Enregistrement optionnel d'un token FCM natif (si l'app est empaquetée en APK Android / Capacitor)
app.post("/api/push/register-fcm-token", (req, res) => {
  const { token, platform, deviceLabel, soundEnabled, vibrationEnabled } = req.body || {};
  if (typeof token !== "string" || token.trim().length < 20) {
    return res.status(400).json({ success: false, error: "Token FCM invalide" });
  }
  const tokenData = verifySessionToken(extractSessionTokenFromReq(req));
  const safePlatform =
    platform === "ios" || platform === "web" || platform === "android" ? platform : "android";
  const record = registerFcmToken({
    token: token.trim(),
    userId: tokenData?.userId,
    platform: safePlatform,
    deviceLabel: typeof deviceLabel === "string" ? deviceLabel.slice(0, 80) : undefined,
    soundEnabled: typeof soundEnabled === "boolean" ? soundEnabled : true,
    vibrationEnabled: typeof vibrationEnabled === "boolean" ? vibrationEnabled : true,
  });
  return res.json({ success: true, registeredAt: record.registeredAt });
});

// Désabonnement aux notifications push
app.post("/api/push/unsubscribe", (req, res) => {
  const { endpoint } = req.body || {};
  if (!endpoint) {
    return res.status(400).json({ success: false, error: "Endpoint manquant" });
  }
  const removed = removeSubscription(endpoint);
  return res.json({ success: true, removed });
});

// Synchronisation de la liste des matchs favoris pour un abonné
app.post("/api/push/sync-favorites", (req, res) => {
  const { endpoint, favoritedMatchIds = [] } = req.body || {};
  if (!endpoint) {
    return res.status(400).json({ success: false, error: "Endpoint manquant" });
  }
  const updated = updateFavoritedMatches(endpoint, favoritedMatchIds);
  return res.json({ success: true, updated, favoritedCount: favoritedMatchIds.length });
});

// Envoi immédiat d'une notification push de test sur l'appareil de l'utilisateur
app.post("/api/push/test", async (req, res) => {
  const { endpoint } = req.body || {};
  if (!endpoint) {
    return res.status(400).json({ success: false, error: "Endpoint manquant" });
  }
  const result = await sendTestNotification(endpoint);
  return res.json(result);
});

// Statut global du service push
app.get("/api/push/status", (_req, res) => {
  return res.json({
    success: true,
    activeSubscriptions: getSubscriptionCount(),
    notificationWindow: "Alerte automatique 30 minutes avant le début de chaque match favori"
  });
});

// ==========================================
// CENTRE D'ADMINISTRATION PUSH FLOTTANTES (TOUS / UTILISATEUR PRÉCIS / MATCHS)
// ==========================================
app.get("/api/admin/push/overview", requireAdminMiddleware, (_req, res) => {
  try {
    const overview = getAdminPushOverview();
    return res.json({ success: true, ...overview });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur lecture statut push." });
  }
});

app.get("/api/admin/push/matches", requireAdminMiddleware, async (_req, res) => {
  try {
    const { matches } = await fetchRealFootballMatches();
    const list = [...customUserMatches, ...matches]
      .filter((m) => m.status !== "FINISHED" && m.team1 && m.team2)
      .slice(0, 60)
      .map((m) => ({
        id: m.id,
        team1: m.team1,
        team2: m.team2,
        league: m.league || "Football Officiel",
        startDate: m.startDate,
        startTime: m.startTime,
        status: m.status,
      }));
    return res.json({ success: true, matches: list });
  } catch (err: any) {
    return res.status(500).json({ success: false, matches: [], error: err?.message || "Erreur chargement matchs." });
  }
});

const ALLOWED_PUSH_CATEGORIES = new Set<PushNotificationCategory>([
  "ANNOUNCEMENT",
  "NEW_MATCH",
  "ANALYSIS_READY",
  "COUPON",
  "KICKOFF",
  "WELCOME_BONUS",
]);

app.post("/api/admin/push/broadcast", requireOwnerMiddleware, requireOwnerStepUpMiddleware, async (req, res) => {
  try {
    const authUser = (req as any).authUser;
    const title = typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 120) : "";
    const body = typeof req.body?.body === "string" ? req.body.body.trim().slice(0, 400) : "";
    if (!title || !body) {
      return res.status(400).json({ success: false, error: "Le titre et le message sont obligatoires." });
    }
    const rawCat = String(req.body?.category || "ANNOUNCEMENT").toUpperCase() as PushNotificationCategory;
    const category: PushNotificationCategory = ALLOWED_PUSH_CATEGORIES.has(rawCat) ? rawCat : "ANNOUNCEMENT";
    const targetUrl = typeof req.body?.targetUrl === "string" ? req.body.targetUrl.trim().slice(0, 200) : "/?tab=home";
    const matchId = typeof req.body?.matchId === "string" ? req.body.matchId.trim().slice(0, 120) : undefined;
    const soundEnabled = req.body?.soundEnabled !== false;
    const vibrationEnabled = req.body?.vibrationEnabled !== false;

    const entry = await sendAdminBroadcastPush({
      title,
      body,
      targetUrl,
      category,
      matchId,
      soundEnabled,
      vibrationEnabled,
      sentBy: authUser?.name || "Propriétaire",
    });

    auditReq(req, {
      action: "PUSH_BROADCAST_SENT",
      severity: "warning",
      actorId: authUser?.id,
      actorRole: authUser?.role,
      summary: `Notification push globale envoyée : ${title.slice(0, 80)}`,
    });

    return res.json({ success: true, entry });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur envoi diffusion push." });
  }
});

app.post("/api/admin/push/send-to-user", requireAdminMiddleware, async (req, res) => {
  try {
    const authUser = (req as any).authUser;
    const userId = typeof req.body?.userId === "string" ? req.body.userId.trim() : "";
    const title = typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 120) : "";
    const body = typeof req.body?.body === "string" ? req.body.body.trim().slice(0, 400) : "";
    if (!userId || !title || !body) {
      return res.status(400).json({ success: false, error: "Utilisateur, titre et message requis." });
    }
    const targetUser = getUserById(userId);
    if (!targetUser) {
      return res.status(404).json({ success: false, error: "Utilisateur introuvable." });
    }

    const rawCat = String(req.body?.category || "ANNOUNCEMENT").toUpperCase() as PushNotificationCategory;
    const category: PushNotificationCategory = ALLOWED_PUSH_CATEGORIES.has(rawCat) ? rawCat : "ANNOUNCEMENT";
    const targetUrl = typeof req.body?.targetUrl === "string" ? req.body.targetUrl.trim().slice(0, 200) : "/?tab=home";
    const matchId = typeof req.body?.matchId === "string" ? req.body.matchId.trim().slice(0, 120) : undefined;
    const soundEnabled = req.body?.soundEnabled !== false;
    const vibrationEnabled = req.body?.vibrationEnabled !== false;

    const entry = await sendAdminUserPush({
      userId: targetUser.id,
      userLabel: targetUser.name || targetUser.email,
      title,
      body,
      targetUrl,
      category,
      matchId,
      soundEnabled,
      vibrationEnabled,
      sentBy: authUser?.email || "Admin",
    });

    return res.json({ success: true, entry });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur envoi notification ciblée." });
  }
});

// ==========================================
// MODULE SEGA FOOTBALL (SOCCER LEAGUE)
// ==========================================

app.get("/api/sega-matches", requireAuthMiddleware, async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
    const feed = await fetchRealSegaFeed(forceRefresh);
    const allowPredictions = canViewPredictions(resolveAuthenticatedUser(req));
    const matches = allowPredictions ? feed.matches : (feed.matches || []).map(redactSegaMatch);
    const history = allowPredictions ? feed.history : (feed.history || []).map(redactSegaHistoryEntry);
    return res.json({
      success: true,
      ...feed,
      predictionsLocked: !allowPredictions,
      matches,
      history,
      disclaimer:
        "Aucune certitude garantie : les probabilités SEGA Football sont des estimations statistiques basées sur les historiques et les cotes réelles.",
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Erreur lors de la récupération des matchs SEGA Football.",
    });
  }
});

app.get("/api/sega-matches/:id/live", requireAuthMiddleware, async (req, res) => {
  try {
    const match = await fetchRealSegaMatchLiveDetail(req.params.id);
    if (!match) {
      return res.status(404).json({
        success: false,
        error: "Match SEGA introuvable ou déjà clôturé.",
      });
    }
    const allowPredictions = canViewPredictions(resolveAuthenticatedUser(req));
    const rawHistory = readSegaHistory();
    return res.json({
      success: true,
      predictionsLocked: !allowPredictions,
      match: allowPredictions ? match : redactSegaMatch(match),
      history: allowPredictions ? rawHistory : rawHistory.map(redactSegaHistoryEntry),
      fetchedAt: new Date().toLocaleTimeString("fr-FR"),
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Erreur lors de la synchronisation en direct du match SEGA.",
    });
  }
});

app.post("/api/sega-matches/manual", requireAuthMiddleware, (req, res) => {
  try {
    const {
      team1,
      team2,
      leagueName,
      status,
      clockLabel,
      periodLabel,
      scoreT1,
      scoreT2,
      ht1,
      ht2,
      v1,
      vx,
      v2,
      totalLine,
      totalOver,
      totalUnder,
      saveToHistory,
    } = req.body || {};

    if (!String(team1 || "").trim() || !String(team2 || "").trim()) {
      return res.status(400).json({
        success: false,
        error: "Les deux équipes sont requises pour analyser un match SEGA.",
      });
    }

    const toOptNum = (val: unknown) => {
      if (val === undefined || val === null || val === "") return undefined;
      const n = Number(val);
      return Number.isFinite(n) ? n : undefined;
    };

    const match = createManualSegaMatch({
      team1: String(team1),
      team2: String(team2),
      leagueName: leagueName ? String(leagueName) : undefined,
      status,
      clockLabel: clockLabel ? String(clockLabel) : undefined,
      periodLabel: periodLabel ? String(periodLabel) : undefined,
      scoreT1: toOptNum(scoreT1),
      scoreT2: toOptNum(scoreT2),
      ht1: toOptNum(ht1),
      ht2: toOptNum(ht2),
      v1: toOptNum(v1),
      vx: toOptNum(vx),
      v2: toOptNum(v2),
      totalLine: toOptNum(totalLine),
      totalOver: toOptNum(totalOver),
      totalUnder: toOptNum(totalUnder),
      saveToHistory: saveToHistory !== false,
    });

    return res.json({
      success: true,
      match,
      history: readSegaHistory(),
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Erreur lors de la création du match SEGA manuel.",
    });
  }
});

app.patch("/api/sega-matches/manual/:id", requireAuthMiddleware, (req, res) => {
  try {
    const { id } = req.params;
    const { status, scoreT1, scoreT2, ht1, ht2, clockLabel, periodLabel } = req.body || {};
    const toOptNum = (val: unknown) => {
      if (val === undefined || val === null || val === "") return undefined;
      const n = Number(val);
      return Number.isFinite(n) ? n : undefined;
    };

    const updated = updateManualSegaMatch(id, {
      status,
      scoreT1: toOptNum(scoreT1),
      scoreT2: toOptNum(scoreT2),
      ht1: toOptNum(ht1),
      ht2: toOptNum(ht2),
      clockLabel: clockLabel !== undefined ? String(clockLabel) : undefined,
      periodLabel: periodLabel !== undefined ? String(periodLabel) : undefined,
    });

    if (!updated) {
      return res.status(404).json({
        success: false,
        error: "Match SEGA manuel introuvable.",
      });
    }

    if (updated.status === "FINISHED") {
      setImmediate(async () => {
        try {
          const [{ matches: footballMatches }, fifaData, segaFeed] = await Promise.all([
            fetchRealFootballMatches(),
            fetchRealFifaMatches(),
            fetchRealSegaFeed(),
          ]);
          await runTelegramAutomationCycle({
            liveMatches: [...customUserMatches, ...footballMatches],
            fifaMatches: fifaData?.allMatches || [],
            segaMatches: segaFeed?.matches || [],
            segaHistory: readSegaHistory(),
            manualTrigger: false,
          });
        } catch {
          // non bloquant
        }
      });
    }

    return res.json({
      success: true,
      match: updated,
      history: readSegaHistory(),
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Erreur lors de la mise à jour du match SEGA.",
    });
  }
});

app.delete("/api/sega-matches/manual/:id", requireAuthMiddleware, (req, res) => {
  try {
    const deleted = deleteManualSegaMatch(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, error: "Match SEGA manuel introuvable." });
    }
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur de suppression." });
  }
});

app.get("/api/sega-history", requireAuthMiddleware, (req, res) => {
  try {
    const allowPredictions = canViewPredictions(resolveAuthenticatedUser(req));
    const rawHistory = readSegaHistory();
    return res.json({
      success: true,
      predictionsLocked: !allowPredictions,
      history: allowPredictions ? rawHistory : rawHistory.map(redactSegaHistoryEntry),
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur lecture historique SEGA." });
  }
});

app.post("/api/sega-history", requireAuthMiddleware, (req, res) => {
  try {
    const { entry } = req.body || {};
    if (!entry || !entry.team1 || !entry.team2) {
      return res.status(400).json({ success: false, error: "Entrée d'historique SEGA invalide." });
    }
    const history = upsertSegaHistoryEntry(entry, { allowDeletedRestore: true });
    return res.json({ success: true, history });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur sauvegarde historique SEGA." });
  }
});

app.delete("/api/sega-history/:id", requireAuthMiddleware, (req, res) => {
  try {
    const deleted = deleteSegaHistoryEntry(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, error: "Entrée d'historique introuvable." });
    }
    return res.json({ success: true, history: readSegaHistory() });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur suppression historique SEGA." });
  }
});

// Lecteur de match en direct 2D (Football Réel ESPN Live Play-by-Play, FIFA Virtuel, SEGA)
app.get("/api/tracker/:matchId", async (req, res) => {
  try {
    const tracker = await buildLiveTrackerData(req.params.matchId, {
      getRealMatches: fetchRealFootballMatches,
      getFifaMatches: fetchRealFifaMatches,
    });
    if (!tracker) {
      return res.status(404).json({
        success: false,
        error: "Télémétrie du match introuvable sur les flux officiels.",
      });
    }
    return res.json({ success: true, tracker });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Erreur lors de la récupération du tracker 2D.",
    });
  }
});

app.get("/api/tracker/:matchId/stream", async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  let closed = false;
  const pushUpdate = async () => {
    if (closed || res.writableEnded || res.destroyed) return;
    try {
      const tracker = await buildLiveTrackerData(req.params.matchId, {
        getRealMatches: fetchRealFootballMatches,
        getFifaMatches: fetchRealFifaMatches,
      });
      if (closed || res.writableEnded || res.destroyed) return;
      if (tracker) {
        res.write(`data: ${JSON.stringify({ success: true, tracker })}\n\n`);
      } else {
        res.write(`data: ${JSON.stringify({ success: false, error: "Match introuvable" })}\n\n`);
      }
    } catch {
      // ignore transient poll error during stream
    }
  };

  await pushUpdate();
  if (closed || res.writableEnded || res.destroyed) return;
  const timer = setInterval(pushUpdate, 4000);

  req.on("close", () => {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    if (!res.writableEnded) {
      res.end();
    }
  });
});

// ==========================================
// JEU SERVEUR SÉCURISÉ : FORTUNE DES POMMES 🍄
// ==========================================
app.get("/api/fortune-pommes/state", requireAuthMiddleware, async (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const state = await getFortuneState(user.id);
    return res.json({ success: true, state });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur serveur Fortune des Pommes." });
  }
});

app.post("/api/fortune-pommes/start", requireAuthMiddleware, async (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const { stake } = req.body || {};
    const result = await startFortuneRound(user.id, stake);
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Impossible de démarrer la partie." });
  }
});

app.post("/api/fortune-pommes/pick", requireAuthMiddleware, async (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const { roundId, level, cellIndex } = req.body || {};
    if (typeof roundId !== "string" || !roundId.trim()) {
      return res.status(400).json({ success: false, error: "Identifiant de partie requis." });
    }
    const result = await pickFortuneCell(user.id, roundId.trim(), level, cellIndex);
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur lors du tirage." });
  }
});

app.post("/api/fortune-pommes/cashout", requireAuthMiddleware, async (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const { roundId } = req.body || {};
    if (typeof roundId !== "string" || !roundId.trim()) {
      return res.status(400).json({ success: false, error: "Identifiant de partie requis." });
    }
    const result = await cashoutFortuneRound(user.id, roundId.trim());
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur lors de l'encaissement." });
  }
});

app.post("/api/fortune-pommes/auto-play", requireAuthMiddleware, async (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const { stake, targetLevel } = req.body || {};
    const result = await autoPlayFortuneRound(user.id, stake, targetLevel);
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur en mode automatique." });
  }
});

app.post("/api/fortune-pommes/settings", requireAuthMiddleware, async (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const { autoTargetLevel, soundEnabled, fastAnimations } = req.body || {};
    const result = await updateFortuneSettings(user.id, {
      autoTargetLevel,
      soundEnabled,
      fastAnimations,
    });
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur sauvegarde paramètres." });
  }
});

app.post("/api/fortune-pommes/refill", requireAuthMiddleware, async (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const result = await refillFortuneDemoBalance(user.id);
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur recharge solde." });
  }
});

// ==========================================
// MODULE PRONOSTICS CRASH (ANALYSE STATISTIQUE)
// ==========================================
app.get("/api/crash/state", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const state = getCrashStateForUser(user.id);
    return res.json({ success: true, state });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur chargement Crash." });
  }
});

app.post("/api/crash/add", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const { input, values, note } = req.body || {};
    const payload = Array.isArray(values) ? values : input;
    const result = addCrashMultipliersForUser(user.id, payload, note);
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur ajout multiplicateur." });
  }
});

app.delete("/api/crash/entry/:id", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const entryId = String(req.params.id || "").trim();
    if (!entryId) return res.status(400).json({ success: false, error: "Identifiant requis." });
    const result = deleteCrashEntryForUser(user.id, entryId);
    if (!result.success) return res.status(404).json(result);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur suppression entrée." });
  }
});

app.post("/api/crash/clear", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const result = clearCrashHistoryForUser(user.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur réinitialisation." });
  }
});

app.post("/api/crash/report", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const result = createCrashReportForUser(user.id);
    if (!result.success) return res.status(400).json(result);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur génération rapport." });
  }
});

app.delete("/api/crash/report/:id", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const reportId = String(req.params.id || "").trim();
    if (!reportId) return res.status(400).json({ success: false, error: "Identifiant requis." });
    const result = deleteCrashReportForUser(user.id, reportId);
    if (!result.success) return res.status(404).json(result);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur suppression rapport." });
  }
});

// ==========================================
// MODULE FORTUNE POMME & SIGNAL STATISTIQUE
// ==========================================
app.get("/api/fortune-pomme/state", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const state = getFortunePommeStateForUser(user.id);
    return res.json({ success: true, state });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur chargement Fortune Pomme." });
  }
});

app.post("/api/fortune-pomme/round", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const result = recordFortunePommeSimulationRound(user.id, req.body || {});
    if (!result.success) return res.status(400).json(result);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur enregistrement simulation." });
  }
});

app.post("/api/fortune-pomme/analyze", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const result = runAndSaveFortunePommeAnalysis(user.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur exécution analyse." });
  }
});

app.post("/api/fortune-pomme/auto", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const enabled = Boolean(req.body?.enabled);
    const result = toggleFortunePommeAutoAnalysis(user.id, enabled);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur mise à jour préférence." });
  }
});

app.delete("/api/fortune-pomme/analysis/:id", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const analysisId = String(req.params.id || "").trim();
    if (!analysisId) return res.status(400).json({ success: false, error: "Identifiant requis." });
    const result = deleteFortunePommeAnalysis(user.id, analysisId);
    if (!result.success) return res.status(404).json(result);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur suppression analyse." });
  }
});

app.post("/api/fortune-pomme/clear", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const result = clearFortunePommeLocalData(user.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur réinitialisation." });
  }
});

// ==========================================
// MODULE AVIATOR MULTI-SOURCE ENGINE (SANS CLÉ API)
// ==========================================
// Sources publiques Crash CC BY 4.0 (Aviator, JetX, Spaceman — aucune clé API ni token requis)
// Statistiques modélisées basées sur le RTP publié (jamais présentées comme des résultats 1xBet réels)
app.get("/api/crash/public-sources", async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === "1";
    const requestedGame = typeof req.query.game === "string" ? req.query.game.trim().toLowerCase() : "";
    if (requestedGame && isCrashPublicSourceId(requestedGame)) {
      const single = await getCrashPublicSourceData(requestedGame, { forceRefresh });
      return res.status(single.data ? 200 : 503).json(single);
    }
    const all = await getAllCrashPublicSourcesData({ forceRefresh });
    return res.status(all.connectedCount > 0 ? 200 : 503).json(all);
  } catch (err: any) {
    return res.status(503).json({
      success: false,
      connectedCount: 0,
      totalSources: 3,
      error: err?.message || "Impossible de récupérer les sources publiques Crash.",
      sources: {},
    });
  }
});

// Source publique agrégée AviatorStats (CC BY 4.0, aucune clé API ni token requis)
// Renvoie uniquement des statistiques modélisées (jamais des résultats réels 1xBet)
app.get("/api/aviator/aviatorstats", async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === "1";
    const payload = await getAviatorStatsPublicData({ forceRefresh });
    const httpCode = payload.data ? 200 : 503;
    return res.status(httpCode).json(payload);
  } catch (err: any) {
    return res.status(503).json({
      success: false,
      status: "UNAVAILABLE",
      isStale: false,
      cached: false,
      sourceUrl: "https://aviatorstats.com/api/v1/game.json",
      lastAttemptAt: new Date().toISOString(),
      lastSuccessfulSyncAt: null,
      nextRefreshAt: null,
      latencyMs: null,
      httpStatus: null,
      error: err?.message || "Impossible de récupérer les statistiques publiques AviatorStats.",
      data: null,
    });
  }
});

app.get("/api/aviator/overview", requireAuthMiddleware, async (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const autoProbe = req.query.probe !== "0";
    const overview = await getAviatorOverviewForUser(user.id, autoProbe);
    return res.json({ success: true, overview });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur chargement Aviator Multi-Source." });
  }
});

app.post("/api/aviator/sync", requireAuthMiddleware, async (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const overview = await syncAllAviatorSourcesForUser(user.id);
    return res.json({ success: true, overview });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur synchronisation des sources." });
  }
});

app.post("/api/aviator/import", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const { tableLabel, format, content } = req.body || {};
    const safeFormat =
      format === "csv" || format === "json" || format === "text" || format === "auto"
        ? format
        : "auto";
    const result = importAuthorizedAviatorDataForUser(user.id, {
      tableLabel: String(tableLabel || ""),
      format: safeFormat,
      content: String(content || ""),
    });
    if (!result.success) return res.status(400).json(result);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur importation historique." });
  }
});

app.delete("/api/aviator/table/:tableId", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const tableId = String(req.params.tableId || "").trim();
    if (!tableId) return res.status(400).json({ success: false, error: "Identifiant de table requis." });
    const result = deleteAuthorizedAviatorTableForUser(user.id, tableId);
    if (!result.success) return res.status(400).json(result);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur suppression de table." });
  }
});

app.get("/api/aviator/analysis", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const tableId = typeof req.query.tableId === "string" ? req.query.tableId.trim() : undefined;
    const result = getAviatorTableAnalysisForUser(user.id, tableId);
    if (!result.success) return res.status(404).json(result);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur analyse IA Aviator." });
  }
});

app.get("/api/aviator/history", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const tableId = typeof req.query.tableId === "string" ? req.query.tableId.trim() : undefined;
    const rawPeriod = String(req.query.period || "all");
    const period = rawPeriod === "7d" || rawPeriod === "30d" || rawPeriod === "90d" ? rawPeriod : "all";
    const rawFilter = String(req.query.filter || "ALL");
    const filter =
      rawFilter === "LOW" || rawFilter === "GTE2" || rawFilter === "GTE5" || rawFilter === "GTE10"
        ? rawFilter
        : "ALL";
    const limit = Number(req.query.limit) || 150;
    const result = getAviatorTableHistoryForUser(user.id, { tableId, period, filter, limit });
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur lecture historique Aviator." });
  }
});

app.get("/api/aviator/compare", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    return res.json(getAviatorComparisonForUser(user.id));
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur comparaison tables." });
  }
});

app.get("/api/aviator/logs", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    return res.json({ success: true, logs: getAviatorSyncLogs() });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur lecture journaux." });
  }
});

// ==========================================
// DENJXGAME — MOTEUR IA D'ANALYSE DES JEUX
// ==========================================
function isUserAdminAccount(user: { id?: string; role?: string; email?: string }): boolean {
  return isOwnerAccount(user);
}

app.get("/api/denjxgame/overview", requireAuthMiddleware, async (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  try {
    const payload = await getDenjxGameOverview(user.id, isUserAdminAccount(user));
    return res.json(payload);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur chargement DENJXGAME." });
  }
});

app.get("/api/denjxgame/modules/:gameId", requireAuthMiddleware, async (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  const gameId = String(req.params.gameId || "").trim().slice(0, 64);
  if (!/^[a-z0-9_-]+$/i.test(gameId)) {
    return res.status(400).json({ success: false, error: "Identifiant de jeu invalide." });
  }
  try {
    const result = await getDenjxGameModuleDetail(gameId, user.id, isUserAdminAccount(user));
    return res.status(result.success ? 200 : 404).json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur lecture du module DENJXGAME." });
  }
});

app.post("/api/denjxgame/modules/:gameId/analyze", requireAuthMiddleware, async (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  const gameId = String(req.params.gameId || "").trim().slice(0, 64);
  if (!/^[a-z0-9_-]+$/i.test(gameId)) {
    return res.status(400).json({ success: false, error: "Identifiant de jeu invalide." });
  }
  try {
    const forceRefresh = Boolean(req.body?.forceRefresh);
    const result = await refreshDenjxGameAnalysis(gameId, user.id, isUserAdminAccount(user), {
      forceRefresh,
    });
    return res.status(result.success ? 200 : 400).json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur actualisation analyse DENJXGAME." });
  }
});

app.post("/api/denjxgame/modules/:gameId/results", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  const gameId = String(req.params.gameId || "").trim().slice(0, 64);
  if (!/^[a-z0-9_-]+$/i.test(gameId)) {
    return res.status(400).json({ success: false, error: "Identifiant de jeu invalide." });
  }
  try {
    const result = addDenjxGameEntries(gameId, user.id, req.body?.values, req.body?.label);
    return res.status(result.success ? 200 : 400).json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur enregistrement résultats." });
  }
});

app.delete("/api/denjxgame/modules/:gameId/results", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Authentification requise." });
  const gameId = String(req.params.gameId || "").trim().slice(0, 64);
  if (!/^[a-z0-9_-]+$/i.test(gameId)) {
    return res.status(400).json({ success: false, error: "Identifiant de jeu invalide." });
  }
  try {
    return res.json(clearDenjxGameUserEntries(gameId, user.id));
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur suppression historique." });
  }
});

// Administration DENJXGAME (strictement protégée par requireAdminMiddleware)
app.get("/api/admin/denjxgame/overview", requireAdminMiddleware, (_req, res) => {
  try {
    return res.json(getDenjxGameAdminOverview());
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur lecture administration DENJXGAME." });
  }
});

app.post("/api/admin/denjxgame/modules", requireAdminMiddleware, (req, res) => {
  try {
    const result = createDenjxGameModuleAdmin(req.body || {});
    return res.status(result.success ? 201 : 400).json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur création module DENJXGAME." });
  }
});

app.patch("/api/admin/denjxgame/modules/:gameId", requireAdminMiddleware, (req, res) => {
  const gameId = String(req.params.gameId || "").trim().slice(0, 64);
  if (!/^[a-z0-9_-]+$/i.test(gameId)) {
    return res.status(400).json({ success: false, error: "Identifiant de jeu invalide." });
  }
  try {
    const result = updateDenjxGameModuleAdmin(gameId, req.body || {});
    return res.status(result.success ? 200 : 404).json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur mise à jour module." });
  }
});

app.delete("/api/admin/denjxgame/modules/:gameId", requireAdminMiddleware, (req, res) => {
  const gameId = String(req.params.gameId || "").trim().slice(0, 64);
  if (!/^[a-z0-9_-]+$/i.test(gameId)) {
    return res.status(400).json({ success: false, error: "Identifiant de jeu invalide." });
  }
  try {
    const result = deleteDenjxGameModuleAdmin(gameId);
    return res.status(result.success ? 200 : 400).json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur suppression module." });
  }
});

app.delete("/api/admin/denjxgame/analyses/:analysisId", requireAdminMiddleware, (req, res) => {
  const analysisId = String(req.params.analysisId || "").trim().slice(0, 80);
  if (!/^[a-z0-9_-]+$/i.test(analysisId)) {
    return res.status(400).json({ success: false, error: "Identifiant d'analyse invalide." });
  }
  try {
    const result = deleteDenjxGameAnalysisAdmin(analysisId);
    return res.status(result.success ? 200 : 404).json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur suppression analyse." });
  }
});

// ==========================================
// SANTÉ SERVEUR, SURVEILLANCE TEMPS RÉEL & ANALYTIQUES VISITEURS
// ==========================================
app.get("/api/health", (_req, res) => {
  const snapshot = getPublicHealthSnapshot();
  return res.json({
    success: true,
    status: "ok",
    monitoringStatus: snapshot.status,
    env: process.env.NODE_ENV || "development",
    uptimeSec: snapshot.uptimeSec,
    memoryMB: snapshot.memoryMB,
    avgLatencyMs: snapshot.avgLatencyMs,
    http502Count: snapshot.http502Count,
    http504Count: snapshot.http504Count,
    timestamp: new Date().toISOString(),
  });
});

app.post("/api/monitoring/client-error", (req, res) => {
  try {
    const ipKey = String(req.ip || req.headers["x-forwarded-for"] || "client");
    const result = recordClientMonitoringEvent(ipKey, req.body || {});
    return res.status(result.accepted ? 202 : 429).json({
      success: result.accepted,
    });
  } catch {
    return res.status(400).json({ success: false });
  }
});

app.get("/api/admin/monitoring", requireAdminMiddleware, (_req, res) => {
  try {
    const report = getAdminMonitoringReport();
    return res.json({ success: true, report });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Impossible de lire le rapport de surveillance.",
    });
  }
});

app.post("/api/analytics/track", (req, res) => {
  try {
    const { visitorId, page } = req.body || {};
    const stats = recordVisitorActivity(req, {
      visitorId,
      page,
      mode: "track",
    });
    return res.json({ success: true, ...stats });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur suivi visiteur." });
  }
});

app.post("/api/analytics/heartbeat", (req, res) => {
  try {
    const { visitorId, page } = req.body || {};
    const stats = recordVisitorActivity(req, {
      visitorId,
      page,
      mode: "heartbeat",
    });
    return res.json({ success: true, ...stats });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur présence visiteur." });
  }
});

app.get("/api/admin/analytics", requireAdminMiddleware, (_req, res) => {
  try {
    const analytics = getAdminVisitorAnalytics();
    return res.json({ success: true, analytics });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur lecture statistiques visiteurs." });
  }
});

// ==========================================
// ABONNEMENTS VIP, PROMO NOËL & RÉACTIVATION PROGRAMMÉE
// ==========================================
app.get("/api/vip-config", (_req, res) => {
  try {
    const payload = buildPublicVipPayload();
    return res.json({ success: true, ...payload });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur lecture configuration VIP." });
  }
});

app.post("/api/vip/subscribe-intent", requireAuthMiddleware, (req, res) => {
  try {
    const payload = buildPublicVipPayload();
    if (!payload.subscriptionsEnabled) {
      return res.status(403).json({
        success: false,
        suspended: true,
        error:
          payload.config.suspensionMessage ||
          "Les paiements et nouvelles souscriptions VIP sont temporairement suspendus.",
        reactivationScheduledAt: payload.config.reactivationScheduledAt,
      });
    }

    const planId = typeof req.body?.planId === "string" ? req.body.planId.trim() : "";
    const selectedPlan = payload.effectivePlans.find((p) => p.id === planId);
    if (!selectedPlan) {
      return res.status(400).json({ success: false, error: "Formule VIP introuvable." });
    }

    return res.json({
      success: true,
      plan: selectedPlan,
      promoApplied: false,
      christmasPromo: {
        enabled: false,
        title: "",
        badgeText: "",
        description: "",
      },
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur vérification offre VIP." });
  }
});

const handleUpdateAdminVipConfig = (req: express.Request, res: express.Response) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const config = updateVipConfig(body);
    const payload = buildPublicVipPayload();
    return res.json({ success: true, config, ...payload });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || "Erreur sauvegarde configuration VIP." });
  }
};

app.put("/api/admin/vip-config", requireAdminMiddleware, handleUpdateAdminVipConfig);
app.post("/api/admin/vip-config", requireAdminMiddleware, handleUpdateAdminVipConfig);

// ==========================================
// BONUS D'INSCRIPTION (1 PRONOSTIC GRATUIT · COTE 1.20 À 1.42)
// ==========================================
app.get("/api/welcome-bonus", requireAuthMiddleware, (req, res) => {
  try {
    const authUser = (req as any).authUser;
    const status = getWelcomeBonusStatus(authUser);
    return res.json({ success: true, ...status });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Erreur bonus de bienvenue." });
  }
});

app.get("/api/welcome-bonus/matches", requireAuthMiddleware, async (_req, res) => {
  try {
    const { matches } = await fetchRealFootballMatches();
    const combinedMatches = [...customUserMatches, ...matches];
    const selectable = listWelcomeBonusSelectableMatches(combinedMatches);
    return res.json({ success: true, matches: selectable });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      matches: [],
      error: err?.message || "Impossible de charger les matchs disponibles.",
    });
  }
});

app.post("/api/welcome-bonus/claim", requireAuthMiddleware, async (req, res) => {
  try {
    const authUser = (req as any).authUser;
    const matchId = typeof req.body?.matchId === "string" ? req.body.matchId.trim() : "";
    const { matches } = await fetchRealFootballMatches();
    const combinedMatches = [...customUserMatches, ...matches];
    const result = await claimWelcomeBonus(authUser, combinedMatches, FOOTBALL_DATA_API_KEY, matchId);
    if (!result.success && !result.eligible) {
      return res.status(403).json(result);
    }
    if (!result.success && result.eligible) {
      return res.status(400).json(result);
    }
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      eligible: false,
      available: false,
      alreadyClaimed: false,
      message: "Aucun pronostic fiable disponible pour le moment",
      error: err?.message || "Erreur récupération bonus de bienvenue.",
    });
  }
});

// ==========================================
// STUDIO GÉNÉRATEUR VIDÉO IA 9:16 (SÉLECTION MANUELLE STRICTE)
// ==========================================
app.get("/api/video-ai/catalog", requireAdminMiddleware, async (_req, res) => {
  try {
    const { matches, sourceAvailable } = await fetchRealFootballMatches();
    const todayStr = new Date().toISOString().split("T")[0];
    const items = [...customUserMatches, ...matches]
      .filter((m) => m.status !== "FINISHED" && (!m.startDate || m.startDate >= todayStr || m.status === "LIVE"))
      .slice(0, 80)
      .map((m) => ({
        id: m.id,
        team1: m.team1,
        team2: m.team2,
        league: m.league || "Compétition Officielle",
        startTime: m.startTime || "20:00",
        startDate: m.startDate || todayStr,
        team1Logo: m.team1Logo,
        team2Logo: m.team2Logo,
        odds: m.odds
          ? {
              v1: m.odds.v1,
              vx: m.odds.vx,
              v2: m.odds.v2,
              overTotal: m.odds.overTotal,
            }
          : undefined,
      }));
    return res.json({
      success: true,
      sourceAvailable,
      matches: items,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Impossible de charger le catalogue des matchs.",
    });
  }
});

app.get("/api/ai/health", requireAdminMiddleware, async (req, res) => {
  const status = getGeminiConfigStatus();
  const shouldVerify = req.query.verify === "1";
  const verification = shouldVerify ? await verifyGeminiApiConnection(true) : null;
  return res.json({
    success: true,
    ...status,
    ...(verification ? { liveVerification: verification } : {}),
  });
});

app.post("/api/video-ai/analyze", requireAdminMiddleware, async (req, res) => {
  try {
    const selectedMatches = req.body?.selectedMatches;
    const analysis = await analyzeSelectedMatchesForVideo(selectedMatches);
    return res.json({ success: true, analysis });
  } catch (err: any) {
    const status = err instanceof VideoAiApiError ? err.statusCode : 500;
    const retryable = err instanceof VideoAiApiError ? err.retryable : status >= 500 || status === 429;
    const code = err instanceof VideoAiApiError ? err.code : "VIDEO_AI_ERROR";
    return res.status(status).json({
      success: false,
      error: err?.message || "Le service d'analyse IA est temporairement indisponible.",
      retryable,
      code,
    });
  }
});

app.post("/api/video-ai/voiceover", requireAdminMiddleware, async (req, res) => {
  try {
    const { scriptText, voiceName } = req.body || {};
    const voiceover = await generateFrenchVoiceoverAudio({ scriptText, voiceName });
    return res.json({ success: true, voiceover });
  } catch (err: any) {
    const status = err instanceof VideoAiApiError ? err.statusCode : 500;
    const retryable = err instanceof VideoAiApiError ? err.retryable : status >= 500 || status === 429;
    const code = err instanceof VideoAiApiError ? err.code : "VIDEO_TTS_ERROR";
    return res.status(status).json({
      success: false,
      error: err?.message || "Le service de synthèse vocale IA est temporairement indisponible.",
      retryable,
      code,
    });
  }
});

app.post("/api/video-ai/export/start", requireAdminMiddleware, async (req, res) => {
  try {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: "Authentification requise." });
    }
    const { audioBase64, includeAmbientBed = true } = req.body || {};
    const job = await createVideoExportJob({
      userId: user.id,
      audioBase64,
      includeAmbientBed: Boolean(includeAmbientBed),
    });
    return res.json({ success: true, job });
  } catch (err: any) {
    return res.status(400).json({
      success: false,
      error: err?.message || "Impossible d'initialiser l'exportation MP4 27s.",
    });
  }
});

app.post("/api/video-ai/export/chunk", requireAdminMiddleware, (req, res) => {
  try {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: "Authentification requise." });
    }
    const { jobId, startIndex, framesBase64 } = req.body || {};
    const progress = appendVideoExportFramesChunk({
      jobId: String(jobId || ""),
      userId: user.id,
      startIndex: Number(startIndex),
      framesBase64,
    });
    return res.json({ success: true, ...progress });
  } catch (err: any) {
    return res.status(400).json({
      success: false,
      error: err?.message || "Erreur lors de la réception des images vidéo.",
    });
  }
});

app.post("/api/video-ai/export/finalize", requireAdminMiddleware, async (req, res) => {
  try {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: "Authentification requise." });
    }
    const { jobId } = req.body || {};
    const exportResult = await finalizeAndVerifyVideoExport({
      jobId: String(jobId || ""),
      userId: user.id,
    });
    return res.json({ success: true, exportResult });
  } catch (err: any) {
    return res.status(400).json({
      success: false,
      error: err?.message || "Échec lors de l'assemblage et vérification du MP4 27s.",
    });
  }
});

app.get("/api/video-ai/export/:exportId/video.mp4", requireAdminMiddleware, (req, res) => {
  try {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: "Authentification requise." });
    }
    const isAdminUser = isOwnerAccount(user);
    const meta = getVerifiedExportFileMeta({
      exportId: String(req.params.exportId || ""),
      userId: user.id,
      isAdmin: isAdminUser,
    });
    res.setHeader("Content-Type", "video/mp4");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Disposition",
      `inline; filename="denjxz12-bet-pronostic-27s-${meta.jobId}.mp4"`
    );
    return res.sendFile(meta.mp4Path);
  } catch (err: any) {
    return res.status(404).json({
      success: false,
      error: err?.message || "Vidéo MP4 introuvable.",
    });
  }
});

app.post("/api/video-ai/publish-telegram", requireAdminMiddleware, async (req, res) => {
  try {
    const user = resolveAuthenticatedUser(req);
    const { confirmedByUser, exportId, videoBase64, mimeType, caption } = req.body || {};
    if (confirmedByUser !== true) {
      return res.status(400).json({
        success: false,
        error: "Publication bloquée : confirmation explicite de l'utilisateur requise.",
      });
    }

    let videoBuffer: Buffer | null = null;
    let resolvedMime = typeof mimeType === "string" ? mimeType : "video/mp4";

    if (typeof exportId === "string" && exportId.trim() && user) {
      const meta = getVerifiedExportFileMeta({
        exportId: exportId.trim(),
        userId: user.id,
        isAdmin: true,
      });
      videoBuffer = fs.readFileSync(meta.mp4Path);
      resolvedMime = "video/mp4";
    } else if (typeof videoBase64 === "string" && videoBase64.length >= 100) {
      const cleanB64 = videoBase64.replace(/^data:[^;]+;base64,/, "");
      videoBuffer = Buffer.from(cleanB64, "base64");
    }

    if (!videoBuffer || videoBuffer.length < 1000) {
      return res.status(400).json({
        success: false,
        error: "Fichier vidéo MP4 final manquant ou invalide.",
      });
    }

    const result = await publishVideoToTelegramManual({
      confirmedByUser: true,
      videoBuffer,
      mimeType: resolvedMime,
      caption: typeof caption === "string" ? caption : "🎬 Pronostic Vidéo IA · DENJXZ12 BET",
    });
    return res.status(result.ok ? 200 : 400).json({
      success: result.ok,
      ...result,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Erreur lors de l'envoi manuel sur Telegram.",
    });
  }
});

// ============================================================
// MODULE 1 : API PROFIL PRONOSTIQUEUR (11xSCORE)
// ============================================================

app.get("/api/tipsters/directory", requireAuthMiddleware, async (req, res) => {
  try {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: "Authentification requise." });
    }
    const { matches } = await fetchRealFootballMatches();
    const tipsters = getTipsterDirectory(user.id, matches);
    return res.json({ success: true, tipsters });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Impossible de charger l'annuaire des pronostiqueurs.",
    });
  }
});

app.get("/api/tipsters/profile/:userId", requireAuthMiddleware, async (req, res) => {
  try {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: "Authentification requise." });
    }
    const { matches } = await fetchRealFootballMatches();
    const data = getTipsterProfilePayload(String(req.params.userId || "me"), user.id, matches);
    return res.json({ success: true, ...data });
  } catch (err: any) {
    return res.status(404).json({
      success: false,
      error: err?.message || "Profil pronostiqueur introuvable.",
    });
  }
});

app.post("/api/tipsters/:targetUserId/follow", requireAuthMiddleware, (req, res) => {
  try {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: "Authentification requise." });
    }
    const result = toggleFollowTipster(user.id, String(req.params.targetUserId || ""));
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(400).json({
      success: false,
      error: err?.message || "Action Suivre / Ne plus suivre impossible.",
    });
  }
});

app.post("/api/tipsters/predictions", requireAuthMiddleware, async (req, res) => {
  try {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: "Authentification requise." });
    }
    const { matchId, marketLabel, note } = req.body || {};
    const { matches } = await fetchRealFootballMatches();
    const prediction = publishTipsterPrediction(
      user.id,
      { matchId, marketLabel, note },
      matches
    );
    return res.json({ success: true, prediction });
  } catch (err: any) {
    return res.status(400).json({
      success: false,
      error: err?.message || "Impossible de publier ce pronostic.",
    });
  }
});

app.post("/api/tipsters/challenges/:challengeId/claim", requireAuthMiddleware, async (req, res) => {
  try {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: "Authentification requise." });
    }
    const { matches } = await fetchRealFootballMatches();
    const challenge = claimTipsterChallenge(
      user.id,
      String(req.params.challengeId || ""),
      matches
    );
    return res.json({ success: true, challenge });
  } catch (err: any) {
    return res.status(400).json({
      success: false,
      error: err?.message || "Impossible de valider ce défi.",
    });
  }
});

// ============================================================
// MODULE 2 : API ANALYSE IA DES MATCHS (AIPREDICT)
// ============================================================

app.get("/api/match-ai/list", requireAuthMiddleware, async (req, res) => {
  try {
    const { matches, sourceAvailable, error } = await fetchRealFootballMatches();
    if (!sourceAvailable) {
      return res.status(503).json({
        success: false,
        sourceAvailable: false,
        matches: [],
        error: error || "Flux officiel des matchs temporairement indisponible.",
      });
    }
    const mergedMatches = deduplicateMatchList([...matches, ...getCachedExtendedChampionshipMatches()]);
    const todayStr = formatAbidjanDateParts(new Date()).dateISO;
    const eligible = mergedMatches.filter((m) => m.status === 'LIVE' || !m.startDate || m.startDate >= todayStr);
    const selection = selectPriorityMatches(eligible, {
      maxMatches: MAX_SELECTED_MATCHES,
      todayDate: todayStr,
      prioritizeTodayPool: true,
    });
    // Enregistrer automatiquement les matchs sélectionnés pour l'IA dans l'historique quotidien
    try {
      recordAnalyzedMatchesBatch(selection.selected, { aiAnalyzed: true });
    } catch {
      // non-blocking
    }
    const allowPredictions = canViewPredictions(resolveAuthenticatedUser(req));
    const summaries = buildMatchAiCardSummaries(selection.selected);
    return res.json({
      success: true,
      sourceAvailable: true,
      predictionsLocked: !allowPredictions,
      matches: allowPredictions ? summaries : summaries.map(redactMatchAiSummary),
      selectionMeta: selection.meta,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Erreur lors du chargement des matchs à analyser.",
    });
  }
});

app.post("/api/match-ai/analyze/:matchId", requireAuthMiddleware, async (req, res) => {
  try {
    const matchId = decodeURIComponent(String(req.params.matchId || "")).trim();
    const forceRefresh = Boolean(req.body?.forceRefresh);
    const allowPredictions = canViewPredictions(resolveAuthenticatedUser(req));

    // 1. Retour immédiat (<2ms) si déjà en cache et pas de rafraîchissement forcé
    if (!forceRefresh) {
      const fastCached = getCachedMatchAiAnalysis(matchId);
      if (fastCached) {
        return res.json({
          success: true,
          predictionsLocked: !allowPredictions,
          analysis: allowPredictions ? fastCached : redactMatchAiDetail(fastCached),
        });
      }
    }

    // 2. Chercher d'abord dans les matchs déjà en RAM avant de relancer des requêtes externes
    const inMemoryMatches = deduplicateMatchList([
      ...customUserMatches,
      ...cachedFootballMatches,
      ...getCachedExtendedChampionshipMatches(),
    ]);
    let targetMatch = inMemoryMatches.find((m) => m.id === matchId);

    if (!targetMatch) {
      const { matches, sourceAvailable } = await fetchRealFootballMatches();
      if (!sourceAvailable) {
        return res.status(503).json({
          success: false,
          error: "Flux sportif officiel indisponible pour analyser ce match.",
        });
      }
      let allAvailable = deduplicateMatchList([...matches, ...getCachedExtendedChampionshipMatches()]);
      targetMatch = allAvailable.find((m) => m.id === matchId);
      if (!targetMatch) {
        allAvailable = await fetchExtendedWorldChampionshipMatches(matches, false);
        targetMatch = allAvailable.find((m) => m.id === matchId);
      }
    }

    if (!targetMatch || isExcludedSpecialFixture(targetMatch)) {
      return res.status(404).json({
        success: false,
        error: "Rencontre introuvable ou non prise en charge (les paris Équipe vs joueur sont désactivés).",
      });
    }

    const analysis = await analyzeMatchWithAi(
      targetMatch,
      FOOTBALL_DATA_API_KEY,
      forceRefresh
    );
    // Enregistrer systématiquement tout match analysé par l'IA dans l'historique quotidien
    try {
      recordDetailedAiAnalysisInDailyHistory(targetMatch, analysis);
    } catch {
      // non-blocking
    }
    return res.json({
      success: true,
      predictionsLocked: !allowPredictions,
      analysis: allowPredictions ? analysis : redactMatchAiDetail(analysis),
    });
  } catch (err: any) {
    const status = err instanceof MatchAiApiError ? err.statusCode : 500;
    const retryable = err instanceof MatchAiApiError ? err.retryable : status >= 500 || status === 429;
    const code = err instanceof MatchAiApiError ? err.code : "MATCH_AI_ERROR";
    return res.status(status).json({
      success: false,
      error: err?.message || "L'analyse IA est momentanément indisponible pour ce match.",
      retryable,
      code,
    });
  }
});

// ============================================================
// MODULE CHAMPIONNATS MONDIAUX & FAVORIS UTILISATEUR
// ============================================================

app.get("/api/football-source/diagnostics", requireAdminMiddleware, (_req, res) => {
  return res.json({
    success: true,
    oneXBet: getOneXBetFootballDiagnostics(),
    apiFootball: getApiFootballDiagnostics(),
    footballData: {
      ok: lastFdSourceOk,
      error: lastFdError || null,
    },
    espn: {
      ok: lastEspnSourceOk,
      error: lastEspnError || null,
    },
  });
});

app.get("/api/championships/overview", requireAuthMiddleware, async (req, res) => {
  try {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: "Authentification requise." });
    }
    const forceRefresh = req.query.refresh === "1";
    const { matches, sourceAvailable, error } = await fetchRealFootballMatches();
    if (!sourceAvailable) {
      return res.status(503).json({
        success: false,
        sourceAvailable: false,
        error: error || "Sources sportives officielles indisponibles.",
      });
    }
    const allMatches = await fetchExtendedWorldChampionshipMatches(matches, forceRefresh);
    const favoriteLeagues = getUserFavoriteLeagues(user.id);
    const rawOverview = buildWorldChampionshipsOverview(allMatches, favoriteLeagues);
    const allowPredictions = canViewPredictions(user);
    const overview = allowPredictions ? rawOverview : redactWorldOverview(rawOverview);
    return res.json({
      success: true,
      sourceAvailable: true,
      predictionsLocked: !allowPredictions,
      overview,
      ...overview,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Impossible de charger les championnats mondiaux.",
    });
  }
});

app.get("/api/championships/:competitionId", requireAuthMiddleware, async (req, res) => {
  try {
    const competitionId = decodeURIComponent(String(req.params.competitionId || "")).trim();
    const { matches, sourceAvailable } = await fetchRealFootballMatches();
    if (!sourceAvailable) {
      return res.status(503).json({
        success: false,
        error: "Flux sportif officiel indisponible.",
      });
    }
    const allMatches = await fetchExtendedWorldChampionshipMatches(matches, false);
    const rawDetail = await getWorldCompetitionDetail(competitionId, allMatches, FOOTBALL_DATA_API_KEY);
    if (!rawDetail) {
      return res.status(404).json({
        success: false,
        error: "Compétition introuvable dans le catalogue officiel.",
      });
    }
    const allowPredictions = canViewPredictions(resolveAuthenticatedUser(req));
    const detail = allowPredictions ? rawDetail : redactWorldCompetitionDetail(rawDetail);
    return res.json({ success: true, predictionsLocked: !allowPredictions, detail });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Erreur lors du chargement de la compétition.",
    });
  }
});

app.get("/api/user/favorite-leagues", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) {
    return res.status(401).json({ success: false, error: "Authentification requise." });
  }
  return res.json({
    success: true,
    favoriteLeagues: getUserFavoriteLeagues(user.id),
  });
});

app.post("/api/user/favorite-leagues", requireAuthMiddleware, (req, res) => {
  try {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: "Authentification requise." });
    }
    const { toggleCompetitionId, favoriteLeagues } = req.body || {};
    const updated = updateUserFavoriteLeagues(user.id, {
      toggleCompetitionId: typeof toggleCompetitionId === "string" ? toggleCompetitionId : undefined,
      favoriteLeagues: Array.isArray(favoriteLeagues) ? favoriteLeagues : undefined,
    });
    return res.json({
      success: true,
      favoriteLeagues: updated,
    });
  } catch (err: any) {
    return res.status(400).json({
      success: false,
      error: err?.message || "Impossible de mettre à jour les championnats favoris.",
    });
  }
});

// ============================================================
// MESSAGERIE RÉELLE UTILISATEUR <-> ADMINISTRATEUR
// ============================================================

app.get("/api/messages/my", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) {
    return res.status(401).json({ success: false, error: "Authentification requise." });
  }
  const peekOnly = req.query.peek === "1";
  const thread = getUserOwnThread(
    {
      id: user.id,
      name: user.name || "Utilisateur",
      email: user.email || "",
      avatarUrl: user.avatarUrl,
    },
    !peekOnly
  );
  return res.json({
    success: true,
    thread,
    unreadCount: thread.unreadByUser || 0,
  });
});

app.post("/api/messages/send", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) {
    return res.status(401).json({ success: false, error: "Authentification requise." });
  }
  const validation = sanitizeMessageText(req.body?.text);
  if (!validation.ok) {
    return res.status(400).json({ success: false, error: validation.error });
  }
  const result = sendUserMessage(
    {
      id: user.id,
      name: user.name || "Utilisateur",
      email: user.email || "",
      avatarUrl: user.avatarUrl,
    },
    validation.text
  );
  return res.status(201).json({
    success: true,
    thread: result.thread,
    message: result.message,
  });
});

app.get("/api/admin/messages", requireOwnerMiddleware, (req, res) => {
  const owner = (req as any).authUser;
  const result = listAllThreadsForAdmin();
  auditReq(req, {
    action: "CONVERSATION_LIST_VIEWED",
    severity: "info",
    actorId: owner.id,
    actorRole: owner.role,
    targetType: "chat_threads",
    summary: `Consultation de la liste des conversations privées (${result.threads.length} fil(s))`,
  });
  return res.json({
    success: true,
    threads: result.threads,
    totalUnread: result.totalUnread,
  });
});

app.post("/api/admin/messages/:userId/read", requireOwnerMiddleware, (req, res) => {
  const owner = (req as any).authUser;
  const targetUserId = decodeURIComponent(String(req.params.userId || "")).trim();
  if (!targetUserId) {
    return res.status(400).json({ success: false, error: "Utilisateur invalide." });
  }
  const thread = markThreadReadByAdmin(targetUserId);
  if (!thread) {
    return res.status(404).json({ success: false, error: "Conversation introuvable." });
  }
  auditReq(req, {
    action: "CONVERSATION_VIEWED",
    severity: "info",
    actorId: owner.id,
    actorRole: owner.role,
    targetType: "chat_thread",
    targetId: targetUserId,
    summary: `Conversation privée ouverte/marquée lue (${targetUserId})`,
  });
  return res.json({ success: true, thread });
});

app.post("/api/admin/messages/:userId/reply", requireOwnerMiddleware, (req, res) => {
  const admin = (req as any).authUser;
  if (!admin) {
    return res.status(401).json({ success: false, error: "Authentification propriétaire requise." });
  }
  const targetUserId = decodeURIComponent(String(req.params.userId || "")).trim();
  if (!targetUserId) {
    return res.status(400).json({ success: false, error: "Utilisateur destinataire invalide." });
  }
  const validation = sanitizeMessageText(req.body?.text);
  if (!validation.ok) {
    return res.status(400).json({ success: false, error: validation.error });
  }
  const result = sendAdminReply(
    {
      id: admin.id,
      name: admin.name || "Propriétaire DENJXZ12 BET",
      email: admin.email || "",
      avatarUrl: admin.avatarUrl,
    },
    targetUserId,
    validation.text
  );
  if (!result) {
    return res.status(404).json({ success: false, error: "Conversation utilisateur introuvable." });
  }
  auditReq(req, {
    action: "CONVERSATION_REPLIED",
    severity: "info",
    actorId: admin.id,
    actorRole: admin.role,
    targetType: "chat_thread",
    targetId: targetUserId,
    summary: `Réponse privée envoyée au membre ${targetUserId}`,
  });
  return res.status(201).json({
    success: true,
    thread: result.thread,
    message: result.message,
  });
});

app.delete("/api/admin/messages/:userId", requireOwnerMiddleware, requireOwnerStepUpMiddleware, (req, res) => {
  const owner = (req as any).authUser;
  const targetUserId = decodeURIComponent(String(req.params.userId || "")).trim();
  if (!targetUserId) {
    return res.status(400).json({ success: false, error: "Utilisateur invalide." });
  }
  const deleted = deleteThreadByAdmin(targetUserId);
  if (!deleted) {
    return res.status(404).json({ success: false, error: "Conversation introuvable." });
  }
  auditReq(req, {
    action: "CONVERSATION_DELETED",
    severity: "warning",
    actorId: owner.id,
    actorRole: owner.role,
    targetType: "chat_thread",
    targetId: targetUserId,
    summary: `Suppression du fil privé de ${targetUserId}`,
  });
  return res.json({ success: true });
});

// ============================================
// MISE À JOUR DE L'APPLICATION (Vérification réelle & Publication Admin)
// ============================================

app.get("/api/app-update/check", (req, res) => {
  try {
    const rawClientVersion = typeof req.query.clientVersion === "string" ? req.query.clientVersion : "";
    const rawClientBuildId = typeof req.query.clientBuildId === "string" ? req.query.clientBuildId : "";
    const info = getPublicAppUpdateInfo(rawClientVersion);
    const liveBuild = getLiveWebBuildInfo();
    const webUpdateAvailable = Boolean(
      rawClientBuildId && rawClientBuildId.trim() && rawClientBuildId.trim() !== liveBuild.buildId
    );
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
    return res.json({
      success: true,
      ...info,
      webBuildId: liveBuild.buildId,
      liveVersion: liveBuild.version,
      webUpdateAvailable,
      webAssetsCount: liveBuild.assets.length,
    });
  } catch {
    return res.status(500).json({
      success: false,
      error: "Une erreur est survenue, veuillez réessayer.",
    });
  }
});

app.get("/api/admin/app-update/status", requireAdminMiddleware, (_req, res) => {
  try {
    const state = loadAppVersionState();
    return res.json({
      success: true,
      currentVersion: state.currentVersion,
      nextSuggestedVersion: getNextSuggestedVersion(),
      latestRelease: state.latestRelease,
      history: state.history,
    });
  } catch {
    return res.status(500).json({
      success: false,
      error: "Une erreur est survenue, veuillez réessayer.",
    });
  }
});

app.post("/api/admin/app-update/verify-apk", requireAdminMiddleware, async (req, res) => {
  try {
    const apkUrl = typeof req.body?.apkUrl === "string" ? req.body.apkUrl.trim() : "";
    const verification = await verifyRemoteApkReachability(apkUrl);
    if (!verification.ok) {
      return res.status(400).json({
        success: false,
        ...verification,
      });
    }
    return res.json({
      success: true,
      ...verification,
    });
  } catch {
    return res.status(500).json({
      success: false,
      error: "Une erreur est survenue, veuillez réessayer.",
    });
  }
});

app.post("/api/admin/app-update/publish", requireOwnerMiddleware, requireOwnerStepUpMiddleware, async (req, res) => {
  try {
    const adminUser = (req as any).authUser;
    auditReq(req, {
      action: "APP_UPDATE_PUBLISHED",
      severity: "warning",
      actorId: adminUser?.id,
      actorRole: adminUser?.role,
      summary: `Publication d'une nouvelle version (${String(req.body?.version || "")})`,
    });
    const body = req.body || {};
    const version = typeof body.version === "string" ? body.version : "";
    const apkUrl = typeof body.apkUrl === "string" ? body.apkUrl : "";
    const releaseNotes = typeof body.releaseNotes === "string" ? body.releaseNotes : "";
    const highlights = Array.isArray(body.highlights) ? body.highlights : undefined;
    const isMandatory = Boolean(body.isMandatory);
    const notifyUsers = body.notifyUsers !== false;

    const result = await publishAppUpdate({
      version,
      apkUrl,
      releaseNotes,
      highlights,
      isMandatory,
    });

    if (!result.ok || !result.release || !result.state) {
      return res.status(400).json({
        success: false,
        error: result.error || "Impossible de publier cette version.",
      });
    }

    let pushSummary: { sent: number } | null = null;
    if (notifyUsers) {
      try {
        const firstLine = result.release.highlights[0] || "Nouveautés et améliorations disponibles.";
        const entry = await sendAdminBroadcastPush({
          title: `Mise à jour DENJXZ12 BET ${result.release.version}`,
          body: `${firstLine} Appuyez pour voir les nouveautés et installer la nouvelle version.`,
          targetUrl: "/?tab=updates",
          category: "ANNOUNCEMENT",
          soundEnabled: true,
          vibrationEnabled: true,
          sentBy: adminUser?.name || "Administrateur",
          actionLabel: "Mettre à jour",
        });
        const totalSent = (entry.webPushSent || 0) + (entry.fcmSent || 0);
        updateReleaseNotifiedCount(result.release.version, totalSent);
        pushSummary = { sent: totalSent };
      } catch {
        pushSummary = { sent: 0 };
      }

      // Messagerie interne centralisée (séparée du Web Push)
      try {
        const notesLines = Array.isArray(result.release.highlights) && result.release.highlights.length > 0
          ? result.release.highlights.map((h) => `• ${h}`).join("\n")
          : result.release.releaseNotes || "Nouveautés et améliorations disponibles.";
        createInboxMessage({
          category: "update",
          subject: `Nouvelle mise à jour DENJXZ12 BET ${result.release.version}`,
          body: `Une nouvelle version officielle de DENJXZ12 BET (${result.release.version}) est disponible.\n\n${notesLines}`,
          senderId: adminUser?.id || "system",
          senderName: "DENJXZ12 BET Officiel",
          senderRole: "system",
          targetType: "all",
          allowReply: false,
          isImportant: Boolean(result.release.isMandatory),
          actionPath: "/?tab=updates",
          actionLabel: "Voir la mise à jour",
        });
      } catch {
        // Non-blocking: do not fail update publish if inbox write fails
      }
    }

    return res.json({
      success: true,
      release: result.release,
      currentVersion: result.state.currentVersion,
      nextSuggestedVersion: getNextSuggestedVersion(),
      history: result.state.history,
      notification: pushSummary,
    });
  } catch {
    return res.status(500).json({
      success: false,
      error: "Une erreur est survenue, veuillez réessayer.",
    });
  }
});

app.post("/api/admin/app-update/notify", requireAdminMiddleware, async (req, res) => {
  try {
    const adminUser = resolveAuthenticatedUser(req);
    const state = loadAppVersionState();
    const latest = state.latestRelease;
    if (!latest || !latest.apkUrl) {
      return res.status(400).json({
        success: false,
        error: "Aucune mise à jour avec fichier APK valide n'est publiée.",
      });
    }
    const firstLine = latest.highlights?.[0] || "Nouvelle version disponible.";
    const entry = await sendAdminBroadcastPush({
      title: `Mise à jour DENJXZ12 BET ${latest.version}`,
      body: `${firstLine} Ouvrez l'application pour télécharger la mise à jour.`,
      targetUrl: "/?tab=updates",
      category: "ANNOUNCEMENT",
      soundEnabled: true,
      vibrationEnabled: true,
      sentBy: adminUser?.name || "Administrateur",
      actionLabel: "Mettre à jour",
    });
    const totalSent = (entry.webPushSent || 0) + (entry.fcmSent || 0);
    updateReleaseNotifiedCount(latest.version, totalSent);
    return res.json({
      success: true,
      sent: totalSent,
    });
  } catch {
    return res.status(500).json({
      success: false,
      error: "Une erreur est survenue, veuillez réessayer.",
    });
  }
});

// ============================================================
// MODULE ASSISTANCE IA (SERVICE CLIENT OFFICIEL 24H/24)
// ============================================================

app.get("/api/ai-support/conversations", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Connexion requise." });
  const conversations = listUserConversations(user.id);
  const unreadTotal = conversations.filter((c) => c.unreadByUser).length;
  return res.json({ success: true, conversations, unreadTotal });
});

app.post("/api/ai-support/conversations", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Connexion requise." });
  const title = typeof req.body?.title === "string" ? req.body.title : undefined;
  const conversation = createUserConversation(user, title);
  return res.json({ success: true, conversation });
});

app.get("/api/ai-support/conversations/:id", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Connexion requise." });
  const convId = String(req.params.id || "").trim();
  const conversation = getUserConversation(user.id, convId);
  if (!conversation) {
    return res.status(404).json({ success: false, error: "Conversation introuvable." });
  }
  return res.json({ success: true, conversation });
});

app.delete("/api/ai-support/conversations/:id", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Connexion requise." });
  const convId = String(req.params.id || "").trim();
  const deleted = deleteUserConversation(user.id, convId);
  if (!deleted) {
    return res.status(404).json({ success: false, error: "Conversation introuvable." });
  }
  return res.json({ success: true });
});

app.post("/api/ai-support/conversations/:id/message", requireAuthMiddleware, async (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Connexion requise." });
  const convId = String(req.params.id || "").trim();
  const messageText = typeof req.body?.message === "string" ? req.body.message : "";
  if (!messageText.trim()) {
    return res.status(400).json({ success: false, error: "Veuillez saisir votre question." });
  }

  try {
    const result = await sendAiSupportMessage(user, convId, messageText);
    return res.json({
      success: true,
      conversation: result.conversation,
      userMessage: result.userMessage,
      aiMessage: result.aiMessage,
    });
  } catch (err: any) {
    const code = Number(err?.statusCode) || 500;
    const safeStatus = code >= 400 && code < 600 ? code : 500;
    return res.status(safeStatus).json({
      success: false,
      error:
        err?.message ||
        "L'assistant IA est temporairement indisponible. Réessayez ou contactez l'administrateur.",
    });
  }
});

// Administration des conversations Assistance IA (PROPRIÉTAIRE UNIQUE)
app.get("/api/admin/ai-support/conversations", requireOwnerMiddleware, (req, res) => {
  const owner = (req as any).authUser;
  const conversations = listAllConversationsForAdmin();
  const unreadTotal = conversations.filter((c) => c.unreadByAdmin).length;
  auditReq(req, {
    action: "CONVERSATION_LIST_VIEWED",
    severity: "info",
    actorId: owner.id,
    actorRole: owner.role,
    targetType: "ai_support_list",
    summary: `Consultation des conversations Assistance IA (${conversations.length})`,
  });
  return res.json({ success: true, conversations, unreadTotal });
});

app.get("/api/admin/ai-support/conversations/:id", requireOwnerMiddleware, (req, res) => {
  const owner = (req as any).authUser;
  const convId = String(req.params.id || "").trim();
  const conversation = getConversationForAdmin(convId);
  if (!conversation) {
    return res.status(404).json({ success: false, error: "Conversation introuvable." });
  }
  auditReq(req, {
    action: "CONVERSATION_VIEWED",
    severity: "info",
    actorId: owner.id,
    actorRole: owner.role,
    targetType: "ai_support",
    targetId: convId,
    summary: `Conversation Assistance IA consultée (${convId})`,
  });
  return res.json({ success: true, conversation });
});

app.post("/api/admin/ai-support/conversations/:id/reply", requireOwnerMiddleware, (req, res) => {
  const adminUser = (req as any).authUser;
  const convId = String(req.params.id || "").trim();
  const replyText = typeof req.body?.message === "string" ? req.body.message : "";
  if (!replyText.trim()) {
    return res.status(400).json({ success: false, error: "Veuillez saisir votre réponse." });
  }
  const conversation = appendAdminReply(
    convId,
    adminUser?.name || "Propriétaire DENJXZ12 BET",
    replyText
  );
  if (!conversation) {
    return res.status(404).json({ success: false, error: "Conversation introuvable." });
  }

  auditReq(req, {
    action: "CONVERSATION_REPLIED",
    severity: "info",
    actorId: adminUser.id,
    actorRole: adminUser.role,
    targetType: "ai_support",
    targetId: convId,
    summary: `Réponse propriétaire ajoutée dans la conversation Assistance IA ${convId}`,
  });

  // Miroir dans la messagerie interne de l'utilisateur (séparé du Web Push)
  try {
    createInboxMessage({
      category: "support",
      subject: `Réponse du support : ${conversation.title || "Assistance client"}`,
      body: replyText,
      senderId: adminUser?.id || OWNER_ACCOUNT_ID,
      senderName: adminUser?.name || "Assistance DENJXZ12 BET",
      senderRole: "admin",
      targetType: "direct",
      recipientId: conversation.userId,
      recipientName: conversation.userName || null,
      recipientEmail: conversation.userEmail || null,
      allowReply: true,
      isImportant: false,
      actionPath: "/?tab=ai_support",
      actionLabel: "Ouvrir Assistance IA",
    });
  } catch {
    // Non-blocking
  }

  return res.json({ success: true, conversation });
});

app.delete("/api/admin/ai-support/conversations/:id", requireOwnerMiddleware, requireOwnerStepUpMiddleware, (req, res) => {
  const owner = (req as any).authUser;
  const convId = String(req.params.id || "").trim();
  const deleted = deleteConversationForAdmin(convId);
  if (!deleted) {
    return res.status(404).json({ success: false, error: "Conversation introuvable." });
  }
  auditReq(req, {
    action: "CONVERSATION_DELETED",
    severity: "warning",
    actorId: owner.id,
    actorRole: owner.role,
    targetType: "ai_support",
    targetId: convId,
    summary: `Suppression de la conversation Assistance IA ${convId}`,
  });
  return res.json({ success: true });
});

// ============================================================
// MODULE AVIS ET COMMENTAIRES UTILISATEURS
// ============================================================

app.get("/api/reviews", (req, res) => {
  const user = resolveAuthenticatedUser(req);
  const payload = getPublicReviewsPayload(user?.id || null);
  return res.json({ success: true, ...payload });
});

app.post("/api/reviews", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Connexion requise." });
  const result = upsertUserReview(user, req.body?.rating, req.body?.comment);
  if (result.ok === false) {
    return res.status(400).json({ success: false, error: (result as { ok: false; error: string }).error });
  }
  return res.json({ success: true, updated: result.updated, ...result.payload });
});

app.put("/api/reviews/me", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Connexion requise." });
  const result = upsertUserReview(user, req.body?.rating, req.body?.comment);
  if (result.ok === false) {
    return res.status(400).json({ success: false, error: (result as { ok: false; error: string }).error });
  }
  return res.json({ success: true, updated: result.updated, ...result.payload });
});

app.get("/api/admin/reviews", requireAdminMiddleware, (_req, res) => {
  const payload = getAdminReviewsPayload();
  return res.json({ success: true, ...payload });
});

app.delete("/api/admin/reviews/:reviewId", requireAdminMiddleware, (req, res) => {
  const reviewId = String(req.params.reviewId || "").trim();
  const result = deleteReviewByAdmin(reviewId);
  if (!result.deleted) {
    return res.status(404).json({ success: false, error: "Avis introuvable." });
  }
  return res.json({ success: true, ...result.payload });
});

// ============================================================
// MODULE MESSAGERIE INTERNE CENTRALISÉE (ENVELOPPE BLEUE)
// ============================================================

const VALID_INBOX_FILTERS = new Set<InboxFilterCategory>([
  "all",
  "admin",
  "support",
  "announcements",
]);

const VALID_INBOX_CATEGORIES = new Set<InboxCategory>([
  "admin",
  "support",
  "announcement",
  "update",
  "account",
]);

app.get("/api/inbox", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Connexion requise." });
  const rawCategory = String(req.query.category || "all").toLowerCase() as InboxFilterCategory;
  const filter: InboxFilterCategory = VALID_INBOX_FILTERS.has(rawCategory) ? rawCategory : "all";
  const payload = getUserInboxPayload(user.id, filter);
  return res.json({ success: true, ...payload });
});

app.get("/api/inbox/unread-count", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Connexion requise." });
  const unreadCount = getUserUnreadInboxCount(user.id);
  return res.json({ success: true, unreadCount });
});

app.post("/api/inbox/read-all", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Connexion requise." });
  const updated = markAllInboxMessagesReadForUser(user.id);
  return res.json({ success: true, updated, unreadCount: 0 });
});

app.post("/api/inbox/:id/read", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Connexion requise." });
  const messageId = String(req.params.id || "").trim();
  const message = markInboxMessageReadForUser(user.id, messageId);
  if (!message) {
    return res.status(404).json({ success: false, error: "Message introuvable." });
  }
  const unreadCount = getUserUnreadInboxCount(user.id);
  return res.json({ success: true, message, unreadCount });
});

app.post("/api/inbox/:id/reply", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Connexion requise." });
  const messageId = String(req.params.id || "").trim();
  const result = addUserReplyToInboxMessage(user, messageId, req.body?.body);
  if (result.ok === false) {
    return res.status(result.status).json({ success: false, error: result.error });
  }
  const unreadCount = getUserUnreadInboxCount(user.id);
  return res.json({ success: true, message: result.message, unreadCount });
});

app.delete("/api/inbox/:id", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Connexion requise." });
  const messageId = String(req.params.id || "").trim();
  const deleted = deleteInboxMessageForUser(user.id, messageId);
  if (!deleted) {
    return res.status(404).json({ success: false, error: "Message introuvable." });
  }
  const unreadCount = getUserUnreadInboxCount(user.id);
  return res.json({ success: true, unreadCount });
});

// Administration de la messagerie interne (PROPRIÉTAIRE UNIQUE)
app.get("/api/admin/inbox", requireOwnerMiddleware, (req, res) => {
  const owner = (req as any).authUser;
  const messages = listAllInboxMessagesForAdmin();
  const unreadReplies = messages.filter((m) => m.unreadByAdmin).length;
  auditReq(req, {
    action: "CONVERSATION_LIST_VIEWED",
    severity: "info",
    actorId: owner.id,
    actorRole: owner.role,
    targetType: "inbox_list",
    summary: `Consultation de la messagerie centrale (${messages.length} message(s))`,
  });
  return res.json({ success: true, messages, unreadReplies });
});

app.post("/api/admin/inbox/send", requireOwnerMiddleware, (req, res) => {
  const adminUser = (req as any).authUser;
  if (!adminUser) return res.status(401).json({ success: false, error: "Connexion requise." });

  const body = req.body || {};
  const targetType = body.targetType === "all" ? "all" : body.targetType === "direct" ? "direct" : null;
  if (!targetType) {
    return res.status(400).json({ success: false, error: "Destinataire invalide." });
  }

  // Les annonces générales envoyées à TOUS les utilisateurs exigent l'authentification renforcée
  if (targetType === "all") {
    const check = hasValidOwnerStepUp(req, adminUser);
    if (!check.ok) {
      return res.status(403).json({
        success: false,
        stepUpRequired: true,
        error: "Authentification renforcée requise pour envoyer une annonce à tous les utilisateurs.",
      });
    }
  }

  const rawCategory = String(body.category || "admin").toLowerCase() as InboxCategory;
  const category: InboxCategory = VALID_INBOX_CATEGORIES.has(rawCategory) ? rawCategory : "admin";
  const subject = typeof body.subject === "string" ? body.subject : "";
  const messageBody = typeof body.body === "string" ? body.body : "";
  const allowReply = targetType === "direct" ? Boolean(body.allowReply ?? true) : false;
  const isImportant = Boolean(body.isImportant);
  const actionPath = typeof body.actionPath === "string" ? body.actionPath : undefined;
  const actionLabel = typeof body.actionLabel === "string" ? body.actionLabel : undefined;

  let recipientId: string | null = null;
  let recipientName: string | null = null;
  let recipientEmail: string | null = null;

  if (targetType === "direct") {
    const requestedId = typeof body.recipientId === "string" ? body.recipientId.trim() : "";
    if (!requestedId) {
      return res.status(400).json({ success: false, error: "Veuillez sélectionner un utilisateur destinataire." });
    }
    const targetUser = getAllUsers().find((u) => u.id === requestedId);
    if (!targetUser) {
      return res.status(404).json({ success: false, error: "Utilisateur destinataire introuvable." });
    }
    recipientId = targetUser.id;
    recipientName = targetUser.name || null;
    recipientEmail = targetUser.email || null;
  }

  const created = createInboxMessage({
    category,
    subject,
    body: messageBody,
    senderId: adminUser.id,
    senderName: adminUser.name || "Propriétaire DENJXZ12 BET",
    senderRole: category === "announcement" || category === "update" ? "system" : "admin",
    targetType,
    recipientId,
    recipientName,
    recipientEmail,
    allowReply,
    isImportant,
    actionPath,
    actionLabel,
  });

  if (created.ok === false) {
    return res.status(400).json({ success: false, error: created.error });
  }

  auditReq(req, {
    action: targetType === "all" ? "BROADCAST_SENT" : "DIRECT_MESSAGE_SENT",
    severity: targetType === "all" ? "warning" : "info",
    actorId: adminUser.id,
    actorRole: adminUser.role,
    targetType: targetType === "all" ? "all_users" : "user",
    targetId: recipientId || "all",
    summary:
      targetType === "all"
        ? `Annonce générale envoyée : ${created.message.subject.slice(0, 80)}`
        : `Message direct envoyé à ${recipientId}`,
  });

  return res.json({ success: true, message: created.message });
});

app.post("/api/admin/inbox/:id/read", requireOwnerMiddleware, (req, res) => {
  const messageId = String(req.params.id || "").trim();
  const message = markInboxMessageReadByAdmin(messageId);
  if (!message) {
    return res.status(404).json({ success: false, error: "Message introuvable." });
  }
  return res.json({ success: true, message });
});

app.post("/api/admin/inbox/:id/reply", requireOwnerMiddleware, (req, res) => {
  const adminUser = (req as any).authUser;
  if (!adminUser) return res.status(401).json({ success: false, error: "Connexion requise." });
  const messageId = String(req.params.id || "").trim();
  const result = addAdminReplyToInboxMessage(adminUser, messageId, req.body?.body);
  if (result.ok === false) {
    return res.status(result.status).json({ success: false, error: result.error });
  }
  auditReq(req, {
    action: "CONVERSATION_REPLIED",
    severity: "info",
    actorId: adminUser.id,
    actorRole: adminUser.role,
    targetType: "inbox_message",
    targetId: messageId,
    summary: `Réponse propriétaire sur le message interne ${messageId}`,
  });
  return res.json({ success: true, message: result.message });
});

app.delete("/api/admin/inbox/:id", requireOwnerMiddleware, requireOwnerStepUpMiddleware, (req, res) => {
  const owner = (req as any).authUser;
  const messageId = String(req.params.id || "").trim();
  const deleted = deleteInboxMessageByAdmin(messageId);
  if (!deleted) {
    return res.status(404).json({ success: false, error: "Message introuvable." });
  }
  auditReq(req, {
    action: "CONVERSATION_DELETED",
    severity: "warning",
    actorId: owner.id,
    actorRole: owner.role,
    targetType: "inbox_message",
    targetId: messageId,
    summary: `Suppression définitive du message interne ${messageId}`,
  });
  return res.json({ success: true });
});

// ============================================================
// CENTRE DE SÉCURITÉ & JOURNAL D'AUDIT (PROPRIÉTAIRE UNIQUE)
// ============================================================
app.get("/api/owner/security/overview", requireOwnerMiddleware, (req, res) => {
  const owner = (req as any).authUser;
  const settings = getOwnerSecuritySettings();
  const stepUpCheck = hasValidOwnerStepUp(req, owner);
  const logs = getSecurityAuditLogs(120);
  const stats = getSecurityAuditStats();
  return res.json({
    success: true,
    owner: {
      id: owner.id,
      role: owner.role,
      name: owner.name,
      passwordHashedScrypt: isUserPasswordScryptHashed(owner.id),
      securityPinConfigured: Boolean(getConfiguredOwnerSecurityPin()),
      tokenVersion: Number(owner.tokenVersion || 1),
    },
    settings,
    stepUp: {
      active: stepUpCheck.ok,
      expiresAt: stepUpCheck.expiresAt || null,
    },
    stats,
    logs,
  });
});

app.post("/api/owner/security/verify-stepup", requireOwnerMiddleware, (req, res) => {
  const owner = (req as any).authUser;
  const secretInput = String(req.body?.secret || req.body?.password || "");
  const bucket = `stepup:${extractClientIp(req.headers as Record<string, unknown>, req.socket?.remoteAddress)}:${owner.id}`;
  if (isRateLimited(bucket)) {
    return res.status(429).json({
      success: false,
      error: "Trop de tentatives. Veuillez patienter avant de réessayer.",
    });
  }
  if (!secretInput) {
    return res.status(400).json({ success: false, error: "Veuillez saisir votre mot de passe ou code de sécurité." });
  }

  const configuredPin = getConfiguredOwnerSecurityPin();
  const pinOk =
    configuredPin.length > 0 &&
    (() => {
      const a = Buffer.from(secretInput, "utf8");
      const b = Buffer.from(configuredPin, "utf8");
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    })();
  const passwordOk = verifyUserPassword(owner.id, secretInput);

  if (!pinOk && !passwordOk) {
    recordFailedAttempt(bucket);
    auditReq(req, {
      action: "OWNER_STEPUP_FAILED",
      severity: "critical",
      actorId: owner.id,
      actorRole: owner.role,
      summary: "Échec de vérification d'authentification renforcée propriétaire.",
    });
    return res.status(401).json({
      success: false,
      error: "Mot de passe ou code de sécurité incorrect.",
    });
  }

  clearFailedAttempts(bucket);
  const settings = getOwnerSecuritySettings();
  const issued = createOwnerStepUpToken(
    SESSION_SECRET,
    owner.id,
    Number(owner.tokenVersion || 1),
    settings.stepUpTtlMinutes
  );
  auditReq(req, {
    action: "OWNER_STEPUP_OK",
    severity: "info",
    actorId: owner.id,
    actorRole: owner.role,
    summary: `Authentification renforcée activée pour ${settings.stepUpTtlMinutes} minutes.`,
  });
  return res.json({
    success: true,
    stepUpToken: issued.token,
    expiresAt: issued.expiresAt,
  });
});

app.post("/api/owner/security/settings", requireOwnerMiddleware, requireOwnerStepUpMiddleware, (req, res) => {
  const owner = (req as any).authUser;
  const updated = updateOwnerSecuritySettings(
    {
      requireStepUpForSensitiveActions: req.body?.requireStepUpForSensitiveActions,
      stepUpTtlMinutes: req.body?.stepUpTtlMinutes,
    },
    owner.id
  );
  auditReq(req, {
    action: "SECURITY_SETTINGS_UPDATED",
    severity: "warning",
    actorId: owner.id,
    actorRole: owner.role,
    summary: `Paramètres de sécurité mis à jour (step-up: ${updated.requireStepUpForSensitiveActions ? "ON" : "OFF"}, durée: ${updated.stepUpTtlMinutes} min).`,
  });
  return res.json({ success: true, settings: updated });
});

app.post("/api/owner/security/change-password", requireOwnerMiddleware, requireOwnerStepUpMiddleware, (req, res) => {
  const owner = (req as any).authUser;
  const newPassword = String(req.body?.newPassword || "");
  if (newPassword.length < 6) {
    return res.status(400).json({
      success: false,
      error: "Le nouveau mot de passe doit contenir au moins 6 caractères.",
    });
  }
  const { tokenVersion } = updateUserPassword(owner.id, newPassword);
  const freshOwner = getUserById(owner.id) || owner;
  const freshSessionToken = createSessionToken({ ...freshOwner, tokenVersion });
  setSessionCookie(req, res, freshSessionToken);
  const settings = getOwnerSecuritySettings();
  const freshStepUp = createOwnerStepUpToken(
    SESSION_SECRET,
    owner.id,
    tokenVersion,
    settings.stepUpTtlMinutes
  );
  auditReq(req, {
    action: "PASSWORD_CHANGED",
    severity: "warning",
    actorId: owner.id,
    actorRole: owner.role,
    summary: "Mot de passe propriétaire modifié (chiffrement scrypt) et anciennes sessions révoquées.",
  });
  return res.json({
    success: true,
    sessionToken: freshSessionToken,
    stepUpToken: freshStepUp.token,
    expiresAt: freshStepUp.expiresAt,
  });
});

app.post("/api/owner/security/revoke-all-sessions", requireOwnerMiddleware, requireOwnerStepUpMiddleware, (req, res) => {
  const owner = (req as any).authUser;
  const tokenVersion = incrementUserTokenVersion(owner.id);
  const freshOwner = getUserById(owner.id) || owner;
  const freshSessionToken = createSessionToken({ ...freshOwner, tokenVersion });
  setSessionCookie(req, res, freshSessionToken);
  const settings = getOwnerSecuritySettings();
  const freshStepUp = createOwnerStepUpToken(
    SESSION_SECRET,
    owner.id,
    tokenVersion,
    settings.stepUpTtlMinutes
  );
  auditReq(req, {
    action: "SESSIONS_REVOKED",
    severity: "warning",
    actorId: owner.id,
    actorRole: owner.role,
    summary: "Toutes les autres sessions actives du propriétaire ont été révoquées.",
  });
  return res.json({
    success: true,
    sessionToken: freshSessionToken,
    stepUpToken: freshStepUp.token,
    expiresAt: freshStepUp.expiresAt,
    tokenVersion,
  });
});

// Portefeuille réel de crédits d'analyse IA (authentifié)
app.get("/api/ai-credits/wallet", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Connexion requise." });
  const wallet = getUserAiCreditsWallet(user.id);
  return res.json({ success: true, wallet });
});

// Football Challenge — API strictement autoritative côté serveur
app.get("/api/football-challenge/overview", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Connexion requise." });
  return res.json({ success: true, ...getChallengeOverview(user.id) });
});

app.post("/api/football-challenge/start", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Connexion requise." });
  const started = startChallengeSession({
    userId: user.id,
    userName: user.name,
    userAvatar: user.avatarUrl,
  });
  return res.json({ success: true, ...started });
});

app.post("/api/football-challenge/ack-question", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Connexion requise." });
  const sessionId = String(req.body?.sessionId || "").trim();
  if (!sessionId) {
    return res.status(400).json({ success: false, error: "Session invalide." });
  }
  const question = acknowledgeNextQuestionStart(user.id, sessionId);
  if (!question) {
    return res.status(404).json({ success: false, error: "Partie active introuvable." });
  }
  return res.json({ success: true, question });
});

app.post("/api/football-challenge/answer", requireAuthMiddleware, (req, res) => {
  const user = resolveAuthenticatedUser(req);
  if (!user) return res.status(401).json({ success: false, error: "Connexion requise." });
  const sessionId = String(req.body?.sessionId || "").trim();
  const questionIndex = Number(req.body?.questionIndex);
  const rawChoice = req.body?.selectedOptionIndex;
  const selectedOptionIndex =
    rawChoice === null || rawChoice === undefined ? null : Number(rawChoice);

  if (!sessionId || !Number.isInteger(questionIndex) || questionIndex < 0) {
    return res.status(400).json({ success: false, error: "Paramètres de réponse invalides." });
  }
  if (selectedOptionIndex !== null && !Number.isInteger(selectedOptionIndex)) {
    return res.status(400).json({ success: false, error: "Choix invalide." });
  }

  const result = submitChallengeAnswer({
    userId: user.id,
    sessionId,
    questionIndex,
    selectedOptionIndex,
  });
  if (result.ok === false) {
    return res.status(result.status).json({ success: false, error: result.error });
  }
  return res.json({ success: true, ...result });
});

// Sécurité : Tout appel /api/ non reconnu renvoie impérativement du JSON 404 sans détails techniques
app.all("/api/*", (_req, res) => {
  return res.status(404).json({ success: false, error: "Ressource introuvable." });
});

async function startServer() {
  const publicDir = path.join(process.cwd(), "public");
  const distDir = path.join(process.cwd(), "dist");

  const isProdBuild = isRunningProductionBuild();

  // Headers PWA stricts (dev & prod) pour manifest.json, manifest.webmanifest et sw.js
  const serveManifest = (_req: express.Request, res: express.Response) => {
    const prodManifest = path.join(distDir, "manifest.json");
    const devManifest = path.join(publicDir, "manifest.json");
    const target = isProdBuild && fs.existsSync(prodManifest) ? prodManifest : devManifest;
    res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    return res.sendFile(target);
  };
  app.get("/manifest.json", serveManifest);
  app.get("/manifest.webmanifest", serveManifest);

  app.get("/version.json", (_req, res) => {
    const liveBuild = getLiveWebBuildInfo();
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.setHeader("X-App-Version", liveBuild.version);
    res.setHeader("X-Build-Id", liveBuild.buildId);
    return res.json({
      success: true,
      version: liveBuild.version,
      buildId: liveBuild.buildId,
      publishedAt: liveBuild.publishedAt,
      assets: liveBuild.assets,
      hasApkUpdate: liveBuild.hasApkUpdate,
      releaseNotes: liveBuild.releaseNotes,
      highlights: liveBuild.highlights,
      isMandatory: liveBuild.isMandatory,
    });
  });

  app.get("/sw.js", (_req, res) => {
    const prodSw = path.join(distDir, "sw.js");
    const devSw = path.join(publicDir, "sw.js");
    const target = isProdBuild && fs.existsSync(prodSw) ? prodSw : devSw;
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.setHeader("Service-Worker-Allowed", "/");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    try {
      const liveBuild = getLiveWebBuildInfo();
      res.setHeader("X-App-Version", liveBuild.version);
      res.setHeader("X-Build-Id", liveBuild.buildId);
      const rawSw = fs.readFileSync(target, "utf-8");
      const injectedSw = rawSw
        .replace(/__DENJXZ_SW_CACHE_NAME__/g, liveBuild.cacheName)
        .replace(/__DENJXZ_SW_APP_VERSION__/g, liveBuild.version)
        .replace(/__DENJXZ_SW_BUILD_ID__/g, liveBuild.buildId)
        .replace(
          /\/\*__DENJXZ_SW_PRECACHE_ASSETS__\*\/\s*\[\]/g,
          JSON.stringify(liveBuild.assets)
        );
      return res.send(injectedSw);
    } catch {
      if (res.headersSent) return;
      return res.sendFile(target);
    }
  });

  if (!isProdBuild) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Cache immuable pour les chunks Vite hashés (/assets/*.js, *.css)
    app.use(
      "/assets",
      express.static(path.join(distDir, "assets"), {
        maxAge: "1y",
        immutable: true,
        fallthrough: true,
      })
    );

    // Assets statiques racine (icônes, favicon, polices...) sans cache HTML périmé
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith(".html")) {
            res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
          }
        },
      })
    );

    // Ne JAMAIS renvoyer index.html (text/html) pour un chunk JS/CSS/image manquant (évite l'écran blanc Chrome Android)
    const ASSET_EXTENSION_RE =
      /\.(js|mjs|cjs|css|map|png|jpg|jpeg|webp|gif|svg|ico|json|woff|woff2|ttf|eot|txt|xml)$/i;
    app.get("*", (req, res) => {
      if (req.path.startsWith("/assets/") || ASSET_EXTENSION_RE.test(req.path)) {
        return res.status(404).type("text/plain").send("Asset not found");
      }
      const liveBuild = getLiveWebBuildInfo();
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      res.setHeader("X-App-Version", liveBuild.version);
      res.setHeader("X-Build-Id", liveBuild.buildId);
      return res.sendFile(path.join(distDir, "index.html"));
    });
  }

  // Gestionnaire d'erreurs Express global : garantit toujours une réponse JSON propre sans crash processus
  app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const statusCode = Number(err?.status || err?.statusCode) || 500;
    recordServerCrashOrException(
      `Express error (${req.method} ${req.path}): ${err?.message || "Erreur interne"}`,
      statusCode >= 500 ? "HTTP_500" : "WORKER_CRASH"
    );
    if (res.headersSent) return;
    if (req.path.startsWith("/api/")) {
      return res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 500).json({
        success: false,
        error: statusCode >= 500 ? "Erreur serveur temporaire. Veuillez réessayer." : err?.message,
      });
    }
    return res.status(statusCode).type("text/plain").send("Erreur temporaire du serveur.");
  });

  // Tâche de fond Web Push & Telegram Auto-Publisher avec verrou anti-chevauchement
  let lastAutoCodeSyncAt = 0;
  let isBackgroundWorkerRunning = false;
  setInterval(async () => {
    if (isBackgroundWorkerRunning) {
      return;
    }
    isBackgroundWorkerRunning = true;
    const workerStart = Date.now();
    try {
      const [{ matches: footballMatches, sourceAvailable: footballSourceAvailable }, fifaData, segaFeed] = await Promise.all([
        fetchRealFootballMatches(),
        fetchRealFifaMatches(),
        fetchRealSegaFeed(),
      ]);
      const segaSourceAvailable = Boolean(segaFeed?.apiAvailable || (segaFeed?.manualMatches?.length || 0) > 0);
      recordUpstreamHealth({
        service: "fifa",
        ok: Boolean(fifaData?.sourceAvailable),
        error: fifaData?.sourceAvailable ? undefined : "Flux FIFA indisponible",
      });
      recordUpstreamHealth({
        service: "sega",
        ok: segaSourceAvailable,
        error: segaSourceAvailable ? undefined : "Flux SEGA indisponible",
      });

      // Si un proxy résidentiel ou un relais 1xBet est configuré, tenter automatiquement la récupération des codes manquants (max 1 fois / 10 min)
      const retrieverCfg = getAutoRetrieverConfigStatus();
      if (retrieverCfg.canBypassCloudBlock && Date.now() - lastAutoCodeSyncAt >= 10 * 60 * 1000) {
        lastAutoCodeSyncAt = Date.now();
        const footballTarget = getMergedOneXBetCoupons([...customUserMatches, ...footballMatches])
          .find((c) => detectCouponCategory(c) === "FOOTBALL" && !c.bookingCode1xBet);
        if (footballTarget) {
          await attemptAutoRetrieveOneXBetCode({
            sessionCategory: "FOOTBALL",
            coupon: footballTarget,
          }).catch(() => {});
        }
      }

      getEffectiveVipConfig();
      syncAndSettleTipsterPredictions(footballMatches);
      await checkAndSendUpcomingMatchAlerts(footballMatches, fifaData?.allMatches || []);
      await checkAndSendPeriodicAlerts(getMergedOneXBetCoupons(footballMatches), footballMatches);
      await runTelegramAutomationCycle({
        liveMatches: [...customUserMatches, ...footballMatches],
        fifaMatches: fifaData?.allMatches || [],
        segaMatches: segaFeed?.matches || [],
        segaHistory: readSegaHistory(),
        footballSourceAvailable,
        fifaSourceAvailable: Boolean(fifaData?.sourceAvailable),
        segaSourceAvailable,
        manualTrigger: false,
      });

      recordUpstreamHealth({
        service: "backgroundWorker",
        ok: true,
        latencyMs: Date.now() - workerStart,
      });
    } catch (err: any) {
      console.warn('[Background Worker] Erreur vérification alertes/Telegram:', err.message);
      recordUpstreamHealth({
        service: "backgroundWorker",
        ok: false,
        latencyMs: Date.now() - workerStart,
        error: err?.message || "Erreur tâche de fond",
      });
      recordServerCrashOrException(`[Background Worker] ${err?.message || "Erreur"}`, "WORKER_CRASH");
    } finally {
      isBackgroundWorkerRunning = false;
    }
  }, 25000);

  const httpServer = app.listen(PORT, "0.0.0.0", () => {
    console.log(`[DENJXZ12 BET Real Football Engine] Server running on http://0.0.0.0:${PORT}`);
    console.log(`[DENJXZ12 BET Web Push] Service d'alertes 30 minutes activé.`);

    // Démarrer le planificateur automatique de réinitialisation de l'historique à 00h00 (Africa/Abidjan · UTC+0)
    try {
      startDailyHistoryAutoResetScheduler();
      console.log(`[DENJXZ12 BET Daily History] Réinitialisation automatique 00h00 UTC+0 (Africa/Abidjan) active.`);
    } catch (err: any) {
      console.error("[DailyHistory] Erreur démarrage planificateur:", err?.message || err);
    }

    // Pré-chargement non-bloquant des flux matchs & championnats mondiaux dès le démarrage
    setTimeout(async () => {
      try {
        const res = await fetchRealFootballMatches();
        if (res.sourceAvailable) {
          await fetchExtendedWorldChampionshipMatches(res.matches, false);
        }
      } catch {
        // Ignore warmup failure
      }
    }, 600);

    // Vérification initiale de la connexion Telegram au démarrage (sans exposer le token)
    setTimeout(async () => {
      try {
        const beforeStatus = getTelegramPublicStatus();
        if (!beforeStatus.tokenConfigured) return;

        const verif = await verifyTelegramBotConnection();
        console.log(
          `[Telegram Boot Check] Bot=${verif.botUsername ? '@' + verif.botUsername : 'inconnu'} Cible=${verif.effectiveChatId} Succès=${verif.success}${verif.error ? ' Erreur=' + verif.error : ''}`
        );

        if (verif.success && beforeStatus.enabled && !beforeStatus.paused) {
          if (!beforeStatus.lastSuccessAt) {
            const testMsgRes = await sendTelegramTestMessage();
            console.log(
              `[Telegram Boot Test] MessageId=${testMsgRes.messageId || 'none'} Succès=${testMsgRes.success}${testMsgRes.error ? ' Erreur=' + testMsgRes.error : ''}`
            );
          }

          const [{ matches: footballMatches, sourceAvailable: footballSourceAvailable }, fifaData, segaFeed] = await Promise.all([
            fetchRealFootballMatches(),
            fetchRealFifaMatches(),
            fetchRealSegaFeed(),
          ]);
          const segaSourceAvailable = Boolean(segaFeed?.apiAvailable || (segaFeed?.manualMatches?.length || 0) > 0);
          await runTelegramAutomationCycle({
            liveMatches: [...customUserMatches, ...footballMatches],
            fifaMatches: fifaData?.allMatches || [],
            segaMatches: segaFeed?.matches || [],
            segaHistory: readSegaHistory(),
            footballSourceAvailable,
            fifaSourceAvailable: Boolean(fifaData?.sourceAvailable),
            segaSourceAvailable,
            manualTrigger: false,
          });
        }
      } catch (bootErr: any) {
        console.warn('[Telegram Boot Check] Erreur:', bootErr?.message);
      }
    }, 3500);

    // Démarrage automatique de la récupération périodique AviatorStats (aucune clé API requise)
    startAviatorStatsAutoRefresh();
  });

  // Alignement keepAliveTimeout > proxy reverse Cloud Run / Nginx (élimine les 502 Bad Gateway intermittents)
  httpServer.keepAliveTimeout = 65000;
  httpServer.headersTimeout = 66000;
  httpServer.requestTimeout = 35000;
}

startServer().catch((err: any) => {
  console.error("[Server Boot Fatal]", err);
  recordServerCrashOrException(`[Server Boot] ${err?.message || err}`, "WORKER_CRASH");
});

process.on("unhandledRejection", (reason: any) => {
  const msg = reason?.message || String(reason || "unhandledRejection");
  const stackLine = typeof reason?.stack === "string"
    ? reason.stack.split("\n").slice(0, 3).join(" | ")
    : "";
  console.warn("[Node unhandledRejection]", msg, stackLine);
  recordServerCrashOrException(`unhandledRejection: ${msg}`, "WORKER_CRASH");
});

process.on("uncaughtException", (err: Error) => {
  console.error("[Node uncaughtException]", err?.message || err);
  recordServerCrashOrException(`uncaughtException: ${err?.message || err}`, "WORKER_CRASH");
});

process.on("SIGINT", () => {
  flushVisitorAnalyticsNow();
  process.exit(0);
});
process.on("SIGTERM", () => {
  flushVisitorAnalyticsNow();
  process.exit(0);
});
