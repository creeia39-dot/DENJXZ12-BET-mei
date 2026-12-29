import {
  ChampionshipStandingRow,
  ChampionshipTopScorer,
  MatchData,
  WorldChampionshipsOverviewPayload,
  WorldCompetitionDetailPayload,
  WorldCompetitionSummary,
  WorldCountryGroup,
  WorldRegionId,
} from '../types';
import { computeDENJXZ12BetPrediction } from '../utils/mathPrediction';
import {
  generateHeadToHeadHistory,
  generateIndividualRecentForm,
  generateRealisticIndividualOdds,
} from '../utils/teamAnalytics';
import { deduplicateMatchList, getCanonicalTeamName } from '../utils/teamNormalizer';
import {
  fetchApiFootballFixturesByLeague,
  getApiFootballDiagnostics,
  isApiFootballConfigured,
  resolveApiFootballLeague,
} from './apiFootballV3Client';

export interface CatalogCompetitionDef {
  id: string;
  name: string;
  countryId: string;
  countryName: string;
  countryCode: string;
  region: WorldRegionId;
  espnSlug?: string;
  fdCode?: string;
  isWomen?: boolean;
  isCup?: boolean;
  aliases?: string[];
  feedAvailable: boolean;
}

export const WORLD_COUNTRY_ORDER: Array<{
  id: string;
  name: string;
  code: string;
  region: WorldRegionId;
}> = [
  { id: 'int', name: 'Compétitions Internationales', code: 'UN', region: 'international' },
  { id: 'de', name: 'Allemagne', code: 'DE', region: 'europe' },
  { id: 'gb-eng', name: 'Angleterre', code: 'GB-ENG', region: 'europe' },
  { id: 'es', name: 'Espagne', code: 'ES', region: 'europe' },
  { id: 'it', name: 'Italie', code: 'IT', region: 'europe' },
  { id: 'fr', name: 'France', code: 'FR', region: 'europe' },
  { id: 'caf', name: 'Afrique (CAF)', code: 'CAF', region: 'africa' },
  { id: 'ci', name: "Côte d'Ivoire", code: 'CI', region: 'africa' },
  { id: 'cm', name: 'Cameroun', code: 'CM', region: 'africa' },
  { id: 'sn', name: 'Sénégal', code: 'SN', region: 'africa' },
  { id: 'ng', name: 'Nigeria', code: 'NG', region: 'africa' },
  { id: 'za', name: 'Afrique du Sud', code: 'ZA', region: 'africa' },
  { id: 'dz', name: 'Algérie', code: 'DZ', region: 'africa' },
  { id: 'ma', name: 'Maroc', code: 'MA', region: 'africa' },
  { id: 'tn', name: 'Tunisie', code: 'TN', region: 'africa' },
  { id: 'eg', name: 'Égypte', code: 'EG', region: 'africa' },
  { id: 'gh', name: 'Ghana', code: 'GH', region: 'africa' },
  { id: 'ke', name: 'Kenya', code: 'KE', region: 'africa' },
  { id: 'ug', name: 'Ouganda', code: 'UG', region: 'africa' },
  { id: 'zw', name: 'Zimbabwe', code: 'ZW', region: 'africa' },
  { id: 'nl', name: 'Pays-Bas', code: 'NL', region: 'europe' },
  { id: 'pt', name: 'Portugal', code: 'PT', region: 'europe' },
  { id: 'be', name: 'Belgique', code: 'BE', region: 'europe' },
  { id: 'tr', name: 'Turquie', code: 'TR', region: 'europe' },
  { id: 'gb-sct', name: 'Écosse', code: 'GB-SCT', region: 'europe' },
  { id: 'gr', name: 'Grèce', code: 'GR', region: 'europe' },
  { id: 'ch', name: 'Suisse', code: 'CH', region: 'europe' },
  { id: 'at', name: 'Autriche', code: 'AT', region: 'europe' },
  { id: 'br', name: 'Brésil', code: 'BR', region: 'americas' },
  { id: 'ar', name: 'Argentine', code: 'AR', region: 'americas' },
  { id: 'us', name: 'États-Unis', code: 'US', region: 'americas' },
  { id: 'mx', name: 'Mexique', code: 'MX', region: 'americas' },
  { id: 'sa', name: 'Arabie Saoudite', code: 'SA', region: 'asia_oceania' },
  { id: 'jp', name: 'Japon', code: 'JP', region: 'asia_oceania' },
  { id: 'au', name: 'Australie', code: 'AU', region: 'asia_oceania' },
];

