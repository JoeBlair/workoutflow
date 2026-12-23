import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';

import { useApp } from '../context/AppContext';
import { weekSessions, weekIndexFor, weekPhase, daysLabel } from '../utils/schedule';
import { formatLabel } from '../utils/formats';
import { dayKey } from '../utils/streak';
import { Masthead, Eyebrow, Card, Button } from '../components/ui';
import Sprout from '../components/Sprout';
import { shouldShowTutorial } from '../utils/tutorial';
import { colors, fonts, sessionColor } from '../theme/colors';

function greeting(date = new Date()) {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function WeekScreen() {
  const navigation = useNavigation();
  const { days, startDate, fitnessLevel, recentSessions, streak, ownedEquipment } = useApp();

  const weekIndex = useMemo(
    () => (startDate ? weekIndexFor(startDate, new Date()) : 0),
    [startDate]
  );
  const sessions = useMemo(
    () => weekSessions(days, weekIndex, fitnessLevel),
    [days, weekIndex, fitnessLevel]
  );
  const doneSlots = useMemo(() => {
    const s = new Set();
    for (const r of recentSessions) if (r.completedAt && r.planSlot) s.add(r.planSlot);
    return s;
  }, [recentSessions]);
  const doneCount = sessions.filter((s) => doneSlots.has(s.id)).length;
  const upNext = sessions.find((s) => !doneSlots.has(s.id)) || null;
  const weekDone = sessions.length > 0 && !upNext;
  const phase = weekPhase(weekIndex, fitnessLevel);
  const today = dayKey(new Date());
  const trainedToday = recentSessions.some((r) => r.completedAt && r.date === today);

  // First visit (new install, or first launch after an update): the starter tutorial.
  useEffect(() => {
    let live = true;
    shouldShowTutorial().then((show) => {
      if (live && show) navigation.navigate('Tutorial');
    });
    return () => {
      live = false;
    };
  }, [navigation]);

  // Sprout says hello when you arrive, then settles into whatever fits the day.
  const [greeted, setGreeted] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGreeted(true), 3200);
    return () => clearTimeout(t);
  }, []);
  const sproutMode = weekDone
    ? 'celebrate'
    : trainedToday
      ? 'hydrate'
      : !greeted
        ? 'wave'
        : phase.type === 'deload'
          ? 'stretch'
          : 'idle';

  const act = (session) => {
    if (doneSlots.has(session.id)) return;
    // No kit at all → nothing to ask; go straight to a bodyweight session.
    if (!ownedEquipment || ownedEquipment.length === 0) {
      navigation.navigate('Suggestion', { equipmentIds: [], selectedCategories: [], modes: {}, session });
    } else {
      navigation.navigate('Equipment', { session });
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Hero: Sprout + what to do now */}
        <View style={styles.hero}>
          <View style={styles.heroText}>
            <Eyebrow color={colors.accent}>{greeting()}</Eyebrow>
            <Masthead size={30} style={{ marginTop: 4 }}>
              {weekDone ? 'Week done!' : trainedToday ? 'Nice work today' : upNext ? "Let's train" : 'Rest up'}
            </Masthead>
            <Text style={styles.heroSub}>
              {weekDone
                ? 'Every session ticked off. Sprout is proud of you.'
                : trainedToday
                  ? 'Drink some water. Go again whenever you’re ready.'
                  : phase.type === 'deload'
                    ? 'Easy week — lighter targets so you come back stronger.'
                    : '20 minutes. Sprout will tell you exactly what to do.'}
            </Text>
          </View>
          <Sprout mode={sproutMode} size={130} />
        </View>

        {upNext && (
          <Card style={styles.next}>
            <Text style={styles.nextEyebrow}>UP NEXT</Text>
            <Text style={styles.nextTitle}>{upNext.label}</Text>
            <Text style={styles.nextMeta}>{formatLabel(upNext.format)} · 20 min</Text>
            <Button title="Start workout" onPress={() => act(upNext)} style={{ marginTop: 16 }} />
          </Card>
        )}

        <Eyebrow color={colors.accent} style={{ marginTop: 28 }}>
          {days ? daysLabel(days) : 'Your plan'} · Week {weekIndex + 1} · {phase.label}
        </Eyebrow>
        <Masthead size={24} style={{ marginTop: 4 }}>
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
            const tone = sessionColor(s.format);
            return (
              <Pressable
                key={s.id}
                onPress={() => act(s)}
                disabled={done}
                style={[styles.row, done && styles.rowDone]}
              >
                <View style={[styles.accentBar, { backgroundColor: tone.main }]} />
                <View style={[styles.kind, { backgroundColor: tone.soft }]}>
                  <Text style={[styles.kindText, { color: tone.main }]}>{formatLabel(s.format)}</Text>
                </View>
                <View style={styles.labelCol}>
                  <Text style={[styles.label, done && styles.labelDone]}>{s.label}</Text>
                </View>
                <View style={[styles.status, done && { backgroundColor: colors.success, borderColor: colors.success }]}>
                  {done ? <Text style={styles.tick}>✓</Text> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 22, paddingBottom: 40 },
  hero: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  heroText: { flex: 1, paddingBottom: 18, paddingRight: 8 },
  heroSub: { fontSize: 14, color: colors.charcoal, marginTop: 8, lineHeight: 20 },
  next: { padding: 20, marginTop: 4 },
  nextEyebrow: { fontSize: 11, fontWeight: fonts.weightBlack, letterSpacing: 1.2, color: colors.muted },
  nextTitle: { fontSize: 22, fontWeight: fonts.weightBlack, color: colors.ink, marginTop: 6, letterSpacing: -0.4 },
  nextMeta: { fontSize: 14, color: colors.charcoal, marginTop: 4 },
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
