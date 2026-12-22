import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { View, Text, Pressable, Animated, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, fonts } from '../theme/colors';
import Sprout from './Sprout';
import { maybeAskForReview } from '../utils/review';

// Headline + line keyed to how hard it felt — ties the moment to the RPE that
// drives progression (an easy day tells you targets will rise).
function message(rpe) {
  if (rpe == null) return ['DONE', 'Another one banked.'];
  if (rpe >= 9) return ['BRUTAL', 'You emptied the tank. Respect.'];
  if (rpe >= 7) return ['STRONG WORK', "That's another one in the bank."];
  if (rpe >= 5) return ['NICE WORK', 'Solid, controlled session.'];
  return ['EASY DAY', "You had more in you — we'll nudge it up."];
}

const DOTS = 16;
const AUTO_MS = 2200;

export default function Celebration({ rpe, onDone }) {
  const [title, line] = message(rpe);

  // Leave once (timer or tap), then maybe show Apple's rating prompt on Home.
  const left = useRef(false);
  const finish = useCallback(() => {
    if (left.current) return;
    left.current = true;
    onDone();
    maybeAskForReview();
  }, [onDone]);

  const enter = useRef(new Animated.Value(0)).current; // character/text
  const burst = useRef(new Animated.Value(0)).current; // confetti

  // Fixed random spread per mount.
  const dots = useMemo(
    () =>
      Array.from({ length: DOTS }, () => ({
        x: (Math.random() * 2 - 1) * 150,
        y: -(80 + Math.random() * 240),
        size: 6 + Math.random() * 8,
        rot: Math.random() * 2 - 1,
        color: [colors.sage, colors.ink, colors.muted][Math.floor(Math.random() * 3)],
        delay: Math.random() * 120,
      })),
    []
  );

  useEffect(() => {
    Animated.parallel([
      Animated.spring(enter, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }),
      Animated.timing(burst, { toValue: 1, duration: 1100, useNativeDriver: true }),
    ]).start();
    const t = setTimeout(finish, AUTO_MS);
    return () => clearTimeout(t);
  }, [enter, burst, finish]);

  const charStyle = {
    opacity: enter,
    transform: [
      { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) },
      { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
    ],
  };

  return (
    <Pressable style={styles.fill} onPress={finish}>
      <SafeAreaView style={styles.fill}>
        <View style={styles.center}>
          {/* confetti */}
          <View style={styles.burstLayer} pointerEvents="none">
            {dots.map((d, i) => (
              <Animated.View
                key={i}
                style={{
                  position: 'absolute',
                  width: d.size,
                  height: d.size,
                  borderRadius: 2,
                  backgroundColor: d.color,
                  opacity: burst.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0, 1, 0] }),
                  transform: [
                    { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, d.x] }) },
                    { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, d.y] }) },
                    { rotate: burst.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${d.rot * 220}deg`] }) },
                  ],
                }}
              />
            ))}
          </View>

          <Animated.View style={[styles.charWrap, charStyle]}>
            <Sprout mode="celebrate" size={270} />
          </Animated.View>

          <Animated.View style={{ opacity: enter, alignItems: 'center' }}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.line}>{line}</Text>
          </Animated.View>
        </View>
        <Text style={styles.hint}>tap to continue</Text>
      </SafeAreaView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  burstLayer: { position: 'absolute', top: '34%', alignItems: 'center', justifyContent: 'center' },
  charWrap: { marginBottom: 12 },
  title: { fontSize: 40, fontWeight: fonts.weightBlack, color: colors.ink, letterSpacing: -1 },
  line: { fontSize: 16, color: colors.charcoal, marginTop: 8, textAlign: 'center' },
  hint: { textAlign: 'center', fontSize: 13, color: colors.muted, paddingBottom: 18 },
});
