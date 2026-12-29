import { useEffect, useState } from 'react';

export type AppLanguage = 'Français' | 'English' | 'Español';

const STORAGE_KEY = 'denjxz12_preferred_language';
const LANGUAGE_EVENT = 'denjxz_language_changed';

export function normalizeAppLanguage(raw?: string | null): AppLanguage {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'english' || val === 'en' || val === 'anglais') return 'English';
  if (val === 'español' || val === 'espanol' || val === 'es' || val === 'espagnol') return 'Español';
  return 'Français';
}

export function getAppLanguage(): AppLanguage {
  try {
    if (typeof window === 'undefined') return 'Français';
    return normalizeAppLanguage(localStorage.getItem(STORAGE_KEY));
  } catch {
    return 'Français';
  }
}

export function setAppLanguage(lang: string): AppLanguage {
  const normalized = normalizeAppLanguage(lang);
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, normalized);
      const htmlCode = normalized === 'English' ? 'en' : normalized === 'Español' ? 'es' : 'fr';
      document.documentElement.lang = htmlCode;
      window.dispatchEvent(new CustomEvent(LANGUAGE_EVENT, { detail: normalized }));
    }
  } catch {
    // ignore storage errors
  }
  return normalized;
}

export function useAppLanguage(): AppLanguage {
  const [lang, setLang] = useState<AppLanguage>(() => getAppLanguage());

  useEffect(() => {
    const sync = () => setLang(getAppLanguage());
    const htmlCode = lang === 'English' ? 'en' : lang === 'Español' ? 'es' : 'fr';
    if (typeof document !== 'undefined') {
      document.documentElement.lang = htmlCode;
    }
    window.addEventListener(LANGUAGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(LANGUAGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [lang]);

  return lang;
}

const TRANSLATIONS = {
  Français: {
    offlineBanner: 'Connexion Internet indisponible. Vérifiez votre connexion.',
    reconnectingBanner: 'Reconnexion sécurisée au serveur en cours...',
    degradedBanner: 'Connexion au serveur temporairement instable.',
    retry: 'Réessayer',
    refresh: 'Actualiser',
    loadingApp: "Chargement de DENJXZ12 BET...",
    loadingMatches: 'Connexion sécurisée aux flux officiels de football...',
    navFootball: 'Football',
    navFifa: 'FIFA',
    navSega: 'SEGA',
    navCoupons: 'Coupons',
    navHistory: 'Historique',
    drawerFootball: 'Football Réel',
    drawerLeagues: 'Championnats Mondiaux',
    drawerAiAnalysis: 'Analyse IA des Matchs',
    drawerTipster: 'Profil Pronostiqueur',
    drawerFifa: 'FIFA Virtuel',
    drawerSega: 'SEGA Football',
    drawerFortune: 'Fortune des Pommes 🍄',
    drawerFortunePomme: 'FORTUNE POMME',
    drawerCrash: 'Pronostics Crash',
    drawerAviator: 'Aviator Multi-Source',
    drawerCoupons: 'Coupons & Combinés',
    drawerHistory: 'Historique & Bilans',
    drawerFavorites: 'Mes Favoris',
    drawerSettings: 'Paramètres',
    appLanguageLabel: "Langue de l'application",
    appLanguageSubtitle: 'Pronostics & interface',
  },
  English: {
    offlineBanner: 'Internet connection unavailable. Check your connection.',
    reconnectingBanner: 'Reconnecting securely to the server...',
    degradedBanner: 'Server connection temporarily unstable.',
    retry: 'Retry',
    refresh: 'Refresh',
    loadingApp: 'Loading DENJXZ12 BET...',
    loadingMatches: 'Connecting securely to official football feeds...',
    navFootball: 'Football',
    navFifa: 'FIFA',
    navSega: 'SEGA',
    navCoupons: 'Coupons',
    navHistory: 'History',
    drawerFootball: 'Real Football',
    drawerLeagues: 'World Championships',
    drawerAiAnalysis: 'AI Match Analysis',
    drawerTipster: 'Tipster Profile',
    drawerFifa: 'Virtual FIFA',
    drawerSega: 'SEGA Football',
    drawerFortune: 'Apple of Fortune 🍄',
    drawerFortunePomme: 'FORTUNE POMME',
    drawerCrash: 'Crash Predictions',
    drawerAviator: 'Aviator Multi-Source',
    drawerCoupons: 'Coupons & Combos',
    drawerHistory: 'History & Results',
    drawerFavorites: 'My Favorites',
    drawerSettings: 'Settings',
    appLanguageLabel: 'Application language',
    appLanguageSubtitle: 'Predictions & interface',
  },
  Español: {
    offlineBanner: 'Conexión a Internet no disponible. Verifique su conexión.',
    reconnectingBanner: 'Reconectando de forma segura al servidor...',
    degradedBanner: 'Conexión con el servidor temporalmente inestable.',
    retry: 'Reintentar',
    refresh: 'Actualizar',
    loadingApp: 'Cargando DENJXZ12 BET...',
    loadingMatches: 'Conectando de forma segura a los datos oficiales...',
    navFootball: 'Fútbol',
    navFifa: 'FIFA',
    navSega: 'SEGA',
    navCoupons: 'Cupones',
    navHistory: 'Historial',
    drawerFootball: 'Fútbol Real',
    drawerLeagues: 'Campeonatos Mundiales',
    drawerAiAnalysis: 'Análisis IA de Partidos',
    drawerTipster: 'Perfil Pronosticador',
    drawerFifa: 'FIFA Virtual',
    drawerSega: 'SEGA Fútbol',
    drawerFortune: 'Fortuna de Manzanas 🍄',
    drawerFortunePomme: 'FORTUNE POMME',
    drawerCrash: 'Pronósticos Crash',
    drawerAviator: 'Aviator Multi-Source',
    drawerCoupons: 'Cupones y Combinadas',
    drawerHistory: 'Historial y Resultados',
    drawerFavorites: 'Mis Favoritos',
    drawerSettings: 'Ajustes',
    appLanguageLabel: 'Idioma de la aplicación',
    appLanguageSubtitle: 'Pronósticos e interfaz',
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.Français;

export function translate(lang: AppLanguage, key: TranslationKey): string {
  return TRANSLATIONS[lang]?.[key] ?? TRANSLATIONS.Français[key];
}
