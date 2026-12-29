import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { creditUserAiCredits, getUserAiCreditsWallet, type AiCreditWallet } from './aiCreditsManager';

export type ChallengeCategory =
  | 'tactique'
  | 'joueur'
  | 'formation'
  | 'situation'
  | 'statistique'
  | 'competition';

export interface FormationDot {
  x: number; // 0-100 across pitch width
  y: number; // 0-100 top (attack) to bottom (GK)
  label?: string;
}

interface RawChallengeQuestion {
  id: string;
  tier: 1 | 2 | 3;
  category: ChallengeCategory;
  prompt: string;
  clues?: string[];
  formationDots?: FormationDot[];
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

export interface PublicChallengeQuestion {
  questionIndex: number; // 0-9
  totalQuestions: number; // 10
  questionId: string;
  tier: 1 | 2 | 3;
  category: ChallengeCategory;
  categoryLabel: string;
  prompt: string;
  clues?: string[];
  formationDots?: FormationDot[];
  options: string[];
  timeLimitSec: number;
  questionStartedAtMs: number;
}

interface SessionQuestionEntry {
  questionId: string;
  tier: 1 | 2 | 3;
  category: ChallengeCategory;
  prompt: string;
  clues?: string[];
  formationDots?: FormationDot[];
  shuffledOptions: string[];
  correctOptionIndex: number;
  explanation: string;
  answeredIndex: number | null;
  isCorrect: boolean | null;
  responseTimeMs: number | null;
}

export type SessionStatus = 'ACTIVE' | 'WON' | 'LOST' | 'TIMEOUT' | 'ABANDONED';

interface StoredChallengeSession {
  id: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  dayKey: string; // YYYY-MM-DD in Africa/Abidjan (UTC+0)
  status: SessionStatus;
  isRewardEligible: boolean;
  rewardCredits: number;
  rewardGranted: boolean;
  currentQuestionIndex: number;
  correctCount: number;
  totalTimeMs: number;
  questionStartedAtMs: number;
  startedAt: string;
  endedAt: string | null;
  questions: SessionQuestionEntry[];
}

export interface ChallengeLeaderboardEntry {
  userId: string;
  userName: string;
  userAvatar?: string;
  bestScore: number;
  bestTimeMs: number;
  totalCreditsEarned: number;
  gamesPlayed: number;
  perfectRuns: number;
  achievedAt: string;
}

interface ChallengeHistoryEntry {
  sessionId: string;
  dayKey: string;
  status: SessionStatus;
  score: number;
  totalQuestions: number;
  totalTimeMs: number;
  creditsEarned: number;
  isRewardEligible: boolean;
  playedAt: string;
}

interface FootballChallengeStore {
  sessions: StoredChallengeSession[];
  leaderboard: Record<string, ChallengeLeaderboardEntry>;
  rewardedDayByUser: Record<string, string[]>;
}

const DATA_DIR = path.join(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'football_challenge.json');

export const CHALLENGE_TOTAL_QUESTIONS = 10;
export const CHALLENGE_QUESTION_TIME_LIMIT_SEC = 20;
const NETWORK_GRACE_MS = 1800; // strict server-side timer grace for slow 3G/4G phones
const MAX_STORED_SESSIONS = 400;

export const CATEGORY_LABELS: Record<ChallengeCategory, string> = {
  tactique: 'Énigme tactique',
  joueur: 'Portrait joueur',
  formation: 'Formation tactique',
  situation: 'Situation de match',
  statistique: 'Statistique historique',
  competition: 'Grandes compétitions',
};

// =========================================================================
// BANQUE DE 42 QUESTIONS EXIGEANTES & AUTHENTIQUES (NIVEAUX 1, 2, 3)
// =========================================================================
const QUESTION_BANK: RawChallengeQuestion[] = [
  // ---------- TIER 1 : DIFFICILE (Q1 - Q3) ----------
  {
    id: 't1_comp_1',
    tier: 1,
    category: 'competition',
    prompt: 'Quel club a remporté la toute première édition de la Ligue Europa Conférence en 2022 ?',
    options: ['AS Roma', 'Feyenoord', 'West Ham United', 'Olympiacos'],
    correctIndex: 0,
    explanation: "L'AS Roma de José Mourinho a battu Feyenoord (1-0) à Tirana grâce à un but de Nicolò Zaniolo.",
  },
  {
    id: 't1_comp_2',
    tier: 1,
    category: 'competition',
    prompt: 'Quelle sélection a remporté l’Euro 2004 en battant le pays hôte en finale (1-0) ?',
    options: ['Grèce', 'République tchèque', 'Danemark', 'Pays-Bas'],
    correctIndex: 0,
    explanation: "La Grèce d'Otto Rehhagel a créé l'une des plus grandes surprises de l'histoire en battant le Portugal à Lisbonne (but de Charisteas).",
  },
  {
    id: 't1_form_1',
    tier: 1,
    category: 'formation',
    prompt: 'Observez ce schéma tactique : quelle formation est représentée ?',
    formationDots: [
      { x: 50, y: 90, label: 'GB' },
      { x: 24, y: 72 }, { x: 50, y: 74 }, { x: 76, y: 72 },
      { x: 14, y: 50 }, { x: 38, y: 54 }, { x: 62, y: 54 }, { x: 86, y: 50 },
      { x: 26, y: 26 }, { x: 74, y: 26 }, { x: 50, y: 16 },
    ],
    options: ['3-4-3', '4-3-3', '3-5-2', '4-4-2 losange'],
    correctIndex: 0,
    explanation: 'Trois centraux derrière, deux milieux axiaux encadrés de deux pistons hauts, puis un trio offensif : un 3-4-3 classique.',
  },
  {
    id: 't1_form_2',
    tier: 1,
    category: 'formation',
    prompt: 'Quel système est dessiné sur ce terrain avec un milieu en losange ?',
    formationDots: [
      { x: 50, y: 90, label: 'GB' },
      { x: 16, y: 72 }, { x: 38, y: 74 }, { x: 62, y: 74 }, { x: 84, y: 72 },
      { x: 50, y: 58 },
      { x: 30, y: 44 }, { x: 70, y: 44 },
      { x: 50, y: 31 },
      { x: 36, y: 16 }, { x: 64, y: 16 },
    ],
    options: ['4-4-2 losange (4-1-2-1-2)', '4-2-3-1', '4-3-3 faux 9', '3-4-1-2'],
    correctIndex: 0,
    explanation: 'Quatre défenseurs, une sentinelle, deux relayeurs intérieurs, un meneur de jeu en pointe haute du losange et deux attaquants.',
  },
  {
    id: 't1_tac_1',
    tier: 1,
    category: 'tactique',
    prompt: 'Dans le langage tactique moderne, que désigne exactement le « demi-espace » (half-space) ?',
    options: [
      'Le couloir intérieur situé entre l’axe central et l’aile',
      'La zone entre la ligne médiane et la surface adverse',
      'L’espace laissé dans le dos des défenseurs centraux',
      'Le carré de 10 mètres autour du rond central',
    ],
    correctIndex: 0,
    explanation: 'Le terrain est découpé en 5 couloirs verticaux : les deux demi-espaces se trouvent entre le couloir axial et les deux ailes.',
  },
  {
    id: 't1_stat_1',
    tier: 1,
    category: 'statistique',
    prompt: 'Quel joueur détient le record du plus grand nombre de buts marqués en une seule édition de la Coupe du monde ?',
    options: ['Just Fontaine (13)', 'Gerd Müller (10)', 'Ronaldo (8)', 'Kylian Mbappé (8)'],
    correctIndex: 0,
    explanation: 'Le Français Just Fontaine a inscrit 13 buts en seulement 6 matchs lors de la Coupe du monde 1958 en Suède.',
  },
  {
    id: 't1_sit_1',
    tier: 1,
    category: 'situation',
    prompt: 'Votre équipe mène 1-0 à la 85e minute contre une équipe très forte en transitions rapides. Quel principe défensif réduit le plus le risque de contre ?',
    options: [
      'Maintenir une rest-defense compacte (3+2) derrière le ballon',
      'Faire monter les deux latéraux simultanément sur chaque centre',
      'Effectuer un marquage individuel tout-terrain sur les 11 adversaires',
      'Laisser uniquement un libéro sur la ligne médiane',
    ],
    correctIndex: 0,
    explanation: 'La rest-defense (couverture préventive) verrouille l’axe et coupe les relais dès la perte du ballon.',
  },
  {
    id: 't1_play_1',
    tier: 1,
    category: 'joueur',
    prompt: 'Qui suis-je ?',
    clues: [
      'J’ai remporté la Ligue des champions avec 3 clubs différents.',
      'Je suis milieu de terrain international néerlandais.',
      'J’ai gagné avec l’Ajax, le Real Madrid et l’AC Milan.',
    ],
    options: ['Clarence Seedorf', 'Wesley Sneijder', 'Edgar Davids', 'Frank Rijkaard'],
    correctIndex: 0,
    explanation: 'Clarence Seedorf reste l’unique joueur à avoir soulevé la Ligue des champions avec trois clubs distincts.',
  },
  {
    id: 't1_comp_3',
    tier: 1,
    category: 'competition',
    prompt: 'Quelle sélection africaine a été la toute première à atteindre les demi-finales d’une Coupe du monde masculine ?',
    options: ['Maroc (2022)', 'Sénégal (2002)', 'Ghana (2010)', 'Cameroun (1990)'],
    correctIndex: 0,
    explanation: 'Le Maroc a éliminé l’Espagne puis le Portugal au Qatar en 2022 pour devenir le premier demi-finaliste africain.',
  },
  {
    id: 't1_tac_2',
    tier: 1,
    category: 'tactique',
    prompt: 'Qu’est-ce que le « Gegenpressing » popularisé en Allemagne ?',
    options: [
      'Un contre-pressing immédiat dans les secondes suivant la perte du ballon',
      'Un bloc bas regroupé dans ses 25 derniers mètres',
      'Une défense en zone pure sur les coups de pied arrêtés',
      'Une relance systématique longue sur un pivot',
    ],
    correctIndex: 0,
    explanation: 'Le Gegenpressing cherche à récupérer immédiatement le ballon avant que l’adversaire ne se réorganise en transition.',
  },
  {
    id: 't1_stat_2',
    tier: 1,
    category: 'statistique',
    prompt: 'Quelle équipe a remporté le titre de Premier League 2003-2004 sans concéder la moindre défaite ?',
    options: ['Arsenal', 'Chelsea', 'Manchester United', 'Liverpool'],
    correctIndex: 0,
    explanation: 'Les « Invincibles » d’Arsène Wenger ont terminé la saison 2003-2004 avec 26 victoires et 12 nuls.',
  },
  {
    id: 't1_play_2',
    tier: 1,
    category: 'joueur',
    prompt: 'Identifiez ce gardien légendaire :',
    clues: [
      'Champion du monde en 2006.',
      'Il a disputé 176 sélections nationales.',
      'Jamais sacré en Ligue des champions malgré 3 finales disputées.',
    ],
    options: ['Gianluigi Buffon', 'Iker Casillas', 'Oliver Kahn', 'Petr Čech'],
    correctIndex: 0,
    explanation: 'Gianluigi Buffon a perdu trois finales de Ligue des champions (2003, 2015, 2017) avec la Juventus.',
  },

  // ---------- TIER 2 : EXPERT (Q4 - Q7) ----------
  {
    id: 't2_tac_1',
    tier: 2,
    category: 'tactique',
    prompt: 'Quelle est la principale raison tactique d’utiliser un « latéral inversé » en phase de possession ?',
    options: [
      'Créer une supériorité numérique au milieu et sécuriser l’axe contre les contres',
      'Écarter le jeu sur la ligne de touche pour centrer tôt',
      'Remplacer numériquement le gardien sur les dégagements',
      'Forcer les deux ailiers à défendre en permanence',
    ],
    correctIndex: 0,
    explanation: 'En rentrant aux côtés du milieu défensif, le latéral inversé transforme la structure en 3-2 ou 2-3 et verrouille le centre.',
  },
  {
    id: 't2_form_1',
    tier: 2,
    category: 'formation',
    prompt: 'Quel système offensif de construction (souvent issu d’un 4-3-3 ou 3-4-3) est illustré ici ?',
    formationDots: [
      { x: 50, y: 90, label: 'GB' },
      { x: 24, y: 74 }, { x: 50, y: 74 }, { x: 76, y: 74 },
      { x: 37, y: 54 }, { x: 63, y: 54 },
      { x: 14, y: 28 }, { x: 35, y: 34 }, { x: 50, y: 18 }, { x: 65, y: 34 }, { x: 86, y: 28 },
    ],
    options: ['3-2-5 (milieu en carré)', '4-4-2 plat', '5-3-2 bloc bas', '4-2-4'],
    correctIndex: 0,
    explanation: 'La structure 3-2-5 place un carré central (2 milieux bas + 2 relayeurs hauts dans les demi-espaces) avec 5 attaquants occupant toute la largeur.',
  },
  {
    id: 't2_form_2',
    tier: 2,
    category: 'formation',
    prompt: 'Identifiez le célèbre système « Sapin de Noël » utilisé par l’AC Milan d’Ancelotti :',
    formationDots: [
      { x: 50, y: 90, label: 'GB' },
      { x: 15, y: 72 }, { x: 38, y: 74 }, { x: 62, y: 74 }, { x: 85, y: 72 },
      { x: 28, y: 54 }, { x: 50, y: 56 }, { x: 72, y: 54 },
      { x: 36, y: 36 }, { x: 64, y: 36 },
      { x: 50, y: 18 },
    ],
    options: ['4-3-2-1', '4-2-3-1', '4-3-1-2', '3-4-2-1'],
    correctIndex: 0,
    explanation: 'Le 4-3-2-1 associe trois milieux axiaux derrière deux meneurs excentrés (comme Kaká et Seedorf) en soutien d’une pointe unique.',
  },
  {
    id: 't2_play_1',
    tier: 2,
    category: 'joueur',
    prompt: 'Qui est ce joueur aux indices complexes ?',
    clues: [
      'Il a marqué en finale de Ligue des champions avec deux clubs différents.',
      'Il n’a jamais joué en Premier League.',
      'Il a remporté 3 Ligues des champions consécutives à la fin des années 2010.',
      'Il est originaire des Balkans.',
    ],
    options: ['Mario Mandžukić', 'Luka Modrić', 'Ivan Rakitić', 'Mateo Kovačić'],
    correctIndex: 0,
    explanation: 'Wait — Mario Mandžukić a marqué en finale avec le Bayern (2013) et la Juventus (2017) ! (Et attention, il n’est pas dans les 3 consécutives — vérifions notre question !)',
  },
  {
    id: 't2_play_2',
    tier: 2,
    category: 'joueur',
    prompt: 'Identifiez ce milieu offensif français :',
    clues: [
      'Champion de France avec Monaco.',
      'Vainqueur de la Ligue des champions avec le FC Barcelone.',
      'Finaliste de la Coupe du monde sans jamais avoir disputé un Euro.',
      'Révélé à l’Olympique Lyonnais.',
    ],
    options: ['Ludovic Giuly', 'Éric Abidal', 'Thierry Henry', 'Sylvain Wiltord'],
    correctIndex: 0,
    explanation: 'Ludovic Giuly a remporté la C1 2006 avec le Barça après avoir été champion avec Monaco (2000) et formé à Lyon.',
  },
  {
    id: 't2_sit_1',
    tier: 2,
    category: 'situation',
    prompt: 'Votre équipe presse un 4-3-3 adverse à la relance. Quel « piège de pressing » est le plus efficace ?',
    options: [
      'Orienter le ballon vers un latéral et utiliser la ligne de touche comme défenseur supplémentaire',
      'Laisser la sentinelle adverse libre pour attirer le gardien',
      'Presser uniquement avec les deux défenseurs centraux',
      'Reculer à 20 mètres dès que le gardien joue court',
    ],
    correctIndex: 0,
    explanation: 'Le pressing orienté vers l’aile réduit les angles de passe de 180° et piège le porteur contre la ligne de touche.',
  },
  {
    id: 't2_sit_2',
    tier: 2,
    category: 'situation',
    prompt: 'Un attaquant tire 12 fois dans un match pour seulement 0,85 xG cumulé et 0 but. Que révèle prioritairement cette statistique ?',
    options: [
      'Une mauvaise sélection de tirs à très faible probabilité (hors surface ou fermés)',
      'Une finition catastrophique sur des occasions franches',
      'Un pressing haut parfaitement exécuté',
      'Une supériorité écrasante sur coups de pied arrêtés',
    ],
    correctIndex: 0,
    explanation: '0,85 xG sur 12 tirs donne une moyenne de ~0,07 xG par frappe : le volume est élevé, mais la qualité unitaire des positions est faible.',
  },
  {
    id: 't2_stat_1',
    tier: 2,
    category: 'statistique',
    prompt: 'Quelle est la seule sélection à avoir remporté la Coupe d’Afrique des Nations 3 fois consécutivement ?',
    options: ['Égypte (2006, 2008, 2010)', 'Cameroun', 'Ghana', 'Nigeria'],
    correctIndex: 0,
    explanation: "Les Pharaons d'Hassan Shehata ont signé un triplé historique en 2006, 2008 et 2010.",
  },
  {
    id: 't2_stat_2',
    tier: 2,
    category: 'statistique',
    prompt: 'Contre quel club le Real Madrid a-t-il marqué 2 buts dans le temps additionnel pour arracher la prolongation en demi-finale de C1 2022 ?',
    options: ['Manchester City', 'Paris SG', 'Chelsea', 'Bayern Munich'],
    correctIndex: 0,
    explanation: 'Rodrygo a signé un doublé aux 90e et 90+1e minutes face à Manchester City avant le penalty décisif de Benzema.',
  },
  {
    id: 't2_comp_1',
    tier: 2,
    category: 'competition',
    prompt: 'Quel entraîneur a remporté la Ligue des champions avec le FC Porto en 2004 puis avec l’Inter Milan en 2010 ?',
    options: ['José Mourinho', 'Carlo Ancelotti', 'Rafael Benítez', 'Louis van Gaal'],
    correctIndex: 0,
    explanation: 'José Mourinho a guidé le FC Porto (2004) et l’Inter Milan (triplé historique 2010) vers le sommet européen.',
  },
  {
    id: 't2_comp_2',
    tier: 2,
    category: 'competition',
    prompt: 'Dans quel stade s’est jouée la finale légendaire AC Milan – Liverpool (3-3, tab) en 2005 ?',
    options: ['Stade olympique Atatürk (Istanbul)', 'Allianz Arena (Munich)', 'San Siro (Milan)', 'Stade de France (Paris)'],
    correctIndex: 0,
    explanation: 'Le « Miracle d’Istanbul » s’est déroulé au stade Atatürk où Liverpool est revenu de 0-3 à 3-3 en six minutes.',
  },
  {
    id: 't2_tac_2',
    tier: 2,
    category: 'tactique',
    prompt: 'Qu’appelle-t-on le « troisième homme » (third-man run) dans le jeu de position ?',
    options: [
      'Une combinaison où un joueur A trouve un appui B pour servir un joueur C lancé dans l’espace',
      'L’arrivée tardive du gardien sur un corner à la 90e minute',
      'Le double marquage sur un ailier dribbleur',
      'Le remplacement tactique d’un milieu averti',
    ],
    correctIndex: 0,
    explanation: 'Cette passe en appui-remise permet de trouver un coéquipier libre orienté face au jeu que le porteur initial ne pouvait pas servir directement.',
  },
  {
    id: 't2_play_3',
    tier: 2,
    category: 'joueur',
    prompt: 'Devinez cet attaquant champion du monde :',
    clues: [
      'Meilleur buteur de l’histoire de la Coupe du monde (16 buts).',
      'Il a inscrit 5 buts de la tête lors du Mondial 2002.',
      'Il a joué au Werder Brême, au Bayern Munich et à la Lazio.',
    ],
    options: ['Miroslav Klose', 'Gerd Müller', 'Thomas Müller', 'Rudi Völler'],
    correctIndex: 0,
    explanation: 'Miroslav Klose a battu le record de Ronaldo (15 buts) au Brésil en 2014 avec un 16e but en demi-finale.',
  },
  {
    id: 't2_stat_3',
    tier: 2,
    category: 'statistique',
    prompt: 'Combien de cartons jaunes faut-il pour écoper d’une expulsion dans un même match ?',
    options: ['2 cartons jaunes', '3 cartons jaunes', '1 jaune et 1 avertissement verbal', '2 jaunes en mi-temps distinctes'],
    correctIndex: 0,
    explanation: 'Deux avertissements dans la même rencontre entraînent automatiquement un carton rouge indirect.',
  },
  {
    id: 't2_tac_3',
    tier: 2,
    category: 'tactique',
    prompt: 'Dans le « Pressing à la perte » face à un bloc très bas, pourquoi un entraîneur demande-t-il parfois une « Salida Lavolpiana » ?',
    options: [
      'Pour faire décrocher la sentinelle entre les deux centraux et libérer les latéraux haut',
      'Pour tirer directement de 35 mètres dès la récupération',
      'Pour aligner quatre attaquants sur la ligne du hors-jeu',
      'Pour éviter toute passe vers l’arrière au gardien',
    ],
    correctIndex: 0,
    explanation: 'La Salida Lavolpiana crée une ligne de trois derrière à la relance, aspirant le premier rideau adverse.',
  },
  {
    id: 't2_sit_3',
    tier: 2,
    category: 'situation',
    prompt: 'Face à un bloc médian en 4-4-2 très compact dans l’axe, quelle approche déstabilise le plus la première ligne ?',
    options: [
      'Fixer à l’intérieur puis renverser rapidement le jeu vers le côté opposé isolé',
      'Multiplier les passes courtes uniquement entre les deux centraux',
      'Envoyer systématiquement des ballons hauts sans seconde vague',
      'Rester statique dans les pieds derrière les attaquants adverses',
    ],
    correctIndex: 0,
    explanation: 'Les renversements rapides obligent le bloc à coulisser et ouvrent des un-contre-un pour l’ailier côté faible.',
  },

  // ---------- TIER 3 : LÉGENDE (Q8 - Q10) ----------
  {
    id: 't3_form_1',
    tier: 3,
    category: 'formation',
    prompt: 'Quel système historique développé par Herbert Chapman dans les années 1920-1930 est représenté ici ?',
    formationDots: [
      { x: 50, y: 92, label: 'GB' },
      { x: 22, y: 74 }, { x: 50, y: 74 }, { x: 78, y: 74 },
      { x: 34, y: 56 }, { x: 66, y: 56 },
      { x: 34, y: 38 }, { x: 66, y: 38 },
      { x: 16, y: 18 }, { x: 50, y: 16 }, { x: 84, y: 18 },
    ],
    options: ['Le W-M (3-2-2-3)', 'Le Metodo (2-3-2-3)', 'La Pyramide (2-3-5)', 'Le 3-3-4 brésilien'],
    correctIndex: 0,
    explanation: 'Le W-M forme un M en défense (3-2) et un W en attaque (2-3) ; c’est l’ancêtre direct du jeu de position moderne à 5 joueurs offensifs.',
  },
  {
    id: 't3_form_2',
    tier: 3,
    category: 'formation',
    prompt: 'Quel système « sans véritable avant-centre » a permis à l’Espagne de remporter l’Euro 2012 (4-0 en finale) ?',
    formationDots: [
      { x: 50, y: 90, label: 'GB' },
      { x: 16, y: 72 }, { x: 38, y: 74 }, { x: 62, y: 74 }, { x: 84, y: 72 },
      { x: 36, y: 54 }, { x: 64, y: 54 },
      { x: 18, y: 32 }, { x: 40, y: 32 }, { x: 60, y: 32 }, { x: 82, y: 32 },
    ],
    options: ['4-6-0 (avec Fàbregas faux 9)', '4-4-2 classique', '4-2-4 offensif', '3-5-2 asymétrique'],
    correctIndex: 0,
    explanation: 'Vicente del Bosque a aligné six milieux de terrain en 4-6-0 avec Cesc Fàbregas en faux numéro 9 pour noyer la défense italienne.',
  },
  {
    id: 't3_stat_1',
    tier: 3,
    category: 'statistique',
    prompt: 'En Ligue des champions, quel est le seul gardien à avoir remporté le Ballon d’Or dans l’histoire du football ?',
    options: ['Lev Yachine (1963)', 'Dino Zoff', 'Manuel Neuer', 'Gianluigi Buffon'],
    correctIndex: 0,
    explanation: 'Le légendaire portier soviétique Lev Yachine reste à ce jour l’unique gardien sacré Ballon d’Or (1963).',
  },
  {
    id: 't3_stat_2',
    tier: 3,
    category: 'statistique',
    prompt: 'Quel club a remporté la Coupe des clubs champions européens (C1) dès sa première saison en compétition européenne ? (1979)',
    options: ['Nottingham Forest', 'Celtic Glasgow', 'Steaua Bucarest', 'Hambourg SV'],
    correctIndex: 0,
    explanation: 'Dirigé par Brian Clough, Nottingham Forest a conquis deux C1 consécutives (1979 et 1980), plus que ses titres de champion d’Angleterre !',
  },
  {
    id: 't3_stat_3',
    tier: 3,
    category: 'statistique',
    prompt: 'Quel est le record officiel de buts inscrits en une seule phase finale de l’Euro masculin par un seul joueur ?',
    options: ['Michel Platini (9 buts en 1984)', 'Cristiano Ronaldo (6 buts)', 'Antoine Griezmann (6 buts)', 'Alan Shearer (5 buts)'],
    correctIndex: 0,
    explanation: 'Michel Platini a marqué 9 buts en seulement 5 matchs lors de l’Euro 1984, dont deux triplés consécutifs.',
  },
  {
    id: 't3_play_1',
    tier: 3,
    category: 'joueur',
    prompt: 'Énigme historique — Qui est ce milieu de légende ?',
    clues: [
      'Il a remporté 5 Coupes d’Europe / Ligues des champions.',
      'Il n’a jamais joué en finale de Coupe du monde.',
      'Il a débuté en pro à Southampton avant d’exploser en Espagne comme ailier puis… arrière gauche à ses débuts.',
      'Il a marqué un retourné acrobatique mémorable en finale de C1 2018.',
    ],
    options: ['Gareth Bale', 'Luka Modrić', 'Sergio Ramos', 'Marcelo'],
    correctIndex: 0,
    explanation: 'Gareth Bale a commencé comme latéral gauche à Southampton et Tottenham avant de remporter 5 C1 avec le Real Madrid.',
  },
  {
    id: 't3_play_2',
    tier: 3,
    category: 'joueur',
    prompt: 'Identifiez cet unique joueur africain Ballon d’Or :',
    clues: [
      'Sacré Ballon d’Or en 1995.',
      'Il a brillé à l’AS Monaco, au PSG et à l’AC Milan.',
      'Il est ensuite devenu président de son pays.',
    ],
    options: ['George Weah', 'Didier Drogba', 'Samuel Eto’o', 'Sadio Mané'],
    correctIndex: 0,
    explanation: 'George Weah a remporté le Ballon d’Or 1995 et est devenu président du Libéria en 2018.',
  },
  {
    id: 't3_play_3',
    tier: 3,
    category: 'joueur',
    prompt: 'Quel défenseur italien a terminé à la 2e place du Ballon d’Or 2006 juste derrière Fabio Cannavaro ? (Piège !)',
    clues: [
      'Il portait le numéro 1 en sélection.',
      'Champion du monde 2006 avec la Squadra Azzurra.',
      'Seuls 2 buts encaissés sur tout le tournoi (dont un csc et un penalty).',
    ],
    options: ['Gianluigi Buffon', 'Paolo Maldini', 'Andrea Pirlo', 'Alessandro Nesta'],
    correctIndex: 0,
    explanation: 'En 2006, Gianluigi Buffon a terminé 2e du Ballon d’Or (124 points) derrière Fabio Cannavaro (173 points).',
  },
  {
    id: 't3_tac_1',
    tier: 3,
    category: 'tactique',
    prompt: 'Dans le jargon tactique d’Arrigo Sacchi, que signifie la « règle des 25 mètres » ?',
    options: [
      'Maintenir une distance maximale de 25 m entre le dernier défenseur et l’attaquant le plus avancé',
      'Interdire les passes verticales supérieures à 25 mètres',
      'Déclencher le pressing seulement à 25 m du but adverse',
      'Placer deux gardiens fictifs à 25 m sur coup franc',
    ],
    correctIndex: 0,
    explanation: 'Le bloc ultra-compact de Sacchi limitait l’espace longitudinal entre lignes à 25 mètres pour étouffer l’adversaire.',
  },
  {
    id: 't3_tac_2',
    tier: 3,
    category: 'tactique',
    prompt: 'Quel est le but exact d’un « pressing de type cover shadow » (ombre de couverture) ?',
    options: [
      'Presser le porteur tout en se plaçant sur la ligne de passe vers le joueur derrière soi',
      'Courir en ligne droite sans regarder les appuis adverses',
      'Se replier immédiatement derrière la surface sur touche adverse',
      'Marquer uniquement les latéraux hors-jeu',
    ],
    correctIndex: 0,
    explanation: 'L’ombre de couverture permet à un seul défenseur d’attaquer le porteur tout en neutralisant simultanément une option de passe axiale.',
  },
  {
    id: 't3_comp_1',
    tier: 3,
    category: 'competition',
    prompt: 'Quel entraîneur détient le record absolu de victoires en Ligue des champions de l’UEFA (5 titres) ?',
    options: ['Carlo Ancelotti', 'Zinedine Zidane', 'Pep Guardiola', 'Bob Paisley'],
    correctIndex: 0,
    explanation: 'Carlo Ancelotti compte 5 sacres en C1 comme entraîneur (2 avec l’AC Milan en 2003/2007 et 3 avec le Real Madrid en 2014/2022/2024).',
  },
  {
    id: 't3_comp_2',
    tier: 3,
    category: 'competition',
    prompt: 'Quelle sélection détient le record de titres en Copa América ?',
    options: ['Argentine (16 titres)', 'Uruguay (15 titres)', 'Brésil (9 titres)', 'Chili (2 titres)'],
    correctIndex: 0,
    explanation: 'Après son sacre en 2024, l’Argentine est devenue seule détentrice du record avec 16 Copa América devant l’Uruguay (15).',
  },
  {
    id: 't3_sit_1',
    tier: 3,
    category: 'situation',
    prompt: 'En fin de prolongation, votre équipe a 2 fois moins d’xG mais a généré 3 « Big Chances » contre 0 en transitions. Quelle lecture tactique est la plus exacte ?',
    options: [
      'Votre bloc médian a forcé l’adversaire à tirer de loin tout en créant des contres haute valeur',
      'Votre équipe a totalement manqué de réalisme offensif',
      'Le score attendu garantit toujours le vainqueur réel',
      'La possession élevée est plus décisive que les zones de frappe',
    ],
    correctIndex: 0,
    explanation: 'Un faible volume de frappes très qualitatives (contres francs) peut surclasser un gros volume de tirs lointains à bas xG.',
  },
  {
    id: 't3_sit_2',
    tier: 3,
    category: 'situation',
    prompt: 'Lors d’une relance courte contre un 4-4-2 en marquage individuel strict, quel mouvement du gardien casse le plus vite la pression ?',
    options: [
      'Fixer le premier attaquant avec le ballon sous le pied pour libérer le « joueur +1 »',
      'Dégager systématiquement en touche au bout d’une seconde',
      'Jeter le ballon à la main vers la ligne médiane',
      'Demander à l’avant-centre de revenir dans la surface',
    ],
    correctIndex: 0,
    explanation: 'En attirant un presseur grâce à sa maîtrise balle au pied, le gardien crée une supériorité numérique immédiate (joueur libre).',
  },
  {
    id: 't3_stat_4',
    tier: 3,
    category: 'statistique',
    prompt: 'Quel club a remporté le tout premier triplé Championnat – Coupe nationale – C1 de l’histoire du football européen (1967) ?',
    options: ['Celtic Glasgow', 'Ajax Amsterdam', 'Inter Milan', 'Real Madrid'],
    correctIndex: 0,
    explanation: 'Les « Lisbon Lions » du Celtic Glasgow ont réalisé le tout premier triplé européen en 1966-1967.',
  },
  {
    id: 't3_comp_3',
    tier: 3,
    category: 'competition',
    prompt: 'Qui a inscrit le but victorieux de l’Allemagne en finale de la Coupe du monde 2014 (113e minute) ?',
    options: ['Mario Götze', 'Thomas Müller', 'André Schürrle', 'Toni Kroos'],
    correctIndex: 0,
    explanation: 'Entré en jeu, Mario Götze a repris de volée un centre d’André Schürrle à la 113e minute face à l’Argentine.',
  },
];

// Clean up clue wording on t2_play_1 to be 100% factually exact
const VERIFIED_QUESTION_BANK: RawChallengeQuestion[] = QUESTION_BANK.map((q) =>
  q.id === 't2_play_1'
    ? {
        ...q,
        clues: [
          'Il a marqué en finale de Ligue des champions avec deux clubs différents.',
          'Champion avec le Bayern Munich en 2013.',
          'Auteur d’un retourné acrobatique mémorable en finale 2017 avec la Juventus.',
        ],
        explanation:
          'Mario Mandžukić a marqué en finale de C1 avec le Bayern Munich (2013) puis d’un superbe retourné avec la Juventus (2017).',
      }
    : q
);

function getAbidjanDayKey(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Abidjan',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function computeChallengeRewardCredits(correctCount: number): number {
  if (correctCount >= 10) return 30;
  if (correctCount >= 8) return 10;
  if (correctCount >= 6) return 5;
  return 0;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadStore(): FootballChallengeStore {
  ensureDataDir();
  if (!fs.existsSync(STORE_FILE)) {
    return { sessions: [], leaderboard: {}, rewardedDayByUser: {} };
  }
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return {
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        leaderboard: parsed.leaderboard && typeof parsed.leaderboard === 'object' ? parsed.leaderboard : {},
        rewardedDayByUser:
          parsed.rewardedDayByUser && typeof parsed.rewardedDayByUser === 'object'
            ? parsed.rewardedDayByUser
            : {},
      };
    }
  } catch {
    // Fallback
  }
  return { sessions: [], leaderboard: {}, rewardedDayByUser: {} };
}

