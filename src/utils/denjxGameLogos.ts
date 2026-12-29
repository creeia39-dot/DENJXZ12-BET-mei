import logoAviator from '../assets/images/logo_aviator_game_1798202548128.jpg';
import logoFortunePomme from '../assets/images/logo_fortune_pomme_1798202546012.jpg';
import logoCrash from '../assets/images/logo_pronostics_crash_1798202547548.jpg';
import logoJetx from '../assets/images/logo_jetx_game_1798202548950.jpg';
import logoSpaceman from '../assets/images/logo_spaceman_game_1798202548433.jpg';

export interface DenjxGameLogoMeta {
  src: string;
  alt: string;
  imgClassName: string;
  fallbackBg: string;
}

const LOGOS_BY_ID: Record<string, DenjxGameLogoMeta> = {
  aviator: {
    src: logoAviator,
    alt: 'Logo Aviator',
    imgClassName: 'w-full h-full object-cover scale-[1.18]',
    fallbackBg: 'from-rose-700 to-slate-900',
  },
  fortune_pomme: {
    src: logoFortunePomme,
    alt: 'Logo Fortune Pomme',
    imgClassName: 'w-full h-full object-cover scale-[1.52]',
    fallbackBg: 'from-emerald-700 to-slate-900',
  },
  crash: {
    src: logoCrash,
    alt: 'Logo Pronostics Crash',
    imgClassName: 'w-full h-full object-cover scale-[1.24]',
    fallbackBg: 'from-sky-700 to-slate-900',
  },
  jetx: {
    src: logoJetx,
    alt: 'Logo JetX',
    imgClassName: 'w-full h-full object-cover scale-[1.24]',
    fallbackBg: 'from-indigo-700 to-slate-900',
  },
  spaceman: {
    src: logoSpaceman,
    alt: 'Logo Spaceman',
    imgClassName: 'w-full h-full object-cover scale-[1.24]',
    fallbackBg: 'from-violet-700 to-slate-900',
  },
};

export function getDenjxGameLogo(gameId: string, gameName?: string): DenjxGameLogoMeta | null {
  const key = (gameId || '').toLowerCase().trim();
  if (LOGOS_BY_ID[key]) return LOGOS_BY_ID[key];
  const nameLower = (gameName || '').toLowerCase();
  if (nameLower.includes('aviator')) return LOGOS_BY_ID.aviator;
  if (nameLower.includes('pomme') || nameLower.includes('apple') || nameLower.includes('fortune')) {
    return LOGOS_BY_ID.fortune_pomme;
  }
  if (nameLower.includes('crash')) return LOGOS_BY_ID.crash;
  if (nameLower.includes('jetx')) return LOGOS_BY_ID.jetx;
  if (nameLower.includes('spaceman')) return LOGOS_BY_ID.spaceman;
  return null;
}
