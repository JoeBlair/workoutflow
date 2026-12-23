import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';

import { useApp } from '../context/AppContext';
import { buildWorkout, swapExercise } from '../utils/suggest';
import { pickFormat, formatLabel } from '../utils/formats';
import { Masthead, Eyebrow, Card, Button, Rule } from '../components/ui';
import { colors, fonts, sessionColor } from '../theme/colors';

const FORMAT_BLURB = {
  amrap: 'As many rounds as possible in 20 minutes.',
  emom: 'Every minute on the minute, for 20 minutes.',
  tabata: '20s on / 10s off · 8 rounds × 4 blocks.',
  quality: 'Strength — 20 minutes at a controlled pace. Move well, quality reps, no rush.',
};

function daysSinceEpoch() {
  return Math.floor(Date.now() / 86400000);
}

export default function SuggestionScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { equipmentIds, selectedCategories, modes, session } = route.params || {};
  const { gap, movements, recentSessions, progress, fitnessLevel } = useApp();
  const level = session?.level ?? fitnessLevel ?? null;

  const selectedEquip = useMemo(() => new Set(selectedCategories || []), [selectedCategories]);

  // Format comes from the chosen weekly-plan session; fall back to the daily pick.
  const fallback = useMemo(() => {
    const last = recentSessions.find((s) => s.format)?.format || null;
    return pickFormat(daysSinceEpoch(), last);
  }, [recentSessions]);
  const format = session?.format || fallback;

  const workout = useMemo(
    () =>
      buildWorkout({
        format,
        gap,
        movements,
        selectedEquip,
        intensity: session?.intensity ?? 1,
        progress,
        focusGroups: session?.focusGroups ?? null,
        roll: session?.seed ?? 0, // variety: same-focus days pick different movements
        phaseType: session?.phaseType ?? 'build',
        level,
      }),
    [format, gap, movements, selectedEquip, session, progress, level]
  );

  // Swaps are local to this preview: the user's edited list, reset whenever the
  // generated workout itself changes.
  const [edited, setEdited] = useState(null);
  const [noAlt, setNoAlt] = useState(null); // movement id with no alternative (brief hint)
  useEffect(() => setEdited(null), [workout]);
  const exercises = edited || workout.exercises;

  const swap = (index) => {
    const next = swapExercise({
      exercises,
      index,
      movements,
      selectedEquip,
      intensity: session?.intensity ?? 1,
      progress,
      format,
      phaseType: session?.phaseType ?? 'build',
      level,
    });
    if (!next) {
      setNoAlt(exercises[index].movement.id);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      return;
    }
    setNoAlt(null);
    Haptics.selectionAsync().catch(() => {});
    setEdited(next);
  };

  const tone = sessionColor(format);
  const canStart = exercises.length > 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Eyebrow color={tone.main}>
          {session?.focus ? `${session.focus} · 20 min` : 'Today · 20 minutes'}
        </Eyebrow>
        <Masthead size={44} style={{ marginTop: 4 }}>
          {formatLabel(format)}
        </Masthead>
        <Text style={styles.blurb}>{FORMAT_BLURB[format]}</Text>

        <Card style={{ marginTop: 18 }}>
          {canStart ? (
            exercises.map((x, i) => {
              // Show ↑/↓ when the progression engine has tuned this move from its
              // baseline — so you can see the app adapting to your effort.
              const learned = progress?.[x.movement.id];
              const adj = learned != null && learned !== x.movement.target
                ? (learned > x.movement.target ? '↑' : '↓')
                : '';
              return (
                <View key={`${i}-${x.movement.id}`}>
                  <View style={styles.exRow}>
                    <Pressable
                      style={styles.exMain}
                      onPress={() =>
                        navigation.navigate('Exercise', { movement: x.movement, target: x.target, unit: x.unit })
                      }
                    >
                      <Text style={styles.row}>
                        {i + 1}. {x.movement.name}
                        <Text style={[styles.demoHint, { color: tone.main }]}>  ⓘ</Text>
                      </Text>
                      <Text style={[styles.sets, { color: tone.main }]}>
                        {format === 'tabata' ? (
                          '20s max'
                        ) : (
                          <>
                            {adj ? `${adj} ` : ''}
                            {x.unit === 'sec' ? `${x.target}s` : `× ${x.target}`}
                            {x.movement.unilateral ? '/side' : ''}
                          </>
                        )}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => swap(i)}
                      hitSlop={10}
                      style={styles.swapBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Swap ${x.movement.name} for a different exercise`}
                    >
                      <Text style={styles.swapText}>⇄ Swap</Text>
                    </Pressable>
                  </View>
                  {noAlt === x.movement.id && (
                    <Text style={styles.noAlt}>No other option with your kit for this one.</Text>
                  )}
                </View>
              );
            })
          ) : (
            <Text style={styles.muted}>No moves match. Go back and select equipment.</Text>
          )}
          {canStart && (
            <>
              <Rule style={{ marginVertical: 12 }} />
              <Text style={styles.muted}>Tap a move (ⓘ) to see how it’s done, or Swap it for another.</Text>
            </>
          )}
        </Card>
      </ScrollView>

      <View style={styles.bottom}>
        <Button
          title="Start"
          disabled={!canStart}
          onPress={() =>
            navigation.navigate('Run', {
              format,
              exercises,
              equipmentIds,
              modes,
              planSlot: session?.id ?? null,
            })
          }
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 22, paddingBottom: 20 },
  blurb: { fontSize: 15, color: colors.charcoal, marginTop: 8 },
  previewHint: { fontSize: 11, color: colors.muted, marginTop: 4, fontStyle: 'italic' },
  muted: { fontSize: 13, color: colors.muted },
  exRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7 },
  exMain: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  swapBtn: {
    marginLeft: 12,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    backgroundColor: colors.bg,
  },
  swapText: { fontSize: 12.5, fontWeight: fonts.weightBold, color: colors.charcoal },
  noAlt: { fontSize: 12.5, color: colors.muted, marginTop: -2, marginBottom: 6, marginLeft: 18 },
  row: { fontSize: 16, color: colors.ink, flexShrink: 1, paddingRight: 10 },
  demoHint: { color: colors.accent, fontSize: 14 },
  sets: { fontSize: 15, fontWeight: fonts.weightBold, color: colors.accent },
  bottom: { paddingHorizontal: 22, paddingBottom: 14, paddingTop: 8 },
});