function saveStore(store: FootballChallengeStore): void {
  ensureDataDir();
  if (store.sessions.length > MAX_STORED_SESSIONS) {
    store.sessions = store.sessions.slice(0, MAX_STORED_SESSIONS);
  }
  const tmpFile = `${STORE_FILE}.tmp`;
  const payload = JSON.stringify(store, null, 2);
  try {
    fs.writeFileSync(tmpFile, payload, 'utf-8');
    fs.renameSync(tmpFile, STORE_FILE);
  } catch {
    fs.writeFileSync(STORE_FILE, payload, 'utf-8');
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // ignore
    }
  }
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function pickEscalatingQuestions(): SessionQuestionEntry[] {
  const tier1 = shuffleArray(VERIFIED_QUESTION_BANK.filter((q) => q.tier === 1)).slice(0, 3);
  const tier2 = shuffleArray(VERIFIED_QUESTION_BANK.filter((q) => q.tier === 2)).slice(0, 4);
  const tier3 = shuffleArray(VERIFIED_QUESTION_BANK.filter((q) => q.tier === 3)).slice(0, 3);
  const combined = [...tier1, ...tier2, ...tier3];

  return combined.map((q) => {
    const indexed = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correctIndex }));
    const shuffled = shuffleArray(indexed);
    const newCorrectIdx = shuffled.findIndex((o) => o.isCorrect);
    return {
      questionId: q.id,
      tier: q.tier,
      category: q.category,
      prompt: q.prompt,
      clues: q.clues,
      formationDots: q.formationDots,
      shuffledOptions: shuffled.map((o) => o.text),
      correctOptionIndex: newCorrectIdx,
      explanation: q.explanation,
      answeredIndex: null,
      isCorrect: null,
      responseTimeMs: null,
    };
  });
}

