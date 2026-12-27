import { useEffect } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import type { User } from '../types/car';
import { registerPushDevice, removePushDevice } from './api';
import type { CallAlertStatus } from './callAlerts';

// Phone half of call alerts: rings the seller while the app is closed.
// The alerts themselves are sent by backend/src/services/push.ts.

Notifications.setNotificationHandler({
  handleNotification: async ({ request }) => {
    // With the app open, the in-app banner already shows and rings
    const show = request.content.data?.type !== 'call';
    return { shouldShowAlert: show, shouldPlaySound: show, shouldSetBadge: false };
  },
});

/** Android reads sound and importance from here, not from the alert. */
async function createChannels() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('calls', {
    name: 'Incoming video calls',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'call_ring.wav',
    vibrationPattern: [0, 600, 900, 600, 900, 600, 900, 600],
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    audioAttributes: { usage: Notifications.AndroidAudioUsage.NOTIFICATION_RINGTONE },
  });
  await Notifications.setNotificationChannelAsync('missed-calls', {
    name: 'Missed video calls',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

async function getToken(): Promise<string | null> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) {
    console.warn('Call alerts are off: this build has no Expo project ID (run "eas init").');
    return null;
  }
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

/** Tells the server where to ring this user. Only asks permission if `ask`. */
async function register(ask: boolean): Promise<boolean> {
  // Android 13+ only shows the permission question once a channel exists
  await createChannels();
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && ask && permission.canAskAgain) {
    permission = await Notifications.requestPermissionsAsync();
  }
  if (!permission.granted) return false;
  const token = await getToken();
  if (!token) return false;
  await registerPushDevice(token);
  return true;
}

/** Stops a ringing alert once the app is open and can ring by itself. */
async function dismissRinging() {
  const shown = await Notifications.getPresentedNotificationsAsync();
  await Promise.all(
    shown
      .filter(({ request }) => request.content.data?.type === 'call')
      .map(({ request }) => Notifications.dismissNotificationAsync(request.identifier))
  );
}

/** Keeps this phone registered. Asks permission only from people selling a car. */
export function useCallAlerts(user: User | null, refreshUser: () => Promise<void>): void {
  const userId = user?.id;
  const cars = user?.activeListings;

  useEffect(() => {
    if (!userId) return;
    // Signing in does not say how many cars the user has
    if (cars === undefined) refreshUser();
    else register(cars > 0).catch((err) => console.warn('Call alerts:', err));
  }, [userId, cars === undefined, !!cars]);

  useEffect(() => {
    const dismiss = () => { dismissRinging().catch(() => {}); };
    dismiss();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') dismiss();
    });
    return () => sub.remove();
  }, []);
}

export async function getCallAlertStatus(): Promise<CallAlertStatus> {
  return (await Notifications.getPermissionsAsync()).granted ? 'on' : 'off';
}

export async function turnOnCallAlerts(): Promise<CallAlertStatus> {
  const { canAskAgain } = await Notifications.getPermissionsAsync();
  // After a firm "no", only the phone's own settings can turn them back on
  if (!canAskAgain) await Linking.openSettings();
  else await register(true);
  return getCallAlertStatus();
}

/** On sign-out, so the next person on this phone does not get these calls. */
export async function removeCallAlerts(): Promise<void> {
  const remove = async () => {
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    const token = await getToken();
    if (token) await removePushDevice(token);
  };
  // Signing out must not hang on a bad connection
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, 5000));
  await Promise.race([remove().catch(() => {}), timeout]);
}
