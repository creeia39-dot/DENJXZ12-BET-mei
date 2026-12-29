import fs from 'fs';
import path from 'path';
import { Resvg } from '@resvg/resvg-js';
import { CouponItem, GeneratedCoupon, TelegramMatchOutcome } from '../types';
import { getClubLogo } from '../utils/clubLogos';

export interface EvaluatedCouponItem {
  item: CouponItem;
  status: TelegramMatchOutcome;
  statusLabel: string;
  scoreLabel?: string;
}

export interface PosterBuildOptions {
  coupon: GeneratedCoupon;
  mode: 'COUPON' | 'RESULT';
  evaluatedItems: EvaluatedCouponItem[];
  summaryStatus: TelegramMatchOutcome;
  channelUrl?: string;
  ticketNumber: string;
  slotBannerText?: string;
}

const FONT_BASENAMES = [
  {
    file: 'NotoSans-Regular.ttf',
    sys: '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
  },
  {
    file: 'NotoSans-Bold.ttf',
    sys: '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
  },
  {
    file: 'JetBrainsMono-Bold.ttf',
    sys: '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Bold.ttf',
  },
];

function getAvailableFontFiles(): string[] {
  const cwd = process.cwd();
  const resolved: string[] = [];

  for (const entry of FONT_BASENAMES) {
    const candidates = [
      path.resolve(cwd, 'dist', 'fonts', entry.file),
      path.resolve(cwd, 'public', 'fonts', entry.file),
      entry.sys,
    ];
    const found = candidates.find((p) => {
      try {
        return fs.existsSync(p);
      } catch {
        return false;
      }
    });
    if (found) resolved.push(found);
  }

  if (resolved.length === 0) {
    const fallbackSys = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
    try {
      if (fs.existsSync(fallbackSys)) resolved.push(fallbackSys);
    } catch {
      // ignore
    }
  }

  return resolved;
}