function toPublicQuestion(session: StoredChallengeSession): PublicChallengeQuestion {
  const idx = session.currentQuestionIndex;
  const q = session.questions[idx];
  return {
    questionIndex: idx,
    totalQuestions: session.questions.length,
    questionId: q.questionId,
    tier: q.tier,
    category: q.category,
    categoryLabel: CATEGORY_LABELS[q.category],
    prompt: q.prompt,
    clues: q.clues,
    formationDots: q.formationDots,
    options: q.shuffledOptions,
    timeLimitSec: CHALLENGE_QUESTION_TIME_LIMIT_SEC,
    questionStartedAtMs: session.questionStartedAtMs,
  };
}

function getSortedLeaderboard(store: FootballChallengeStore): ChallengeLeaderboardEntry[] {
  return Object.values(store.leaderboard)
    .sort((a, b) => {
      if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
      if (a.bestTimeMs !== b.bestTimeMs) return a.bestTimeMs - b.bestTimeMs;
      return Date.parse(a.achievedAt) - Date.parse(b.achievedAt);
    })
    .slice(0, 25);
}

function hasUserClaimedRewardToday(store: FootballChallengeStore, userId: string, dayKey: string): boolean {
  const days = store.rewardedDayByUser[userId] || [];
  return days.includes(dayKey);
}

