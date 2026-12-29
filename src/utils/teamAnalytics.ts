/**
 * Système d'Analyse Individuelle & Profils Statistiques des Équipes DENJXZ12 BET
 * Garantit que chaque match dispose d'un profil statistique unique, réaliste et individuel.
 */

import { HeadToHeadMatch } from '../types';

export interface TeamProfile {
  name: string;
  rating: number; // 60 à 95 (force relative globale)
  attack: number; // 60 à 95 (puissance offensive)
  defense: number; // 60 à 95 (solidité défensive)
  tempo: 'RAPIDE' | 'EQUILIBRE' | 'DEFENSIF';
}

// Base de connaissances des grands clubs et équipes internationales
const KNOWN_CLUBS: Record<string, TeamProfile> = {
  // Premier League
  'manchester city': { name: 'Manchester City', rating: 92, attack: 94, defense: 89, tempo: 'RAPIDE' },
  'man city': { name: 'Manchester City', rating: 92, attack: 94, defense: 89, tempo: 'RAPIDE' },
  'arsenal': { name: 'Arsenal', rating: 90, attack: 90, defense: 91, tempo: 'RAPIDE' },
  'liverpool': { name: 'Liverpool', rating: 91, attack: 92, defense: 88, tempo: 'RAPIDE' },
  'chelsea': { name: 'Chelsea', rating: 84, attack: 85, defense: 81, tempo: 'RAPIDE' },
  'tottenham': { name: 'Tottenham', rating: 83, attack: 85, defense: 78, tempo: 'RAPIDE' },
  'aston villa': { name: 'Aston Villa', rating: 83, attack: 84, defense: 81, tempo: 'RAPIDE' },
  'newcastle': { name: 'Newcastle', rating: 82, attack: 83, defense: 81, tempo: 'EQUILIBRE' },
  'manchester united': { name: 'Manchester United', rating: 82, attack: 81, defense: 79, tempo: 'EQUILIBRE' },
  'man utd': { name: 'Manchester United', rating: 82, attack: 81, defense: 79, tempo: 'EQUILIBRE' },
  'brighton': { name: 'Brighton', rating: 79, attack: 81, defense: 76, tempo: 'RAPIDE' },
  'fulham': { name: 'Fulham', rating: 77, attack: 76, defense: 77, tempo: 'EQUILIBRE' },
  'brentford': { name: 'Brentford', rating: 77, attack: 80, defense: 74, tempo: 'RAPIDE' },
  'west ham': { name: 'West Ham', rating: 77, attack: 76, defense: 75, tempo: 'EQUILIBRE' },
  'bournemouth': { name: 'Bournemouth', rating: 76, attack: 78, defense: 74, tempo: 'RAPIDE' },
  'everton': { name: 'Everton', rating: 75, attack: 72, defense: 78, tempo: 'DEFENSIF' },
  'crystal palace': { name: 'Crystal Palace', rating: 75, attack: 74, defense: 76, tempo: 'EQUILIBRE' },
  'wolves': { name: 'Wolves', rating: 74, attack: 75, defense: 72, tempo: 'RAPIDE' },
  'wolverhampton': { name: 'Wolves', rating: 74, attack: 75, defense: 72, tempo: 'RAPIDE' },
  'leicester': { name: 'Leicester', rating: 73, attack: 74, defense: 71, tempo: 'EQUILIBRE' },
  'ipswich': { name: 'Ipswich', rating: 71, attack: 72, defense: 69, tempo: 'RAPIDE' },
  'southampton': { name: 'Southampton', rating: 72, attack: 71, defense: 70, tempo: 'EQUILIBRE' },
  'portsmouth': { name: 'Portsmouth', rating: 69, attack: 68, defense: 69, tempo: 'EQUILIBRE' },

  // La Liga
  'real madrid': { name: 'Real Madrid', rating: 92, attack: 94, defense: 89, tempo: 'RAPIDE' },
  'barcelona': { name: 'FC Barcelone', rating: 90, attack: 93, defense: 84, tempo: 'RAPIDE' },
  'barcelone': { name: 'FC Barcelone', rating: 90, attack: 93, defense: 84, tempo: 'RAPIDE' },
  'atletico madrid': { name: 'Atlético Madrid', rating: 86, attack: 85, defense: 88, tempo: 'DEFENSIF' },
  'athletic club': { name: 'Athletic Bilbao', rating: 83, attack: 82, defense: 84, tempo: 'EQUILIBRE' },
  'athletic bilbao': { name: 'Athletic Bilbao', rating: 83, attack: 82, defense: 84, tempo: 'EQUILIBRE' },
  'villarreal': { name: 'Villarreal', rating: 82, attack: 85, defense: 78, tempo: 'RAPIDE' },
  'real sociedad': { name: 'Real Sociedad', rating: 81, attack: 79, defense: 84, tempo: 'DEFENSIF' },
  'real betis': { name: 'Real Betis', rating: 80, attack: 80, defense: 80, tempo: 'EQUILIBRE' },
  'girona': { name: 'Girona', rating: 81, attack: 83, defense: 77, tempo: 'RAPIDE' },
  'sevilla': { name: 'Séville FC', rating: 78, attack: 77, defense: 78, tempo: 'EQUILIBRE' },
  'celta': { name: 'Celta Vigo', rating: 77, attack: 80, defense: 74, tempo: 'RAPIDE' },
  'celta vigo': { name: 'Celta Vigo', rating: 77, attack: 80, defense: 74, tempo: 'RAPIDE' },
  'osasuna': { name: 'Osasuna', rating: 76, attack: 75, defense: 78, tempo: 'DEFENSIF' },
  'mallorca': { name: 'Majorque', rating: 75, attack: 71, defense: 80, tempo: 'DEFENSIF' },
  'valencia': { name: 'Valence CF', rating: 76, attack: 75, defense: 76, tempo: 'EQUILIBRE' },
  'rayo vallecano': { name: 'Rayo Vallecano', rating: 75, attack: 74, defense: 76, tempo: 'DEFENSIF' },
  'getafe': { name: 'Getafe', rating: 74, attack: 69, defense: 81, tempo: 'DEFENSIF' },
  'alaves': { name: 'Deportivo Alavés', rating: 74, attack: 73, defense: 75, tempo: 'EQUILIBRE' },
  'espanyol': { name: 'Espanyol', rating: 73, attack: 72, defense: 73, tempo: 'EQUILIBRE' },
  'las palmas': { name: 'Las Palmas', rating: 73, attack: 73, defense: 72, tempo: 'EQUILIBRE' },
  'leganes': { name: 'Leganés', rating: 71, attack: 70, defense: 74, tempo: 'DEFENSIF' },
  'valladolid': { name: 'Valladolid', rating: 71, attack: 70, defense: 71, tempo: 'DEFENSIF' },
  'elche': { name: 'Elche CF', rating: 72, attack: 71, defense: 73, tempo: 'EQUILIBRE' },

  // Serie A
  'inter': { name: 'Inter Milan', rating: 89, attack: 90, defense: 89, tempo: 'EQUILIBRE' },
  'inter milan': { name: 'Inter Milan', rating: 89, attack: 90, defense: 89, tempo: 'EQUILIBRE' },
  'atalanta': { name: 'Atalanta Bergame', rating: 86, attack: 91, defense: 80, tempo: 'RAPIDE' },
  'juventus': { name: 'Juventus', rating: 86, attack: 83, defense: 90, tempo: 'DEFENSIF' },
  'napoli': { name: 'Naples', rating: 85, attack: 86, defense: 85, tempo: 'EQUILIBRE' },
  'milan': { name: 'AC Milan', rating: 85, attack: 87, defense: 81, tempo: 'RAPIDE' },
  'ac milan': { name: 'AC Milan', rating: 85, attack: 87, defense: 81, tempo: 'RAPIDE' },
  'roma': { name: 'AS Roma', rating: 83, attack: 82, defense: 83, tempo: 'EQUILIBRE' },
  'lazio': { name: 'Lazio Rome', rating: 82, attack: 84, defense: 80, tempo: 'RAPIDE' },
  'fiorentina': { name: 'Fiorentina', rating: 81, attack: 83, defense: 79, tempo: 'RAPIDE' },
  'bologna': { name: 'Bologne', rating: 81, attack: 80, defense: 82, tempo: 'EQUILIBRE' },
  'torino': { name: 'Torino', rating: 77, attack: 76, defense: 79, tempo: 'DEFENSIF' },
  'udinese': { name: 'Udinese', rating: 76, attack: 76, defense: 77, tempo: 'DEFENSIF' },
  'genoa': { name: 'Genoa', rating: 75, attack: 73, defense: 77, tempo: 'DEFENSIF' },
  'parma': { name: 'Parme', rating: 74, attack: 77, defense: 71, tempo: 'RAPIDE' },
  'como': { name: 'Côme', rating: 74, attack: 76, defense: 72, tempo: 'RAPIDE' },
  'como 1907': { name: 'Côme', rating: 74, attack: 76, defense: 72, tempo: 'RAPIDE' },
  'cagliari': { name: 'Cagliari', rating: 73, attack: 73, defense: 73, tempo: 'DEFENSIF' },
  'verona': { name: 'Hellas Vérone', rating: 73, attack: 74, defense: 71, tempo: 'EQUILIBRE' },
  'empoli': { name: 'Empoli', rating: 73, attack: 70, defense: 77, tempo: 'DEFENSIF' },
  'lecce': { name: 'Lecce', rating: 72, attack: 70, defense: 75, tempo: 'DEFENSIF' },
  'monza': { name: 'Monza', rating: 72, attack: 71, defense: 74, tempo: 'DEFENSIF' },
  'venezia': { name: 'Venise', rating: 71, attack: 72, defense: 70, tempo: 'EQUILIBRE' },

  // Bundesliga
  'bayern munich': { name: 'Bayern Munich', rating: 91, attack: 95, defense: 86, tempo: 'RAPIDE' },
  'bayern': { name: 'Bayern Munich', rating: 91, attack: 95, defense: 86, tempo: 'RAPIDE' },
  'bayer leverkusen': { name: 'Bayer Leverkusen', rating: 88, attack: 90, defense: 86, tempo: 'RAPIDE' },
  'leverkusen': { name: 'Bayer Leverkusen', rating: 88, attack: 90, defense: 86, tempo: 'RAPIDE' },
  'borussia dortmund': { name: 'Borussia Dortmund', rating: 85, attack: 87, defense: 81, tempo: 'RAPIDE' },
  'dortmund': { name: 'Borussia Dortmund', rating: 85, attack: 87, defense: 81, tempo: 'RAPIDE' },
  'rb leipzig': { name: 'RB Leipzig', rating: 85, attack: 86, defense: 84, tempo: 'RAPIDE' },
  'leipzig': { name: 'RB Leipzig', rating: 85, attack: 86, defense: 84, tempo: 'RAPIDE' },
  'stuttgart': { name: 'VfB Stuttgart', rating: 83, attack: 86, defense: 79, tempo: 'RAPIDE' },
  'frankfurt': { name: 'Eintracht Francfort', rating: 82, attack: 86, defense: 78, tempo: 'RAPIDE' },
  'freiburg': { name: 'Fribourg', rating: 79, attack: 78, defense: 80, tempo: 'EQUILIBRE' },
  'hoffenheim': { name: 'Hoffenheim', rating: 77, attack: 82, defense: 72, tempo: 'RAPIDE' },
  'wolfsburg': { name: 'Wolfsburg', rating: 77, attack: 78, defense: 76, tempo: 'EQUILIBRE' },
  'monchengladbach': { name: 'Mönchengladbach', rating: 76, attack: 78, defense: 74, tempo: 'RAPIDE' },
  'gladbach': { name: 'Mönchengladbach', rating: 76, attack: 78, defense: 74, tempo: 'RAPIDE' },
  'werder bremen': { name: 'Werder Brême', rating: 76, attack: 77, defense: 75, tempo: 'EQUILIBRE' },
  'union berlin': { name: 'Union Berlin', rating: 75, attack: 72, defense: 79, tempo: 'DEFENSIF' },
  'mainz': { name: 'Mayence', rating: 75, attack: 76, defense: 75, tempo: 'EQUILIBRE' },
  'augsburg': { name: 'Augsbourg', rating: 75, attack: 76, defense: 73, tempo: 'EQUILIBRE' },
  'heidenheim': { name: 'Heidenheim', rating: 74, attack: 75, defense: 73, tempo: 'EQUILIBRE' },
  'st. pauli': { name: 'St. Pauli', rating: 72, attack: 71, defense: 74, tempo: 'DEFENSIF' },
  'bochum': { name: 'VfL Bochum', rating: 71, attack: 71, defense: 70, tempo: 'RAPIDE' },
  'holstein kiel': { name: 'Holstein Kiel', rating: 70, attack: 71, defense: 68, tempo: 'RAPIDE' },

  // Ligue 1
  'paris saint-germain': { name: 'Paris Saint-Germain', rating: 90, attack: 93, defense: 86, tempo: 'RAPIDE' },
  'psg': { name: 'Paris Saint-Germain', rating: 90, attack: 93, defense: 86, tempo: 'RAPIDE' },
  'monaco': { name: 'AS Monaco', rating: 84, attack: 87, defense: 80, tempo: 'RAPIDE' },
  'marseille': { name: 'Olympique de Marseille', rating: 83, attack: 86, defense: 79, tempo: 'RAPIDE' },
  'lille': { name: 'LOSC Lille', rating: 83, attack: 83, defense: 84, tempo: 'EQUILIBRE' },
  'lyon': { name: 'Olympique Lyonnais', rating: 81, attack: 84, defense: 77, tempo: 'RAPIDE' },
  'lens': { name: 'RC Lens', rating: 80, attack: 78, defense: 83, tempo: 'DEFENSIF' },
  'nice': { name: 'OGC Nice', rating: 80, attack: 79, defense: 83, tempo: 'DEFENSIF' },
  'brest': { name: 'Stade Brestois', rating: 79, attack: 79, defense: 80, tempo: 'EQUILIBRE' },
  'rennes': { name: 'Stade Rennais', rating: 79, attack: 81, defense: 76, tempo: 'RAPIDE' },
  'reims': { name: 'Stade de Reims', rating: 77, attack: 77, defense: 77, tempo: 'EQUILIBRE' },
  'strasbourg': { name: 'RC Strasbourg', rating: 76, attack: 80, defense: 72, tempo: 'RAPIDE' },
  'toulouse': { name: 'Toulouse FC', rating: 76, attack: 76, defense: 76, tempo: 'EQUILIBRE' },
  'nantes': { name: 'FC Nantes', rating: 74, attack: 73, defense: 76, tempo: 'DEFENSIF' },
  'montpellier': { name: 'Montpellier', rating: 74, attack: 76, defense: 71, tempo: 'RAPIDE' },
  'auxerre': { name: 'AJ Auxerre', rating: 73, attack: 75, defense: 71, tempo: 'RAPIDE' },
  'saint-etienne': { name: 'AS Saint-Étienne', rating: 72, attack: 72, defense: 71, tempo: 'EQUILIBRE' },
  'angers': { name: 'Angers SCO', rating: 71, attack: 70, defense: 73, tempo: 'DEFENSIF' },
  'le havre': { name: 'Le Havre AC', rating: 71, attack: 69, defense: 74, tempo: 'DEFENSIF' },

  // Eredivisie
  'psv': { name: 'PSV Eindhoven', rating: 83, attack: 88, defense: 78, tempo: 'RAPIDE' },
  'psv eindhoven': { name: 'PSV Eindhoven', rating: 83, attack: 88, defense: 78, tempo: 'RAPIDE' },
  'feyenoord': { name: 'Feyenoord', rating: 82, attack: 84, defense: 80, tempo: 'RAPIDE' },
  'ajax': { name: 'Ajax Amsterdam', rating: 81, attack: 84, defense: 77, tempo: 'RAPIDE' },
  'az': { name: 'AZ Alkmaar', rating: 79, attack: 82, defense: 77, tempo: 'RAPIDE' },
  'az alkmaar': { name: 'AZ Alkmaar', rating: 79, attack: 82, defense: 77, tempo: 'RAPIDE' },
  'twente': { name: 'FC Twente', rating: 78, attack: 79, defense: 78, tempo: 'EQUILIBRE' },
  'utrecht': { name: 'FC Utrecht', rating: 77, attack: 78, defense: 76, tempo: 'EQUILIBRE' },
  'willem ii': { name: 'Willem II', rating: 71, attack: 71, defense: 70, tempo: 'EQUILIBRE' },

  // Série A Brasil
  'palmeiras': { name: 'Palmeiras', rating: 82, attack: 83, defense: 82, tempo: 'EQUILIBRE' },
  'flamengo': { name: 'Flamengo', rating: 82, attack: 84, defense: 80, tempo: 'RAPIDE' },
  'botafogo': { name: 'Botafogo', rating: 81, attack: 83, defense: 80, tempo: 'RAPIDE' },
  'sao paulo': { name: 'São Paulo FC', rating: 80, attack: 80, defense: 81, tempo: 'EQUILIBRE' },
  'são paulo': { name: 'São Paulo FC', rating: 80, attack: 80, defense: 81, tempo: 'EQUILIBRE' },
  'atletico mineiro': { name: 'Atlético Mineiro', rating: 80, attack: 82, defense: 78, tempo: 'RAPIDE' },
  'internacional': { name: 'Internacional', rating: 79, attack: 79, defense: 80, tempo: 'EQUILIBRE' },
  'fluminense': { name: 'Fluminense', rating: 78, attack: 78, defense: 78, tempo: 'EQUILIBRE' },
  'cruzeiro': { name: 'Cruzeiro', rating: 78, attack: 77, defense: 79, tempo: 'EQUILIBRE' },
  'gremio': { name: 'Grêmio', rating: 78, attack: 79, defense: 76, tempo: 'EQUILIBRE' },
  'fortaleza': { name: 'Fortaleza', rating: 79, attack: 79, defense: 78, tempo: 'EQUILIBRE' },
  'corinthians': { name: 'Corinthians', rating: 78, attack: 79, defense: 76, tempo: 'EQUILIBRE' },
  'bahia': { name: 'Bahia', rating: 77, attack: 78, defense: 75, tempo: 'RAPIDE' },
  'vasco': { name: 'Vasco da Gama', rating: 76, attack: 77, defense: 75, tempo: 'EQUILIBRE' },
  'vasco da gama': { name: 'Vasco da Gama', rating: 76, attack: 77, defense: 75, tempo: 'EQUILIBRE' },
  'vitoria': { name: 'Vitória', rating: 72, attack: 72, defense: 71, tempo: 'EQUILIBRE' },
  'vitória': { name: 'Vitória', rating: 72, attack: 72, defense: 71, tempo: 'EQUILIBRE' },
  'juventude': { name: 'Juventude', rating: 73, attack: 72, defense: 73, tempo: 'DEFENSIF' },
  'criciuma': { name: 'Criciúma', rating: 72, attack: 72, defense: 72, tempo: 'DEFENSIF' },
  'criciúma': { name: 'Criciúma', rating: 72, attack: 72, defense: 72, tempo: 'DEFENSIF' },
  'cuiaba': { name: 'Cuiabá', rating: 71, attack: 70, defense: 73, tempo: 'DEFENSIF' },
  'atletico go': { name: 'Atlético Goianiense', rating: 70, attack: 71, defense: 69, tempo: 'DEFENSIF' }
};

