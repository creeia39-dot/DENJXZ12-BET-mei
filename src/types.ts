export interface RealFootballMatch {
  matchId: string;       // Identifiant unique de la rencontre
  team1: string;         // Équipe 1 réelle
  team2: string;         // Équipe 2 réelle
  startTime: string;     // Heure réelle de la rencontre
  status: 'live' | 'upcoming' | 'finished';
  competition: string;   // ex: "Ligue des Champions", "Premier League"
  source: string;        // Nom du flux officiel
  verified: boolean;     // Toujours vérifié
}

export interface FetchResult {
  success: boolean;
  matches: MatchData[];
  source: string;
  timestamp: string;
  logs: string[];
  connectionStatus: 'connected' | 'unstable' | 'disconnected';
  error?: string;
  message?: string;
}

export type TabType = 'home' | 'fifa' | 'sega' | 'fortune' | 'fortune_pomme' | 'crash' | 'aviator' | 'denjxgame' | 'football_challenge' | 'tipster_profile' | 'ai_analysis' | 'video_ai' | 'coupon' | 'history' | 'leagues' | 'favorites' | 'settings' | 'updates' | 'ai_support' | 'reviews' | 'admin';

export interface FifaMatch {
  id: string;
  oneXBetId?: string;
  isPenalty?: boolean;
  leagueId: string;
  leagueName: string;
  leagueFlag: string;
  team1: string;
  team2: string;
  team1Logo?: string;
  team2Logo?: string;
  startTime: string;
  startTimestamp?: number;
  status: 'LIVE' | 'UPCOMING' | 'FINISHED';
  elapsedTime?: string;
  score?: {
    t1: number;
    t2: number;
    halfTime?: string;
  };
  odds: {
    v1?: number;
    vx?: number;
    v2?: number;
    doubleChance1X?: number;
    doubleChanceX2?: number;
    totalGoalsUnder45?: number;
    totalGoalsOver45?: number;
    totalGoalsUnder35?: number;
    totalGoalsOver25?: number;
    totalLine?: number;
    totalUnder?: number;
    [key: string]: number | undefined;
  };
  predictionLocked?: boolean;
  prediction: {
    marketTitle: string;
    predictionTip: string;
    odd: number;
    confidence: number;
    reliabilityLabel?: string;
    reasoning: string;
    predictedHalfTime?: string;
    predictedFullTime?: string;
    secondaryBet?: {
      marketTitle: string;
      predictionTip: string;
      odd: number;
      confidence: number;
      reliabilityLabel?: string;
    };
    exactScore?: ExactScoreProb;
    exactScoresTop3?: ExactScoreProb[];
  };
  betSlipExample?: {
    betNumber: string;
    stake: number;
    win: number;
    status: 'Gain' | 'En cours' | 'Payé' | 'Perdu' | 'Non payé';
  };
}

export interface FifaLeague {
  id: string;
  name: string;
  flag: string;
  countryOrType: string;
  liveCount: number;
  upcomingCount: number;
  totalCount: number;
  matches: FifaMatch[];
}

export interface HistoricalResult {
  id: string;
  date: string;
  competition: string;
  team1: string;
  team2: string;
  team1Logo?: string;
  team2Logo?: string;
  finalScore: string;
  predictionTip: string;
  marketType: '1X2' | 'DOUBLE_CHANCE' | 'TOTAL_BUTS' | 'BTTS';
  odd: number;
  confidence: number;
  result: 'WON' | 'LOST' | 'REFUNDED';
  reasoning: string;
  verifiedOfficial: boolean;
  netGain?: number;
}

export type RiskLevel = 'PRUDENT' | 'EQUILIBRE' | 'RISQUE';

export type StatusFilter = 'all' | 'top_fiable' | 'live' | 'upcoming' | 'finished';

export interface Odds {
  v1?: number;
  vx?: number;
  v2?: number;
  openingV1?: number;
  openingVx?: number;
  openingV2?: number;
  dc1x?: number;
  dc12?: number;
  dcx2?: number;
  overTotal?: number;
  overVal?: number;
  bookmaker?: string;
  source?: string;
  isRealBookmakerOdds?: boolean;
  updatedAt?: string;
}

export interface HeadToHeadMatch {
  date: string;
  competition: string;
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  winner: 'T1' | 'T2' | 'DRAW';
  winnerName: string;
  scoreFormatted: string;
}

export interface MatchData {
  id: string;
  league: string;
  leagueCategory: string;
  team1: string;
  team2: string;
  team1Logo?: string;
  team2Logo?: string;
  startTime: string;
  startDate: string; // YYYY-MM-DD
  startTimestamp?: number;
  status: 'LIVE' | 'UPCOMING' | 'FINISHED';
  rawStatus?: string;
  sportType?: 'football';
  source?: string;
  score?: {
    t1: number;
    t2: number;
    ht1?: number;
    ht2?: number;
    period?: string;
  };
  isLive?: boolean;
  isFinished?: boolean;
  odds?: Odds;
  isVerified: boolean;
  headToHead?: HeadToHeadMatch[];
  predictionLocked?: boolean;
  isBigClubMatch?: boolean;
  bigClubNames?: string[];
  selectionReason?: 'BIG_CLUB' | 'COMPLEMENT';
  selectionRank?: number;
  prediction: {
    badge: string;
    confidence: number;
    riskLevel: RiskLevel;
    explanation: string;
    reliabilityScore?: number;
    reliabilityTier?: 'ULTRA_FIABLE' | 'HAUTE_FIABILITE' | 'FIABLE' | 'VALUE_BET';
    reliabilityBadge?: string;
    reliabilityLabel?: string;
    predictedHalfTime?: string;
    predictedFullTime?: string;
    secondaryBet?: {
      label: string;
      odd: number;
      confidence: number;
      reliabilityLabel?: string;
    };
    keyFactors?: string[];
    xGDifferential?: number;
    safeAlternative?: {
      bet: string;
      odd: number;
      confidence: number;
      label: string;
    };
    safetyBet?: string;
    safetyOdd?: number;
    safetyConfidence?: number;
    isValueBet?: boolean;
    expectedValue?: number;
    primaryBetOdd?: number;
    expertPick?: {
      bet: string;
      odd: number;
      winProbability: number;
      category?: string;
      reasoning?: string;
    };
    winProbability?: WinProbabilityData;
    probableScores?: ExactScoreProb[];
    topExactScore?: ExactScoreProb;
    overUnder?: OverUnderMarket;
    btts?: BTTSMarket;
    corners?: CornerAnalysis;
    penaltyPrediction?: PenaltyPrediction;
    isAiCertified?: boolean;
    certificationReason?: string;
  };
  stats?: {
    probDraw?: number;
    probT1?: number;
    probT2?: number;
    over25Prob?: number;
    venue?: string;
    last5ResultsT1?: string[];
    last5ResultsT2?: string[];
    last5CornersT1?: number[];
    last5CornersT2?: number[];
    headToHead?: HeadToHeadMatch[];
    expertPick?: {
      bet: string;
      odd: number;
      winProbability: number;
      category?: string;
      reasoning?: string;
    };
    winProbability?: WinProbabilityData;
    probableScores?: ExactScoreProb[];
    topExactScore?: ExactScoreProb;
    overUnder?: OverUnderMarket;
    btts?: BTTSMarket;
    corners?: CornerAnalysis;
    penaltyPrediction?: PenaltyPrediction;
  };
}

