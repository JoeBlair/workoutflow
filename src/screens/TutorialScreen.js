import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';

import { Masthead, Eyebrow, Button, Dots } from '../components/ui';
import Sprout from '../components/Sprout';
import { markTutorialSeen } from '../utils/tutorial';
import { colors, fonts } from '../theme/colors';

// Starter tutorial: four short cards, Sprout demonstrating each one.
const CARDS = [
  {
    mode: 'wave',
    eyebrow: 'Your week',
    title: "Hi, I'm Sprout.",
    body: "Each week I plan a few 20-minute workouts for you. Do them in any order, on whichever days suit you. Miss one and nothing resets.",
  },
  {
    mode: 'press',
    eyebrow: 'Before you start',
    title: 'Check the moves.',
    body: "Tap Start workout on Home to see today's moves. Tap ⓘ to see how one is done, or Swap it for another that works the same muscles.",
  },
  {
    mode: 'squat',
    eyebrow: 'During the workout',
    title: 'Put the phone down.',
    body: 'A big clock and beeps run the session, so you can train hands-free. Pause whenever you need to. In EMOM you can skip a minute and rest.',
  },
  {
    mode: 'celebrate',
    eyebrow: 'Afterwards',
    title: 'Tell me how it felt.',
    body: 'Rate each workout. Too easy and your targets go up; too hard and they come down. Every fourth week is an easier one, so you recover and keep getting stronger.',
  },
];

export default function TutorialScreen() {
  const navigation = useNavigation();
  const [i, setI] = useState(0);
  const card = CARDS[i];
  const last = i === CARDS.length - 1;

  // Seen as soon as it opens, so closing it any way (swipe, Skip) counts.
  useEffect(() => {
    markTutorialSeen();
  }, []);

  const close = () => navigation.goBack();
  const next = () => {
    Haptics.selectionAsync().catch(() => {});
    if (last) close();
    else setI(i + 1);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Dots count={CARDS.length} index={i} />
        {!last && (
          <Pressable onPress={close} hitSlop={12} accessibilityRole="button">
            <Text style={styles.skip}>Skip</Text>
          </Pressable>
        )}
      </View>

      <View style={styles.body}>
        <Sprout key={card.mode} mode={card.mode} size={220} style={styles.sprout} />
        <Eyebrow color={colors.accent}>{card.eyebrow}</Eyebrow>
        <Masthead size={34} style={styles.title}>
          {card.title}
        </Masthead>
        <Text style={styles.text}>{card.body}</Text>
      </View>

      <View style={styles.bottom}>
        {i > 0 && (
          <Button title="Back" kind="ghost" onPress={() => setI(i - 1)} style={styles.backBtn} />
        )}
        <Button title={last ? "Let's go" : 'Next'} onPress={next} style={{ flex: 1 }} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingTop: 10,
    minHeight: 32,
  },
  skip: { fontSize: 15, color: colors.muted, fontWeight: fonts.weightBold },
  body: { flex: 1, justifyContent: 'center', paddingHorizontal: 26 },
  sprout: { alignSelf: 'center', marginBottom: 18 },
  title: { marginTop: 6 },
  text: { fontSize: 17, lineHeight: 25, color: colors.charcoal, marginTop: 12 },
  bottom: { flexDirection: 'row', gap: 10, paddingHorizontal: 22, paddingBottom: 14, paddingTop: 8 },
  backBtn: { flex: 0.6 },
});