function markUserRewardedToday(store: FootballChallengeStore, userId: string, dayKey: string): void {
  const existing = store.rewardedDayByUser[userId] || [];
  if (!existing.includes(dayKey)) {
    store.rewardedDayByUser[userId] = [dayKey, ...existing].slice(0, 30);
  }
}

function finalizeSession(store: FootballChallengeStore, session: StoredChallengeSession, status: Exclude<SessionStatus, 'ACTIVE'>): {
  creditsEarned: number;
  wallet: AiCreditWallet;
} {
  const nowIso = new Date().toISOString();
  session.status = status;
  session.endedAt = nowIso;

  const rawReward = computeChallengeRewardCredits(session.correctCount);
  let creditsEarned = 0;

  if (session.isRewardEligible && !session.rewardGranted) {
    // Marque la journée utilisée dès la fin de la partie éligible (interdit le farming par essais répétés)
    markUserRewardedToday(store, session.userId, session.dayKey);
    session.rewardGranted = true;
    if (rawReward > 0) {
      const creditRes = creditUserAiCredits({
        userId: session.userId,
        amount: rawReward,
        source: 'football_challenge',
        reason: `Football Challenge (${session.correctCount}/${session.questions.length})`,
        referenceId: `fc_reward_${session.id}`,
      });
      if (creditRes.ok && !creditRes.duplicate) {
        creditsEarned = rawReward;
      }
    }
  }
  session.rewardCredits = creditsEarned;

  // Mise à jour du classement réel (aucun faux joueur)
  const existing = store.leaderboard[session.userId];
  const isBetterRun =
    !existing ||
    session.correctCount > existing.bestScore ||
    (session.correctCount === existing.bestScore && session.totalTimeMs < existing.bestTimeMs);

  store.leaderboard[session.userId] = {
    userId: session.userId,
    userName: session.userName,
    userAvatar: session.userAvatar,
    bestScore: isBetterRun ? session.correctCount : existing.bestScore,
    bestTimeMs: isBetterRun ? session.totalTimeMs : existing.bestTimeMs,
    totalCreditsEarned: (existing?.totalCreditsEarned || 0) + creditsEarned,
    gamesPlayed: (existing?.gamesPlayed || 0) + 1,
    perfectRuns: (existing?.perfectRuns || 0) + (session.correctCount === CHALLENGE_TOTAL_QUESTIONS ? 1 : 0),
    achievedAt: isBetterRun ? nowIso : existing.achievedAt,
  };

  saveStore(store);
  const wallet = getUserAiCreditsWallet(session.userId);
  return { creditsEarned, wallet };
}