function escapeXml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function clipText(str: string, maxChars: number): string {
  const clean = (str || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(2, maxChars - 1))}…`;
}

function getTeamMonogram(name: string): string {
  const parts = (name || 'EQ')
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (parts[0] || 'EQ').slice(0, 3).toUpperCase();
}

// Cache mémoire des logos téléchargés pour éviter des requêtes répétitives
const logoCache = new Map<string, { dataUri: string | null; expiresAt: number }>();

function isSafeRemoteImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function fetchOfficialLogoDataUri(url?: string | null): Promise<string | null> {
  if (!url || !isSafeRemoteImageUrl(url)) return null;

  const cached = logoCache.get(url);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.dataUri;
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; DENJXZ12Bot/1.0)',
        Accept: 'image/png,image/jpeg,image/svg+xml,image/*',
      },
    });
    clearTimeout(timeout);

    if (!res.ok) {
      logoCache.set(url, { dataUri: null, expiresAt: Date.now() + 10 * 60 * 1000 });
      return null;
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    // Resvg ne décode pas les images data:image/webp dans les SVG <image>
    if (!contentType.startsWith('image/') || contentType.includes('webp')) {
      logoCache.set(url, { dataUri: null, expiresAt: Date.now() + 10 * 60 * 1000 });
      return null;
    }

    const arrayBuf = await res.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > 1_500_000) {
      logoCache.set(url, { dataUri: null, expiresAt: Date.now() + 10 * 60 * 1000 });
      return null;
    }

    const mime = contentType.split(';')[0].trim();
    const base64 = Buffer.from(arrayBuf).toString('base64');
    const dataUri = `data:${mime};base64,${base64}`;
    logoCache.set(url, { dataUri, expiresAt: Date.now() + 60 * 60 * 1000 });
    return dataUri;
  } catch {
    logoCache.set(url, { dataUri: null, expiresAt: Date.now() + 5 * 60 * 1000 });
    return null;
  }
}

function renderStatusSvgBadge(
  status: TelegramMatchOutcome,
  x: number,
  y: number,
  lightMode: boolean = false
): string {
  const w = 152;
  const h = 34;

  let bg = lightMode ? '#EFF6FF' : '#1E1E24';
  let stroke = lightMode ? '#60A5FA' : '#3F3F46';
  let textColor = lightMode ? '#0F2957' : '#E4E4E7';
  let label = 'EN ATTENTE';
  let iconSvg = lightMode
    ? `
      <circle cx="${x + 18}" cy="${y + 17}" r="8" fill="none" stroke="#1D4ED8" stroke-width="2" />
      <path d="M${x + 18} ${y + 12.5} V${y + 17.5} L${x + 21.5} ${y + 19.5}" stroke="#1D4ED8" stroke-width="2" fill="none" stroke-linecap="round" />
    `
    : `<circle cx="${x + 18}" cy="${y + 17}" r="4.5" fill="#94A3B8" />`;

  if (status === 'VALIDÉ') {
    bg = lightMode ? '#DCFCE7' : 'rgba(34, 255, 68, 0.14)';
    stroke = lightMode ? '#16A34A' : '#22FF44';
    textColor = lightMode ? '#14532D' : '#4ADE80';
    label = 'GAGNÉ';
    iconSvg = `
      <circle cx="${x + 18}" cy="${y + 17}" r="8.5" fill="#22FF44" />
      <path d="M${x + 14} ${y + 17.5} L${x + 17} ${y + 20.5} L${x + 22.5} ${y + 14}" stroke="#031206" stroke-width="2.3" fill="none" stroke-linecap="round" stroke-linejoin="round" />
    `;
  } else if (status === 'PERDU') {
    bg = lightMode ? '#FEE2E2' : 'rgba(220, 38, 38, 0.18)';
    stroke = '#EF4444';
    textColor = lightMode ? '#991B1B' : '#F87171';
    label = 'PERDU';
    iconSvg = `
      <circle cx="${x + 18}" cy="${y + 17}" r="8" fill="#EF4444" />
      <path d="M${x + 14.5} ${y + 13.5} L${x + 21.5} ${y + 20.5} M${x + 21.5} ${y + 13.5} L${x + 14.5} ${y + 20.5}" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round" />
    `;
  } else if (status === 'EN_COURS') {
    bg = lightMode ? '#DBEAFE' : 'rgba(245, 158, 11, 0.16)';
    stroke = lightMode ? '#2563EB' : '#F59E0B';
    textColor = lightMode ? '#1E3A8A' : '#FBBF24';
    label = 'EN ATTENTE';
    iconSvg = `
      <circle cx="${x + 18}" cy="${y + 17}" r="8" fill="none" stroke="${lightMode ? '#1D4ED8' : '#FBBF24'}" stroke-width="2" />
      <path d="M${x + 18} ${y + 13} V${y + 17.5} L${x + 21} ${y + 19.5}" stroke="${lightMode ? '#1D4ED8' : '#FBBF24'}" stroke-width="2" fill="none" stroke-linecap="round" />
    `;
  } else if (status === 'ANNULÉ') {
    bg = lightMode ? '#F1F5F9' : 'rgba(161, 161, 170, 0.16)';
    stroke = lightMode ? '#94A3B8' : '#A1A1AA';
    textColor = lightMode ? '#475569' : '#D4D4D8';
    label = 'ANNULÉ';
    iconSvg = `
      <circle cx="${x + 18}" cy="${y + 17}" r="7.5" fill="none" stroke="${lightMode ? '#64748B' : '#D4D4D8'}" stroke-width="2" />
      <line x1="${x + 13.5}" y1="${y + 17}" x2="${x + 22.5}" y2="${y + 17}" stroke="${lightMode ? '#64748B' : '#D4D4D8'}" stroke-width="2" stroke-linecap="round" />
    `;
  }

  return `
    <g>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${bg}" stroke="${stroke}" stroke-width="1.4" />
      ${iconSvg}
      <text x="${x + 34}" y="${y + 22}" fill="${textColor}" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="12.5" font-weight="700" letter-spacing="0.5">${label}</text>
    </g>
  `;
}

function renderTeamLogoSlot(
  cx: number,
  cy: number,
  radius: number,
  teamName: string,
  dataUri: string | null,
  clipId: string,
  ringStroke: string = '#32323B',
  lightMode: boolean = false
): string {
  if (dataUri) {
    const imgSize = radius * 1.55;
    return `
      <g>
        <circle cx="${cx}" cy="${cy}" r="${radius}" fill="${lightMode ? '#FFFFFF' : '#0F1410'}" stroke="${ringStroke}" stroke-width="1.8" />
        <circle cx="${cx}" cy="${cy}" r="${radius - 4}" fill="#FFFFFF" fill-opacity="0.98" />
        <defs>
          <clipPath id="${clipId}">
            <circle cx="${cx}" cy="${cy}" r="${radius - 4}" />
          </clipPath>
        </defs>
        <image href="${escapeXml(dataUri)}" x="${cx - imgSize / 2}" y="${cy - imgSize / 2}" width="${imgSize}" height="${imgSize}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${clipId})" />
      </g>
    `;
  }

  const monogram = escapeXml(getTeamMonogram(teamName));
  return `
    <g>
      <circle cx="${cx}" cy="${cy}" r="${radius}" fill="${lightMode ? '#E2E8F0' : '#141816'}" stroke="${ringStroke}" stroke-width="1.6" />
      <text x="${cx}" y="${cy + 5}" text-anchor="middle" fill="${lightMode ? '#0F2957' : '#F4F4F5'}" font-family="JetBrains Mono, DejaVu Sans, monospace" font-size="14" font-weight="700">${monogram}</text>
    </g>
  `;
}

const NATION_FLAG_ISO_MAP: Record<string, string> = {
  france: 'fr',
  bresil: 'br',
  brazil: 'br',
  argentine: 'ar',
  argentina: 'ar',
  espagne: 'es',
  spain: 'es',
  angleterre: 'gb-eng',
  england: 'gb-eng',
  allemagne: 'de',
  germany: 'de',
  portugal: 'pt',
  italie: 'it',
  italy: 'it',
  'pays-bas': 'nl',
  'pays bas': 'nl',
  netherlands: 'nl',
  hollande: 'nl',
  belgique: 'be',
  belgium: 'be',
  croatie: 'hr',
  croatia: 'hr',
  uruguay: 'uy',
  colombie: 'co',
  colombia: 'co',
  maroc: 'ma',
  morocco: 'ma',
  senegal: 'sn',
  cameroun: 'cm',
  cameroon: 'cm',
  "cote d'ivoire": 'ci',
  'cote divoire': 'ci',
  'ivory coast': 'ci',
  nigeria: 'ng',
  egypte: 'eg',
  egypt: 'eg',
  algerie: 'dz',
  algeria: 'dz',
  tunisie: 'tn',
  tunisia: 'tn',
  ghana: 'gh',
  mexique: 'mx',
  mexico: 'mx',
  usa: 'us',
  'etats-unis': 'us',
  'etats unis': 'us',
  'united states': 'us',
  canada: 'ca',
  japon: 'jp',
  japan: 'jp',
  'coree du sud': 'kr',
  'south korea': 'kr',
  'coree du nord': 'kp',
  'north korea': 'kp',
  australie: 'au',
  australia: 'au',
  'nouvelle-zelande': 'nz',
  'nouvelle zelande': 'nz',
  'new zealand': 'nz',
  suisse: 'ch',
  switzerland: 'ch',
  danemark: 'dk',
  denmark: 'dk',
  pologne: 'pl',
  poland: 'pl',
  turquie: 'tr',
  turkey: 'tr',
  turkiye: 'tr',
  autriche: 'at',
  austria: 'at',
  serbie: 'rs',
  serbia: 'rs',
  suede: 'se',
  sweden: 'se',
  norvege: 'no',
  norway: 'no',
  chili: 'cl',
  chile: 'cl',
  perou: 'pe',
  peru: 'pe',
  equateur: 'ec',
  ecuador: 'ec',
  paraguay: 'py',
  bolivie: 'bo',
  bolivia: 'bo',
  venezuela: 've',
  panama: 'pa',
  'costa rica': 'cr',
  jamaique: 'jm',
  jamaica: 'jm',
  honduras: 'hn',
  haiti: 'ht',
  'arabie saoudite': 'sa',
  'saudi arabia': 'sa',
  'emirats arabes unis': 'ae',
  'emirats arabes': 'ae',
  'united arab emirates': 'ae',
  uae: 'ae',
  eau: 'ae',
  qatar: 'qa',
  irak: 'iq',
  iraq: 'iq',
  oman: 'om',
  bahrein: 'bh',
  bahrain: 'bh',
  koweit: 'kw',
  kuwait: 'kw',
  jordanie: 'jo',
  jordan: 'jo',
  syrie: 'sy',
  syria: 'sy',
  liban: 'lb',
  lebanon: 'lb',
  palestine: 'ps',
  ouzbekistan: 'uz',
  uzbekistan: 'uz',
  iran: 'ir',
  mongolie: 'mn',
  mongolia: 'mn',
  inde: 'in',
  india: 'in',
  chine: 'cn',
  china: 'cn',
  thailande: 'th',
  thailand: 'th',
  vietnam: 'vn',
  indonesie: 'id',
  indonesia: 'id',
  malaisie: 'my',
  malaysia: 'my',
  singapour: 'sg',
  singapore: 'sg',
  philippines: 'ph',
  ukraine: 'ua',
  grece: 'gr',
  greece: 'gr',
  ecosse: 'gb-sct',
  scotland: 'gb-sct',
  'pays de galles': 'gb-wls',
  wales: 'gb-wls',
  irlande: 'ie',
  ireland: 'ie',
  'irlande du nord': 'gb-nir',
  'northern ireland': 'gb-nir',
  islande: 'is',
  iceland: 'is',
  hongrie: 'hu',
  hungary: 'hu',
  roumanie: 'ro',
  romania: 'ro',
  slovaquie: 'sk',
  slovakia: 'sk',
  slovenie: 'si',
  slovenia: 'si',
  'republique tcheque': 'cz',
  tchequie: 'cz',
  czechia: 'cz',
  'czech republic': 'cz',
  bosnie: 'ba',
  'bosnie-herzegovine': 'ba',
  bosnia: 'ba',
  bulgarie: 'bg',
  bulgaria: 'bg',
  georgie: 'ge',
  georgia: 'ge',
  finlande: 'fi',
  finland: 'fi',
  albanie: 'al',
  albania: 'al',
  'macedoine du nord': 'mk',
  'north macedonia': 'mk',
  montenegro: 'me',
  russie: 'ru',
  russia: 'ru',
  israel: 'il',
  armenie: 'am',
  armenia: 'am',
  azerbaidjan: 'az',
  azerbaijan: 'az',
  kazakhstan: 'kz',
  bielorussie: 'by',
  belarus: 'by',
  lituanie: 'lt',
  lithuania: 'lt',
  lettonie: 'lv',
  latvia: 'lv',
  estonie: 'ee',
  estonia: 'ee',
  luxembourg: 'lu',
  chypre: 'cy',
  cyprus: 'cy',
  malte: 'mt',
  malta: 'mt',
  mali: 'ml',
  guinee: 'gn',
  guinea: 'gn',
  'burkina faso': 'bf',
  gabon: 'ga',
  zambie: 'zm',
  zambia: 'zm',
  angola: 'ao',
  'cap-vert': 'cv',
  'cap vert': 'cv',
  'cape verde': 'cv',
  madagascar: 'mg',
  mozambique: 'mz',
  tanzanie: 'tz',
  tanzania: 'tz',
  ouganda: 'ug',
  uganda: 'ug',
  kenya: 'ke',
  benin: 'bj',
  togo: 'tg',
  congo: 'cg',
  'rd congo': 'cd',
  'dr congo': 'cd',
  'republique democratique du congo': 'cd',
  'afrique du sud': 'za',
  'south africa': 'za',
};

function normalizeLookupKey(name: string): string {
  return (name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function getNationFlagPngFallback(teamName: string): string | null {
  const clean = normalizeLookupKey(teamName);
  const iso = NATION_FLAG_ISO_MAP[clean];
  return iso ? `https://flagcdn.com/w160/${iso}.png` : null;
}

const espnLogoSearchCache = new Map<string, { url: string | null; expiresAt: number }>();
const ESPN_EXCLUDED_TEAM_RE = /(u\d{2}|\bii\b|\bb\b|women|fem|femin|amateurs|lyonnes|reserves)/i;

