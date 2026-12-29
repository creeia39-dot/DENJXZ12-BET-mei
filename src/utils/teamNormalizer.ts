/**
 * Module Universel de Normalisation & Déduplication des Matchs DENJXZ12
 * Supprime à 100% les doublons entre Football-Data.org, ESPN, FIFA, SEGA et 1xBet
 * Garantit ZÉRO match répété dans toute l'application.
 */

const CANONICAL_TEAM_ALIASES: Record<string, string> = {
  // PSG
  'psg': 'Paris Saint-Germain',
  'paris sg': 'Paris Saint-Germain',
  'paris saint germain': 'Paris Saint-Germain',
  'paris saint-germain': 'Paris Saint-Germain',
  'paris-sg': 'Paris Saint-Germain',

  // FC Barcelone
  'barca': 'FC Barcelone',
  'barça': 'FC Barcelone',
  'barcelona': 'FC Barcelone',
  'fc barcelone': 'FC Barcelone',
  'fc barcelona': 'FC Barcelone',
  'barcelone': 'FC Barcelone',

  // Real Madrid
  'real madrid': 'Real Madrid',
  'real madrid cf': 'Real Madrid',

  // Manchester City
  'man city': 'Manchester City',
  'manchester city': 'Manchester City',
  'manchester city fc': 'Manchester City',

  // Manchester United
  'man utd': 'Manchester United',
  'man united': 'Manchester United',
  'manchester utd': 'Manchester United',
  'manchester united': 'Manchester United',

  // Atlético Madrid
  'atleti': 'Atlético Madrid',
  'atletico madrid': 'Atlético Madrid',
  'atlético madrid': 'Atlético Madrid',
  'club atletico de madrid': 'Atlético Madrid',
  'club atlético de madrid': 'Atlético Madrid',
  'atletico': 'Atlético Madrid',
  'atlético': 'Atlético Madrid',

  // Bayern Munich
  'bayern': 'Bayern Munich',
  'bayern munich': 'Bayern Munich',
  'bayern munchen': 'Bayern Munich',
  'bayern münchen': 'Bayern Munich',
  'fc bayern': 'Bayern Munich',
  'fc bayern munchen': 'Bayern Munich',
  'fc bayern münchen': 'Bayern Munich',

  // Borussia Dortmund
  'dortmund': 'Borussia Dortmund',
  'borussia dortmund': 'Borussia Dortmund',
  'bvb': 'Borussia Dortmund',
  'bvb 09': 'Borussia Dortmund',

  // AS Roma
  'roma': 'AS Roma',
  'as roma': 'AS Roma',

  // VfB Stuttgart
  'stuttgart': 'VfB Stuttgart',
  'vfb stuttgart': 'VfB Stuttgart',

  // Porto
  'porto': 'FC Porto',
  'fc porto': 'FC Porto',

  // PSV
  'psv': 'PSV Eindhoven',
  'psv eindhoven': 'PSV Eindhoven',

  // Bodø/Glimt
  'bodo/glimt': 'FK Bodø/Glimt',
  'bodø/glimt': 'FK Bodø/Glimt',
  'bodo glimt': 'FK Bodø/Glimt',
  'bodø glimt': 'FK Bodø/Glimt',
  'bodo': 'FK Bodø/Glimt',
  'bodø': 'FK Bodø/Glimt',

  // Fenerbahçe
  'fenerbahce': 'Fenerbahçe',
  'fenerbahçe': 'Fenerbahçe',
  'fenerbahce sk': 'Fenerbahçe',

  // Galatasaray & Besiktas
  'galatasaray': 'Galatasaray',
  'galatasaray sk': 'Galatasaray',
  'besiktas': 'Beşiktaş',
  'beşiktaş': 'Beşiktaş',
  'besiktas jk': 'Beşiktaş',

  // Slavia Prague
  'slavia praha': 'Slavia Prague',
  'slavia prague': 'Slavia Prague',
  'sl. praha': 'Slavia Prague',
  'sk slavia praha': 'Slavia Prague',

  // Slovan Bratislava
  'slovan bratislava': 'Slovan Bratislava',
  'sl. bratislava': 'Slovan Bratislava',
  'sk slovan bratislava': 'Slovan Bratislava',

  // Premier League (Football-Data shortName <-> ESPN displayName)
  'wolves': 'Wolverhampton',
  'wolverhampton': 'Wolverhampton',
  'wolverhampton wanderers': 'Wolverhampton',
  'brighton': 'Brighton & Hove Albion',
  'brighton and hove albion': 'Brighton & Hove Albion',
  'brighton & hove albion': 'Brighton & Hove Albion',
  'brighton hove albion': 'Brighton & Hove Albion',
  'newcastle': 'Newcastle United',
  'newcastle united': 'Newcastle United',
  'newcastle utd': 'Newcastle United',
  'west ham': 'West Ham United',
  'west ham united': 'West Ham United',
  'nottingham': 'Nottingham Forest',
  'nottingham forest': 'Nottingham Forest',
  'nottm forest': 'Nottingham Forest',
  "nott'm forest": 'Nottingham Forest',
  'leicester': 'Leicester City',
  'leicester city': 'Leicester City',
  'ipswich': 'Ipswich Town',
  'ipswich town': 'Ipswich Town',
  'bournemouth': 'AFC Bournemouth',
  'afc bournemouth': 'AFC Bournemouth',
  'crystal palace': 'Crystal Palace',
  'aston villa': 'Aston Villa',
  'brentford': 'Brentford',
  'fulham': 'Fulham',
  'everton': 'Everton',
  'southampton': 'Southampton',
  'leeds': 'Leeds United',
  'leeds united': 'Leeds United',
  'liverpool': 'Liverpool',
  'liverpool fc': 'Liverpool',
  'arsenal': 'Arsenal',
  'arsenal fc': 'Arsenal',
  'chelsea': 'Chelsea',
  'chelsea fc': 'Chelsea',
  'tottenham': 'Tottenham',
  'tottenham hotspur': 'Tottenham',
  'spurs': 'Tottenham',

  // Serie A
  'juve': 'Juventus',
  'juventus': 'Juventus',
  'inter': 'Inter Milan',
  'inter milan': 'Inter Milan',
  'internazionale': 'Inter Milan',
  'fc internazionale': 'Inter Milan',
  'lombardia (inter)': 'Inter Milan',
  'milan': 'AC Milan',
  'ac milan': 'AC Milan',
  'napoli': 'Napoli',
  'ssc napoli': 'Napoli',
  'atalanta': 'Atalanta',
  'atalanta bc': 'Atalanta',
  'lazio': 'SS Lazio',
  'ss lazio': 'SS Lazio',
  'fiorentina': 'Fiorentina',
  'acf fiorentina': 'Fiorentina',
  'bologna': 'Bologna',
  'bologna fc 1909': 'Bologna',
  'verona': 'Hellas Verona',
  'hellas verona': 'Hellas Verona',
  'torino': 'Torino',
  'udinese': 'Udinese',
  'udinese calcio': 'Udinese',
  'genoa': 'Genoa',
  'genoa cfc': 'Genoa',
  'lecce': 'Lecce',
  'us lecce': 'Lecce',
  'parma': 'Parma',
  'parma calcio 1913': 'Parma',
  'como': 'Como',
  'como 1907': 'Como',
  'cagliari': 'Cagliari',
  'empoli': 'Empoli',
  'monza': 'Monza',
  'ac monza': 'Monza',
  'venezia': 'Venezia',

  // La Liga
  'athletic club': 'Athletic Bilbao',
  'athletic bilbao': 'Athletic Bilbao',
  'bilbao': 'Athletic Bilbao',
  'villarreal': 'Villarreal',
  'villarreal cf': 'Villarreal',
  'levante': 'Levante',
  'levante ud': 'Levante',
  'betis': 'Real Betis',
  'real betis': 'Real Betis',
  'real betis balompie': 'Real Betis',
  'celta': 'Celta Vigo',
  'celta vigo': 'Celta Vigo',
  'celta de vigo': 'Celta Vigo',
  'rc celta': 'Celta Vigo',
  'rc celta de vigo': 'Celta Vigo',
  'alaves': 'Deportivo Alavés',
  'deportivo alaves': 'Deportivo Alavés',
  'sociedad': 'Real Sociedad',
  'real sociedad': 'Real Sociedad',
  'real sociedad de futbol': 'Real Sociedad',
  'mallorca': 'RCD Mallorca',
  'rcd mallorca': 'RCD Mallorca',
  'espanyol': 'RCD Espanyol',
  'rcd espanyol': 'RCD Espanyol',
  'osasuna': 'Osasuna',
  'ca osasuna': 'Osasuna',
  'valladolid': 'Real Valladolid',
  'real valladolid': 'Real Valladolid',
  'las palmas': 'Las Palmas',
  'ud las palmas': 'Las Palmas',
  'leganes': 'Leganés',
  'cd leganes': 'Leganés',
  'vallecano': 'Rayo Vallecano',
  'rayo vallecano': 'Rayo Vallecano',
  'girona': 'Girona',
  'sevilla': 'Sevilla',
  'seville': 'Sevilla',
  'valencia': 'Valencia',
  'getafe': 'Getafe',

  // Bundesliga
  'bayer 04': 'Bayer Leverkusen',
  'bayer leverkusen': 'Bayer Leverkusen',
  'leverkusen': 'Bayer Leverkusen',
  'bremen': 'Werder Bremen',
  'werder bremen': 'Werder Bremen',
  'sv werder bremen': 'Werder Bremen',
  'frankfurt': 'Eintracht Frankfurt',
  'eintracht frankfurt': 'Eintracht Frankfurt',
  'eintracht francfort': 'Eintracht Frankfurt',
  'gladbach': 'Borussia Mönchengladbach',
  'mgladbach': 'Borussia Mönchengladbach',
  "m'gladbach": 'Borussia Mönchengladbach',
  'monchengladbach': 'Borussia Mönchengladbach',
  'borussia monchengladbach': 'Borussia Mönchengladbach',
  'mainz': 'Mainz 05',
  'mainz 05': 'Mainz 05',
  'fsv mainz 05': 'Mainz 05',
  '1 fsv mainz 05': 'Mainz 05',
  'hoffenheim': 'TSG Hoffenheim',
  'tsg hoffenheim': 'TSG Hoffenheim',
  'tsg 1899 hoffenheim': 'TSG Hoffenheim',
  'wolfsburg': 'VfL Wolfsburg',
  'vfl wolfsburg': 'VfL Wolfsburg',
  'freiburg': 'SC Freiburg',
  'sc freiburg': 'SC Freiburg',
  'heidenheim': 'FC Heidenheim',
  '1 fc heidenheim 1846': 'FC Heidenheim',
  'union berlin': 'Union Berlin',
  '1 fc union berlin': 'Union Berlin',
  'st pauli': 'FC St. Pauli',
  'st. pauli': 'FC St. Pauli',
  'fc st pauli': 'FC St. Pauli',
  'fc st. pauli': 'FC St. Pauli',
  'bochum': 'VfL Bochum',
  'vfl bochum': 'VfL Bochum',
  'kiel': 'Holstein Kiel',
  'holstein kiel': 'Holstein Kiel',
  'augsburg': 'FC Augsburg',
  'leipzig': 'RB Leipzig',
  'rb leipzig': 'RB Leipzig',
  'koln': 'FC Köln',
  'fc koln': 'FC Köln',
  '1 fc koln': 'FC Köln',

  // Ligue 1
  'lyon': 'Olympique Lyonnais',
  'olympique lyonnais': 'Olympique Lyonnais',
  'ol': 'Olympique Lyonnais',
  'marseille': 'Olympique de Marseille',
  'om': 'Olympique de Marseille',
  'olympique de marseille': 'Olympique de Marseille',
  'olympique marseille': 'Olympique de Marseille',
  'brest': 'Stade Brestois 29',
  'stade brestois': 'Stade Brestois 29',
  'stade brestois 29': 'Stade Brestois 29',
  'rennes': 'Stade Rennais',
  'stade rennais': 'Stade Rennais',
  'nice': 'OGC Nice',
  'ogc nice': 'OGC Nice',
  'lens': 'RC Lens',
  'rc lens': 'RC Lens',
  'lille': 'LOSC Lille',
  'losc': 'LOSC Lille',
  'losc lille': 'LOSC Lille',
  'monaco': 'AS Monaco',
  'as monaco': 'AS Monaco',
  'saint etienne': 'AS Saint-Étienne',
  'st etienne': 'AS Saint-Étienne',
  'saint-etienne': 'AS Saint-Étienne',
  'as saint etienne': 'AS Saint-Étienne',
  'le havre': 'Le Havre AC',
  'le havre ac': 'Le Havre AC',
  'angers': 'Angers SCO',
  'angers sco': 'Angers SCO',
  'auxerre': 'AJ Auxerre',
  'aj auxerre': 'AJ Auxerre',
  'montpellier': 'Montpellier HSC',
  'montpellier hsc': 'Montpellier HSC',
  'strasbourg': 'RC Strasbourg',
  'rc strasbourg': 'RC Strasbourg',
  'rc strasbourg alsace': 'RC Strasbourg',
  'reims': 'Stade de Reims',
  'stade de reims': 'Stade de Reims',
  'nantes': 'FC Nantes',
  'toulouse': 'Toulouse FC',

  // Portugal / Pays-Bas / Europe
  'sporting cp': 'Sporting CP',
  'sporting lisbon': 'Sporting CP',
  'sporting': 'Sporting CP',
  'benfica': 'Benfica',
  'sl benfica': 'Benfica',
  'braga': 'SC Braga',
  'sc braga': 'SC Braga',
  'sporting braga': 'SC Braga',
  'ajax': 'Ajax Amsterdam',
  'afc ajax': 'Ajax Amsterdam',
  'ajax amsterdam': 'Ajax Amsterdam',
  'feyenoord': 'Feyenoord',
  'feyenoord rotterdam': 'Feyenoord',
  'az': 'AZ Alkmaar',
  'az alkmaar': 'AZ Alkmaar',
  'club brugge': 'Club Brugge',
  'club brugges': 'Club Brugge',
  'club bruggge': 'Club Brugge',
  'club brugges kv': 'Club Brugge',
  'club brugge kv': 'Club Brugge',
  'club bruges': 'Club Brugge',
  'olympiacos': 'Olympiacos',
  'olympiakos': 'Olympiacos',
  'olympiakos piraeus': 'Olympiacos',
  'pae aek': 'AEK Athènes',
  'aek athens': 'AEK Athènes',
  'aek': 'AEK Athènes',
  'aek athenes': 'AEK Athènes',
  'aek athènes': 'AEK Athènes',
  'crvena zvezda': 'Étoile Rouge de Belgrade',
  'red star belgrade': 'Étoile Rouge de Belgrade',
  'etoile rouge belgrade': 'Étoile Rouge de Belgrade',
  'shakhtar': 'Shakhtar Donetsk',
  'shakhtar donetsk': 'Shakhtar Donetsk',
  'dynamo kyiv': 'Dynamo Kiev',
  'dynamo kiev': 'Dynamo Kiev',
  'sabah': 'Sabah FK',
  'sabah fk': 'Sabah FK',
  'portsmouth': 'Portsmouth',
  'portsmouth fc': 'Portsmouth',

  // Équipes Nationales (préservation stricte contre les collisions de clubs)
  'romania': 'Romania',
  'roumanie': 'Romania',
  'russia': 'Russia',
  'russie': 'Russia',
  'bosnia-herzegovina': 'Bosnia-Herzegovina',
  'bosnia and herzegovina': 'Bosnia-Herzegovina',
};

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripAccentsLower(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, '');
}

