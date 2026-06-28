import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';

import { useApp } from '../context/AppContext';
import { Masthead, Eyebrow, Chip } from '../components/ui';
import { colors, fonts } from '../theme/colors';

const FMT_LABEL = {
  amrap: 'AMRAP',
  emom: 'EMOM',
  tabata: 'TABATA',
  quality: 'QUALITY',
  for_time: 'FOR TIME',
};

// Browse the named workout library (CrossFit-style WODs). Tap one to do it.
export default function WorkoutsScreen() {
  const navigation = useNavigation();
  const { workouts } = useApp();
  const [equipOnly, setEquipOnly] = useState(false);

  const list = useMemo(() => {
    if (!equipOnly) return workouts;
    return workouts.filter((w) => (w.equipment || []).every((e) => e === 'bodyweight'));
  }, [workouts, equipOnly]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Eyebrow color={colors.muted}>The library</Eyebrow>
        <Masthead size={36} style={{ marginTop: 4 }}>
          Workouts
        </Masthead>
        <Text style={styles.sub}>Hand-picked WODs. Pick one and go — these sit alongside your daily plan.</Text>

        <Pressable onPress={() => setEquipOnly((v) => !v)} style={[styles.filter, equipOnly && styles.filterOn]}>
          <Text style={[styles.filterText, equipOnly && styles.filterTextOn]}>
            {equipOnly ? '✓ Bodyweight only' : 'Bodyweight only'}
          </Text>
        </Pressable>

        <View style={styles.list}>
          {list.map((w) => (
            <Pressable key={w.id} style={styles.card} onPress={() => navigation.navigate('WorkoutRun', { workout: w })}>
              <View style={styles.cardTop}>
                <Text style={styles.cardName}>{w.name}</Text>
                <Chip label={FMT_LABEL[w.format] || w.format.toUpperCase()} />
              </View>
              <Text style={styles.cardScheme} numberOfLines={2}>
                {w.scheme}
              </Text>
              <Text style={styles.cardMeta}>
                {w.capMinutes ? `${w.capMinutes} min cap` : ''}
                {(w.equipment || []).some((e) => e !== 'bodyweight') ? '  ·  needs kit' : '  ·  bodyweight'}
              </Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 22, paddingBottom: 40 },
  sub: { fontSize: 14, color: colors.muted, marginTop: 10, lineHeight: 20 },
  filter: {
    alignSelf: 'flex-start',
    marginTop: 16,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  filterOn: { borderColor: colors.ink, backgroundColor: colors.accentSoft },
  filterText: { fontSize: 13, color: colors.muted, fontWeight: fonts.weightBold },
  filterTextOn: { color: colors.ink },
  list: { marginTop: 16, gap: 12 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: 18,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardName: { fontSize: 18, fontWeight: fonts.weightBold, color: colors.ink, flexShrink: 1, paddingRight: 10 },
  cardScheme: { fontSize: 13, color: colors.charcoal, marginTop: 8, lineHeight: 19 },
  cardMeta: { fontSize: 12, color: colors.muted, marginTop: 8, fontWeight: fonts.weightMed },
});