export const WORLD_COMPETITIONS_CATALOG: CatalogCompetitionDef[] = [
  // ALLEMAGNE
  {
    id: 'ger.1',
    name: 'Bundesliga',
    countryId: 'de',
    countryName: 'Allemagne',
    countryCode: 'DE',
    region: 'europe',
    espnSlug: 'ger.1',
    fdCode: 'BL1',
    aliases: ['german bundesliga'],
    feedAvailable: true,
  },
  {
    id: 'ger.2',
    name: '2. Bundesliga',
    countryId: 'de',
    countryName: 'Allemagne',
    countryCode: 'DE',
    region: 'europe',
    espnSlug: 'ger.2',
    aliases: ['german 2. bundesliga'],
    feedAvailable: true,
  },
  {
    id: 'ger.dfb_pokal',
    name: 'DFB Pokal',
    countryId: 'de',
    countryName: 'Allemagne',
    countryCode: 'DE',
    region: 'europe',
    espnSlug: 'ger.dfb_pokal',
    isCup: true,
    aliases: ['german cup'],
    feedAvailable: true,
  },
  {
    id: 'ger.super_cup',
    name: "Supercoupe d'Allemagne",
    countryId: 'de',
    countryName: 'Allemagne',
    countryCode: 'DE',
    region: 'europe',
    espnSlug: 'ger.super_cup',
    isCup: true,
    aliases: ['german supercup'],
    feedAvailable: true,
  },

  // ANGLETERRE
  {
    id: 'eng.1',
    name: 'Premier League',
    countryId: 'gb-eng',
    countryName: 'Angleterre',
    countryCode: 'GB-ENG',
    region: 'europe',
    espnSlug: 'eng.1',
    fdCode: 'PL',
    aliases: ['english premier league'],
    feedAvailable: true,
  },
  {
    id: 'eng.2',
    name: 'Championship',
    countryId: 'gb-eng',
    countryName: 'Angleterre',
    countryCode: 'GB-ENG',
    region: 'europe',
    espnSlug: 'eng.2',
    fdCode: 'ELC',
    aliases: ['english league championship'],
    feedAvailable: true,
  },
  {
    id: 'eng.3',
    name: 'League One',
    countryId: 'gb-eng',
    countryName: 'Angleterre',
    countryCode: 'GB-ENG',
    region: 'europe',
    espnSlug: 'eng.3',
    aliases: ['english league one'],
    feedAvailable: true,
  },
  {
    id: 'eng.4',
    name: 'League Two',
    countryId: 'gb-eng',
    countryName: 'Angleterre',
    countryCode: 'GB-ENG',
    region: 'europe',
    espnSlug: 'eng.4',
    aliases: ['english league two'],
    feedAvailable: true,
  },
  {
    id: 'eng.5',
    name: 'National League',
    countryId: 'gb-eng',
    countryName: 'Angleterre',
    countryCode: 'GB-ENG',
    region: 'europe',
    espnSlug: 'eng.5',
    aliases: ['english national league'],
    feedAvailable: true,
  },
  {
    id: 'eng.fa',
    name: 'FA Cup',
    countryId: 'gb-eng',
    countryName: 'Angleterre',
    countryCode: 'GB-ENG',
    region: 'europe',
    espnSlug: 'eng.fa',
    isCup: true,
    aliases: ['english fa cup'],
    feedAvailable: true,
  },
  {
    id: 'eng.league_cup',
    name: 'League Cup (Carabao Cup)',
    countryId: 'gb-eng',
    countryName: 'Angleterre',
    countryCode: 'GB-ENG',
    region: 'europe',
    espnSlug: 'eng.league_cup',
    isCup: true,
    aliases: ['english carabao cup', 'carabao cup', 'efl cup'],
    feedAvailable: true,
  },
  {
    id: 'eng.w.1',
    name: 'WSL Féminine (Angleterre)',
    countryId: 'gb-eng',
    countryName: 'Angleterre',
    countryCode: 'GB-ENG',
    region: 'europe',
    espnSlug: 'eng.w.1',
    isWomen: true,
    aliases: ["english women's super league"],
    feedAvailable: true,
  },

  // ESPAGNE
  {
    id: 'esp.1',
    name: 'La Liga',
    countryId: 'es',
    countryName: 'Espagne',
    countryCode: 'ES',
    region: 'europe',
    espnSlug: 'esp.1',
    fdCode: 'PD',
    aliases: ['spanish laliga', 'primera division'],
    feedAvailable: true,
  },
  {
    id: 'esp.2',
    name: 'Segunda División',
    countryId: 'es',
    countryName: 'Espagne',
    countryCode: 'ES',
    region: 'europe',
    espnSlug: 'esp.2',
    aliases: ['la liga 2', 'spanish laliga 2'],
    feedAvailable: true,
  },
  {
    id: 'esp.copa_del_rey',
    name: 'Copa del Rey',
    countryId: 'es',
    countryName: 'Espagne',
    countryCode: 'ES',
    region: 'europe',
    espnSlug: 'esp.copa_del_rey',
    isCup: true,
    aliases: ['spanish copa del rey'],
    feedAvailable: true,
  },
  {
    id: 'esp.super_cup',
    name: "Supercoupe d'Espagne",
    countryId: 'es',
    countryName: 'Espagne',
    countryCode: 'ES',
    region: 'europe',
    espnSlug: 'esp.super_cup',
    isCup: true,
    aliases: ['spanish supercopa'],
    feedAvailable: true,
  },
  {
    id: 'esp.w.1',
    name: 'Liga F Féminine (Espagne)',
    countryId: 'es',
    countryName: 'Espagne',
    countryCode: 'ES',
    region: 'europe',
    espnSlug: 'esp.w.1',
    isWomen: true,
    aliases: ['spanish liga f'],
    feedAvailable: true,
  },

  // ITALIE
  {
    id: 'ita.1',
    name: 'Serie A',
    countryId: 'it',
    countryName: 'Italie',
    countryCode: 'IT',
    region: 'europe',
    espnSlug: 'ita.1',
    fdCode: 'SA',
    aliases: ['italian serie a'],
    feedAvailable: true,
  },
  {
    id: 'ita.2',
    name: 'Serie B',
    countryId: 'it',
    countryName: 'Italie',
    countryCode: 'IT',
    region: 'europe',
    espnSlug: 'ita.2',
    aliases: ['italian serie b'],
    feedAvailable: true,
  },
  {
    id: 'ita.3',
    name: 'Serie C',
    countryId: 'it',
    countryName: 'Italie',
    countryCode: 'IT',
    region: 'europe',
    espnSlug: 'ita.3',
    aliases: ['italian serie c', 'italian serie c1-a'],
    feedAvailable: true,
  },
  {
    id: 'ita.coppa_italia',
    name: 'Coppa Italia',
    countryId: 'it',
    countryName: 'Italie',
    countryCode: 'IT',
    region: 'europe',
    espnSlug: 'ita.coppa_italia',
    isCup: true,
    feedAvailable: true,
  },
  {
    id: 'ita.super_cup',
    name: "Supercoupe d'Italie",
    countryId: 'it',
    countryName: 'Italie',
    countryCode: 'IT',
    region: 'europe',
    espnSlug: 'ita.super_cup',
    isCup: true,
    aliases: ['italian supercoppa'],
    feedAvailable: true,
  },

  // FRANCE
  {
    id: 'fra.1',
    name: 'Ligue 1',
    countryId: 'fr',
    countryName: 'France',
    countryCode: 'FR',
    region: 'europe',
    espnSlug: 'fra.1',
    fdCode: 'FL1',
    aliases: ['french ligue 1'],
    feedAvailable: true,
  },
  {
    id: 'fra.2',
    name: 'Ligue 2',
    countryId: 'fr',
    countryName: 'France',
    countryCode: 'FR',
    region: 'europe',
    espnSlug: 'fra.2',
    aliases: ['french ligue 2'],
    feedAvailable: true,
  },
  {
    id: 'fra.coupe_de_france',
    name: 'Coupe de France',
    countryId: 'fr',
    countryName: 'France',
    countryCode: 'FR',
    region: 'europe',
    espnSlug: 'fra.coupe_de_france',
    isCup: true,
    feedAvailable: true,
  },
  {
    id: 'fra.w.1',
    name: 'Première Ligue Féminine',
    countryId: 'fr',
    countryName: 'France',
    countryCode: 'FR',
    region: 'europe',
    espnSlug: 'fra.w.1',
    isWomen: true,
    aliases: ['french première ligue'],
    feedAvailable: true,
  },

  // COMPÉTITIONS INTERNATIONALES & UEFA & MONDE
  {
    id: 'uefa.champions',
    name: 'Ligue des champions UEFA',
    countryId: 'int',
    countryName: 'Compétitions Internationales',
    countryCode: 'UN',
    region: 'international',
    espnSlug: 'uefa.champions',
    fdCode: 'CL',
    aliases: ['ligue des champions', 'uefa champions league'],
    feedAvailable: true,
  },
  {
    id: 'uefa.europa',
    name: 'Ligue Europa',
    countryId: 'int',
    countryName: 'Compétitions Internationales',
    countryCode: 'UN',
    region: 'international',
    espnSlug: 'uefa.europa',
    aliases: ['europa league', 'uefa europa league'],
    feedAvailable: true,
  },
  {
    id: 'uefa.europa.conf',
    name: 'Ligue Conférence UEFA',
    countryId: 'int',
    countryName: 'Compétitions Internationales',
    countryCode: 'UN',
    region: 'international',
    espnSlug: 'uefa.europa.conf',
    aliases: ['conference league', 'uefa conference league'],
    feedAvailable: true,
  },
  {
    id: 'uefa.nations',
    name: 'Ligue des nations UEFA',
    countryId: 'int',
    countryName: 'Compétitions Internationales',
    countryCode: 'UN',
    region: 'international',
    espnSlug: 'uefa.nations',
    fdCode: 'UNL',
    aliases: ['uefa nations league'],
    feedAvailable: true,
  },
  {
    id: 'uefa.super_cup',
    name: 'Supercoupe UEFA',
    countryId: 'int',
    countryName: 'Compétitions Internationales',
    countryCode: 'UN',
    region: 'international',
    espnSlug: 'uefa.super_cup',
    isCup: true,
    feedAvailable: true,
  },
  {
    id: 'uefa.wchampions',
    name: 'Ligue des champions féminine UEFA',
    countryId: 'int',
    countryName: 'Compétitions Internationales',
    countryCode: 'UN',
    region: 'international',
    espnSlug: 'uefa.wchampions',
    isWomen: true,
    aliases: ["uefa women's champions league"],
    feedAvailable: true,
  },
  {
    id: 'uefa.weuro',
    name: 'Euro Féminin UEFA',
    countryId: 'int',
    countryName: 'Compétitions Internationales',
    countryCode: 'UN',
    region: 'international',
    espnSlug: 'uefa.weuro',
    isWomen: true,
    feedAvailable: true,
  },
  {
    id: 'fifa.world',
    name: 'Coupe du Monde FIFA',
    countryId: 'int',
    countryName: 'Compétitions Internationales',
    countryCode: 'UN',
    region: 'international',
    espnSlug: 'fifa.world',
    fdCode: 'WC',
    aliases: ['coupe du monde'],
    feedAvailable: true,
  },
  {
    id: 'fifa.wwc',
    name: 'Coupe du Monde Féminine FIFA',
    countryId: 'int',
    countryName: 'Compétitions Internationales',
    countryCode: 'UN',
    region: 'international',
    espnSlug: 'fifa.wwc',
    isWomen: true,
    feedAvailable: true,
  },
  {
    id: 'fifa.friendly',
    name: 'Matchs Amicaux Internationaux',
    countryId: 'int',
    countryName: 'Compétitions Internationales',
    countryCode: 'UN',
    region: 'international',
    espnSlug: 'fifa.friendly',
    aliases: ['international friendly'],
    feedAvailable: true,
  },
  {
    id: 'conmebol.libertadores',
    name: 'Copa Libertadores',
    countryId: 'int',
    countryName: 'Compétitions Internationales',
    countryCode: 'UN',
    region: 'international',
    espnSlug: 'conmebol.libertadores',
    fdCode: 'CLI',
    aliases: ['conmebol libertadores'],
    feedAvailable: true,
  },
  {
    id: 'conmebol.sudamericana',
    name: 'Copa Sudamericana',
    countryId: 'int',
    countryName: 'Compétitions Internationales',
    countryCode: 'UN',
    region: 'international',
    espnSlug: 'conmebol.sudamericana',
    aliases: ['conmebol sudamericana'],
    feedAvailable: true,
  },
  {
    id: 'afc.champions',
    name: 'AFC Ligue des Champions',
    countryId: 'int',
    countryName: 'Compétitions Internationales',
    countryCode: 'UN',
    region: 'international',
    espnSlug: 'afc.champions',
    aliases: ['afc champions league elite'],
    feedAvailable: true,
  },

  // AFRIQUE (COMPÉTITIONS CAF + PAYS AFRICAINS)
  {
    id: 'caf.champions',
    name: 'Ligue des champions CAF',
    countryId: 'caf',
    countryName: 'Afrique (CAF)',
    countryCode: 'CAF',
    region: 'africa',
    espnSlug: 'caf.champions',
    aliases: ['caf ligue des champions', 'caf champions league'],
    feedAvailable: true,
  },
  {
    id: 'caf.confed',
    name: 'Coupe de la Confédération CAF',
    countryId: 'caf',
    countryName: 'Afrique (CAF)',
    countryCode: 'CAF',
    region: 'africa',
    espnSlug: 'caf.confed',
    isCup: true,
    aliases: ['caf confederation cup'],
    feedAvailable: true,
  },
  {
    id: 'caf.nations',
    name: "Coupe d'Afrique des nations (CAN)",
    countryId: 'caf',
    countryName: 'Afrique (CAF)',
    countryCode: 'CAF',
    region: 'africa',
    espnSlug: 'caf.nations',
    aliases: ['africa cup of nations'],
    feedAvailable: true,
  },
  {
    id: 'caf.w.nations',
    name: 'CAN Féminine',
    countryId: 'caf',
    countryName: 'Afrique (CAF)',
    countryCode: 'CAF',
    region: 'africa',
    espnSlug: 'caf.w.nations',
    isWomen: true,
    aliases: ["women's africa cup of nations"],
    feedAvailable: true,
  },
  {
    id: 'nga.1',
    name: 'NPFL (Nigeria Premier League)',
    countryId: 'ng',
    countryName: 'Nigeria',
    countryCode: 'NG',
    region: 'africa',
    espnSlug: 'nga.1',
    aliases: ['nigerian professional league'],
    feedAvailable: true,
  },
  {
    id: 'rsa.1',
    name: 'PSL Premiership (Afrique du Sud)',
    countryId: 'za',
    countryName: 'Afrique du Sud',
    countryCode: 'ZA',
    region: 'africa',
    espnSlug: 'rsa.1',
    aliases: ['south african premiership'],
    feedAvailable: true,
  },
  {
    id: 'gha.1',
    name: 'Ghana Premier League',
    countryId: 'gh',
    countryName: 'Ghana',
    countryCode: 'GH',
    region: 'africa',
    espnSlug: 'gha.1',
    aliases: ['ghanaian premier league'],
    feedAvailable: true,
  },
  {
    id: 'ken.1',
    name: 'Kenya Premier League',
    countryId: 'ke',
    countryName: 'Kenya',
    countryCode: 'KE',
    region: 'africa',
    espnSlug: 'ken.1',
    aliases: ['kenyan premier league'],
    feedAvailable: true,
  },
  {
    id: 'uga.1',
    name: 'Uganda Premier League',
    countryId: 'ug',
    countryName: 'Ouganda',
    countryCode: 'UG',
    region: 'africa',
    espnSlug: 'uga.1',
    aliases: ['ugandan premier league'],
    feedAvailable: true,
  },
  {
    id: 'zim.1',
    name: 'Zimbabwe Premier Soccer League',
    countryId: 'zw',
    countryName: 'Zimbabwe',
    countryCode: 'ZW',
    region: 'africa',
    espnSlug: 'zim.1',
    aliases: ['zimbabwean premier soccer league'],
    feedAvailable: true,
  },
  // Pays africains majeurs sans flux public ESPN/FD actif (transparence 0 faux match)
  {
    id: 'ci.1',
    name: "Ligue 1 Lonaci (Côte d'Ivoire)",
    countryId: 'ci',
    countryName: "Côte d'Ivoire",
    countryCode: 'CI',
    region: 'africa',
    feedAvailable: false,
  },
  {
    id: 'cm.1',
    name: 'Elite One (Cameroun)',
    countryId: 'cm',
    countryName: 'Cameroun',
    countryCode: 'CM',
    region: 'africa',
    feedAvailable: false,
  },
  {
    id: 'sn.1',
    name: 'Ligue 1 (Sénégal)',
    countryId: 'sn',
    countryName: 'Sénégal',
    countryCode: 'SN',
    region: 'africa',
    feedAvailable: false,
  },
  {
    id: 'dz.1',
    name: 'Ligue 1 Mobilis (Algérie)',
    countryId: 'dz',
    countryName: 'Algérie',
    countryCode: 'DZ',
    region: 'africa',
    feedAvailable: false,
  },
  {
    id: 'ma.1',
    name: 'Botola Pro (Maroc)',
    countryId: 'ma',
    countryName: 'Maroc',
    countryCode: 'MA',
    region: 'africa',
    feedAvailable: false,
  },
  {
    id: 'tn.1',
    name: 'Ligue 1 Pro (Tunisie)',
    countryId: 'tn',
    countryName: 'Tunisie',
    countryCode: 'TN',
    region: 'africa',
    feedAvailable: false,
  },
  {
    id: 'eg.1',
    name: 'Premier Ligue (Égypte)',
    countryId: 'eg',
    countryName: 'Égypte',
    countryCode: 'EG',
    region: 'africa',
    aliases: [
      'egyptian premier league',
      'premier league egypt',
      'nile league',
      'egypt premier league',
      "championnat d'égypte",
      "championnat d'égypte. première ligue",
      "championnat d'égypte. premiere ligue",
    ],
    feedAvailable: true,
  },

  // AUTRES CHAMPIONNATS EUROPÉENS
  {
    id: 'ned.1',
    name: 'Eredivisie',
    countryId: 'nl',
    countryName: 'Pays-Bas',
    countryCode: 'NL',
    region: 'europe',
    espnSlug: 'ned.1',
    fdCode: 'DED',
    aliases: ['dutch eredivisie'],
    feedAvailable: true,
  },
  {
    id: 'ned.2',
    name: 'Eerste Divisie',
    countryId: 'nl',
    countryName: 'Pays-Bas',
    countryCode: 'NL',
    region: 'europe',
    espnSlug: 'ned.2',
    aliases: ['dutch keuken kampioen divisie'],
    feedAvailable: true,
  },
  {
    id: 'por.1',
    name: 'Primeira Liga',
    countryId: 'pt',
    countryName: 'Portugal',
    countryCode: 'PT',
    region: 'europe',
    espnSlug: 'por.1',
    fdCode: 'PPL',
    aliases: ['portuguese primeira liga'],
    feedAvailable: true,
  },
  {
    id: 'bel.1',
    name: 'Pro League',
    countryId: 'be',
    countryName: 'Belgique',
    countryCode: 'BE',
    region: 'europe',
    espnSlug: 'bel.1',
    aliases: ['belgian pro league'],
    feedAvailable: true,
  },
  {
    id: 'tur.1',
    name: 'Süper Lig',
    countryId: 'tr',
    countryName: 'Turquie',
    countryCode: 'TR',
    region: 'europe',
    espnSlug: 'tur.1',
    aliases: ['turkish super lig'],
    feedAvailable: true,
  },
  {
    id: 'tur.turkiye_kupasi',
    name: 'Coupe de Turquie',
    countryId: 'tr',
    countryName: 'Turquie',
    countryCode: 'TR',
    region: 'europe',
    isCup: true,
    aliases: [
      'turkish cup',
      'turkiye kupasi',
      'ziraat turkiye kupasi',
      'turkey cup',
      'coupe de turquie',
      'turquie. coupe',
    ],
    feedAvailable: true,
  },
  {
    id: 'sco.1',
    name: 'Premiership',
    countryId: 'gb-sct',
    countryName: 'Écosse',
    countryCode: 'GB-SCT',
    region: 'europe',
    espnSlug: 'sco.1',
    aliases: ['scottish premiership'],
    feedAvailable: true,
  },
  {
    id: 'sco.2',
    name: 'Championship (Écosse)',
    countryId: 'gb-sct',
    countryName: 'Écosse',
    countryCode: 'GB-SCT',
    region: 'europe',
    espnSlug: 'sco.2',
    aliases: ['scottish championship'],
    feedAvailable: true,
  },
  {
    id: 'gre.1',
    name: 'Superligue Ellàda (Grèce)',
    countryId: 'gr',
    countryName: 'Grèce',
    countryCode: 'GR',
    region: 'europe',
    espnSlug: 'gre.1',
    aliases: [
      'greek super league',
      'super league (grèce)',
      'super league greece',
      'superligue ellada',
      'super league 1',
      'championnat de grèce. superligue elláda',
      'championnat de grèce. superligue ellada',
      'superligue elláda',
    ],
    feedAvailable: true,
  },
  {
    id: 'gre.cup',
    name: 'Coupe de Grèce',
    countryId: 'gr',
    countryName: 'Grèce',
    countryCode: 'GR',
    region: 'europe',
    isCup: true,
    aliases: ['greek cup', 'kypello elladas', 'greece cup', 'coupe de grèce', 'grèce. coupe'],
    feedAvailable: true,
  },
  {
    id: 'sui.1',
    name: 'Super League (Suisse)',
    countryId: 'ch',
    countryName: 'Suisse',
    countryCode: 'CH',
    region: 'europe',
    espnSlug: 'sui.1',
    aliases: ['swiss super league'],
    feedAvailable: true,
  },
  {
    id: 'aut.1',
    name: 'Bundesliga (Autriche)',
    countryId: 'at',
    countryName: 'Autriche',
    countryCode: 'AT',
    region: 'europe',
    espnSlug: 'aut.1',
    aliases: ['austrian bundesliga'],
    feedAvailable: true,
  },

  // AMÉRIQUES & ASIE/OCÉANIE
  {
    id: 'bra.1',
    name: 'Série A Brasil',
    countryId: 'br',
    countryName: 'Brésil',
    countryCode: 'BR',
    region: 'americas',
    espnSlug: 'bra.1',
    fdCode: 'BSA',
    aliases: ['brazilian serie a'],
    feedAvailable: true,
  },
  {
    id: 'bra.2',
    name: 'Série B Brasil',
    countryId: 'br',
    countryName: 'Brésil',
    countryCode: 'BR',
    region: 'americas',
    espnSlug: 'bra.2',
    aliases: ['brazilian serie b'],
    feedAvailable: true,
  },
  {
    id: 'arg.1',
    name: 'Primera División',
    countryId: 'ar',
    countryName: 'Argentine',
    countryCode: 'AR',
    region: 'americas',
    espnSlug: 'arg.1',
    aliases: ['argentine liga profesional de fútbol'],
    feedAvailable: true,
  },
  {
    id: 'usa.1',
    name: 'MLS',
    countryId: 'us',
    countryName: 'États-Unis',
    countryCode: 'US',
    region: 'americas',
    espnSlug: 'usa.1',
    feedAvailable: true,
  },
  {
    id: 'usa.nwsl',
    name: 'NWSL Féminine',
    countryId: 'us',
    countryName: 'États-Unis',
    countryCode: 'US',
    region: 'americas',
    espnSlug: 'usa.nwsl',
    isWomen: true,
    feedAvailable: true,
  },
  {
    id: 'mex.1',
    name: 'Liga MX',
    countryId: 'mx',
    countryName: 'Mexique',
    countryCode: 'MX',
    region: 'americas',
    espnSlug: 'mex.1',
    aliases: ['mexican liga bbva mx'],
    feedAvailable: true,
  },
  {
    id: 'ksa.1',
    name: 'Saudi Pro League',
    countryId: 'sa',
    countryName: 'Arabie Saoudite',
    countryCode: 'SA',
    region: 'asia_oceania',
    espnSlug: 'ksa.1',
    feedAvailable: true,
  },
  {
    id: 'ksa.super_cup',
    name: "Super coupe d'Arabie Saoudite",
    countryId: 'sa',
    countryName: 'Arabie Saoudite',
    countryCode: 'SA',
    region: 'asia_oceania',
    isCup: true,
    aliases: [
      'saudi super cup',
      'super cup',
      'saudi arabia super cup',
      "supercoupe d'arabie saoudite",
      "super coupe d'arabie saoudite",
      'arabie saoudite. super coupe',
    ],
    feedAvailable: true,
  },
  {
    id: 'jpn.1',
    name: 'J1 League (Japon)',
    countryId: 'jp',
    countryName: 'Japon',
    countryCode: 'JP',
    region: 'asia_oceania',
    espnSlug: 'jpn.1',
    aliases: ['japanese j.league'],
    feedAvailable: true,
  },
  {
    id: 'aus.1',
    name: 'A-League Men',
    countryId: 'au',
    countryName: 'Australie',
    countryCode: 'AU',
    region: 'asia_oceania',
    espnSlug: 'aus.1',
    aliases: ['australian a-league men'],
    feedAvailable: true,
  },
];

