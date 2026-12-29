/**
 * Utilitaire Client pour la gestion du Web Push API
 * Supporte les notifications système Android flottantes (même app fermée),
 * les préférences son/vibration et le renouvellement automatique de clé VAPID.
 */

const PREF_SOUND_KEY = 'denjxz12_push_sound_enabled';
const PREF_VIBRATE_KEY = 'denjxz12_push_vibration_enabled';

export function getSavedPushPreferences(): { soundEnabled: boolean; vibrationEnabled: boolean } {
  try {
    const soundRaw = localStorage.getItem(PREF_SOUND_KEY);
    const vibRaw = localStorage.getItem(PREF_VIBRATE_KEY);
    return {
      soundEnabled: soundRaw === null ? true : soundRaw === 'true',
      vibrationEnabled: vibRaw === null ? true : vibRaw === 'true',
    };
  } catch {
    return { soundEnabled: true, vibrationEnabled: true };
  }
}

export function savePushPreferencesLocally(prefs: {
  soundEnabled?: boolean;
  vibrationEnabled?: boolean;
}): void {
  try {
    if (typeof prefs.soundEnabled === 'boolean') {
      localStorage.setItem(PREF_SOUND_KEY, String(prefs.soundEnabled));
    }
    if (typeof prefs.vibrationEnabled === 'boolean') {
      localStorage.setItem(PREF_VIBRATE_KEY, String(prefs.vibrationEnabled));
    }
  } catch {
    // ignore storage errors
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function subscriptionKeyMatches(
  subscription: PushSubscription,
  expectedKeyBytes: Uint8Array
): boolean {
  const existingKey = subscription.options?.applicationServerKey;
  if (!existingKey) return false;
  const existingBytes = new Uint8Array(existingKey);
  if (existingBytes.length !== expectedKeyBytes.length) return false;
  for (let i = 0; i < existingBytes.length; i++) {
    if (existingBytes[i] !== expectedKeyBytes[i]) return false;
  }
  return true;
}

async function fetchServerVapidKey(): Promise<{ publicKey: string; keyBytes: Uint8Array }> {
  const keyRes = await fetch('/api/push/vapid-public-key');
  const keyData = await keyRes.json();
  if (!keyData?.success || !keyData?.publicKey) {
    throw new Error('Impossible de récupérer la clé VAPID du serveur.');
  }
  return {
    publicKey: keyData.publicKey,
    keyBytes: urlBase64ToUint8Array(keyData.publicKey),
  };
}

async function ensureFreshSubscription(
  registration: ServiceWorkerRegistration,
  forceRecreate: boolean = false
): Promise<PushSubscription> {
  const { keyBytes } = await fetchServerVapidKey();
  let subscription = await registration.pushManager.getSubscription();

  if (subscription && (forceRecreate || !subscriptionKeyMatches(subscription, keyBytes))) {
    try {
      await subscription.unsubscribe();
    } catch {
      // ignore if already invalidated by browser
    }
    subscription = null;
  }

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes.buffer as ArrayBuffer,
    });
  }

  return subscription;
}

async function registerSubscriptionOnServer(
  subscription: PushSubscription,
  favoritedMatchIds: string[] = [],
  userId?: string,
  frequencyMinutes: number = 10,
  prefs?: { soundEnabled?: boolean; vibrationEnabled?: boolean }
): Promise<void> {
  const savedPrefs = getSavedPushPreferences();
  const soundEnabled =
    typeof prefs?.soundEnabled === 'boolean' ? prefs.soundEnabled : savedPrefs.soundEnabled;
  const vibrationEnabled =
    typeof prefs?.vibrationEnabled === 'boolean' ? prefs.vibrationEnabled : savedPrefs.vibrationEnabled;

  const subRes = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      subscription: subscription.toJSON(),
      favoritedMatchIds,
      userId,
      frequencyMinutes,
      soundEnabled,
      vibrationEnabled,
    }),
  });
  const subData = await subRes.json();
  if (!subData?.success) {
    throw new Error(subData?.error || 'Erreur enregistrement serveur.');
  }
  localStorage.setItem('denjxz12_push_enabled', 'true');
  localStorage.setItem('denjxz12_push_endpoint', subscription.endpoint);
}

export function isPushNotificationSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function getNotificationPermissionState(): NotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'denied';
  }
  return Notification.permission;
}

export async function getExistingPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushNotificationSupported()) return null;

  try {
    const registration = await navigator.serviceWorker.ready;
    return await registration.pushManager.getSubscription();
  } catch (err) {
    console.warn('Erreur récupération souscription push:', err);
    return null;
  }
}

export async function requestNotificationPermissionExplicitly(): Promise<NotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'denied';
  }
  try {
    return await Notification.requestPermission();
  } catch (err) {
    console.warn('Erreur demande explicite permission:', err);
    return Notification.permission;
  }
}

