import React from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Constants from 'expo-constants';

import { Masthead, Eyebrow, Rule } from '../components/ui';
import Sprout from '../components/Sprout';
import { colors, fonts } from '../theme/colors';
import { APP_NAME, FEEDBACK_LABEL } from '../config';
import { sendFeedback } from '../utils/feedback';
import { useNavigation } from '@react-navigation/native';
const VERSION = Constants.expoConfig?.version || '1.0.0';

export default function AboutScreen() {
  const navigation = useNavigation();
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Sprout mode="wave" size={130} style={styles.logo} />
        <Eyebrow color={colors.muted}>About</Eyebrow>
        <Masthead size={38} style={{ marginTop: 4 }}>
          {APP_NAME}
        </Masthead>
        <Text style={styles.tag}>Start small. Get strong.</Text>

        <Text style={styles.body}>
          A coach in your pocket: pick how many days a week you can train, and the app
          builds a balanced week — full body, upper and lower — then tells you exactly
          what to do each session. It adapts to how hard things feel, so it stays the
          right amount of challenging.
        </Text>
        <Text style={styles.body}>
          It builds muscle, conditioning and everyday strength through reps and effort —
          there&apos;s no weight to log and no numbers to chase.
        </Text>

        <Pressable onPress={() => navigation.navigate('Tutorial')} style={{ marginTop: 14 }}>
          <Text style={styles.link}>How Beansprout works →</Text>
        </Pressable>

        <Rule style={{ marginVertical: 24 }} />

        <Text style={styles.section}>STAY SAFE</Text>
        <Text style={styles.body}>
          Beansprout is general fitness guidance, not medical advice. Stop if something hurts.
          If you have an injury or a health condition, are pregnant, or aren&apos;t sure an
          exercise is right for you, check with a doctor or physio first.
        </Text>

        <Text style={styles.section}>YOUR PRIVACY</Text>
        <Text style={styles.body}>
          Everything stays on this device. No account, no sign-up, no tracking, and nothing
          is sent anywhere. Your training is yours.
        </Text>

        <Text style={styles.section}>SUPPORT</Text>
        <Pressable onPress={() => sendFeedback({ context: 'About' })}>
          <Text style={styles.link}>{FEEDBACK_LABEL} →</Text>
        </Pressable>
        <Text style={styles.meta}>Opens an email in your mail app. You see everything before it&apos;s sent.</Text>

        <Rule style={{ marginVertical: 24 }} />
        <Text style={styles.meta}>Version {VERSION}</Text>
        <Text style={styles.meta}>Made for people who just want to train.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 22, paddingBottom: 40 },
  logo: { marginBottom: 4, marginLeft: -10 },
  tag: { fontSize: 16, color: colors.charcoal, marginTop: 10, fontWeight: fonts.weightMed },
  body: { fontSize: 15, color: colors.charcoal, lineHeight: 22, marginTop: 12 },
  section: {
    fontSize: 11.5,
    fontWeight: fonts.weightBlack,
    letterSpacing: 1.2,
    color: colors.muted,
    marginTop: 24,
  },
  link: { fontSize: 16, color: colors.ink, fontWeight: fonts.weightBold, marginTop: 10 },
  meta: { fontSize: 13, color: colors.muted, marginTop: 6 },
});
