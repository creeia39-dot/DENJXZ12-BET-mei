import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { UserAccount } from '../types';
import { classifyGeminiError, getSharedGeminiClient } from './geminiResilientClient';
import { getEffectiveVipConfig } from './vipConfigManager';
import { readPartnerConfig } from './partnerManager';
import { getLiveWebBuildInfo } from './appUpdateManager';
import { getDailyHistorySnapshot } from './dailyHistoryManager';
import { evaluateVipAccess, formatVipDate } from '../utils/vipAccess';
import { computeEffectiveVipPlans } from '../utils/vipPricing';

const DATA_DIR = path.join(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'ai_support_chats.json');

export const AI_SUPPORT_MODEL = 'gemini-helium';
const MAX_MESSAGE_LENGTH = 1500;
const MAX_CONVERSATIONS_PER_USER = 30;
const MAX_MESSAGES_PER_CONVERSATION = 120;
const ADMIN_WHATSAPP_DISPLAY = '+225 05 00 07 50 55';

export type SupportMessageRole = 'user' | 'assistant' | 'admin';

export interface AiSupportMessage {
  id: string;
  role: SupportMessageRole;
  senderName: string;
  text: string;
  createdAt: string;
}

export interface AiSupportConversation {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  title: string;
  status: 'open' | 'answered_by_admin';
  unreadByAdmin: boolean;
  unreadByUser: boolean;
  createdAt: string;
  updatedAt: string;
  messages: AiSupportMessage[];
}

export interface AiSupportConversationSummary {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  title: string;
  status: 'open' | 'answered_by_admin';
  unreadByAdmin: boolean;
  unreadByUser: boolean;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  lastMessagePreview: string;
  lastMessageRole: SupportMessageRole | null;
}

interface StoredSupportState {
  conversations: AiSupportConversation[];
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadStore(): StoredSupportState {
  ensureDataDir();
  try {
    if (!fs.existsSync(STORE_FILE)) {
      return { conversations: [] };
    }
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.conversations)) {
      return { conversations: parsed.conversations };
    }
    return { conversations: [] };
  } catch {
    return { conversations: [] };
  }
}