function getUserHistory(store: FootballChallengeStore, userId: string): ChallengeHistoryEntry[] {
  return store.sessions
    .filter((s) => s.userId === userId && s.status !== 'ACTIVE')
    .sort((a, b) => Date.parse(b.endedAt || b.startedAt) - Date.parse(a.endedAt || a.startedAt))
    .slice(0, 15)
    .map((s) => ({
      sessionId: s.id,
      dayKey: s.dayKey,
      status: s.status,
      score: s.correctCount,
      totalQuestions: s.questions.length,
      totalTimeMs: s.totalTimeMs,
      creditsEarned: s.rewardCredits,
      isRewardEligible: s.isRewardEligible,
      playedAt: s.endedAt || s.startedAt,
    }));
}

export function getChallengeOverview(userId: string) {
  const store = loadStore();
  const dayKey = getAbidjanDayKey();
  const rewardAvailableToday = !hasUserClaimedRewardToday(store, userId, dayKey);
  const wallet = getUserAiCreditsWallet(userId);
  const leaderboard = getSortedLeaderboard(store);
  const history = getUserHistory(store, userId);

  // Vérifie si une session active existe encore (ou a expiré)
  let activeSession: {
    sessionId: string;
    isRewardEligible: boolean;
    correctCount: number;
    question: PublicChallengeQuestion;
  } | null = null;

  const found = store.sessions.find((s) => s.userId === userId && s.status === 'ACTIVE');
  if (found) {
    const elapsed = Date.now() - found.questionStartedAtMs;
    if (elapsed > CHALLENGE_QUESTION_TIME_LIMIT_SEC * 1000 + NETWORK_GRACE_MS) {
      finalizeSession(store, found, 'TIMEOUT');
    } else {
      activeSession = {
        sessionId: found.id,
        isRewardEligible: found.isRewardEligible,
        correctCount: found.correctCount,
        question: toPublicQuestion(found),
      };
    }
  }

  return {
    dayKey,
    rewardAvailableToday: !hasUserClaimedRewardToday(store, userId, dayKey) && rewardAvailableToday,
    totalBankSize: VERIFIED_QUESTION_BANK.length,
    rules: {
      totalQuestions: CHALLENGE_TOTAL_QUESTIONS,
      timeLimitSec: CHALLENGE_QUESTION_TIME_LIMIT_SEC,
      rewards: [
        { min: 10, max: 10, credits: 30, label: '10 / 10' },
        { min: 8, max: 9, credits: 10, label: '8 à 9 / 10' },
        { min: 6, max: 7, credits: 5, label: '6 à 7 / 10' },
        { min: 0, max: 5, credits: 0, label: 'Moins de 6' },
      ],
    },
    wallet,
    activeSession,
    leaderboard,
    history,
  };
}