export interface CornerAnalysis {
  last5CornersT1: number[];
  last5CornersT2: number[];
  avgCornersT1: number;
  avgCornersT2: number;
  totalExpectedCorners: number;
  recommendation: 'PLUS DE 9.5 CORNERS' | 'MOINS DE 9.5 CORNERS';
  trend: 'OVER_9_5' | 'UNDER_9_5';
  over95Prob: number;
  under95Prob: number;
  confidencePercent: number;
  summary: string;
}

export interface ExactScoreProb {
  score: string;
  probPercent: number;
  odd: number;
  isTop?: boolean;
}

export interface OverUnderMarket {
  over15Prob: number;
  under15Prob: number;
  over25Prob: number;
  under25Prob: number;
  over35Prob: number;
  under35Prob: number;
  recommended: string;
  recommendedProb: number;
}

export interface BTTSMarket {
  yesProb: number;
  noProb: number;
  recommendation: 'OUI' | 'NON';
  label: string;
  oddYes: number;
  oddNo: number;
}

export interface WinProbabilityData {
  favoriteTeam: string;
  favoriteOutcome: '1' | 'X' | '2';
  winProbPercent: number;
  probT1: number;
  probDraw: number;
  probT2: number;
  gaugePercent: number;
  summary: string;
}

export interface CouponItem {
  id: string;
  match: MatchData;
  selectedBet: string;
  odd: number | null;
  confidence: number;
  isValidated: boolean;
  marketDescription?: string;
  bookmaker?: string;
  oddsSource?: string;
  isRealOddVerified?: boolean;
}

export type ShareCodeStatus = 'OBTAINED_AND_VERIFIED' | 'GENERATED_LOCAL' | 'PENDING_SYNC';

export interface GeneratedCoupon {
  id: string;
  ticketNumber?: string;        // Numéro unique de ticket DENJXZ12 BET (ex: DXZ-2612-8492)
  bookingCode: string;          // Code officiel par défaut
  bookingCode1xBet?: string;    // Code officiel pour 1xBet (ex: UD3UL, 8KT4M)
  bookingCodePariPesa?: string; // Code officiel pour PariPesa (ex: PP24X, P87K2)
  isShareCodeObtained: boolean; // Indique formellement si un véritable code de partage a été obtenu
  isRealVerifiedOneXBet?: boolean; // Code authentifié et enregistré directement dans l'application (ex: UD3UL)
  shareCodeStatus: ShareCodeStatus; // Statut précis : 'OBTAINED_AND_VERIFIED' | 'GENERATED_LOCAL' | 'PENDING_SYNC'
  shareCodeObtainedAt?: string; // Horodatage d'obtention (ex: '14:28:10')
  shareCodeSource?: string;     // 'Serveur 1xBet & Algorithme DENJXZ12'
  categoryKey?: 'SAFE' | 'EQUILIBRE' | 'CONFIANCE' | 'GROS_COTE' | 'GOALS' | 'BTTS' | 'JACKPOT' | 'FIFA' | 'SEGA' | 'SIMPLE' | 'EXACT_SCORE' | 'VIRTUEL';
  sessionCategory?: 'FOOTBALL' | 'FIFA' | 'SEGA';
  couponType?: 'COMBINE' | 'SIMPLE';
  bookmaker: string;            // '1xBet'
  title: string;
  tagline?: string;
  confidenceTag: string;
  confidencePercent: number;
  totalOdds: number | null;
  isCombinedOddsVerified?: boolean;
  combinedOddsFormula?: string;
  riskLevel: RiskLevel;
  isFree: boolean;
  items: CouponItem[];
  createdTime: string;
  status: 'ACTIF' | 'EN_COURS' | 'VALIDE' | 'TERMINE';
  potentialWin10k?: number;     // Gain pour mise de 10 000 FCFA
  marketCategory?: string;      // 'Combiné Safe' | 'Jackpot 1xBet' | 'Spécial Buts' etc.
}

export type UserStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED';
export type UserRole = 'user' | 'admin' | 'OWNER';

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
  authProvider: 'email' | 'google';
  status: UserStatus;           // 'PENDING' | 'ACTIVE' | 'SUSPENDED'
  isOnline?: boolean;           // Statut de connexion en direct : true si connecté, false si déconnecté
  analysisCoins: number;        // Quantité de pièces d'analyse ou -1 pour illimité
  isUnlimited: boolean;         // true si abonnement illimité
  isVip?: boolean;              // Accès VIP unifié (Football Réel + Jeux Virtuels FIFA)
  vipExpiresAt?: string | null; // Date ISO d'expiration VIP (null = sans expiration)
  vipActivatedAt?: string;      // Date ISO d'activation VIP
  vipPlan?: string;             // Libellé du forfait VIP actif
  role: UserRole;
  tokenVersion?: number;        // Version de session côté serveur pour révocation instantanée
  createdAt: string;
  lastLoginAt: string;
  planPurchased?: string;
  phoneOrWhatsApp?: string;
  unlockedMatchIds?: string[];  // Liste des IDs de matchs débloqués
  favoriteLeagues?: string[];   // Compétitions favorites enregistrées dans le compte
}