export async function subscribeToPushNotifications(
  favoritedMatchIds: string[] = [],
  userId?: string,
  frequencyMinutes: number = 10,
  prefs?: { soundEnabled?: boolean; vibrationEnabled?: boolean }
): Promise<{ success: boolean; error?: string; subscription?: PushSubscription }> {
  if (!isPushNotificationSupported()) {
    return { success: false, error: 'Les notifications push ne sont pas supportées par ce navigateur.' };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return { success: false, error: 'Permission refusée ou bloquée par le navigateur.' };
    }

    const registration = await navigator.serviceWorker.ready;
    const subscription = await ensureFreshSubscription(registration, false);
    await registerSubscriptionOnServer(subscription, favoritedMatchIds, userId, frequencyMinutes, prefs);

    return { success: true, subscription };
  } catch (err: any) {
    console.error('Erreur souscription Web Push:', err);
    return { success: false, error: err?.message || 'Échec de la souscription aux alertes.' };
  }
}

export async function unsubscribeFromPushNotifications(): Promise<{ success: boolean; error?: string }> {
  if (!isPushNotificationSupported()) return { success: true };

  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();

    if (subscription) {
      const endpoint = subscription.endpoint;
      await subscription.unsubscribe();

      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint }),
      }).catch(() => {});
    }

    localStorage.removeItem('denjxz12_push_enabled');
    localStorage.removeItem('denjxz12_push_endpoint');

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

export async function syncFavoritedMatchesWithServer(favoritedMatchIds: string[]): Promise<void> {
  if (!isPushNotificationSupported()) return;

  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await ensureFreshSubscription(registration, false);

    if (subscription) {
      await fetch('/api/push/sync-favorites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpoint: subscription.endpoint,
          favoritedMatchIds,
        }),
      });
    }
  } catch (err) {
    console.warn('Erreur synchronisation favoris push:', err);
  }
}

export async function syncPushPreferencesWithServer(prefs: {
  soundEnabled?: boolean;
  vibrationEnabled?: boolean;
  frequencyMinutes?: number;
  userId?: string;
}): Promise<boolean> {
  savePushPreferencesLocally(prefs);
  if (!isPushNotificationSupported()) return false;

  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) return false;

    const res = await fetch('/api/push/preferences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint: subscription.endpoint,
        ...prefs,
      }),
    });
    const data = await res.json();
    return Boolean(data?.success);
  } catch {
    return false;
  }
}

async function showLocalTestNotification(registration: ServiceWorkerRegistration): Promise<boolean> {
  try {
    const brandIcon = `${window.location.origin}/icon-192.png`;
    const prefs = getSavedPushPreferences();
    await registration.showNotification('DENJXZ12 BET · Alerte Test Active', {
      body: "Les notifications DENJXZ12 BET sont actives sur cet appareil avec le logo officiel !",
      icon: brandIcon,
      badge: brandIcon,
      silent: !prefs.soundEnabled,
      vibrate: prefs.vibrationEnabled ? [280, 100, 280, 100, 280] : undefined,
      requireInteraction: true,
      tag: 'denjxz12-test-local',
      data: { url: '/?tab=favorites', type: 'TEST' },
    } as NotificationOptions);
    return true;
  } catch {
    return false;
  }
}

export async function triggerTestPushNotification(userId?: string): Promise<{ success: boolean; message: string }> {
  if (!isPushNotificationSupported()) {
    return { success: false, message: 'Navigateur non compatible Web Push.' };
  }

  try {
    if (Notification.permission !== 'granted') {
      return { success: false, message: "Veuillez d'abord autoriser les notifications dans votre navigateur." };
    }

    const registration = await navigator.serviceWorker.ready;
    let subscription = await ensureFreshSubscription(registration, false);
    await registerSubscriptionOnServer(subscription, [], userId);

    let res = await fetch('/api/push/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
    });
    let data = await res.json();

    if (data?.success) {
      return data;
    }

    const shouldRetry =
      data?.code === 'VAPID_MISMATCH' ||
      data?.code === 'SUBSCRIPTION_EXPIRED' ||
      data?.code === 'NOT_FOUND' ||
      data?.statusCode === 400 ||
      data?.statusCode === 401 ||
      data?.statusCode === 403 ||
      data?.statusCode === 404 ||
      data?.statusCode === 410;

    if (shouldRetry) {
      subscription = await ensureFreshSubscription(registration, true);
      await registerSubscriptionOnServer(subscription, [], userId);

      res = await fetch('/api/push/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: subscription.endpoint }),
      });
      data = await res.json();
      if (data?.success) {
        return data;
      }
    }

    const shownLocally = await showLocalTestNotification(registration);
    if (shownLocally) {
      return {
        success: true,
        message: 'Notification locale DENJXZ12 BET affichée sur votre appareil (le relais push distant a refusé cette souscription).',
      };
    }

    return {
      success: false,
      message: data?.message || 'Échec du test de notification.',
    };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Erreur lors du test de notification.' };
  }
}
