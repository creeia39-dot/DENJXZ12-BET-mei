import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  FortuneLevelConfig,
  FortuneGameStatus,
  FortuneGameSettings,
  FortuneRevealedRow,
  FortuneHistoryEntry,
  PublicFortuneRound,
  FortuneAutoStep,
  FortuneStatePayload,
} from '../types';

const DATA_DIR = path.join(process.cwd(), 'data');
const FORTUNE_STORE_FILE = path.join(DATA_DIR, 'fortune_pommes.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const FORTUNE_MIN_STAKE = 100;
export const FORTUNE_MAX_STAKE = 500_000;
export const FORTUNE_INITIAL_BALANCE = 10_000;
export const FORTUNE_CELLS_PER_LEVEL = 5;
export const FORTUNE_TOTAL_LEVELS = 8;

/**
 * Grille officielle transparente (8 niveaux x 5 cases).
 * Chaque multiplicateur est dérivé de la probabilité cumulée avec un taux de retour joueur (RTP) de 98,5 %.
 */
export const FORTUNE_LEVELS: FortuneLevelConfig[] = [
  {
    level: 1,
    safeCount: 4,
    trapCount: 1,
    stepWinProbability: 80.0,
    cumulativeWinProbability: 80.0,
    multiplier: 1.23,
  },
  {
    level: 2,
    safeCount: 4,
    trapCount: 1,
    stepWinProbability: 80.0,
    cumulativeWinProbability: 64.0,
    multiplier: 1.54,
  },
  {
    level: 3,
    safeCount: 4,
    trapCount: 1,
    stepWinProbability: 80.0,
    cumulativeWinProbability: 51.2,
    multiplier: 1.92,
  },
  {
    level: 4,
    safeCount: 4,
    trapCount: 1,
    stepWinProbability: 80.0,
    cumulativeWinProbability: 40.96,
    multiplier: 2.4,
  },
  {
    level: 5,
    safeCount: 3,
    trapCount: 2,
    stepWinProbability: 60.0,
    cumulativeWinProbability: 24.58,
    multiplier: 4.01,
  },
  {
    level: 6,
    safeCount: 3,
    trapCount: 2,
    stepWinProbability: 60.0,
    cumulativeWinProbability: 14.75,
    multiplier: 6.68,
  },
  {
    level: 7,
    safeCount: 3,
    trapCount: 2,
    stepWinProbability: 60.0,
    cumulativeWinProbability: 8.85,
    multiplier: 11.13,
  },
  {
    level: 8,
    safeCount: 2,
    trapCount: 3,
    stepWinProbability: 40.0,
    cumulativeWinProbability: 3.54,
    multiplier: 27.83,
  },
];

interface SecretFortuneRow {
  level: number;
  trapIndices: number[];
}

interface SecretFortuneRound {
  id: string;
  userId: string;
  stake: number;
  status: FortuneGameStatus;
  mode: 'MANUAL' | 'AUTO';
  currentLevel: number; // Prochain niveau à jouer (1..8, ou 9 si niveau 8 complété)
  clearedLevels: number;
  currentMultiplier: number;
  potentialWin: number;
  finalPayout: number;
  secretRows: SecretFortuneRow[];
  picks: Array<{
    level: number;
    pickedIndex: number;
    isSafe: boolean;
  }>;
  createdAt: string;
  endedAt?: string;
}

interface UserFortuneProfile {
  userId: string;
  balance: number;
  settings: FortuneGameSettings;
  activeRound: SecretFortuneRound | null;
  lastFinishedRound: SecretFortuneRound | null;
  history: FortuneHistoryEntry[];
  updatedAt: string;
}

interface FortuneStoreSchema {
  users: Record<string, UserFortuneProfile>;
}

const DEFAULT_SETTINGS: FortuneGameSettings = {
  autoTargetLevel: 3,
  soundEnabled: true,
  fastAnimations: false,
};

// File d'attente par utilisateur pour empêcher toute race condition (double mise / double encaissement)
const userLocks = new Map<string, Promise<unknown>>();

async function withUserLock<T>(userId: string, fn: () => Promise<T> | T): Promise<T> {
  const prev = userLocks.get(userId) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => current);
  userLocks.set(userId, chained);

  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (userLocks.get(userId) === chained) {
      userLocks.delete(userId);
    }
  }
}