export interface SubscriptionPlan {
  id: string;
  coins: number;
  priceFCFA: number;
  label: string;
  emoji?: string;
  badgeText?: string;
  description: string;
  features?: string[];
  durationDays?: number | null;
  isPopular?: boolean;
  isUnlimited?: boolean;
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'vip-7d',
    coins: -1,
    durationDays: 7,
    priceFCFA: 500,
    label: 'VIP 7 JOURS',
    emoji: '🥈',
    badgeText: '7 JOURS',
    description: '7 jours · Tous les pronostics VIP · Football réel, FIFA et SEGA · Analyses des matchs',
    features: [
      'Durée : 7 jours',
      'Tous les pronostics VIP',
      'Football réel, FIFA et SEGA',
      'Analyses des matchs',
    ],
    isUnlimited: true,
  },
  {
    id: 'vip-15d',
    coins: -1,
    durationDays: 15,
    priceFCFA: 750,
    label: 'VIP 15 JOURS',
    emoji: '⚡',
    badgeText: '15 JOURS',
    description: '15 jours · Tous les pronostics VIP · Football réel, FIFA et SEGA · Coupons VIP',
    features: [
      'Durée : 15 jours',
      'Tous les pronostics VIP',
      'Football réel, FIFA et SEGA',
      'Coupons & analyses détaillées',
    ],
    isUnlimited: true,
  },
  {
    id: 'vip-30d',
    coins: -1,
    durationDays: 30,
    priceFCFA: 1000,
    label: 'VIP 30 JOURS',
    emoji: '👑',
    badgeText: '30 JOURS',
    description: '30 jours · Tous les pronostics · Tous les coupons VIP · Scores exacts & analyses approfondies',
    features: [
      'Durée : 30 jours',
      'Tous les pronostics VIP',
      'Tous les coupons VIP',
      'Scores exacts & analyses approfondies',
    ],
    isPopular: true,
    isUnlimited: true,
  },
  {
    id: 'vip-3m',
    coins: -1,
    durationDays: 90,
    priceFCFA: 2500,
    label: 'VIP 3 MOIS',
    emoji: '💎',
    badgeText: '3 MOIS',
    description: '3 mois (90 jours) · Accès complet VIP · Football réel, FIFA, SEGA & coupons',
    features: [
      'Durée : 3 mois (90 jours)',
      'Accès complet Football, FIFA & SEGA',
      'Tous les coupons VIP',
      'Scores exacts & analyses approfondies',
    ],
    isUnlimited: true,
  },
  {
    id: 'vip-6m',
    coins: -1,
    durationDays: 180,
    priceFCFA: 4000,
    label: 'VIP 6 MOIS',
    emoji: '🏆',
    badgeText: '6 MOIS',
    description: '6 mois (180 jours) · Accès complet VIP · Football réel, FIFA, SEGA & coupons',
    features: [
      'Durée : 6 mois (180 jours)',
      'Accès complet Football, FIFA & SEGA',
      'Tous les coupons VIP',
      'Scores exacts & analyses approfondies',
    ],
    isUnlimited: true,
  },
  {
    id: 'vip-12m',
    coins: -1,
    durationDays: 365,
    priceFCFA: 7000,
    label: 'VIP 12 MOIS',
    emoji: '🌟',
    badgeText: '12 MOIS',
    description: '12 mois (365 jours) · Accès annuel complet VIP · Football réel, FIFA, SEGA & coupons',
    features: [
      'Durée : 12 mois (1 an)',
      'Accès complet Football, FIFA & SEGA',
      'Tous les coupons VIP',
      'Scores exacts & analyses approfondies',
    ],
    isUnlimited: true,
  },
];

export interface VipPlanConfig {
  id: string;
  label: string;
  emoji?: string;
  badgeText?: string;
  description: string;
  features?: string[];
  durationDays: number | null;
  basePriceFCFA: number;
  discountPercent: number;
  isPopular?: boolean;
}

export interface VipChristmasPromoConfig {
  enabled: boolean;
  title: string;
  badgeText: string;
  description: string;
}

export interface VipReopeningAnnouncement {
  enabled: boolean;
  title: string;
  message: string;
}

export interface VipCampaignConfig {
  subscriptionsEnabled: boolean;
  suspensionMessage: string;
  autoReactivateEnabled: boolean;
  reactivationScheduledAt: string | null; // ISO UTC string (Africa/Abidjan = UTC+0)
  reactivatedAt?: string | null;
  christmasPromo: VipChristmasPromoConfig;
  reopeningAnnouncement: VipReopeningAnnouncement;
  plans: VipPlanConfig[];
  updatedAt: string;
}

export interface EffectiveVipPlan extends VipPlanConfig {
  finalPriceFCFA: number;
  savingsFCFA: number;
  hasDiscount: boolean;
}

export const ADMIN_WHATSAPP_NUMBER = '2250500075055';
export const ADMIN_WHATSAPP_URL = 'https://wa.me/2250500075055?text=Bonjour%20DENJXZ12%2C%20je%20viens%20de%20votre%20application%20et%20j%27aimerais%20discuter%20avec%20vous';

export interface UserProfile {
  name: string;
  email: string;
  avatarUrl: string;
  preferredLanguage: string;
  notificationsEnabled: boolean;
}

export interface PartnerConfig {
  partnerUserId: string;
  promoCode: string;
  minDeposit: string;
  status: string;
  registrationUrl: string;
  conditions: string;
  updatedAt?: string;
}

export interface PoissonAdvancedConfig {
  shotsOnTargetWeight: number; // Pondération des tirs cadrés (0.0 à 2.5)
  foulsWeight: number;         // Pondération des fautes (0.0 à 2.5)
  penaltySensitivity: number;  // Sensibilité de détection de penalty (0.5 à 2.0)
  boxDominanceBoost: number;   // Impact pression dans la surface (0.0 à 1.5)
  updatedAt?: string;
}

export interface PenaltyPrediction {
  lambdaPenalty: number;
  penaltyYesProb: number;
  penaltyNoProb: number;
  team1PenaltyShare: number;
  team2PenaltyShare: number;
  projectedShotsOnTargetT1: number;
  projectedShotsOnTargetT2: number;
  projectedFoulsT1: number;
  projectedFoulsT2: number;
  recommendation: 'PENALTY PROBABLE (OUI)' | 'RISQUE MODÉRÉ' | 'PENALTY PEU PROBABLE (NON)';
  confidencePercent: number;
  fairOddYes: number;
  appliedWeights: {
    shotsOnTargetWeight: number;
    foulsWeight: number;
    penaltySensitivity: number;
    boxDominanceBoost: number;
  };
  summary: string;
}

export interface OddsVolatilityInfo {
  hasOpeningData: boolean;
  level: 'HIGH' | 'MODERATE' | 'STABLE';
  maxShiftPct: number;
  probShiftPct: number;
  shiftedOutcome: '1' | 'X' | '2';
  openingOdd?: number;
  currentOdd?: number;
  penaltyRiskDelta: number;
  isPenaltyAlert: boolean;
  alertTitle: string;
  alertMessage: string;
}

