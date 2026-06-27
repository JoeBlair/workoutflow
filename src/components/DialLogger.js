import React, { useMemo, useRef } from 'react';
import { View, Text, Pressable, PanResponder, StyleSheet } from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { colors, fonts } from '../theme/colors';

// Clean continuous ring (no tick marks, no start/end gap). Drag the ring to set
// the value by ABSOLUTE angle around a full 360° from the top, clockwise. A guard
// stops an accidental jump across the top seam (max↔min). Big centre button shows
// the value and logs on tap. One-thumb friendly.
const SIZE = 300;
const CX = 150;
const CY = 150;
const R = 122;
const STROKE = 9;
const CENTER_BTN = 150;

function polar(r, deg) {
  const a = ((deg - 90) * Math.PI) / 180;
  return { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a) };
}

// Arc clockwise from deg a0 to a1 (both measured clockwise from the top).
function describeArc(r, a0, a1) {
  const s = polar(r, a0);
  const e = polar(r, a1);
  const large = a1 - a0 <= 180 ? 0 : 1;
  return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`;
}

export default function DialLogger({
  value,
  onChange,
  onLog,
  min = 0,
  max = 30,
  step = 1,
  unit = 'reps',
  confirming = false,
  readOnly = false,
}) {
  const span = max - min || 1;
  const valToDeg = (v) => ((v - min) / span) * 360;

  // Degrees clockwise from the top (0 = 12 o'clock).
  const angleFromPoint = (x, y) => {
    let deg = (Math.atan2(y - CY, x - CX) * 180) / Math.PI + 90;
    if (deg < 0) deg += 360;
    return deg;
  };
  const angleToVal = (deg) => {
    const raw = min + (deg / 360) * span;
    return Math.max(min, Math.min(max, Math.round(raw / step) * step));
  };

  const valueRef = useRef(value);
  valueRef.current = value;

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: (e) => !readOnly && inRing(e),
        onMoveShouldSetPanResponder: (e) => !readOnly && inRing(e),
        onPanResponderGrant: (e) => handle(e),
        onPanResponderMove: (e) => handle(e),
      }),
    [readOnly, min, max, step] // eslint-disable-line react-hooks/exhaustive-deps
  );

  function inRing(e) {
    const { locationX, locationY } = e.nativeEvent;
    const d = Math.hypot(locationX - CX, locationY - CY);
    return d > CENTER_BTN / 2 + 4; // outside the centre button → it's a ring drag
  }
  function handle(e) {
    const { locationX, locationY } = e.nativeEvent;
    const v = angleToVal(angleFromPoint(locationX, locationY));
    // Guard the top seam: ignore a single move that would leap more than half the
    // range (i.e. wrap from near-max to near-min or vice-versa).
    if (Math.abs(v - valueRef.current) > span / 2) return;
    if (v !== valueRef.current) {
      valueRef.current = v;
      Haptics.selectionAsync().catch(() => {});
      onChange(v);
    }
  }

  const curDeg = valToDeg(value);
  const knob = polar(R, curDeg);
  const full = value >= max;

  return (
    <View style={styles.wrap}>
      <View style={{ width: SIZE, height: SIZE }} {...pan.panHandlers}>
        <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
          {/* Full continuous track */}
          <Circle cx={CX} cy={CY} r={R} stroke={colors.line} strokeWidth={STROKE} fill="none" />
          {/* Progress */}
          {full ? (
            <Circle cx={CX} cy={CY} r={R} stroke={colors.accent} strokeWidth={STROKE} fill="none" />
          ) : value > min ? (
            <Path
              d={describeArc(R, 0, curDeg)}
              stroke={colors.accent}
              strokeWidth={STROKE}
              strokeLinecap="round"
              fill="none"
            />
          ) : null}
          {!readOnly && (
            <Circle cx={knob.x} cy={knob.y} r={13} fill={colors.accent} stroke={colors.bg} strokeWidth={4} />
          )}
        </Svg>

        <Pressable onPress={onLog} style={[styles.center, confirming && styles.centerConfirm]}>
          <Text style={[styles.value, confirming && styles.valueConfirm]}>
            {unit === 'weight' ? `${value}kg` : value}
          </Text>
          <Text style={[styles.label, confirming && styles.valueConfirm]}>
            {confirming ? 'logged' : unit}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  center: {
    position: 'absolute',
    width: CENTER_BTN,
    height: CENTER_BTN,
    top: (SIZE - CENTER_BTN) / 2,
    left: (SIZE - CENTER_BTN) / 2,
    borderRadius: CENTER_BTN / 2,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerConfirm: { backgroundColor: colors.success },
  value: { fontSize: 52, fontWeight: fonts.weightBlack, color: colors.ink, lineHeight: 56, letterSpacing: -1 },
  valueConfirm: { color: colors.white },
  label: { fontSize: 12, fontWeight: fonts.weightBold, letterSpacing: 1.5, textTransform: 'uppercase', color: colors.muted, marginTop: 3 },
});
