import { Linking, Platform, Alert } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';

import { APP_NAME, SUPPORT_EMAIL } from '../config';

// "Ask Beansprout": opens the user's mail app with a pre-filled email. The diagnostic
// lines are visible in the draft, so the user sees everything before sending —
// nothing is sent automatically and no data leaves the phone otherwise.
export async function sendFeedback({ week, context } = {}) {
  const version = Constants.expoConfig?.version || '1.0.0';
  const build = Constants.expoConfig?.ios?.buildNumber || '';
  const lines = [
    '',
    '',
    '— Please keep the lines below, they help me fix things —',
    `${APP_NAME} ${version}${build ? ` (${build})` : ''}`,
    `${Platform.OS === 'ios' ? 'iOS' : 'Android'} ${Platform.Version}${Device.modelName ? ` · ${Device.modelName}` : ''}`,
    week ? `Plan week: ${week}` : null,
    context ? `From: ${context}` : null,
  ].filter((l) => l !== null);

  const subject = encodeURIComponent(`${APP_NAME} feedback`);
  const body = encodeURIComponent(lines.join('\n'));
  const url = `mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`;

  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('No mail app found', 'Set up Mail on this phone to send feedback, or use the support page linked in the App Store listing.');
  }
}
