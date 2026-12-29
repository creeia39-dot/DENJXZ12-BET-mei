import {
  FifaMatch,
  MatchAiCardSummary,
  MatchAiDetailedAnalysis,
  MatchData,
  SegaHistoryEntry,
  SegaMatch,
  UserAccount,
  WorldChampionshipsOverviewPayload,
  WorldCompetitionDetailPayload,
} from '../types';
import { ADMIN_EMAIL } from './adminConfig';
import { evaluateVipAccess } from '../utils/vipAccess';

export function isAdminAccount(user?: Partial<UserAccount> | null): boolean {
  if (!user) return false;
  const roleUpper = String(user.role || '').toUpperCase();
  const email = (user.email || '').trim().toLowerCase();
  return (
    roleUpper === 'ADMIN' ||
    roleUpper === 'SUPER_ADMIN' ||
    email === ADMIN_EMAIL.trim().toLowerCase()
  );
}

export function canViewPredictions(user?: Partial<UserAccount> | null): boolean {
  if (!user) return false;
  if (isAdminAccount(user)) return true;
  if (user.status === 'SUSPENDED') return false;
  return evaluateVipAccess(user).isVipActive;
}

const LOCKED_MSG =
  'Pronostics verrouillés 🔒 — Les matchs restent accessibles gratuitement, les pronostics seront disponibles après réactivation des abonnements VIP.';

export function redactFootballMatch(match: MatchData): MatchData {
  const factualH2H = match.headToHead || match.stats?.headToHead;
  return {
    ...match,
    predictionLocked: true,
    prediction: {
      badge: 'Pronostic VIP 🔒',
      confidence: 0,
      riskLevel: 'PRUDENT',
      explanation: LOCKED_MSG,
      isAiCertified: false,
    },
    stats: match.stats
      ? {
          venue: match.stats.venue,
          last5ResultsT1: match.stats.last5ResultsT1,
          last5ResultsT2: match.stats.last5ResultsT2,
          headToHead: factualH2H,
        }
      : undefined,
  };
}

export function redactFifaMatch(match: FifaMatch): FifaMatch {
  return {
    ...match,
    predictionLocked: true,
    betSlipExample: undefined,
    prediction: {
      marketTitle: 'Pronostic FIFA VIP 🔒',
      predictionTip: 'Pronostic verrouillé 🔒',
      odd: 0,
      confidence: 0,
      reliabilityLabel: 'VIP requis',
      reasoning: LOCKED_MSG,
    },
  };
}

export function redactSegaMatch(match: SegaMatch): SegaMatch {
  return {
    ...match,
    predictionLocked: true,
    analysis: {
      ...match.analysis,
      lambda1: 0,
      lambda2: 0,
      htLambda1: 0,
      htLambda2: 0,
      probabilities: {
        prob1: 0,
        probX: 0,
        prob2: 0,
        dc1X: 0,
        dcX2: 0,
        dc12: 0,
        over15: 0,
        over25: 0,
        under35: 0,
        bttsYes: 0,
        bttsNo: 0,
        htProb1: 0,
        htProbX: 0,
        htProb2: 0,
        htOver05: 0,
        htOver15: 0,
      },
      predictedHalfTime: '🔒',
      predictedFullTime: '🔒',
      exactScoreHalfTime: {
        score: '🔒',
        probability: 0,
        odd: 0,
        confidence: 0,
        historicalBasis: LOCKED_MSG,
        alternatives: [],
      },
      exactScoreFullTime: {
        score: '🔒',
        probability: 0,
        odd: 0,
        confidence: 0,
        historicalBasis: LOCKED_MSG,
        alternatives: [],
      },
      markets: [],
      primaryPick: {
        market: '1X2',
        title: 'Pronostic SEGA VIP 🔒',
        selection: 'Pronostic verrouillé 🔒',
        probability: 0,
        odd: 0,
        confidence: 0,
        reasoning: LOCKED_MSG,
      },
      secondaryPick: {
        market: 'DOUBLE_CHANCE',
        title: 'Double Chance VIP 🔒',
        selection: 'Verrouillé 🔒',
        probability: 0,
        odd: 0,
        confidence: 0,
        reasoning: LOCKED_MSG,
      },
      globalConfidence: 0,
      confidenceLabel: 'VIP Verrouillé',
      keyReasons: [LOCKED_MSG],
    },
  };
}

