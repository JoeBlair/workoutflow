import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';

import { useApp } from '../context/AppContext';
import DialLogger from '../components/DialLogger';
import Celebration from '../components/Celebration';
import { buildTimeline, formatLabel } from '../utils/formats';
import { initBeeper, disposeBeeper, beepTick, beepEnd } from '../utils/beeper';
import { Eyebrow } from '../components/ui';
import { colors, fonts } from '../theme/colors';
import Sprout from '../components/Sprout';

function mmss(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function RunSessionScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { completeWorkout } = useApp();
  const { format, exercises, equipmentIds, planSlot } = route.params || {};

  const timeline = useMemo(() => buildTimeline(format, exercises || []), [format, exercises]);
  const [phase, setPhase] = useState('ready'); // 'ready' | 'countdown' | 'run' | 'rpe' | 'done'
  const [doneRpe, setDoneRpe] = useState(null);
  const rowsRef = useRef([]);
  const close = () => navigation.popToTop();

  useEffect(() => {
    initBeeper();
    return () => disposeBeeper();
  }, []);

  const onFinish = (rows) => {
    rowsRef.current = rows;
    setPhase('rpe');
  };

  if (phase === 'ready') {
    return <ReadyView timeline={timeline} onPlay={() => setPhase('countdown')} onClose={close} />;
  }
  if (phase === 'countdown') {
    return <CountdownView onDone={() => setPhase('run')} onClose={close} />;
  }
  if (phase === 'rpe') {
    return (
      <RpeView
        onSave={async (rpe) => {
          const ok = await completeWorkout({ format, rpe, equipmentIds, planSlot, exercises, setRows: rowsRef.current });
          if (ok) {
            setDoneRpe(rpe);
            setPhase('done');
          }
        }}
        onClose={close}
      />
    );
  }
  if (phase === 'done') {
    return <Celebration rpe={doneRpe} onDone={close} />;
  }
  if (timeline.roundCounted) {
    return <AmrapRun timeline={timeline} onFinish={onFinish} onClose={close} />;
  }
  return <WalkRun timeline={timeline} onFinish={onFinish} onClose={close} />;
}

