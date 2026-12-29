import { useState, useEffect, useCallback } from 'react';
import {
  isPushNotificationSupported,
  getNotificationPermissionState,
  getExistingPushSubscription,
  subscribeToPushNotifications,
  unsubscribeFromPushNotifications,
  syncFavoritedMatchesWithServer,
  syncPushPreferencesWithServer,
  triggerTestPushNotification,
  requestNotificationPermissionExplicitly,
  getSavedPushPreferences,
} from '../utils/pushManager';

export function usePushNotifications() {
  const [isSupported, setIsSupported] = useState<boolean>(false);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [isSubscribed, setIsSubscribed] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [testFeedback, setTestFeedback] = useState<string | null>(null);
  const [pushSoundEnabled, setPushSoundEnabledState] = useState<boolean>(() => getSavedPushPreferences().soundEnabled);
  const [pushVibrationEnabled, setPushVibrationEnabledState] = useState<boolean>(() => getSavedPushPreferences().vibrationEnabled);

  const checkStatus = useCallback(async () => {
    const supported = isPushNotificationSupported();
    setIsSupported(supported);

    if (!supported) {
      setIsLoading(false);
      return;
    }

    const perm = getNotificationPermissionState();
    setPermission(perm);

    if (perm === 'granted') {
      const sub = await getExistingPushSubscription();
      setIsSubscribed(Boolean(sub));
    } else {
      setIsSubscribed(false);
    }

    setIsLoading(false);
  }, []);

  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  const setPushSoundEnabled = useCallback(async (enabled: boolean) => {
    setPushSoundEnabledState(enabled);
    await syncPushPreferencesWithServer({ soundEnabled: enabled });
  }, []);

  const setPushVibrationEnabled = useCallback(async (enabled: boolean) => {
    setPushVibrationEnabledState(enabled);
    await syncPushPreferencesWithServer({ vibrationEnabled: enabled });
  }, []);

  const subscribe = useCallback(
    async (favoritedMatchIds: string[] = [], userId?: string, frequencyMinutes: number = 10) => {
      setIsLoading(true);
      setError(null);

      const res = await subscribeToPushNotifications(favoritedMatchIds, userId, frequencyMinutes, {
        soundEnabled: pushSoundEnabled,
        vibrationEnabled: pushVibrationEnabled,
      });
      if (res.success) {
        setIsSubscribed(true);
        setPermission('granted');
        setError(null);
      } else {
        setError(res.error || "Impossible d'activer les alertes push.");
      }

      setIsLoading(false);
      return res.success;
    },
    [pushSoundEnabled, pushVibrationEnabled]
  );

  const requestPermissionManually = useCallback(async () => {
    setIsLoading(true);
    const perm = await requestNotificationPermissionExplicitly();
    setPermission(perm);
    setIsLoading(false);
    return perm;
  }, []);

  const unsubscribe = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    const res = await unsubscribeFromPushNotifications();
    if (res.success) {
      setIsSubscribed(false);
    } else {
      setError(res.error || 'Erreur lors de la désactivation.');
    }

    setIsLoading(false);
    return res.success;
  }, []);

  const syncFavorites = useCallback(
    async (favoritedMatchIds: string[]) => {
      if (isSubscribed) {
        await syncFavoritedMatchesWithServer(favoritedMatchIds);
      }
    },
    [isSubscribed]
  );

  const sendTestNotification = useCallback(async (userId?: string) => {
    setIsTesting(true);
    setTestFeedback(null);
    setError(null);

    const res = await triggerTestPushNotification(userId);
    setIsTesting(false);

    if (res.success) {
      setTestFeedback(res.message || 'Notification envoyée avec succès ! Regardez sur votre écran.');
      setTimeout(() => setTestFeedback(null), 5000);
      return true;
    } else {
      setError(res.message);
      return false;
    }
  }, []);

  return {
    isSupported,
    permission,
    isSubscribed,
    isLoading,
    isTesting,
    error,
    testFeedback,
    pushSoundEnabled,
    pushVibrationEnabled,
    setPushSoundEnabled,
    setPushVibrationEnabled,
    subscribe,
    unsubscribe,
    syncFavorites,
    sendTestNotification,
    refreshStatus: checkStatus,
    requestPermissionManually,
  };
}