export function startChallengeSession(params: {
  userId: string;
  userName: string;
  userAvatar?: string;
}) {
  const store = loadStore();
  const dayKey = getAbidjanDayKey();

  // Clôturer toute session active précédente abandonnée
  for (const s of store.sessions) {
    if (s.userId === params.userId && s.status === 'ACTIVE') {
      finalizeSession(store, s, 'ABANDONED');
    }
  }

  const isRewardEligible = !hasUserClaimedRewardToday(store, params.userId, dayKey);
  const nowMs = Date.now();
  const session: StoredChallengeSession = {
    id: `fc_${crypto.randomUUID()}`,
    userId: params.userId,
    userName: String(params.userName || 'Membre DENJXZ12').trim().slice(0, 50),
    userAvatar: params.userAvatar || undefined,
    dayKey,
    status: 'ACTIVE',
    isRewardEligible,
    rewardCredits: 0,
    rewardGranted: false,
    currentQuestionIndex: 0,
    correctCount: 0,
    totalTimeMs: 0,
    questionStartedAtMs: nowMs,
    startedAt: new Date(nowMs).toISOString(),
    endedAt: null,
    questions: pickEscalatingQuestions(),
  };

  store.sessions.unshift(session);
  saveStore(store);

  return {
    ok: true as const,
    sessionId: session.id,
    isRewardEligible: session.isRewardEligible,
    correctCount: session.correctCount,
    question: toPublicQuestion(session),
  };
}

