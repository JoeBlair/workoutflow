import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';

import { useApp } from '../context/AppContext';
import { Masthead, Eyebrow, Button } from '../components/ui';
import { colors, fonts } from '../theme/colors';

// Dedicated equipment-picker screen. "What have you got out right now?" —
// defaults to nothing selected. Bodyweight is NOT here (always available).
export default function EquipmentScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const session = route.params?.session || null;
  const { equipment, ownedEquipment } = useApp();

  // Pre-select the kit you told us you own (from your profile) so a typical
  // session is one tap. You can still toggle for what's actually out today.
  const [selected, setSelected] = useState(() => {
    const owned = new Set(ownedEquipment || []);
    return new Set(equipment.filter((e) => owned.has(e.category)).map((e) => e.id));
  });
  // single | double, per tool that supports it (kettlebell, dumbbell)
  const [modes, setModes] = useState({ kettlebell: 'single', dumbbell: 'single' });
  const MODE_CATEGORIES = ['kettlebell', 'dumbbell'];

  const toggle = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const categories = useMemo(
    () => [...new Set(equipment.filter((e) => selected.has(e.id)).map((e) => e.category))],
    [equipment, selected]
  );

  const cont = () =>
    navigation.navigate('Suggestion', {
      equipmentIds: [...selected],
      selectedCategories: categories,
      modes,
      session,
    });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Eyebrow color={colors.accent}>Today&apos;s session</Eyebrow>
        <Masthead size={32} style={{ marginTop: 4 }}>
          What&apos;s out?
        </Masthead>
        <Text style={styles.sub}>Tap what you&apos;ve got to hand. Bodyweight is always included.</Text>

        <View style={styles.list}>
          {equipment.map((e) => {
            const on = selected.has(e.id);
            return (
              <View key={e.id}>
                <Pressable onPress={() => toggle(e.id)} style={[styles.row, on && styles.rowOn]}>
                  <View style={[styles.check, on && styles.checkOn]}>
                    {on && <Text style={styles.checkMark}>✓</Text>}
                  </View>
                  <Text style={[styles.name, on && styles.nameOn]}>{e.name}</Text>
                </Pressable>
                {MODE_CATEGORIES.includes(e.category) && on && (
                  <View style={styles.subToggle}>
                    {[
                      ['single', 'Single'],
                      ['double', 'Double'],
                    ].map(([m, label]) => (
                      <Pressable
                        key={m}
                        onPress={() => setModes((prev) => ({ ...prev, [e.category]: m }))}
                        style={[styles.subBtn, modes[e.category] === m && styles.subBtnOn]}
                      >
                        <Text style={[styles.subText, modes[e.category] === m && styles.subTextOn]}>
                          {label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>

      <View style={styles.bottom}>
        <Button title="See workout" onPress={cont} />
        {selected.size === 0 && <Text style={styles.hint}>Nothing selected → a bodyweight-only session</Text>}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 22, paddingBottom: 20 },
  sub: { fontSize: 14, color: colors.muted, marginTop: 10 },
  list: { marginTop: 22, gap: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  rowOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  checkOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  checkMark: { color: colors.white, fontWeight: fonts.weightBlack, fontSize: 13 },
  name: { flex: 1, fontSize: 16, color: colors.charcoal, fontWeight: fonts.weightMed },
  nameOn: { color: colors.ink },
  subToggle: { flexDirection: 'row', gap: 8, marginTop: 8, marginLeft: 38, marginBottom: 2 },
  subBtn: {
    paddingVertical: 7,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  subBtnOn: { backgroundColor: colors.accentSoft, borderColor: colors.accent },
  subText: { fontSize: 13, color: colors.muted, fontWeight: fonts.weightMed },
  subTextOn: { color: colors.accent },
  bottom: { paddingHorizontal: 22, paddingBottom: 14, paddingTop: 8 },
  hint: { fontSize: 12, color: colors.muted, textAlign: 'center', marginTop: 10 },
});