export interface BacktestPastMatch {
  id: string;
  league: string;
  startDate: string;
  startTime: string;
  team1: string;
  team2: string;
  team1Logo?: string;
  team2Logo?: string;
  score: {
    t1: number;
    t2: number;
    halfTimeT1?: number;
    halfTimeT2?: number;
  };
  odds: {
    v1: number;
    vx: number;
    v2: number;
    overTotal: number;
    openingV1?: number;
    openingVx?: number;
    openingV2?: number;
  };
  stats?: {
    shotsOnTargetT1?: number;
    shotsOnTargetT2?: number;
    foulsT1?: number;
    foulsT2?: number;
    hasRealMatchStats?: boolean;
    actualPenaltyOccurred?: boolean | null;
    penaltyCount?: number;
  };
  last5ResultsT1?: string[];
  last5ResultsT2?: string[];
  source: string;
}

export type SegaMatchStatus = 'LIVE' | 'UPCOMING' | 'FINISHED';

export interface SegaTeamHistoricalStats {
  team: string;
  flag: string;
  attack: number;
  defense: number;
  tempo: 'RAPIDE' | 'EQUILIBRE' | 'DEFENSIF';
  matchesSampled: number;
  winRate: number;
  drawRate: number;
  avgGoalsFor: number;
  avgGoalsAgainst: number;
  firstHalfGoalRate: number;
  over25Rate: number;
  bttsRate: number;
  recentForm: Array<'V' | 'N' | 'D'>;
  fromRecordedHistory: boolean;
}

export interface SegaMarketRecommendation {
  market: '1X2' | 'DOUBLE_CHANCE' | 'TOTAL_BUTS' | 'MI_TEMPS';
  title: string;
  selection: string;
  probability: number;
  odd: number;
  confidence: number;
  reasoning: string;
}

export interface SegaExactScorePrediction {
  score: string;
  probability: number;
  odd: number;
  confidence: number;
  historicalBasis?: string;
  alternatives: Array<{ score: string; probability: number }>;
}

export interface SegaMatchAnalysis {
  lambda1: number;
  lambda2: number;
  htLambda1: number;
  htLambda2: number;
  probabilities: {
    prob1: number;
    probX: number;
    prob2: number;
    dc1X: number;
    dcX2: number;
    dc12: number;
    over15: number;
    over25: number;
    under35: number;
    bttsYes: number;
    bttsNo: number;
    htProb1: number;
    htProbX: number;
    htProb2: number;
    htOver05: number;
    htOver15: number;
  };
  predictedHalfTime: string;
  predictedFullTime: string;
  exactScoreHalfTime: SegaExactScorePrediction;
  exactScoreFullTime: SegaExactScorePrediction;
  team1Stats: SegaTeamHistoricalStats;
  team2Stats: SegaTeamHistoricalStats;
  markets: SegaMarketRecommendation[];
  primaryPick: SegaMarketRecommendation;
  secondaryPick: SegaMarketRecommendation;
  globalConfidence: number;
  confidenceLabel: string;
  keyReasons: string[];
  disclaimer: string;
}

export interface SegaMatch {
  id: string;
  oneXBetId?: string;
  videoId?: string;
  leagueName: string;
  sourceType: 'API_22BET' | 'MANUAL_ENTRY';
  sourceLabel: string;
  team1: string;
  team2: string;
  team1Flag: string;
  team2Flag: string;
  team1Img?: string;
  team2Img?: string;
  startTime: string;
  startDate: string;
  startTimestamp?: number;
  status: SegaMatchStatus;
  clockLabel: string;
  elapsedSeconds?: number;
  periodLabel?: string;
  score?: {
    t1: number;
    t2: number;
    ht1?: number;
    ht2?: number;
    sh1?: number;
    sh2?: number;
  };
  liveStats?: Array<{
    label: string;
    t1: string;
    t2: string;
  }>;
  odds: {
    v1?: number;
    vx?: number;
    v2?: number;
    dc1x?: number;
    dcx2?: number;
    dc12?: number;
    totalLine?: number;
    totalOver?: number;
    totalUnder?: number;
    bttsYes?: number;
    bttsNo?: number;
    htOver05?: number;
    htUnder05?: number;
  };
  predictionLocked?: boolean;
  analysis: SegaMatchAnalysis;
  analyzedAt: string;
}

export interface SegaHistoryEntry {
  id: string;
  matchId: string;
  leagueName: string;
  sourceType: 'API_22BET' | 'MANUAL_ENTRY';
  team1: string;
  team2: string;
  team1Flag: string;
  team2Flag: string;
  date: string;
  time: string;
  status: SegaMatchStatus;
  score?: {
    t1: number;
    t2: number;
    ht1?: number;
    ht2?: number;
  };
  odds: {
    v1?: number;
    vx?: number;
    v2?: number;
  };
  primaryPick: SegaMarketRecommendation;
  secondaryPick: SegaMarketRecommendation;
  markets: SegaMarketRecommendation[];
  probabilities: SegaMatchAnalysis['probabilities'];
  predictedHalfTime?: string;
  predictedFullTime?: string;
  exactScoreHalfTime?: SegaExactScorePrediction;
  exactScoreFullTime?: SegaExactScorePrediction;
  globalConfidence: number;
  keyReasons: string[];
  outcomeStatus?: 'WON' | 'LOST' | 'PENDING';
  secondaryOutcomeStatus?: 'WON' | 'LOST' | 'PENDING';
  exactScoreHalfTimeOutcome?: 'WON' | 'LOST' | 'PENDING';
  exactScoreFullTimeOutcome?: 'WON' | 'LOST' | 'PENDING';
  validatedMarkets?: string[];
  isAnyValidated?: boolean;
  predictionLocked?: boolean;
  savedAt: string;
}

export type TrackerCategory = 'REAL_FOOTBALL' | 'FIFA_VIRTUAL' | 'SEGA_VIRTUAL';
export type PitchEventType = 'GOAL' | 'ATTACK' | 'SHOT_ON_TARGET' | 'CARD' | 'CORNER' | 'KICKOFF' | 'INFO';

export interface PitchMatchEvent {
  id: string;
  matchId: string;
  category: TrackerCategory;
  minute: number;
  clockLabel: string;
  eventType: PitchEventType;
  playerName: string;
  detail: string;
  team: 'HOME' | 'AWAY' | 'NEUTRAL';
  posX: number; // 0..100
  posY: number; // 0..100
}

