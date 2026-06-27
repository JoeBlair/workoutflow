import React from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet, Linking, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Constants from 'expo-constants';

import { Masthead, Eyebrow, Rule } from '../components/ui';
import { colors, fonts } from '../theme/colors';

const SUPPORT_EMAIL = 'josephpmblair@gmail.com';
const VERSION = Constants.expoConfig?.version || '1.0.0';

export default function AboutScreen() {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Image source={require('../../assets/logo.png')} style={styles.logo} resizeMode="contain" />
        <Eyebrow color={colors.muted}>About</Eyebrow>
        <Masthead size={38} style={{ marginTop: 4 }}>
          WorkoutFlow
        </Masthead>
        <Text style={styles.tag}>20 minutes. Every day. No fuss.</Text>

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

        <Rule style={{ marginVertical: 24 }} />

        <Text style={styles.section}>YOUR PRIVACY</Text>
        <Text style={styles.body}>
          Everything stays on this device. No account, no sign-up, no tracking, and nothing
          is sent anywhere. Your training is yours.
        </Text>

        <Text style={styles.section}>SUPPORT</Text>
        <Pressable onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}>
          <Text style={styles.link}>{SUPPORT_EMAIL}</Text>
        </Pressable>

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
  logo: { width: 88, height: 88, marginBottom: 8, marginLeft: -6 },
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