// Slugs ESPN additionnels non inclus dans la boucle 60s de server.ts
const CORE_ESPN_SLUGS = new Set([
  'uefa.nations',
  'fifa.friendly',
  'uefa.champions',
  'uefa.europa',
  'uefa.europa.conf',
  'conmebol.libertadores',
  'caf.champions',
  'eng.1',
  'esp.1',
  'ita.1',
  'ger.1',
  'fra.1',
  'eng.2',
  'esp.2',
  'ita.2',
  'ger.2',
  'fra.2',
  'ned.1',
  'por.1',
  'tur.1',
  'bel.1',
  'sco.1',
  'sco.2',
  'gre.1',
  'rsa.1',
  'bra.1',
  'arg.1',
  'usa.1',
  'ksa.1',
  'mex.1',
]);

// Compétitions prioritaires dont on récupère systématiquement les prochaines journées réelles du calendrier ESPN
const PRIORITY_CALENDAR_SLUGS = new Set([
  'ita.1',
  'ita.2',
  'ita.3',
  'ita.coppa_italia',
  'fra.1',
  'fra.2',
  'fra.coupe_de_france',
  'eng.1',
  'eng.2',
  'eng.fa',
  'eng.league_cup',
  'esp.1',
  'esp.2',
  'esp.copa_del_rey',
  'ger.1',
  'ger.2',
  'ger.dfb_pokal',
  'ned.1',
  'por.1',
  'bel.1',
  'tur.1',
  'sco.1',
  'sco.2',
  'gre.1',
  'rsa.1',
  'ksa.1',
  'uefa.champions',
  'uefa.europa',
  'uefa.europa.conf',
  'caf.champions',
  'caf.confed',
]);