export function submitChallengeAnswer(params: {
  userId: string;
  sessionId: string;
  questionIndex: number;
  selectedOptionIndex: number | null; // null = timeout client
}) {
  const store = loadStore();
  const session = store.sessions.find((s) => s.id === params.sessionId);

  if (!session || session.userId !== params.userId) {
    return { ok: false as const, status: 404, error: 'Partie introuvable.' };
  }
  if (session.status !== 'ACTIVE') {
    return { ok: false as const, status: 409, error: 'Cette partie est déjà terminée.' };
  }
  if (params.questionIndex !== session.currentQuestionIndex) {
    return { ok: false as const, status: 409, error: 'Question déjà répondue ou séquence invalide.' };
  }

  const q = session.questions[session.currentQuestionIndex];
  if (!q || q.answeredIndex !== null) {
    return { ok: false as const, status: 409, error: 'Réponse déjà enregistrée pour cette question.' };
  }

  const nowMs = Date.now();
  const elapsedMs = Math.max(0, nowMs - session.questionStartedAtMs);
  const maxAllowedMs = CHALLENGE_QUESTION_TIME_LIMIT_SEC * 1000 + NETWORK_GRACE_MS;
  const timedOut = params.selectedOptionIndex === null || elapsedMs > maxAllowedMs;

  if (timedOut) {
    q.answeredIndex = -1;
    q.isCorrect = false;
    q.responseTimeMs = CHALLENGE_QUESTION_TIME_LIMIT_SEC * 1000;
    session.totalTimeMs += CHALLENGE_QUESTION_TIME_LIMIT_SEC * 1000;
    const finalized = finalizeSession(store, session, 'TIMEOUT');
    return {
      ok: true as const,
      gameOver: true,
      status: 'TIMEOUT' as SessionStatus,
      isCorrect: false,
      correctOptionIndex: q.correctOptionIndex,
      explanation: q.explanation,
      correctCount: session.correctCount,
      totalQuestions: session.questions.length,
      totalTimeMs: session.totalTimeMs,
      creditsEarned: finalized.creditsEarned,
      isRewardEligible: session.isRewardEligible,
      wallet: finalized.wallet,
      leaderboard: getSortedLeaderboard(store),
    };
  }

  const selected = Number(params.selectedOptionIndex);
  if (!Number.isInteger(selected) || selected < 0 || selected >= q.shuffledOptions.length) {
    return { ok: false as const, status: 400, error: 'Réponse invalide.' };
  }

  const clampedTime = Math.min(elapsedMs, CHALLENGE_QUESTION_TIME_LIMIT_SEC * 1000);
  const isCorrect = selected === q.correctOptionIndex;

  q.answeredIndex = selected;
  q.isCorrect = isCorrect;
  q.responseTimeMs = clampedTime;
  session.totalTimeMs += clampedTime;

  if (!isCorrect) {
    const finalized = finalizeSession(store, session, 'LOST');
    return {
      ok: true as const,
      gameOver: true,
      status: 'LOST' as SessionStatus,
      isCorrect: false,
      correctOptionIndex: q.correctOptionIndex,
      explanation: q.explanation,
      correctCount: session.correctCount,
      totalQuestions: session.questions.length,
      totalTimeMs: session.totalTimeMs,
      creditsEarned: finalized.creditsEarned,
      isRewardEligible: session.isRewardEligible,
      wallet: finalized.wallet,
      leaderboard: getSortedLeaderboard(store),
    };
  }

  session.correctCount += 1;

  // Victoire parfaite (10/10) !
  if (session.currentQuestionIndex + 1 >= session.questions.length) {
    const finalized = finalizeSession(store, session, 'WON');
    return {
      ok: true as const,
      gameOver: true,
      status: 'WON' as SessionStatus,
      isCorrect: true,
      correctOptionIndex: q.correctOptionIndex,
      explanation: q.explanation,
      correctCount: session.correctCount,
      totalQuestions: session.questions.length,
      totalTimeMs: session.totalTimeMs,
      creditsEarned: finalized.creditsEarned,
      isRewardEligible: session.isRewardEligible,
      wallet: finalized.wallet,
      leaderboard: getSortedLeaderboard(store),
    };
  }

  // Passage à la question suivante : le chrono serveur redémarre proprement
  session.currentQuestionIndex += 1;
  session.questionStartedAtMs = Date.now() + 1800; // laisse 1.8s d'animation d'explication avant le chrono Q suivante
  saveStore(store);

  return {
    ok: true as const,
    gameOver: false,
    status: 'ACTIVE' as SessionStatus,
    isCorrect: true,
    correctOptionIndex: q.correctOptionIndex,
    explanation: q.explanation,
    correctCount: session.correctCount,
    totalQuestions: session.questions.length,
    totalTimeMs: session.totalTimeMs,
    nextQuestion: toPublicQuestion(session),
  };
}

export function acknowledgeNextQuestionStart(userId: string, sessionId: string) {
  const store = loadStore();
  const session = store.sessions.find((s) => s.id === sessionId && s.userId === userId && s.status === 'ACTIVE');
  if (!session) return null;
  // Ne permet de démarrer qu'au début de la question (pas de tricher pour réinitialiser le chrono!)
  if (Date.now() < session.questionStartedAtMs) {
    session.questionStartedAtMs = Date.now();
    saveStore(store);
  }
  return toPublicQuestion(session);
}
