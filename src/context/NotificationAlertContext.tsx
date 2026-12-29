import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { playNotificationSound, triggerMobileVibration } from '../utils/sound';

export interface ActiveInAppAlert {
  id: string;
  title: string;
  body: string;
  type: 'coupon' | 'match' | 'system' | 'bonus';
  targetTab?: 'coupon' | 'favorites' | 'fifa' | 'home';
  couponCode?: string;
  odds?: number;
  timestamp: string;
}

interface NotificationAlertContextType {
  inAppAlertsEnabled: boolean;
  alertFrequencyMinutes: number;
  soundEnabled: boolean;
  activeAlert: ActiveInAppAlert | null;
  setInAppAlertsEnabled: (enabled: boolean) => void;
  setAlertFrequencyMinutes: (minutes: number) => void;
  setSoundEnabled: (enabled: boolean) => void;
  triggerTestAlert: (customTitle?: string, customBody?: string) => void;
  triggerWelcomeBonusAlert: (userName?: string) => void;
  dismissAlert: () => void;
}

const NotificationAlertContext = createContext<NotificationAlertContextType | undefined>(undefined);

export const NotificationAlertProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [inAppAlertsEnabled, setInAppAlertsEnabledState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('denjxz12_inapp_alerts_enabled');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [alertFrequencyMinutes, setAlertFrequencyMinutesState] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('denjxz12_alert_freq_min');
      const parsed = saved ? parseInt(saved, 10) : 10;
      return Number.isFinite(parsed) && parsed >= 1 ? parsed : 10;
    } catch {
      return 10;
    }
  });

  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('denjxz12_alert_sound_enabled');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [activeAlert, setActiveAlert] = useState<ActiveInAppAlert | null>(null);

  const setInAppAlertsEnabled = (enabled: boolean) => {
    setInAppAlertsEnabledState(enabled);
    localStorage.setItem('denjxz12_inapp_alerts_enabled', String(enabled));
  };

  const setAlertFrequencyMinutes = (minutes: number) => {
    setAlertFrequencyMinutesState(minutes);
    localStorage.setItem('denjxz12_alert_freq_min', String(minutes));
  };

  const setSoundEnabled = (enabled: boolean) => {
    setSoundEnabledState(enabled);
    localStorage.setItem('denjxz12_alert_sound_enabled', String(enabled));
  };

  const dismissAlert = useCallback(() => {
    setActiveAlert(null);
  }, []);

  // Déclenche une alerte sonore et visuelle
  const triggerAlert = useCallback(
    (alert: Omit<ActiveInAppAlert, 'id' | 'timestamp'>) => {
      const fullAlert: ActiveInAppAlert = {
        ...alert,
        id: `alert-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      };

      setActiveAlert(fullAlert);

      if (soundEnabled) {
        playNotificationSound();
      }
      triggerMobileVibration([180, 80, 180]);

      // Fermeture automatique au bout de 14 secondes si non cliqué
      setTimeout(() => {
        setActiveAlert((current) => (current?.id === fullAlert.id ? null : current));
      }, 14000);
    },
    [soundEnabled]
  );

  const triggerTestAlert = useCallback(
    (customTitle?: string, customBody?: string) => {
      triggerAlert({
        title: customTitle || 'Alerte 10 min : Nouveaux Coupons 1xBet',
        body: customBody || 'Coupon vérifié disponible avec le code UD3UL (Double Chance 12, Cote 1.29). Prêt à charger !',
        type: 'coupon',
        targetTab: 'coupon',
        couponCode: 'UD3UL',
        odds: 1.29
      });
    },
    [triggerAlert]
  );

  const triggerWelcomeBonusAlert = useCallback(
    (userName?: string) => {
      const cleanName = typeof userName === 'string' ? userName.trim() : '';
      const title = "Bonus d'inscription · DENJXZ12 BET";
      const body = `Bienvenue${cleanName ? ` ${cleanName}` : ''} ! Vous avez droit à 1 analyse gratuite unique sur le match de votre choix.`;

      triggerAlert({
        title,
        body,
        type: 'bonus',
        targetTab: 'home'
      });

      // Notification système via Service Worker avec le logo officiel DENJXZ12 BET
      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted' &&
        'serviceWorker' in navigator
      ) {
        const brandIcon = `${window.location.origin}/icon-192.png`;
        navigator.serviceWorker.ready
          .then((reg) =>
            reg.showNotification(title, {
              body,
              icon: brandIcon,
              badge: brandIcon,
              tag: 'denjxz12-welcome-bonus',
              data: { url: '/?tab=home', type: 'WELCOME_BONUS' }
            })
          )
          .catch(() => {
            // ignore silently if SW notification blocked
          });
      }
    },
    [triggerAlert]
  );

  // Écoute l'événement d'attribution du bonus d'inscription (Email ou Google)
  useEffect(() => {
    const handleBonusGranted = (evt: Event) => {
      const detail = (evt as CustomEvent<{ userId?: string; name?: string }>).detail;
      triggerWelcomeBonusAlert(detail?.name);
    };
    window.addEventListener('denjxz12:welcome-bonus-granted', handleBonusGranted);
    return () => window.removeEventListener('denjxz12:welcome-bonus-granted', handleBonusGranted);
  }, [triggerWelcomeBonusAlert]);

  // Minuteur récurrent toutes les 10 minutes (ou fréquence configurée)
  useEffect(() => {
    if (!inAppAlertsEnabled) return;

    const intervalMs = Math.max(1, alertFrequencyMinutes) * 60 * 1000;

    const runPeriodicCheck = async () => {
      try {
        const res = await fetch('/api/1xbet-coupons');
        const data = await res.json();
        if (data.success && data.coupons && data.coupons.length > 0) {
          const top = data.coupons[0];
          triggerAlert({
            title: `Alerte ${alertFrequencyMinutes} min : Coupon 1xBet Vérifié`,
            body: `Code ${top.bookingCode || 'UD3UL'} disponible (Cote ${top.totalOdds || 1.29}) · ${top.title || 'Sélection certifiée'}`,
            type: 'coupon',
            targetTab: 'coupon',
            couponCode: top.bookingCode || 'UD3UL',
            odds: top.totalOdds || 1.29
          });
        }
      } catch {
        // En cas d'indisponibilité réseau temporaire
      }
    };

    const timer = setInterval(runPeriodicCheck, intervalMs);
    return () => clearInterval(timer);
  }, [inAppAlertsEnabled, alertFrequencyMinutes, triggerAlert]);

  return (
    <NotificationAlertContext.Provider
      value={{
        inAppAlertsEnabled,
        alertFrequencyMinutes,
        soundEnabled,
        activeAlert,
        setInAppAlertsEnabled,
        setAlertFrequencyMinutes,
        setSoundEnabled,
        triggerTestAlert,
        triggerWelcomeBonusAlert,
        dismissAlert
      }}
    >
      {children}
    </NotificationAlertContext.Provider>
  );
};

export const useNotificationAlerts = () => {
  const context = useContext(NotificationAlertContext);
  if (!context) {
    throw new Error('useNotificationAlerts must be used within NotificationAlertProvider');
  }
  return context;
};
