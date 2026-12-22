import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';

import { countCompletedSessions } from '../data/api';

// Apple's own rating prompt, asked once after the 5th completed session — on the
// way out of the celebration screen, never mid-workout. No mood filter (asking
// "enjoying it?" first and only routing happy users breaks Apple's guidelines).
// Apple itself caps the prompt at 3 showings per 365 days and may show nothing.
const ASKED_KEY = 'review.askedAt5';
const THRESHOLD = 5;

export async function maybeAskForReview() {
  try {
    if (await AsyncStorage.getItem(ASKED_KEY)) return;
    const done = await countCompletedSessions();
    if (done < THRESHOLD) return;
    if (!(await StoreReview.hasAction())) return;
    await AsyncStorage.setItem(ASKED_KEY, new Date().toISOString());
    // Let the navigation back to Home settle before the sheet appears.
    setTimeout(() => StoreReview.requestReview().catch(() => {}), 700);
  } catch {
    // Never let a review prompt break finishing a workout.
  }
}
