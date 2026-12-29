import { useEffect, useState } from 'react';

export const OFFICIAL_CUSTOM_DOMAIN = 'https://denjxz12bet-pronostics.com';
export const PUBLIC_APP_URL =
  'https://ais-pre-ykdzem5uksleuxpcxawfkq-163826056348.europe-west2.run.app';

export function getInstallableAppUrl(): string {
  if (typeof window === 'undefined') return PUBLIC_APP_URL;
  const host = window.location.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.startsWith('ais-dev-')
  ) {
    return PUBLIC_APP_URL;
  }
  if (window.location.origin.startsWith('http')) {
    return window.location.origin;
  }
  return PUBLIC_APP_URL;
}

export function isRestrictedPreviewHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  const inIframe = window.self !== window.top;
  return inIframe || host === 'localhost' || host === '127.0.0.1' || host.startsWith('ais-dev-');
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_SESSION_KEY = 'denjxz12_pwa_banner_dismissed';

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() => {
    if (typeof window !== 'undefined' && (window as any).deferredInstallPrompt) {
      return (window as any).deferredInstallPrompt;
    }
    return null;
  });
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isMiBrowser, setIsMiBrowser] = useState(false);
  const [isChrome, setIsChrome] = useState(false);
  const [isHttps, setIsHttps] = useState(true);
  const [isBannerDismissed, setIsBannerDismissed] = useState<boolean>(() => {
    try {
      return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(DISMISS_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [installError, setInstallError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const standaloneQuery = window.matchMedia('(display-mode: standalone)');
    const fullscreenQuery = window.matchMedia('(display-mode: fullscreen)');
    const checkStandalone = () => {
      const standalone =
        standaloneQuery.matches ||
        fullscreenQuery.matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      setIsInstalled(standalone);
    };

    checkStandalone();

    const secure =
      window.isSecureContext ||
      window.location.protocol === 'https:' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1';
    setIsHttps(secure);

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipad|ipod/.test(userAgent);
    const isAndroidDevice = /android/.test(userAgent);
    const isMi = /miuibrowser|xiaomi/i.test(userAgent);
    const isGoogleChrome =
      /chrome|crios/i.test(userAgent) &&
      !/edge|edg|opr|opera|samsungbrowser|miuibrowser|wv\)/i.test(userAgent);

    setIsIOS(isIOSDevice);
    setIsAndroid(isAndroidDevice);
    setIsMiBrowser(isMi);
    setIsChrome(isGoogleChrome);

    if ((window as any).deferredInstallPrompt) {
      setDeferredPrompt((window as any).deferredInstallPrompt);
    }

    const syncFromGlobal = () => {
      setDeferredPrompt((window as any).deferredInstallPrompt || null);
      try {
        setIsBannerDismissed(
          typeof sessionStorage !== 'undefined' && sessionStorage.getItem(DISMISS_SESSION_KEY) === '1'
        );
      } catch {
        // ignore storage errors
      }
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      (window as any).deferredInstallPrompt = e as BeforeInstallPromptEvent;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setInstallError(null);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setInstallError(null);
      (window as any).deferredInstallPrompt = null;
      window.dispatchEvent(new Event('pwa-prompt-updated'));
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('pwa-prompt-available', syncFromGlobal);
    window.addEventListener('pwa-prompt-updated', syncFromGlobal);
    window.addEventListener('appinstalled', handleAppInstalled);
    standaloneQuery.addEventListener?.('change', checkStandalone);
    fullscreenQuery.addEventListener?.('change', checkStandalone);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('pwa-prompt-available', syncFromGlobal);
      window.removeEventListener('pwa-prompt-updated', syncFromGlobal);
      window.removeEventListener('appinstalled', handleAppInstalled);
      standaloneQuery.removeEventListener?.('change', checkStandalone);
      fullscreenQuery.removeEventListener?.('change', checkStandalone);
    };
  }, []);

  const installWithStatus = async (): Promise<'accepted' | 'dismissed' | 'unavailable' | 'error'> => {
    const promptEvent =
      deferredPrompt ||
      (typeof window !== 'undefined' ? (window as any).deferredInstallPrompt : null);
    if (!promptEvent) {
      setInstallError(
        "Google Chrome n'a pas encore autorisé la fenêtre d'installation native sur cette adresse. Utilisez les instructions manuelles ci-dessous."
      );
      return 'unavailable';
    }
    try {
      setInstallError(null);
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        return 'accepted';
      }
      setInstallError(
        "L'installation a été annulée. Vous pouvez réessayer via le menu Chrome (⋮ → Installer l'application)."
      );
      return 'dismissed';
    } catch (err: any) {
      console.warn('Install prompt error:', err);
      setInstallError(
        "Impossible de lancer l'installation automatique sur ce navigateur. Suivez les étapes d'installation manuelle ci-dessous."
      );
      return 'error';
    } finally {
      // Un événement beforeinstallprompt ne peut être consommé qu'une seule fois par Chrome
      setDeferredPrompt(null);
      if (typeof window !== 'undefined') {
        (window as any).deferredInstallPrompt = null;
        window.dispatchEvent(new Event('pwa-prompt-updated'));
      }
    }
  };

  const install = async (): Promise<boolean> => {
    const status = await installWithStatus();
    return status === 'accepted';
  };

  const dismissBanner = () => {
    setIsBannerDismissed(true);
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(DISMISS_SESSION_KEY, '1');
      }
    } catch {
      // ignore
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('pwa-prompt-updated'));
    }
  };

  const host = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
  const isCookieGatedPreview = host.startsWith('ais-dev-') || host.startsWith('ais-pre-');
  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  const isRestrictedPreview = isRestrictedPreviewHost();
  const isRealChromeAndroid = isAndroid && isChrome && !isInIframe && !isRestrictedPreview;
  const installUrl = getInstallableAppUrl();
  const chromeIntentUrl = `intent://${installUrl.replace(/^https?:\/\//, '')}#Intent;scheme=https;package=com.android.chrome;end`;

  return {
    isInstallable:
      !!deferredPrompt ||
      (typeof window !== 'undefined' && !!(window as any).deferredInstallPrompt),
    isInstalled,
    isIOS,
    isAndroid,
    isMiBrowser,
    isChrome,
    isHttps,
    isInIframe,
    isRestrictedPreview,
    isCookieGatedPreview,
    isRealChromeAndroid,
    isBannerDismissed,
    installError,
    dismissBanner,
    installUrl,
    chromeIntentUrl,
    install,
    installWithStatus,
    deferredPrompt,
  };
}