function saveStore(state: StoredSupportState): void {
  ensureDataDir();
  const tmpFile = `${STORE_FILE}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tmpFile, STORE_FILE);
}

function sanitizeText(input: unknown, maxLen: number): string {
  return String(input ?? '')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, maxLen);
}

function deriveTitleFromMessage(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return 'Nouvelle conversation';
  return clean.length > 48 ? `${clean.slice(0, 45).trim()}…` : clean;
}

function toSummary(conv: AiSupportConversation): AiSupportConversationSummary {
  const last = conv.messages[conv.messages.length - 1] || null;
  const preview = last
    ? last.text.replace(/\s+/g, ' ').slice(0, 90)
    : 'Nouvelle discussion';
  return {
    id: conv.id,
    userId: conv.userId,
    userName: conv.userName,
    userEmail: conv.userEmail,
    title: conv.title,
    status: conv.status,
    unreadByAdmin: conv.unreadByAdmin,
    unreadByUser: conv.unreadByUser,
    createdAt: conv.createdAt,
    updatedAt: conv.updatedAt,
    messageCount: conv.messages.length,
    lastMessagePreview: preview,
    lastMessageRole: last ? last.role : null,
  };
}

export function listUserConversations(userId: string): AiSupportConversationSummary[] {
  const state = loadStore();
  return state.conversations
    .filter((c) => c.userId === userId)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .map(toSummary);
}

export function getUserConversation(
  userId: string,
  conversationId: string
): AiSupportConversation | null {
  const state = loadStore();
  const conv = state.conversations.find((c) => c.id === conversationId && c.userId === userId);
  if (!conv) return null;
  if (conv.unreadByUser) {
    conv.unreadByUser = false;
    saveStore(state);
  }
  return conv;
}

export function createUserConversation(
  user: UserAccount,
  title?: string
): AiSupportConversation {
  const state = loadStore();
  const now = new Date().toISOString();

  // Conserver une limite raisonnable par utilisateur
  const userConvs = state.conversations
    .filter((c) => c.userId === user.id)
    .sort((a, b) => Date.parse(a.updatedAt) - Date.parse(b.updatedAt));
  if (userConvs.length >= MAX_CONVERSATIONS_PER_USER) {
    const removeIds = new Set(
      userConvs.slice(0, userConvs.length - MAX_CONVERSATIONS_PER_USER + 1).map((c) => c.id)
    );
    state.conversations = state.conversations.filter((c) => !removeIds.has(c.id));
  }

  const conv: AiSupportConversation = {
    id: `conv_${crypto.randomUUID()}`,
    userId: user.id,
    userName: user.name || 'Membre',
    userEmail: user.email || '',
    title: sanitizeText(title, 60) || 'Nouvelle conversation',
    status: 'open',
    unreadByAdmin: false,
    unreadByUser: false,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };

  state.conversations.unshift(conv);
  saveStore(state);
  return conv;
}

export function deleteUserConversation(userId: string, conversationId: string): boolean {
  const state = loadStore();
  const before = state.conversations.length;
  state.conversations = state.conversations.filter(
    (c) => !(c.id === conversationId && c.userId === userId)
  );
  if (state.conversations.length === before) return false;
  saveStore(state);
  return true;
}

export function listAllConversationsForAdmin(): AiSupportConversationSummary[] {
  const state = loadStore();
  return state.conversations
    .slice()
    .sort((a, b) => {
      if (a.unreadByAdmin !== b.unreadByAdmin) return a.unreadByAdmin ? -1 : 1;
      return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    })
    .map(toSummary);
}

export function getConversationForAdmin(conversationId: string): AiSupportConversation | null {
  const state = loadStore();
  const conv = state.conversations.find((c) => c.id === conversationId);
  if (!conv) return null;
  if (conv.unreadByAdmin) {
    conv.unreadByAdmin = false;
    saveStore(state);
  }
  return conv;
}

export function appendAdminReply(
  conversationId: string,
  adminName: string,
  rawText: string
): AiSupportConversation | null {
  const text = sanitizeText(rawText, MAX_MESSAGE_LENGTH);
  if (!text) return null;

  const state = loadStore();
  const conv = state.conversations.find((c) => c.id === conversationId);
  if (!conv) return null;

  const now = new Date().toISOString();
  conv.messages.push({
    id: `msg_${crypto.randomUUID()}`,
    role: 'admin',
    senderName: sanitizeText(adminName, 60) || 'Administrateur DENJXZ12 BET',
    text,
    createdAt: now,
  });
  if (conv.messages.length > MAX_MESSAGES_PER_CONVERSATION) {
    conv.messages = conv.messages.slice(-MAX_MESSAGES_PER_CONVERSATION);
  }
  conv.status = 'answered_by_admin';
  conv.unreadByAdmin = false;
  conv.unreadByUser = true;
  conv.updatedAt = now;

  saveStore(state);
  return conv;
}

export function deleteConversationForAdmin(conversationId: string): boolean {
  const state = loadStore();
  const before = state.conversations.length;
  state.conversations = state.conversations.filter((c) => c.id !== conversationId);
  if (state.conversations.length === before) return false;
  saveStore(state);
  return true;
}

/**
 * Construit les instructions système avec les données RÉELLES et actuelles de DENJXZ12 BET.
 * Ne divulgue jamais de clés API ni d'informations internes techniques.
 */
function buildDenjxSystemInstruction(user: UserAccount): string {
  const vipConfig = getEffectiveVipConfig();
  const effectivePlans = computeEffectiveVipPlans(vipConfig);
  const partnerConfig = readPartnerConfig();
  const liveBuild = getLiveWebBuildInfo();
  const historySnap = getDailyHistorySnapshot();
  const userVip = evaluateVipAccess(user);

  const plansLines = effectivePlans.length
    ? effectivePlans
        .map((p) => {
          const priceStr = `${p.finalPriceFCFA.toLocaleString('fr-FR')} FCFA`;
          const promoStr =
            p.discountPercent > 0
              ? ` (remise -${p.discountPercent}%, prix initial ${p.basePriceFCFA.toLocaleString('fr-FR')} FCFA)`
              : '';
          return `- ${p.label} (${p.durationDays} jours) : ${priceStr}${promoStr}`;
        })
        .join('\n')
    : '- Aucune formule active actuellement (demander à l’administrateur via WhatsApp).';

  const subscriptionsStateLine = vipConfig.subscriptionsEnabled
    ? 'Les achats et renouvellements VIP sont actuellement OUVERTS.'
    : `Les achats VIP sont temporairement SUSPENDUS. Message officiel : ${vipConfig.suspensionMessage}`;

  const promoBlock =
    vipConfig.christmasPromo?.enabled && vipConfig.christmasPromo.title
      ? `Offre en cours : ${vipConfig.christmasPromo.title} — ${vipConfig.christmasPromo.description || ''}`
      : 'Aucune promotion spéciale active en ce moment.';

  const userVipLine =
    user.role === 'OWNER'
      ? 'Propriétaire unique (accès complet)'
      : userVip.isVipActive
      ? `VIP actif${userVip.expiresAt ? ` jusqu'au ${formatVipDate(userVip.expiresAt)}` : ''}`
      : userVip.isExpired
      ? `VIP expiré${userVip.expiresAt ? ` le ${formatVipDate(userVip.expiresAt)}` : ''}`
      : 'Compte membre gratuit (accès VIP non actif)';

  return [
    'Tu es l’assistant officiel du service client de DENJXZ12 BET, disponible 24h/24.',
    'Tu parles en français clair, poli, professionnel et concis, adapté à la lecture sur téléphone mobile (réponses structurées avec de courts paragraphes ou puces simples, sans jargon technique inutile).',
    'Si l’utilisateur t’écrit dans une autre langue (anglais, espagnol, etc.), réponds dans sa langue.',
    '',
    '=== RÈGLES STRICTES ===',
    '1. Utilise UNIQUEMENT les informations réelles de DENJXZ12 BET ci-dessous.',
    '2. Ne JAMAIS inventer de prix, de promotion, de validation de paiement, de code coupon, de résultat de match ou de garantie de gain.',
    '3. Si une question concerne un paiement effectué, une activation de compte ou une réclamation personnelle, invite l’utilisateur à utiliser le bouton « Contacter l’administrateur » ou WhatsApp officiel (+225 05 00 07 50 55).',
    '4. Ne révèle jamais de clés API, mots de passe, variables serveur, fournisseurs techniques internes ni détails d’infrastructure.',
    '5. Rappelle avec bienveillance que les pronostics sportifs sont des analyses statistiques et ne garantissent jamais un gain certain.',
    '6. Si l’utilisateur te demande un pronostic précis sur un match qui ne figure pas dans ces informations, indique-lui d’ouvrir l’onglet Accueil ou Analyse IA pour consulter les données en direct (ne jamais inventer de score ou de cote).',
    '',
    '=== PROFIL DU MEMBRE CONNECTÉ ===',
    `- Nom : ${user.name || 'Membre'}`,
    `- Statut du compte : ${user.status}`,
    `- Accès : ${userVipLine}`,
    '',
    '=== ÉTAT ACTUEL DES ABONNEMENTS VIP ===',
    subscriptionsStateLine,
    promoBlock,
    'Formules officielles disponibles :',
    plansLines,
    '',
    '=== PAIEMENTS, RENOUVELLEMENTS & SUPPORT ===',
    `- Contact officiel WhatsApp / Activation VIP : ${ADMIN_WHATSAPP_DISPLAY}`,
    `- Code promo partenaire officiel : ${partnerConfig.promoCode || 'DENJXZ12'} (dépôt min. ${partnerConfig.minDeposit || '1 $'})`,
    '- Pour activer ou renouveler un abonnement : choisir une formule dans l’onglet Abonnements VIP (ou Paramètres > Abonnements VIP), effectuer le règlement puis contacter l’administrateur avec son identifiant ou email pour activation.',
    '',
    '=== FONCTIONNEMENT DE DENJXZ12 BET ===',
    '- Inscription & Connexion : via email/mot de passe ou compte Google depuis l’écran d’accès. La session reste mémorisée de façon sécurisée.',
    '- Analyses & Pronostics sportifs : sélection intelligente de 20 matchs maximum par jour (grands clubs prioritaires), analyses complètes sur tous les marchés (1X2, Double chance, Over/Under, BTTS, Scores exacts, Mi-temps, Corners, Penalty), historique des confrontations directes (Head-to-Head) dans la fiche détaillée du match.',
    '- Modules disponibles : Football réel, FIFA Penalty, SEGA League, DENJXGAME (statistiques Aviator, Fortune Pomme, Crash), Coupons, Ligues, Favoris, Analyse IA.',
    `- Historique quotidien : tous les matchs analysés du jour sont enregistrés automatiquement et réinitialisés chaque jour à 00h00 (heure d’Abidjan UTC+0). Compteur actuel pour le ${historySnap.date} : ${historySnap.total} match(s).`,
    '- Notifications : alertes push activables dans Paramètres > Notifications (avant les matchs favoris, nouveautés, mises à jour).',
    `- Mises à jour de l’application : version actuelle installée sur le serveur = ${liveBuild.version}. Synchronisation automatique (PWA) entre Chrome Web, Android et iPhone sans désinstaller ni perdre le compte ou les données. Vérification manuelle dans Paramètres > Vérifier les mises à jour.`,
    '- Problèmes techniques courants : vérifier la connexion internet, actualiser depuis le bouton d’état de la source en haut de l’accueil, ou utiliser Paramètres > Vérifier les mises à jour / vider le cache en cas de blocage.',
    '- Avis des utilisateurs : chaque membre peut noter DENJXZ12 BET de 1 à 5 étoiles et modifier son avis depuis Paramètres > Avis des utilisateurs.',
  ].join('\n');
}

export interface SendAiSupportMessageResult {
  conversation: AiSupportConversation;
  aiMessage: AiSupportMessage;
  userMessage: AiSupportMessage;
}

export async function sendAiSupportMessage(
  user: UserAccount,
  conversationId: string,
  rawText: string
): Promise<SendAiSupportMessageResult> {
  const userText = sanitizeText(rawText, MAX_MESSAGE_LENGTH);
  if (!userText) {
    throw new Error('Veuillez saisir un message avant d’envoyer.');
  }

  const state = loadStore();
  let conv = state.conversations.find((c) => c.id === conversationId && c.userId === user.id);
  if (!conv) {
    throw new Error('Conversation introuvable.');
  }

  const now = new Date().toISOString();
  const userMessage: AiSupportMessage = {
    id: `msg_${crypto.randomUUID()}`,
    role: 'user',
    senderName: user.name || 'Membre',
    text: userText,
    createdAt: now,
  };

  const priorMessages = conv.messages.slice(-12);

  // Appel réel au backend IA sécurisé avant d'enregistrer définitivement la réponse
  const ai = getSharedGeminiClient();
  const systemInstruction = buildDenjxSystemInstruction(user);

  const historyLines = priorMessages.map((m) => {
    const label =
      m.role === 'user'
        ? 'Utilisateur'
        : m.role === 'admin'
        ? 'Administrateur DENJXZ12 BET'
        : 'Assistant IA';
    return `${label}: ${m.text}`;
  });

  const promptInput =
    historyLines.length > 0
      ? `Historique récent de la conversation :\n${historyLines.join('\n\n')}\n\nNouveau message de l'utilisateur :\n${userText}\n\nRéponds de façon utile, claire et concise.`
      : userText;

  let replyText = '';
  try {
    const interaction = await ai.interactions.create({
      model: AI_SUPPORT_MODEL,
      input: promptInput,
      system_instruction: systemInstruction,
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
    });
    replyText = String(interaction.output_text || '').trim();
  } catch (err) {
    const classified = classifyGeminiError(err);
    const wrapped: any = new Error(classified.userMessage);
    wrapped.statusCode = classified.statusCode;
    throw wrapped;
  }

  if (!replyText) {
    const err: any = new Error(
      "L'assistant IA n'a pas pu formuler de réponse pour le moment. Veuillez réessayer ou contacter l'administrateur."
    );
    err.statusCode = 502;
    throw err;
  }

  // Enregistrement atomique du message utilisateur + de la réponse IA
  const freshState = loadStore();
  conv = freshState.conversations.find((c) => c.id === conversationId && c.userId === user.id);
  if (!conv) {
    throw new Error('Conversation introuvable.');
  }

  const aiNow = new Date().toISOString();
  const aiMessage: AiSupportMessage = {
    id: `msg_${crypto.randomUUID()}`,
    role: 'assistant',
    senderName: 'Assistance IA DENJXZ12 BET',
    text: replyText,
    createdAt: aiNow,
  };

  if (conv.messages.length === 0 || conv.title === 'Nouvelle conversation') {
    conv.title = deriveTitleFromMessage(userText);
  }
  conv.messages.push(userMessage, aiMessage);
  if (conv.messages.length > MAX_MESSAGES_PER_CONVERSATION) {
    conv.messages = conv.messages.slice(-MAX_MESSAGES_PER_CONVERSATION);
  }
  conv.unreadByAdmin = true;
  conv.unreadByUser = false;
  conv.updatedAt = aiNow;

  saveStore(freshState);
  return { conversation: conv, userMessage, aiMessage };
}
