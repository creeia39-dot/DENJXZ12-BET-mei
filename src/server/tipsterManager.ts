import fs from 'fs';
import path from 'path';
import {
  MatchData,
  TipsterBadge,
  TipsterChallenge,
  TipsterLevelName,
  TipsterLevelProgress,
  TipsterPredictionRecord,
  TipsterProfilePayload,
  TipsterPublicSummary,
  TipsterVerifiedStats,
  UserAccount,
} from '../types';
import { getAllUsers, getUserById, isTestAccount } from './userManager';
import { isOwnerAccount } from './adminConfig';
import { evaluatePredictionOutcome } from '../utils/predictionEvaluator';
import { getCanonicalTeamName } from '../utils/teamNormalizer';
import { getFinishedMatchesToday } from './historyManager';

const DATA_DIR = path.join(process.cwd(), 'data');
const TIPSTER_SOCIAL_FILE = path.join(DATA_DIR, 'tipster_social.json');
const REAL_HISTORY_FILE = path.join(DATA_DIR, 'real_history.json');

interface TipsterFollowEdge {
  followerId: string;
  followingId: string;
  createdAt: string;
}

interface TipsterClaimedChallenge {
  userId: string;
  challengeId: string;
  claimedAt: string;
  xpReward: number;
}

interface TipsterStore {
  follows: TipsterFollowEdge[];
  predictions: TipsterPredictionRecord[];
  claimedChallenges: TipsterClaimedChallenge[];
  updatedAt: string;
}