export function redactSegaHistoryEntry(entry: SegaHistoryEntry): SegaHistoryEntry {
  return {
    ...entry,
    predictionLocked: true,
    primaryPick: {
      market: entry.primaryPick?.market || '1X2',
      title: 'Pronostic SEGA VIP 🔒',
      selection: 'Pronostic verrouillé 🔒',
      probability: 0,
      odd: 0,
      confidence: 0,
      reasoning: LOCKED_MSG,
    },
    secondaryPick: {
      market: entry.secondaryPick?.market || 'DOUBLE_CHANCE',
      title: 'Option VIP 🔒',
      selection: 'Verrouillé 🔒',
      probability: 0,
      odd: 0,
      confidence: 0,
      reasoning: LOCKED_MSG,
    },
    markets: [],
    probabilities: {
      prob1: 0,
      probX: 0,
      prob2: 0,
      dc1X: 0,
      dcX2: 0,
      dc12: 0,
      over15: 0,
      over25: 0,
      under35: 0,
      bttsYes: 0,
      bttsNo: 0,
      htProb1: 0,
      htProbX: 0,
      htProb2: 0,
      htOver05: 0,
      htOver15: 0,
    },
    predictedHalfTime: undefined,
    predictedFullTime: undefined,
    exactScoreHalfTime: undefined,
    exactScoreFullTime: undefined,
    globalConfidence: 0,
    keyReasons: [LOCKED_MSG],
    outcomeStatus: undefined,
    secondaryOutcomeStatus: undefined,
    exactScoreHalfTimeOutcome: undefined,
    exactScoreFullTimeOutcome: undefined,
    validatedMarkets: undefined,
    isAnyValidated: undefined,
  };
}

export function redactMatchAiSummary(summary: MatchAiCardSummary): MatchAiCardSummary {
  return {
    ...summary,
    predictionLocked: true,
    probableScore: '🔒',
    xGT1: null,
    xGT2: null,
    probHome: 0,
    probDraw: 0,
    probAway: 0,
    recommendedBet: 'Pronostic IA VIP 🔒',
    confidencePercent: 0,
  };
}

export function redactMatchAiDetail(detail: MatchAiDetailedAnalysis): MatchAiDetailedAnalysis {
  return {
    ...detail,
    predictionLocked: true,
    metrics: {
      ...detail.metrics,
      probHome: 0,
      probDraw: 0,
      probAway: 0,
      xGT1: null,
      xGT2: null,
      over25Prob: 0,
      under25Prob: 0,
      bttsYesProb: 0,
      bttsNoProb: 0,
      probableScore: '🔒',
      topExactScores: [],
      recommendedBet: 'Pronostic IA VIP 🔒',
      safeAlternative: 'Pronostic IA VIP 🔒',
      prediction1: undefined,
      prediction2: undefined,
      confidencePercent: 0,
      uncertaintyPercent: 0,
      dataCompletenessLabel: 'Matchs & infos officielles accessibles (pronostics verrouillés)',
    },
    sections: {
      ...detail.sections,
      goalsAnalysis: LOCKED_MSG,
      tacticalAnalysis: LOCKED_MSG,
      aiPrediction: LOCKED_MSG,
      predictionsExplanation: LOCKED_MSG,
      probableScoreRationale: LOCKED_MSG,
      confidenceAndUncertainty: LOCKED_MSG,
    },
  };
}

export function redactWorldOverview(
  overview: WorldChampionshipsOverviewPayload
): WorldChampionshipsOverviewPayload {
  return {
    ...overview,
    matches: (overview.matches || []).map(redactFootballMatch),
  };
}

export function redactWorldCompetitionDetail(
  detail: WorldCompetitionDetailPayload
): WorldCompetitionDetailPayload {
  return {
    ...detail,
    liveMatches: (detail.liveMatches || []).map(redactFootballMatch),
    upcomingMatches: (detail.upcomingMatches || []).map(redactFootballMatch),
    finishedMatches: (detail.finishedMatches || []).map(redactFootballMatch),
  };
}