// Correspondance nom de pays FR -> EN pour /leagues sur API-Football v3
const COUNTRY_FR_TO_EN: Record<string, string> = {
  de: 'Germany',
  'gb-eng': 'England',
  es: 'Spain',
  it: 'Italy',
  fr: 'France',
  nl: 'Netherlands',
  pt: 'Portugal',
  be: 'Belgium',
  tr: 'Turkey',
  'gb-sct': 'Scotland',
  gr: 'Greece',
  ch: 'Switzerland',
  at: 'Austria',
  br: 'Brazil',
  ar: 'Argentina',
  us: 'USA',
  mx: 'Mexico',
  sa: 'Saudi-Arabia',
  jp: 'Japan',
  au: 'Australia',
  ng: 'Nigeria',
  za: 'South-Africa',
  gh: 'Ghana',
  ke: 'Kenya',
  ug: 'Uganda',
  zw: 'Zimbabwe',
  ci: 'Ivory-Coast',
  cm: 'Cameroon',
  sn: 'Senegal',
  dz: 'Algeria',
  ma: 'Morocco',
  tn: 'Tunisia',
  eg: 'Egypt',
  int: 'World',
  caf: 'World',
};

interface CompetitionFeedDiag {
  status: 'OK' | 'NO_MATCHES' | 'ERROR' | 'UNAVAILABLE';
  message?: string;
  activeSeason?: number;
  apiFootballLeagueId?: number;
  sourceUsed?: string;
  updatedAt: number;
}

const competitionFeedDiagnostics = new Map<string, CompetitionFeedDiag>();

let cachedExtraEspnMatches: MatchData[] = [];
let lastExtraFetchAt = 0;

function formatAbidjanDateParts(isoOrMs: string | number): { dateISO: string; timeHHMM: string; timestampMs: number } {
  const dt = new Date(isoOrMs);
  if (isNaN(dt.getTime())) {
    const now = new Date();
    return {
      dateISO: now.toISOString().split('T')[0],
      timeHHMM: '00:00',
      timestampMs: now.getTime(),
    };
  }
  const dateISO = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Abidjan',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt);
  const timeHHMM = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Africa/Abidjan',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(dt);
  return { dateISO, timeHHMM, timestampMs: dt.getTime() };
}

function cleanTeamName(name: string): string {
  if (!name) return 'Équipe';
  return name
    .replace(/\s+FC$/, '')
    .replace(/\s+CF$/, '')
    .replace(/^FC\s+/, '')
    .replace(/^SSC\s+/, '')
    .replace(/^AFC\s+/, '')
    .replace(/^CD\s+/, '')
    .replace(/^CR\s+/, '')
    .replace(/^EC\s+/, '')
    .trim();
}

function parseAmericanOdd(val: any): number | undefined {
  if (val === undefined || val === null) return undefined;
  const n = parseFloat(String(val).trim().replace('+', ''));
  if (isNaN(n)) return undefined;
  if (n > 0) return parseFloat((1 + n / 100).toFixed(2));
  if (n < 0) return parseFloat((1 + 100 / Math.abs(n)).toFixed(2));
  return undefined;
}

/**
 * Convertit un événement brut ESPN en MatchData normalisé (heures Africa/Abidjan).
 */