function buildEspnSearchQueries(teamName: string): string[] {
  const base = (teamName || '')
    .replace(/\(.*?\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base) return [];

  const queries = new Set<string>([base]);
  const normalized = base
    .replace(/\bUtd\b/gi, 'United')
    .replace(/\bNE\b/g, 'North End')
    .replace(/\bSt\.?\b/gi, 'Saint')
    .replace(/^Al-/i, 'Al ');
  if (normalized !== base) queries.add(normalized);

  const stripped = normalized
    .replace(/^(Olympique de|Olympique|AS|FC|FK|CF|SC|AC|RC|OGC|AJ|CD|UD|SD|CA)\s+/i, '')
    .replace(/\s+(Riyad|Baku|Jeddah|Doha|Dubai|FC|CF|FK|SC)$/i, '')
    .trim();
  if (stripped.length >= 3 && stripped !== normalized) queries.add(stripped);

  return Array.from(queries).slice(0, 3);
}

async function searchEspnTeamLogoUrl(teamName: string): Promise<string | null> {
  const cacheKey = normalizeLookupKey(teamName);
  if (!cacheKey) return null;

  const cached = espnLogoSearchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }

  const queries = buildEspnSearchQueries(teamName);
  for (const query of queries) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const searchUrl = `https://site.web.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(
        query
      )}&limit=5&type=team&sport=soccer`;
      const res = await fetch(searchUrl, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; DENJXZ12Bot/1.0)',
          Accept: 'application/json',
        },
      });
      clearTimeout(timeout);
      if (!res.ok) continue;

      const data = (await res.json()) as {
        items?: Array<{ id?: string; displayName?: string; images?: Array<{ url?: string }> }>;
      };
      const items = Array.isArray(data?.items) ? data.items : [];
      const validItem =
        items.find((it) => it.displayName && !ESPN_EXCLUDED_TEAM_RE.test(it.displayName)) ||
        items[0];
      if (!validItem) continue;

      const logoUrl =
        validItem.images?.[0]?.url ||
        (validItem.id ? `https://a.espncdn.com/i/teamlogos/soccer/500/${validItem.id}.png` : null);
      if (logoUrl && isSafeRemoteImageUrl(logoUrl)) {
        espnLogoSearchCache.set(cacheKey, {
          url: logoUrl,
          expiresAt: Date.now() + 6 * 60 * 60 * 1000,
        });
        return logoUrl;
      }
    } catch {
      // ignore and try next query
    }
  }

  espnLogoSearchCache.set(cacheKey, {
    url: null,
    expiresAt: Date.now() + 20 * 60 * 1000,
  });
  return null;
}

async function resolveTeamLogoDataUri(
  teamName: string,
  directLogo?: string
): Promise<string | null> {
  const candidates: string[] = [];
  if (directLogo) candidates.push(directLogo);

  const clubLogo = getClubLogo(teamName);
  if (clubLogo && !candidates.includes(clubLogo)) candidates.push(clubLogo);

  const flagLogo = getNationFlagPngFallback(teamName);
  if (flagLogo && !candidates.includes(flagLogo)) candidates.push(flagLogo);

  for (const candidateUrl of candidates) {
    const uri = await fetchOfficialLogoDataUri(candidateUrl);
    if (uri) return uri;
  }

  const espnUrl = await searchEspnTeamLogoUrl(teamName);
  if (espnUrl && !candidates.includes(espnUrl)) {
    const uri = await fetchOfficialLogoDataUri(espnUrl);
    if (uri) return uri;
  }

  return null;
}

