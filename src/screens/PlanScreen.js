import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';

import { useApp } from '../context/AppContext';
import { weekSessions, weekIndexFor, weekPhase, BLOCK_WEEKS, GOALS } from '../utils/schedule';
import { Masthead, Eyebrow, Card, Button } from '../components/ui';
import { colors, fonts, sessionColor } from '../theme/colors';

export default function PlanScreen() {
  const navigation = useNavigation();
  const { goal, startDate, fitnessLevel, recentSessions } = useApp();
  const currentWeek = useMemo(
    () => (startDate ? weekIndexFor(startDate, new Date()) : 0),
    [startDate]
  );
  const doneSlots = useMemo(() => {
    const s = new Set();
    for (const r of recentSessions) if (r.completedAt && r.planSlot) s.add(r.planSlot);
    return s;
  }, [recentSessions]);

  const [open, setOpen] = useState(currentWeek);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Eyebrow color={colors.accent}>{GOALS[goal]?.label || 'Your plan'} · 8-week block</Eyebrow>
        <Masthead size={36} style={{ marginTop: 4 }}>
          The plan
        </Masthead>

        <View style={styles.list}>
          {Array.from({ length: BLOCK_WEEKS }, (_, i) => {
            const sessions = weekSessions(goal, i, fitnessLevel);
            const done = sessions.filter((s) => doneSlots.has(s.id)).length;
            const isCurrent = i === currentWeek;
            const isOpen = open === i;
            return (
              <Card key={i} style={[styles.weekCard, isCurrent && styles.weekCardCurrent]}>
                <Pressable onPress={() => setOpen(isOpen ? -1 : i)} style={styles.weekTop}>
                  <Text style={[styles.weekTitle, isCurrent && { color: colors.accent }]}>
                    Week {i + 1} · {weekPhase(i).label}
                    {isCurrent ? '  · now' : ''}
                  </Text>
                  <Text style={styles.weekCount}>
                    {done}/{sessions.length}  {isOpen ? '▾' : '▸'}
                  </Text>
                </Pressable>
                {isOpen && (
                  <View style={styles.detail}>
                    {sessions.map((s) => {
                      const isRun = s.kind === 'run';
                      const sdone = doneSlots.has(s.id);
                      const tone = sessionColor(isRun ? 'run' : s.format);
                      return (
                        <View key={s.id} style={styles.detailRow}>
                          <View style={[styles.dot, { backgroundColor: tone.main }]} />
                          <Text style={[styles.detailLabel, sdone && styles.detailDone]}>
                            {s.label}
                            {s.detail ? `  ·  ${s.detail}` : ''}
                          </Text>
                          {sdone && <Text style={[styles.detailTick, { color: colors.success }]}>✓</Text>}
                        </View>
                      );
                    })}
                  </View>
                )}
              </Card>
            );
          })}
        </View>

        <Button
          title="Change plan"
          kind="ghost"
          onPress={() => navigation.navigate('Goal')}
          style={{ marginTop: 22 }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 22, paddingBottom: 40 },
  list: { marginTop: 20, gap: 10 },
  weekCard: { paddingVertical: 14 },
  weekCardCurrent: { borderColor: colors.accent, borderWidth: 1.5 },
  weekTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  weekTitle: { fontSize: 16, fontWeight: fonts.weightBold, color: colors.ink },
  weekCount: { fontSize: 14, color: colors.muted, fontWeight: fonts.weightBold },
  detail: { marginTop: 12, gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 12 },
  detailRow: { flexDirection: 'row', alignItems: 'center' },
  dot: { width: 9, height: 9, borderRadius: 5, marginRight: 12 },
  detailLabel: { flex: 1, fontSize: 15, color: colors.charcoal },
  detailDone: { textDecorationLine: 'line-through', color: colors.muted },
  detailTick: { fontWeight: fonts.weightBlack },
});
