import AsyncStorage from '@react-native-async-storage/async-storage';

// The starter tutorial shows once, on the first visit to Home (new installs right
// after onboarding, and existing users after they update). It can be reopened from
// About. Stored in AsyncStorage, not the DB, like the other one-off UI flags.
const SEEN_KEY = 'tutorial.seen.v1';

export async function shouldShowTutorial() {
  try {
    return !(await AsyncStorage.getItem(SEEN_KEY));
  } catch {
    return false; // never block Home on storage trouble
  }
}

export async function markTutorialSeen() {
  try {
    await AsyncStorage.setItem(SEEN_KEY, new Date().toISOString());
  } catch {
    // worst case it shows again next launch
  }
}