export interface TrackerPlayerStat {
  id: string;
  name: string;
  jersey: string;
  position: string;
  team: 'HOME' | 'AWAY';
  starter: boolean;
  formationPlace?: number;
  goals: number;
  assists: number;
  shots: number;
  shotsOnTarget: number;
  yellowCards: number;
  redCards: number;
  saves: number;
}

export interface TrackerTeamStats {
  possessionT1?: number;
  possessionT2?: number;
  shotsT1?: number;
  shotsT2?: number;
  shotsOnTargetT1?: number;
  shotsOnTargetT2?: number;
  cornersT1?: number;
  cornersT2?: number;
  foulsT1?: number;
  foulsT2?: number;
  yellowCardsT1?: number;
  yellowCardsT2?: number;
  savesT1?: number;
  savesT2?: number;
}

export interface MatchTrackerVideo {
  id: string;
  headline: string;
  thumbnail?: string;
  videoUrl?: string;
  webUrl?: string;
}

export interface MatchTrackerData {
  matchId: string;
  category: TrackerCategory;
  leagueName: string;
  team1: string;
  team2: string;
  team1Logo?: string;
  team2Logo?: string;
  status: 'LIVE' | 'UPCOMING' | 'FINISHED';
  clockLabel: string;
  periodLabel: string;
  minute: number;
  score: {
    t1: number;
    t2: number;
    ht1?: number;
    ht2?: number;
  };
  ballPos: {
    x: number;
    y: number;
    activeTeam: 'HOME' | 'AWAY' | 'NEUTRAL';
    zoneLabel: string;
    trajectory?: Array<{ x: number; y: number }>;
  };
  activeEvent: PitchMatchEvent | null;
  events: PitchMatchEvent[];
  teamStats: TrackerTeamStats;
  players: TrackerPlayerStat[];
  broadcasts?: string[];
  videos?: MatchTrackerVideo[];
  sourceLabel: string;
  fetchedAt: string;
}

export type TelegramMatchOutcome = 'VALIDÉ' | 'PERDU' | 'EN_COURS' | 'ANNULÉ' | 'A_VENIR';

export type UnifiedSessionStatusLabel = 'EN ATTENTE' | 'GAGNÉ' | 'PERDU' | 'ANNULÉ';

export type TelegramScheduleSlotKey =
  | 'SELECTION_DU_JOUR'
  | 'PRONOSTICS_FOOTBALL'
  | 'COUPON_DU_JOUR'
  | 'PRONOSTICS_SOIR'
  | 'RESULTATS_BILAN'
  | 'FOOTBALL_REEL'
  | 'SEGA'
  | 'JEUX_VIRTUELS';

export interface TelegramScheduleSlot {
  slotKey: TelegramScheduleSlotKey;
  label: string;
  time: string; // HH:MM (ex: '07:00', '09:00', '12:00', '17:00', '21:00')
  endTime?: string;
  isAfterMatches?: boolean;
  enabled: boolean;
  afterMatchesImmediate?: boolean;
  couponCategoryPreference?: string;
  lastTriggeredDate?: string | null;
  lastTriggeredAt?: string | null;
}

export interface TelegramAdminSelectedMatch {
  matchId: string;
  category: PredictionSessionCategory;
  team1: string;
  team2: string;
  league: string;
  startDate: string;
  startTime: string;
  selectedBet?: string;
  slotPreference?:
    | 'AUTO'
    | 'SELECTION_DU_JOUR'
    | 'PRONOSTICS_FOOTBALL'
    | 'COUPON_DU_JOUR'
    | 'PRONOSTICS_SOIR';
  selectedAt: string;
  selectedBy?: string;
}

export interface VirtualMatchTracker {
  matchId: string;
  dateISO: string;
  categoryLabel: string; // 'FIFA Penalty' | 'FIFA FC 24 4x4' | "Championnat d'Angleterre virtuel" | 'FIFA Virtuel' | 'SEGA Virtuel'
  source: 'FIFA' | 'SEGA';
  leagueName: string;
  team1: string;
  team2: string;
  selectedBet: string;
  odd: number;
  confidence?: number;
  startTime: string;
  startTimestamp?: number;
  couponId: string;
  ticketNumber: string;
  status: UnifiedSessionStatusLabel;
  scoreLabel?: string;
  finalScore?: string;
  publishedAt: string;
  settledAt?: string;
  resultPublished: boolean;
  resultPublishedAt?: string;
  resultMessageId?: number;
}

export interface TelegramPublicationRecord {
  dedupKey: string;
  kind: 'COUPON' | 'RESULT' | 'MATCH_RESULT' | 'BILAN' | 'ERROR_NOTICE';
  category?: 'FOOTBALL' | 'FIFA' | 'SEGA';
  slotKey?: TelegramScheduleSlotKey;
  couponId: string;
  ticketNumber: string;
  title: string;
  totalOdds: number;
  matchCount: number;
  matchIds?: string[];
  chatId: string;
  messageId?: number;
  summaryStatus: 'VALIDÉ' | 'PERDU' | 'EN_COURS' | 'ANNULÉ' | 'A_VENIR';
  publishedAt: string;
  caption: string;
}

export type PredictionSessionCategory = 'FOOTBALL' | 'FIFA' | 'SEGA';

export interface TelegramSessionStatus {
  session: PredictionSessionCategory;
  label: string;
  enabled: boolean;
  scheduleLabel: string;
  intervalMinutes?: number;
  lastPublishedAt?: string;
  lastResultAt?: string;
  lastSuccessMessage?: string | null;
  lastError?: string | null;
  publishedCount: number;
  pendingValidationCount: number;
  latestTicketNumber?: string;
}

export interface TelegramSessionLogEntry {
  id: string;
  timestamp: string;
  session: PredictionSessionCategory | TelegramScheduleSlotKey | 'SYSTEM';
  level: 'info' | 'success' | 'warning' | 'error';
  message: string;
}

