import fs from "fs";
import path from "path";
import crypto from "crypto";
import express from "express";
import { AdminVisitorAnalyticsPayload, VisitorBreakdownItem, VisitorTimeBucket } from "../types";

const DATA_DIR = path.join(process.cwd(), "data");
const ANALYTICS_FILE = path.join(DATA_DIR, "analytics.json");

const TIMEZONE = "Africa/Abidjan";
const ONLINE_WINDOW_MS = 120 * 1000; // 2 minutes d'activité récente = En ligne
const SESSION_GAP_MS = 30 * 60 * 1000; // Nouvelle session comptée après 30 min d'inactivité
const SAME_PAGE_DEDUP_MS = 5 * 60 * 1000; // Évite de recompter le même rechargement rapide d'onglet
const MAX_VISITOR_PROFILES = 25000;
const MAX_PERIOD_RECORDS = 400;

const SERVER_ANALYTICS_SALT =
  process.env.SESSION_SECRET ||
  process.env.FOOTBALL_DATA_API_KEY ||
  "denjxz12-privacy-analytics-salt-v1";

export type DeviceCategory = "Android" | "iPhone" | "Ordinateur" | "Autre";

interface StoredVisitorProfile {
  id: string;
  firstSeenAt: number;
  firstSeenDate: string; // YYYY-MM-DD (Africa/Abidjan)
  lastSeenAt: number;
  lastVisitAt: number;
  lastPage: string;
  lastPageAt: number;
  visitCount: number;
  pageViewCount: number;
  daysActiveCount: number;
  lastActiveDate: string;
  deviceType: DeviceCategory;
  browser: string;
  countryCode: string;
  countryName: string;
}

interface PeriodBucketStore {
  uniqueVisitorIds: string[];
  totalVisits: number;
  pageViews: number;
}

interface PageAggregateStore {
  label: string;
  views: number;
  uniqueVisitorIds: string[];
}

interface AnalyticsDatabase {
  version: number;
  launchDate: string;
  cumulativeArchivedVisitors: number;
  totalVisitsAllTime: number;
  totalPageViewsAllTime: number;
  visitors: Record<string, StoredVisitorProfile>;
  daily: Record<string, PeriodBucketStore>;
  weekly: Record<string, PeriodBucketStore>;
  monthly: Record<string, PeriodBucketStore>;
  pages: Record<string, PageAggregateStore>;
}

const PAGE_LABELS: Record<string, string> = {
  home: "Accueil · Football Réel",
  coupon: "Coupons & Codes 1xBet",
  fifa: "Jeux Virtuels FIFA",
  sega: "SEGA Football",
  fortune: "Fortune des Pommes",
  leagues: "Ligues & Compétitions",
  history: "Historique & Bilans",
  favorites: "Mes Favoris",
  settings: "Paramètres",
  admin: "Administration",
  auth: "Connexion / Inscription",
  pending: "Attente d'activation",
  tracker: "Match Tracker 2D",
};

const regionDisplay =
  typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function"
    ? new Intl.DisplayNames(["fr"], { type: "region" })
    : null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function getAbidjanParts(dateInput: Date | number = Date.now()): {
  dateISO: string;
  monthISO: string;
  weekISO: string;
  year: number;
  month: number;
  day: number;
} {
  const dt = new Date(dateInput);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(dt);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "01";
  const year = Number(get("year"));
  const month = Number(get("month"));
  const day = Number(get("day"));
  const dateISO = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const monthISO = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;

  // Calcul ISO-8601 de la semaine à partir du calendrier Africa/Abidjan
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const dayNum = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utcDate.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const weekISO = `${utcDate.getUTCFullYear()}-S${String(weekNo).padStart(2, "0")}`;

  return { dateISO, monthISO, weekISO, year, month, day };
}

function createEmptyDb(): AnalyticsDatabase {
  const today = getAbidjanParts().dateISO;
  return {
    version: 1,
    launchDate: today,
    cumulativeArchivedVisitors: 0,
    totalVisitsAllTime: 0,
    totalPageViewsAllTime: 0,
    visitors: {},
    daily: {},
    weekly: {},
    monthly: {},
    pages: {},
  };
}

let dbCache: AnalyticsDatabase | null = null;
let flushTimer: NodeJS.Timeout | null = null;

