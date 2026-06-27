import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute } from '@react-navigation/native';

import { openDemo } from '../utils/demo';
import { Masthead, Eyebrow, Button, Rule } from '../components/ui';
import { colors, fonts } from '../theme/colors';

// "How to" sheet for a single movement: name, target muscle(s), coaching cue,
// and a Watch-demo button (in-app browser). Reached by tapping an exercise.
export default function ExerciseScreen() {
  const route = useRoute();
  const { movement, target, unit } = route.params || {};
  if (!movement) {
    return (
      <SafeAreaView style={styles.safe}>
        <Text style={styles.muted}>No exercise.</Text>
      </SafeAreaView>
    );
  }
  const primary = movement.muscles?.find((m) => m.emphasis === 'primary')?.name;
  const targetText = target != null ? (unit === 'sec' ? `${target}s` : `× ${target}`) : null;

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.body}>
        <Eyebrow color={colors.accent}>
          {primary ? primary.toUpperCase() : 'EXERCISE'}
          {targetText ? `  ·  ${targetText}${movement.unilateral ? '/side' : ''}` : ''}
        </Eyebrow>
        <Masthead size={30} style={{ marginTop: 6 }}>
          {movement.name}
        </Masthead>
        <Rule style={{ marginVertical: 18 }} />
        {movement.cue ? <Text style={styles.cue}>{movement.cue}</Text> : null}
      </View>
      <View style={styles.bottom}>
        <Button title="▶  Watch demo" onPress={() => openDemo(movement.name)} />
        <Text style={styles.note}>Opens a video demo. (Owned clips come later.)</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1, padding: 24, paddingTop: 28 },
  cue: { fontSize: 18, color: colors.charcoal, lineHeight: 26 },
  muted: { color: colors.muted, textAlign: 'center', marginTop: 60 },
  bottom: { padding: 22 },
  note: { fontSize: 12, color: colors.muted, textAlign: 'center', marginTop: 10 },
});
