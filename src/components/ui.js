import React from 'react';
import { Text, View, Pressable, StyleSheet } from 'react-native';
import { colors, fonts } from '../theme/colors';
import { DAY_OPTIONS, SPLITS } from '../utils/schedule';

const abbr = (f) => f.replace(' body', '');

// 1–6 days/week selector with a live preview of that week's split.
export function DaysPicker({ value, onChange }) {
  const split = SPLITS[value] || [];
  return (
    <View>
      <View style={styles.daysRow}>
        {DAY_OPTIONS.map((d) => {
          const on = value === d;
          return (
            <Pressable key={d} onPress={() => onChange(d)} style={[styles.dayPill, on && styles.dayPillOn]}>
              <Text style={[styles.dayPillText, on && styles.dayPillTextOn]}>{d}</Text>
            </Pressable>
          );
        })}
      </View>
      {value ? <Text style={styles.daysSplit}>{split.map(abbr).join('  ·  ')}</Text> : null}
    </View>
  );
}

// Quiet headline.
export function Masthead({ children, style, size = 30 }) {
  return <Text style={[styles.masthead, { fontSize: size }, style]}>{children}</Text>;
}

// Small, lightly-tracked label — calm section header.
export function Eyebrow({ children, style, color = colors.muted }) {
  return <Text style={[styles.eyebrow, { color }, style]}>{children}</Text>;
}

// Hairline divider.
export function Rule({ style }) {
  return <View style={[styles.rule, style]} />;
}

// Soft surface — minimal, hairline only.
export function Card({ children, style }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

// Bold little pill — format/kind identity badge. `tone` = a FORMAT/RUN colour pair.
export function Chip({ label, tone, style }) {
  const main = tone?.main || colors.accent;
  const soft = tone?.soft || colors.accentSoft;
  return (
    <View style={[styles.chip, { backgroundColor: soft }, style]}>
      <Text style={[styles.chipText, { color: main }]}>{label}</Text>
    </View>
  );
}

// Step progress dots (onboarding). Filled = done/current.
export function Dots({ count, index, style }) {
  return (
    <View style={[styles.dots, style]}>
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={[styles.dot, i === index && styles.dotOn, i < index && styles.dotDone]}
        />
      ))}
    </View>
  );
}

// Calm button. Primary = quiet ink; ghost = hairline.
export function Button({ title, onPress, disabled, kind = 'primary', style }) {
  const isPrimary = kind === 'primary';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.btn,
        isPrimary ? styles.btnPrimary : styles.btnGhost,
        disabled && { opacity: 0.35 },
        style,
      ]}
    >
      <Text style={[styles.btnText, isPrimary ? styles.btnTextPrimary : styles.btnTextGhost]}>
        {title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  masthead: { color: colors.ink, fontWeight: fonts.weightBlack, letterSpacing: -0.6 },
  chip: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5, alignSelf: 'flex-start' },
  chipText: { fontSize: 11, fontWeight: fonts.weightBlack, letterSpacing: 0.6 },
  dots: { flexDirection: 'row', gap: 7, alignItems: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.line },
  dotOn: { width: 22, backgroundColor: colors.accent },
  dotDone: { backgroundColor: colors.accent },
  daysRow: { flexDirection: 'row', gap: 8 },
  dayPill: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayPillOn: { borderColor: colors.ink, backgroundColor: colors.accentSoft },
  dayPillText: { fontSize: 20, fontWeight: fonts.weightBlack, color: colors.muted },
  dayPillTextOn: { color: colors.ink },
  daysSplit: { marginTop: 12, fontSize: 13, color: colors.muted, fontWeight: fonts.weightBold, letterSpacing: 0.3 },
  eyebrow: {
    fontSize: 11.5,
    fontWeight: fonts.weightMed,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
  card: {
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: 20,
  },
  btn: { paddingVertical: 17, borderRadius: 16, alignItems: 'center' },
  btnPrimary: { backgroundColor: colors.sage },
  btnGhost: { backgroundColor: 'transparent', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  btnText: { fontSize: 14, fontWeight: fonts.weightBold, letterSpacing: 0.4 },
  btnTextPrimary: { color: colors.white },
  btnTextGhost: { color: colors.charcoal },
});
