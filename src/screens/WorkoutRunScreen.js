import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, Pressable, Animated, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';

import { useApp } from '../context/AppContext';
import DialLogger from '../components/DialLogger';
import Celebration from '../components/Celebration';
import Sprout from '../components/Sprout';
import { Eyebrow } from '../components/ui';
import { emomMinuteMoves } from '../utils/formats';
import { initBeeper, disposeBeeper, beepTick, beepEnd } from '../utils/beeper';
import { colors, fonts } from '../theme/colors';

const LEAD_IN = 10; // "get ready" countdown before the workout starts

// Sprout on the pre-start briefing: pressing dumbbells for strength-heavy
// workouts (STRENGTH format or anything that needs loaded kit), squatting otherwise.

function isStrengthHeavy(workout) {
  if (workout.format === 'quality') return true;
  return (workout.equipment || []).some((e) => e && e !== 'bodyweight');
}

// Slide-up + fade entrance for the pre-start character. Uses RN's Animated with the
// native driver, matching the celebration screen (Reanimated isn't a dependency).
function ReadyCharacter({ strong }) {
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(enter, { toValue: 1, friction: 7, tension: 55, useNativeDriver: true }).start();
  }, [enter]);
  const style = {
    opacity: enter,
    transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [48, 0] }) }],
  };
  return (
    <Animated.View style={[styles.charWrap, style]} pointerEvents="none">
      <Sprout mode={strong ? 'press' : 'squat'} size={230} />
    </Animated.View>
  );
}