function loadAnalyticsDb(): AnalyticsDatabase {
  if (dbCache) return dbCache;
  ensureDataDir();
  if (!fs.existsSync(ANALYTICS_FILE)) {
    dbCache = createEmptyDb();
    return dbCache;
  }
  try {
    const raw = fs.readFileSync(ANALYTICS_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<AnalyticsDatabase>;
    dbCache = {
      version: 1,
      launchDate: parsed.launchDate || getAbidjanParts().dateISO,
      cumulativeArchivedVisitors: Number(parsed.cumulativeArchivedVisitors) || 0,
      totalVisitsAllTime: Number(parsed.totalVisitsAllTime) || 0,
      totalPageViewsAllTime: Number(parsed.totalPageViewsAllTime) || 0,
      visitors: parsed.visitors && typeof parsed.visitors === "object" ? parsed.visitors : {},
      daily: parsed.daily && typeof parsed.daily === "object" ? parsed.daily : {},
      weekly: parsed.weekly && typeof parsed.weekly === "object" ? parsed.weekly : {},
      monthly: parsed.monthly && typeof parsed.monthly === "object" ? parsed.monthly : {},
      pages: parsed.pages && typeof parsed.pages === "object" ? parsed.pages : {},
    };
  } catch {
    dbCache = createEmptyDb();
  }
  return dbCache;
}

function writeDbSyncNow(): void {
  if (!dbCache) return;
  try {
    ensureDataDir();
    const tmpFile = `${ANALYTICS_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(dbCache, null, 2), "utf8");
    fs.renameSync(tmpFile, ANALYTICS_FILE);
  } catch (err: any) {
    console.warn("[VisitorAnalytics] Erreur écriture disque:", err?.message || err);
  }
}

function scheduleFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    writeDbSyncNow();
  }, 2500);
}

function pruneOldEntries(db: AnalyticsDatabase): void {
  const visitorKeys = Object.keys(db.visitors);
  if (visitorKeys.length > MAX_VISITOR_PROFILES) {
    visitorKeys.sort((a, b) => (db.visitors[a]?.lastSeenAt || 0) - (db.visitors[b]?.lastSeenAt || 0));
    const toRemove = visitorKeys.length - MAX_VISITOR_PROFILES;
    for (let i = 0; i < toRemove; i++) {
      delete db.visitors[visitorKeys[i]];
      db.cumulativeArchivedVisitors += 1;
    }
  }

  for (const mapName of ["daily", "weekly", "monthly"] as const) {
    const keys = Object.keys(db[mapName]).sort();
    if (keys.length > MAX_PERIOD_RECORDS) {
      const cut = keys.length - MAX_PERIOD_RECORDS;
      for (let i = 0; i < cut; i++) {
        delete db[mapName][keys[i]];
      }
    }
  }
}

export function detectDeviceType(userAgent: string): DeviceCategory {
  const ua = (userAgent || "").toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) {
    return "iPhone";
  }
  if (/android/.test(ua)) {
    return "Android";
  }
  if (/windows|macintosh|mac os x|linux|cros|x11/.test(ua) && !/mobile|android/.test(ua)) {
    return "Ordinateur";
  }
  if (/windows nt|macintosh|x11/.test(ua)) {
    return "Ordinateur";
  }
  return "Autre";
}

export function detectBrowserName(userAgent: string): string {
  const ua = userAgent || "";
  if (!ua.trim()) return "Autre";
  if (/SamsungBrowser/i.test(ua)) return "Samsung Internet";
  if (/EdgA|EdgiOS|Edg\//i.test(ua)) return "Microsoft Edge";
  if (/OPR\/|Opera/i.test(ua)) return "Opera";
  if (/Firefox|FxiOS/i.test(ua)) return "Mozilla Firefox";
  if (/CriOS|Chrome\//i.test(ua) && !/Edg|OPR|SamsungBrowser/i.test(ua)) return "Google Chrome";
  if (/Safari\//i.test(ua) && !/Chrome|CriOS|Android/i.test(ua)) return "Safari";
  if (/wv\)/i.test(ua) && /Android/i.test(ua)) return "Android WebView";
  return "Autre";
}

export function extractCountryFromRequest(req: express.Request): { code: string; name: string } {
  const headerCandidates = [
    req.headers["cf-ipcountry"],
    req.headers["x-vercel-ip-country"],
    req.headers["x-appengine-country"],
    req.headers["cloudfront-viewer-country"],
    req.headers["x-country-code"],
  ];

  for (const candidate of headerCandidates) {
    if (typeof candidate === "string") {
      const code = candidate.trim().toUpperCase();
      if (/^[A-Z]{2}$/.test(code) && code !== "XX" && code !== "ZZ" && code !== "T1") {
        let name = code;
        try {
          if (regionDisplay) {
            name = regionDisplay.of(code) || code;
          }
        } catch {
          name = code;
        }
        return { code, name };
      }
    }
  }

  return { code: "UN", name: "Non déterminé" };
}

function sanitizeVisitorId(rawId: unknown, req: express.Request): string {
  if (typeof rawId === "string") {
    const trimmed = rawId.trim();
    if (/^[a-zA-Z0-9_-]{8,64}$/.test(trimmed)) {
      return `v_${trimmed}`;
    }
  }
  const ip =
    (typeof req.headers["x-forwarded-for"] === "string"
      ? req.headers["x-forwarded-for"].split(",")[0].trim()
      : req.ip) || "unknown";
  const ua = String(req.headers["user-agent"] || "unknown");
  const digest = crypto
    .createHmac("sha256", SERVER_ANALYTICS_SALT)
    .update(`${ip}::${ua}`)
    .digest("hex")
    .slice(0, 24);
  return `srv_${digest}`;
}

function normalizePageKey(rawPage: unknown): string {
  if (typeof rawPage !== "string") return "home";
  const clean = rawPage
    .trim()
    .toLowerCase()
    .replace(/^\/+/, "")
    .replace(/[^a-z0-9_-]/g, "");
  if (!clean) return "home";
  if (PAGE_LABELS[clean]) return clean;
  if (clean.includes("coupon")) return "coupon";
  if (clean.includes("fifa")) return "fifa";
  if (clean.includes("sega")) return "sega";
  if (clean.includes("fortune")) return "fortune";
  if (clean.includes("league") || clean.includes("ligue")) return "leagues";
  if (clean.includes("hist")) return "history";
  if (clean.includes("fav")) return "favorites";
  if (clean.includes("setting") || clean.includes("param")) return "settings";
  if (clean.includes("admin")) return "admin";
  if (clean.includes("auth")) return "auth";
  if (clean.includes("tracker")) return "tracker";
  return clean.slice(0, 28);
}

function ensureBucket(
  store: Record<string, PeriodBucketStore>,
  key: string
): PeriodBucketStore {
  if (!store[key]) {
    store[key] = {
      uniqueVisitorIds: [],
      totalVisits: 0,
      pageViews: 0,
    };
  }
  return store[key];
}

export function recordVisitorActivity(
  req: express.Request,
  options: {
    visitorId?: unknown;
    page?: unknown;
    mode: "track" | "heartbeat";
  }
): { visitorId: string; isNewVisitor: boolean; onlineNow: number } {
  const db = loadAnalyticsDb();
  const now = Date.now();
  const parts = getAbidjanParts(now);

  const visitorId = sanitizeVisitorId(options.visitorId, req);
  const pageKey = normalizePageKey(options.page);
  const userAgent = String(req.headers["user-agent"] || "");
  const deviceType = detectDeviceType(userAgent);
  const browser = detectBrowserName(userAgent);
  const country = extractCountryFromRequest(req);

  const dayBucket = ensureBucket(db.daily, parts.dateISO);
  const weekBucket = ensureBucket(db.weekly, parts.weekISO);
  const monthBucket = ensureBucket(db.monthly, parts.monthISO);

  let profile = db.visitors[visitorId];
  let isNewVisitor = false;
  let isNewSessionVisit = false;
  let isNewPageView = false;

  if (!profile) {
    isNewVisitor = true;
    isNewSessionVisit = true;
    isNewPageView = true;
    profile = {
      id: visitorId,
      firstSeenAt: now,
      firstSeenDate: parts.dateISO,
      lastSeenAt: now,
      lastVisitAt: now,
      lastPage: pageKey,
      lastPageAt: now,
      visitCount: 1,
      pageViewCount: 1,
      daysActiveCount: 1,
      lastActiveDate: parts.dateISO,
      deviceType,
      browser,
      countryCode: country.code,
      countryName: country.name,
    };
    db.visitors[visitorId] = profile;
  } else {
    if (profile.lastActiveDate !== parts.dateISO) {
      profile.daysActiveCount += 1;
      profile.lastActiveDate = parts.dateISO;
    }

    if (now - profile.lastVisitAt >= SESSION_GAP_MS) {
      isNewSessionVisit = true;
      profile.visitCount += 1;
      profile.lastVisitAt = now;
    }

    if (
      options.mode === "track" &&
      (profile.lastPage !== pageKey || now - profile.lastPageAt >= SAME_PAGE_DEDUP_MS)
    ) {
      isNewPageView = true;
      profile.pageViewCount += 1;
      profile.lastPageAt = now;
    }

    profile.lastSeenAt = now;
    profile.lastPage = pageKey;
    if (deviceType !== "Autre") profile.deviceType = deviceType;
    if (browser !== "Autre") profile.browser = browser;
    if (country.code !== "UN") {
      profile.countryCode = country.code;
      profile.countryName = country.name;
    }
  }

  // Enregistrement visiteur unique par période (sans double comptage)
  if (!dayBucket.uniqueVisitorIds.includes(visitorId)) {
    dayBucket.uniqueVisitorIds.push(visitorId);
  }
  if (!weekBucket.uniqueVisitorIds.includes(visitorId)) {
    weekBucket.uniqueVisitorIds.push(visitorId);
  }
  if (!monthBucket.uniqueVisitorIds.includes(visitorId)) {
    monthBucket.uniqueVisitorIds.push(visitorId);
  }

  if (isNewSessionVisit) {
    db.totalVisitsAllTime += 1;
    dayBucket.totalVisits += 1;
    weekBucket.totalVisits += 1;
    monthBucket.totalVisits += 1;
  }

  if (isNewPageView) {
    db.totalPageViewsAllTime += 1;
    dayBucket.pageViews += 1;
    weekBucket.pageViews += 1;
    monthBucket.pageViews += 1;

    if (!db.pages[pageKey]) {
      db.pages[pageKey] = {
        label: PAGE_LABELS[pageKey] || pageKey,
        views: 0,
        uniqueVisitorIds: [],
      };
    }
    db.pages[pageKey].views += 1;
    if (!db.pages[pageKey].uniqueVisitorIds.includes(visitorId)) {
      db.pages[pageKey].uniqueVisitorIds.push(visitorId);
    }
  }

  pruneOldEntries(db);
  scheduleFlush();

  const onlineNow = Object.values(db.visitors).filter(
    (v) => now - v.lastSeenAt <= ONLINE_WINDOW_MS
  ).length;

  return { visitorId, isNewVisitor, onlineNow };
}

function buildBreakdownList(
  counts: Map<string, { label: string; count: number; uniqueVisitors?: number }>,
  total: number
): VisitorBreakdownItem[] {
  const safeTotal = Math.max(1, total);
  return Array.from(counts.entries())
    .map(([key, item]) => ({
      key,
      label: item.label,
      count: item.count,
      uniqueVisitors: item.uniqueVisitors,
      percentage: Math.round((item.count / safeTotal) * 1000) / 10,
    }))
    .sort((a, b) => b.count - a.count);
}

export function getAdminVisitorAnalytics(): AdminVisitorAnalyticsPayload {
  const db = loadAnalyticsDb();
  const now = Date.now();
  const currentParts = getAbidjanParts(now);

  const visitorList = Object.values(db.visitors);
  const totalUniqueVisitors = visitorList.length + db.cumulativeArchivedVisitors;
  const onlineNow = visitorList.filter((v) => now - v.lastSeenAt <= ONLINE_WINDOW_MS).length;

  const dayBucket = db.daily[currentParts.dateISO];
  const weekBucket = db.weekly[currentParts.weekISO];
  const monthBucket = db.monthly[currentParts.monthISO];

  // Nouveaux vs réguliers (global et aujourd'hui)
  let newVisitorsTotal = 0;
  let returningVisitorsTotal = 0;
  let todayNewVisitors = 0;
  let todayReturningVisitors = 0;

  const todaySet = new Set(dayBucket?.uniqueVisitorIds || []);

  const countryMap = new Map<string, { label: string; count: number }>();
  const deviceMap = new Map<string, { label: string; count: number }>([
    ["Android", { label: "Android", count: 0 }],
    ["iPhone", { label: "iPhone", count: 0 }],
    ["Ordinateur", { label: "Ordinateur", count: 0 }],
  ]);
  const browserMap = new Map<string, { label: string; count: number }>();

  for (const v of visitorList) {
    const isReturning = v.visitCount > 1 || v.daysActiveCount > 1;
    if (isReturning) {
      returningVisitorsTotal += 1;
    } else {
      newVisitorsTotal += 1;
    }

    if (todaySet.has(v.id)) {
      if (v.firstSeenDate === currentParts.dateISO && v.visitCount <= 1) {
        todayNewVisitors += 1;
      } else {
        todayReturningVisitors += 1;
      }
    }

    // Pays
    const cKey = v.countryCode || "UN";
    const cLabel = v.countryName || "Non déterminé";
    const existingCountry = countryMap.get(cKey);
    if (existingCountry) {
      existingCountry.count += 1;
    } else {
      countryMap.set(cKey, { label: cLabel, count: 1 });
    }

    // Appareil
    const devKey = v.deviceType || "Autre";
    const existingDevice = deviceMap.get(devKey);
    if (existingDevice) {
      existingDevice.count += 1;
    } else {
      deviceMap.set(devKey, { label: devKey, count: 1 });
    }

    // Navigateur
    const bKey = v.browser || "Autre";
    const existingBrowser = browserMap.get(bKey);
    if (existingBrowser) {
      existingBrowser.count += 1;
    } else {
      browserMap.set(bKey, { label: bKey, count: 1 });
    }
  }

  // Graphique journalier (14 derniers jours dans le fuseau Africa/Abidjan)
  const daily: VisitorTimeBucket[] = [];
  for (let i = 13; i >= 0; i--) {
    const dt = new Date(now - i * 86400000);
    const p = getAbidjanParts(dt);
    const b = db.daily[p.dateISO];
    const shortLabel = `${String(p.day).padStart(2, "0")}/${String(p.month).padStart(2, "0")}`;
    daily.push({
      key: p.dateISO,
      label: shortLabel,
      uniqueVisitors: b ? b.uniqueVisitorIds.length : 0,
      totalVisits: b ? b.totalVisits : 0,
      pageViews: b ? b.pageViews : 0,
    });
  }

  // Graphique hebdomadaire (8 dernières semaines)
  const weekly: VisitorTimeBucket[] = [];
  for (let i = 7; i >= 0; i--) {
    const dt = new Date(now - i * 7 * 86400000);
    const p = getAbidjanParts(dt);
    const b = db.weekly[p.weekISO];
    const shortLabel = p.weekISO.replace(/^\d{4}-/, "");
    weekly.push({
      key: p.weekISO,
      label: shortLabel,
      uniqueVisitors: b ? b.uniqueVisitorIds.length : 0,
      totalVisits: b ? b.totalVisits : 0,
      pageViews: b ? b.pageViews : 0,
    });
  }

  // Graphique mensuel (6 derniers mois)
  const monthNames = ["Jan", "Fév", "Mar", "Avr", "Mai", "Jun", "Jul", "Aoû", "Sep", "Oct", "Nov", "Déc"];
  const monthly: VisitorTimeBucket[] = [];
  for (let i = 5; i >= 0; i--) {
    const targetMonthIndex = currentParts.month - 1 - i;
    const refDate = new Date(Date.UTC(currentParts.year, targetMonthIndex, 15));
    const y = refDate.getUTCFullYear();
    const m = refDate.getUTCMonth() + 1;
    const mKey = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}`;
    const b = db.monthly[mKey];
    monthly.push({
      key: mKey,
      label: `${monthNames[m - 1]} ${String(y).slice(-2)}`,
      uniqueVisitors: b ? b.uniqueVisitorIds.length : 0,
      totalVisits: b ? b.totalVisits : 0,
      pageViews: b ? b.pageViews : 0,
    });
  }

  // Pages les plus consultées
  const totalPageViewsSum = Object.values(db.pages).reduce((acc, p) => acc + p.views, 0);
  const pageMap = new Map<string, { label: string; count: number; uniqueVisitors: number }>();
  for (const [pageKey, pageData] of Object.entries(db.pages)) {
    pageMap.set(pageKey, {
      label: PAGE_LABELS[pageKey] || pageData.label || pageKey,
      count: pageData.views,
      uniqueVisitors: pageData.uniqueVisitorIds.length,
    });
  }

  return {
    generatedAt: new Date(now).toISOString(),
    timezone: TIMEZONE,
    onlineWindowSeconds: Math.round(ONLINE_WINDOW_MS / 1000),
    summary: {
      totalUniqueVisitors,
      totalVisits: db.totalVisitsAllTime,
      totalPageViews: db.totalPageViewsAllTime,
      onlineNow,
      todayUniqueVisitors: dayBucket ? dayBucket.uniqueVisitorIds.length : 0,
      todayVisits: dayBucket ? dayBucket.totalVisits : 0,
      weekUniqueVisitors: weekBucket ? weekBucket.uniqueVisitorIds.length : 0,
      weekVisits: weekBucket ? weekBucket.totalVisits : 0,
      monthUniqueVisitors: monthBucket ? monthBucket.uniqueVisitorIds.length : 0,
      monthVisits: monthBucket ? monthBucket.totalVisits : 0,
      newVisitorsTotal,
      returningVisitorsTotal,
      todayNewVisitors,
      todayReturningVisitors,
    },
    charts: {
      daily,
      weekly,
      monthly,
    },
    breakdowns: {
      countries: buildBreakdownList(countryMap, visitorList.length),
      devices: buildBreakdownList(deviceMap, visitorList.length),
      browsers: buildBreakdownList(browserMap, visitorList.length),
      topPages: buildBreakdownList(pageMap, totalPageViewsSum),
    },
  };
}

export function flushVisitorAnalyticsNow(): void {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  writeDbSyncNow();
}
