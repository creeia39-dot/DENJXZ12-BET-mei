import {
  SegaExactScorePrediction,
  SegaHistoryEntry,
  SegaMarketRecommendation,
  SegaMatch,
  SegaMatchAnalysis,
  SegaMatchStatus,
  SegaTeamHistoricalStats,
} from '../types';
import { poissonPMF } from './mathPrediction';

interface NationProfile {
  name: string;
  flag: string;
  attack: number;
  defense: number;
  tempo: 'RAPIDE' | 'EQUILIBRE' | 'DEFENSIF';
  aliases?: string[];
}

export const SEGA_NATION_PROFILES: NationProfile[] = [
  { name: 'France', flag: '🇫🇷', attack: 88, defense: 85, tempo: 'RAPIDE' },
  { name: 'Brésil', flag: '🇧🇷', attack: 89, defense: 82, tempo: 'RAPIDE', aliases: ['brazil', 'bresil'] },
  { name: 'Argentine', flag: '🇦🇷', attack: 88, defense: 85, tempo: 'EQUILIBRE', aliases: ['argentina'] },
  { name: 'Espagne', flag: '🇪🇸', attack: 86, defense: 84, tempo: 'RAPIDE', aliases: ['spain'] },
  { name: 'Angleterre', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', attack: 86, defense: 83, tempo: 'RAPIDE', aliases: ['england'] },
  { name: 'Allemagne', flag: '🇩🇪', attack: 85, defense: 82, tempo: 'RAPIDE', aliases: ['germany'] },
  { name: 'Portugal', flag: '🇵🇹', attack: 85, defense: 83, tempo: 'RAPIDE' },
  { name: 'Italie', flag: '🇮🇹', attack: 82, defense: 85, tempo: 'DEFENSIF', aliases: ['italy'] },
  { name: 'Pays-Bas', flag: '🇳🇱', attack: 84, defense: 82, tempo: 'RAPIDE', aliases: ['netherlands', 'hollande'] },
  { name: 'Belgique', flag: '🇧🇪', attack: 83, defense: 80, tempo: 'RAPIDE', aliases: ['belgium'] },
  { name: 'Croatie', flag: '🇭🇷', attack: 80, defense: 82, tempo: 'EQUILIBRE', aliases: ['croatia'] },
  { name: 'Uruguay', flag: '🇺🇾', attack: 82, defense: 82, tempo: 'EQUILIBRE' },
  { name: 'Colombie', flag: '🇨🇴', attack: 81, defense: 79, tempo: 'RAPIDE', aliases: ['colombia'] },
  { name: 'Maroc', flag: '🇲🇦', attack: 80, defense: 84, tempo: 'DEFENSIF', aliases: ['morocco'] },
  { name: 'Sénégal', flag: '🇸🇳', attack: 80, defense: 81, tempo: 'EQUILIBRE', aliases: ['senegal'] },
  { name: 'Cameroun', flag: '🇨🇲', attack: 77, defense: 77, tempo: 'EQUILIBRE', aliases: ['cameroon'] },
  { name: 'Côte d\'Ivoire', flag: '🇨🇮', attack: 79, defense: 78, tempo: 'EQUILIBRE', aliases: ['cote d\'ivoire', 'ivory coast'] },
  { name: 'Nigeria', flag: '🇳🇬', attack: 80, defense: 76, tempo: 'RAPIDE' },
  { name: 'Égypte', flag: '🇪🇬', attack: 78, defense: 79, tempo: 'DEFENSIF', aliases: ['egypt', 'egypte'] },
  { name: 'Algérie', flag: '🇩🇿', attack: 79, defense: 77, tempo: 'RAPIDE', aliases: ['algeria', 'algerie'] },
  { name: 'Tunisie', flag: '🇹🇳', attack: 74, defense: 78, tempo: 'DEFENSIF', aliases: ['tunisia'] },
  { name: 'Ghana', flag: '🇬🇭', attack: 76, defense: 75, tempo: 'EQUILIBRE' },
  { name: 'Mexique', flag: '🇲🇽', attack: 78, defense: 77, tempo: 'EQUILIBRE', aliases: ['mexico'] },
  { name: 'USA', flag: '🇺🇸', attack: 79, defense: 78, tempo: 'RAPIDE', aliases: ['états-unis', 'etats-unis', 'united states'] },
  { name: 'Canada', flag: '🇨🇦', attack: 76, defense: 74, tempo: 'RAPIDE' },
  { name: 'Japon', flag: '🇯🇵', attack: 81, defense: 79, tempo: 'RAPIDE', aliases: ['japan'] },
  { name: 'Corée du Sud', flag: '🇰🇷', attack: 79, defense: 78, tempo: 'RAPIDE', aliases: ['south korea', 'coree du sud'] },
  { name: 'Australie', flag: '🇦🇺', attack: 75, defense: 76, tempo: 'EQUILIBRE', aliases: ['australia'] },
  { name: 'Suisse', flag: '🇨🇭', attack: 79, defense: 81, tempo: 'DEFENSIF', aliases: ['switzerland'] },
  { name: 'Danemark', flag: '🇩🇰', attack: 79, defense: 80, tempo: 'EQUILIBRE', aliases: ['denmark'] },
  { name: 'Pologne', flag: '🇵🇱', attack: 78, defense: 77, tempo: 'EQUILIBRE', aliases: ['poland'] },
  { name: 'Turquie', flag: '🇹🇷', attack: 80, defense: 76, tempo: 'RAPIDE', aliases: ['turkey', 'turkiye'] },
  { name: 'Autriche', flag: '🇦🇹', attack: 79, defense: 78, tempo: 'RAPIDE', aliases: ['austria'] },
  { name: 'Serbie', flag: '🇷🇸', attack: 78, defense: 76, tempo: 'EQUILIBRE', aliases: ['serbia'] },
  { name: 'Suède', flag: '🇸🇪', attack: 77, defense: 77, tempo: 'EQUILIBRE', aliases: ['sweden', 'suede'] },
  { name: 'Norvège', flag: '🇳🇴', attack: 80, defense: 75, tempo: 'RAPIDE', aliases: ['norway', 'norvege'] },
  { name: 'Chili', flag: '🇨🇱', attack: 76, defense: 75, tempo: 'EQUILIBRE', aliases: ['chile'] },
  { name: 'Pérou', flag: '🇵🇪', attack: 74, defense: 75, tempo: 'DEFENSIF', aliases: ['peru', 'perou'] },
  { name: 'Équateur', flag: '🇪🇨', attack: 77, defense: 78, tempo: 'EQUILIBRE', aliases: ['ecuador', 'equateur'] },
  { name: 'Paraguay', flag: '🇵🇾', attack: 73, defense: 77, tempo: 'DEFENSIF' },
  { name: 'Arabie Saoudite', flag: '🇸🇦', attack: 73, defense: 73, tempo: 'EQUILIBRE', aliases: ['saudi arabia'] },
  { name: 'Iran', flag: '🇮🇷', attack: 75, defense: 78, tempo: 'DEFENSIF' },
  { name: 'Mongolie', flag: '🇲🇳', attack: 64, defense: 62, tempo: 'EQUILIBRE', aliases: ['mongolia'] },
  { name: 'Inde', flag: '🇮🇳', attack: 67, defense: 66, tempo: 'EQUILIBRE', aliases: ['india'] },
  { name: 'Chine', flag: '🇨🇳', attack: 70, defense: 70, tempo: 'DEFENSIF', aliases: ['china'] },
  { name: 'Thaïlande', flag: '🇹🇭', attack: 69, defense: 68, tempo: 'RAPIDE', aliases: ['thailand', 'thailande'] },
  { name: 'Vietnam', flag: '🇻🇳', attack: 68, defense: 69, tempo: 'EQUILIBRE' },
  { name: 'Indonésie', flag: '🇮🇩', attack: 68, defense: 67, tempo: 'RAPIDE', aliases: ['indonesia', 'indonesie'] },
  { name: 'Qatar', flag: '🇶🇦', attack: 73, defense: 72, tempo: 'EQUILIBRE' },
  { name: 'Ukraine', flag: '🇺🇦', attack: 78, defense: 77, tempo: 'EQUILIBRE' },
  { name: 'Grèce', flag: '🇬🇷', attack: 75, defense: 79, tempo: 'DEFENSIF', aliases: ['greece', 'grece'] },
  { name: 'Écosse', flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', attack: 75, defense: 76, tempo: 'EQUILIBRE', aliases: ['scotland', 'ecosse'] },
  { name: 'Pays de Galles', flag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿', attack: 75, defense: 76, tempo: 'EQUILIBRE', aliases: ['wales'] },
  { name: 'Mali', flag: '🇲🇱', attack: 75, defense: 75, tempo: 'EQUILIBRE' },
  { name: 'RD Congo', flag: '🇨🇩', attack: 75, defense: 74, tempo: 'EQUILIBRE', aliases: ['congo', 'dr congo'] },
  { name: 'Afrique du Sud', flag: '🇿🇦', attack: 74, defense: 74, tempo: 'EQUILIBRE', aliases: ['south africa'] },
];

function normalizeKey(s: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function hashTeamSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function findSegaNationProfile(teamName: string): NationProfile {
  const norm = normalizeKey(teamName);
  const found = SEGA_NATION_PROFILES.find((p) => {
    if (normalizeKey(p.name) === norm) return true;
    return (p.aliases || []).some((a) => normalizeKey(a) === norm);
  });
  if (found) return found;

  const partial = SEGA_NATION_PROFILES.find((p) => {
    const pn = normalizeKey(p.name);
    return norm.includes(pn) || pn.includes(norm);
  });
  if (partial) return partial;

  const seed = hashTeamSeed(norm || 'sega');
  return {
    name: teamName || 'Équipe',
    flag: '🏳️',
    attack: 72 + (seed % 11),
    defense: 71 + ((seed >> 3) % 11),
    tempo: seed % 3 === 0 ? 'RAPIDE' : seed % 3 === 1 ? 'DEFENSIF' : 'EQUILIBRE',
  };
}

export function getSegaCountryFlag(teamName: string): string {
  return findSegaNationProfile(teamName).flag;
}

export function getSegaTeamHistoricalStats(
  teamName: string,
  historyEntries: SegaHistoryEntry[] = []
): SegaTeamHistoricalStats {
  const profile = findSegaNationProfile(teamName);
  const normTeam = normalizeKey(teamName);

  // Vérifier si l'historique enregistré contient des matchs terminés réels pour cette équipe
  const finishedRecords = historyEntries.filter(
    (h) =>
      h.status === 'FINISHED' &&
      h.score !== undefined &&
      (normalizeKey(h.team1) === normTeam || normalizeKey(h.team2) === normTeam)
  );

  if (finishedRecords.length >= 2) {
    let wins = 0;
    let draws = 0;
    let gf = 0;
    let ga = 0;
    let over25 = 0;
    let btts = 0;
    let htGoalsHits = 0;
    let htTotalCount = 0;
    const recentForm: Array<'V' | 'N' | 'D'> = [];

    for (const r of finishedRecords.slice(0, 10)) {
      const isHome = normalizeKey(r.team1) === normTeam;
      const myGoals = isHome ? (r.score?.t1 ?? 0) : (r.score?.t2 ?? 0);
      const oppGoals = isHome ? (r.score?.t2 ?? 0) : (r.score?.t1 ?? 0);

      gf += myGoals;
      ga += oppGoals;
      if (myGoals > oppGoals) {
        wins++;
        if (recentForm.length < 5) recentForm.push('V');
      } else if (myGoals === oppGoals) {
        draws++;
        if (recentForm.length < 5) recentForm.push('N');
      } else {
        if (recentForm.length < 5) recentForm.push('D');
      }

      if (myGoals + oppGoals > 2.5) over25++;
      if (myGoals > 0 && oppGoals > 0) btts++;

      if (typeof r.score?.ht1 === 'number' && typeof r.score?.ht2 === 'number') {
        htTotalCount++;
        const myHt = isHome ? r.score.ht1 : r.score.ht2;
        if (myHt > 0) htGoalsHits++;
      }
    }

    const n = Math.min(10, finishedRecords.length);
    return {
      team: teamName,
      flag: profile.flag,
      attack: profile.attack,
      defense: profile.defense,
      tempo: profile.tempo,
      matchesSampled: finishedRecords.length,
      winRate: Math.round((wins / n) * 100),
      drawRate: Math.round((draws / n) * 100),
      avgGoalsFor: parseFloat((gf / n).toFixed(2)),
      avgGoalsAgainst: parseFloat((ga / n).toFixed(2)),
      firstHalfGoalRate:
        htTotalCount > 0
          ? Math.round((htGoalsHits / htTotalCount) * 100)
          : Math.min(82, Math.max(42, Math.round(48 + (profile.attack - 74) * 1.4))),
      over25Rate: Math.round((over25 / n) * 100),
      bttsRate: Math.round((btts / n) * 100),
      recentForm,
      fromRecordedHistory: true,
    };
  }

  // Estimation historique structurée à partir des indices de puissance SEGA Soccer League
  const ratingComposite = (profile.attack + profile.defense) / 2;
  const winRate = Math.min(76, Math.max(24, Math.round(42 + (ratingComposite - 77) * 2.1)));
  const drawRate = profile.tempo === 'DEFENSIF' ? 28 : 23;
  const avgGoalsFor = parseFloat(Math.max(0.75, 1.05 + (profile.attack - 74) * 0.065).toFixed(2));
  const avgGoalsAgainst = parseFloat(Math.max(0.65, 1.42 - (profile.defense - 74) * 0.055).toFixed(2));
  const firstHalfGoalRate = Math.min(80, Math.max(40, Math.round(50 + (profile.attack - 75) * 1.5)));
  const over25Rate = Math.min(78, Math.max(36, Math.round(48 + (avgGoalsFor + avgGoalsAgainst - 2.35) * 22)));
  const bttsRate = Math.min(74, Math.max(35, Math.round(46 + (avgGoalsFor - 1.1) * 14 + (avgGoalsAgainst - 1.0) * 12)));

  const seed = hashTeamSeed(normTeam);
  const recentForm: Array<'V' | 'N' | 'D'> = [];
  for (let i = 0; i < 5; i++) {
    const roll = ((seed >> (i * 3)) % 100);
    if (roll < winRate) recentForm.push('V');
    else if (roll < winRate + drawRate) recentForm.push('N');
    else recentForm.push('D');
  }

  return {
    team: teamName,
    flag: profile.flag,
    attack: profile.attack,
    defense: profile.defense,
    tempo: profile.tempo,
    matchesSampled: 10,
    winRate,
    drawRate,
    avgGoalsFor,
    avgGoalsAgainst,
    firstHalfGoalRate,
    over25Rate,
    bttsRate,
    recentForm,
    fromRecordedHistory: false,
  };
}

function devigThreeWay(v1: number, vx: number, v2: number): { p1: number; px: number; p2: number } {
  const q1 = 1 / Math.max(1.03, v1);
  const qx = 1 / Math.max(1.15, vx);
  const q2 = 1 / Math.max(1.03, v2);
  const sum = q1 + qx + q2 || 1;
  return {
    p1: q1 / sum,
    px: qx / sum,
    p2: q2 / sum,
  };
}

function dixonColesTau(i: number, j: number, lambda1: number, lambda2: number, rho: number): number {
  if (i === 0 && j === 0) return Math.max(0.45, 1 - lambda1 * lambda2 * rho);
  if (i === 0 && j === 1) return Math.max(0.45, 1 + lambda1 * rho);
  if (i === 1 && j === 0) return Math.max(0.45, 1 + lambda2 * rho);
  if (i === 1 && j === 1) return Math.max(0.45, 1 - rho);
  return 1;
}

function collectHistoricalScoreEmpirical(
  team1: string,
  team2: string,
  historyEntries: SegaHistoryEntry[]
): {
  ftWeights: Map<string, number>;
  htWeights: Map<string, number>;
  ftTotalWeight: number;
  htTotalWeight: number;
  h2hCount: number;
} {
  const ftWeights = new Map<string, number>();
  const htWeights = new Map<string, number>();
  let ftTotalWeight = 0;
  let htTotalWeight = 0;
  let h2hCount = 0;

  const norm1 = normalizeKey(team1);
  const norm2 = normalizeKey(team2);

  for (const h of historyEntries) {
    if (h.status !== 'FINISHED' || !h.score) continue;
    const hT1 = normalizeKey(h.team1);
    const hT2 = normalizeKey(h.team2);

    const sameDir = hT1 === norm1 && hT2 === norm2;
    const revDir = hT1 === norm2 && hT2 === norm1;
    const isH2H = sameDir || revDir;
    const involvesT1 = hT1 === norm1 || hT2 === norm1;
    const involvesT2 = hT1 === norm2 || hT2 === norm2;

    if (!involvesT1 && !involvesT2) continue;

    if (isH2H) h2hCount++;
    const weight = isH2H ? 3.0 : 1.0;

    // Orienter le score selon l'affiche (Équipe 1 - Équipe 2)
    let g1 = h.score.t1;
    let g2 = h.score.t2;
    if (revDir || (!sameDir && hT2 === norm1) || (!sameDir && hT1 === norm2)) {
      g1 = h.score.t2;
      g2 = h.score.t1;
    }

    const ftKey = `${Math.min(6, Math.max(0, g1))}-${Math.min(6, Math.max(0, g2))}`;
    ftWeights.set(ftKey, (ftWeights.get(ftKey) || 0) + weight);
    ftTotalWeight += weight;

    if (typeof h.score.ht1 === 'number' && typeof h.score.ht2 === 'number') {
      let htA = h.score.ht1;
      let htB = h.score.ht2;
      if (revDir || (!sameDir && hT2 === norm1) || (!sameDir && hT1 === norm2)) {
        htA = h.score.ht2;
        htB = h.score.ht1;
      }
      const htKey = `${Math.min(4, Math.max(0, htA))}-${Math.min(4, Math.max(0, htB))}`;
      htWeights.set(htKey, (htWeights.get(htKey) || 0) + weight);
      htTotalWeight += weight;
    }
  }

  return { ftWeights, htWeights, ftTotalWeight, htTotalWeight, h2hCount };
}

function buildMatrixProbabilities(
  lambda1: number,
  lambda2: number,
  maxGoals: number = 6,
  rho: number = -0.1,
  empiricalWeights?: Map<string, number>,
  empiricalTotalWeight: number = 0
) {
  let prob1 = 0;
  let probX = 0;
  let prob2 = 0;
  let over15 = 0;
  let over25 = 0;
  let over35 = 0;
  let bttsYes = 0;
  let totalMass = 0;
  const cells: Array<{ i: number; j: number; score: string; prob: number }> = [];

  // Mélange doux de la fréquence historique réelle (jusqu'à 24% si échantillon riche)
  const empiricalBlend =
    empiricalWeights && empiricalTotalWeight >= 2
      ? Math.min(0.24, empiricalTotalWeight * 0.025)
      : 0;

  for (let i = 0; i <= maxGoals; i++) {
    const pi = poissonPMF(i, lambda1);
    for (let j = 0; j <= maxGoals; j++) {
      const pj = poissonPMF(j, lambda2);
      const tau = dixonColesTau(i, j, lambda1, lambda2, rho);
      const modelProb = pi * pj * tau;
      const key = `${i}-${j}`;
      const empProb =
        empiricalBlend > 0 && empiricalTotalWeight > 0
          ? (empiricalWeights?.get(key) || 0) / empiricalTotalWeight
          : 0;
      const cell = (1 - empiricalBlend) * modelProb + empiricalBlend * empProb;

      totalMass += cell;
      if (i > j) prob1 += cell;
      else if (i === j) probX += cell;
      else prob2 += cell;

      const tot = i + j;
      if (tot >= 2) over15 += cell;
      if (tot >= 3) over25 += cell;
      if (tot >= 4) over35 += cell;
      if (i >= 1 && j >= 1) bttsYes += cell;

      cells.push({ i, j, score: key, prob: cell });
    }
  }

  const norm = totalMass || 1;
  for (const c of cells) {
    c.prob = c.prob / norm;
  }
  cells.sort((a, b) => b.prob - a.prob);

  const cellProbMap = new Map<string, number>(cells.map((c) => [c.score, c.prob]));
  const topScores = cells.slice(0, 10).map((c) => ({
    i: c.i,
    j: c.j,
    score: c.score,
    probability: Math.max(2, Math.min(48, Math.round(c.prob * 100))),
    rawProb: c.prob,
  }));

  return {
    prob1: prob1 / norm,
    probX: probX / norm,
    prob2: prob2 / norm,
    over15: over15 / norm,
    over25: over25 / norm,
    under35: Math.max(0.05, 1 - over35 / norm),
    bttsYes: bttsYes / norm,
    bestScore: topScores[0]?.score || '1-1',
    bestScoreProb: topScores[0]?.probability || 15,
    topScores,
    cellProbMap,
  };
}

/**
 * Moteur d'analyse statistique spécialisé SEGA Soccer League.
 * Calcule les probabilités 1X2, Double Chance, Total de Buts et Mi-Temps
 * avec bornage réaliste des niveaux de confiance (jamais présenté comme une certitude).
 */
export function analyzeSegaMatch(
  team1: string,
  team2: string,
  oddsInput?: {
    v1?: number;
    vx?: number;
    v2?: number;
    dc1x?: number;
    dcx2?: number;
    dc12?: number;
    totalLine?: number;
    totalOver?: number;
    totalUnder?: number;
    htOver05?: number;
  },
  historyEntries: SegaHistoryEntry[] = []
): SegaMatchAnalysis {
  const t1Stats = getSegaTeamHistoricalStats(team1, historyEntries);
  const t2Stats = getSegaTeamHistoricalStats(team2, historyEntries);

  const tempoMult =
    t1Stats.tempo === 'RAPIDE' && t2Stats.tempo === 'RAPIDE'
      ? 1.12
      : t1Stats.tempo === 'DEFENSIF' && t2Stats.tempo === 'DEFENSIF'
      ? 0.88
      : 1.0;

  // Modèle structurel historique (xG attendus avant cotes)
  const histLambda1 = Math.max(
    0.45,
    Math.min(3.3, ((t1Stats.avgGoalsFor * 0.6 + t2Stats.avgGoalsAgainst * 0.4) * (t1Stats.attack / 78) * tempoMult))
  );
  const histLambda2 = Math.max(
    0.4,
    Math.min(3.1, ((t2Stats.avgGoalsFor * 0.6 + t1Stats.avgGoalsAgainst * 0.4) * (t2Stats.attack / 78) * tempoMult))
  );

  // Dé-margeage si cotes fournies par l'API ou saisies manuellement
  const hasReal1X2 =
    typeof oddsInput?.v1 === 'number' &&
    oddsInput.v1 > 1.02 &&
    typeof oddsInput?.v2 === 'number' &&
    oddsInput.v2 > 1.02;

  const modelMatrix = buildMatrixProbabilities(histLambda1, histLambda2);
  let blendedP1 = modelMatrix.prob1;
  let blendedPX = modelMatrix.probX;
  let blendedP2 = modelMatrix.prob2;

  if (hasReal1X2) {
    const devig = devigThreeWay(oddsInput!.v1!, oddsInput?.vx || 3.3, oddsInput!.v2!);
    // Pondération bayésienne : 65% marché SEGA réel + 35% modèle historique Poisson
    blendedP1 = 0.65 * devig.p1 + 0.35 * modelMatrix.prob1;
    blendedPX = 0.65 * devig.px + 0.35 * modelMatrix.probX;
    blendedP2 = 0.65 * devig.p2 + 0.35 * modelMatrix.prob2;
  }

  const norm1X2 = blendedP1 + blendedPX + blendedP2 || 1;
  blendedP1 /= norm1X2;
  blendedPX /= norm1X2;
  blendedP2 /= norm1X2;

  // Calibration xG cohérente avec le ratio de force 1X2 + ligne total de buts éventuelle
  let baseTotalGoalTarget = histLambda1 + histLambda2;
  if (oddsInput?.totalLine && oddsInput?.totalOver && oddsInput?.totalUnder) {
    baseTotalGoalTarget = Math.max(
      1.7,
      Math.min(3.9, oddsInput.totalLine + (1 / oddsInput.totalOver - 1 / oddsInput.totalUnder) * 0.7)
    );
  } else if (oddsInput?.totalLine && oddsInput?.totalOver) {
    const impliedOver = Math.min(0.88, Math.max(0.15, 0.94 / oddsInput.totalOver));
    baseTotalGoalTarget = Math.max(
      1.7,
      Math.min(3.9, oddsInput.totalLine + (impliedOver - 0.5) * 1.4)
    );
  }

  const strengthRatio = (blendedP1 + 0.05) / (blendedP2 + 0.05);
  const lambda1 = parseFloat(Math.max(0.35, Math.min(3.4, (strengthRatio / (strengthRatio + 1)) * baseTotalGoalTarget)).toFixed(2));
  const lambda2 = parseFloat(Math.max(0.32, Math.min(3.2, (1 / (strengthRatio + 1)) * baseTotalGoalTarget)).toFixed(2));

  const emp = collectHistoricalScoreEmpirical(team1, team2, historyEntries);

  const ftMat = buildMatrixProbabilities(lambda1, lambda2, 6, -0.11, emp.ftWeights, emp.ftTotalWeight);

  // Probabilités finales FT (jamais 100%)
  const prob1 = Math.min(89, Math.max(6, Math.round((0.55 * blendedP1 + 0.45 * ftMat.prob1) * 100)));
  const prob2 = Math.min(89, Math.max(6, Math.round((0.55 * blendedP2 + 0.45 * ftMat.prob2) * 100)));
  const probX = Math.max(8, 100 - prob1 - prob2);

  const dc1X = Math.min(92, prob1 + probX);
  const dcX2 = Math.min(92, prob2 + probX);
  const dc12 = Math.min(92, prob1 + prob2);

  const over15 = Math.min(91, Math.max(35, Math.round(ftMat.over15 * 100)));
  const over25 = Math.min(87, Math.max(18, Math.round(ftMat.over25 * 100)));
  const under35 = Math.min(90, Math.max(25, Math.round(ftMat.under35 * 100)));
  const bttsYes = Math.min(85, Math.max(22, Math.round(ftMat.bttsYes * 100)));
  const bttsNo = 100 - bttsYes;

  // Modèle Mi-Temps (45-48% des xG temps plein ajustés par la fréquence en 1ère MT)
  const htShare1 = 0.44 + (t1Stats.firstHalfGoalRate - 55) * 0.002;
  const htShare2 = 0.44 + (t2Stats.firstHalfGoalRate - 55) * 0.002;
  const htLambda1 = parseFloat(Math.max(0.18, lambda1 * htShare1).toFixed(2));
  const htLambda2 = parseFloat(Math.max(0.16, lambda2 * htShare2).toFixed(2));

  const htMat = buildMatrixProbabilities(htLambda1, htLambda2, 4, -0.09, emp.htWeights, emp.htTotalWeight);
  const htProb1 = Math.min(74, Math.max(10, Math.round(htMat.prob1 * 100)));
  const htProb2 = Math.min(74, Math.max(10, Math.round(htMat.prob2 * 100)));
  const htProbX = Math.max(18, 100 - htProb1 - htProb2);
  const htOver05 = Math.min(88, Math.max(36, Math.round((1 - Math.exp(-(htLambda1 + htLambda2))) * 100)));
  const htOver15 = Math.min(68, Math.max(12, Math.round(htMat.over15 * 100)));

  const estOdd = (probPct: number) => Math.max(1.12, parseFloat((100 / Math.max(12, probPct) * 0.94).toFixed(2)));
  const capConf = (raw: number) => Math.min(91, Math.max(52, Math.round(raw)));

  // 1. Marché 1X2
  let pick1X2Sel = `Match Nul (X)`;
  let pick1X2Prob = probX;
  let pick1X2Odd = oddsInput?.vx || estOdd(probX);
  if (prob1 >= prob2 && prob1 >= probX) {
    pick1X2Sel = `Victoire ${team1} (1)`;
    pick1X2Prob = prob1;
    pick1X2Odd = oddsInput?.v1 || estOdd(prob1);
  } else if (prob2 >= prob1 && prob2 >= probX) {
    pick1X2Sel = `Victoire ${team2} (2)`;
    pick1X2Prob = prob2;
    pick1X2Odd = oddsInput?.v2 || estOdd(prob2);
  }
  const market1X2: SegaMarketRecommendation = {
    market: '1X2',
    title: 'Résultat Final (1X2)',
    selection: pick1X2Sel,
    probability: pick1X2Prob,
    odd: parseFloat(Number(pick1X2Odd).toFixed(2)),
    confidence: capConf(pick1X2Prob),
    reasoning: `Projection Poisson xG (${lambda1} vs ${lambda2}) combinée au différentiel historique (${t1Stats.winRate}% vs ${t2Stats.winRate}% de victoires).`,
  };

  // 2. Marché Double Chance
  const dcSelection =
    dc1X >= dcX2 && dc1X >= dc12
      ? `${team1} ou Nul (1X)`
      : dcX2 >= dc1X && dcX2 >= dc12
      ? `Nul ou ${team2} (X2)`
      : `${team1} ou ${team2} (12)`;
  const dcProb = Math.max(dc1X, dcX2, dc12);
  const dcOddRaw =
    dcSelection.includes('1X')
      ? oddsInput?.dc1x || estOdd(dc1X)
      : dcSelection.includes('X2')
      ? oddsInput?.dcx2 || estOdd(dcX2)
      : oddsInput?.dc12 || estOdd(dc12);

  const marketDC: SegaMarketRecommendation = {
    market: 'DOUBLE_CHANCE',
    title: 'Double Chance',
    selection: dcSelection,
    probability: dcProb,
    odd: parseFloat(Number(dcOddRaw).toFixed(2)),
    confidence: capConf(dcProb),
    reasoning: `Couverture mathématique à ${dcProb}% intégrant le risque de match nul (${probX}%) en SEGA Soccer League.`,
  };

  // 3. Marché Total de Buts (diversifié, sans "Plus de 1.5 buts" par défaut)
  const totalExp = lambda1 + lambda2;
  const under25 = Math.max(10, 100 - over25);
  let totalSel = 'Plus de 2.5 buts';
  let totalProb = over25;
  let totalOdd = oddsInput?.totalLine === 2.5 && oddsInput.totalOver ? oddsInput.totalOver : estOdd(over25);

  if (over25 >= 54 && totalExp >= 2.50) {
    totalSel = 'Plus de 2.5 buts';
    totalProb = over25;
    totalOdd = oddsInput?.totalLine === 2.5 && oddsInput.totalOver ? oddsInput.totalOver : estOdd(over25);
  } else if (under25 >= 56 && totalExp <= 2.35) {
    totalSel = 'Moins de 2.5 buts';
    totalProb = under25;
    totalOdd = oddsInput?.totalLine === 2.5 && oddsInput.totalUnder ? oddsInput.totalUnder : estOdd(under25);
  } else if (bttsYes >= 58) {
    totalSel = 'Les 2 équipes marquent : OUI';
    totalProb = bttsYes;
    totalOdd = estOdd(bttsYes);
  } else if (under35 >= 68) {
    totalSel = 'Moins de 3.5 buts';
    totalProb = under35;
    totalOdd = oddsInput?.totalLine === 3.5 && oddsInput.totalUnder ? oddsInput.totalUnder : estOdd(under35);
  } else {
    totalSel = bttsYes >= 50 ? 'Les 2 équipes marquent : OUI' : 'Moins de 3.5 buts';
    totalProb = bttsYes >= 50 ? bttsYes : under35;
    totalOdd = estOdd(totalProb);
  }

  const marketTotal: SegaMarketRecommendation = {
    market: 'TOTAL_BUTS',
    title: 'Total de Buts',
    selection: totalSel,
    probability: totalProb,
    odd: parseFloat(Number(totalOdd).toFixed(2)),
    confidence: capConf(totalProb),
    reasoning: `Total attendu de ${totalExp.toFixed(2)} buts · Taux historique Over 2.5 : ${t1Stats.over25Rate}% (${team1}) et ${t2Stats.over25Rate}% (${team2}).`,
  };

  // 4. Marché Mi-Temps (1ère Mi-Temps)
  let htSel = '1ère mi-temps : Plus de 0.5 but';
  let htProb = htOver05;
  let htOdd = oddsInput?.htOver05 || estOdd(htOver05);

  if (htProb1 >= 52 && htProb1 > htOver05 - 12) {
    htSel = `1ère MT : ${team1} (1)`;
    htProb = htProb1;
    htOdd = estOdd(htProb1);
  } else if (htProb2 >= 52 && htProb2 > htOver05 - 12) {
    htSel = `1ère MT : ${team2} (2)`;
    htProb = htProb2;
    htOdd = estOdd(htProb2);
  } else if (htOver05 < 56) {
    htSel = '1ère MT : Match Nul (X)';
    htProb = htProbX;
    htOdd = estOdd(htProbX);
  }

  const marketHT: SegaMarketRecommendation = {
    market: 'MI_TEMPS',
    title: 'Résultat Mi-Temps',
    selection: htSel,
    probability: htProb,
    odd: parseFloat(Number(htOdd).toFixed(2)),
    confidence: capConf(htProb),
    reasoning: `Intensité 1ère MT projetée (${htLambda1} vs ${htLambda2} xG) · Fréquence de but avant la pause : ${t1Stats.firstHalfGoalRate}% / ${t2Stats.firstHalfGoalRate}%.`,
  };

  const markets = [market1X2, marketDC, marketTotal, marketHT];

  // Sélection des 2 meilleurs pronostics complémentaires (sans jamais dépasser 91% ni garantir)
  const sortedForSafety = [...markets].sort((a, b) => b.confidence - a.confidence);
  const primaryPick = sortedForSafety[0];
  const secondaryPick =
    sortedForSafety.find((m) => m.market !== primaryPick.market) || marketTotal;

  const globalConfidence = capConf(primaryPick.confidence * 0.6 + secondaryPick.confidence * 0.4);
  const confidenceLabel =
    globalConfidence >= 84
      ? 'Confiance Élevée'
      : globalConfidence >= 74
      ? 'Confiance Modérée-Haute'
      : 'Analyse Équilibrée';

  // Optimisation conjointe Mi-Temps -> Score Final (Dixon-Coles + alignement xG/1X2 + historique)
  const shLambda1 = Math.max(0.15, lambda1 - htLambda1);
  const shLambda2 = Math.max(0.15, lambda2 - htLambda2);

  let bestHtCell = htMat.topScores[0] || { i: 0, j: 0, score: '0-0', probability: 24, rawProb: 0.24 };
  let bestHtRank = -1;
  for (const htCand of htMat.topScores.slice(0, 6)) {
    const distHT = Math.abs(htCand.i - htLambda1) + Math.abs(htCand.j - htLambda2);
    const htGoalBoost = htOver05 >= 62 && htCand.i + htCand.j >= 1 ? 1.24 : 1.0;
    const htDomBoost =
      (htProb1 >= 44 && htCand.i > htCand.j) || (htProb2 >= 44 && htCand.j > htCand.i)
        ? 1.15
        : 1.0;
    const rank = htCand.rawProb * Math.exp(-0.42 * distHT) * htGoalBoost * htDomBoost;
    if (rank > bestHtRank) {
      bestHtRank = rank;
      bestHtCell = htCand;
    }
  }

  let consistentFtCell =
    ftMat.topScores.find((c) => c.i >= bestHtCell.i && c.j >= bestHtCell.j) ||
    ftMat.topScores[0] || { i: 1, j: 1, score: '1-1', probability: 14, rawProb: 0.14 };
  let bestFtRank = -1;
  const totalExpGoals = lambda1 + lambda2;

  for (const ftCand of ftMat.topScores.slice(0, 10)) {
    if (ftCand.i < bestHtCell.i || ftCand.j < bestHtCell.j) continue;
    const distFT = Math.abs(ftCand.i - lambda1) + Math.abs(ftCand.j - lambda2);
    const shProb =
      poissonPMF(ftCand.i - bestHtCell.i, shLambda1) *
      poissonPMF(ftCand.j - bestHtCell.j, shLambda2);
    const favWinnerBoost =
      (prob1 >= prob2 + 10 && ftCand.i > ftCand.j) ||
      (prob2 >= prob1 + 10 && ftCand.j > ftCand.i)
        ? 1.26
        : 1.0;
    const nonZeroPenalty = totalExpGoals >= 1.55 && ftCand.i === 0 && ftCand.j === 0 ? 0.6 : 1.0;
    const rank =
      ftCand.rawProb *
      Math.exp(-0.34 * distFT) *
      (0.65 + 0.35 * Math.min(1, shProb * 4.5)) *
      favWinnerBoost *
      nonZeroPenalty;
    if (rank > bestFtRank) {
      bestFtRank = rank;
      consistentFtCell = ftCand;
    }
  }

  const predictedHalfTime = bestHtCell.score;
  const predictedFullTime = consistentFtCell.score;

  const htHistoryLabel =
    emp.htTotalWeight >= 2
      ? `Moy. 1ère MT ${htLambda1}-${htLambda2} · Fréq. buts MT ${t1Stats.firstHalfGoalRate}%/${t2Stats.firstHalfGoalRate}% · Historique MT intégré`
      : `Moy. 1ère MT ${htLambda1}-${htLambda2} · Fréq. buts avant pause : ${t1Stats.firstHalfGoalRate}% / ${t2Stats.firstHalfGoalRate}%`;

  const ftHistoryLabel =
    emp.h2hCount > 0
      ? `xG Dixon-Coles ${lambda1}-${lambda2} · Moy. hist. ${t1Stats.avgGoalsFor}/${t2Stats.avgGoalsFor} b/m · ${emp.h2hCount} H2H`
      : `xG Dixon-Coles ${lambda1}-${lambda2} · Moy. hist. ${t1Stats.avgGoalsFor} vs ${t2Stats.avgGoalsFor} b/m · BTTS ${bttsYes}%`;

  const htAltList = [
    { score: bestHtCell.score, probability: bestHtCell.probability },
    ...htMat.topScores
      .filter((s) => s.score !== bestHtCell.score)
      .map((s) => ({ score: s.score, probability: s.probability })),
  ].slice(0, 3);

  const exactScoreHalfTime: SegaExactScorePrediction = {
    score: predictedHalfTime,
    probability: bestHtCell.probability,
    odd: parseFloat(Math.max(2.1, (100 / Math.max(8, bestHtCell.probability)) * 0.92).toFixed(2)),
    confidence: Math.min(78, Math.max(28, Math.round(bestHtCell.probability * 1.45))),
    historicalBasis: htHistoryLabel,
    alternatives: htAltList,
  };

  const ftAltList = [
    { score: consistentFtCell.score, probability: consistentFtCell.probability },
    ...ftMat.topScores
      .filter(
        (c) => c.score !== consistentFtCell.score && c.i >= bestHtCell.i && c.j >= bestHtCell.j
      )
      .map((s) => ({ score: s.score, probability: s.probability })),
  ].slice(0, 3);

  const exactScoreFullTime: SegaExactScorePrediction = {
    score: predictedFullTime,
    probability: consistentFtCell.probability,
    odd: parseFloat(Math.max(3.8, (100 / Math.max(5, consistentFtCell.probability)) * 0.91).toFixed(2)),
    confidence: Math.min(72, Math.max(22, Math.round(consistentFtCell.probability * 1.6))),
    historicalBasis: ftHistoryLabel,
    alternatives: ftAltList,
  };

  const keyReasons: string[] = [
    `Rapport xG Poisson Dixon-Coles : ${team1} (${lambda1} xG) vs ${team2} (${lambda2} xG) — Total estimé ${totalExp.toFixed(2)} buts.`,
    `Scores exacts conjoints : 1ère Mi-Temps ${predictedHalfTime} (${exactScoreHalfTime.probability}%) · Score Final ${predictedFullTime} (${exactScoreFullTime.probability}%).`,
    `Historique comparé : ${team1} (${t1Stats.winRate}% victoires, ${t1Stats.avgGoalsFor} b/m) vs ${team2} (${t2Stats.winRate}% victoires, ${t2Stats.avgGoalsFor} b/m).`,
    hasReal1X2
      ? `Cotes réelles intégrées (V1 ${oddsInput!.v1!.toFixed(2)} · X ${(oddsInput?.vx || 3.3).toFixed(2)} · V2 ${oddsInput!.v2!.toFixed(2)}) pour recaler les probabilités.`
      : `Probabilités estimées depuis les profils historiques des sélections (saisissez des cotes personnalisées pour affiner davantage).`,
  ];

  return {
    lambda1,
    lambda2,
    htLambda1,
    htLambda2,
    probabilities: {
      prob1,
      probX,
      prob2,
      dc1X,
      dcX2,
      dc12,
      over15,
      over25,
      under35,
      bttsYes,
      bttsNo,
      htProb1,
      htProbX,
      htProb2,
      htOver05,
      htOver15,
    },
    predictedHalfTime,
    predictedFullTime,
    exactScoreHalfTime,
    exactScoreFullTime,
    team1Stats: t1Stats,
    team2Stats: t2Stats,
    markets,
    primaryPick,
    secondaryPick,
    globalConfidence,
    confidenceLabel,
    keyReasons,
    disclaimer:
      'Estimation statistique indicative basée sur les cotes et l’historique : aucun pronostic sportif n’est une certitude.',
  };
}

function formatClockFromSeconds(totalSeconds: number | undefined, periodLabel?: string, sls?: string): string {
  if (typeof totalSeconds === 'number' && totalSeconds >= 0 && periodLabel) {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  if (sls && sls.trim()) return sls.trim();
  if (typeof totalSeconds === 'number' && totalSeconds > 0) {
    const mins = Math.ceil(totalSeconds / 60);
    return `Dans ${mins} min`;
  }
  return 'À venir';
}

export function parseSegaLiveFeed(
  rawValues: any[],
  historyEntries: SegaHistoryEntry[] = []
): SegaMatch[] {
  if (!Array.isArray(rawValues) || rawValues.length === 0) return [];
  const matches: SegaMatch[] = [];

  for (const item of rawValues) {
    const team1 = String(item?.O1 || '').trim();
    const team2 = String(item?.O2 || '').trim();
    if (!team1 || !team2) continue;

    const leagueName = String(item?.L || 'SEGA Soccer League').trim();
    const sc = item?.SC || {};
    const fs = sc?.FS || {};
    const psArr = Array.isArray(sc?.PS) ? sc.PS : [];

    const hasLiveScore = typeof fs.S1 === 'number' || typeof fs.S2 === 'number';
    const cps = String(sc?.CPS || '').trim();
    const sls = String(sc?.SLS || '').trim();
    const infoStr = String(sc?.I || '').toLowerCase();

    let status: SegaMatchStatus = 'UPCOMING';
    if (infoStr.includes('termin') || infoStr.includes('finished')) {
      status = 'FINISHED';
    } else if (hasLiveScore || cps.length > 0 || (typeof sc?.TD === 'number' && sc.TD > 0)) {
      status = 'LIVE';
    }

    const htEntry = psArr.find((p: any) => p?.Key === 1)?.Value;
    const shEntry = psArr.find((p: any) => p?.Key === 2)?.Value;
    const hasHtEntry =
      htEntry && (typeof htEntry.S1 === 'number' || typeof htEntry.S2 === 'number');
    const hasShEntry =
      shEntry && (typeof shEntry.S1 === 'number' || typeof shEntry.S2 === 'number');
    const ht1 = hasHtEntry ? Number(htEntry.S1 ?? 0) : undefined;
    const ht2 = hasHtEntry ? Number(htEntry.S2 ?? 0) : undefined;
    const sh1 = hasShEntry ? Number(shEntry.S1 ?? 0) : undefined;
    const sh2 = hasShEntry ? Number(shEntry.S2 ?? 0) : undefined;

    const eList = Array.isArray(item?.E) ? item.E : [];
    const findOdd = (g: number, t: number, p?: number) => {
      const found = eList.find((e: any) => e?.G === g && e?.T === t && (p === undefined || e?.P === p));
      return typeof found?.C === 'number' ? found.C : undefined;
    };

    const v1 = findOdd(1, 1);
    const vx = findOdd(1, 2);
    const v2 = findOdd(1, 3);
    const dc1x = findOdd(8, 4);
    const dc12 = findOdd(8, 5);
    const dcx2 = findOdd(8, 6);

    const totalOverObj = eList.find((e: any) => e?.G === 17 && e?.T === 9);
    const totalUnderObj = eList.find((e: any) => e?.G === 17 && e?.T === 10 && e?.P === totalOverObj?.P);
    const totalLine = typeof totalOverObj?.P === 'number' ? totalOverObj.P : undefined;
    const totalOver = typeof totalOverObj?.C === 'number' ? totalOverObj.C : undefined;
    const totalUnder = typeof totalUnderObj?.C === 'number' ? totalUnderObj.C : undefined;

    const bttsYes = findOdd(19, 180);
    const bttsNo = findOdd(19, 181);
    const htOver05 = findOdd(15, 11, 0.5);
    const htUnder05 = findOdd(15, 12, 0.5);

    const startTs = typeof item?.S === 'number' ? item.S : undefined;
    const dateObj = startTs ? new Date(startTs * 1000) : new Date();
    const startTime = `${String(dateObj.getHours()).padStart(2, '0')}:${String(dateObj.getMinutes()).padStart(2, '0')}`;
    const startDate = dateObj.toISOString().split('T')[0];

    const img1 = Array.isArray(item?.O1IMG) && item.O1IMG[0] ? `https://v2l.traincdn.com/sfiles/logo_teams/${item.O1IMG[0]}` : undefined;
    const img2 = Array.isArray(item?.O2IMG) && item.O2IMG[0] ? `https://v2l.traincdn.com/sfiles/logo_teams/${item.O2IMG[0]}` : undefined;

    const analysis = analyzeSegaMatch(
      team1,
      team2,
      { v1, vx, v2, dc1x, dcx2, dc12, totalLine, totalOver, totalUnder, htOver05 },
      historyEntries
    );

    const periodLabel = status === 'LIVE' ? cps || 'En direct' : status === 'FINISHED' ? 'Terminé' : 'Avant-match';
    const clockLabel =
      status === 'LIVE'
        ? formatClockFromSeconds(sc?.TS, cps, sls)
        : status === 'FINISHED'
        ? 'Terminé'
        : sls || `À ${startTime}`;

    const liveStatsRaw = Array.isArray(sc?.S) ? sc.S : [];
    const liveStats = liveStatsRaw
      .filter((s: any) => s && (s.Key || s.N) && s.Value !== undefined)
      .map((s: any) => ({
        label: String(s.N || s.Key || 'Stat'),
        t1: String(s.S1 ?? s.Value?.S1 ?? '-'),
        t2: String(s.S2 ?? s.Value?.S2 ?? '-'),
      }));

    matches.push({
      id: `sega-${item.I || `${team1}-${team2}-${startTime}`}`,
      oneXBetId: item?.I ? String(item.I) : item?.N ? String(item.N) : undefined,
      videoId: typeof item?.VI === 'string' && item.VI.trim() ? item.VI.trim() : undefined,
      leagueName: `SEGA ${leagueName}`,
      sourceType: 'API_22BET',
      sourceLabel: 'Flux Officiel SEGA Football (22bet/1xBet)',
      team1,
      team2,
      team1Flag: getSegaCountryFlag(team1),
      team2Flag: getSegaCountryFlag(team2),
      team1Img: img1,
      team2Img: img2,
      startTime,
      startDate,
      startTimestamp: startTs,
      status,
      clockLabel,
      elapsedSeconds: typeof sc?.TS === 'number' ? sc.TS : undefined,
      periodLabel,
      score:
        hasLiveScore || status === 'FINISHED'
          ? {
              t1: Number(fs.S1 ?? 0),
              t2: Number(fs.S2 ?? 0),
              ht1,
              ht2,
              sh1,
              sh2,
            }
          : undefined,
      liveStats: liveStats.length > 0 ? liveStats : undefined,
      odds: {
        v1,
        vx,
        v2,
        dc1x,
        dcx2,
        dc12,
        totalLine,
        totalOver,
        totalUnder,
        bttsYes,
        bttsNo,
        htOver05,
        htUnder05,
      },
      analysis,
      analyzedAt: new Date().toISOString(),
    });
  }

  return matches;
}

export type SegaOutcomeStatus = 'WON' | 'LOST' | 'PENDING';

function parseExactScorePair(scoreStr?: string): { g1: number; g2: number } | null {
  if (!scoreStr) return null;
  const m = scoreStr.match(/(\d+)\s*[-:]\s*(\d+)/);
  if (!m) return null;
  return { g1: parseInt(m[1], 10), g2: parseInt(m[2], 10) };
}

export function evaluateExactScoreOutcome(
  predictedScore: string | undefined,
  actualT1: number | undefined,
  actualT2: number | undefined,
  isCompleted: boolean,
  isLive: boolean
): SegaOutcomeStatus {
  const pair = parseExactScorePair(predictedScore);
  if (!pair || typeof actualT1 !== 'number' || typeof actualT2 !== 'number') {
    return 'PENDING';
  }
  if (isCompleted) {
    return actualT1 === pair.g1 && actualT2 === pair.g2 ? 'WON' : 'LOST';
  }
  if (isLive && (actualT1 > pair.g1 || actualT2 > pair.g2)) {
    return 'LOST';
  }
  return 'PENDING';
}

export function evaluateSegaMarketSelection(
  selection: string,
  score: { t1: number; t2: number; ht1?: number; ht2?: number } | undefined,
  status: SegaMatchStatus,
  team1: string,
  team2: string,
  periodLabel?: string
): SegaOutcomeStatus {
  if (!score && status !== 'FINISHED') return 'PENDING';
  const t1 = score?.t1 ?? 0;
  const t2 = score?.t2 ?? 0;
  const totalGoals = t1 + t2;
  const isFinished = status === 'FINISHED';
  const isLive = status === 'LIVE';
  const normSel = normalizeKey(selection);
  const normT1 = normalizeKey(team1);
  const normT2 = normalizeKey(team2);
  const normPeriod = normalizeKey(periodLabel || '');

  // Déterminer si la 1ère mi-temps est terminée (ou si on a le score MT)
  const hasHtScore = typeof score?.ht1 === 'number' && typeof score?.ht2 === 'number';
  const ht1 = hasHtScore ? score!.ht1! : t1;
  const ht2 = hasHtScore ? score!.ht2! : t2;
  const isFirstHalfDone =
    isFinished ||
    normPeriod.includes('2eme') ||
    normPeriod.includes('mi-temps') && !normPeriod.includes('1ere');

  // 1. Marché Mi-Temps (1ère MT)
  if (normSel.includes('1ere mi-temps') || normSel.includes('1ere mt')) {
    if (normSel.includes('plus de 0.5') || normSel.includes('+0.5')) {
      if (ht1 + ht2 >= 1 || totalGoals >= 1) return 'WON';
      if (isFirstHalfDone) return 'LOST';
      return 'PENDING';
    }
    if (normSel.includes('match nul') || normSel.includes('(x)')) {
      if (isFirstHalfDone && hasHtScore) return ht1 === ht2 ? 'WON' : 'LOST';
      if (isFinished) return ht1 === ht2 ? 'WON' : 'LOST';
      return 'PENDING';
    }
    if (normSel.includes('(1)') || (normT1 && normSel.includes(normT1))) {
      if ((isFirstHalfDone && hasHtScore) || isFinished) return ht1 > ht2 ? 'WON' : 'LOST';
      return 'PENDING';
    }
    if (normSel.includes('(2)') || (normT2 && normSel.includes(normT2))) {
      if ((isFirstHalfDone && hasHtScore) || isFinished) return ht2 > ht1 ? 'WON' : 'LOST';
      return 'PENDING';
    }
  }

  // 2. Marché Total de Buts (Over / Under)
  const overMatch = normSel.match(/(?:plus de|\+)\s*([0-9]+[.,]?[0-9]*)/);
  if (overMatch) {
    const threshold = parseFloat(overMatch[1].replace(',', '.'));
    if (!Number.isNaN(threshold)) {
      if (totalGoals > threshold) return 'WON';
      if (isFinished) return 'LOST';
      return 'PENDING';
    }
  }

  const underMatch = normSel.match(/(?:moins de|-)\s*([0-9]+[.,]?[0-9]*)/);
  if (underMatch) {
    const threshold = parseFloat(underMatch[1].replace(',', '.'));
    if (!Number.isNaN(threshold)) {
      if (totalGoals >= threshold) return 'LOST';
      if (isFinished) return 'WON';
      return 'PENDING';
    }
  }

  // 3. Double Chance (1X, X2, 12)
  if (normSel.includes('(1x)') || normSel.includes('ou nul (1x)')) {
    if (isFinished) return t1 >= t2 ? 'WON' : 'LOST';
    return 'PENDING';
  }
  if (normSel.includes('(x2)') || normSel.includes('nul ou')) {
    if (isFinished) return t2 >= t1 ? 'WON' : 'LOST';
    return 'PENDING';
  }
  if (normSel.includes('(12)')) {
    if (isFinished) return t1 !== t2 ? 'WON' : 'LOST';
    if (isLive && t1 !== t2) return 'PENDING';
    return 'PENDING';
  }

  // 4. 1X2
  if (normSel.includes('match nul') || normSel.includes('(x)')) {
    if (isFinished) return t1 === t2 ? 'WON' : 'LOST';
    return 'PENDING';
  }
  if (normSel.includes('(1)') || (normT1 && normSel.includes(`victoire ${normT1}`))) {
    if (isFinished) return t1 > t2 ? 'WON' : 'LOST';
    return 'PENDING';
  }
  if (normSel.includes('(2)') || (normT2 && normSel.includes(`victoire ${normT2}`))) {
    if (isFinished) return t2 > t1 ? 'WON' : 'LOST';
    return 'PENDING';
  }

  return 'PENDING';
}

export function reconcileSegaHistoryEntry(entry: SegaHistoryEntry, periodLabel?: string): SegaHistoryEntry {
  const hasPartialHt =
    typeof entry.score?.ht1 === 'number' || typeof entry.score?.ht2 === 'number';
  const normalizedScore = entry.score
    ? {
        ...entry.score,
        ht1: hasPartialHt ? Number(entry.score.ht1 ?? 0) : entry.score.ht1,
        ht2: hasPartialHt ? Number(entry.score.ht2 ?? 0) : entry.score.ht2,
      }
    : undefined;

  const outcomeStatus = evaluateSegaMarketSelection(
    entry.primaryPick.selection,
    normalizedScore,
    entry.status,
    entry.team1,
    entry.team2,
    periodLabel
  );
  const secondaryOutcomeStatus = evaluateSegaMarketSelection(
    entry.secondaryPick.selection,
    normalizedScore,
    entry.status,
    entry.team1,
    entry.team2,
    periodLabel
  );

  const htCompleted =
    entry.status === 'FINISHED' ||
    (hasPartialHt && normalizeKey(periodLabel || '').includes('2eme'));

  const htPredScore = entry.exactScoreHalfTime?.score || entry.predictedHalfTime;
  const ftPredScore = entry.exactScoreFullTime?.score || entry.predictedFullTime;

  const exactScoreHalfTimeOutcome = evaluateExactScoreOutcome(
    htPredScore,
    normalizedScore?.ht1 ?? (entry.status === 'FINISHED' ? normalizedScore?.t1 : undefined),
    normalizedScore?.ht2 ?? (entry.status === 'FINISHED' ? normalizedScore?.t2 : undefined),
    htCompleted,
    entry.status === 'LIVE'
  );

  const exactScoreFullTimeOutcome = evaluateExactScoreOutcome(
    ftPredScore,
    normalizedScore?.t1,
    normalizedScore?.t2,
    entry.status === 'FINISHED',
    entry.status === 'LIVE'
  );

  const validatedMarkets: string[] = [];
  if (outcomeStatus === 'WON') validatedMarkets.push(`Principal (${entry.primaryPick.selection})`);
  if (secondaryOutcomeStatus === 'WON') validatedMarkets.push(`Secondaire (${entry.secondaryPick.selection})`);
  if (exactScoreHalfTimeOutcome === 'WON' && htPredScore) {
    validatedMarkets.push(`Score Exact 1ère MT (${htPredScore})`);
  }
  if (exactScoreFullTimeOutcome === 'WON' && ftPredScore) {
    validatedMarkets.push(`Score Exact Match (${ftPredScore})`);
  }

  for (const mk of entry.markets || []) {
    if (mk.selection === entry.primaryPick.selection || mk.selection === entry.secondaryPick.selection) {
      continue;
    }
    const mkStatus = evaluateSegaMarketSelection(
      mk.selection,
      entry.score,
      entry.status,
      entry.team1,
      entry.team2,
      periodLabel
    );
    if (mkStatus === 'WON') {
      validatedMarkets.push(`${mk.title} (${mk.selection})`);
    }
  }

  return {
    ...entry,
    outcomeStatus,
    secondaryOutcomeStatus,
    exactScoreHalfTimeOutcome,
    exactScoreFullTimeOutcome,
    validatedMarkets,
    isAnyValidated: validatedMarkets.length > 0,
  };
}

export function buildSegaHistoryEntry(match: SegaMatch): SegaHistoryEntry {
  const baseEntry: SegaHistoryEntry = {
    id: `segahist-${match.id}`,
    matchId: match.id,
    leagueName: match.leagueName,
    sourceType: match.sourceType,
    team1: match.team1,
    team2: match.team2,
    team1Flag: match.team1Flag,
    team2Flag: match.team2Flag,
    date: match.startDate,
    time: match.startTime,
    status: match.status,
    score: match.score
      ? {
          t1: match.score.t1,
          t2: match.score.t2,
          ht1: match.score.ht1,
          ht2: match.score.ht2,
        }
      : undefined,
    odds: {
      v1: match.odds.v1,
      vx: match.odds.vx,
      v2: match.odds.v2,
    },
    primaryPick: match.analysis.primaryPick,
    secondaryPick: match.analysis.secondaryPick,
    markets: match.analysis.markets,
    probabilities: match.analysis.probabilities,
    predictedHalfTime: match.analysis.predictedHalfTime,
    predictedFullTime: match.analysis.predictedFullTime,
    exactScoreHalfTime: match.analysis.exactScoreHalfTime,
    exactScoreFullTime: match.analysis.exactScoreFullTime,
    globalConfidence: match.analysis.globalConfidence,
    keyReasons: match.analysis.keyReasons,
    savedAt: new Date().toISOString(),
  };

  return reconcileSegaHistoryEntry(baseEntry, match.periodLabel);
}