export interface TelegramPublicStatus {
  enabled: boolean;
  paused: boolean;
  autoPublishCoupons: boolean;
  autoPublishResults: boolean;
  autoPublishFifa: boolean;
  autoPublishSega: boolean;
  fifaIntervalMinutes: number;
  segaIntervalMinutes: number;
  scheduleEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  isInQuietHours: boolean;
  timezone: string;
  currentLocalTimeLabel: string;
  currentLocalDateISO: string;
  dailyLimit: number;
  publishedTodayCount: number;
  remainingTodayCount: number;
  lastAnyPublicationAt?: string;
  adminSelectedMatches: TelegramAdminSelectedMatch[];
  publishedMatchIdsToday: string[];
  virtualWindowState: 'BEFORE_OPEN' | 'OPEN' | 'CLOSED';
  schedule: TelegramScheduleSlot[];
  virtualTrackersToday: VirtualMatchTracker[];
  checkIntervalMinutes: number;
  tokenConfigured: boolean;
  tokenMasked: string | null;
  chatIdSource: 'ENV' | 'CONFIG';
  effectiveChatId: string;
  configuredChatId: string;
  useConfigChatIdOverride: boolean;
  chatIdWarning?: string | null;
  botAdminVerified?: boolean;
  botAdminStatus?: string;
  chatType?: string;
  lastCouponPublishAt?: string;
  lastFifaPublishAt?: string;
  lastSegaPublishAt?: string;
  lastResultCheckAt?: string;
  lastSuccessAt?: string;
  lastSuccessMessage?: string | null;
  lastError?: string | null;
  botUsername?: string;
  botFirstName?: string;
  chatTitle?: string;
  publishedCount: number;
  history: TelegramPublicationRecord[];
  sessions: Record<PredictionSessionCategory, TelegramSessionStatus>;
  sessionLogs: TelegramSessionLogEntry[];
}

export type OneXBetCodeVerificationStatus =
  | 'VERIFIED_REMOTE'
  | 'FORMAT_VALID_UNVERIFIED_EXTERNAL'
  | 'INVALID_FORMAT'
  | 'REJECTED_REMOTE';

export interface OneXBetCodeVerificationResult {
  status: OneXBetCodeVerificationStatus;
  checkedAt: string;
  httpStatus?: number;
  endpointUsed?: string;
  remoteMatchCount?: number;
  message: string;
}

