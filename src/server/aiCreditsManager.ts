import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export type AiCreditSource = 'football_challenge' | 'ai_analysis' | 'admin_bonus';

export interface AiCreditTransaction {
  id: string;
  userId: string;
  type: 'credit' | 'debit';
  amount: number;
  source: AiCreditSource;
  reason: string;
  referenceId: string;
  createdAt: string;
  balanceAfter: number;
}

export interface AiCreditWallet {
  userId: string;
  balance: number;
  totalEarned: number;
  totalSpent: number;
  transactions: AiCreditTransaction[];
  updatedAt: string;
}

interface AiCreditsStore {
  wallets: Record<string, AiCreditWallet>;
}

const DATA_DIR = path.join(process.cwd(), 'data');
const CREDITS_FILE = path.join(DATA_DIR, 'ai_credits.json');
const MAX_TRANSACTIONS_PER_USER = 100;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadStore(): AiCreditsStore {
  ensureDataDir();
  if (!fs.existsSync(CREDITS_FILE)) {
    return { wallets: {} };
  }
  try {
    const raw = fs.readFileSync(CREDITS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.wallets && typeof parsed.wallets === 'object') {
      return parsed as AiCreditsStore;
    }
  } catch {
    // Fallback to empty store
  }
  return { wallets: {} };
}

function saveStore(store: AiCreditsStore): void {
  ensureDataDir();
  const tmpFile = `${CREDITS_FILE}.tmp`;
  const payload = JSON.stringify(store, null, 2);
  try {
    fs.writeFileSync(tmpFile, payload, 'utf-8');
    fs.renameSync(tmpFile, CREDITS_FILE);
  } catch {
    fs.writeFileSync(CREDITS_FILE, payload, 'utf-8');
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // ignore
    }
  }
}

function getOrCreateWallet(store: AiCreditsStore, userId: string): AiCreditWallet {
  if (!store.wallets[userId]) {
    store.wallets[userId] = {
      userId,
      balance: 0,
      totalEarned: 0,
      totalSpent: 0,
      transactions: [],
      updatedAt: new Date().toISOString(),
    };
  }
  return store.wallets[userId];
}

export function getUserAiCreditsWallet(userId: string): AiCreditWallet {
  const store = loadStore();
  const wallet = store.wallets[userId];
  if (!wallet) {
    return {
      userId,
      balance: 0,
      totalEarned: 0,
      totalSpent: 0,
      transactions: [],
      updatedAt: new Date().toISOString(),
    };
  }
  return {
    ...wallet,
    transactions: Array.isArray(wallet.transactions) ? [...wallet.transactions] : [],
  };
}

/**
 * Crédite le véritable portefeuille d'analyse IA de façon strictement idempotente.
 * Un même referenceId ne peut JAMAIS créditer deux fois un utilisateur.
 */
export function creditUserAiCredits(params: {
  userId: string;
  amount: number;
  source: AiCreditSource;
  reason: string;
  referenceId: string;
}): { ok: true; wallet: AiCreditWallet; duplicate: boolean } | { ok: false; error: string } {
  const userId = String(params.userId || '').trim();
  const amount = Math.floor(Number(params.amount) || 0);
  const referenceId = String(params.referenceId || '').trim();
  const reason = String(params.reason || '').trim().slice(0, 160);

  if (!userId) return { ok: false, error: 'Utilisateur invalide.' };
  if (amount <= 0 || amount > 10000) return { ok: false, error: 'Montant de crédits invalide.' };
  if (!referenceId) return { ok: false, error: 'Référence de transaction manquante.' };

  const store = loadStore();
  const wallet = getOrCreateWallet(store, userId);

  // Protection anti-double récompense stricte
  if (wallet.transactions.some((tx) => tx.referenceId === referenceId && tx.type === 'credit')) {
    return { ok: true, wallet: { ...wallet, transactions: [...wallet.transactions] }, duplicate: true };
  }

  const now = new Date().toISOString();
  wallet.balance += amount;
  wallet.totalEarned += amount;
  wallet.updatedAt = now;

  wallet.transactions.unshift({
    id: `ctx_${crypto.randomUUID()}`,
    userId,
    type: 'credit',
    amount,
    source: params.source,
    reason: reason || 'Crédits obtenus',
    referenceId,
    createdAt: now,
    balanceAfter: wallet.balance,
  });

  if (wallet.transactions.length > MAX_TRANSACTIONS_PER_USER) {
    wallet.transactions = wallet.transactions.slice(0, MAX_TRANSACTIONS_PER_USER);
  }

  saveStore(store);
  return { ok: true, wallet: { ...wallet, transactions: [...wallet.transactions] }, duplicate: false };
}

export function spendUserAiCredits(params: {
  userId: string;
  amount: number;
  source: AiCreditSource;
  reason: string;
  referenceId: string;
}): { ok: true; wallet: AiCreditWallet; duplicate: boolean } | { ok: false; error: string } {
  const userId = String(params.userId || '').trim();
  const amount = Math.floor(Number(params.amount) || 0);
  const referenceId = String(params.referenceId || '').trim();
  const reason = String(params.reason || '').trim().slice(0, 160);

  if (!userId) return { ok: false, error: 'Utilisateur invalide.' };
  if (amount <= 0) return { ok: false, error: 'Montant de crédits invalide.' };
  if (!referenceId) return { ok: false, error: 'Référence de transaction manquante.' };

  const store = loadStore();
  const wallet = getOrCreateWallet(store, userId);

  if (wallet.transactions.some((tx) => tx.referenceId === referenceId && tx.type === 'debit')) {
    return { ok: true, wallet: { ...wallet, transactions: [...wallet.transactions] }, duplicate: true };
  }

  if (wallet.balance < amount) {
    return { ok: false, error: 'Solde de crédits d’analyse IA insuffisant.' };
  }

  const now = new Date().toISOString();
  wallet.balance -= amount;
  wallet.totalSpent += amount;
  wallet.updatedAt = now;

  wallet.transactions.unshift({
    id: `ctx_${crypto.randomUUID()}`,
    userId,
    type: 'debit',
    amount,
    source: params.source,
    reason: reason || 'Utilisation de crédits',
    referenceId,
    createdAt: now,
    balanceAfter: wallet.balance,
  });

  if (wallet.transactions.length > MAX_TRANSACTIONS_PER_USER) {
    wallet.transactions = wallet.transactions.slice(0, MAX_TRANSACTIONS_PER_USER);
  }

  saveStore(store);
  return { ok: true, wallet: { ...wallet, transactions: [...wallet.transactions] }, duplicate: false };
}
