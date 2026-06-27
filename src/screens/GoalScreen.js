import React, { useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';

import { useApp } from '../context/AppContext';
import { GOAL_LIST } from '../utils/schedule';
import { Masthead, Eyebrow, Button } from '../components/ui';
import { colors, fonts } from '../theme/colors';

export default function GoalScreen() {
  const navigation = useNavigation();
  const { goal, setGoal } = useApp();
  const [pick, setPick] = useState(goal || null);
  const [saving, setSaving] = useState(false);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Eyebrow color={colors.accent}>Let&apos;s set your plan</Eyebrow>
        <Masthead size={34} style={{ marginTop: 4 }}>
          What are you training for?
        </Masthead>
        <Text style={styles.sub}>This sets your weekly mix. You can change it later.</Text>

        <View style={styles.list}>
          {GOAL_LIST.map((g) => {
            const on = pick === g.key;
            return (
              <Pressable key={g.key} onPress={() => setPick(g.key)} style={[styles.card, on && styles.cardOn]}>
                <Text style={[styles.cardTitle, on && { color: colors.accent }]}>{g.label}</Text>
                <Text style={styles.cardBlurb}>{g.blurb}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
      <View style={styles.bottom}>
        <Button
          title={saving ? 'Saving…' : 'Start my plan'}
          disabled={!pick || saving}
          onPress={async () => {
            setSaving(true);
            await setGoal(pick);
            if (navigation.canGoBack()) navigation.goBack(); // change-plan modal
          }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 22, paddingBottom: 20 },
  sub: { fontSize: 14, color: colors.muted, marginTop: 10 },
  list: { marginTop: 24, gap: 12 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: 18,
  },
  cardOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  cardTitle: { fontSize: 18, fontWeight: fonts.weightBold, color: colors.ink },
  cardBlurb: { fontSize: 14, color: colors.muted, marginTop: 4 },
  bottom: { paddingHorizontal: 22, paddingBottom: 14, paddingTop: 8 },
});