function readStore(): FortuneStoreSchema {
  try {
    if (!fs.existsSync(FORTUNE_STORE_FILE)) {
      const initial: FortuneStoreSchema = { users: {} };
      fs.writeFileSync(FORTUNE_STORE_FILE, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(FORTUNE_STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.users && typeof parsed.users === 'object') {
      return parsed as FortuneStoreSchema;
    }
    return { users: {} };
  } catch (err) {
    console.error('[AppleFortuneEngine] Erreur lecture store:', err);
    return { users: {} };
  }
}

function writeStore(store: FortuneStoreSchema): void {
  try {
    const tmpFile = `${FORTUNE_STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmpFile, FORTUNE_STORE_FILE);
  } catch (err) {
    console.error('[AppleFortuneEngine] Erreur écriture store:', err);
  }
}

function getOrCreateUserProfile(store: FortuneStoreSchema, userId: string): UserFortuneProfile {
  if (!store.users[userId]) {
    store.users[userId] = {
      userId,
      balance: FORTUNE_INITIAL_BALANCE,
      settings: { ...DEFAULT_SETTINGS },
      activeRound: null,
      lastFinishedRound: null,
      history: [],
      updatedAt: new Date().toISOString(),
    };
  }
  const profile = store.users[userId];
  profile.settings = {
    autoTargetLevel: clampInt(profile.settings?.autoTargetLevel ?? 3, 1, FORTUNE_TOTAL_LEVELS),
    soundEnabled: profile.settings?.soundEnabled ?? true,
    fastAnimations: Boolean(profile.settings?.fastAnimations),
  };
  if (!Array.isArray(profile.history)) {
    profile.history = [];
  }
  return profile;
}

function clampInt(val: number, min: number, max: number): number {
  const n = Math.floor(Number(val));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

/**
 * Génère les 8 niveaux de pièges via le générateur cryptographique Node.js (CSPRNG).
 * Les positions ne quittent JAMAIS le serveur tant qu'une ligne n'est pas jouée ou la partie terminée.
 */
function generateSecureSecretBoard(): SecretFortuneRow[] {
  return FORTUNE_LEVELS.map((cfg) => {
    const indices = [0, 1, 2, 3, 4];
    for (let i = indices.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      const tmp = indices[i];
      indices[i] = indices[j];
      indices[j] = tmp;
    }
    const trapIndices = indices.slice(0, cfg.trapCount).sort((a, b) => a - b);
    return {
      level: cfg.level,
      trapIndices,
    };
  });
}

function toPublicRound(round: SecretFortuneRound | null): PublicFortuneRound | null {
  if (!round) return null;
  const isFinished = round.status === 'WON' || round.status === 'LOST';
  const pickMap = new Map<number, { pickedIndex: number; isSafe: boolean }>();
  for (const p of round.picks) {
    pickMap.set(p.level, { pickedIndex: p.pickedIndex, isSafe: p.isSafe });
  }

  const revealedRows: FortuneRevealedRow[] = [];
  for (const secretRow of round.secretRows) {
    const pick = pickMap.get(secretRow.level);
    // Règle anti-triche absolue : révéler une ligne uniquement si déjà jouée OU si la partie est terminée
    if (pick || isFinished) {
      revealedRows.push({
        level: secretRow.level,
        pickedIndex: pick ? pick.pickedIndex : null,
        isSafe: pick ? pick.isSafe : null,
        trapIndices: [...secretRow.trapIndices],
      });
    }
  }

  return {
    id: round.id,
    stake: round.stake,
    status: round.status,
    mode: round.mode,
    currentLevel: round.currentLevel,
    clearedLevels: round.clearedLevels,
    currentMultiplier: round.currentMultiplier,
    potentialWin: round.potentialWin,
    finalPayout: round.finalPayout,
    revealedRows,
    createdAt: round.createdAt,
    endedAt: round.endedAt,
  };
}

function pushRoundToHistory(profile: UserFortuneProfile, round: SecretFortuneRound): void {
  const pub = toPublicRound(round);
  const entry: FortuneHistoryEntry = {
    id: round.id,
    stake: round.stake,
    status: round.status === 'WON' ? 'WON' : 'LOST',
    mode: round.mode,
    clearedLevels: round.clearedLevels,
    finalMultiplier: round.status === 'WON' ? round.currentMultiplier : 0,
    payout: round.finalPayout,
    createdAt: round.createdAt,
    endedAt: round.endedAt || new Date().toISOString(),
    revealedRows: pub?.revealedRows || [],
  };
  profile.history = [entry, ...profile.history].slice(0, 50);
}

function buildStatePayload(profile: UserFortuneProfile): FortuneStatePayload {
  const displayedRound = profile.activeRound || profile.lastFinishedRound || null;
  return {
    balance: profile.balance,
    minStake: FORTUNE_MIN_STAKE,
    maxStake: FORTUNE_MAX_STAKE,
    levels: FORTUNE_LEVELS,
    settings: profile.settings,
    activeRound: toPublicRound(displayedRound),
    history: profile.history,
  };
}

export async function getFortuneState(userId: string): Promise<FortuneStatePayload> {
  return withUserLock(userId, () => {
    const store = readStore();
    const profile = getOrCreateUserProfile(store, userId);
    writeStore(store);
    return buildStatePayload(profile);
  });
}

export async function startFortuneRound(
  userId: string,
  rawStake: unknown
): Promise<{ success: boolean; error?: string; state?: FortuneStatePayload }> {
  return withUserLock(userId, () => {
    const stake = Math.floor(Number(rawStake));
    if (!Number.isFinite(stake) || stake < FORTUNE_MIN_STAKE || stake > FORTUNE_MAX_STAKE) {
      return {
        success: false,
        error: `Mise invalide. Veuillez choisir entre ${FORTUNE_MIN_STAKE} et ${FORTUNE_MAX_STAKE.toLocaleString('fr-FR')} FCFA.`,
      };
    }

    const store = readStore();
    const profile = getOrCreateUserProfile(store, userId);

    if (profile.activeRound && profile.activeRound.status === 'ACTIVE') {
      return {
        success: false,
        error: 'Une partie est déjà en cours. Terminez-la ou encaissez vos gains d’abord.',
      };
    }

    if (profile.balance < stake) {
      return {
        success: false,
        error: 'Solde insuffisant pour cette mise.',
      };
    }

    profile.balance -= stake;
    profile.lastFinishedRound = null;
    profile.activeRound = {
      id: `fp-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      userId,
      stake,
      status: 'ACTIVE',
      mode: 'MANUAL',
      currentLevel: 1,
      clearedLevels: 0,
      currentMultiplier: 1.0,
      potentialWin: stake,
      finalPayout: 0,
      secretRows: generateSecureSecretBoard(),
      picks: [],
      createdAt: new Date().toISOString(),
    };
    profile.updatedAt = new Date().toISOString();
    writeStore(store);

    return {
      success: true,
      state: buildStatePayload(profile),
    };
  });
}

