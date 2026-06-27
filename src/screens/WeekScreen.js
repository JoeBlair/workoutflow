import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet, Alert, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';

import { useApp } from '../context/AppContext';
import { weekSessions, weekIndexFor, weekPhase, GOALS } from '../utils/schedule';
import { Masthead, Eyebrow, Card } from '../components/ui';
import Celebration from '../components/Celebration';
import { colors, fonts, sessionColor } from '../theme/colors';

export default function WeekScreen() {
  const navigation = useNavigation();
  const { goal, startDate, fitnessLevel, recentSessions, streak, completeRun } = useApp();
  const [celebrate, setCelebrate] = useState(false);

  const weekIndex = useMemo(
    () => (startDate ? weekIndexFor(startDate, new Date()) : 0),
    [startDate]
  );
  const sessions = useMemo(
    () => weekSessions(goal, weekIndex, fitnessLevel),
    [goal, weekIndex, fitnessLevel]
  );
  const doneSlots = useMemo(() => {
    const s = new Set();
    for (const r of recentSessions) if (r.completedAt && r.planSlot) s.add(r.planSlot);
    return s;
  }, [recentSessions]);
  const doneCount = sessions.filter((s) => doneSlots.has(s.id)).length;

  const act = (session) => {
    if (doneSlots.has(session.id)) return;
    if (session.kind === 'workout') {
      navigation.navigate('Equipment', { session });
    } else {
      Alert.alert(session.label, 'Mark this run as done?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Done',
          onPress: async () => {
            const ok = await completeRun(session.id, null);
            if (ok) setCelebrate(true);
          },
        },
      ]);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Eyebrow color={colors.accent}>
          {GOALS[goal]?.label || 'Your plan'} · Week {weekIndex + 1} · {weekPhase(weekIndex).label}
        </Eyebrow>
        <Masthead size={36} style={{ marginTop: 4 }}>
          This week
        </Masthead>

        <View style={styles.summary}>
          <Card style={styles.sumCard}>
            <Text style={styles.sumNum}>{doneCount}/{sessions.length}</Text>
            <Text style={styles.sumLabel}>done</Text>
          </Card>
          <Card style={styles.sumCard}>
            <Text style={styles.sumNum}>{streak}</Text>
            <Text style={styles.sumLabel}>day streak</Text>
          </Card>
        </View>

        <Text style={styles.hint}>Do them in any order. Tap one to start.</Text>

        <View style={styles.list}>
          {sessions.map((s) => {
            const done = doneSlots.has(s.id);
            const isRun = s.kind === 'run';
            const tone = sessionColor(isRun ? 'run' : s.format);
            return (
              <Pressable
                key={s.id}
                onPress={() => act(s)}
                disabled={done}
                style={[styles.row, done && styles.rowDone]}
              >
                <View style={[styles.accentBar, { backgroundColor: tone.main }]} />
                <View style={[styles.kind, { backgroundColor: tone.soft }]}>
                  <Text style={[styles.kindText, { color: tone.main }]}>
                    {isRun ? 'RUN' : s.format.toUpperCase()}
                  </Text>
                </View>
                <View style={styles.labelCol}>
                  <Text style={[styles.label, done && styles.labelDone]}>{s.label}</Text>
                  {s.detail ? <Text style={styles.detail}>{s.detail}</Text> : null}
                </View>
                <View style={[styles.status, done && { backgroundColor: colors.success, borderColor: colors.success }]}>
                  {done ? <Text style={styles.tick}>✓</Text> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <Modal visible={celebrate} animationType="fade" onRequestClose={() => setCelebrate(false)}>
        <Celebration character="run" onDone={() => setCelebrate(false)} />
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 22, paddingBottom: 40 },
  summary: { flexDirection: 'row', gap: 12, marginTop: 16 },
  sumCard: { flex: 1, alignItems: 'center', paddingVertical: 16 },
  sumNum: { fontSize: 34, fontWeight: fonts.weightBlack, color: colors.ink, letterSpacing: -1 },
  sumLabel: { fontSize: 12, color: colors.muted, textTransform: 'uppercase', letterSpacing: 1, marginTop: 2 },
  hint: { fontSize: 13, color: colors.muted, marginTop: 20 },
  list: { marginTop: 10, gap: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    borderRadius: 16,
    paddingVertical: 16,
    paddingLeft: 22,
    paddingRight: 14,
    overflow: 'hidden',
  },
  rowDone: { opacity: 0.55 },
  accentBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 6 },
  kind: { minWidth: 58, height: 26, borderRadius: 8, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  kindText: { fontSize: 11, fontWeight: fonts.weightBlack, letterSpacing: 0.5 },
  labelCol: { flex: 1 },
  label: { fontSize: 16, color: colors.ink, fontWeight: fonts.weightMed },
  labelDone: { textDecorationLine: 'line-through', color: colors.muted },
  detail: { fontSize: 13, color: colors.muted, marginTop: 2 },
  status: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusDone: { backgroundColor: colors.success, borderColor: colors.success },
  tick: { color: colors.white, fontWeight: fonts.weightBlack, fontSize: 14 },
});
