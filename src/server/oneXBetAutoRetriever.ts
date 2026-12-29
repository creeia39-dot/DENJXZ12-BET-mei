import { chromium } from 'playwright-core';
import { CouponItem, GeneratedCoupon, PredictionSessionCategory } from '../types';
import {
  detectChromiumExecutable,
  rotatingProxyManager,
  validateExternalSourceUrl,
} from './browserSourceService';
import { saveOneXBetAndroidRecord } from './oneXBetAndroidModule';
import {
  generateBookingCodesWithManageBetCodes,
  isManageBetCodesConfigured,
} from './manageBetCodesClient';

export interface AutoRetrieveAttemptResult {
  success: boolean;
  code?: string;
  codePariPesa?: string;
  remainingCredits?: number;
  errorCode?: string;
  sourceMethod:
    | 'DIRECT_LINEFEED_API'
    | 'MANAGE_BET_CODES'
    | 'RELAY_API'
    | 'PLAYWRIGHT_PROXY'
    | 'PLAYWRIGHT_DIRECT'
    | 'NONE';
  status:
    | 'OBTAINED'
    | 'GEO_OR_CLOUDFLARE_BLOCKED'
    | 'NO_MATCH_ON_BOOKMAKER'
    | 'UNAVAILABLE'
    | 'SKIPPED_EXISTING';
  diagnostic: string;
  proxyUsed?: string | null;
  checkedAt: string;
}

const ONEXBET_ALLOWLIST_HOSTS = [
  '1xbet.ci',
  '1xbet.cm',
  '1xbet.sn',
  '1xbet.mobi',
  '1xbet.com',
];
const CODE_PATTERN = /^[A-Z0-9]{4,14}$/;

function getRelayConfig(): { url: string; token: string } | null {
  const rawUrl = (process.env.ONEXBET_CODE_RELAY_URL || '').trim();
  if (!rawUrl) return null;
  return {
    url: rawUrl,
    token: (process.env.ONEXBET_CODE_RELAY_TOKEN || '').trim(),
  };
}