export async function pickFortuneCell(
  userId: string,
  roundId: string,
  rawLevel: unknown,
  rawCellIndex: unknown
): Promise<{
  success: boolean;
  error?: string;
  outcome?: 'SAFE' | 'TRAP' | 'VICTORY';
  state?: FortuneStatePayload;
}> {
  return withUserLock(userId, () => {
    const level = Math.floor(Number(rawLevel));
    const cellIndex = Math.floor(Number(rawCellIndex));

    if (!Number.isFinite(level) || level < 1 || level > FORTUNE_TOTAL_LEVELS) {
      return { success: false, error: 'Niveau invalide.' };
    }
    if (!Number.isFinite(cellIndex) || cellIndex < 0 || cellIndex >= FORTUNE_CELLS_PER_LEVEL) {
      return { success: false, error: 'Case sélectionnée invalide.' };
    }

    const store = readStore();
    const profile = getOrCreateUserProfile(store, userId);
    const round = profile.activeRound;

    if (!round || round.status !== 'ACTIVE') {
      return { success: false, error: 'Aucune partie active trouvée.' };
    }
    if (round.id !== roundId) {
      return { success: false, error: 'Identifiant de partie invalide.' };
    }
    if (round.currentLevel !== level) {
      return {
        success: false,
        error: `Vous devez jouer le niveau ${round.currentLevel}.`,
      };
    }

    const secretRow = round.secretRows.find((r) => r.level === level);
    const levelCfg = FORTUNE_LEVELS.find((l) => l.level === level);
    if (!secretRow || !levelCfg) {
      return { success: false, error: 'Configuration de niveau introuvable.' };
    }

    const isTrap = secretRow.trapIndices.includes(cellIndex);
    round.picks.push({
      level,
      pickedIndex: cellIndex,
      isSafe: !isTrap,
    });

    if (isTrap) {
      round.status = 'LOST';
      round.finalPayout = 0;
      round.potentialWin = 0;
      round.endedAt = new Date().toISOString();
      profile.lastFinishedRound = round;
      profile.activeRound = null;
      pushRoundToHistory(profile, round);
      profile.updatedAt = new Date().toISOString();
      writeStore(store);

      return {
        success: true,
        outcome: 'TRAP',
        state: buildStatePayload(profile),
      };
    }

    // Case sûre !
    round.clearedLevels = level;
    round.currentMultiplier = levelCfg.multiplier;
    round.potentialWin = Math.round(round.stake * levelCfg.multiplier);

    if (level >= FORTUNE_TOTAL_LEVELS) {
      // Niveau 8 validé : victoire automatique et crédit du gain maximum
      round.status = 'WON';
      round.currentLevel = FORTUNE_TOTAL_LEVELS + 1;
      round.finalPayout = round.potentialWin;
      round.endedAt = new Date().toISOString();
      profile.balance += round.finalPayout;
      profile.lastFinishedRound = round;
      profile.activeRound = null;
      pushRoundToHistory(profile, round);
      profile.updatedAt = new Date().toISOString();
      writeStore(store);

      return {
        success: true,
        outcome: 'VICTORY',
        state: buildStatePayload(profile),
      };
    }

    round.currentLevel = level + 1;
    profile.updatedAt = new Date().toISOString();
    writeStore(store);

    return {
      success: true,
      outcome: 'SAFE',
      state: buildStatePayload(profile),
    };
  });
}