export async function generateTelegramPosterPng(
  options: PosterBuildOptions
): Promise<{ pngBuffer: Buffer; width: number; height: number }> {
  const {
    coupon,
    mode,
    evaluatedItems,
    summaryStatus,
    channelUrl = 'https://t.me/denjxz15',
    ticketNumber,
  } = options;

  // Récupération parallèle des véritables logos officiels (club, drapeau nation, ou recherche ESPN PNG)
  const logosResolved = await Promise.all(
    evaluatedItems.map(async (ev) => {
      const [uri1, uri2] = await Promise.all([
        resolveTeamLogoDataUri(ev.item.match.team1, ev.item.match.team1Logo),
        resolveTeamLogoDataUri(ev.item.match.team2, ev.item.match.team2Logo),
      ]);
      return { uri1, uri2 };
    })
  );

  const isResultMode = mode === 'RESULT';
  const isCouponValidated = isResultMode && summaryStatus === 'VALIDÉ';
  const isCouponLostOrCancelled =
    isResultMode && (summaryStatus === 'PERDU' || summaryStatus === 'ANNULÉ');
  const isPendingTheme = !isCouponValidated && !isCouponLostOrCancelled;

  const width = 1080;
  const code1x = coupon.bookingCode1xBet || (coupon.bookmaker === '1xBet' ? coupon.bookingCode : '');
  const codePP = coupon.bookingCodePariPesa || (coupon.bookmaker === 'PariPesa' ? coupon.bookingCode : '');

  const detectSessionForPoster = (): 'FOOTBALL' | 'FIFA' | 'SEGA' => {
    if (coupon.sessionCategory === 'SEGA' || coupon.id.startsWith('coupon-sega-') || coupon.categoryKey === 'SEGA') {
      return 'SEGA';
    }
    if (coupon.sessionCategory === 'FIFA' || coupon.id.startsWith('coupon-fifa-') || coupon.categoryKey === 'FIFA') {
      return 'FIFA';
    }
    return 'FOOTBALL';
  };
  const posterSession = detectSessionForPoster();
  const sessionDisplayTag =
    posterSession === 'SEGA'
      ? 'SEGA FOOTBALL · SÉLECTION IA'
      : posterSession === 'FIFA'
      ? 'FIFA FOOTBALL · SÉLECTION IA'
      : 'FOOTBALL RÉEL · SÉLECTION IA';

  const cleanSubBanner = (() => {
    const raw = (options.slotBannerText || '').trim();
    if (!raw) return sessionDisplayTag;
    const upper = raw.toUpperCase();
    if (
      upper.includes('FOOTBALL RÉEL') ||
      upper.includes('COUPON DU JOUR') ||
      upper.includes('JEUX VIRTUELS') ||
      upper.includes('SEGA') ||
      upper.includes('FIFA')
    ) {
      return clipText(upper, 40);
    }
    return `${posterSession === 'FOOTBALL' ? 'FOOTBALL RÉEL' : posterSession} · ${clipText(upper, 32)}`;
  })();

  const formatCenteredScore = (rawScore?: string): string => {
    if (!rawScore) return '— : —';
    const m = /(\d+)\s*[-:]\s*(\d+)/.exec(rawScore);
    if (m) return `${m[1]} : ${m[2]}`;
    return clipText(rawScore, 9);
  };

  if (isPendingTheme) {
    const marginX = 36;
    const innerW = width - marginX * 2;
    const headerH = 174;
    const cardH = 180;
    const cardGap = 16;
    const summaryBarH = 110;
    const pillsRowH = 56;
    const footerH = 74;

    const cardsCount = Math.max(1, evaluatedItems.length);
    const totalHeight =
      headerH +
      cardsCount * (cardH + cardGap) +
      summaryBarH +
      pillsRowH +
      footerH +
      24;

    const dateLong = new Date().toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
    const dateCap = dateLong.charAt(0).toUpperCase() + dateLong.slice(1);
    const shortChannel = channelUrl.replace('https://', '').replace('http://', '');
    const subtitleText = cleanSubBanner;
    const statusBadgeText = 'EN ATTENTE';

    let cardsSvg = '';
    evaluatedItems.forEach((ev, idx) => {
      const y = headerH + idx * (cardH + cardGap);
      const { item, status, scoreLabel } = ev;
      const { uri1, uri2 } = logosResolved[idx] || { uri1: null, uri2: null };

      const leagueText = clipText((item.match.league || 'Football').toUpperCase(), 38);
      const dateTimeParts = [item.match.startDate || '', item.match.startTime || '']
        .filter(Boolean)
        .join(' ');
      const dateTimeText = dateTimeParts || 'Aujourd’hui';

      const team1Name = clipText(item.match.team1, 20);
      const team2Name = clipText(item.match.team2, 20);
      const t1FontSize =
        team1Name.length > 17 ? 17.5 : team1Name.length > 14 ? 20 : team1Name.length > 10 ? 23 : 26;
      const t2FontSize =
        team2Name.length > 17 ? 17.5 : team2Name.length > 14 ? 20 : team2Name.length > 10 ? 23 : 26;

      const oddText = Number(item.odd || 1).toFixed(2);
      const pronoText = clipText(item.selectedBet, scoreLabel ? 32 : 42);
      const pronoFontSize = pronoText.length > 34 ? 18 : 20;

      const boxW = 148;
      const boxH = 96;
      const boxX = width - marginX - boxW - 20;
      const boxY = y + 48;
      const dateClipped = clipText(dateTimeText, 18);
      const dateIconX = width - marginX - 42 - dateClipped.length * 9.2;

      cardsSvg += `
        <g>
          <rect x="${marginX - 2}" y="${y - 2}" width="${innerW + 4}" height="${cardH + 4}" rx="28" fill="none" stroke="#38BDF8" stroke-opacity="0.42" stroke-width="5" />
          <rect x="${marginX}" y="${y}" width="${innerW}" height="${cardH}" rx="26" fill="url(#pendingCardBg)" stroke="url(#pendingCardStroke)" stroke-width="2.6" />
          <line x1="${marginX + 28}" y1="${y + 2}" x2="${marginX + innerW - 28}" y2="${y + 2}" stroke="#FFFFFF" stroke-opacity="0.92" stroke-width="1.5" />

          <!-- Ligne 1 : Ligue & Date/Heure -->
          <circle cx="${marginX + 34}" cy="${y + 26}" r="11.5" fill="#0F2957" />
          <circle cx="${marginX + 34}" cy="${y + 26}" r="8.2" fill="#FFFFFF" />
          <polygon points="${marginX + 34},${y + 21} ${marginX + 38},${y + 24} ${marginX + 36.5},${y + 29} ${marginX + 31.5},${y + 29} ${marginX + 30},${y + 24}" fill="#0F2957" />
          <text x="${marginX + 54}" y="${y + 32}" fill="#0F2957" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="16" font-weight="700" letter-spacing="0.4">${escapeXml(leagueText)}</text>

          <!-- Date / Heure à droite -->
          <rect x="${Math.round(dateIconX)}" y="${y + 15}" width="17" height="16" rx="3" fill="none" stroke="#1D4ED8" stroke-width="1.8" />
          <line x1="${Math.round(dateIconX)}" y1="${y + 21}" x2="${Math.round(dateIconX) + 17}" y2="${y + 21}" stroke="#1D4ED8" stroke-width="1.6" />
          <text x="${width - marginX - 22}" y="${y + 30}" text-anchor="end" fill="#0F2957" font-family="JetBrains Mono, DejaVu Sans, monospace" font-size="15.5" font-weight="700">${escapeXml(dateClipped)}</text>

          <!-- Ligne 2 : Logos, Noms Équipes GRAND FORMAT, VS et Cote -->
          ${renderTeamLogoSlot(marginX + 58, y + 86, 31, item.match.team1, uri1, `p1-${idx}`, '#38BDF8', true)}
          <text x="${marginX + 102}" y="${y + 96}" fill="#020617" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="${t1FontSize}" font-weight="700">${escapeXml(team1Name)}</text>

          <!-- Badge central VS -->
          <rect x="410" y="${y + 63}" width="92" height="44" rx="14" fill="url(#pendingVsGrad)" stroke="#93C5FD" stroke-width="1.4" />
          <text x="456" y="${y + 93}" text-anchor="middle" fill="#FFFFFF" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="22" font-weight="700" letter-spacing="0.8">VS</text>

          <text x="768" y="${y + 96}" text-anchor="end" fill="#020617" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="${t2FontSize}" font-weight="700">${escapeXml(team2Name)}</text>
          ${renderTeamLogoSlot(810, y + 86, 31, item.match.team2, uri2, `p2-${idx}`, '#38BDF8', true)}

          <!-- Boîte chrome Cote individuelle GRAND FORMAT -->
          <rect x="${boxX}" y="${boxY}" width="${boxW}" height="${boxH}" rx="20" fill="url(#pendingOddBox)" stroke="#94A3B8" stroke-width="2" />
          <text x="${boxX + boxW / 2}" y="${boxY + 29}" text-anchor="middle" fill="#0F172A" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="17" font-weight="700">Cote</text>
          <text x="${boxX + boxW / 2}" y="${boxY + 78}" text-anchor="middle" fill="#15803D" font-family="JetBrains Mono, DejaVu Sans, monospace" font-size="38" font-weight="700">${oddText}</text>

          <!-- Ligne 3 : Icône cible + Pronostic GRAND FORMAT + Score Live -->
          <circle cx="${marginX + 36}" cy="${y + 148}" r="12" fill="none" stroke="#2563EB" stroke-width="2.2" />
          <circle cx="${marginX + 36}" cy="${y + 148}" r="7" fill="none" stroke="#38BDF8" stroke-width="1.8" />
          <circle cx="${marginX + 36}" cy="${y + 148}" r="2.8" fill="#1D4ED8" />
          <line x1="${marginX + 36}" y1="${y + 148}" x2="${marginX + 48}" y2="${y + 136}" stroke="#0F2957" stroke-width="2.2" stroke-linecap="round" />
          <text x="${marginX + 60}" y="${y + 155}" fill="#020617" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="${pronoFontSize}" font-weight="700">Pronostic : <tspan fill="#0F2957">${escapeXml(pronoText)}</tspan></text>

          ${
            scoreLabel
              ? `<text x="${boxX - 18}" y="${y + 155}" text-anchor="end" fill="#1D4ED8" font-family="JetBrains Mono, DejaVu Sans, monospace" font-size="19" font-weight="700">${escapeXml(status === 'EN_COURS' ? `Live ${scoreLabel}` : `Score ${scoreLabel}`)}</text>`
              : ''
          }
        </g>
      `;
    });

    const summaryY = headerH + cardsCount * (cardH + cardGap) + 4;
    const totalOddsVal = Number(coupon.totalOdds || 1).toFixed(2);
    const pillsY = summaryY + summaryBarH + 12;

    const upperBanner = (options.slotBannerText || '').toUpperCase();
    const sessionShortPill = upperBanner.includes('JEUX VIRTUELS')
      ? 'JEUX VIRTUELS'
      : upperBanner.includes('COUPON DU JOUR')
      ? 'COUPON DU JOUR'
      : posterSession === 'FIFA'
      ? 'JEUX VIRTUELS'
      : posterSession === 'SEGA'
      ? 'SESSION SEGA'
      : 'FOOTBALL RÉEL';

    const infoPills = [
      code1x ? { top: '1XBET · CODE', val: code1x } : { top: 'TICKET OFFICIEL', val: ticketNumber },
      codePP ? { top: 'PARIPESA · CODE', val: codePP } : { top: 'SESSION', val: sessionShortPill },
      { top: 'SÉLECTIONS', val: `${evaluatedItems.length} MATCH(S)` },
      { top: 'ANALYSE', val: 'DENJXZ12 IA' },
    ];

    const pillGap = 14;
    const pillW = Math.floor((innerW - pillGap * 3) / 4);
    let pillsSvg = '';
    infoPills.forEach((p, idx) => {
      const px = marginX + idx * (pillW + pillGap);
      pillsSvg += `
        <g>
          <rect x="${px}" y="${pillsY}" width="${pillW}" height="48" rx="18" fill="url(#pendingCardBg)" stroke="#60A5FA" stroke-width="1.8" />
          <text x="${px + pillW / 2}" y="${pillsY + 18}" text-anchor="middle" fill="#1E3A8A" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="11" font-weight="700" letter-spacing="0.4">${escapeXml(p.top)}</text>
          <text x="${px + pillW / 2}" y="${pillsY + 39}" text-anchor="middle" fill="#0F172A" font-family="JetBrains Mono, DejaVu Sans, monospace" font-size="16" font-weight="700">${escapeXml(clipText(p.val, 16))}</text>
        </g>
      `;
    });

    const footerY = totalHeight - 58;

    const pendingSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${totalHeight}" viewBox="0 0 ${width} ${totalHeight}">
      <defs>
        <linearGradient id="stadiumSkyPitch" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#3B82F6" />
          <stop offset="22%" stop-color="#93C5FD" />
          <stop offset="46%" stop-color="#E0F2FE" />
          <stop offset="72%" stop-color="#22C55E" />
          <stop offset="100%" stop-color="#15803D" />
        </linearGradient>
        <radialGradient id="skyHorizonGlow" cx="50%" cy="22%" r="65%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.92" />
          <stop offset="55%" stop-color="#BAE6FD" stop-opacity="0.45" />
          <stop offset="100%" stop-color="#2563EB" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="pitchCenterGlow" cx="50%" cy="76%" r="58%">
          <stop offset="0%" stop-color="#4ADE80" stop-opacity="0.65" />
          <stop offset="65%" stop-color="#16A34A" stop-opacity="0.25" />
          <stop offset="100%" stop-color="#052E16" stop-opacity="0.15" />
        </radialGradient>
        <linearGradient id="pendingCardBg" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.99" />
          <stop offset="55%" stop-color="#F8FAFC" stop-opacity="0.98" />
          <stop offset="100%" stop-color="#E2EEFF" stop-opacity="0.98" />
        </linearGradient>
        <linearGradient id="pendingCardStroke" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#38BDF8" />
          <stop offset="50%" stop-color="#2563EB" />
          <stop offset="100%" stop-color="#0EA5E9" />
        </linearGradient>
        <linearGradient id="pendingVsGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#38BDF8" />
          <stop offset="45%" stop-color="#1D4ED8" />
          <stop offset="100%" stop-color="#0F2957" />
        </linearGradient>
        <linearGradient id="pendingOddBox" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#FFFFFF" />
          <stop offset="55%" stop-color="#F1F5F9" />
          <stop offset="100%" stop-color="#CBD5E1" />
        </linearGradient>
        <linearGradient id="pendingTgPill" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#0F2957" />
          <stop offset="100%" stop-color="#1E40AF" />
        </linearGradient>
        <linearGradient id="pendingBannerGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#0B224D" />
          <stop offset="50%" stop-color="#1D4ED8" />
          <stop offset="100%" stop-color="#0B224D" />
        </linearGradient>
      </defs>

      <rect width="${width}" height="${totalHeight}" fill="url(#stadiumSkyPitch)" />
      <rect width="${width}" height="460" fill="url(#skyHorizonGlow)" />
      <rect x="0" y="340" width="${width}" height="${Math.max(300, totalHeight - 340)}" fill="url(#pitchCenterGlow)" />

      <line x1="0" y1="${totalHeight - 130}" x2="${width}" y2="${totalHeight - 130}" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="2" />
      <line x1="0" y1="${totalHeight - 78}" x2="${width}" y2="${totalHeight - 78}" stroke="#FFFFFF" stroke-opacity="0.18" stroke-width="2" />

      <!-- Ballon & sillage bleu en haut à gauche -->
      <path d="M24 128 Q90 120 175 68 Q130 132 52 146 Z" fill="#0EA5E9" fill-opacity="0.5" />
      <path d="M18 142 Q104 134 198 84 Q142 146 46 154 Z" fill="#2563EB" fill-opacity="0.45" />
      <circle cx="98" cy="78" r="49" fill="#FFFFFF" stroke="#0F2957" stroke-width="2.6" />
      <polygon points="98,56 115,68 108,88 88,88 81,68" fill="#0F2957" />
      <polygon points="98,30 112,36 106,48 90,48 84,36" fill="#1E3A8A" />
      <polygon points="55,64 67,56 74,69 64,81 52,76" fill="#1E3A8A" />
      <polygon points="141,64 129,56 122,69 132,81 144,76" fill="#1E3A8A" />
      <polygon points="73,117 86,107 94,116 87,124 76,122" fill="#1E3A8A" />
      <polygon points="123,117 110,107 102,116 109,124 120,122" fill="#1E3A8A" />

      <!-- Titre Marque DENJXZ12 BET -->
      <text x="172" y="66" fill="#0F172A" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="48" font-weight="700" letter-spacing="0.4">DENJXZ12 <tspan fill="#1D4ED8">BET</tspan></text>
      <text x="172" y="103" fill="#0F172A" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="21" font-weight="700">${escapeXml(clipText(subtitleText, 40))}</text>

      <!-- Date & Nombre de sélections -->
      <rect x="172" y="119" width="18" height="17" rx="3" fill="none" stroke="#1D4ED8" stroke-width="2" />
      <line x1="172" y1="125" x2="190" y2="125" stroke="#1D4ED8" stroke-width="1.8" />
      <text x="198" y="134" fill="#0F172A" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="17" font-weight="700">${escapeXml(dateCap)}  •  ${evaluatedItems.length} Sélection${evaluatedItems.length > 1 ? 's' : ''}</text>

      <!-- Pill EN ATTENTE / EN COURS (Haut Droit) -->
      <rect x="${width - marginX - 306}" y="22" width="306" height="54" rx="27" fill="url(#pendingCardBg)" stroke="#64748B" stroke-width="2.2" />
      <circle cx="${width - marginX - 268}" cy="49" r="16" fill="none" stroke="#0F2957" stroke-width="2.8" />
      <path d="M${width - marginX - 268} 39 V49 L${width - marginX - 261} 54" stroke="#0F2957" stroke-width="2.8" fill="none" stroke-linecap="round" />
      <text x="${width - marginX - 134}" y="58" text-anchor="middle" fill="#0F172A" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="25" font-weight="700" letter-spacing="0.6">${statusBadgeText}</text>

      <!-- Pill Telegram t.me/denjxz15 -->
      <rect x="${width - marginX - 278}" y="86" width="278" height="42" rx="21" fill="url(#pendingTgPill)" stroke="#60A5FA" stroke-width="1.6" />
      <circle cx="${width - marginX - 248}" cy="107" r="14" fill="#38BDF8" />
      <polygon points="${width - marginX - 255},107 ${width - marginX - 243},101 ${width - marginX - 246},113 ${width - marginX - 250},109" fill="#FFFFFF" />
      <text x="${width - marginX - 126}" y="114" text-anchor="middle" fill="#FFFFFF" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="18.5" font-weight="700">${escapeXml(shortChannel)}</text>

      <!-- Cartes Matchs -->
      ${cardsSvg}

      <!-- Barre Récapitulative EN ATTENTE / EN COURS -->
      <g>
        <rect x="${marginX - 2}" y="${summaryY - 2}" width="${innerW + 4}" height="${summaryBarH + 4}" rx="34" fill="none" stroke="#38BDF8" stroke-opacity="0.45" stroke-width="5" />
        <rect x="${marginX}" y="${summaryY}" width="${innerW}" height="${summaryBarH}" rx="32" fill="url(#pendingCardBg)" stroke="url(#pendingCardStroke)" stroke-width="2.6" />

        <circle cx="${marginX + 64}" cy="${summaryY + 55}" r="31" fill="#FFFFFF" stroke="#0F2957" stroke-width="2.2" />
        <polygon points="${marginX + 64},${summaryY + 41} ${marginX + 75},${summaryY + 49} ${marginX + 71},${summaryY + 62} ${marginX + 57},${summaryY + 62} ${marginX + 53},${summaryY + 49}" fill="#0F2957" />
        <text x="${marginX + 112}" y="${summaryY + 39}" fill="#0F2957" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="18" font-weight="700" letter-spacing="0.5">COTE TOTALE</text>
        <text x="${marginX + 112}" y="${summaryY + 89}" fill="#1D4ED8" font-family="JetBrains Mono, DejaVu Sans, monospace" font-size="46" font-weight="700">${totalOddsVal}</text>

        <line x1="${marginX + 372}" y1="${summaryY + 20}" x2="${marginX + 372}" y2="${summaryY + 90}" stroke="#94A3B8" stroke-width="2" />

        <circle cx="${marginX + 428}" cy="${summaryY + 55}" r="23" fill="none" stroke="#0F2957" stroke-width="3.4" />
        <path d="M${marginX + 428} ${summaryY + 42} V${summaryY + 55} L${marginX + 437} ${summaryY + 61}" stroke="#0F2957" stroke-width="3.4" fill="none" stroke-linecap="round" />
        <text x="${marginX + 468}" y="${summaryY + 66}" fill="#0F172A" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="33" font-weight="700" letter-spacing="0.6">${statusBadgeText}</text>

        <line x1="${marginX + 770}" y1="${summaryY + 20}" x2="${marginX + 770}" y2="${summaryY + 90}" stroke="#94A3B8" stroke-width="2" />

        <text x="${marginX + 890}" y="${summaryY + 65}" text-anchor="middle" fill="#1D4ED8" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="28" font-weight="700">${evaluatedItems.length} MATCH${evaluatedItems.length > 1 ? 'S' : ''}</text>
      </g>

      ${pillsSvg}

      <polygon points="${marginX},${footerY + 6} ${width - marginX},${footerY + 6} ${width - marginX - 24},${footerY + 48} ${marginX + 24},${footerY + 48}" fill="url(#pendingBannerGrad)" stroke="#60A5FA" stroke-width="1.6" />
      <circle cx="${width / 2}" cy="${footerY + 4}" r="14" fill="#0F2957" stroke="#FBBF24" stroke-width="1.6" />
      <polygon points="${width / 2 - 7},${footerY + 8} ${width / 2 - 8},${footerY} ${width / 2 - 3},${footerY + 4} ${width / 2},${footerY - 2} ${width / 2 + 3},${footerY + 4} ${width / 2 + 8},${footerY} ${width / 2 + 7},${footerY + 8}" fill="#FBBF24" />
      <text x="${width / 2}" y="${footerY + 34}" text-anchor="middle" fill="#FFFFFF" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="16.5" font-weight="700">Chaîne Telegram Officielle : ${escapeXml(channelUrl)}  •  Analyses sportives vérifiées</text>
    </svg>
    `.trim();

    const fontFiles = getAvailableFontFiles();
    const resvg = new Resvg(pendingSvg, {
      fitTo: { mode: 'width', value: width },
      font: {
        fontFiles,
        loadSystemFonts: fontFiles.length === 0,
        defaultFontFamily: 'Noto Sans',
      },
    });
    const pngData = resvg.render();
    return {
      pngBuffer: pngData.asPng(),
      width: pngData.width,
      height: pngData.height,
    };
  }

  // THÈME IMAGE 2 : COUPON VALIDÉ ✅ (VERT LUMINEUX) OU COUPON PERDU ❌ (ROUGE LUMINEUX)
  // Le score officiel apparaît EN GROS AU MILIEU entre les deux équipes avec un fond vert (ou rouge si perdu)
  const isCouponLost = isResultMode && summaryStatus === 'PERDU';
  const marginX = 36;
  const innerW = width - marginX * 2;
  const headerH = 204;
  const cardH = 180;
  const cardGap = 16;
  const summaryH = 110;
  const ctaBarH = 82;
  const footerH = 44;

  const cardsCount = Math.max(1, evaluatedItems.length);
  const totalHeight =
    headerH +
    cardsCount * (cardH + cardGap) +
    summaryH +
    14 +
    ctaBarH +
    footerH +
    18;

  const dateDisplay = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const topPillHeadline = isCouponValidated
    ? 'COUPON GAGNÉ'
    : isCouponLost
    ? 'COUPON PERDU'
    : 'COUPON ANNULÉ';

  const summaryVerdictText = isCouponValidated
    ? 'GAGNÉ ✅'
    : isCouponLost
    ? 'PERDU ❌'
    : 'ANNULÉ';

  const ctaHeadline = isCouponValidated
    ? 'BILAN OFFICIEL · GAGNÉ'
    : isCouponLost
    ? 'BILAN OFFICIEL · PERDU'
    : 'BILAN OFFICIEL · ANNULÉ';

  const topPillGrad = isCouponValidated
    ? 'url(#vGreenBannerGrad)'
    : isCouponLost
    ? 'url(#vRedBannerGrad)'
    : '#52525B';
  const outerBorderStroke = isCouponValidated ? '#22FF44' : isCouponLost ? '#FF2E43' : '#71717A';
  const accentHighlight = isCouponValidated ? '#4ADE80' : isCouponLost ? '#FB7185' : '#A1A1AA';
  const goldAccent = isCouponValidated ? '#FACC15' : isCouponLost ? '#FF6B7A' : '#E4E4E7';
  const shortChannel = channelUrl.replace('https://', '').replace('http://', '');

  let cardsSvg = '';
  evaluatedItems.forEach((ev, idx) => {
    const y = headerH + idx * (cardH + cardGap);
    const { item, status, scoreLabel } = ev;
    const { uri1, uri2 } = logosResolved[idx] || { uri1: null, uri2: null };
    const isItemWon = status === 'VALIDÉ';
    const isItemLost = status === 'PERDU';

    const cardStroke = isItemWon
      ? '#22C55E'
      : isItemLost
      ? '#EF4444'
      : isCouponValidated
      ? '#22C55E'
      : '#64748B';
    const cardHalo = isItemWon
      ? '#22FF44'
      : isItemLost
      ? '#FF2E43'
      : isCouponValidated
      ? '#22FF44'
      : '#94A3B8';
    const scorePillGrad = isItemWon
      ? 'url(#vScoreGreenGrad)'
      : isItemLost
      ? 'url(#vScoreRedGrad)'
      : 'url(#vScoreBlueGrad)';
    const scorePillStroke = isItemWon ? '#86EFAC' : isItemLost ? '#FCA5A5' : '#93C5FD';
    const oddBoxFill = isItemWon
      ? 'url(#vOddGreenGrad)'
      : isItemLost
      ? 'url(#vOddRedGrad)'
      : 'url(#vOddBlueGrad)';
    const oddBoxStroke = isItemWon ? '#4ADE80' : isItemLost ? '#FDA4AF' : '#60A5FA';
    const ringCol = isItemWon ? '#16A34A' : isItemLost ? '#DC2626' : '#2563EB';

    const leagueText = clipText((item.match.league || 'Football').toUpperCase(), 38);
    const dateTimeParts = [item.match.startDate || '', item.match.startTime || '']
      .filter(Boolean)
      .join(' ');
    const dateClipped = clipText(dateTimeParts || dateDisplay, 18);

    const team1Name = clipText(item.match.team1, 18);
    const team2Name = clipText(item.match.team2, 18);
    const t1FontSize =
      team1Name.length > 15 ? 18 : team1Name.length > 12 ? 21 : team1Name.length > 9 ? 24 : 27;
    const t2FontSize =
      team2Name.length > 15 ? 18 : team2Name.length > 12 ? 21 : team2Name.length > 9 ? 24 : 27;

    const centeredScoreText = formatCenteredScore(scoreLabel);
    const oddText = Number(item.odd || 1).toFixed(2);
    const pronoText = clipText(item.selectedBet, 34);
    const pronoFontSize = pronoText.length > 30 ? 18 : 20;

    const boxW = 152;
    const boxH = 100;
    const boxX = width - marginX - boxW - 18;
    const boxY = y + 46;

    const outcomeCircleSvg = isItemWon
      ? `
        <circle cx="${marginX + 36}" cy="${y + 148}" r="15" fill="#16A34A" stroke="#86EFAC" stroke-width="1.8" />
        <path d="M${marginX + 29} ${y + 148.5} L${marginX + 34} ${y + 153.5} L${marginX + 43.5} ${y + 142.5}" stroke="#FFFFFF" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round" />
      `
      : isItemLost
      ? `
        <circle cx="${marginX + 36}" cy="${y + 148}" r="15" fill="#DC2626" stroke="#FCA5A5" stroke-width="1.8" />
        <path d="M${marginX + 30.5} ${y + 142.5} L${marginX + 41.5} ${y + 153.5} M${marginX + 41.5} ${y + 142.5} L${marginX + 30.5} ${y + 153.5}" stroke="#FFFFFF" stroke-width="3.1" stroke-linecap="round" />
      `
      : `
        <circle cx="${marginX + 36}" cy="${y + 148}" r="14" fill="#1D4ED8" stroke="#93C5FD" stroke-width="1.8" />
        <path d="M${marginX + 36} ${y + 141} V${y + 148.5} L${marginX + 41} ${y + 152}" stroke="#FFFFFF" stroke-width="2.5" fill="none" stroke-linecap="round" />
      `;

    const rightBottomVerdict = isItemWon
      ? 'GAGNÉ'
      : isItemLost
      ? 'PERDU'
      : status === 'ANNULÉ'
      ? 'ANNULÉ'
      : 'EN ATTENTE';
    const rightBottomColor = isItemWon ? '#15803D' : isItemLost ? '#B91C1C' : '#1D4ED8';

    cardsSvg += `
      <g>
        <!-- Halo lumineux vert/rouge autour de la carte blanche -->
        <rect x="${marginX - 3}" y="${y - 3}" width="${innerW + 6}" height="${cardH + 6}" rx="28" fill="none" stroke="${cardHalo}" stroke-opacity="0.48" stroke-width="6" />
        <!-- Carte blanche nacrée haute lisibilité -->
        <rect x="${marginX}" y="${y}" width="${innerW}" height="${cardH}" rx="25" fill="url(#vLightCardBg)" stroke="${cardStroke}" stroke-width="3" />

        <!-- Ligne 1 : Ligue & Date/Heure -->
        <circle cx="${marginX + 34}" cy="${y + 26}" r="11.5" fill="#0F2957" />
        <circle cx="${marginX + 34}" cy="${y + 26}" r="8.2" fill="#FFFFFF" />
        <polygon points="${marginX + 34},${y + 21} ${marginX + 38},${y + 24} ${marginX + 36.5},${y + 29} ${marginX + 31.5},${y + 29} ${marginX + 30},${y + 24}" fill="#0F2957" />
        <text x="${marginX + 54}" y="${y + 32}" fill="#0F2957" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="16" font-weight="700" letter-spacing="0.4">${escapeXml(leagueText)}</text>

        <text x="${width - marginX - 22}" y="${y + 30}" text-anchor="end" fill="#1E293B" font-family="JetBrains Mono, DejaVu Sans, monospace" font-size="15" font-weight="700">${escapeXml(dateClipped)}</text>

        <!-- Ligne 2 : Logo Équipe 1 + Nom Équipe 1 + GROS SCORE VERT CENTRAL + Nom Équipe 2 + Logo Équipe 2 + Cote -->
        ${renderTeamLogoSlot(marginX + 56, y + 84, 30, item.match.team1, uri1, `v1-${idx}`, ringCol, true)}
        <text x="${marginX + 98}" y="${y + 94}" fill="#050C07" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="${t1FontSize}" font-weight="700">${escapeXml(team1Name)}</text>

        <!-- Score OFFICIEL EN GROS AU MILIEU entre les deux équipes -->
        <rect x="398" y="${y + 53}" width="150" height="58" rx="18" fill="${scorePillGrad}" stroke="${scorePillStroke}" stroke-width="2.4" />
        <text x="473" y="${y + 95}" text-anchor="middle" fill="#FFFFFF" font-family="JetBrains Mono, DejaVu Sans, monospace" font-size="36" font-weight="700" letter-spacing="1">${escapeXml(centeredScoreText)}</text>

        <text x="774" y="${y + 94}" text-anchor="end" fill="#050C07" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="${t2FontSize}" font-weight="700">${escapeXml(team2Name)}</text>
        ${renderTeamLogoSlot(814, y + 84, 30, item.match.team2, uri2, `v2-${idx}`, ringCol, true)}

        <!-- Boîte Cote Verte/Rouge lumineuse à droite -->
        <rect x="${boxX}" y="${boxY}" width="${boxW}" height="${boxH}" rx="20" fill="${oddBoxFill}" stroke="${oddBoxStroke}" stroke-width="2.4" />
        <text x="${boxX + boxW / 2}" y="${boxY + 29}" text-anchor="middle" fill="#FFFFFF" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="17.5" font-weight="700">Cote</text>
        <text x="${boxX + boxW / 2}" y="${boxY + 80}" text-anchor="middle" fill="#FFFFFF" font-family="JetBrains Mono, DejaVu Sans, monospace" font-size="40" font-weight="700">${oddText}</text>

        <!-- Ligne 3 : Check vert / Croix rouge + Pronostic en gras + Verdict -->
        ${outcomeCircleSvg}
        <text x="${marginX + 60}" y="${y + 155}" fill="#050C07" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="${pronoFontSize}" font-weight="700">Pronostic : ${escapeXml(pronoText)}</text>
        <text x="${boxX - 20}" y="${y + 155}" text-anchor="end" fill="${rightBottomColor}" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="18.5" font-weight="700">|  ${rightBottomVerdict}</text>
      </g>
    `;
  });

  const summaryY = headerH + cardsCount * (cardH + cardGap) + 2;
  const ctaY = summaryY + summaryH + 14;
  const totalOddsVal = Number(coupon.totalOdds || 1).toFixed(2);
  const subtitleFull = `${cleanSubBanner}  ·  TICKET ${ticketNumber}`;

  const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${totalHeight}" viewBox="0 0 ${width} ${totalHeight}">
    <defs>
      <linearGradient id="vBgMain" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="${isCouponValidated ? '#020B05' : isCouponLost ? '#0B0204' : '#09090B'}" />
        <stop offset="45%" stop-color="${isCouponValidated ? '#04260D' : isCouponLost ? '#27050A' : '#18181B'}" />
        <stop offset="82%" stop-color="${isCouponValidated ? '#09521B' : isCouponLost ? '#450A12' : '#1E1E24'}" />
        <stop offset="100%" stop-color="${isCouponValidated ? '#041C0A' : isCouponLost ? '#140305' : '#09090B'}" />
      </linearGradient>
      <radialGradient id="vTopStadiumGlow" cx="50%" cy="6%" r="72%">
        <stop offset="0%" stop-color="${isCouponValidated ? '#22FF44' : isCouponLost ? '#FF2E43' : '#A1A1AA'}" stop-opacity="0.34" />
        <stop offset="60%" stop-color="${isCouponValidated ? '#16A34A' : '#DC2626'}" stop-opacity="0.1" />
        <stop offset="100%" stop-color="#000000" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="vLightCardBg" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#FFFFFF" />
        <stop offset="68%" stop-color="#F8FAFC" />
        <stop offset="100%" stop-color="${isCouponValidated ? '#ECFDF5' : isCouponLost ? '#FFF1F2' : '#F1F5F9'}" />
      </linearGradient>
      <linearGradient id="vScoreGreenGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#22E64A" />
        <stop offset="55%" stop-color="#16A34A" />
        <stop offset="100%" stop-color="#0E6B2E" />
      </linearGradient>
      <linearGradient id="vScoreRedGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#FF4757" />
        <stop offset="55%" stop-color="#DC2626" />
        <stop offset="100%" stop-color="#991B1B" />
      </linearGradient>
      <linearGradient id="vScoreBlueGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#38BDF8" />
        <stop offset="100%" stop-color="#1D4ED8" />
      </linearGradient>
      <linearGradient id="vOddGreenGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#22E64A" />
        <stop offset="50%" stop-color="#16A34A" />
        <stop offset="100%" stop-color="#0F6B2D" />
      </linearGradient>
      <linearGradient id="vOddRedGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#FF4757" />
        <stop offset="50%" stop-color="#DC2626" />
        <stop offset="100%" stop-color="#991B1B" />
      </linearGradient>
      <linearGradient id="vOddBlueGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#2563EB" />
        <stop offset="100%" stop-color="#1E3A8A" />
      </linearGradient>
      <linearGradient id="vGreenBannerGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#15803D" />
        <stop offset="48%" stop-color="#14532D" />
        <stop offset="100%" stop-color="#052E16" />
      </linearGradient>
      <linearGradient id="vRedBannerGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#B91C1C" />
        <stop offset="48%" stop-color="#7F1D1D" />
        <stop offset="100%" stop-color="#450A0A" />
      </linearGradient>
      <linearGradient id="vSummaryDarkGreen" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#083012" />
        <stop offset="50%" stop-color="#031708" />
        <stop offset="100%" stop-color="#05240C" />
      </linearGradient>
      <linearGradient id="vSummaryDarkRed" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#35090F" />
        <stop offset="50%" stop-color="#190407" />
        <stop offset="100%" stop-color="#26060B" />
      </linearGradient>
    </defs>

    <!-- Fond Noir & Vert Lumineux (ou Noir & Rouge si Perdu) -->
    <rect width="${width}" height="${totalHeight}" fill="url(#vBgMain)" />
    <rect width="${width}" height="460" fill="url(#vTopStadiumGlow)" />

    <!-- Cadre extérieur néon -->
    <rect x="10" y="10" width="${width - 20}" height="${totalHeight - 20}" rx="32" fill="none" stroke="${outerBorderStroke}" stroke-opacity="0.35" stroke-width="6" />
    <rect x="12" y="12" width="${width - 24}" height="${totalHeight - 24}" rx="30" fill="none" stroke="${outerBorderStroke}" stroke-width="2.4" />

    <!-- Ballon + Coche Verte / Croix Rouge en Haut Gauche -->
    <ellipse cx="106" cy="148" rx="68" ry="12" fill="${outerBorderStroke}" fill-opacity="0.38" />
    <circle cx="106" cy="82" r="54" fill="#FFFFFF" stroke="#0F172A" stroke-width="2.8" />
    <polygon points="106,56 126,70 118,93 94,93 86,70" fill="#0F172A" />
    <polygon points="106,28 122,35 115,49 97,49 90,35" fill="#1E293B" />
    <polygon points="59,66 72,57 80,71 69,85 55,79" fill="#1E293B" />
    <polygon points="153,66 140,57 132,71 143,85 157,79" fill="#1E293B" />
    <polygon points="78,125 93,114 102,124 94,134 81,132" fill="#1E293B" />
    <polygon points="134,125 119,114 110,124 118,134 131,132" fill="#1E293B" />
    ${
      isCouponValidated
        ? `
          <circle cx="154" cy="108" r="27" fill="#16A34A" stroke="#86EFAC" stroke-width="3" />
          <path d="M141 108.5 L150.5 118 L168.5 98.5" stroke="#FFFFFF" stroke-width="5.5" fill="none" stroke-linecap="round" stroke-linejoin="round" />
        `
        : isCouponLost
        ? `
          <circle cx="154" cy="108" r="27" fill="#DC2626" stroke="#FCA5A5" stroke-width="3" />
          <path d="M144 98 L164 118 M164 98 L144 118" stroke="#FFFFFF" stroke-width="5.2" stroke-linecap="round" />
        `
        : ''
    }

    <!-- Grand Bandeau Supérieur Pill : COUPON VALIDÉ ✅ / COUPON PERDU ❌ -->
    <rect x="242" y="18" width="760" height="74" rx="37" fill="${topPillGrad}" stroke="${outerBorderStroke}" stroke-width="3" />
    <circle cx="288" cy="55" r="27" fill="${isCouponValidated ? '#22C55E' : isCouponLost ? '#EF4444' : '#71717A'}" stroke="#FFFFFF" stroke-width="2.4" />
    ${
      isCouponValidated
        ? `<path d="M276 55.5 L284.5 64 L301 46" stroke="#FFFFFF" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round" />`
        : isCouponLost
        ? `<path d="M279 46 L297 64 M297 46 L279 64" stroke="#FFFFFF" stroke-width="4.6" stroke-linecap="round" />`
        : `<line x1="278" y1="55" x2="298" y2="55" stroke="#FFFFFF" stroke-width="4.6" stroke-linecap="round" />`
    }
    <text x="644" y="70" text-anchor="middle" fill="#FFFFFF" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="45" font-weight="700" letter-spacing="1.2">${escapeXml(topPillHeadline)}</text>

    <!-- Bloc Titre Central DENJXZ12 BET & Catégorie Session -->
    <polygon points="248,104 832,104 892,190 188,190" fill="${isCouponValidated ? '#063B14' : isCouponLost ? '#3F0911' : '#18181B'}" stroke="${outerBorderStroke}" stroke-width="2" />
    <text x="540" y="150" text-anchor="middle" fill="#FFFFFF" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="43" font-weight="700" letter-spacing="0.8">DENJXZ12 <tspan fill="${goldAccent}">BET</tspan></text>
    <text x="540" y="180" text-anchor="middle" fill="${isCouponValidated ? '#ECFDF5' : isCouponLost ? '#FFE4E6' : '#E4E4E7'}" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="16" font-weight="700" letter-spacing="0.4">${escapeXml(clipText(subtitleFull, 58))}</text>

    <!-- Badge canal haut-droit discret -->
    <rect x="${width - marginX - 166}" y="114" width="166" height="36" rx="18" fill="${isCouponValidated ? '#052E16' : isCouponLost ? '#2E070C' : '#27272A'}" stroke="${accentHighlight}" stroke-width="1.4" />
    <text x="${width - marginX - 83}" y="137" text-anchor="middle" fill="#FFFFFF" font-family="JetBrains Mono, DejaVu Sans, monospace" font-size="13.5" font-weight="700">${escapeXml(shortChannel)}</text>

    <!-- Cartes Matchs (avec SCORE EN GROS AU MILIEU) -->
    ${cardsSvg}

    <!-- Barre Récapitulative Noire & Verte / Rouge -->
    <g>
      <rect x="${marginX - 2}" y="${summaryY - 2}" width="${innerW + 4}" height="${summaryH + 4}" rx="32" fill="none" stroke="${outerBorderStroke}" stroke-opacity="0.45" stroke-width="5" />
      <rect x="${marginX}" y="${summaryY}" width="${innerW}" height="${summaryH}" rx="30" fill="${isCouponValidated ? 'url(#vSummaryDarkGreen)' : isCouponLost ? 'url(#vSummaryDarkRed)' : '#18181B'}" stroke="${outerBorderStroke}" stroke-width="2.6" />

      <!-- Col 1 : Ballon + Cote Totale -->
      <circle cx="${marginX + 64}" cy="${summaryY + 55}" r="31" fill="#FFFFFF" stroke="#0F172A" stroke-width="2.2" />
      <polygon points="${marginX + 64},${summaryY + 41} ${marginX + 75},${summaryY + 49} ${marginX + 71},${summaryY + 62} ${marginX + 57},${summaryY + 62} ${marginX + 53},${summaryY + 49}" fill="#0F172A" />
      <text x="${marginX + 112}" y="${summaryY + 38}" fill="#FFFFFF" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="17" font-weight="700" letter-spacing="0.6">COTE TOTALE</text>
      <text x="${marginX + 112}" y="${summaryY + 89}" fill="${goldAccent}" font-family="JetBrains Mono, DejaVu Sans, monospace" font-size="44" font-weight="700">${totalOddsVal}</text>

      <line x1="${marginX + 356}" y1="${summaryY + 18}" x2="${marginX + 356}" y2="${summaryY + 92}" stroke="${accentHighlight}" stroke-opacity="0.55" stroke-width="2" />

      <!-- Col 2 : Icône Statut + COUPON VALIDÉ / PERDU -->
      <circle cx="${marginX + 408}" cy="${summaryY + 55}" r="22" fill="${isCouponValidated ? '#16A34A' : isCouponLost ? '#DC2626' : '#52525B'}" stroke="#FFFFFF" stroke-width="2.2" />
      ${
        isCouponValidated
          ? `<path d="M${marginX + 398} ${summaryY + 55.5} L${marginX + 405} ${summaryY + 62.5} L${marginX + 419} ${summaryY + 47.5}" stroke="#FFFFFF" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round" />`
          : isCouponLost
          ? `<path d="M${marginX + 400} ${summaryY + 47} L${marginX + 416} ${summaryY + 63} M${marginX + 416} ${summaryY + 47} L${marginX + 400} ${summaryY + 63}" stroke="#FFFFFF" stroke-width="3.8" stroke-linecap="round" />`
          : `<line x1="${marginX + 400}" y1="${summaryY + 55}" x2="${marginX + 416}" y2="${summaryY + 55}" stroke="#FFFFFF" stroke-width="3.8" stroke-linecap="round" />`
      }
      <text x="${marginX + 446}" y="${summaryY + 65}" fill="#FFFFFF" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="29" font-weight="700" letter-spacing="0.6">${summaryVerdictText}</text>

      <line x1="${marginX + 754}" y1="${summaryY + 18}" x2="${marginX + 754}" y2="${summaryY + 92}" stroke="${accentHighlight}" stroke-opacity="0.55" stroke-width="2" />

      <!-- Col 3 : Nombre de matchs -->
      <text x="${marginX + 882}" y="${summaryY + 65}" text-anchor="middle" fill="${goldAccent}" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="29" font-weight="700">${evaluatedItems.length} MATCH${evaluatedItems.length > 1 ? 'S' : ''}</text>
    </g>

    <!-- Grand Pill Bas : GAIN POTENTIEL CONFIRMÉ ✅ / BILAN OFFICIEL PERDU ❌ -->
    <g>
      <rect x="${marginX - 2}" y="${ctaY - 2}" width="${innerW + 4}" height="${ctaBarH + 4}" rx="42" fill="none" stroke="${outerBorderStroke}" stroke-opacity="0.55" stroke-width="6" />
      <rect x="${marginX}" y="${ctaY}" width="${innerW}" height="${ctaBarH}" rx="41" fill="${topPillGrad}" stroke="${outerBorderStroke}" stroke-width="3" />
      <circle cx="${marginX + 58}" cy="${ctaY + ctaBarH / 2}" r="31" fill="${isCouponValidated ? '#22C55E' : isCouponLost ? '#EF4444' : '#71717A'}" stroke="#FFFFFF" stroke-width="2.6" />
      ${
        isCouponValidated
          ? `<path d="M${marginX + 44} ${ctaY + 41.5} L${marginX + 54} ${ctaY + 51.5} L${marginX + 73} ${ctaY + 31.5}" stroke="#FFFFFF" stroke-width="5.6" fill="none" stroke-linecap="round" stroke-linejoin="round" />`
          : isCouponLost
          ? `<path d="M${marginX + 47} ${ctaY + 30} L${marginX + 69} ${ctaY + 52} M${marginX + 69} ${ctaY + 30} L${marginX + 47} ${ctaY + 52}" stroke="#FFFFFF" stroke-width="5.2" stroke-linecap="round" />`
          : `<line x1="${marginX + 46}" y1="${ctaY + 41}" x2="${marginX + 70} ${ctaY + 41}" stroke="#FFFFFF" stroke-width="5.2" stroke-linecap="round" />`
      }
      <text x="${width / 2 + 24}" y="${ctaY + 54}" text-anchor="middle" fill="#FFFFFF" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="35" font-weight="700" letter-spacing="0.8">${escapeXml(ctaHeadline)}</text>
    </g>

    <!-- Pied de page officiel -->
    <text x="${width / 2}" y="${totalHeight - 16}" text-anchor="middle" fill="${isCouponValidated ? '#DCFCE7' : isCouponLost ? '#FFE4E6' : '#D4D4D8'}" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="14.5" font-weight="700">Chaîne Telegram Officielle : ${escapeXml(channelUrl)}  ·  Ticket ${escapeXml(ticketNumber)}</text>
  </svg>
  `.trim();

  const fontFiles = getAvailableFontFiles();
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    font: {
      fontFiles,
      loadSystemFonts: fontFiles.length === 0,
      defaultFontFamily: 'Noto Sans',
    },
  });

  const pngData = resvg.render();
  const pngBuffer = pngData.asPng();

  return {
    pngBuffer,
    width: pngData.width,
    height: pngData.height,
  };
}