export interface OneXBetAndroidRecord {
  id: string;
  sessionCategory: PredictionSessionCategory;
  ticketNumber: string;
  title: string;
  totalOdds: number;
  confidencePercent: number;
  items: CouponItem[];
  shareCode: string;
  rawAndroidShareInput?: string;
  retrievalMethod: 'MANUAL_PASTE' | 'ANDROID_SHARE_INTENT' | 'CLIPBOARD_EXTRACT';
  verification: OneXBetCodeVerificationResult;
  telegramPublication: {
    published: boolean;
    publishedAt?: string;
    messageId?: number;
    chatId?: string;
    error?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface OneXBetAndroidLogEntry {
  id: string;
  timestamp: string;
  sessionCategory: PredictionSessionCategory;
  action: 'EXTRACT' | 'VERIFY' | 'SAVE' | 'PUBLISH_TELEGRAM' | 'DELETE';
  level: 'info' | 'success' | 'warning' | 'error';
  message: string;
  code?: string;
}

export const INITIAL_APP_VERSION = 'v.261.1.0';

export type VersionBumpLevel = 'patch' | 'minor' | 'major';

export interface AppVersionReleaseEntry {
  version: string;
  buildId: string;
  bumpLevel: VersionBumpLevel | 'initial';
  isMandatory: boolean;
  minSupportedVersion: string;
  notes: string;
  androidApkUrl?: string | null;
  packageSha256?: string;
  publishedAt: string;
  publishedBy?: string;
}

export interface AppVersionAssetDescriptor {
  url: string;
  sizeBytes: number;
  sha256: string;
}

export interface AppVersionState {
  currentVersion: string;
  minSupportedVersion: string;
  isMandatory: boolean;
  major: number;
  minor: number;
  patch: number;
  buildId: string;
  publishedAt: string;
  releaseNotes: string;
  nextAutoVersion: string;
  preservesUserData: boolean;
  packageSha256: string;
  androidApkUrl: string | null;
  assets: AppVersionAssetDescriptor[];
  totalBytes: number;
  history: AppVersionReleaseEntry[];
  clientCheck?: {
    clientVersion: string;
    updateAvailable: boolean;
    updateBlocked: boolean;
    isMandatory: boolean;
  };
}

export type FortuneGameStatus = 'IDLE' | 'ACTIVE' | 'WON' | 'LOST';

export interface FortuneLevelConfig {
  level: number;
  safeCount: number;
  trapCount: number;
  stepWinProbability: number;
  cumulativeWinProbability: number;
  multiplier: number;
}

export interface FortuneGameSettings {
  autoTargetLevel: number;
  soundEnabled: boolean;
  fastAnimations: boolean;
}

export interface FortuneRevealedRow {
  level: number;
  pickedIndex: number | null;
  isSafe: boolean | null;
  trapIndices: number[];
}

export interface PublicFortuneRound {
  id: string;
  stake: number;
  status: FortuneGameStatus;
  mode: 'MANUAL' | 'AUTO';
  currentLevel: number;
  clearedLevels: number;
  currentMultiplier: number;
  potentialWin: number;
  finalPayout: number;
  revealedRows: FortuneRevealedRow[];
  createdAt: string;
  endedAt?: string;
}

export interface FortuneHistoryEntry {
  id: string;
  stake: number;
  status: 'WON' | 'LOST';
  mode: 'MANUAL' | 'AUTO';
  clearedLevels: number;
  finalMultiplier: number;
  payout: number;
  createdAt: string;
  endedAt: string;
  revealedRows: FortuneRevealedRow[];
}

export interface FortuneAutoStep {
  level: number;
  pickedIndex: number;
  isSafe: boolean;
  multiplier: number;
  potentialWin: number;
}

export interface FortuneStatePayload {
  balance: number;
  minStake: number;
  maxStake: number;
  levels: FortuneLevelConfig[];
  settings: FortuneGameSettings;
  activeRound: PublicFortuneRound | null;
  history: FortuneHistoryEntry[];
}

export interface VisitorTimeBucket {
  key: string;
  label: string;
  uniqueVisitors: number;
  totalVisits: number;
  pageViews: number;
}

export interface VisitorBreakdownItem {
  key: string;
  label: string;
  count: number;
  percentage: number;
  uniqueVisitors?: number;
}

export interface AdminVisitorAnalyticsPayload {
  generatedAt: string;
  timezone: string;
  onlineWindowSeconds: number;
  summary: {
    totalUniqueVisitors: number;
    totalVisits: number;
    totalPageViews: number;
    onlineNow: number;
    todayUniqueVisitors: number;
    todayVisits: number;
    weekUniqueVisitors: number;
    weekVisits: number;
    monthUniqueVisitors: number;
    monthVisits: number;
    newVisitorsTotal: number;
    returningVisitorsTotal: number;
    todayNewVisitors: number;
    todayReturningVisitors: number;
  };
  charts: {
    daily: VisitorTimeBucket[];
    weekly: VisitorTimeBucket[];
    monthly: VisitorTimeBucket[];
  };
  breakdowns: {
    countries: VisitorBreakdownItem[];
    devices: VisitorBreakdownItem[];
    browsers: VisitorBreakdownItem[];
    topPages: VisitorBreakdownItem[];
  };
}

export type VideoAiVoiceOption = 'Charon' | 'Fenrir' | 'Kore' | 'Puck' | 'Zephyr';

export type VideoAiAccentTheme =
  | 'EMERALD_GOLD'
  | 'CRIMSON_GOLD'
  | 'CHAMPIONS_ROYAL'
  | 'SOLAR_AMBER';

export interface VideoAiSelectedMatchInput {
  id: string;
  team1: string;
  team2: string;
  league: string;
  startTime?: string;
  startDate?: string;
  team1Logo?: string;
  team2Logo?: string;
  odds?: {
    v1?: number;
    vx?: number;
    v2?: number;
    overTotal?: number;
  };
  isCustom?: boolean;
}

export interface VideoAiAnalyzedMatch {
  id: string;
  team1: string;
  team2: string;
  league: string;
  startTime: string;
  team1Logo?: string;
  team2Logo?: string;
  prob1: number;
  probX: number;
  prob2: number;
  exactScoreFT: string;
  exactScoreHT: string;
  primaryPick: string;
  safetyPick: string;
  confidence: number;
  over25Prob: number;
  bttsProb: number;
  expectedGoalsT1: number;
  expectedGoalsT2: number;
  formT1: string;
  formT2: string;
  keyInsights: string[];
  highlightTag: string;
  colorPaletteIndex: number;
}

export interface VideoAiCaptionSegment {
  text: string;
  startRatio: number;
  endRatio: number;
}

export interface VideoAiAnalysisResult {
  analysisId: string;
  title: string;
  subtitle: string;
  durationTargetSec: number;
  visualThemeSeed: number;
  accentTheme: VideoAiAccentTheme;
  introLine: string;
  outroLine: string;
  voiceoverScript: string;
  matches: VideoAiAnalyzedMatch[];
  captions: VideoAiCaptionSegment[];
  telegramCaption: string;
  createdAt: string;
  modelUsed?: string;
  fallbackUsed?: boolean;
}

export interface VideoAiVoiceoverResult {
  audioBase64: string;
  mimeType: string;
  durationSec: number;
  voiceName: VideoAiVoiceOption;
  modelUsed?: string;
  fallbackUsed?: boolean;
}

// ============================================================
// MODULE 1 : PROFIL PRONOSTIQUEUR (INSPIRÉ DE 11xSCORE)
// ============================================================

export type TipsterLevelName =
  | 'Débutant'
  | 'Pronostiqueur'
  | 'Expert'
  | 'Professionnel'
  | 'Légende';

export interface TipsterLevelProgress {
  level: TipsterLevelName;
  levelIndex: number;
  xp: number;
  currentLevelMinXp: number;
  nextLevelName: TipsterLevelName | null;
  nextLevelMinXp: number | null;
  xpToNextLevel: number;
  progressPercent: number;
}

export interface TipsterBadge {
  id: string;
  title: string;
  description: string;
  iconKey: 'target' | 'flame' | 'trophy' | 'users' | 'award' | 'check_circle';
  unlocked: boolean;
  unlockedReason: string;
  progressText: string;
}

export type TipsterPredictionStatus = 'PENDING' | 'WON' | 'LOST';

export interface TipsterPredictionRecord {
  id: string;
  userId: string;
  matchId: string;
  league: string;
  team1: string;
  team2: string;
  team1Logo?: string;
  team2Logo?: string;
  matchDate: string;
  matchTime: string;
  marketLabel: string;
  odd?: number | null;
  confidencePercent?: number | null;
  note?: string;
  status: TipsterPredictionStatus;
  verifiedScore?: string | null;
  settlementExplanation?: string | null;
  createdAt: string;
  settledAt?: string | null;
}

export interface TipsterChallenge {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  currentValue: number;
  targetValue: number;
  progressPercent: number;
  completed: boolean;
  claimed: boolean;
  claimedAt?: string | null;
  verificationRule: string;
}

export interface TipsterVerifiedStats {
  publishedCount: number;
  settledCount: number;
  wonCount: number;
  lostCount: number;
  pendingCount: number;
  winRatePercent: number | null; // null tant qu'aucun pronostic vérifié n'est réglé
  currentWinStreak: number;
  bestWinStreak: number;
}

export interface TipsterPublicSummary {
  userId: string;
  name: string;
  handle: string;
  avatarUrl: string;
  role: UserRole;
  isVip: boolean;
  joinedAt: string;
  followersCount: number;
  followingCount: number;
  isFollowedByMe: boolean;
  isOwnProfile: boolean;
  levelInfo: TipsterLevelProgress;
  stats: TipsterVerifiedStats;
  unlockedBadgesCount: number;
}

export interface TipsterProfilePayload {
  profile: TipsterPublicSummary;
  xpBreakdown: {
    fromSettledPredictions: number;
    fromWonPredictions: number;
    fromFollowers: number;
    fromClaimedChallenges: number;
    totalXp: number;
  };
  badges: TipsterBadge[];
  predictions: TipsterPredictionRecord[];
  challenges: TipsterChallenge[];
  followersList: Array<{
    userId: string;
    name: string;
    handle: string;
    avatarUrl: string;
    level: TipsterLevelName;
  }>;
  followingList: Array<{
    userId: string;
    name: string;
    handle: string;
    avatarUrl: string;
    level: TipsterLevelName;
  }>;
}

// ============================================================
// MODULE 2 : ANALYSE IA DES MATCHS (INSPIRÉ DE AIPREDICT)
// ============================================================

export interface MatchAiCardSummary {
  matchId: string;
  team1: string;
  team2: string;
  team1Logo?: string;
  team2Logo?: string;
  league: string;
  startDate: string;
  startTime: string;
  status: 'LIVE' | 'UPCOMING' | 'FINISHED';
  liveScore?: string | null;
  probableScore: string;
  formT1: string[] | null;
  formT2: string[] | null;
  h2hCount: number;
  h2hSummaryText: string;
  xGT1: number | null;
  xGT2: number | null;
  probHome: number;
  probDraw: number;
  probAway: number;
  recommendedBet: string;
  confidencePercent: number;
  hasRealOdds: boolean;
  predictionLocked?: boolean;
  isBigClubMatch?: boolean;
  bigClubNames?: string[];
  selectionReason?: 'BIG_CLUB' | 'COMPLEMENT';
  selectionRank?: number;
}

export interface MatchSelectionMeta {
  limit: number;
  totalAvailable: number;
  totalSelected: number;
  bigClubTotalAvailable: number;
  bigClubSelectedCount: number;
  complementSelectedCount: number;
  bigClubsPlaying: string[];
  ruleSummary: string;
  updatedAt: string;
}

export interface MatchAiTeamInjury {
  playerName: string;
  position?: string;
  status: string;
  reason?: string;
}

export interface MatchAiRealDossier {
  venue: string | null;
  attendance: number | null;
  team1Standing: string | null;
  team2Standing: string | null;
  team1StatsSummary: string | null;
  team2StatsSummary: string | null;
  formT1: string[] | null;
  formT2: string[] | null;
  injuriesT1: MatchAiTeamInjury[] | null;
  injuriesT2: MatchAiTeamInjury[] | null;
  headToHead: HeadToHeadMatch[];
  dataSourcesUsed: string[];
}

export interface MatchAiDetailedAnalysis {
  matchId: string;
  team1: string;
  team2: string;
  team1Logo?: string;
  team2Logo?: string;
  league: string;
  startDate: string;
  startTime: string;
  status: 'LIVE' | 'UPCOMING' | 'FINISHED';
  liveScore?: string | null;
  odds: {
    v1: number | null;
    vx: number | null;
    v2: number | null;
    hasRealOdds: boolean;
  };
  metrics: {
    probHome: number;
    probDraw: number;
    probAway: number;
    xGT1: number | null;
    xGT2: number | null;
    over25Prob: number;
    under25Prob: number;
    bttsYesProb: number;
    bttsNoProb: number;
    probableScore: string;
    topExactScores: ExactScoreProb[];
    recommendedBet: string;
    safeAlternative: string;
    prediction1?: {
      label: string;
      probabilityPercent: number;
      odd: number | null;
      type: string;
    };
    prediction2?: {
      label: string;
      probabilityPercent: number;
      odd: number | null;
      type: string;
    };
    confidencePercent: number;
    uncertaintyPercent: number;
    dataCompletenessLabel: string;
    insufficientData?: boolean;
    halfTimeMarkets?: {
      homeWinProb: number;
      drawProb: number;
      awayWinProb: number;
      over05Prob: number;
      under05Prob: number;
      over15Prob: number;
      under15Prob: number;
      bttsYesProb: number;
    };
    marketComparisons?: Array<{
      family: string;
      label: string;
      probabilityPercent: number;
      fairOdd: number;
      marketOdd: number | null;
      expectedValue: number | null;
      isEstimated: boolean;
      rationale: string;
    }>;
    diversityNote?: string;
  };
  realDossier: MatchAiRealDossier;
  sections: {
    matchPresentation: string;
    teamFormAnalysis: string;
    offensiveDefensiveStats: string;
    headToHeadAnalysis: string;
    homeAdvantage: string;
    absencesAndInjuries: string;
    goalsAnalysis: string;
    tacticalAnalysis?: string;
    aiPrediction: string;
    predictionsExplanation?: string;
    probableScoreRationale: string;
    confidenceAndUncertainty: string;
  };
  generatedAt: string;
  modelUsed: string;
  predictionLocked?: boolean;
}

// ============================================================
// MODULE CHAMPIONNATS MONDIAUX
// ============================================================

export type TemporalFilterId =
  | 'all'
  | '1xdrive'
  | '30m'
  | '1h'
  | '3h'
  | '6h'
  | '12h'
  | '24h';

export type WorldRegionId =
  | 'all'
  | 'europe'
  | 'africa'
  | 'international'
  | 'americas'
  | 'asia_oceania';

export interface WorldCompetitionSummary {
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
  feedAvailable: boolean;
  feedStatus?: 'OK' | 'NO_MATCHES' | 'ERROR' | 'UNAVAILABLE';
  feedError?: string;
  activeSeason?: number;
  apiFootballLeagueId?: number;
  liveCount: number;
  upcomingCount: number;
  finishedCount: number;
  totalCount: number;
}

export interface WorldCountryGroup {
  id: string;
  name: string;
  code: string;
  region: WorldRegionId;
  competitions: WorldCompetitionSummary[];
  liveCount: number;
  upcomingCount: number;
  finishedCount: number;
  totalMatchesCount: number;
}

export interface ChampionshipStandingRow {
  rank: number;
  team: string;
  teamLogo?: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  diff: string;
  points: number;
  form?: string[];
}

export interface ChampionshipTopScorer {
  rank: number;
  playerName: string;
  teamName: string;
  teamLogo?: string;
  goals: number;
  assists?: number | null;
  penalties?: number | null;
}

export interface WorldChampionshipsSourceDiagnostics {
  apiFootballConfigured: boolean;
  apiFootballStatus: string;
  activeSources: string[];
  competitionsWithErrors: Array<{ competitionId: string; name: string; error: string }>;
  totalMatchesFetched: number;
  note?: string;
}

export interface WorldChampionshipsOverviewPayload {
  generatedAt: string;
  countries: WorldCountryGroup[];
  competitions: WorldCompetitionSummary[];
  matches: MatchData[];
  favoriteLeagues: string[];
  sourceDiagnostics?: WorldChampionshipsSourceDiagnostics;
}

export interface WorldCompetitionDetailPayload {
  competition: WorldCompetitionSummary;
  liveMatches: MatchData[];
  upcomingMatches: MatchData[];
  finishedMatches: MatchData[];
  standings: ChampionshipStandingRow[];
  standingsAvailable: boolean;
  topScorers: ChampionshipTopScorer[];
  topScorersAvailable: boolean;
  statsSummary: {
    totalMatches: number;
    liveCount: number;
    upcomingCount: number;
    finishedCount: number;
    avgGoalsPerFinishedMatch: number | null;
    dataSourceLabel: string;
  };
  feedDiagnostics?: {
    status: 'OK' | 'NO_MATCHES' | 'ERROR' | 'UNAVAILABLE';
    message?: string;
    activeSeason?: number;
    sourceUsed?: string;
  };
}