function mapEspnEventToMatchData(ev: any, compDef: CatalogCompetitionDef): MatchData | null {
  const comp = ev?.competitions?.[0];
  if (!comp) return null;
  const competitors = comp.competitors || [];
  const t1Obj = competitors.find((c: any) => c.homeAway === 'home') || competitors[0];
  const t2Obj = competitors.find((c: any) => c.homeAway === 'away') || competitors[1];
  if (!t1Obj || !t2Obj) return null;

  const team1 = getCanonicalTeamName(
    cleanTeamName(t1Obj.team?.name || t1Obj.team?.displayName || 'Équipe 1')
  );
  const team2 = getCanonicalTeamName(
    cleanTeamName(t2Obj.team?.name || t2Obj.team?.displayName || 'Équipe 2')
  );

  const o = comp.odds?.[0];
  const v1 = parseAmericanOdd(o?.moneyline?.home?.current?.odds || o?.moneyline?.home?.open?.odds);
  const vx = parseAmericanOdd(o?.moneyline?.draw?.current?.odds || o?.moneyline?.draw?.open?.odds);
  const v2 = parseAmericanOdd(o?.moneyline?.away?.current?.odds || o?.moneyline?.away?.open?.odds);

  const indStats = generateRealisticIndividualOdds(team1, team2, compDef.name);
  const effV1 = v1 || indStats.v1;
  const effVx = vx || indStats.vx;
  const effV2 = v2 || indStats.v2;
  const overTotal = Number(o?.overUnder) || indStats.overTotal;

  const last5T1 = generateIndividualRecentForm(team1, indStats.profile1.rating);
  const last5T2 = generateIndividualRecentForm(team2, indStats.profile2.rating);
  const headToHead = generateHeadToHeadHistory(team1, team2, compDef.name);

  const mathAnalysis = computeDENJXZ12BetPrediction(
    team1,
    team2,
    effV1,
    effVx,
    effV2,
    overTotal,
    undefined,
    undefined,
    { league: compDef.name, last5ResultsT1: last5T1, last5ResultsT2: last5T2, headToHead }
  );

  const parts = formatAbidjanDateParts(ev.date);
  const state = ev.status?.type?.state;
  const isLive = state === 'in';
  const isFinished = state === 'post';
  const status: 'LIVE' | 'UPCOMING' | 'FINISHED' = isLive ? 'LIVE' : isFinished ? 'FINISHED' : 'UPCOMING';
  const s1 = parseInt(t1Obj.score, 10);
  const s2 = parseInt(t2Obj.score, 10);

  return {
    id: `espn-${ev.id}`,
    league: compDef.name,
    leagueCategory: compDef.countryName,
    team1,
    team2,
    team1Logo: t1Obj.team?.logo || undefined,
    team2Logo: t2Obj.team?.logo || undefined,
    startTime: parts.timeHHMM,
    startDate: parts.dateISO,
    startTimestamp: parts.timestampMs,
    status,
    sportType: 'football',
    source: `Flux Officiel ESPN (${compDef.name})`,
    headToHead,
    score:
      (isLive || isFinished) && !isNaN(s1) && !isNaN(s2)
        ? {
            t1: s1,
            t2: s2,
            period:
              ev.status?.type?.detail ||
              ev.status?.displayClock ||
              (isLive ? 'En direct' : 'Terminé'),
          }
        : undefined,
    odds: v1 && vx && v2 ? { v1, vx, v2, overTotal } : undefined,
    isVerified: true,
    prediction: {
      badge: mathAnalysis.recommendedBet,
      confidence: mathAnalysis.confidencePercent,
      riskLevel: mathAnalysis.riskLevel,
      explanation: mathAnalysis.mathFormulaExplanation,
      reliabilityScore: mathAnalysis.reliabilityScore,
      reliabilityLabel: mathAnalysis.reliabilityLabel,
      predictedHalfTime: mathAnalysis.predictedHalfTime,
      predictedFullTime: mathAnalysis.predictedFullTime,
      secondaryBet: mathAnalysis.secondaryBet,
      safeAlternative: mathAnalysis.safeAlternative,
      safetyBet: mathAnalysis.safetyBet,
      safetyOdd: mathAnalysis.safetyOdd,
      safetyConfidence: mathAnalysis.safetyConfidence,
      primaryBetOdd: mathAnalysis.primaryBetOdd,
      probableScores: mathAnalysis.probableScores,
      topExactScore: mathAnalysis.topExactScore,
      overUnder: mathAnalysis.overUnder,
      btts: mathAnalysis.btts,
    },
    stats: {
      venue: comp.venue?.fullName || undefined,
      probT1: mathAnalysis.realFairProb1,
      probDraw: mathAnalysis.realFairProbX,
      probT2: mathAnalysis.realFairProb2,
      over25Prob: mathAnalysis.over25ProbPercent,
    },
  };
}

/**
 * Extrait les prochaines dates réelles de journée depuis `leagues[0].calendar` d'ESPN
 * (gère à la fois les tableaux de chaînes ISO et les objets de tournois/coupes).
 */
function extractUpcomingEspnCalendarDates(leagueObj: any, maxDates = 4, horizonDays = 35): string[] {
  const rawCalendar = leagueObj?.calendar;
  if (!Array.isArray(rawCalendar) || rawCalendar.length === 0) return [];

  const todayMs = Date.now() - 12 * 3600_000;
  const maxMs = Date.now() + horizonDays * 86400_000;
  const seen = new Set<string>();
  const dates: Array<{ ymd: string; ms: number }> = [];

  const pushIso = (iso: any) => {
    if (typeof iso !== 'string') return;
    const ms = Date.parse(iso);
    if (Number.isNaN(ms) || ms < todayMs || ms > maxMs) return;
    const ymd = iso.slice(0, 10).replace(/-/g, '');
    if (!/^\d{8}$/.test(ymd) || seen.has(ymd)) return;
    seen.add(ymd);
    dates.push({ ymd, ms });
  };

  for (const item of rawCalendar) {
    if (typeof item === 'string') {
      pushIso(item);
    } else if (item && typeof item === 'object') {
      if (item.startDate) pushIso(item.startDate);
      if (Array.isArray(item.entries)) {
        for (const sub of item.entries) {
          if (sub?.startDate) pushIso(sub.startDate);
        }
      }
    }
  }

  dates.sort((a, b) => a.ms - b.ms);
  return dates.slice(0, maxDates).map((d) => d.ymd);
}

/**
 * Récupère les matchs réels (récents, en direct ET prochaines journées du calendrier officiel)
 * pour une compétition ESPN précise.
 */
async function fetchEspnCompetitionWithCalendar(
  compDef: CatalogCompetitionDef,
  includeCalendarLookahead: boolean
): Promise<{ matches: MatchData[]; status: 'OK' | 'NO_MATCHES' | 'ERROR'; error?: string }> {
  if (!compDef.espnSlug) {
    return { matches: [], status: 'NO_MATCHES' };
  }
  try {
    const baseUrl = `https://site.api.espn.com/apis/site/v2/sports/soccer/${compDef.espnSlug}/scoreboard`;
    const res = await fetch(baseUrl, {
      signal: AbortSignal.timeout(4500),
      headers: { 'User-Agent': 'DENJXZ12BET/1.0' },
    });
    if (!res.ok) {
      return {
        matches: [],
        status: 'ERROR',
        error: `Flux ESPN HTTP ${res.status} pour ${compDef.name}`,
      };
    }

    const json: any = await res.json();
    const collectedEvents: any[] = Array.isArray(json?.events) ? [...json.events] : [];
    const seenEventIds = new Set<string>(collectedEvents.map((e) => String(e?.id || '')));

    if (includeCalendarLookahead) {
      const upcomingDates = extractUpcomingEspnCalendarDates(json?.leagues?.[0], 4, 35);
      if (upcomingDates.length > 0) {
        const extraResults = await Promise.allSettled(
          upcomingDates.map(async (ymd) => {
            const r = await fetch(`${baseUrl}?dates=${ymd}`, {
              signal: AbortSignal.timeout(4000),
              headers: { 'User-Agent': 'DENJXZ12BET/1.0' },
            });
            if (!r.ok) return [] as any[];
            const j: any = await r.json();
            return Array.isArray(j?.events) ? j.events : [];
          })
        );
        for (const er of extraResults) {
          if (er.status !== 'fulfilled') continue;
          for (const ev of er.value) {
            const eid = String(ev?.id || '');
            if (eid && !seenEventIds.has(eid)) {
              seenEventIds.add(eid);
              collectedEvents.push(ev);
            }
          }
        }
      }
    }

    const mapped: MatchData[] = [];
    for (const ev of collectedEvents) {
      const m = mapEspnEventToMatchData(ev, compDef);
      if (m) mapped.push(m);
    }

    const resultStatus: 'OK' | 'NO_MATCHES' = mapped.length > 0 ? 'OK' : 'NO_MATCHES';
    competitionFeedDiagnostics.set(compDef.id, {
      status: resultStatus,
      message:
        resultStatus === 'OK'
          ? `${mapped.length} match(s) réel(s) récupéré(s)`
          : 'Aucun match réellement programmé sur le flux ESPN pour cette compétition.',
      sourceUsed: `ESPN (${compDef.espnSlug})`,
      updatedAt: Date.now(),
    });
    return { matches: mapped, status: resultStatus };
  } catch (err: any) {
    const errMsg = err?.message || `Erreur réseau pour ${compDef.name}`;
    console.warn(`[Championships] ${compDef.id} (${compDef.name}):`, errMsg);
    competitionFeedDiagnostics.set(compDef.id, {
      status: 'ERROR',
      message: errMsg,
      sourceUsed: `ESPN (${compDef.espnSlug})`,
      updatedAt: Date.now(),
    });
    return { matches: [], status: 'ERROR', error: errMsg };
  }
}

let inFlightExtraFetch: Promise<MatchData[]> | null = null;

export async function fetchExtendedWorldChampionshipMatches(
  coreMatches: MatchData[],
  forceRefresh = false
): Promise<MatchData[]> {
  const now = Date.now();
  if (!forceRefresh && cachedExtraEspnMatches.length > 0 && now - lastExtraFetchAt < 5 * 60 * 1000) {
    return deduplicateMatchList([...coreMatches, ...cachedExtraEspnMatches]);
  }

  if (inFlightExtraFetch && !forceRefresh) {
    const extra = await inFlightExtraFetch;
    return deduplicateMatchList([...coreMatches, ...extra]);
  }

  const runFetch = async (): Promise<MatchData[]> => {
    // Récupère toutes les compétitions avec slug ESPN : lookahead calendrier sur les compétitions majeures
    // (Serie A/B/C, Ligue 1/2, Coupe de France, Premier League, La Liga, Bundesliga, etc.)
    const targetComps = WORLD_COMPETITIONS_CATALOG.filter(
      (c) =>
        c.feedAvailable &&
        c.espnSlug &&
        (!CORE_ESPN_SLUGS.has(c.espnSlug) || PRIORITY_CALENDAR_SLUGS.has(c.espnSlug))
    );

    const fetched: MatchData[] = [];
    const batchSize = 10;
    for (let i = 0; i < targetComps.length; i += batchSize) {
      const batch = targetComps.slice(i, i + batchSize);
      const results = await Promise.allSettled(
        batch.map((compDef) =>
          fetchEspnCompetitionWithCalendar(
            compDef,
            PRIORITY_CALENDAR_SLUGS.has(compDef.espnSlug!)
          )
        )
      );
      for (const r of results) {
        if (r.status === 'fulfilled' && r.value.matches.length > 0) {
          fetched.push(...r.value.matches);
        }
      }
    }

    // Marquer explicitement les compétitions sans flux public actif
    for (const comp of WORLD_COMPETITIONS_CATALOG) {
      if (!comp.feedAvailable && !competitionFeedDiagnostics.has(comp.id)) {
        competitionFeedDiagnostics.set(comp.id, {
          status: 'UNAVAILABLE',
          message: isApiFootballConfigured()
            ? 'En attente de synchronisation API-Football v3.'
            : 'Non couvert par les flux publics gratuits (API_FOOTBALL_KEY requise pour cette ligue).',
          updatedAt: Date.now(),
        });
      }
    }

    cachedExtraEspnMatches = deduplicateMatchList(fetched);
    lastExtraFetchAt = Date.now();
    return cachedExtraEspnMatches;
  };

  inFlightExtraFetch = runFetch().finally(() => {
    inFlightExtraFetch = null;
  });

  const extra = await inFlightExtraFetch;
  return deduplicateMatchList([...coreMatches, ...extra]);
}

