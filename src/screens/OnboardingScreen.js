import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';

import { useApp } from '../context/AppContext';
import { GOAL_LIST, LEVELS } from '../utils/schedule';
import { Masthead, Eyebrow, Button, Dots } from '../components/ui';
import { colors, fonts } from '../theme/colors';

// First-run personalisation. Three quick steps — goal, fitness level, the kit you
// own — then we build a plan fitted to you. Also reused (single steps) from the
// Profile tab via the `only` route param.
const STEPS = ['goal', 'level', 'equipment'];

export default function OnboardingScreen() {
  const { saveProfile, equipment, goal, fitnessLevel, ownedEquipment } = useApp();
  const [step, setStep] = useState(0);
  const [pickGoal, setPickGoal] = useState(goal || null);
  const [pickLevel, setPickLevel] = useState(fitnessLevel || 'returning');
  const [owned, setOwned] = useState(() => new Set(ownedEquipment || []));
  const [saving, setSaving] = useState(false);

  // De-duplicate equipment by category for the picker.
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

  const toggleCat = (cat) => {
    Haptics.selectionAsync().catch(() => {});
    setOwned((prev) => {
      const next = new Set(prev);
      next.has(cat) ? next.delete(cat) : next.add(cat);
      return next;
    });
  };

  const next = () => {
    Haptics.selectionAsync().catch(() => {});
    if (step < STEPS.length - 1) setStep(step + 1);
    else finish();
  };
  const back = () => setStep((s) => Math.max(0, s - 1));

  const finish = async () => {
    setSaving(true);
    await saveProfile({
      goal: pickGoal,
      fitnessLevel: pickLevel,
      ownedEquipment: [...owned],
    });
    // No navigation needed — the root gate swaps to the tabs once goal is set.
  };

  const which = STEPS[step];
  const canNext = which === 'goal' ? !!pickGoal : which === 'level' ? !!pickLevel : true;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Dots count={STEPS.length} index={step} />
        {step > 0 && (
          <Pressable onPress={back} hitSlop={12}>
            <Text style={styles.back}>Back</Text>
          </Pressable>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {which === 'goal' && (
          <>
            <Eyebrow color={colors.accent}>Step 1 · Your goal</Eyebrow>
            <Masthead size={34} style={styles.title}>
              What are you training for?
            </Masthead>
            <Text style={styles.sub}>This sets your weekly mix of workouts and runs.</Text>
            <View style={styles.list}>
              {GOAL_LIST.map((g) => {
                const on = pickGoal === g.key;
                return (
                  <Pressable key={g.key} onPress={() => setPickGoal(g.key)} style={[styles.card, on && styles.cardOn]}>
                    <Text style={[styles.cardTitle, on && { color: colors.accent }]}>{g.label}</Text>
                    <Text style={styles.cardBlurb}>{g.blurb}</Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}

        {which === 'level' && (
          <>
            <Eyebrow color={colors.accent}>Step 2 · Where you&apos;re at</Eyebrow>
            <Masthead size={34} style={styles.title}>
              How&apos;s your fitness?
            </Masthead>
            <Text style={styles.sub}>We&apos;ll set your rep targets to match — you can change this anytime.</Text>
            <View style={styles.list}>
              {LEVELS.map((l) => {
                const on = pickLevel === l.key;
                return (
                  <Pressable key={l.key} onPress={() => setPickLevel(l.key)} style={[styles.card, on && styles.cardOn]}>
                    <Text style={[styles.cardTitle, on && { color: colors.accent }]}>{l.label}</Text>
                    <Text style={styles.cardBlurb}>{l.blurb}</Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}

        {which === 'equipment' && (
          <>
            <Eyebrow color={colors.accent}>Step 3 · Your kit</Eyebrow>
            <Masthead size={34} style={styles.title}>
              What have you got?
            </Masthead>
            <Text style={styles.sub}>
              Pick what you own. We&apos;ll favour it — but bodyweight is always in the mix.
            </Text>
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
          </>
        )}
      </ScrollView>

      <View style={styles.bottom}>
        <Button
          title={
            saving
              ? 'Building your plan…'
              : which === 'equipment'
              ? 'Start my plan'
              : 'Continue'
          }
          disabled={!canNext || saving}
          onPress={next}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 8,
    paddingBottom: 4,
  },
  back: { fontSize: 14, color: colors.muted, fontWeight: fonts.weightMed },
  scroll: { padding: 22, paddingTop: 14, paddingBottom: 20 },
  title: { marginTop: 6 },
  sub: { fontSize: 14, color: colors.muted, marginTop: 10, lineHeight: 20 },
  list: { marginTop: 22, gap: 12 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.line,
    padding: 18,
  },
  cardOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  cardTitle: { fontSize: 18, fontWeight: fonts.weightBold, color: colors.ink },
  cardBlurb: { fontSize: 14, color: colors.muted, marginTop: 4 },
  grid: { marginTop: 22, flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: {
    width: '47%',
    flexGrow: 1,
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.line,
    paddingVertical: 22,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tileOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  tileName: { fontSize: 15, fontWeight: fonts.weightBold, color: colors.charcoal, flexShrink: 1 },
  tileCheck: { fontSize: 16, fontWeight: fonts.weightBlack, color: colors.accent, marginLeft: 8 },
  bottom: { paddingHorizontal: 22, paddingBottom: 14, paddingTop: 8 },
});
