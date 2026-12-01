import { PermissionsAndroid, Platform } from 'react-native';
import messaging from '@react-native-firebase/messaging';
import firebase from '@react-native-firebase/app';

/** False until google-services.json is added: then we skip the permission prompt entirely. */
const firebaseReady = () => { try { return firebase.apps.length > 0; } catch { return false; } };
import { Notifications } from '../api/endpoints';

// Push is best effort: the in-app inbox (pull) always works, so every failure here is swallowed.
// ADR-006: the FCM token lives only in memory (and on the server's device_tokens table) - never in storage.
let registered: string | null = null;
let stopRefresh: (() => void) | null = null;

/** Asks for the Android 13+ notification permission, then registers this device's FCM token. */
export async function enablePush(): Promise<void> {
  if (Platform.OS !== 'android' || !firebaseReady()) return;
  try {
    if (Number(Platform.Version) >= 33) {
      const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      if (r !== PermissionsAndroid.RESULTS.GRANTED) return;
    }
    const token = await messaging().getToken();
    await Notifications.registerDevice(token);
    registered = token;
    stopRefresh?.();
    stopRefresh = messaging().onTokenRefresh(async (fresh: string) => {
      try { await Notifications.registerDevice(fresh); registered = fresh; } catch { /* retried on next launch */ }
    });
  } catch { /* no Firebase config, permission denied, offline: the inbox still works */ }
}

/** Forgets the local token state WITHOUT calling the server (use when the session is already gone). */
export function forgetPush(): void {
  stopRefresh?.(); stopRefresh = null; registered = null;
}

/** Unregisters this device on the server. Call BEFORE the tokens are cleared: it needs a valid access token.
 *  Never blocks sign-out for long - gives up after `maxWaitMs`. */
export async function disablePush(maxWaitMs = 3000): Promise<void> {
  const token = registered;
  forgetPush();
  if (!token) return;
  await Promise.race([
    Notifications.unregisterDevice(token).catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, maxWaitMs)),
  ]);
}

/** Wires foreground messages and taps on a push; returns the unsubscribe function.
 *  `open` is called when the user should land on the Notifications screen. */
export function listenForPushes(open: () => void, alertForeground: (title: string, body: string) => void): () => void {
  // Without google-services.json Firebase is not initialised and messaging() throws: push is simply off.
  if (!firebaseReady()) return () => undefined;
  try {
  const offForeground = messaging().onMessage(async (m) => {
    // Android shows nothing while the app is open, so surface it ourselves.
    alertForeground(m.notification?.title ?? 'EduMatrix', m.notification?.body ?? '');
  });
  const offOpened = messaging().onNotificationOpenedApp(() => open());
  return () => { offForeground(); offOpened(); };
  } catch { return () => undefined; }
}

/** True when the app was cold-started by tapping a push (call once, after navigation is ready). */
export async function launchedFromPush(): Promise<boolean> {
  try { return (await messaging().getInitialNotification()) != null; } catch { return false; }
}