// ───────────────────── Ready: play button + preview ─────────────────────
function ReadyView({ timeline, onPlay, onClose }) {
  const tone = { main: colors.sage, soft: colors.sageSoft };
  const blurb = {
    amrap: 'As many rounds as possible in 20 min.',
    emom: 'Every minute, on the minute · 20 min.',
    tabata: '20s on / 10s off · 4 blocks.',
    quality: 'Strength — controlled reps, move well, no rush.',
  }[timeline.format];
  return (
    <SafeAreaView style={styles.safe}>
      <TopBar label="READY" onClose={onClose} />
      <View style={styles.hero}>
        <Sprout mode={timeline.format === 'quality' ? 'press' : 'squat'} size={140} style={styles.sprout} />
        <Eyebrow color={tone.main}>{formatLabel(timeline.format)} · 20 MIN</Eyebrow>
        <Text style={styles.readyBlurb}>{blurb}</Text>
        <View style={styles.readyList}>
          {timeline.exercises.map((x, i) => (
            <Text key={x.movement.id} style={styles.roundRow}>
              {i + 1}. {x.movement.name}{'  '}
              <Text style={[styles.roundTarget, { color: tone.main }]}>
                {timeline.format === 'tabata'
                  ? '20s max'
                  : `${x.unit === 'sec' ? `${x.target}s` : `× ${x.target}`}${x.movement.unilateral ? '/side' : ''}`}
              </Text>
            </Text>
          ))}
        </View>
      </View>
      <View style={styles.bottom}>
        <Pressable onPress={onPlay} style={[styles.playBtn, { backgroundColor: tone.main }]}>
          <Text style={styles.playIcon}>▶</Text>
          <Text style={styles.playText}>START</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

// ───────────────────── Get-ready countdown ─────────────────────
const LEAD_IN = 10;
function CountdownView({ onDone, onClose }) {
  const [left, setLeft] = useState(LEAD_IN);
  const leftRef = useRef(LEAD_IN);
  const doneRef = useRef(false);
  useEffect(() => {
    const id = setInterval(() => {
      const next = leftRef.current - 1;
      leftRef.current = next;
      setLeft(next);
      if (next === 3 || next === 2 || next === 1) beepTick();
      if (next <= 0 && !doneRef.current) {
        doneRef.current = true;
        clearInterval(id);
        beepEnd();
        onDone();
      }
    }, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <SafeAreaView style={styles.safe}>
      <TopBar label="GET READY" onClose={onClose} />
      <View style={styles.hero}>
        <Sprout mode="stretch" size={180} style={styles.sprout} />
        <Eyebrow color={colors.accent}>STARTING IN</Eyebrow>
        <Text style={styles.clock}>{left}</Text>
      </View>
    </SafeAreaView>
  );
}

// ───────────────────── shared chrome ─────────────────────
function TopBar({ label, onClose, progress, tint = colors.accent }) {
  return (
    <View>
      <View style={styles.top}>
        <Pressable onPress={onClose} hitSlop={12}>
          <Text style={styles.close}>Close</Text>
        </Pressable>
        <Eyebrow color={tint}>{label}</Eyebrow>
        <View style={{ width: 44 }} />
      </View>
      {progress != null && (
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.round(progress * 100)}%`, backgroundColor: tint }]} />
        </View>
      )}
    </View>
  );
}

// ───────────────────── AMRAP: 20-min clock + round counter ─────────────────────
function AmrapRun({ timeline, onFinish, onClose }) {
  const [left, setLeft] = useState(timeline.totalSeconds);
  const [rounds, setRounds] = useState(0);
  const [paused, setPaused] = useState(false);
  const leftRef = useRef(timeline.totalSeconds);
  const roundsRef = useRef(0);
  const pausedRef = useRef(false);
  const doneRef = useRef(false);
  const togglePause = () => {
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
    Haptics.selectionAsync().catch(() => {});
  };

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    const rows = [];
    for (let r = 1; r <= roundsRef.current; r++) {
      for (const x of timeline.exercises) {
        rows.push({
          movementId: x.movement.id,
          setNumber: r,
          reps: x.unit === 'reps' ? x.target : null,
          seconds: x.unit === 'sec' ? x.target : null,
        });
      }
    }
    onFinish(rows);
  };

  useEffect(() => {
    const id = setInterval(() => {
      if (pausedRef.current) return;
      const next = leftRef.current - 1;
      leftRef.current = next;
      setLeft(next);
      if (next === 3 || next === 2 || next === 1) beepTick();
      if (next <= 0) {
        clearInterval(id);
        beepEnd();
        finish();
      }
    }, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addRound = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    roundsRef.current += 1;
    setRounds(roundsRef.current);
  };
  const total = timeline.totalSeconds;
  const tone = { main: colors.sage, soft: colors.sageSoft };

  return (
    <SafeAreaView style={styles.safe}>
      <TopBar label={formatLabel(timeline.format)} onClose={onClose} progress={(total - left) / total} tint={tone.main} />
      <View style={styles.hero}>
        {paused && <Sprout mode="pause" size={110} />}
        <Eyebrow color={paused ? colors.muted : tone.main}>{paused ? 'PAUSED' : 'REMAINING'}</Eyebrow>
        <Text style={[styles.clock, paused && styles.clockPaused]}>{mmss(left)}</Text>
        <Pressable onPress={togglePause} style={styles.pauseBtn}>
          <Text style={styles.pauseText}>{paused ? '▶  Resume' : '❚❚  Pause'}</Text>
        </Pressable>
      </View>
      <View style={styles.roundCard}>
        <Text style={styles.roundCardTitle}>This round</Text>
        {timeline.exercises.map((x, i) => (
          <Text key={x.movement.id} style={styles.roundRow}>
            {i + 1}. {x.movement.name}{'  '}
            <Text style={[styles.roundTarget, { color: tone.main }]}>
              {x.unit === 'sec' ? `${x.target}s` : `× ${x.target}`}
              {x.movement.unilateral ? '/side' : ''}
            </Text>
          </Text>
        ))}
      </View>
      <View style={styles.bottom}>
        <Pressable onPress={addRound} style={[styles.bigBtn, { backgroundColor: tone.main }]}>
          <Text style={styles.bigBtnNum}>{rounds}</Text>
          <Text style={styles.bigBtnLabel}>ROUNDS · tap when you finish one</Text>
        </Pressable>
        <Pressable onPress={finish} style={styles.finishLink}>
          <Text style={styles.finishLinkText}>Finish now</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

// ───────────────────── EMOM / TABATA: segment walker ─────────────────────
function WalkRun({ timeline, onFinish, onClose }) {
  const segments = timeline.segments;
  const [idx, setIdx] = useState(0);
  const [left, setLeft] = useState(segments[0]?.seconds ?? 0);
  const [reps, setReps] = useState(segments[0]?.targetReps ?? 0);
  // Tabata block logging is optional: only a number the user actually dialled is saved.
  const touchedRef = useRef(false);
  const dialChange = (v) => {
    touchedRef.current = true;
    setReps(v);
  };
  const [paused, setPaused] = useState(false);
  const repsRef = useRef(reps);
  repsRef.current = reps;
  const leftRef = useRef(segments[0]?.seconds ?? 0);
  const pausedRef = useRef(false);
  const rowsRef = useRef([]);
  const doneRef = useRef(false);
  // EMOM "skip this minute": the clock keeps running (you just rest), and the
  // minute isn't logged so it can't drag your targets down. Undo-able.
  const [skipped, setSkipped] = useState(false);
  const skippedRef = useRef(false);
  const toggleSkip = () => {
    skippedRef.current = !skippedRef.current;
    setSkipped(skippedRef.current);
    Haptics.selectionAsync().catch(() => {});
  };
  const togglePause = () => {
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
    Haptics.selectionAsync().catch(() => {});
  };

  const seg = segments[idx];
  // Dial appears on EMOM work minutes (rep target) and, optionally, after each
  // TABATA block (no target — log about how many reps per round, or skip it).
  const logging = !!seg?.logExercise;
  const showDial = seg && (seg.targetReps != null || logging);

  useEffect(() => {
    if (!seg) {
      if (!doneRef.current) {
        doneRef.current = true;
        onFinish(rowsRef.current);
      }
      return undefined;
    }
    leftRef.current = seg.seconds;
    setLeft(seg.seconds);
    skippedRef.current = false;
    setSkipped(false);
    if (seg.targetReps != null) setReps(seg.targetReps);
    else if (seg.logExercise) setReps(0);
    touchedRef.current = false;
    Haptics.impactAsync(
      seg.phase === 'work' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light
    ).catch(() => {});

    const id = setInterval(() => {
      if (pausedRef.current) return;
      const next = leftRef.current - 1;
      leftRef.current = next;
      setLeft(next);
      if (next === 3 || next === 2 || next === 1) beepTick();
      if (next <= 0) {
        clearInterval(id);
        beepEnd();
        // EMOM: log the minute (unless skipped). TABATA: log the block only if the
        // user dialled a number — untouched defaults never reach progression.
        if (seg.exercise?.movement && seg.targetReps != null && !skippedRef.current) {
          rowsRef.current.push({
            movementId: seg.exercise.movement.id,
            setNumber: rowsRef.current.length + 1,
            reps: repsRef.current,
            seconds: null,
          });
        } else if (seg.logExercise?.movement && touchedRef.current && repsRef.current > 0) {
          rowsRef.current.push({
            movementId: seg.logExercise.movement.id,
            setNumber: rowsRef.current.length + 1,
            reps: repsRef.current,
            seconds: null,
          });
        }
        setIdx((i) => i + 1);
      }
    }, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx]);

  if (!seg) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.hero}>
          <Text style={styles.savingText}>Saving…</Text>
        </View>
      </SafeAreaView>
    );
  }

  const isWork = seg.phase === 'work';
  const isBlockRest = seg.phase === 'block-rest';
  const isTabata = timeline.format === 'tabata';
  const canSkip = timeline.format === 'emom' && isWork;
  const resting = canSkip && skipped;
  const move = seg.exercise?.movement;
  const exName = move?.name;
  const eyebrow = paused ? 'PAUSED' : resting ? 'SKIPPED · REST' : isWork ? 'WORK' : isBlockRest ? 'BLOCK REST' : seg.phase === 'block-log' ? 'ALL BLOCKS DONE' : 'REST';
  const blocks = timeline.blocks || 1;
  const tone = { main: colors.sage, soft: colors.sageSoft };

  return (
    <SafeAreaView style={[styles.safe, !isWork && { backgroundColor: tone.soft }]}>
      <TopBar
        label={formatLabel(timeline.format)}
        onClose={onClose}
        progress={isTabata ? null : (idx + 1) / segments.length}
        tint={tone.main}
      />
      {isTabata && (
        <View style={styles.tabBars}>
          <LabeledBar label={`Block ${(seg.blockIndex ?? 0) + 1} / ${blocks}`} frac={((seg.blockIndex ?? 0) + 1) / blocks} tint={tone.main} />
          <LabeledBar label={`Round ${Math.min(seg.round ?? 0, 8)} / 8`} frac={Math.min(seg.round ?? 0, 8) / 8} tint={tone.main} />
        </View>
      )}

      <View style={styles.hero}>
        {paused ? (
          <Sprout mode="pause" size={100} />
        ) : resting || (isBlockRest && !showDial) ? (
          <Sprout mode="hydrate" size={110} />
        ) : null}
        <Eyebrow color={paused || !isWork ? colors.muted : tone.main}>{eyebrow}</Eyebrow>

        {exName ? (
          <>
            {isBlockRest && <Text style={styles.upNext}>UP NEXT</Text>}
            <Text style={styles.move}>{exName}</Text>
          </>
        ) : (
          <Text style={styles.move}>Rest</Text>
        )}

        <Text style={[styles.clock, showDial && styles.clockSmall, !isWork && styles.clockRest]}>
          {mmss(left)}
        </Text>

        {resting ? <Text style={styles.cue}>Rest until the next minute starts.</Text> : null}
        {move?.cue && !showDial && !resting ? <Text style={styles.cue}>{move.cue}</Text> : null}

        {showDial && !resting ? (
          <View style={styles.dialWrap}>
            <Text style={styles.targetHint}>
              {logging
                ? `Optional: ${seg.logExercise.movement.name} — about how many reps per round?`
                : `target ${seg.targetReps} — dial what you did`}
            </Text>
            <DialLogger value={reps} onChange={dialChange} onLog={() => {}} min={0} max={40} unit="reps" />
          </View>
        ) : null}
      </View>

      <View style={styles.bottom}>
        <Pressable onPress={togglePause} style={styles.pauseBtn}>
          <Text style={styles.pauseText}>{paused ? '▶  Resume' : '❚❚  Pause'}</Text>
        </Pressable>
        {canSkip && (
          <Pressable onPress={toggleSkip} style={styles.finishLink} hitSlop={8}>
            <Text style={styles.finishLinkText}>{skipped ? 'I did it anyway' : 'Skip this minute'}</Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

function LabeledBar({ label, frac, tint = colors.accent }) {
  return (
    <View style={styles.labeledBar}>
      <Text style={styles.labeledBarText}>{label}</Text>
      <View style={styles.miniTrack}>
        <View style={[styles.miniFill, { width: `${Math.round(frac * 100)}%`, backgroundColor: tint }]} />
      </View>
    </View>
  );
}

// ───────────────────────────── RPE finish ─────────────────────────────
function RpeView({ onSave, onClose }) {
  const [rpe, setRpe] = useState(7);
  const [saving, setSaving] = useState(false);
  return (
    <SafeAreaView style={styles.safe}>
      <TopBar label="DONE" onClose={onClose} />
      <View style={styles.hero}>
        <Sprout mode="hydrate" size={120} />
        <Text style={styles.move}>How hard was that?</Text>
        <Text style={styles.cue}>1 = easy · 10 = all-out. This tunes your next session.</Text>
        <View style={styles.dialWrap}>
          <DialLogger value={rpe} onChange={setRpe} onLog={() => {}} min={1} max={10} unit="effort" />
        </View>
      </View>
      <View style={styles.bottom}>
        <Pressable
          onPress={async () => {
            setSaving(true);
            await onSave(rpe);
          }}
          style={styles.saveBtn}
        >
          <Text style={styles.saveText}>{saving ? 'SAVING…' : 'SAVE'}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  restBg: { backgroundColor: colors.accentSoft },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 6,
    paddingBottom: 10,
  },
  close: { fontSize: 14, color: colors.muted, fontWeight: fonts.weightMed, width: 44 },
  track: { height: 3, backgroundColor: colors.line, marginHorizontal: 22, borderRadius: 2 },
  fill: { height: 3, backgroundColor: colors.accent, borderRadius: 2 },
  tabBars: { flexDirection: 'row', gap: 14, paddingHorizontal: 22, marginTop: 4 },
  labeledBar: { flex: 1 },
  labeledBarText: { fontSize: 11, color: colors.muted, fontWeight: fonts.weightBold, letterSpacing: 0.5, marginBottom: 4 },
  miniTrack: { height: 5, backgroundColor: colors.line, borderRadius: 3 },
  miniFill: { height: 5, backgroundColor: colors.accent, borderRadius: 3 },
  upNext: { fontSize: 11, color: colors.muted, fontWeight: fonts.weightBold, letterSpacing: 1.5, marginTop: 6 },

  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  sprout: { marginBottom: 6 },
  clock: { fontSize: 110, fontWeight: fonts.weightBlack, color: colors.ink, letterSpacing: -3, lineHeight: 116, marginTop: 6 },
  clockSmall: { fontSize: 66, lineHeight: 72 },
  clockRest: { color: colors.muted },
  clockPaused: { color: colors.muted },
  move: { fontSize: 28, fontWeight: fonts.weightBold, color: colors.ink, textAlign: 'center', marginTop: 10 },
  cue: { fontSize: 14, color: colors.muted, textAlign: 'center', marginTop: 10, lineHeight: 19, paddingHorizontal: 12 },
  dialWrap: { alignItems: 'center', marginTop: 12 },
  targetHint: { fontSize: 13, color: colors.muted, marginBottom: 4 },

  roundCard: {
    marginHorizontal: 22,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: 18,
  },
  roundCardTitle: { fontSize: 12, color: colors.muted, fontWeight: fonts.weightBold, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 10 },
  roundRow: { fontSize: 17, color: colors.ink, paddingVertical: 6 },
  roundTarget: { color: colors.accent, fontWeight: fonts.weightBold },

  readyBlurb: { fontSize: 16, color: colors.charcoal, textAlign: 'center', marginTop: 10 },
  readyList: { marginTop: 22, alignSelf: 'stretch' },
  playBtn: { alignSelf: 'stretch', backgroundColor: colors.ink, borderRadius: 20, paddingVertical: 22, alignItems: 'center' },
  playIcon: { color: colors.white, fontSize: 30, lineHeight: 32 },
  playText: { color: colors.white, fontSize: 14, fontWeight: fonts.weightBold, letterSpacing: 3, marginTop: 4 },
  pauseBtn: {
    alignSelf: 'center',
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    backgroundColor: colors.card,
    marginTop: 14,
  },
  pauseText: { fontSize: 14, color: colors.charcoal, fontWeight: fonts.weightBold, letterSpacing: 0.5 },
  bottom: { paddingHorizontal: 22, paddingBottom: 18, paddingTop: 14, alignItems: 'center' },
  bigBtn: { alignSelf: 'stretch', backgroundColor: colors.ink, borderRadius: 20, paddingVertical: 20, alignItems: 'center' },
  bigBtnNum: { color: colors.white, fontSize: 46, fontWeight: fonts.weightBlack, lineHeight: 50 },
  bigBtnLabel: { color: colors.white, opacity: 0.75, fontSize: 11, letterSpacing: 0.8, marginTop: 2, fontWeight: fonts.weightBold },
  finishLink: { marginTop: 12 },
  finishLinkText: { fontSize: 13, color: colors.muted, textDecorationLine: 'underline' },
  saveBtn: { alignSelf: 'stretch', backgroundColor: colors.ink, paddingVertical: 20, borderRadius: 18, alignItems: 'center' },
  saveText: { color: colors.white, fontSize: 17, fontWeight: fonts.weightBold, letterSpacing: 3 },
  savingText: { color: colors.muted, fontSize: 16 },
});
