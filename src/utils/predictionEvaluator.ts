/**
 * Évaluateur universel de validation de prédictions (Football Réel & FIFA)
 * Détermine si un pronostic est VALIDÉ ✅, PERDU ❌ ou EN COURS ⏳
 */

export interface PredictionOutcome {
  status: 'WON' | 'LOST' | 'PENDING';
  badgeLabel: string;
  badgeShortLabel: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  isEarlyWin?: boolean;
  explanation: string;
}

export function evaluatePredictionOutcome(
  predictionTip: string,
  score?: { t1: number; t2: number },
  isFinished: boolean = false,
  isLive: boolean = false,
  team1Name?: string,
  team2Name?: string
): PredictionOutcome | null {
  if (!score && !isFinished) return null;

  const t1 = score?.t1 ?? 0;
  const t2 = score?.t2 ?? 0;
  const totalGoals = t1 + t2;
  const rawTip = (predictionTip || '').trim();
  const lower = rawTip.toLowerCase();

  // 0. MARCHÉ COMBO MODERNE (1X / X2 & Total Buts, BTTS & Over, etc.)
  if (lower.includes('&') || lower.includes('combo')) {
    if (lower.includes('1x') && (lower.includes('1.5') || lower.includes('+1.5'))) {
      if (isFinished) {
        const won = t1 >= t2 && totalGoals > 1.5;
        return {
          status: won ? 'WON' : 'LOST',
          badgeLabel: won ? 'VALIDÉ ✅' : 'PERDU ❌',
          badgeShortLabel: won ? '✅ Gagné' : '❌ Perdu',
          badgeBg: won ? 'bg-emerald-600 text-white shadow-emerald-500/20' : 'bg-rose-600 text-white shadow-rose-500/20',
          badgeText: won ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300',
          badgeBorder: won ? 'border-emerald-500' : 'border-rose-500',
          explanation: won ? `Combo validé : 1X et ${totalGoals} buts (>1.5)` : `Combo non validé (${t1}-${t2})`
        };
      }
    }
    if (lower.includes('x2') && (lower.includes('1.5') || lower.includes('+1.5'))) {
      if (isFinished) {
        const won = t2 >= t1 && totalGoals > 1.5;
        return {
          status: won ? 'WON' : 'LOST',
          badgeLabel: won ? 'VALIDÉ ✅' : 'PERDU ❌',
          badgeShortLabel: won ? '✅ Gagné' : '❌ Perdu',
          badgeBg: won ? 'bg-emerald-600 text-white shadow-emerald-500/20' : 'bg-rose-600 text-white shadow-rose-500/20',
          badgeText: won ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300',
          badgeBorder: won ? 'border-emerald-500' : 'border-rose-500',
          explanation: won ? `Combo validé : X2 et ${totalGoals} buts (>1.5)` : `Combo non validé (${t1}-${t2})`
        };
      }
    }
    if ((lower.includes('marquent') || lower.includes('btts')) && (lower.includes('2.5') || lower.includes('+2.5'))) {
      if (isFinished) {
        const won = t1 > 0 && t2 > 0 && totalGoals > 2.5;
        return {
          status: won ? 'WON' : 'LOST',
          badgeLabel: won ? 'VALIDÉ ✅' : 'PERDU ❌',
          badgeShortLabel: won ? '✅ Gagné' : '❌ Perdu',
          badgeBg: won ? 'bg-emerald-600 text-white shadow-emerald-500/20' : 'bg-rose-600 text-white shadow-rose-500/20',
          badgeText: won ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300',
          badgeBorder: won ? 'border-emerald-500' : 'border-rose-500',
          explanation: won ? `Combo validé : BTTS et ${totalGoals} buts (>2.5)` : `Combo non validé (${t1}-${t2})`
        };
      }
    }
  }

  // 0.1 MARCHÉ MULTI-BUTS (Ex: 2 à 4 buts)
  if (lower.includes('multi-but') || lower.includes('2 à 4') || lower.includes('2-4 buts')) {
    if (isFinished) {
      const won = totalGoals >= 2 && totalGoals <= 4;
      return {
        status: won ? 'WON' : 'LOST',
        badgeLabel: won ? 'VALIDÉ ✅' : 'PERDU ❌',
        badgeShortLabel: won ? '✅ Gagné' : '❌ Perdu',
        badgeBg: won ? 'bg-emerald-600 text-white shadow-emerald-500/20' : 'bg-rose-600 text-white shadow-rose-500/20',
        badgeText: won ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300',
        badgeBorder: won ? 'border-emerald-500' : 'border-rose-500',
        explanation: won ? `Multi-buts validé : ${totalGoals} buts marqués (entre 2 et 4)` : `Hors créneau multi-buts (${totalGoals} buts)`
      };
    }
  }

  // 0.2 MARCHÉ 1ÈRE MI-TEMPS : PLUS DE 0.5 BUT
  if (lower.includes('1ère mi-temps') || lower.includes('première mi-temps') || lower.includes('mi-temps : +0.5')) {
    if (totalGoals >= 1) {
      return {
        status: 'WON',
        badgeLabel: 'VALIDÉ ✅',
        badgeShortLabel: '✅ Validé',
        badgeBg: 'bg-emerald-600 text-white shadow-emerald-500/25',
        badgeText: 'text-emerald-700 dark:text-emerald-300',
        badgeBorder: 'border-emerald-500',
        explanation: `Au moins un but marqué (${totalGoals} buts au total)`
      };
    }
    if (isFinished) {
      return {
        status: 'LOST',
        badgeLabel: 'PERDU ❌',
        badgeShortLabel: '❌ Perdu',
        badgeBg: 'bg-rose-600 text-white',
        badgeText: 'text-rose-700 dark:text-rose-300',
        badgeBorder: 'border-rose-500',
        explanation: `Aucun but marqué (0-0)`
      };
    }
  }

  // 1. MARCHÉ 1X2 : VICTOIRE (1), (2), (X) / NUL
  const isTipTeam1Win =
    lower.includes('(1)') ||
    lower.startsWith('victoire 1') ||
    lower.includes('victoire domicile') ||
    (team1Name && lower.includes(team1Name.toLowerCase()) && lower.includes('victoire'));

  if (isTipTeam1Win) {
    if (isFinished) {
      const won = t1 > t2;
      return {
        status: won ? 'WON' : 'LOST',
        badgeLabel: won ? 'VALIDÉ ✅' : 'PERDU ❌',
        badgeShortLabel: won ? '✅ Gagné' : '❌ Perdu',
        badgeBg: won ? 'bg-emerald-600 text-white shadow-emerald-500/20' : 'bg-rose-600 text-white shadow-rose-500/20',
        badgeText: won ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300',
        badgeBorder: won ? 'border-emerald-500 dark:border-emerald-600' : 'border-rose-500 dark:border-rose-600',
        explanation: won
          ? `Victoire validée (${t1} - ${t2})`
          : `Victoire non réalisée (${t1} - ${t2})`
      };
    }
    if (isLive) {
      return {
        status: 'PENDING',
        badgeLabel: 'EN DIRECT 🔴',
        badgeShortLabel: 'En direct',
        badgeBg: 'bg-blue-600 text-white',
        badgeText: 'text-blue-700 dark:text-blue-300',
        badgeBorder: 'border-blue-500',
        explanation: `Score en cours : ${t1} - ${t2}`
      };
    }
  }

  const isTipTeam2Win =
    lower.includes('(2)') ||
    lower.startsWith('victoire 2') ||
    lower.includes('victoire extérieur') ||
    (team2Name && lower.includes(team2Name.toLowerCase()) && lower.includes('victoire'));

  if (isTipTeam2Win) {
    if (isFinished) {
      const won = t2 > t1;
      return {
        status: won ? 'WON' : 'LOST',
        badgeLabel: won ? 'VALIDÉ ✅' : 'PERDU ❌',
        badgeShortLabel: won ? '✅ Gagné' : '❌ Perdu',
        badgeBg: won ? 'bg-emerald-600 text-white shadow-emerald-500/20' : 'bg-rose-600 text-white shadow-rose-500/20',
        badgeText: won ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300',
        badgeBorder: won ? 'border-emerald-500 dark:border-emerald-600' : 'border-rose-500 dark:border-rose-600',
        explanation: won
          ? `Victoire validée (${t1} - ${t2})`
          : `Victoire non réalisée (${t1} - ${t2})`
      };
    }
    if (isLive) {
      return {
        status: 'PENDING',
        badgeLabel: 'EN DIRECT 🔴',
        badgeShortLabel: 'En direct',
        badgeBg: 'bg-blue-600 text-white',
        badgeText: 'text-blue-700 dark:text-blue-300',
        badgeBorder: 'border-blue-500',
        explanation: `Score en cours : ${t1} - ${t2}`
      };
    }
  }

  // Match nul
  if (lower.includes('match nul') || lower.includes('(x)') || lower === 'nul') {
    if (isFinished) {
      const won = t1 === t2;
      return {
        status: won ? 'WON' : 'LOST',
        badgeLabel: won ? 'VALIDÉ ✅' : 'PERDU ❌',
        badgeShortLabel: won ? '✅ Gagné' : '❌ Perdu',
        badgeBg: won ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white',
        badgeText: won ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300',
        badgeBorder: won ? 'border-emerald-500' : 'border-rose-500',
        explanation: won ? `Match nul validé (${t1} - ${t2})` : `Score non nul (${t1} - ${t2})`
      };
    }
  }

  // 2. DOUBLE CHANCE : 1X, X2, 2X
  if (lower.includes('1x')) {
    if (isFinished) {
      const won = t1 >= t2;
      return {
        status: won ? 'WON' : 'LOST',
        badgeLabel: won ? 'VALIDÉ ✅' : 'PERDU ❌',
        badgeShortLabel: won ? '✅ Gagné' : '❌ Perdu',
        badgeBg: won ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white',
        badgeText: won ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300',
        badgeBorder: won ? 'border-emerald-500' : 'border-rose-500',
        explanation: won ? `Double chance 1X validée (${t1} - ${t2})` : `Défaite (${t1} - ${t2})`
      };
    }
  }

  if (lower.includes('x2') || lower.includes('2x')) {
    if (isFinished) {
      const won = t2 >= t1;
      return {
        status: won ? 'WON' : 'LOST',
        badgeLabel: won ? 'VALIDÉ ✅' : 'PERDU ❌',
        badgeShortLabel: won ? '✅ Gagné' : '❌ Perdu',
        badgeBg: won ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white',
        badgeText: won ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300',
        badgeBorder: won ? 'border-emerald-500' : 'border-rose-500',
        explanation: won ? `Double chance X2 validée (${t1} - ${t2})` : `Défaite (${t1} - ${t2})`
      };
    }
  }

  if (lower.includes('(12)') || lower.includes('pas de nul') || lower.includes('double chance : 12')) {
    if (isFinished) {
      const won = t1 !== t2;
      return {
        status: won ? 'WON' : 'LOST',
        badgeLabel: won ? 'VALIDÉ ✅' : 'PERDU ❌',
        badgeShortLabel: won ? '✅ Gagné' : '❌ Perdu',
        badgeBg: won ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white',
        badgeText: won ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300',
        badgeBorder: won ? 'border-emerald-500' : 'border-rose-500',
        explanation: won ? `Double chance 12 validée (${t1} - ${t2})` : `Match nul (${t1} - ${t2})`
      };
    }
  }

  // 3. MARCHÉ TOTAL DE BUTS : PLUS DE X BUTS (OVER)
  const overMatch = rawTip.match(/(?:plus de|\+)\s*([0-9]+[.,]?[0-9]*)/i);
  if (overMatch) {
    const threshold = parseFloat(overMatch[1].replace(',', '.'));
    if (!isNaN(threshold)) {
      if (totalGoals > threshold) {
        // En direct ou terminé : c'est mathématiquement gagné !
        return {
          status: 'WON',
          badgeLabel: isLive ? 'VALIDÉ EN DIRECT ✅' : 'VALIDÉ ✅',
          badgeShortLabel: '✅ Validé',
          badgeBg: 'bg-emerald-600 text-white shadow-emerald-500/25',
          badgeText: 'text-emerald-700 dark:text-emerald-300',
          badgeBorder: 'border-emerald-500',
          isEarlyWin: isLive,
          explanation: `Total de ${totalGoals} buts atteint (seuil dépassé > ${threshold})`
        };
      }
      if (isFinished) {
        return {
          status: 'LOST',
          badgeLabel: 'PERDU ❌',
          badgeShortLabel: '❌ Perdu',
          badgeBg: 'bg-rose-600 text-white shadow-rose-500/25',
          badgeText: 'text-rose-700 dark:text-rose-300',
          badgeBorder: 'border-rose-500',
          explanation: `Seulement ${totalGoals} buts marqués (seuil de ${threshold} non atteint)`
        };
      }
    }
  }

  // 4. MARCHÉ TOTAL DE BUTS : MOINS DE X BUTS (UNDER)
  const underMatch = rawTip.match(/(?:moins de|-)\s*([0-9]+[.,]?[0-9]*)/i);
  if (underMatch) {
    const threshold = parseFloat(underMatch[1].replace(',', '.'));
    if (!isNaN(threshold)) {
      if (totalGoals >= threshold) {
        // Dépassé : c'est mathématiquement perdu (même en direct)
        return {
          status: 'LOST',
          badgeLabel: 'PERDU ❌',
          badgeShortLabel: '❌ Perdu',
          badgeBg: 'bg-rose-600 text-white shadow-rose-500/25',
          badgeText: 'text-rose-700 dark:text-rose-300',
          badgeBorder: 'border-rose-500',
          explanation: `Plafond dépassé : ${totalGoals} buts marqués (>= ${threshold})`
        };
      }
      if (isFinished) {
        return {
          status: 'WON',
          badgeLabel: 'VALIDÉ ✅',
          badgeShortLabel: '✅ Validé',
          badgeBg: 'bg-emerald-600 text-white shadow-emerald-500/25',
          badgeText: 'text-emerald-700 dark:text-emerald-300',
          badgeBorder: 'border-emerald-500',
          explanation: `Total maintenu à ${totalGoals} buts (< ${threshold})`
        };
      }
    }
  }

  // 5. LES DEUX ÉQUIPES MARQUENT (BTTS)
  if (lower.includes('marquent') || lower.includes('btts')) {
    const isYes = lower.includes('oui') || lower.includes('yes');
    if (isYes) {
      if (t1 > 0 && t2 > 0) {
        return {
          status: 'WON',
          badgeLabel: isLive ? 'VALIDÉ EN DIRECT ✅' : 'VALIDÉ ✅',
          badgeShortLabel: '✅ Validé',
          badgeBg: 'bg-emerald-600 text-white',
          badgeText: 'text-emerald-700 dark:text-emerald-300',
          badgeBorder: 'border-emerald-500',
          isEarlyWin: isLive,
          explanation: `Les deux équipes ont marqué (${t1} - ${t2})`
        };
      }
      if (isFinished) {
        return {
          status: 'LOST',
          badgeLabel: 'PERDU ❌',
          badgeShortLabel: '❌ Perdu',
          badgeBg: 'bg-rose-600 text-white',
          badgeText: 'text-rose-700 dark:text-rose-300',
          badgeBorder: 'border-rose-500',
          explanation: `Une des équipes n'a pas marqué (${t1} - ${t2})`
        };
      }
    } else {
      // BTTS NON
      if (t1 > 0 && t2 > 0) {
        return {
          status: 'LOST',
          badgeLabel: 'PERDU ❌',
          badgeShortLabel: '❌ Perdu',
          badgeBg: 'bg-rose-600 text-white',
          badgeText: 'text-rose-700 dark:text-rose-300',
          badgeBorder: 'border-rose-500',
          explanation: `Les deux équipes ont marqué (${t1} - ${t2})`
        };
      }
      if (isFinished) {
        return {
          status: 'WON',
          badgeLabel: 'VALIDÉ ✅',
          badgeShortLabel: '✅ Validé',
          badgeBg: 'bg-emerald-600 text-white',
          badgeText: 'text-emerald-700 dark:text-emerald-300',
          badgeBorder: 'border-emerald-500',
          explanation: `Au moins une équipe n'a pas marqué (${t1} - ${t2})`
        };
      }
    }
  }

  // 6. MARCHÉ SCORE EXACT ('Correct Score') e.g. "Score exact : 3 - 2" ou "3 - 2"
  if (lower.includes('score exact') || /^\s*[0-9]+\s*[-:]\s*[0-9]+\s*$/.test(rawTip)) {
    const matchScoreStr = rawTip.match(/([0-9]+)\s*[-:]\s*([0-9]+)/);
    if (matchScoreStr) {
      const predT1 = parseInt(matchScoreStr[1], 10);
      const predT2 = parseInt(matchScoreStr[2], 10);
      if (isFinished) {
        const won = (t1 === predT1 && t2 === predT2);
        return {
          status: won ? 'WON' : 'LOST',
          badgeLabel: won ? 'VALIDÉ ✅' : 'PERDU ❌',
          badgeShortLabel: won ? '✅ Gagné' : '❌ Perdu',
          badgeBg: won ? 'bg-emerald-600 text-white shadow-emerald-500/25' : 'bg-rose-600 text-white shadow-rose-500/25',
          badgeText: won ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300',
          badgeBorder: won ? 'border-emerald-500 dark:border-emerald-600' : 'border-rose-500 dark:border-rose-600',
          explanation: won
            ? `Score exact ${predT1} - ${predT2} validé !`
            : `Score final ${t1} - ${t2} (score attendu : ${predT1} - ${predT2})`
        };
      }
      if (isLive) {
        if (t1 > predT1 || t2 > predT2) {
          return {
            status: 'LOST',
            badgeLabel: 'PERDU ❌',
            badgeShortLabel: '❌ Perdu',
            badgeBg: 'bg-rose-600 text-white shadow-rose-500/25',
            badgeText: 'text-rose-700 dark:text-rose-300',
            badgeBorder: 'border-rose-500',
            explanation: `Score dépassé : ${t1} - ${t2} (score visé : ${predT1} - ${predT2})`
          };
        }
        return {
          status: 'PENDING',
          badgeLabel: 'EN DIRECT 🔴',
          badgeShortLabel: 'En direct',
          badgeBg: 'bg-blue-600 text-white',
          badgeText: 'text-blue-700 dark:text-blue-300',
          badgeBorder: 'border-blue-500',
          explanation: `Score en cours : ${t1} - ${t2} (visé : ${predT1} - ${predT2})`
        };
      }
    }
  }

  // 7. Si le match est terminé avec un score connu (défaut)
  if (isFinished && score) {
    const won = t1 > t2; // Résultat par défaut
    return {
      status: won ? 'WON' : 'LOST',
      badgeLabel: won ? 'VALIDÉ ✅' : 'PERDU ❌',
      badgeShortLabel: won ? '✅ Gagné' : '❌ Perdu',
      badgeBg: won ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white',
      badgeText: won ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300',
      badgeBorder: won ? 'border-emerald-500' : 'border-rose-500',
      explanation: `Score final : ${t1} - ${t2}`
    };
  }

  return null;
}