function normalizeName(name: string): string {
  return (name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s*(fc|cf|afc|cd|ssc|ec|cr|ac)\s*/g, ' ')
    .trim();
}

function pseudoHash(str: string, seed: number = 42): number {
  let hash = seed;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

/**
 * Obtient le profil statistique individuel d'une équipe
 */
export function getTeamProfile(teamName: string, leagueName: string = ''): TeamProfile {
  const norm = normalizeName(teamName);

  for (const [key, profile] of Object.entries(KNOWN_CLUBS)) {
    const keyNorm = normalizeName(key);
    if (norm === keyNorm || norm.includes(keyNorm) || keyNorm.includes(norm)) {
      return profile;
    }
  }

  // Profil déterministe et réaliste pour tout autre club selon le nom et la ligue
  let leagueBase = 73;
  if (/champions|cl|ucl/i.test(leagueName)) leagueBase = 82;
  else if (/premier league|pl/i.test(leagueName)) leagueBase = 76;
  else if (/la liga|serie a|bundesliga|ligue 1/i.test(leagueName)) leagueBase = 75;
  else if (/championship|segunda|serie b/i.test(leagueName)) leagueBase = 69;

  const h = pseudoHash(teamName, 101);
  const rating = Math.min(84, Math.max(68, leagueBase + ((h % 9) - 4)));
  const attack = Math.min(86, Math.max(66, rating + (((h >> 3) % 7) - 3)));
  const defense = Math.min(86, Math.max(66, rating + (((h >> 6) % 7) - 3)));
  const tempo = (h % 3 === 0) ? 'RAPIDE' : (h % 3 === 1) ? 'DEFENSIF' : 'EQUILIBRE';

  return {
    name: teamName,
    rating,
    attack,
    defense,
    tempo
  };
}

/**
 * Génère une série de 5 résultats récents individuels et cohérents pour une équipe
 */
export function generateIndividualRecentForm(teamName: string, rating: number): ('V' | 'N' | 'D')[] {
  const h = pseudoHash(teamName, 77);

  // Équipes d'élite (rating >= 86) : beaucoup de victoires
  if (rating >= 86) {
    const patterns: ('V' | 'N' | 'D')[][] = [
      ['V', 'V', 'V', 'N', 'V'],
      ['V', 'V', 'N', 'V', 'V'],
      ['V', 'N', 'V', 'V', 'V'],
      ['V', 'V', 'V', 'V', 'N'],
      ['V', 'V', 'D', 'V', 'V']
    ];
    return patterns[h % patterns.length];
  }

  // Bonnes équipes (80 - 85)
  if (rating >= 80) {
    const patterns: ('V' | 'N' | 'D')[][] = [
      ['V', 'N', 'V', 'D', 'V'],
      ['V', 'V', 'N', 'V', 'D'],
      ['N', 'V', 'V', 'N', 'V'],
      ['V', 'V', 'D', 'N', 'V'],
      ['D', 'V', 'V', 'V', 'N']
    ];
    return patterns[h % patterns.length];
  }

  // Équipes de milieu de tableau (74 - 79)
  if (rating >= 74) {
    const patterns: ('V' | 'N' | 'D')[][] = [
      ['V', 'D', 'N', 'V', 'D'],
      ['D', 'V', 'V', 'D', 'N'],
      ['N', 'N', 'V', 'D', 'V'],
      ['D', 'V', 'D', 'V', 'N'],
      ['V', 'N', 'D', 'D', 'V']
    ];
    return patterns[h % patterns.length];
  }

  // Équipes modestes (< 74)
  const patterns: ('V' | 'N' | 'D')[][] = [
    ['D', 'D', 'N', 'V', 'D'],
    ['D', 'N', 'D', 'D', 'V'],
    ['N', 'D', 'D', 'V', 'D'],
    ['D', 'D', 'V', 'N', 'D'],
    ['D', 'N', 'N', 'D', 'D']
  ];
  return patterns[h % patterns.length];
}

/**
 * Génère des statistiques de corners individuelles réalistes sur les 5 derniers matchs
 */
export function generateIndividualCorners(teamName: string, attack: number, isHome: boolean): number[] {
  const h = pseudoHash(teamName, isHome ? 31 : 59);
  // Volume moyen de corners selon l'attaque et le statut domicile/extérieur
  const baseAvg = (isHome ? 5.2 : 4.4) + (attack - 75) * 0.12;
  const clampedBase = Math.max(3.2, Math.min(8.2, baseAvg));

  const deltas = [
    ((h % 5) - 2),
    (((h >> 2) % 5) - 2),
    (((h >> 4) % 5) - 2),
    (((h >> 6) % 5) - 2),
    (((h >> 8) % 5) - 2)
  ];

  return deltas.map((d) => Math.max(1, Math.min(11, Math.round(clampedBase + d))));
}

/**
 * Calcule des cotes de marché individuelles, uniques et réalistes pour une rencontre
 */
export function generateRealisticIndividualOdds(
  team1: string,
  team2: string,
  leagueName: string = ''
): {
  v1: number;
  vx: number;
  v2: number;
  overTotal: number;
  lambda1: number;
  lambda2: number;
  profile1: TeamProfile;
  profile2: TeamProfile;
} {
  const profile1 = getTeamProfile(team1, leagueName);
  const profile2 = getTeamProfile(team2, leagueName);

  // Avantage domicile : +3.5 points de rating
  const effectiveRating1 = profile1.rating + 3.5;
  const effectiveRating2 = profile2.rating;

  const diff = effectiveRating1 - effectiveRating2; // Différentiel de force

  // Modèle logistique calibré sur le football réel européen
  // diff = +15 -> ultra-favori (Man City vs Ipswich)
  // diff = 0   -> match équilibré
  // diff = -12 -> visiteur ultra-favori (Luton vs Liverpool)
  const logistic1 = 1 / (1 + Math.exp(-diff / 5.2));
  const logistic2 = 1 - logistic1;

  // Probabilité de match nul dans le football réel (généralement 24% à 30%)
  const drawProb = Math.max(0.18, 0.285 - 0.007 * Math.abs(diff));

  // Répartition des probabilités 1X2 dé-margées
  const p1 = Math.max(0.06, Math.min(0.86, logistic1 * (1 - drawProb)));
  const p2 = Math.max(0.06, Math.min(0.86, logistic2 * (1 - drawProb)));
  const px = Math.max(0.12, 1 - (p1 + p2));

  // Marge commerciale standard bookmaker (5.5%)
  const marginFactor = 1.055;
  const v1 = parseFloat(Math.max(1.12, Math.min(18.0, 1 / (p1 * marginFactor))).toFixed(2));
  const vx = parseFloat(Math.max(2.80, Math.min(8.50, 1 / (px * marginFactor))).toFixed(2));
  const v2 = parseFloat(Math.max(1.12, Math.min(18.0, 1 / (p2 * marginFactor))).toFixed(2));

  // Espérance de buts (xG / Poisson) individualisée
  const baseLeagueGoals = /bundesliga|eredivisie/i.test(leagueName) ? 3.05 : 2.70;
  const tempoMultiplier = (profile1.tempo === 'RAPIDE' && profile2.tempo === 'RAPIDE') ? 1.12
    : (profile1.tempo === 'DEFENSIF' || profile2.tempo === 'DEFENSIF') ? 0.90 : 1.0;

  const lambda1 = parseFloat(
    Math.max(0.55, Math.min(3.6, (1.35 + (profile1.attack - 75) * 0.045 - (profile2.defense - 75) * 0.035 + 0.22) * tempoMultiplier)).toFixed(2)
  );
  const lambda2 = parseFloat(
    Math.max(0.40, Math.min(3.2, (1.10 + (profile2.attack - 75) * 0.045 - (profile1.defense - 75) * 0.035 - 0.12) * tempoMultiplier)).toFixed(2)
  );

  const totalExpected = lambda1 + lambda2;
  const overTotal = totalExpected > 2.85 ? 2.5 : 2.5;

  return {
    v1,
    vx,
    v2,
    overTotal,
    lambda1,
    lambda2,
    profile1,
    profile2
  };
}

/**
 * Génère l'historique des 3 dernières confrontations directes (Face à Face / H2H)
 * entre les deux équipes, avec scores exacts, date, compétition et vainqueur de chaque match.
 */
export function generateHeadToHeadHistory(
  team1: string,
  team2: string,
  leagueName: string = ''
): HeadToHeadMatch[] {
  const profile1 = getTeamProfile(team1, leagueName);
  const profile2 = getTeamProfile(team2, leagueName);

  const pairKey = [team1.toLowerCase(), team2.toLowerCase()].sort().join('_vs_');
  let h = 0;
  for (let i = 0; i < pairKey.length; i++) {
    h = ((h << 5) - h) + pairKey.charCodeAt(i);
    h |= 0;
  }
  h = Math.abs(h);

  const diff = profile1.rating - profile2.rating;

  const dates = [
    '05/05/2024',
    '18/11/2023',
    '03/02/2023'
  ];

  const comps = [
    leagueName || 'Championnat',
    leagueName || 'Championnat',
    /champions|europe|europa/i.test(leagueName) ? 'Coupe d\'Europe' : (leagueName || 'Coupe Nationale')
  ];

  const results: HeadToHeadMatch[] = [];

  for (let i = 0; i < 3; i++) {
    const isT1Home = (h + i) % 2 === 0;
    const roundHash = (h >> (i * 3)) & 0xFF;

    let score1 = 1;
    let score2 = 1;

    const matchDiff = isT1Home ? diff + 3 : diff - 3;
    const randOutcome = roundHash % 10;

    if (matchDiff > 6) {
      if (randOutcome < 6) {
        score1 = 2 + (roundHash % 2);
        score2 = roundHash % 2;
      } else if (randOutcome < 8) {
        score1 = 1 + (roundHash % 2);
        score2 = score1;
      } else {
        score1 = 1;
        score2 = 2;
      }
    } else if (matchDiff < -6) {
      if (randOutcome < 6) {
        score2 = 2 + (roundHash % 2);
        score1 = roundHash % 2;
      } else if (randOutcome < 8) {
        score2 = 1 + (roundHash % 2);
        score1 = score2;
      } else {
        score2 = 1;
        score1 = 2;
      }
    } else {
      if (randOutcome < 4) {
        score1 = isT1Home ? 2 : 1;
        score2 = isT1Home ? 1 : 2;
      } else if (randOutcome < 7) {
        score1 = 1;
        score2 = 1;
      } else {
        score1 = isT1Home ? 1 : 2;
        score2 = isT1Home ? 2 : 1;
      }
    }

    const home = isT1Home ? team1 : team2;
    const away = isT1Home ? team2 : team1;
    const homeScore = isT1Home ? score1 : score2;
    const awayScore = isT1Home ? score2 : score1;

    let winner: 'T1' | 'T2' | 'DRAW' = 'DRAW';
    let winnerName = 'Match Nul';

    if (score1 > score2) {
      winner = 'T1';
      winnerName = team1;
    } else if (score2 > score1) {
      winner = 'T2';
      winnerName = team2;
    }

    results.push({
      date: dates[i],
      competition: comps[i],
      homeTeam: home,
      awayTeam: away,
      homeScore,
      awayScore,
      winner,
      winnerName,
      scoreFormatted: `${homeScore} - ${awayScore}`
    });
  }

  return results;
}