const DEFAULT_STORE: TipsterStore = {
  follows: [],
  predictions: [],
  claimedChallenges: [],
  updatedAt: new Date().toISOString(),
};

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readStore(): TipsterStore {
  ensureDataDir();
  try {
    if (!fs.existsSync(TIPSTER_SOCIAL_FILE)) {
      writeStore(DEFAULT_STORE);
      return { ...DEFAULT_STORE, follows: [], predictions: [], claimedChallenges: [] };
    }
    const raw = fs.readFileSync(TIPSTER_SOCIAL_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      follows: Array.isArray(parsed?.follows) ? parsed.follows : [],
      predictions: Array.isArray(parsed?.predictions) ? parsed.predictions : [],
      claimedChallenges: Array.isArray(parsed?.claimedChallenges) ? parsed.claimedChallenges : [],
      updatedAt: typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch (err) {
    console.error('[TipsterManager] Erreur lecture tipster_social.json:', err);
    return { ...DEFAULT_STORE, follows: [], predictions: [], claimedChallenges: [] };
  }
}

function writeStore(store: TipsterStore): void {
  ensureDataDir();
  const payload: TipsterStore = {
    ...store,
    updatedAt: new Date().toISOString(),
  };
  try {
    const tmp = `${TIPSTER_SOCIAL_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmp, TIPSTER_SOCIAL_FILE);
  } catch (err) {
    console.error('[TipsterManager] Erreur écriture atomique:', err);
    fs.writeFileSync(TIPSTER_SOCIAL_FILE, JSON.stringify(payload, null, 2), 'utf8');
  }
}

function buildPublicHandle(user: UserAccount): string {
  const cleanName = (user.name || 'membre')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 14) || 'membre';
  const rawSuffix = (user.id || '0000')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(-4)
    .toLowerCase();
  return `@${cleanName}_${rawSuffix || 'dxz'}`;
}

const LEVEL_THRESHOLDS: Array<{ name: TipsterLevelName; minXp: number }> = [
  { name: 'Débutant', minXp: 0 },
  { name: 'Pronostiqueur', minXp: 250 },
  { name: 'Expert', minXp: 700 },
  { name: 'Professionnel', minXp: 1500 },
  { name: 'Légende', minXp: 3000 },
];

export function computeLevelProgress(xp: number): TipsterLevelProgress {
  const safeXp = Math.max(0, Math.round(xp));
  let idx = 0;
  for (let i = LEVEL_THRESHOLDS.length - 1; i >= 0; i--) {
    if (safeXp >= LEVEL_THRESHOLDS[i].minXp) {
      idx = i;
      break;
    }
  }
  const current = LEVEL_THRESHOLDS[idx];
  const next = idx + 1 < LEVEL_THRESHOLDS.length ? LEVEL_THRESHOLDS[idx + 1] : null;

  if (!next) {
    return {
      level: current.name,
      levelIndex: idx + 1,
      xp: safeXp,
      currentLevelMinXp: current.minXp,
      nextLevelName: null,
      nextLevelMinXp: null,
      xpToNextLevel: 0,
      progressPercent: 100,
    };
  }

  const span = Math.max(1, next.minXp - current.minXp);
  const gainedInLevel = Math.max(0, safeXp - current.minXp);
  const progressPercent = Math.min(100, Math.max(0, Math.round((gainedInLevel / span) * 100)));

  return {
    level: current.name,
    levelIndex: idx + 1,
    xp: safeXp,
    currentLevelMinXp: current.minXp,
    nextLevelName: next.name,
    nextLevelMinXp: next.minXp,
    xpToNextLevel: Math.max(0, next.minXp - safeXp),
    progressPercent,
  };
}

function loadArchivedFinishedMatches(): MatchData[] {
  const today = getFinishedMatchesToday();
  try {
    if (fs.existsSync(REAL_HISTORY_FILE)) {
      const raw = fs.readFileSync(REAL_HISTORY_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const map = new Map<string, MatchData>();
        for (const m of [...parsed, ...today]) {
          if (m?.id) map.set(m.id, m);
        }
        return Array.from(map.values());
      }
    }
  } catch {
    // ignore
  }
  return today;
}

/**
 * Synchronise et vérifie automatiquement tous les pronostics EN ATTENTE contre les vrais scores terminés
 */
export function syncAndSettleTipsterPredictions(liveAndRecentMatches: MatchData[]): number {
  const store = readStore();
  const pending = store.predictions.filter((p) => p.status === 'PENDING');
  if (pending.length === 0) return 0;

  const archived = loadArchivedFinishedMatches();
  const allCandidates = [...liveAndRecentMatches, ...archived];

  const byId = new Map<string, MatchData>();
  const byTeamPair = new Map<string, MatchData>();

  for (const m of allCandidates) {
    if (!m) continue;
    if (m.id && (!byId.has(m.id) || m.status === 'FINISHED')) {
      byId.set(m.id, m);
    }
    const c1 = getCanonicalTeamName(m.team1 || '').toLowerCase().trim();
    const c2 = getCanonicalTeamName(m.team2 || '').toLowerCase().trim();
    const pairKey = `${c1}___${c2}___${m.startDate || ''}`;
    if (!byTeamPair.has(pairKey) || m.status === 'FINISHED') {
      byTeamPair.set(pairKey, m);
    }
  }

  let settledCount = 0;

  for (const pred of store.predictions) {
    if (pred.status !== 'PENDING') continue;
    const directMatch = byId.get(pred.matchId);
    const pairKey = `${getCanonicalTeamName(pred.team1).toLowerCase().trim()}___${getCanonicalTeamName(pred.team2).toLowerCase().trim()}___${pred.matchDate || ''}`;
    const match = directMatch || byTeamPair.get(pairKey);

    if (!match || match.status !== 'FINISHED' || !match.score) {
      continue;
    }

    const evaluation = evaluatePredictionOutcome(
      pred.marketLabel,
      { t1: match.score.t1, t2: match.score.t2 },
      true,
      false,
      match.team1,
      match.team2
    );

    if (evaluation && (evaluation.status === 'WON' || evaluation.status === 'LOST')) {
      pred.status = evaluation.status;
      pred.verifiedScore = `${match.score.t1} - ${match.score.t2}`;
      pred.settlementExplanation = evaluation.explanation;
      pred.settledAt = new Date().toISOString();
      settledCount++;
    }
  }

  if (settledCount > 0) {
    writeStore(store);
  }
  return settledCount;
}

function computeVerifiedStats(predictions: TipsterPredictionRecord[]): TipsterVerifiedStats {
  const sortedAsc = [...predictions].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  let wonCount = 0;
  let lostCount = 0;
  let pendingCount = 0;
  let runningStreak = 0;
  let bestWinStreak = 0;

  for (const p of sortedAsc) {
    if (p.status === 'WON') {
      wonCount++;
      runningStreak++;
      if (runningStreak > bestWinStreak) bestWinStreak = runningStreak;
    } else if (p.status === 'LOST') {
      lostCount++;
      runningStreak = 0;
    } else {
      pendingCount++;
    }
  }

  const settledCount = wonCount + lostCount;
  const winRatePercent = settledCount > 0 ? Math.round((wonCount / settledCount) * 100) : null;

  return {
    publishedCount: predictions.length,
    settledCount,
    wonCount,
    lostCount,
    pendingCount,
    winRatePercent,
    currentWinStreak: runningStreak,
    bestWinStreak,
  };
}

function buildBadges(
  stats: TipsterVerifiedStats,
  followersCount: number,
  claimedChallengesCount: number
): TipsterBadge[] {
  const acc70Unlocked = stats.settledCount >= 5 && (stats.winRatePercent ?? 0) >= 70;
  return [
    {
      id: 'premier_prono',
      title: 'Premier Prono Vérifié',
      description: 'Publier un pronostic vérifié sur un match officiel terminé.',
      iconKey: 'target',
      unlocked: stats.settledCount >= 1,
      unlockedReason: 'Obtenu dès votre 1er pronostic réglé sur score officiel',
      progressText: `${Math.min(1, stats.settledCount)}/1 vérifié`,
    },
    {
      id: 'serie_gagnante',
      title: 'Série Gagnante',
      description: 'Enchaîner 3 pronostics gagnants consécutifs vérifiés.',
      iconKey: 'flame',
      unlocked: stats.bestWinStreak >= 3,
      unlockedReason: '3 victoires vérifiées d’affilée',
      progressText: `${Math.min(3, stats.bestWinStreak)}/3 de suite`,
    },
    {
      id: 'precision_elite',
      title: 'Précision 70%+',
      description: 'Maintenir au moins 70% de réussite sur 5+ pronostics vérifiés.',
      iconKey: 'check_circle',
      unlocked: acc70Unlocked,
      unlockedReason: '≥ 70% de réussite sur minimum 5 pronos vérifiés',
      progressText:
        stats.settledCount < 5
          ? `${stats.settledCount}/5 pronos réglés`
          : `${stats.winRatePercent ?? 0}% de réussite`,
    },
    {
      id: 'expert_confirme',
      title: '10 Victoires Vérifiées',
      description: 'Atteindre 10 pronostics officiellement gagnants.',
      iconKey: 'trophy',
      unlocked: stats.wonCount >= 10,
      unlockedReason: '10 pronostics validés GAGNÉ',
      progressText: `${Math.min(10, stats.wonCount)}/10 gagnés`,
    },
    {
      id: 'analyste_suivi',
      title: 'Pronostiqueur Suivi',
      description: 'Réunir au moins 5 abonnés réels dans la communauté.',
      iconKey: 'users',
      unlocked: followersCount >= 5,
      unlockedReason: '5 membres abonnés à votre profil',
      progressText: `${Math.min(5, followersCount)}/5 abonnés`,
    },
    {
      id: 'chasseur_defis',
      title: 'Chasseur de Défis',
      description: 'Compléter et valider au moins 3 défis officiels.',
      iconKey: 'award',
      unlocked: claimedChallengesCount >= 3,
      unlockedReason: '3 défis communautaires validés',
      progressText: `${Math.min(3, claimedChallengesCount)}/3 défis`,
    },
  ];
}

interface ChallengeDefinition {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  targetValue: number;
  verificationRule: string;
  evaluate: (
    stats: TipsterVerifiedStats,
    followersCount: number,
    followingCount: number
  ) => number;
}

const CHALLENGE_DEFINITIONS: ChallengeDefinition[] = [
  {
    id: 'defi_first_verified',
    title: 'Baptême Vérifié',
    description: 'Publier 1 pronostic dont le résultat final est officiellement réglé.',
    xpReward: 35,
    targetValue: 1,
    verificationRule: 'Vérifié automatiquement à la fin du match réel',
    evaluate: (stats) => Math.min(1, stats.settledCount),
  },
  {
    id: 'defi_3_wins',
    title: 'Triple Validation',
    description: 'Obtenir 3 pronostics gagnants vérifiés par les scores officiels.',
    xpReward: 50,
    targetValue: 3,
    verificationRule: 'Comptabilise uniquement les pronostics statut GAGNÉ',
    evaluate: (stats) => Math.min(3, stats.wonCount),
  },
  {
    id: 'defi_streak_2',
    title: 'Double Passe Décisive',
    description: 'Réaliser une série vérifiée de 2 pronostics gagnants consécutifs.',
    xpReward: 40,
    targetValue: 2,
    verificationRule: 'Calculé sur l’ordre chronologique des résultats réels',
    evaluate: (stats) => Math.min(2, stats.bestWinStreak),
  },
  {
    id: 'defi_follow_3',
    title: 'Esprit Communauté',
    description: 'Suivre au moins 3 pronostiqueurs actifs de DENJXZ12 BET.',
    xpReward: 30,
    targetValue: 3,
    verificationRule: 'Basé sur vos abonnements actifs réels',
    evaluate: (_stats, _followers, following) => Math.min(3, following),
  },
  {
    id: 'defi_accuracy_60',
    title: 'Régularité 60%+',
    description: 'Atteindre au moins 60% de réussite avec 5 pronostics vérifiés minimum.',
    xpReward: 75,
    targetValue: 5,
    verificationRule: 'Requiert ≥ 5 pronos réglés et taux ≥ 60%',
    evaluate: (stats) => {
      if (stats.settledCount < 5) return stats.settledCount;
      return (stats.winRatePercent ?? 0) >= 60 ? 5 : Math.min(4, stats.settledCount);
    },
  },
];

function computeUserTipsterState(
  targetUser: UserAccount,
  viewerUserId: string,
  store: TipsterStore
) {
  const userPredictions = store.predictions
    .filter((p) => p.userId === targetUser.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const followerEdges = store.follows.filter((f) => f.followingId === targetUser.id);
  const followingEdges = store.follows.filter((f) => f.followerId === targetUser.id);
  const claimed = store.claimedChallenges.filter((c) => c.userId === targetUser.id);

  const stats = computeVerifiedStats(userPredictions);
  const followersCount = followerEdges.length;
  const followingCount = followingEdges.length;

  const fromSettledPredictions = stats.settledCount * 25;
  const fromWonPredictions = stats.wonCount * 60;
  const fromFollowers = followersCount * 10;
  const fromClaimedChallenges = claimed.reduce((sum, c) => sum + (c.xpReward || 0), 0);
  const totalXp = fromSettledPredictions + fromWonPredictions + fromFollowers + fromClaimedChallenges;

  const levelInfo = computeLevelProgress(totalXp);
  const badges = buildBadges(stats, followersCount, claimed.length);
  const unlockedBadgesCount = badges.filter((b) => b.unlocked).length;

  const challenges: TipsterChallenge[] = CHALLENGE_DEFINITIONS.map((def) => {
    const currentValue = def.evaluate(stats, followersCount, followingCount);
    const completed = currentValue >= def.targetValue;
    const claimRecord = claimed.find((c) => c.challengeId === def.id);
    const progressPercent = Math.min(100, Math.round((currentValue / def.targetValue) * 100));
    return {
      id: def.id,
      title: def.title,
      description: def.description,
      xpReward: def.xpReward,
      currentValue,
      targetValue: def.targetValue,
      progressPercent,
      completed,
      claimed: Boolean(claimRecord),
      claimedAt: claimRecord?.claimedAt || null,
      verificationRule: def.verificationRule,
    };
  });

  const summary: TipsterPublicSummary = {
    userId: targetUser.id,
    name: targetUser.name || 'Pronostiqueur DENJXZ12',
    handle: buildPublicHandle(targetUser),
    avatarUrl: targetUser.avatarUrl || '',
    role: targetUser.role,
    isVip: Boolean(targetUser.isVip || targetUser.isUnlimited || isOwnerAccount(targetUser)),
    joinedAt: targetUser.createdAt,
    followersCount,
    followingCount,
    isFollowedByMe: followerEdges.some((f) => f.followerId === viewerUserId),
    isOwnProfile: targetUser.id === viewerUserId,
    levelInfo,
    stats,
    unlockedBadgesCount,
  };

  return {
    summary,
    xpBreakdown: {
      fromSettledPredictions,
      fromWonPredictions,
      fromFollowers,
      fromClaimedChallenges,
      totalXp,
    },
    badges,
    predictions: userPredictions,
    challenges,
    followerIds: followerEdges.map((f) => f.followerId),
    followingIds: followingEdges.map((f) => f.followingId),
  };
}

function getEligibleCommunityUsers(): UserAccount[] {
  return getAllUsers().filter(
    (u) => !isTestAccount(u) && (u.status === 'ACTIVE' || isOwnerAccount(u))
  );
}

export function getTipsterDirectory(
  viewerUserId: string,
  liveMatches: MatchData[] = []
): TipsterPublicSummary[] {
  if (liveMatches.length > 0) {
    syncAndSettleTipsterPredictions(liveMatches);
  }
  const store = readStore();
  const users = getEligibleCommunityUsers();
  const summaries = users.map((u) => computeUserTipsterState(u, viewerUserId, store).summary);

  return summaries.sort((a, b) => {
    if (b.levelInfo.xp !== a.levelInfo.xp) return b.levelInfo.xp - a.levelInfo.xp;
    if (b.stats.wonCount !== a.stats.wonCount) return b.stats.wonCount - a.stats.wonCount;
    if (b.followersCount !== a.followersCount) return b.followersCount - a.followersCount;
    return a.name.localeCompare(b.name, 'fr');
  });
}

export function getTipsterProfilePayload(
  targetUserId: string,
  viewerUserId: string,
  liveMatches: MatchData[] = []
): TipsterProfilePayload {
  if (liveMatches.length > 0) {
    syncAndSettleTipsterPredictions(liveMatches);
  }
  const resolvedTargetId = targetUserId === 'me' ? viewerUserId : targetUserId;
  const targetUser = getUserById(resolvedTargetId);
  if (!targetUser || isTestAccount(targetUser)) {
    throw new Error('Profil pronostiqueur introuvable.');
  }

  const store = readStore();
  const state = computeUserTipsterState(targetUser, viewerUserId, store);

  const eligibleUsersMap = new Map<string, UserAccount>();
  for (const u of getEligibleCommunityUsers()) {
    eligibleUsersMap.set(u.id, u);
  }

  const mapMiniMember = (uid: string) => {
    const member = eligibleUsersMap.get(uid);
    if (!member) return null;
    const memberState = computeUserTipsterState(member, viewerUserId, store);
    return {
      userId: member.id,
      name: memberState.summary.name,
      handle: memberState.summary.handle,
      avatarUrl: memberState.summary.avatarUrl,
      level: memberState.summary.levelInfo.level,
    };
  };

  const followersList = state.followerIds
    .map(mapMiniMember)
    .filter((x): x is NonNullable<typeof x> => x !== null);
  const followingList = state.followingIds
    .map(mapMiniMember)
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return {
    profile: state.summary,
    xpBreakdown: state.xpBreakdown,
    badges: state.badges,
    predictions: state.predictions,
    challenges: state.challenges,
    followersList,
    followingList,
  };
}

export function toggleFollowTipster(
  viewerUserId: string,
  targetUserId: string
): { following: boolean; followersCount: number } {
  if (!viewerUserId || !targetUserId) {
    throw new Error('Identifiant utilisateur invalide.');
  }
  if (viewerUserId === targetUserId) {
    throw new Error('Vous ne pouvez pas vous suivre vous-même.');
  }
  const targetUser = getUserById(targetUserId);
  if (!targetUser || isTestAccount(targetUser) || (targetUser.status !== 'ACTIVE' && !isOwnerAccount(targetUser))) {
    throw new Error('Pronostiqueur introuvable.');
  }

  const store = readStore();
  const existingIdx = store.follows.findIndex(
    (f) => f.followerId === viewerUserId && f.followingId === targetUserId
  );

  let following = false;
  if (existingIdx >= 0) {
    store.follows.splice(existingIdx, 1);
    following = false;
  } else {
    store.follows.push({
      followerId: viewerUserId,
      followingId: targetUserId,
      createdAt: new Date().toISOString(),
    });
    following = true;
  }

  writeStore(store);
  const followersCount = store.follows.filter((f) => f.followingId === targetUserId).length;
  return { following, followersCount };
}

export function publishTipsterPrediction(
  userId: string,
  input: {
    matchId: string;
    marketLabel: string;
    note?: string;
  },
  availableMatches: MatchData[]
): TipsterPredictionRecord {
  const user = getUserById(userId);
  if (!user || (user.status !== 'ACTIVE' && !isOwnerAccount(user))) {
    throw new Error('Compte non autorisé à publier un pronostic.');
  }

  const cleanMatchId = String(input.matchId || '').trim();
  const cleanMarket = String(input.marketLabel || '').trim();
  const cleanNote = typeof input.note === 'string' ? input.note.trim().slice(0, 220) : undefined;

  if (!cleanMatchId) {
    throw new Error('Veuillez sélectionner un match réel.');
  }
  if (!cleanMarket || cleanMarket.length < 2 || cleanMarket.length > 80) {
    throw new Error('Veuillez choisir un pronostic valide.');
  }

  const match = availableMatches.find((m) => m.id === cleanMatchId);
  if (!match) {
    throw new Error('Match introuvable dans le flux officiel en cours.');
  }
  if (match.status === 'FINISHED') {
    throw new Error('Impossible de publier un pronostic sur un match déjà terminé.');
  }

  const store = readStore();
  const duplicate = store.predictions.find(
    (p) =>
      p.userId === userId &&
      p.matchId === cleanMatchId &&
      p.marketLabel.toLowerCase() === cleanMarket.toLowerCase()
  );
  if (duplicate) {
    throw new Error('Vous avez déjà publié ce pronostic sur ce match.');
  }

  // Associer la cote réelle si disponible sur le marché choisi
  let resolvedOdd: number | null = null;
  const lowerMarket = cleanMarket.toLowerCase();
  if (lowerMarket.includes('(1)') && match.odds?.v1) resolvedOdd = match.odds.v1;
  else if (lowerMarket.includes('(x)') && match.odds?.vx) resolvedOdd = match.odds.vx;
  else if (lowerMarket.includes('(2)') && match.odds?.v2) resolvedOdd = match.odds.v2;
  else if (lowerMarket.includes('1x') && match.odds?.dc1x) resolvedOdd = match.odds.dc1x;
  else if (lowerMarket.includes('x2') && match.odds?.dcx2) resolvedOdd = match.odds.dcx2;
  else if (lowerMarket.includes('12') && match.odds?.dc12) resolvedOdd = match.odds.dc12;

  const record: TipsterPredictionRecord = {
    id: `tip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    userId,
    matchId: match.id,
    league: match.league,
    team1: match.team1,
    team2: match.team2,
    team1Logo: match.team1Logo,
    team2Logo: match.team2Logo,
    matchDate: match.startDate,
    matchTime: match.startTime,
    marketLabel: cleanMarket,
    odd: resolvedOdd,
    confidencePercent: null,
    note: cleanNote,
    status: 'PENDING',
    verifiedScore: null,
    settlementExplanation: null,
    createdAt: new Date().toISOString(),
    settledAt: null,
  };

  store.predictions.unshift(record);
  writeStore(store);
  return record;
}

export function claimTipsterChallenge(
  userId: string,
  challengeId: string,
  liveMatches: MatchData[] = []
): TipsterChallenge {
  if (liveMatches.length > 0) {
    syncAndSettleTipsterPredictions(liveMatches);
  }
  const def = CHALLENGE_DEFINITIONS.find((d) => d.id === challengeId);
  if (!def) {
    throw new Error('Défi introuvable.');
  }
  const user = getUserById(userId);
  if (!user) {
    throw new Error('Utilisateur introuvable.');
  }

  const store = readStore();
  const already = store.claimedChallenges.find(
    (c) => c.userId === userId && c.challengeId === challengeId
  );
  if (already) {
    throw new Error('Ce défi a déjà été validé.');
  }

  const state = computeUserTipsterState(user, userId, store);
  const currentChallenge = state.challenges.find((c) => c.id === challengeId);
  if (!currentChallenge || !currentChallenge.completed) {
    throw new Error('Ce défi n’est pas encore complété sur vos statistiques réelles.');
  }

  const nowIso = new Date().toISOString();
  store.claimedChallenges.push({
    userId,
    challengeId,
    claimedAt: nowIso,
    xpReward: def.xpReward,
  });
  writeStore(store);

  return {
    ...currentChallenge,
    claimed: true,
    claimedAt: nowIso,
  };
}