function normalizeTeam(name: string): string {
  return (name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchTeamsRough(a: string, b: string): boolean {
  const na = normalizeTeam(a);
  const nb = normalizeTeam(b);
  if (!na || !nb) return false;
  if (na.includes(nb) || nb.includes(na)) return true;
  const wordsA = na.split(' ').filter((w) => w.length >= 3);
  const wordsB = nb.split(' ').filter((w) => w.length >= 3);
  return wordsA.some((w) => wordsB.includes(w));
}

function inferMarketSelectorFromPick(selectedBet: string): {
  typeId: number;
  param: number;
} | null {
  const low = (selectedBet || '').toLowerCase();
  // Codes de marché standards 1xBet (1X2 / Double Chance / Total buts)
  if (/1x\b|ou nul.*dom|domicile ou nul/i.test(low)) return { typeId: 4, param: 0 };
  if (/x2\b|nul ou ext/i.test(low)) return { typeId: 6, param: 0 };
  if (/12\b/.test(low)) return { typeId: 5, param: 0 };
  if (/plus de 1\.5|over 1\.5/i.test(low)) return { typeId: 9, param: 1.5 };
  if (/plus de 2\.5|over 2\.5/i.test(low)) return { typeId: 9, param: 2.5 };
  if (/moins de 3\.5|under 3\.5/i.test(low)) return { typeId: 10, param: 3.5 };
  if (/moins de 4\.5|under 4\.5/i.test(low)) return { typeId: 10, param: 4.5 };
  if (/btts|les 2 équipes marquent|oui/i.test(low)) return { typeId: 180, param: 0 };
  if (/victoire.*1\b|\b1\b.*victoire|^\s*1\s*$/i.test(low)) return { typeId: 1, param: 0 };
  if (/match\s*nul|\bnul\b|^\s*x\s*$/i.test(low)) return { typeId: 2, param: 0 };
  if (/victoire.*2\b|\b2\b.*victoire|^\s*2\s*$/i.test(low)) return { typeId: 3, param: 0 };
  return null;
}

interface OneXBetCouponEventPayload {
  GameId: number;
  Type: number;
  Coef: number;
  Param: number;
  PlayerId: number;
  Kind: number;
}

function isJsonResponse(contentType: string, rawText: string): boolean {
  const trimmed = rawText.trim();
  if (!trimmed || trimmed.startsWith('<')) return false;
  return contentType.toLowerCase().includes('json') || trimmed.startsWith('{') || trimmed.startsWith('[');
}

/**
 * Flux direct HTTP inspiré de 1xbet.ci :
 * 1) GET /LineFeed/Web_SearchZip?text=<equipe>&limit=5&lng=fr&mode=4
 * 2) Association des cotes au format { GameId, Type, Coef, Param, PlayerId: 0, Kind: 1 }
 * 3) POST /dataservice/coupon/save avec { Events, Lng: "fr", UserId: 0, Vid: 0, CfView: 0 }
 * Utilise strictement la liste blanche des domaines miroirs 1xBet.
 */
async function attemptDirectOneXBetCiFlow(params: {
  sessionCategory: PredictionSessionCategory;
  coupon: GeneratedCoupon;
}): Promise<AutoRetrieveAttemptResult | null> {
  const { coupon, sessionCategory } = params;
  const checkedAt = new Date().toISOString();

  for (const host of ONEXBET_ALLOWLIST_HOSTS) {
    const baseUrl = `https://${host}`;
    const headers: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: 'application/json, text/plain, */*',
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Referer: `${baseUrl}/fr/line/football`,
    };

    const selections: OneXBetCouponEventPayload[] = [];
    let mirrorReachable = false;

    for (const item of coupon.items.slice(0, 6)) {
      const team1 = (item.match?.team1 || '').trim();
      const team2 = (item.match?.team2 || '').trim();
      if (!team1) continue;

      const searchEndpoints = [
        `${baseUrl}/LineFeed/Web_SearchZip?text=${encodeURIComponent(team1)}&limit=5&lng=fr&mode=4`,
        `${baseUrl}/service-api/LineFeed/Web_SearchZip?text=${encodeURIComponent(team1)}&limit=5&lng=fr&mode=4`,
      ];

      let matchedEvent: any = null;

      for (const ep of searchEndpoints) {
        try {
          const resp = await fetch(ep, {
            method: 'GET',
            headers,
            signal: AbortSignal.timeout(8000),
          });
          if (!resp.ok) continue;
          const rawText = await resp.text();
          if (!isJsonResponse(resp.headers.get('content-type') || '', rawText)) continue;

          const data = JSON.parse(rawText);
          const list: any[] = Array.isArray(data?.Value) ? data.Value : [];
          mirrorReachable = true;

          // Privilégier la correspondance exacte des deux équipes, sinon la 1ère rencontre valide
          const exactPair = list.find(
            (ev) =>
              ev?.I &&
              ev?.O1 &&
              ev?.O2 &&
              ((matchTeamsRough(team1, String(ev.O1)) && matchTeamsRough(team2, String(ev.O2))) ||
                (matchTeamsRough(team1, String(ev.O2)) && matchTeamsRough(team2, String(ev.O1))))
          );
          if (exactPair) {
            matchedEvent = exactPair;
            break;
          }
          const homeMatch = list.find(
            (ev) => ev?.I && ev?.O1 && ev?.O2 && matchTeamsRough(team1, String(ev.O1))
          );
          if (homeMatch && !team2) {
            matchedEvent = homeMatch;
            break;
          }
        } catch {
          // Essayer endpoint suivant
        }
      }

      if (!matchedEvent || !matchedEvent.I) continue;

      const oddsList: any[] = Array.isArray(matchedEvent.E) ? matchedEvent.E : [];
      const inferred = inferMarketSelectorFromPick(item.selectedBet);
      const foundOdd = inferred
        ? oddsList.find(
            (o) =>
              Number(o?.T) === inferred.typeId &&
              (inferred.param === 0 || Number(o?.P || 0) === inferred.param)
          )
        : oddsList.find((o) => Number(o?.T) === 1);

      if (foundOdd && foundOdd.C) {
        selections.push({
          GameId: Number(matchedEvent.I),
          Type: Number(foundOdd.T),
          Coef: Number(foundOdd.C),
          Param: Number(foundOdd.P || 0),
          PlayerId: 0,
          Kind: 1,
        });
      }
    }

    if (!mirrorReachable) {
      continue;
    }

    if (selections.length === 0) {
      return {
        success: false,
        sourceMethod: 'DIRECT_LINEFEED_API',
        status: 'NO_MATCH_ON_BOOKMAKER',
        diagnostic: `Flux ${host}/LineFeed/Web_SearchZip joignable, mais aucun événement correspondant n'a été trouvé pour ce coupon.`,
        checkedAt,
      };
    }

    const saveEndpoints = [
      `${baseUrl}/dataservice/coupon/save`,
      `${baseUrl}/service-api/BetSlip/SaveCoupon`,
      `${baseUrl}/BetSlip/SaveCoupon`,
    ];

    for (const saveUrl of saveEndpoints) {
      try {
        const resp = await fetch(saveUrl, {
          method: 'POST',
          headers,
          signal: AbortSignal.timeout(8000),
          body: JSON.stringify({
            Events: selections,
            Lng: 'fr',
            UserId: 0,
            Vid: 0,
            CfView: 0,
          }),
        });
        if (!resp.ok) continue;
        const rawText = await resp.text();
        if (!isJsonResponse(resp.headers.get('content-type') || '', rawText)) continue;

        const result: any = JSON.parse(rawText);
        const extractedCode = String(
          (result?.Success && result?.Value) || result?.CouponCode || ''
        )
          .trim()
          .toUpperCase();

        if (CODE_PATTERN.test(extractedCode)) {
          await saveOneXBetAndroidRecord({
            sessionCategory,
            title: coupon.title,
            items: coupon.items,
            rawShareInput: extractedCode,
            retrievalMethod: 'CLIPBOARD_EXTRACT',
            checkRemote: false,
          });

          return {
            success: true,
            code: extractedCode,
            sourceMethod: 'DIRECT_LINEFEED_API',
            status: 'OBTAINED',
            diagnostic: `Code coupon 1xBet ${extractedCode} généré directement via ${host} (${selections.length} sélection(s)).`,
            checkedAt,
          };
        }
      } catch {
        // Essayer l'endpoint de sauvegarde suivant
      }
    }
  }

  return null;
}

export function getAutoRetrieverConfigStatus() {
  const proxyDiag = rotatingProxyManager.getDiagnostics();
  const relay = getRelayConfig();
  const chromiumPath = detectChromiumExecutable();
  const manageBetCodesConfigured = isManageBetCodesConfigured();
  return {
    chromiumAvailable: Boolean(chromiumPath),
    proxyCount: proxyDiag.totalConfigured,
    healthyProxyCount: proxyDiag.healthyCount,
    relayConfigured: Boolean(relay),
    manageBetCodesConfigured,
    canBypassCloudBlock:
      manageBetCodesConfigured || proxyDiag.healthyCount > 0 || Boolean(relay),
    proxies: proxyDiag.proxies,
  };
}

/**
 * Tente de récupérer un vrai code de coupon 1xBet via :
 * 0) Manage Bet Codes (si configuré et crédit disponible)
 * 1) Un relais externe configuré (ONEXBET_CODE_RELAY_URL)
 * 2) Playwright + proxy résidentiel rotatif (SCRAPER_PROXY_LIST) / flux service-api 1xBet
 * Ne fabrique JAMAIS de faux code et ne place aucun pari.
 */
export async function attemptAutoRetrieveOneXBetCode(params: {
  sessionCategory: PredictionSessionCategory;
  coupon: GeneratedCoupon;
}): Promise<AutoRetrieveAttemptResult> {
  const checkedAt = new Date().toISOString();
  const { coupon, sessionCategory } = params;

  if (coupon.bookingCode1xBet && CODE_PATTERN.test(coupon.bookingCode1xBet.trim().toUpperCase())) {
    return {
      success: true,
      code: coupon.bookingCode1xBet.trim().toUpperCase(),
      sourceMethod: 'NONE',
      status: 'SKIPPED_EXISTING',
      diagnostic: `Un code réel 1xBet (${coupon.bookingCode1xBet}) est déjà attaché à ce ticket.`,
      checkedAt,
    };
  }

  if (!coupon.items || coupon.items.length === 0) {
    return {
      success: false,
      sourceMethod: 'NONE',
      status: 'UNAVAILABLE',
      diagnostic: 'Aucune sélection active dans ce coupon pour interroger 1xBet.',
      checkedAt,
    };
  }

  let mbcDiagnostic: string | null = null;
  let mbcErrorCode: string | undefined;
  let mbcRemainingCredits: number | undefined;

  // 0a. Flux HTTP direct 1xbet.ci (Web_SearchZip + dataservice/coupon/save)
  try {
    const directRes = await attemptDirectOneXBetCiFlow({
      sessionCategory,
      coupon,
    });
    if (directRes?.success && directRes.code) {
      return directRes;
    }
    if (directRes && directRes.status === 'NO_MATCH_ON_BOOKMAKER') {
      mbcDiagnostic = directRes.diagnostic;
    }
  } catch (err: any) {
    console.warn('[OneXBetAutoRetriever] Échec flux direct 1xbet.ci:', err?.message || err);
  }

  // 0b. API Officielle Manage Bet Codes (1xBet + PariPesa)
  if (isManageBetCodesConfigured()) {
    try {
      const mbcResult = await generateBookingCodesWithManageBetCodes({
        items: coupon.items,
        bookmakers: ['1xBet', 'PariPesa'],
      });
      mbcRemainingCredits = mbcResult.remainingCredits;
      mbcErrorCode = mbcResult.errorCode;

      if (mbcResult.success && (mbcResult.bookingCode1xBet || mbcResult.bookingCodePariPesa)) {
        const primaryCode = (
          mbcResult.bookingCode1xBet || mbcResult.bookingCodePariPesa || ''
        )
          .trim()
          .toUpperCase();

        if (mbcResult.bookingCode1xBet && CODE_PATTERN.test(mbcResult.bookingCode1xBet)) {
          await saveOneXBetAndroidRecord({
            sessionCategory,
            title: coupon.title,
            items: coupon.items,
            rawShareInput: mbcResult.bookingCode1xBet,
            retrievalMethod: 'CLIPBOARD_EXTRACT',
            checkRemote: false,
          });
        }

        return {
          success: true,
          code: primaryCode,
          codePariPesa: mbcResult.bookingCodePariPesa,
          remainingCredits: mbcResult.remainingCredits,
          sourceMethod: 'MANAGE_BET_CODES',
          status: 'OBTAINED',
          diagnostic: `Codes générés via Manage Bet Codes (${[
            mbcResult.bookingCode1xBet ? `1xBet: ${mbcResult.bookingCode1xBet}` : null,
            mbcResult.bookingCodePariPesa ? `PariPesa: ${mbcResult.bookingCodePariPesa}` : null,
          ]
            .filter(Boolean)
            .join(' · ')}).`,
          checkedAt,
        };
      }

      if (mbcResult.error) {
        mbcDiagnostic = mbcResult.error;
      }
    } catch (err: any) {
      mbcDiagnostic = err?.message || 'Erreur Manage Bet Codes.';
      console.warn('[OneXBetAutoRetriever] Échec Manage Bet Codes:', mbcDiagnostic);
    }
  }

  // 1. Relais externe autorisé (ex: pont Android / VPS en zone non bloquée)
  const relay = getRelayConfig();
  if (relay) {
    try {
      await validateExternalSourceUrl(relay.url);
      const relayRes = await fetch(relay.url, {
        method: 'POST',
        signal: AbortSignal.timeout(12000),
        headers: {
          'Content-Type': 'application/json',
          ...(relay.token ? { Authorization: `Bearer ${relay.token}` } : {}),
        },
        body: JSON.stringify({
          sessionCategory,
          title: coupon.title,
          totalOdds: coupon.totalOdds,
          items: coupon.items.map((it) => ({
            team1: it.match.team1,
            team2: it.match.team2,
            league: it.match.league,
            selectedBet: it.selectedBet,
            odd: it.odd,
          })),
        }),
      });
      if (relayRes.ok) {
        const data: any = await relayRes.json().catch(() => null);
        const rawCode = String(data?.shareCode || data?.bookingCode || data?.code || '')
          .trim()
          .toUpperCase();
        if (CODE_PATTERN.test(rawCode)) {
          await saveOneXBetAndroidRecord({
            sessionCategory,
            title: coupon.title,
            items: coupon.items,
            rawShareInput: rawCode,
            retrievalMethod: 'CLIPBOARD_EXTRACT',
            checkRemote: true,
          });
          return {
            success: true,
            code: rawCode,
            sourceMethod: 'RELAY_API',
            status: 'OBTAINED',
            diagnostic: `Code réel ${rawCode} récupéré automatiquement via le relais 1xBet.`,
            checkedAt,
          };
        }
      }
    } catch (err: any) {
      // Continuer vers Playwright
      console.warn('[OneXBetAutoRetriever] Échec relais:', err?.message || err);
    }
  }

  // 2. Playwright (avec proxy résidentiel rotatif si configuré, sinon test miroir direct service-api)
  const executablePath = detectChromiumExecutable();
  if (!executablePath) {
    return {
      success: false,
      sourceMethod: mbcDiagnostic ? 'MANAGE_BET_CODES' : 'NONE',
      status: 'UNAVAILABLE',
      errorCode: mbcErrorCode,
      remainingCredits: mbcRemainingCredits,
      diagnostic:
        mbcDiagnostic ||
        'Navigateur Playwright indisponible sur cet environnement et aucun relais configuré.',
      checkedAt,
    };
  }

  const proxyNode = rotatingProxyManager.getNextProxy();
  const attemptStart = Date.now();
  let browser: Awaited<ReturnType<typeof chromium.launch>> | null = null;

  try {
    browser = await chromium.launch({
      executablePath,
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
      ],
      proxy: proxyNode
        ? {
            server: proxyNode.server,
            username: proxyNode.username,
            password: proxyNode.password,
          }
        : undefined,
    });

    const context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      locale: 'fr-FR',
    });

    const page = await context.newPage();

    let activeMirrorDomain: string | null = null;
    let isHtmlGeoBlocked = false;
    let feedEvents: any[] = [];
    const feedSportId = sessionCategory === 'SEGA' ? 276 : 1;

    for (const host of ONEXBET_ALLOWLIST_HOSTS) {
      try {
        const targetUrl = `https://${host}/fr`;
        const resp = await page.goto(targetUrl, {
          waitUntil: 'domcontentloaded',
          timeout: 10000,
        });
        const finalUrl = page.url();
        const title = await page.title();
        const status = resp?.status() || 0;

        if (status >= 200 && status < 400 && !/just a moment|access denied/i.test(title)) {
          const blockedPage = finalUrl.includes('/block') || /restreint|blocked/i.test(title);
          // Même si la page HTML redirige vers /block en zone EU, /service-api/LineFeed reste souvent accessible
          const eventsPayload: any = await page.evaluate(
            async ({ domain, sportId }) => {
              const endpoints = [
                `https://${domain}/service-api/LineFeed/Get1x2_VZip?sports=${sportId}&count=100&lng=fr&mode=4`,
                `https://${domain}/LineFeed/Get1x2_VZip?sports=${sportId}&count=100&lng=fr&mode=4`,
              ];
              for (const ep of endpoints) {
                try {
                  const r = await fetch(ep, {
                    headers: {
                      Accept: 'application/json, text/plain, */*',
                      'X-Requested-With': 'XMLHttpRequest',
                    },
                    credentials: 'include',
                  });
                  if (!r.ok) continue;
                  const data = await r.json();
                  if (Array.isArray(data?.Value) && data.Value.length > 0) {
                    return data;
                  }
                } catch {
                  // continuer
                }
              }
              return null;
            },
            { domain: host, sportId: feedSportId }
          );

          if (Array.isArray(eventsPayload?.Value) && eventsPayload.Value.length > 0) {
            activeMirrorDomain = host;
            isHtmlGeoBlocked = blockedPage;
            feedEvents = eventsPayload.Value;
            break;
          }
        }
      } catch {
        // Essayer le domaine suivant
      }
    }

    if (!activeMirrorDomain) {
      if (proxyNode) {
        rotatingProxyManager.reportFailure(
          proxyNode.id,
          'Blocage Cloudflare/géo sur 1xBet via ce proxy'
        );
      }
      return {
        success: false,
        sourceMethod: proxyNode ? 'PLAYWRIGHT_PROXY' : 'PLAYWRIGHT_DIRECT',
        status: 'GEO_OR_CLOUDFLARE_BLOCKED',
        errorCode: mbcErrorCode,
        remainingCredits: mbcRemainingCredits,
        proxyUsed: proxyNode?.maskedLabel || null,
        diagnostic:
          mbcDiagnostic ||
          (proxyNode
            ? `Le proxy (${proxyNode.maskedLabel}) a été bloqué par Cloudflare ou la restriction géographique de 1xBet.`
            : `1xBet bloque l’adresse IP cloud pour la génération de coupon. Rechargez Manage Bet Codes ou configurez SCRAPER_PROXY_LIST / ONEXBET_CODE_RELAY_URL.`),
        checkedAt,
      };
    }

    const matchedEventsPayload: Array<{ GameId: number; Type: number; Param: number; Coef: number }> = [];

    for (const item of coupon.items.slice(0, 5)) {
      const ev = feedEvents.find(
        (e) =>
          matchTeamsRough(item.match.team1, String(e?.O1 || e?.O1E || '')) &&
          matchTeamsRough(item.match.team2, String(e?.O2 || e?.O2E || ''))
      );
      if (!ev || !ev.I) continue;

      const inferred = inferMarketSelectorFromPick(item.selectedBet);
      const oddsList: any[] = Array.isArray(ev.E) ? ev.E : [];
      const foundOdd = inferred
        ? oddsList.find(
            (o) =>
              Number(o?.T) === inferred.typeId &&
              (inferred.param === 0 || Number(o?.P || 0) === inferred.param)
          )
        : oddsList[0];

      if (foundOdd && foundOdd.C) {
        matchedEventsPayload.push({
          GameId: Number(ev.I),
          Type: Number(foundOdd.T),
          Param: Number(foundOdd.P || 0),
          Coef: Number(foundOdd.C),
        });
      }
    }

    if (matchedEventsPayload.length === 0) {
      if (proxyNode) {
        rotatingProxyManager.reportSuccess(proxyNode.id, Date.now() - attemptStart);
      }
      return {
        success: false,
        sourceMethod: proxyNode ? 'PLAYWRIGHT_PROXY' : 'PLAYWRIGHT_DIRECT',
        status: 'NO_MATCH_ON_BOOKMAKER',
        errorCode: mbcErrorCode,
        remainingCredits: mbcRemainingCredits,
        proxyUsed: proxyNode?.maskedLabel || null,
        diagnostic:
          mbcDiagnostic ||
          `Flux ${activeMirrorDomain} joignable (${feedEvents.length} matchs en ligne), mais aucune correspondance directe pour ce panier.`,
        checkedAt,
      };
    }

    // Si la page web principale est en /block géo sans proxy résidentiel, 1xBet refuse la création de ticket
    const saveResponse: any = await page.evaluate(
      async ({ domain, events }) => {
        const endpoints = [
          `https://${domain}/dataservice/coupon/save`,
          `https://${domain}/service-api/BetSlip/SaveCoupon`,
          `https://${domain}/BetSlip/SaveCoupon`,
        ];
        for (const ep of endpoints) {
          try {
            const r = await fetch(ep, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json, text/plain, */*',
                'X-Requested-With': 'XMLHttpRequest',
              },
              credentials: 'include',
              body: JSON.stringify({
                Events: events.map((ev) => ({
                  GameId: ev.GameId,
                  Type: ev.Type,
                  Coef: ev.Coef,
                  Param: ev.Param,
                  PlayerId: 0,
                  Kind: 1,
                })),
                Lng: 'fr',
                UserId: 0,
                Vid: 0,
                CfView: 0,
              }),
            });
            if (!r.ok) continue;
            const ct = r.headers.get('content-type') || '';
            if (!ct.includes('json')) continue;
            return { ok: true, data: await r.json() };
          } catch {
            // essayer le suivant
          }
        }
        return { ok: false, status: 404 };
      },
      { domain: activeMirrorDomain, events: matchedEventsPayload }
    );

    const extractedCode = String(
      saveResponse?.data?.Value || saveResponse?.data?.CouponCode || saveResponse?.data?.code || ''
    )
      .trim()
      .toUpperCase();

    if (saveResponse?.ok && CODE_PATTERN.test(extractedCode)) {
      if (proxyNode) {
        rotatingProxyManager.reportSuccess(proxyNode.id, Date.now() - attemptStart);
      }
      await saveOneXBetAndroidRecord({
        sessionCategory,
        title: coupon.title,
        items: coupon.items,
        rawShareInput: extractedCode,
        retrievalMethod: 'CLIPBOARD_EXTRACT',
        checkRemote: false,
      });
      return {
        success: true,
        code: extractedCode,
        sourceMethod: proxyNode ? 'PLAYWRIGHT_PROXY' : 'PLAYWRIGHT_DIRECT',
        status: 'OBTAINED',
        proxyUsed: proxyNode?.maskedLabel || null,
        diagnostic: `Vrai code 1xBet ${extractedCode} généré et confirmé par ${activeMirrorDomain} (${matchedEventsPayload.length} sélection(s)).`,
        checkedAt,
      };
    }

    return {
      success: false,
      sourceMethod: proxyNode ? 'PLAYWRIGHT_PROXY' : 'PLAYWRIGHT_DIRECT',
      status: isHtmlGeoBlocked ? 'GEO_OR_CLOUDFLARE_BLOCKED' : 'UNAVAILABLE',
      errorCode: mbcErrorCode,
      remainingCredits: mbcRemainingCredits,
      proxyUsed: proxyNode?.maskedLabel || null,
      diagnostic:
        mbcDiagnostic ||
        `${matchedEventsPayload.length} match(s) trouvés en direct sur ${activeMirrorDomain}, mais l’émission de coupon 1xBet est restreinte depuis cette IP serveur (/block). Rechargez Manage Bet Codes ou configurez un proxy/relais.`,
      checkedAt,
    };
  } catch (err: any) {
    if (proxyNode) {
      rotatingProxyManager.reportFailure(proxyNode.id, err?.message || 'Erreur Playwright');
    }
    return {
      success: false,
      sourceMethod: proxyNode ? 'PLAYWRIGHT_PROXY' : 'PLAYWRIGHT_DIRECT',
      status: 'UNAVAILABLE',
      proxyUsed: proxyNode?.maskedLabel || null,
      diagnostic: `Erreur Playwright lors de l’accès 1xBet : ${err?.message || 'Timeout'}`,
      checkedAt,
    };
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}