export function getCachedExtendedChampionshipMatches(): MatchData[] {
  return cachedExtraEspnMatches;
}

function stripAccents(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function shortStableHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).slice(0, 6);
}

function makeDynamicLeagueId(leagueName: string): string {
  const plain = stripAccents(leagueName).trim();
  const baseSlug = plain
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!baseSlug) return '1xb-champ:autre';
  if (baseSlug.length <= 64) {
    return `1xb-champ:${baseSlug}`;
  }
  return `1xb-champ:${baseSlug.slice(0, 56)}-${shortStableHash(plain)}`;
}

function makeDynamicCountryId(rawCountry: string): string {
  const plain = stripAccents(rawCountry).trim();
  const baseSlug = plain
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!baseSlug) return '1xb-country:world';
  if (baseSlug.length <= 32) {
    return `1xb-country:${baseSlug}`;
  }
  return `1xb-country:${baseSlug.slice(0, 24)}-${shortStableHash(plain)}`;
}

export function matchBelongsToCompetition(match: MatchData, comp: CatalogCompetitionDef): boolean {
  const mLeague = (match.league || '').trim().toLowerCase();
  const cName = comp.name.trim().toLowerCase();
  if (!mLeague) return false;
  if (mLeague === cName) return true;
  if (comp.aliases && comp.aliases.some((a) => mLeague === a.toLowerCase())) {
    return true;
  }

  const mPlain = stripAccents(mLeague);
  const cPlain = stripAccents(cName);
  if (mPlain === cPlain) return true;
  if (comp.aliases && comp.aliases.some((a) => mPlain === stripAccents(a))) {
    return true;
  }

  // Correspondance exacte sans collision (ex: éviter que "Ligue 2" matche "Ligue 1" ou "2. Bundesliga" matche "Bundesliga")
  const norm = (s: string) => stripAccents(s).replace(/[^a-z0-9]/g, '');
  if (norm(mLeague) === norm(cName)) return true;

  // Cas particuliers Football-Data / ESPN / 1xBet libellés
  if (comp.id === 'esp.2' && (mPlain === 'la liga 2' || mPlain === 'laliga 2' || mPlain === 'segunda division' || mPlain.includes('espagne. seconde division'))) return true;
  if (comp.id === 'ger.1' && (mPlain.includes('allemagne. bundesliga') && !mPlain.includes('2'))) return true;
  if (comp.id === 'ger.2' && mPlain.includes('allemagne. 2. bundesliga')) return true;
  if (comp.id === 'ger.dfb_pokal' && (mPlain.includes('dfb') && mPlain.includes('pokal'))) return true;
  if (comp.id === 'eng.1' && mPlain.includes('angleterre. premier league') && !mPlain.includes('femme')) return true;
  if (comp.id === 'eng.2' && mPlain.includes('angleterre. championship')) return true;
  if (comp.id === 'eng.league_cup' && (mPlain.includes('carabao') || mPlain.includes('efl cup') || mPlain.includes('league cup'))) return true;
  if (comp.id === 'fra.1' && mPlain.includes('france. ligue 1') && !mPlain.includes('femme')) return true;
  if (comp.id === 'fra.2' && mPlain.includes('france. ligue 2')) return true;
  if (comp.id === 'ita.1' && mPlain.includes('italie. serie a') && !mPlain.includes('femme')) return true;
  if (comp.id === 'ita.2' && mPlain.includes('italie. serie b')) return true;
  if (comp.id === 'ita.3' && mPlain.includes('serie c')) return true;
  if (comp.id === 'esp.1' && mPlain.includes('espagne. la liga') && !mPlain.includes('femme')) return true;
  if (comp.id === 'tur.1' && mPlain.includes('turquie') && mPlain.includes('super lig')) return true;
  if (comp.id === 'tur.turkiye_kupasi' && mPlain.includes('coupe de turquie')) return true;
  if (comp.id === 'gre.1' && (mPlain.includes('superligue ellada') || (mPlain.includes('grece') && mPlain.includes('super league')))) return true;
  if (comp.id === 'gre.cup' && mPlain.includes('coupe de grece')) return true;
  if (comp.id === 'eg.1' && mPlain.includes('egypte') && (mPlain.includes('premiere ligue') || mPlain.includes('premier league')) && !mPlain.includes('femme') && !mPlain.includes('deuxieme')) return true;
  if (comp.id === 'ksa.1' && mPlain.includes('arabie saoudite') && (mPlain.includes('saudi pro') || mPlain.includes('premiere ligue') || mPlain.includes('division 1'))) return true;
  if (comp.id === 'ksa.super_cup' && mPlain.includes('arabie saoudite') && mPlain.includes('super coupe')) return true;
  if (comp.id === 'uefa.champions' && (mPlain === 'ligue des champions' || mPlain === 'uefa champions league' || mPlain.includes('ligue des champions uefa'))) return true;
  if (comp.id === 'uefa.europa' && (mPlain === 'europa league' || mPlain === 'ligue europa' || mPlain === 'uefa europa league')) return true;
  if (comp.id === 'uefa.europa.conf' && (mPlain === 'conference league' || mPlain.includes('conference'))) return true;
  if (comp.id === 'caf.champions' && (mPlain.includes('caf') && mPlain.includes('champion'))) return true;
  if (comp.id === 'fra.coupe_de_france' && mPlain.includes('coupe de france')) return true;
  if (comp.id === 'ita.coppa_italia' && mPlain.includes('coppa italia')) return true;
  if (comp.id === 'fifa.world' && mPlain.includes('coupe du monde') && !mPlain.includes('feminin')) return true;

  return false;
}