export async function cashoutFortuneRound(
  userId: string,
  roundId: string
): Promise<{ success: boolean; error?: string; payout?: number; state?: FortuneStatePayload }> {
  return withUserLock(userId, () => {
    const store = readStore();
    const profile = getOrCreateUserProfile(store, userId);
    const round = profile.activeRound;

    if (!round || round.status !== 'ACTIVE') {
      return { success: false, error: 'Aucune partie active à encaisser.' };
    }
    if (round.id !== roundId) {
      return { success: false, error: 'Identifiant de partie invalide.' };
    }
    if (round.clearedLevels < 1) {
      return {
        success: false,
        error: 'Réussissez au moins le niveau 1 avant d’encaisser vos gains.',
      };
    }

    const levelCfg = FORTUNE_LEVELS.find((l) => l.level === round.clearedLevels);
    if (!levelCfg) {
      return { success: false, error: 'Multiplicateur de niveau invalide.' };
    }

    // Calcul strictement côté serveur
    const payout = Math.round(round.stake * levelCfg.multiplier);
    round.status = 'WON';
    round.currentMultiplier = levelCfg.multiplier;
    round.potentialWin = payout;
    round.finalPayout = payout;
    round.endedAt = new Date().toISOString();

    profile.balance += payout;
    profile.lastFinishedRound = round;
    profile.activeRound = null;
    pushRoundToHistory(profile, round);
    profile.updatedAt = new Date().toISOString();
    writeStore(store);

    return {
      success: true,
      payout,
      state: buildStatePayload(profile),
    };
  });
}