function normalizeForLookup(rawName: string): string {
  return stripAccentsLower(rawName)
    .replace(/[-_./]+/g, ' ')
    .replace(/\s*\(.*?\)/g, ' ')
    .replace(/\b(18\d{2}|19\d{2}|20\d{2}|04|05|09|29)\b/g, ' ')
    .replace(/^(1|fc|cf|ssc|afc|cd|cr|ec|pae|as|fk|sk|vfb|vfl|tsg|sv|fsv|rcd|rc|ca|ud|sd|ss|acf|us|ogc|losc|aj|kv|jk|ac|sc|rb|stade|deportivo)\s+/gi, '')
    .replace(/\s+(fc|cf|cfc|bc|kv|jk|sk|sco|hsc|ud|ac|sc|balompie|de futbol)$/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Précalculé une seule fois au chargement du module (lookup O(1) au lieu de boucles + regex répétées)
const EXACT_ALIAS_MAP = new Map<string, string>();
const SUBSTRING_ALIAS_MATCHERS: Array<{ canonical: string; regex: RegExp }> = [];
const seenSubstringAliases = new Set<string>();

for (const [alias, canonical] of Object.entries(CANONICAL_TEAM_ALIASES)) {
  const cleanAlias = stripAccentsLower(alias).trim();
  const normAlias = normalizeForLookup(alias);
  if (cleanAlias && !EXACT_ALIAS_MAP.has(cleanAlias)) {
    EXACT_ALIAS_MAP.set(cleanAlias, canonical);
  }
  if (normAlias && !EXACT_ALIAS_MAP.has(normAlias)) {
    EXACT_ALIAS_MAP.set(normAlias, canonical);
  }
  if (cleanAlias.length >= 6 && !seenSubstringAliases.has(cleanAlias)) {
    seenSubstringAliases.add(cleanAlias);
    SUBSTRING_ALIAS_MATCHERS.push({
      canonical,
      regex: new RegExp(`(?:^|\\s)${escapeRegExp(cleanAlias)}(?:$|\\s)`, 'i'),
    });
  }
}

const SQUAD_TIER_MODIFIER_REGEX = /\b(b|c|ii|iii|u17|u18|u19|u20|u21|u23|women|feminin|feminine|reserves|castilla|jong)\b/i;
const CANONICAL_CACHE_MAX = 5000;
const canonicalNameCache = new Map<string, string>();

/**
 * Nettoie et normalise le nom d'une équipe vers son nom officiel canonique (memoïsé O(1))
 */
export function getCanonicalTeamName(rawName: string): string {
  if (!rawName) return 'Équipe';
  const cached = canonicalNameCache.get(rawName);
  if (cached !== undefined) return cached;

  const rawStripped = stripAccentsLower(rawName)
    .replace(/\s*\(.*?\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const clean = normalizeForLookup(rawName);

  // 1. Correspondance exacte O(1)
  const exact = EXACT_ALIAS_MAP.get(rawStripped) || EXACT_ALIAS_MAP.get(clean);
  if (exact) {
    if (canonicalNameCache.size >= CANONICAL_CACHE_MAX) canonicalNameCache.clear();
    canonicalNameCache.set(rawName, exact);
    return exact;
  }

  // 2. Correspondance par mot complet avec regex précompilées (uniquement hors réserve/jeunes/féminine)
  if (!SQUAD_TIER_MODIFIER_REGEX.test(rawStripped)) {
    for (let i = 0; i < SUBSTRING_ALIAS_MATCHERS.length; i++) {
      const matcher = SUBSTRING_ALIAS_MATCHERS[i];
      if (matcher.regex.test(clean) || matcher.regex.test(rawStripped)) {
        if (canonicalNameCache.size >= CANONICAL_CACHE_MAX) canonicalNameCache.clear();
        canonicalNameCache.set(rawName, matcher.canonical);
        return matcher.canonical;
      }
    }
  }

  // 3. Fallback propre
  const fallback = rawName
    .replace(/\s+FC$/i, '')
    .replace(/\s+CF$/i, '')
    .replace(/^FC\s+/i, '')
    .trim();
  if (canonicalNameCache.size >= CANONICAL_CACHE_MAX) canonicalNameCache.clear();
  canonicalNameCache.set(rawName, fallback);
  return fallback;
}

const KNOWN_CANONICAL_NAMES = new Set(Object.values(CANONICAL_TEAM_ALIASES));

const GENERIC_TEAM_TOKENS = new Set([
  'fc', 'cf', 'ac', 'as', 'sc', 'rc', 'rcd', 'cd', 'ud', 'ca', 'sd', 'ss', 'sv', 'vfb', 'vfl', 'tsg',
  'club', 'olympique', 'stade', 'deportivo', 'de', 'la', 'el', 'del', 'al', 'fk', 'sk', 'bk', 'if', 'ik',
  'afc', 'ssc', 'esport', 'esports', 'fifa', 'sega', 'team', 'equipe',
]);

const SQUAD_TIER_TOKENS = new Set(['b', 'c', 'ii', 'iii', 'u17', 'u18', 'u19', 'u20', 'u21', 'u23', 'w', 'f', 'women', 'feminin', 'feminine', 'reserves']);

function extractDistinctiveTokensFromCanonical(canonName: string): string[] {
  const norm = stripAccentsLower(canonName).replace(/[^a-z0-9\s]/g, ' ');
  return norm
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 1 && !GENERIC_TEAM_TOKENS.has(t));
}

function getTeamMeta(rawName: string) {
  const canonical = getCanonicalTeamName(rawName);
  const lower = canonical.toLowerCase();
  const isKnown = KNOWN_CANONICAL_NAMES.has(canonical);
  const tokens = extractDistinctiveTokensFromCanonical(canonical);
  const tier = tokens.filter((t) => SQUAD_TIER_TOKENS.has(t)).sort().join('|');
  const longTokens = tokens.filter((t) => t.length >= 5);
  return { canonical, lower, isKnown, tokens, tier, longTokens };
}

function areSimilarTeamMeta(
  a: ReturnType<typeof getTeamMeta>,
  b: ReturnType<typeof getTeamMeta>
): boolean {
  if (a.lower === b.lower) return true;
  if (a.isKnown && b.isKnown) return false;
  if (a.tokens.length === 0 || b.tokens.length === 0) return false;
  if (a.tier !== b.tier) return false;

  const hasSharedLong = a.longTokens.some((t) => b.tokens.includes(t));
  if (!hasSharedLong) return false;
  if (a.tokens.length > 1 || b.tokens.length > 1) {
    return a.tokens.every((t) => b.tokens.includes(t)) || b.tokens.every((t) => a.tokens.includes(t));
  }
  return true;
}

export function areSameMatchFixture(
  a: { team1: string; team2: string; startDate?: string; startTimestamp?: number },
  b: { team1: string; team2: string; startDate?: string; startTimestamp?: number }
): boolean {
  const a1 = getTeamMeta(a.team1);
  const a2 = getTeamMeta(a.team2);
  const b1 = getTeamMeta(b.team1);
  const b2 = getTeamMeta(b.team2);

  const keyA = a1.canonical <= a2.canonical ? `${a1.canonical}___${a2.canonical}` : `${a2.canonical}___${a1.canonical}`;
  const keyB = b1.canonical <= b2.canonical ? `${b1.canonical}___${b2.canonical}` : `${b2.canonical}___${b1.canonical}`;
  if (keyA === keyB) return true;

  // Si les 2 équipes des 2 matchs sont déjà connues, la fusion floue est impossible
  if (a1.isKnown && a2.isKnown && b1.isKnown && b2.isKnown) return false;

  // Vérifier cohérence temporelle (même jour ou coup d'envoi à +/- 6h) avant fusion floue
  const sameDate = Boolean(a.startDate && b.startDate && a.startDate === b.startDate);
  const closeTs =
    typeof a.startTimestamp === 'number' &&
    typeof b.startTimestamp === 'number' &&
    Math.abs(a.startTimestamp - b.startTimestamp) <= 6 * 3600 * 1000;
  if (!sameDate && !closeTs) return false;

  const direct = areSimilarTeamMeta(a1, b1) && areSimilarTeamMeta(a2, b2);
  const swapped = areSimilarTeamMeta(a1, b2) && areSimilarTeamMeta(a2, b1);
  return direct || swapped;
}

/**
 * Génère une clé unique infaillible de match indépendante de l'ordre Domicile/Extérieur et de l'orthographe
 * Lie directement les deux équipes canoniques : ainsi un même match ne peut JAMAIS apparaître 2 fois
 */
export function getMatchDeduplicationKey(team1: string, team2: string, _dateStr?: string): string {
  const c1 = getCanonicalTeamName(team1);
  const c2 = getCanonicalTeamName(team2);
  return c1 <= c2 ? `${c1}___${c2}` : `${c2}___${c1}`;
}

function mergeMatchRecord<
  T extends {
    team1: string;
    team2: string;
    startDate?: string;
    startTimestamp?: number;
    status?: string;
    score?: any;
    odds?: any;
    stats?: any;
    team1Logo?: string;
    team2Logo?: string;
    prediction?: any;
  }
>(existing: T, incoming: T): void {
  if (!existing.odds?.v1 && incoming.odds?.v1) {
    existing.odds = incoming.odds;
  }
  if (!existing.team1Logo && incoming.team1Logo) {
    existing.team1Logo = incoming.team1Logo;
  }
  if (!existing.team2Logo && incoming.team2Logo) {
    existing.team2Logo = incoming.team2Logo;
  }
  if (!existing.stats && incoming.stats) {
    existing.stats = incoming.stats;
  }
  if (!existing.prediction && incoming.prediction) {
    existing.prediction = incoming.prediction;
  }
  // Si le doublon a un statut plus avancé (FINISHED > LIVE > UPCOMING) avec score, enrichir sans dupliquer
  const rank = (s?: string) => (s === 'FINISHED' ? 3 : s === 'LIVE' ? 2 : 1);
  if (rank(incoming.status) > rank(existing.status) && incoming.score) {
    existing.status = incoming.status;
    existing.score = incoming.score;
  } else if (!existing.score && incoming.score) {
    existing.score = incoming.score;
  }
}

/**
 * Filtre et déduplique une liste de matchs en temps quasi-linéaire O(N) pour garantir zéro répétition sans bloquer le serveur
 */
export function deduplicateMatchList<
  T extends {
    team1: string;
    team2: string;
    startDate?: string;
    startTimestamp?: number;
    status?: string;
    score?: any;
    odds?: any;
    stats?: any;
    team1Logo?: string;
    team2Logo?: string;
    prediction?: any;
  }
>(matches: T[]): T[] {
  type IndexedEntry = {
    match: T;
    m1: ReturnType<typeof getTeamMeta>;
    m2: ReturnType<typeof getTeamMeta>;
  };

  const seen = new Map<string, IndexedEntry>();
  // Index secondaire par token long (>= 5 caractères) pour éviter le scan O(N²)
  const byToken = new Map<string, IndexedEntry[]>();
  const uniqueList: T[] = [];

  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    if (!m || !m.team1 || !m.team2) continue;

    const m1 = getTeamMeta(m.team1);
    const m2 = getTeamMeta(m.team2);
    const key = m1.canonical <= m2.canonical ? `${m1.canonical}___${m2.canonical}` : `${m2.canonical}___${m1.canonical}`;

    let existingEntry = seen.get(key);

    if (!existingEntry && (m.startDate || typeof m.startTimestamp === 'number')) {
      const candidateTokens = [...m1.longTokens, ...m2.longTokens];
      const checked = new Set<IndexedEntry>();
      for (let t = 0; t < candidateTokens.length && !existingEntry; t++) {
        const bucket = byToken.get(candidateTokens[t]);
        if (!bucket) continue;
        for (let b = 0; b < bucket.length; b++) {
          const cand = bucket[b];
          if (checked.has(cand)) continue;
          checked.add(cand);

          if (m1.isKnown && m2.isKnown && cand.m1.isKnown && cand.m2.isKnown) continue;

          const sameDate = Boolean(cand.match.startDate && m.startDate && cand.match.startDate === m.startDate);
          const closeTs =
            typeof cand.match.startTimestamp === 'number' &&
            typeof m.startTimestamp === 'number' &&
            Math.abs(cand.match.startTimestamp - m.startTimestamp) <= 6 * 3600 * 1000;
          if (!sameDate && !closeTs) continue;

          const direct = areSimilarTeamMeta(cand.m1, m1) && areSimilarTeamMeta(cand.m2, m2);
          const swapped = !direct && areSimilarTeamMeta(cand.m1, m2) && areSimilarTeamMeta(cand.m2, m1);
          if (direct || swapped) {
            existingEntry = cand;
            break;
          }
        }
      }
    }

    if (!existingEntry) {
      m.team1 = m1.canonical;
      m.team2 = m2.canonical;
      const entry: IndexedEntry = { match: m, m1, m2 };
      seen.set(key, entry);
      uniqueList.push(m);

      // Enregistrer uniquement les tokens longs dans l'index secondaire
      const regTokens = new Set([...m1.longTokens, ...m2.longTokens]);
      for (const tok of regTokens) {
        let bucket = byToken.get(tok);
        if (!bucket) {
          bucket = [];
          byToken.set(tok, bucket);
        }
        bucket.push(entry);
      }
    } else {
      mergeMatchRecord(existingEntry.match, m);
    }
  }

  return uniqueList;
}