export function buildWorldChampionshipsOverview(
  allMatches: MatchData[],
  favoriteLeagues: string[]
): WorldChampionshipsOverviewPayload {
  const dedupedMatches = deduplicateMatchList(allMatches);
  const afDiag = getApiFootballDiagnostics();
  const competitionsWithErrors: Array<{ competitionId: string; name: string; error: string }> = [];
  const matchedMatchIds = new Set<string>();

  const summaries: WorldCompetitionSummary[] = WORLD_COMPETITIONS_CATALOG.map((comp) => {
    const compMatches = dedupedMatches.filter((m) => matchBelongsToCompetition(m, comp));
    for (const m of compMatches) matchedMatchIds.add(m.id);
    const liveCount = compMatches.filter((m) => m.status === 'LIVE').length;
    const upcomingCount = compMatches.filter((m) => m.status === 'UPCOMING').length;
    const finishedCount = compMatches.filter((m) => m.status === 'FINISHED').length;
    const diag = competitionFeedDiagnostics.get(comp.id);

    let feedStatus: WorldCompetitionSummary['feedStatus'] = !comp.feedAvailable
      ? 'UNAVAILABLE'
      : compMatches.length > 0
      ? 'OK'
      : diag?.status === 'ERROR'
      ? 'ERROR'
      : 'NO_MATCHES';

    if (feedStatus === 'ERROR' && diag?.message) {
      competitionsWithErrors.push({ competitionId: comp.id, name: comp.name, error: diag.message });
    }

    return {
      id: comp.id,
      name: comp.name,
      countryId: comp.countryId,
      countryName: comp.countryName,
      countryCode: comp.countryCode,
      region: comp.region,
      espnSlug: comp.espnSlug,
      fdCode: comp.fdCode,
      isWomen: comp.isWomen,
      isCup: comp.isCup,
      feedAvailable: comp.feedAvailable,
      feedStatus,
      feedError: feedStatus === 'ERROR' ? diag?.message : undefined,
      activeSeason: diag?.activeSeason,
      apiFootballLeagueId: diag?.apiFootballLeagueId,
      liveCount,
      upcomingCount,
      finishedCount,
      totalCount: compMatches.length,
    };
  });

  // Ajouter dynamiquement TOUS les autres championnats réels récupérés depuis 1xBet (1ère/2ème div., coupes, femmes, jeunes)
  const extraByLeague = new Map<string, MatchData[]>();
  for (const m of dedupedMatches) {
    if (matchedMatchIds.has(m.id)) continue;
    const lgName = (m.league || '').trim();
    if (!lgName) continue;
    const bucket = extraByLeague.get(lgName) || [];
    bucket.push(m);
    extraByLeague.set(lgName, bucket);
  }

  const dynamicCountriesMap = new Map<string, { id: string; name: string; code: string; region: WorldRegionId }>();
  for (const [lgName, lgMatches] of extraByLeague.entries()) {
    const sample = lgMatches[0];
    const rawCountry = (sample.leagueCategory || lgName.split('.')[0] || 'Monde').trim();
    const plainCountry = stripAccents(rawCountry);
    const existingCountry = WORLD_COUNTRY_ORDER.find(
      (c) => stripAccents(c.name) === plainCountry
    );
    const countryId = existingCountry
      ? existingCountry.id
      : makeDynamicCountryId(rawCountry);
    const countryCode = existingCountry ? existingCountry.code : rawCountry.slice(0, 2).toUpperCase() || 'UN';
    const region: WorldRegionId = existingCountry ? existingCountry.region : 'international';

    if (!existingCountry && !dynamicCountriesMap.has(countryId)) {
      dynamicCountriesMap.set(countryId, {
        id: countryId,
        name: rawCountry,
        code: countryCode,
        region,
      });
    }

    const lgPlain = stripAccents(lgName);
    summaries.push({
      id: makeDynamicLeagueId(lgName),
      name: lgName,
      countryId,
      countryName: existingCountry ? existingCountry.name : rawCountry,
      countryCode,
      region,
      isWomen: /femme|women|femin|w\b/i.test(lgPlain),
      isCup: /coupe|cup|pokal|trophe|super\s*coupe/i.test(lgPlain),
      feedAvailable: true,
      feedStatus: 'OK',
      liveCount: lgMatches.filter((m) => m.status === 'LIVE').length,
      upcomingCount: lgMatches.filter((m) => m.status === 'UPCOMING').length,
      finishedCount: lgMatches.filter((m) => m.status === 'FINISHED').length,
      totalCount: lgMatches.length,
    });
  }

  const allCountryOrders = [...WORLD_COUNTRY_ORDER, ...Array.from(dynamicCountriesMap.values())];
  const countries: WorldCountryGroup[] = allCountryOrders.map((country) => {
    const comps = summaries.filter((c) => c.countryId === country.id);
    const liveCount = comps.reduce((sum, c) => sum + c.liveCount, 0);
    const upcomingCount = comps.reduce((sum, c) => sum + c.upcomingCount, 0);
    const finishedCount = comps.reduce((sum, c) => sum + c.finishedCount, 0);
    const totalMatchesCount = comps.reduce((sum, c) => sum + c.totalCount, 0);
    return {
      id: country.id,
      name: country.name,
      code: country.code,
      region: country.region,
      competitions: comps,
      liveCount,
      upcomingCount,
      finishedCount,
      totalMatchesCount,
    };
  }).filter((c) => c.competitions.length > 0);

  const activeSources: string[] = ['1xBet Football (LiveFeed + LineFeed)'];
  if (afDiag.configured) activeSources.push('API-Football v3');
  activeSources.push('Football-Data.org', 'ESPN Calendar Scoreboard');

  return {
    generatedAt: new Date().toISOString(),
    countries,
    competitions: summaries,
    matches: dedupedMatches,
    favoriteLeagues,
    sourceDiagnostics: {
      apiFootballConfigured: afDiag.configured,
      apiFootballStatus: afDiag.status,
      activeSources,
      competitionsWithErrors,
      totalMatchesFetched: dedupedMatches.length,
      note: 'Flux temps réel 1xBet Football actif côté serveur (LiveFeed 15s + LineFeed paginé sur tous les championnats 60s), enrichi avec Football-Data.org & ESPN.',
    },
  };
}

const detailCache = new Map<
  string,
  {
    standings: ChampionshipStandingRow[];
    standingsAvailable: boolean;
    topScorers: ChampionshipTopScorer[];
    topScorersAvailable: boolean;
    sourceLabel: string;
    cachedAt: number;
  }
>();

function parseEspnForm(raw: any): string[] | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const cleaned = raw.trim().toUpperCase().replace(/[^WDLVN]/g, '');
  if (!cleaned) return undefined;
  return Array.from(cleaned)
    .slice(-5)
    .map((ch) => (ch === 'W' || ch === 'V' ? 'V' : ch === 'D' || ch === 'N' ? 'N' : 'D'));
}

async function fetchRealCompetitionTables(
  comp: CatalogCompetitionDef,
  fdApiKey: string
): Promise<{
  standings: ChampionshipStandingRow[];
  standingsAvailable: boolean;
  topScorers: ChampionshipTopScorer[];
  topScorersAvailable: boolean;
  sourceLabel: string;
}> {
  const existing = detailCache.get(comp.id);
  if (existing && Date.now() - existing.cachedAt < 5 * 60 * 1000) {
    return existing;
  }

  let standings: ChampionshipStandingRow[] = [];
  let standingsAvailable = false;
  let topScorers: ChampionshipTopScorer[] = [];
  let topScorersAvailable = false;
  const sources: string[] = [];

  // 1. Classement réel via ESPN Standings API
  if (comp.espnSlug) {
    try {
      const res = await fetch(
        `https://site.api.espn.com/apis/v2/sports/soccer/${comp.espnSlug}/standings`,
        {
          signal: AbortSignal.timeout(4500),
          headers: { 'User-Agent': 'DENJXZ12BET/1.0' },
        }
      );
      if (res.ok) {
        const json: any = await res.json();
        const entries: any[] =
          json?.children?.[0]?.standings?.entries || json?.standings?.entries || [];
        if (Array.isArray(entries) && entries.length > 0) {
          standings = entries
            .map((entry: any, idx: number): ChampionshipStandingRow => {
              const stats: any[] = Array.isArray(entry?.stats) ? entry.stats : [];
              const numStat = (names: string[]): number => {
                for (const nm of names) {
                  const s = stats.find((x) => x?.name === nm || x?.abbreviation === nm);
                  if (s && s.value !== undefined && !isNaN(Number(s.value))) {
                    return Number(s.value);
                  }
                }
                return 0;
              };
              const rank = numStat(['rank']) || idx + 1;
              const played = numStat(['gamesPlayed', 'GP']);
              const won = numStat(['wins', 'W']);
              const drawn = numStat(['ties', 'D']);
              const lost = numStat(['losses', 'L']);
              const gf = numStat(['pointsFor', 'GF']);
              const ga = numStat(['pointsAgainst', 'GA']);
              const gd = numStat(['pointDifferential', 'GD']) || gf - ga;
              const points = numStat(['points', 'PTS']);
              return {
                rank,
                team: getCanonicalTeamName(
                  String(entry?.team?.displayName || entry?.team?.name || `Équipe ${idx + 1}`)
                ),
                teamLogo: entry?.team?.logos?.[0]?.href || undefined,
                played,
                won,
                drawn,
                lost,
                goalsFor: gf,
                goalsAgainst: ga,
                diff: gd > 0 ? `+${gd}` : `${gd}`,
                points,
                form: parseEspnForm(entry?.note?.description),
              };
            })
            .sort((a, b) => a.rank - b.rank);
          if (standings.length > 0) {
            standingsAvailable = true;
            sources.push('ESPN Standings API');
          }
        }
      }
    } catch {
      // Aucun classement fictif en cas d'indisponibilité
    }
  }

  // 2. Complément Football-Data.org (Standings fallback + Meilleurs buteurs officiels)
  if (comp.fdCode && fdApiKey) {
    const fdHeaders = { 'X-Auth-Token': fdApiKey, 'User-Agent': 'DENJXZ12BET/1.0' };
    try {
      if (!standingsAvailable) {
        const sRes = await fetch(
          `https://api.football-data.org/v4/competitions/${comp.fdCode}/standings`,
          { signal: AbortSignal.timeout(4500), headers: fdHeaders }
        );
        if (sRes.ok) {
          const sJson: any = await sRes.json();
          const totalTable = Array.isArray(sJson?.standings)
            ? sJson.standings.find((t: any) => t?.type === 'TOTAL') || sJson.standings[0]
            : null;
          const rows = Array.isArray(totalTable?.table) ? totalTable.table : [];
          if (rows.length > 0) {
            standings = rows.map((row: any): ChampionshipStandingRow => ({
              rank: Number(row.position || 0),
              team: getCanonicalTeamName(
                String(row.team?.shortName || row.team?.name || 'Équipe')
              ),
              teamLogo: row.team?.crest || undefined,
              played: Number(row.playedGames || 0),
              won: Number(row.won || 0),
              drawn: Number(row.draw || 0),
              lost: Number(row.lost || 0),
              goalsFor: Number(row.goalsFor || 0),
              goalsAgainst: Number(row.goalsAgainst || 0),
              diff:
                Number(row.goalDifference || 0) > 0
                  ? `+${row.goalDifference}`
                  : `${row.goalDifference ?? 0}`,
              points: Number(row.points || 0),
              form: parseEspnForm(row.form),
            }));
            standingsAvailable = true;
            sources.push('Football-Data Standings API');
          }
        }
      }

      const scRes = await fetch(
        `https://api.football-data.org/v4/competitions/${comp.fdCode}/scorers?limit=15`,
        { signal: AbortSignal.timeout(4500), headers: fdHeaders }
      );
      if (scRes.ok) {
        const scJson: any = await scRes.json();
        const scorers = Array.isArray(scJson?.scorers) ? scJson.scorers : [];
        if (scorers.length > 0) {
          topScorers = scorers.map((sc: any, i: number): ChampionshipTopScorer => ({
            rank: i + 1,
            playerName: String(sc.player?.name || 'Joueur'),
            teamName: getCanonicalTeamName(
              String(sc.team?.shortName || sc.team?.name || 'Club')
            ),
            teamLogo: sc.team?.crest || undefined,
            goals: Number(sc.goals || 0),
            assists: typeof sc.assists === 'number' ? sc.assists : null,
            penalties: typeof sc.penalties === 'number' ? sc.penalties : null,
          }));
          topScorersAvailable = true;
          sources.push('Football-Data Scorers API');
        }
      }
    } catch {
      // Aucun buteur fictif
    }
  }

  const payload = {
    standings,
    standingsAvailable,
    topScorers,
    topScorersAvailable,
    sourceLabel: sources.length > 0 ? sources.join(' · ') : 'Flux matchs officiels',
    cachedAt: Date.now(),
  };
  detailCache.set(comp.id, payload);
  return payload;
}

