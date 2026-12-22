import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';

import { useApp } from '../context/AppContext';
import { LEVELS, weekIndexFor } from '../utils/schedule';
import { sendFeedback } from '../utils/feedback';
import { APP_NAME, FEEDBACK_LABEL } from '../config';
import { getReminder, setReminder } from '../utils/reminders';
import { Masthead, Eyebrow, DaysPicker } from '../components/ui';
import { colors, fonts } from '../theme/colors';

const REMINDER_TIMES = [
  ['Morning', 7],
  ['Midday', 12],
  ['After work', 17],
  ['Evening', 19],
  ['Night', 21],
];
const hhmm = (h) => `${String(h).padStart(2, '0')}:00`;

export default function ProfileScreen() {
  const navigation = useNavigation();
  const { days, fitnessLevel, ownedEquipment, equipment, saveProfile, setDays, startDate } = useApp();

  const equipCats = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const e of equipment) {
      if (seen.has(e.category)) continue;
      seen.add(e.category);
      out.push({ category: e.category, name: e.name });
    }
    return out;
  }, [equipment]);

  const owned = useMemo(() => new Set(ownedEquipment || []), [ownedEquipment]);

  // Daily reminder (stored in AsyncStorage via reminders util, not the DB).
  const [reminder, setRem] = useState({ enabled: false, hour: 19, minute: 0 });
  useEffect(() => {
    let on = true;
    getReminder().then((r) => on && setRem(r));
    return () => {
      on = false;
    };
  }, []);

  const applyReminder = async (next) => {
    Haptics.selectionAsync().catch(() => {});
    setRem(next); // optimistic
    const res = await setReminder(next);
    if (res.denied) {
      setRem({ ...next, enabled: false });
      Alert.alert(
        'Notifications are off',
        'Turn on notifications for Beansprout in Settings to get a daily reminder.'
      );
    }
  };

  const toggleReminder = () =>
    applyReminder({ ...reminder, enabled: !reminder.enabled, minute: 0 });
  const pickTime = (hour) => applyReminder({ ...reminder, enabled: true, hour, minute: 0 });

  const setLevel = (key) => {
    Haptics.selectionAsync().catch(() => {});
    saveProfile({ fitnessLevel: key });
  };

  const toggleCat = (cat) => {
    Haptics.selectionAsync().catch(() => {});
    const next = new Set(owned);
    next.has(cat) ? next.delete(cat) : next.add(cat);
    saveProfile({ ownedEquipment: [...next] });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Eyebrow color={colors.accent}>Your profile</Eyebrow>
        <Masthead size={36} style={{ marginTop: 4 }}>
          You
        </Masthead>

        {/* Days per week */}
        <Text style={styles.section}>DAYS A WEEK</Text>
        <DaysPicker value={days} onChange={(d) => setDays(d)} />

        {/* Fitness level */}
        <Text style={styles.section}>FITNESS LEVEL</Text>
        <View style={styles.levelRow}>
          {LEVELS.map((l) => {
            const on = fitnessLevel === l.key;
            return (
              <Pressable key={l.key} onPress={() => setLevel(l.key)} style={[styles.levelPill, on && styles.levelPillOn]}>
                <Text style={[styles.levelText, on && styles.levelTextOn]}>{l.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.note}>
          {LEVELS.find((l) => l.key === fitnessLevel)?.blurb || 'Sets how heavy your rep targets are.'}
        </Text>

        {/* Equipment */}
        <Text style={styles.section}>MY KIT</Text>
        <View style={styles.grid}>
          {equipCats.map((e) => {
            const on = owned.has(e.category);
            return (
              <Pressable key={e.category} onPress={() => toggleCat(e.category)} style={[styles.tile, on && styles.tileOn]}>
                <Text style={[styles.tileName, on && { color: colors.accent }]}>{e.name}</Text>
                {on && <Text style={styles.tileCheck}>✓</Text>}
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.note}>We favour your kit when building sessions. Bodyweight is always available.</Text>

        {/* Daily reminder */}
        <Text style={styles.section}>DAILY REMINDER</Text>
        <Pressable onPress={toggleReminder} style={styles.remRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.remTitle}>Nudge me to train</Text>
            <Text style={styles.remSub}>
              {reminder.enabled ? `Every day at ${hhmm(reminder.hour)}` : 'Off'}
            </Text>
          </View>
          <View style={[styles.switch, reminder.enabled && styles.switchOn]}>
            <View style={[styles.knob, reminder.enabled && styles.knobOn]} />
          </View>
        </Pressable>
        {reminder.enabled && (
          <View style={styles.timeRow}>
            {REMINDER_TIMES.map(([label, hour]) => {
              const on = reminder.hour === hour;
              return (
                <Pressable key={hour} onPress={() => pickTime(hour)} style={[styles.timePill, on && styles.timePillOn]}>
                  <Text style={[styles.timeLabel, on && styles.timeLabelOn]}>{label}</Text>
                  <Text style={[styles.timeHour, on && styles.timeLabelOn]}>{hhmm(hour)}</Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <Pressable onPress={() => navigation.navigate('Progress')} style={[styles.aboutRow, { marginTop: 28 }]}>
          <Text style={[styles.aboutText, { color: colors.ink }]}>Progress — photos & weight</Text>
          <Text style={styles.aboutChevron}>›</Text>
        </Pressable>
        <Pressable onPress={() => navigation.navigate('About')} style={styles.aboutRow}>
          <Text style={styles.aboutText}>About {APP_NAME}</Text>
          <Text style={styles.aboutChevron}>›</Text>
        </Pressable>
        <Pressable
          onPress={() =>
            sendFeedback({ week: startDate ? weekIndexFor(startDate, new Date()) + 1 : null, context: 'Settings' })
          }
          style={styles.aboutRow}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.aboutText, { color: colors.ink }]}>{FEEDBACK_LABEL}</Text>
            <Text style={styles.feedbackSub}>Something confusing or broken? We read every message.</Text>
          </View>
          <Text style={styles.aboutChevron}>›</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  feedbackSub: { fontSize: 12.5, color: colors.muted, marginTop: 3 },
  scroll: { padding: 22, paddingBottom: 40 },
  section: {
    fontSize: 11.5,
    fontWeight: fonts.weightBlack,
    letterSpacing: 1.2,
    color: colors.muted,
    marginTop: 28,
    marginBottom: 10,
  },
  goalCard: { flexDirection: 'row', alignItems: 'center' },
  goalTitle: { fontSize: 18, fontWeight: fonts.weightBold, color: colors.ink },
  goalBlurb: { fontSize: 13, color: colors.muted, marginTop: 3 },
  change: { fontSize: 14, fontWeight: fonts.weightBold, color: colors.accent },
  levelRow: { flexDirection: 'row', gap: 8 },
  levelPill: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.card,
    alignItems: 'center',
  },
  levelPillOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  levelText: { fontSize: 13, fontWeight: fonts.weightBold, color: colors.muted, textAlign: 'center' },
  levelTextOn: { color: colors.accent },
  note: { fontSize: 13, color: colors.muted, marginTop: 10, lineHeight: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: {
    width: '47%',
    flexGrow: 1,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.line,
    paddingVertical: 18,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tileOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  tileName: { fontSize: 15, fontWeight: fonts.weightBold, color: colors.charcoal, flexShrink: 1 },
  tileCheck: { fontSize: 16, fontWeight: fonts.weightBlack, color: colors.accent, marginLeft: 8 },
  aboutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    paddingVertical: 8,
  },
  aboutText: { fontSize: 15, color: colors.muted, fontWeight: fonts.weightMed },
  aboutChevron: { fontSize: 20, color: colors.muted },

  remRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  remTitle: { fontSize: 16, fontWeight: fonts.weightBold, color: colors.ink },
  remSub: { fontSize: 13, color: colors.muted, marginTop: 3 },
  switch: { width: 48, height: 28, borderRadius: 14, backgroundColor: colors.line, padding: 3, justifyContent: 'center' },
  switchOn: { backgroundColor: colors.ink },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.white, alignSelf: 'flex-start' },
  knobOn: { alignSelf: 'flex-end' },
  timeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  timePill: {
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.card,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  timePillOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  timeLabel: { fontSize: 13, fontWeight: fonts.weightBold, color: colors.charcoal },
  timeHour: { fontSize: 11, color: colors.muted, marginTop: 2, fontWeight: fonts.weightMed },
  timeLabelOn: { color: colors.accent },
});