function mmss(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function repLabel(mvt, workout) {
  if (workout.repScheme === 'ladder' && workout.ladder) return `${workout.ladder.join('-')}`;
  if (mvt.reps == null) return '';
  return `${mvt.reps}${mvt.incrementPerMin ? ` (+${mvt.incrementPerMin}/min)` : ''}`;
}

// A simple, universal runner for named workouts: read the prescription, hit start,
// a count-up clock runs to the cap, finish → rate effort. Works for every scheme
// (chipper / ladder / RFT / EMOM / death-by) without bespoke auto-walkers.
export default function WorkoutRunScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { completeWorkout } = useApp();
  const workout = route.params?.workout;

  const [phase, setPhase] = useState('ready'); // ready | run | rpe | done
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [rpe, setRpe] = useState(7);
  const [doneRpe, setDoneRpe] = useState(null);
  const [minute, setMinute] = useState(1); // EMOM: current minute
  const [secLeft, setSecLeft] = useState(60); // EMOM: seconds left this minute
  const [countLeft, setCountLeft] = useState(LEAD_IN); // get-ready countdown
  const [skippedMinute, setSkippedMinute] = useState(null); // EMOM: minute the user chose to rest
  const pausedRef = useRef(false);
  const secRef = useRef(60);
  const minRef = useRef(1);
  const countRef = useRef(LEAD_IN);
  const close = () => navigation.popToTop();

  // EMOM library workouts run as minute intervals (with a 3-2-1 beeper); everything
  // else is a count-up race to the cap.
  const isEmom = workout?.format === 'emom';
  const emomTotal = workout?.emomMinutes || workout?.capMinutes || 20;

  useEffect(() => {
    initBeeper();
    return () => disposeBeeper();
  }, []);

  // Get-ready lead-in: 10 → GO, with the 3-2-1 beeper, then start the workout.
  useEffect(() => {
    if (phase !== 'countin') return undefined;
    countRef.current = LEAD_IN;
    setCountLeft(LEAD_IN);
    const id = setInterval(() => {
      const next = countRef.current - 1;
      countRef.current = next;
      setCountLeft(next);
      if (next === 3 || next === 2 || next === 1) beepTick();
      if (next <= 0) {
        beepEnd();
        clearInterval(id);
        setPhase('run');
      }
    }, 1000);
    return () => clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'run') return undefined;
    const id = setInterval(() => {
      if (pausedRef.current) return;
      setElapsed((e) => e + 1);
      if (!isEmom) return;
      const next = secRef.current - 1;
      secRef.current = next;
      setSecLeft(next);
      if (next === 3 || next === 2 || next === 1) beepTick();
      if (next <= 0) {
        beepEnd();
        const nm = minRef.current + 1;
        if (nm > emomTotal) {
          setPhase('rpe');
          return;
        }
        minRef.current = nm;
        setMinute(nm);
        secRef.current = 60;
        setSecLeft(60);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [phase, isEmom, emomTotal]);

  if (!workout) {
    return (
      <SafeAreaView style={[styles.safe, styles.center]}>
        <Text style={styles.muted}>Workout not found.</Text>
      </SafeAreaView>
    );
  }

  const cap = (workout.capMinutes || 20) * 60;
  const overCap = elapsed > cap;

  const togglePause = () => {
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
    Haptics.selectionAsync().catch(() => {});
  };

  const save = async () => {
    const ok = await completeWorkout({
      format: workout.format,
      name: workout.name,
      rpe,
      durationMinutes: Math.max(1, Math.round(elapsed / 60)),
    });
    if (ok) {
      setDoneRpe(rpe);
      setPhase('done');
    }
  };

  // ── Prescription block (shared by ready + run) ──
  const Prescription = () => (
    <View style={styles.card}>
      <Text style={styles.scheme}>{workout.scheme}</Text>
      <View style={styles.moveList}>
        {workout.movements.map((mvt, i) => (
          <View key={i} style={styles.moveRow}>
            <Text style={styles.moveReps}>{repLabel(mvt, workout)}</Text>
            <Text style={styles.moveName}>{mvt.name}</Text>
          </View>
        ))}
      </View>
      {workout.buyIn ? (
        <Text style={styles.buyIn}>+ {workout.buyIn.reps} {workout.buyIn.name} before each round</Text>
      ) : null}
    </View>
  );

  if (phase === 'done') {
    return <Celebration rpe={doneRpe} onDone={close} />;
  }

  if (phase === 'rpe') {
    return (
      <SafeAreaView style={styles.safe}>
        <TopBar label="DONE" onClose={close} />
        <View style={styles.hero}>
          <Sprout mode="hydrate" size={120} />
          <Text style={styles.move}>How hard was that?</Text>
          <Text style={styles.cue}>1 = easy · 10 = all-out.</Text>
          <View style={{ marginTop: 12 }}>
            <DialLogger value={rpe} onChange={setRpe} onLog={() => {}} min={1} max={10} unit="effort" />
          </View>
        </View>
        <View style={styles.bottom}>
          <Pressable onPress={save} style={styles.primaryBtn}>
            <Text style={styles.primaryText}>SAVE</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (phase === 'countin') {
    return (
      <SafeAreaView style={styles.safe}>
        <TopBar label="GET READY" onClose={close} />
        <View style={styles.hero}>
          <Sprout mode="stretch" size={180} />
          <Eyebrow color={colors.sage}>STARTING IN</Eyebrow>
          <Text style={styles.clock}>{Math.max(0, countLeft)}</Text>
          <Text style={styles.cue}>{workout.name}</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (phase === 'run' && isEmom) {
    const moves = emomMinuteMoves(workout, minute);
    const resting = skippedMinute === minute;
    const toggleSkip = () => {
      setSkippedMinute(resting ? null : minute);
      Haptics.selectionAsync().catch(() => {});
    };
    return (
      <SafeAreaView style={styles.safe}>
        <TopBar label={workout.name} onClose={close} />
        <View style={styles.hero}>
          {paused ? <Sprout mode="pause" size={100} /> : resting ? <Sprout mode="hydrate" size={100} /> : null}
          <Eyebrow color={resting ? colors.muted : colors.sage}>
            MINUTE {minute} / {emomTotal}
            {resting ? ' · SKIPPED' : ''}
          </Eyebrow>
          <Text style={[styles.clock, secLeft <= 3 && { color: colors.sage }]}>{mmss(Math.max(0, secLeft))}</Text>
          {resting ? (
            <Text style={styles.cue}>Rest until the next minute starts.</Text>
          ) : (
            <View style={styles.emomMoves}>
              {moves.map((m, i) => (
                <Text key={i} style={styles.emomMove}>
                  {m.reps != null ? `${m.reps}  ` : ''}
                  {m.name}
                </Text>
              ))}
            </View>
          )}
          <Pressable onPress={toggleSkip} hitSlop={8} style={{ marginTop: 14 }}>
            <Text style={styles.skipText}>{resting ? 'I did it anyway' : 'Skip this minute'}</Text>
          </Pressable>
        </View>
        <View style={styles.bottom}>
          <Pressable onPress={togglePause} style={styles.pauseBtn}>
            <Text style={styles.pauseText}>{paused ? '▶  Resume' : '❚❚  Pause'}</Text>
          </Pressable>
          <Pressable onPress={() => setPhase('rpe')} style={styles.primaryBtn}>
            <Text style={styles.primaryText}>FINISH</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (phase === 'run') {
    return (
      <SafeAreaView style={styles.safe}>
        <TopBar label={workout.name} onClose={close} />
        <ScrollView contentContainerStyle={styles.runScroll}>
          {paused && <Sprout mode="pause" size={100} style={{ alignSelf: 'center' }} />}
          <Text style={[styles.clock, overCap && styles.clockOver]}>{mmss(elapsed)}</Text>
          <Text style={styles.capLabel}>
            {overCap ? 'over cap' : `cap ${workout.capMinutes || 20}:00`}
          </Text>
          <Prescription />
        </ScrollView>
        <View style={styles.bottom}>
          <Pressable onPress={togglePause} style={styles.pauseBtn}>
            <Text style={styles.pauseText}>{paused ? '▶  Resume' : '❚❚  Pause'}</Text>
          </Pressable>
          <Pressable onPress={() => setPhase('rpe')} style={styles.primaryBtn}>
            <Text style={styles.primaryText}>FINISH</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // ready
  return (
    <SafeAreaView style={styles.safe}>
      <TopBar label="READY" onClose={close} />
      <ScrollView contentContainerStyle={[styles.runScroll, styles.readyScroll]}>
        <Eyebrow color={colors.muted}>{(workout.capMinutes || 20)} MIN CAP</Eyebrow>
        <Text style={styles.title}>{workout.name}</Text>
        <Prescription />
        <ReadyCharacter strong={isStrengthHeavy(workout)} />
      </ScrollView>
      <View style={styles.bottom}>
        <Pressable onPress={() => setPhase('countin')} style={styles.primaryBtn}>
          <Text style={styles.primaryText}>START</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function TopBar({ label, onClose }) {
  return (
    <View style={styles.top}>
      <Pressable onPress={onClose} hitSlop={12}>
        <Text style={styles.closeText}>Close</Text>
      </Pressable>
      <Eyebrow>{label}</Eyebrow>
      <View style={{ width: 44 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  muted: { color: colors.muted, fontSize: 15 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 6,
    paddingBottom: 10,
  },
  closeText: { fontSize: 14, color: colors.muted, fontWeight: fonts.weightMed, width: 44 },
  runScroll: { padding: 22, paddingBottom: 20, alignItems: 'center' },
  readyScroll: { flexGrow: 1 },
  charWrap: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', marginTop: 12, minHeight: 150 },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  title: { fontSize: 30, fontWeight: fonts.weightBlack, color: colors.ink, letterSpacing: -0.6, marginTop: 6, alignSelf: 'flex-start' },
  clock: { fontSize: 92, fontWeight: fonts.weightBlack, color: colors.ink, letterSpacing: -2, lineHeight: 100, marginTop: 4 },
  clockOver: { color: colors.muted },
  capLabel: { fontSize: 13, color: colors.muted, fontWeight: fonts.weightBold, letterSpacing: 1, textTransform: 'uppercase' },
  emomMoves: { marginTop: 22, alignItems: 'center', gap: 8 },
  emomMove: { fontSize: 21, color: colors.ink, fontWeight: fonts.weightMed, textAlign: 'center' },
  card: {
    alignSelf: 'stretch',
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: 18,
    marginTop: 20,
  },
  scheme: { fontSize: 15, color: colors.charcoal, lineHeight: 22 },
  moveList: { marginTop: 14, gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 14 },
  moveRow: { flexDirection: 'row', alignItems: 'baseline' },
  moveReps: { width: 90, fontSize: 15, fontWeight: fonts.weightBlack, color: colors.sage },
  moveName: { flex: 1, fontSize: 16, color: colors.ink },
  buyIn: { marginTop: 12, fontSize: 13, color: colors.muted, fontStyle: 'italic' },
  move: { fontSize: 26, fontWeight: fonts.weightBold, color: colors.ink, textAlign: 'center' },
  cue: { fontSize: 14, color: colors.muted, textAlign: 'center', marginTop: 8 },
  bottom: { paddingHorizontal: 22, paddingBottom: 18, paddingTop: 10, gap: 10 },
  pauseBtn: {
    alignSelf: 'center',
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  pauseText: { fontSize: 14, color: colors.charcoal, fontWeight: fonts.weightBold },
  primaryBtn: { alignSelf: 'stretch', backgroundColor: colors.sage, borderRadius: 18, paddingVertical: 18, alignItems: 'center' },
  primaryText: { color: colors.white, fontSize: 15, fontWeight: fonts.weightBold, letterSpacing: 2 },
  skipText: { fontSize: 14, color: colors.muted, fontWeight: fonts.weightBold, textDecorationLine: 'underline' },
});