export async function getWorldCompetitionDetail(
  competitionId: string,
  allMatches: MatchData[],
  fdApiKey: string
): Promise<WorldCompetitionDetailPayload | null> {
  let compDef = WORLD_COMPETITIONS_CATALOG.find((c) => c.id === competitionId);
  if (!compDef && competitionId.startsWith('1xb-champ:')) {
    const matchedSample = allMatches.find((m) => makeDynamicLeagueId(m.league || '') === competitionId);
    if (!matchedSample) return null;
    const lgName = (matchedSample.league || '').trim();
    const rawCountry = (matchedSample.leagueCategory || lgName.split('.')[0] || 'Monde').trim();
    const lgPlain = stripAccents(lgName);
    compDef = {
      id: competitionId,
      name: lgName,
      countryId: makeDynamicCountryId(rawCountry),
      countryName: rawCountry,
      countryCode: rawCountry.slice(0, 2).toUpperCase() || 'UN',
      region: 'international',
      isWomen: /femme|women|femin|w\b/i.test(lgPlain),
      isCup: /coupe|cup|pokal|trophe|super\s*coupe/i.test(lgPlain),
      aliases: [lgName.toLowerCase()],
      feedAvailable: true,
    };
  }
  if (!compDef) return null;

  let workingMatches = deduplicateMatchList(allMatches);
  let feedStatus: 'OK' | 'NO_MATCHES' | 'ERROR' | 'UNAVAILABLE' = compDef.feedAvailable ? 'NO_MATCHES' : 'UNAVAILABLE';
  let feedMessage: string | undefined;
  let activeSeason: number | undefined;
  let apiFootballLeagueId: number | undefined;
  let sourceUsed: string | undefined;

  // 1. Source prioritaire officielle API-Football v3 (si API_FOOTBALL_KEY est configurée côté serveur)
  if (isApiFootballConfigured()) {
    const countryEn = COUNTRY_FR_TO_EN[compDef.countryId] || compDef.countryName;
    const resolved = await resolveApiFootballLeague(compDef.name, countryEn, compDef.aliases || []);
    if (resolved.success && resolved.league) {
      activeSeason = resolved.league.activeSeason;
      apiFootballLeagueId = resolved.league.leagueId;
      const fromIso = new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10);
      const toIso = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);
      const fxResult = await fetchApiFootballFixturesByLeague({
        leagueId: resolved.league.leagueId,
        season: resolved.league.activeSeason,
        leagueDisplayName: compDef.name,
        leagueCategory: compDef.countryName,
        from: fromIso,
        to: toIso,
      });
      if (fxResult.success) {
        if (fxResult.matches.length > 0) {
          workingMatches = deduplicateMatchList([...fxResult.matches, ...workingMatches]);
          feedStatus = 'OK';
          sourceUsed = `API-Football v3 (ID ${resolved.league.leagueId} · Saison ${resolved.league.activeSeason})`;
        } else {
          feedStatus = 'NO_MATCHES';
          feedMessage = `Aucun match réellement disponible sur API-Football (ID ${resolved.league.leagueId}, saison ${resolved.league.activeSeason}).`;
        }
      } else {
        feedStatus = 'ERROR';
        feedMessage = fxResult.errorMessage;
      }
      competitionFeedDiagnostics.set(compDef.id, {
        status: feedStatus,
        message: feedMessage,
        activeSeason,
        apiFootballLeagueId,
        sourceUsed: sourceUsed || 'API-Football v3',
        updatedAt: Date.now(),
      });
    } else if (resolved.code !== 'INVALID_LEAGUE') {
      feedStatus = 'ERROR';
      feedMessage = resolved.errorMessage;
    }
  }

  // 2. Fallback / complément réel ESPN avec calendrier officiel si API-Football n'est pas configuré ou a échoué
  let compMatches = workingMatches
    .filter((m) => matchBelongsToCompetition(m, compDef))
    .sort((a, b) => (a.startTimestamp || 0) - (b.startTimestamp || 0));

  if (compMatches.length === 0 && compDef.espnSlug && feedStatus !== 'OK') {
    const liveEspn = await fetchEspnCompetitionWithCalendar(compDef, true);
    if (liveEspn.status === 'OK') {
      workingMatches = deduplicateMatchList([...workingMatches, ...liveEspn.matches]);
      compMatches = workingMatches
        .filter((m) => matchBelongsToCompetition(m, compDef))
        .sort((a, b) => (a.startTimestamp || 0) - (b.startTimestamp || 0));
      feedStatus = 'OK';
      sourceUsed = `ESPN Calendar (${compDef.espnSlug})`;
    } else if (liveEspn.status === 'ERROR' && !feedMessage) {
      feedStatus = 'ERROR';
      feedMessage = liveEspn.error;
    } else if (!feedMessage) {
      feedStatus = 'NO_MATCHES';
      feedMessage =
        !isApiFootballConfigured() && compDef.id === 'ita.3'
          ? 'Serie C n’a aucun match programmé sur le flux ESPN gratuit. Ajoutez API_FOOTBALL_KEY côté serveur pour activer API-Football v3.'
          : 'Aucun match réellement disponible pour cette compétition sur la période actuelle.';
    }
  } else if (compMatches.length > 0 && feedStatus !== 'OK') {
    feedStatus = 'OK';
    sourceUsed = sourceUsed || 'ESPN Calendar / Football-Data.org';
  } else if (compMatches.length === 0 && !compDef.espnSlug && !feedMessage && !isApiFootballConfigured()) {
    feedStatus = 'UNAVAILABLE';
    feedMessage = `${compDef.name} n’est pas couverte par le flux gratuit ESPN. Ajoutez API_FOOTBALL_KEY côté serveur pour activer API-Football v3.`;
  }

  const liveMatches = compMatches.filter((m) => m.status === 'LIVE');
  const upcomingMatches = compMatches.filter((m) => m.status === 'UPCOMING');
  const finishedMatches = compMatches
    .filter((m) => m.status === 'FINISHED')
    .sort((a, b) => (b.startTimestamp || 0) - (a.startTimestamp || 0));

  const tables = await fetchRealCompetitionTables(compDef, fdApiKey);

  let avgGoalsPerFinishedMatch: number | null = null;
  const finishedWithScores = finishedMatches.filter(
    (m) => typeof m.score?.t1 === 'number' && typeof m.score?.t2 === 'number'
  );
  if (finishedWithScores.length > 0) {
    const totalGoals = finishedWithScores.reduce(
      (sum, m) => sum + (m.score?.t1 || 0) + (m.score?.t2 || 0),
      0
    );
    avgGoalsPerFinishedMatch = Number((totalGoals / finishedWithScores.length).toFixed(2));
  }

  return {
    competition: {
      id: compDef.id,
      name: compDef.name,
      countryId: compDef.countryId,
      countryName: compDef.countryName,
      countryCode: compDef.countryCode,
      region: compDef.region,
      espnSlug: compDef.espnSlug,
      fdCode: compDef.fdCode,
      isWomen: compDef.isWomen,
      isCup: compDef.isCup,
      feedAvailable: compDef.feedAvailable,
      feedStatus,
      feedError: feedStatus === 'ERROR' ? feedMessage : undefined,
      activeSeason,
      apiFootballLeagueId,
      liveCount: liveMatches.length,
      upcomingCount: upcomingMatches.length,
      finishedCount: finishedMatches.length,
      totalCount: compMatches.length,
    },
    liveMatches,
    upcomingMatches,
    finishedMatches,
    standings: tables.standings,
    standingsAvailable: tables.standingsAvailable,
    topScorers: tables.topScorers,
    topScorersAvailable: tables.topScorersAvailable,
    statsSummary: {
      totalMatches: compMatches.length,
      liveCount: liveMatches.length,
      upcomingCount: upcomingMatches.length,
      finishedCount: finishedMatches.length,
      avgGoalsPerFinishedMatch,
      dataSourceLabel: sourceUsed || tables.sourceLabel,
    },
    feedDiagnostics: {
      status: feedStatus,
      message: feedMessage,
      activeSeason,
      sourceUsed,
    },
  };
}