export async function autoPlayFortuneRound(
  userId: string,
  rawStake: unknown,
  rawTargetLevel: unknown
): Promise<{
  success: boolean;
  error?: string;
  steps?: FortuneAutoStep[];
  finalOutcome?: 'WON' | 'LOST';
  state?: FortuneStatePayload;
}> {
  return withUserLock(userId, () => {
    const store = readStore();
    const profile = getOrCreateUserProfile(store, userId);

    const targetLevel = clampInt(
      Number(rawTargetLevel) || profile.settings.autoTargetLevel || 3,
      1,
      FORTUNE_TOTAL_LEVELS
    );

    let round = profile.activeRound;

    // Si aucune partie active : démarrer une nouvelle partie avec la mise demandée
    if (!round || round.status !== 'ACTIVE') {
      const stake = Math.floor(Number(rawStake));
      if (!Number.isFinite(stake) || stake < FORTUNE_MIN_STAKE || stake > FORTUNE_MAX_STAKE) {
        return {
          success: false,
          error: `Mise invalide (${FORTUNE_MIN_STAKE} à ${FORTUNE_MAX_STAKE.toLocaleString('fr-FR')} FCFA).`,
        };
      }
      if (profile.balance < stake) {
        return {
          success: false,
          error: 'Solde insuffisant pour lancer le mode automatique.',
        };
      }

      profile.balance -= stake;
      profile.lastFinishedRound = null;
      round = {
        id: `fp-auto-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
        userId,
        stake,
        status: 'ACTIVE',
        mode: 'AUTO',
        currentLevel: 1,
        clearedLevels: 0,
        currentMultiplier: 1.0,
        potentialWin: stake,
        finalPayout: 0,
        secretRows: generateSecureSecretBoard(),
        picks: [],
        createdAt: new Date().toISOString(),
      };
      profile.activeRound = round;
    } else {
      round.mode = 'AUTO';
    }

    const effectiveTarget = Math.max(round.currentLevel, targetLevel);
    const steps: FortuneAutoStep[] = [];

    for (let lvl = round.currentLevel; lvl <= effectiveTarget; lvl++) {
      const secretRow = round.secretRows.find((r) => r.level === lvl);
      const levelCfg = FORTUNE_LEVELS.find((l) => l.level === lvl);
      if (!secretRow || !levelCfg) break;

      const cellIndex = crypto.randomInt(0, FORTUNE_CELLS_PER_LEVEL);
      const isTrap = secretRow.trapIndices.includes(cellIndex);

      round.picks.push({
        level: lvl,
        pickedIndex: cellIndex,
        isSafe: !isTrap,
      });

      if (isTrap) {
        steps.push({
          level: lvl,
          pickedIndex: cellIndex,
          isSafe: false,
          multiplier: 0,
          potentialWin: 0,
        });
        round.status = 'LOST';
        round.finalPayout = 0;
        round.potentialWin = 0;
        round.endedAt = new Date().toISOString();
        profile.lastFinishedRound = round;
        profile.activeRound = null;
        pushRoundToHistory(profile, round);
        profile.updatedAt = new Date().toISOString();
        writeStore(store);

        return {
          success: true,
          steps,
          finalOutcome: 'LOST',
          state: buildStatePayload(profile),
        };
      }

      round.clearedLevels = lvl;
      round.currentMultiplier = levelCfg.multiplier;
      round.potentialWin = Math.round(round.stake * levelCfg.multiplier);
      round.currentLevel = lvl + 1;

      steps.push({
        level: lvl,
        pickedIndex: cellIndex,
        isSafe: true,
        multiplier: levelCfg.multiplier,
        potentialWin: round.potentialWin,
      });
    }

    // Tous les niveaux jusqu'à la cible ont été validés -> encaissement automatique
    round.status = 'WON';
    round.finalPayout = round.potentialWin;
    round.endedAt = new Date().toISOString();
    profile.balance += round.finalPayout;
    profile.lastFinishedRound = round;
    profile.activeRound = null;
    pushRoundToHistory(profile, round);
    profile.updatedAt = new Date().toISOString();
    writeStore(store);

    return {
      success: true,
      steps,
      finalOutcome: 'WON',
      state: buildStatePayload(profile),
    };
  });
}

export async function updateFortuneSettings(
  userId: string,
  partial: Partial<FortuneGameSettings>
): Promise<{ success: boolean; state: FortuneStatePayload }> {
  return withUserLock(userId, () => {
    const store = readStore();
    const profile = getOrCreateUserProfile(store, userId);

    if (partial.autoTargetLevel !== undefined) {
      profile.settings.autoTargetLevel = clampInt(partial.autoTargetLevel, 1, FORTUNE_TOTAL_LEVELS);
    }
    if (typeof partial.soundEnabled === 'boolean') {
      profile.settings.soundEnabled = partial.soundEnabled;
    }
    if (typeof partial.fastAnimations === 'boolean') {
      profile.settings.fastAnimations = partial.fastAnimations;
    }

    profile.updatedAt = new Date().toISOString();
    writeStore(store);
    return {
      success: true,
      state: buildStatePayload(profile),
    };
  });
}

export async function refillFortuneDemoBalance(
  userId: string
): Promise<{ success: boolean; error?: string; state?: FortuneStatePayload }> {
  return withUserLock(userId, () => {
    const store = readStore();
    const profile = getOrCreateUserProfile(store, userId);

    if (profile.activeRound && profile.activeRound.status === 'ACTIVE') {
      return {
        success: false,
        error: 'Impossible de recharger pendant une partie en cours.',
      };
    }

    if (profile.balance >= FORTUNE_MIN_STAKE) {
      return {
        success: false,
        error: 'La recharge est disponible uniquement lorsque le solde est inférieur à la mise minimale.',
      };
    }

    profile.balance = FORTUNE_INITIAL_BALANCE;
    profile.updatedAt = new Date().toISOString();
    writeStore(store);
    return {
      success: true,
      state: buildStatePayload(profile),
    };
  });
}
