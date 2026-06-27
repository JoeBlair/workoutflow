import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Daily training reminder. Prefs live in AsyncStorage (NOT the DB) so toggling a
// reminder never triggers a schema migration / data wipe. One repeating local
// notification at the chosen time; re-armed on launch if enabled.

const KEY = 'wf.reminder.v1';
const DEFAULT = { enabled: false, hour: 18, minute: 0 };

const MESSAGES = [
  'Your 20 minutes is waiting. Let’s go.',
  'Time to move. Today’s session is ready.',
  '20 minutes, that’s it. Open it up.',
  'Keep the streak alive — quick session?',
];

// Show reminders even if the app happens to be foregrounded.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function getReminder() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? { ...DEFAULT, ...JSON.parse(raw) } : { ...DEFAULT };
  } catch {
    return { ...DEFAULT };
  }
}

async function persist(pref) {
  await AsyncStorage.setItem(KEY, JSON.stringify(pref));
}

export async function ensurePermission() {
  const { status } = await Notifications.getPermissionsAsync();
  if (status === 'granted') return true;
  const res = await Notifications.requestPermissionsAsync();
  return res.status === 'granted';
}

async function arm(hour, minute) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'WorkoutFlow',
      body: MESSAGES[Math.floor(Math.random() * MESSAGES.length)],
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute },
  });
}

// Apply a new reminder preference. Returns { ok, denied }.
export async function setReminder({ enabled, hour, minute }) {
  const pref = { enabled, hour, minute };
  if (enabled) {
    const granted = await ensurePermission();
    if (!granted) {
      await persist({ ...pref, enabled: false });
      return { ok: false, denied: true };
    }
    await arm(hour, minute);
  } else {
    await Notifications.cancelAllScheduledNotificationsAsync();
  }
  await persist(pref);
  return { ok: true, denied: false };
}

// Re-arm on app launch if the user has reminders on (no-op otherwise).
export async function initReminders() {
  try {
    const pref = await getReminder();
    if (!pref.enabled) return;
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') return;
    await arm(pref.hour, pref.minute);
  } catch {
    // best-effort; never block app start
  }
}
